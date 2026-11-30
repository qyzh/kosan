import { Client, ID, Permission, Query, Role, TablesDB } from 'node-appwrite';
import {
  assertValidPeriod,
  buildMonthlyBillsPlan,
  getPeriodInTimezone,
} from './billing.js';

const PAGE_LIMIT = 100;

const TABLES = {
  rooms: 'rooms',
  tenants: 'tenants',
  payments: 'payments',
  addons: 'addons',
  roomAddons: 'room_addons',
};

function isTruthyFlag(value) {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized === 'true' || normalized === '1' || normalized === 'yes';
  }
  return false;
}

function parseRequestBody(req) {
  if (!req) return {};
  if (req.bodyJson && typeof req.bodyJson === 'object') {
    return req.bodyJson;
  }
  const raw = req.bodyText ?? req.body;
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

export function resolveRuntimeConfig(req, env = process.env) {
  const body = parseRequestBody(req);
  const endpoint = env.APPWRITE_FUNCTION_API_ENDPOINT || env.APPWRITE_ENDPOINT || '';
  const projectId = env.APPWRITE_FUNCTION_PROJECT_ID || env.APPWRITE_PROJECT_ID || '';
  const apiKey =
    env.APPWRITE_API_KEY ||
    req?.headers?.['x-appwrite-key'] ||
    env.APPWRITE_FUNCTION_API_KEY ||
    '';

  const databaseId = env.APPWRITE_DATABASE_ID || 'kosan';
  const adminTeamId = env.APPWRITE_ADMIN_TEAM_ID || env.APPWRITE_TEAM_ID || 'kos-admin';
  const timeZone = body.timeZone || env.BILLING_TIMEZONE || 'Asia/Jakarta';
  const dryRun =
    isTruthyFlag(env.DRY_RUN) ||
    isTruthyFlag(body.dryRun) ||
    isTruthyFlag(body.dry_run) ||
    isTruthyFlag(req?.query?.dryRun);

  const requestedPeriod = body.period || env.BILLING_PERIOD || null;
  const period = requestedPeriod
    ? assertValidPeriod(String(requestedPeriod).trim())
    : getPeriodInTimezone(timeZone);

  return {
    endpoint,
    projectId,
    apiKey,
    databaseId,
    adminTeamId,
    timeZone,
    dryRun,
    period,
  };
}

export async function listAllRows(tablesDB, databaseId, tableId, baseQueries = []) {
  const allRows = [];
  let cursor = null;

  while (true) {
    const queries = [...baseQueries, Query.limit(PAGE_LIMIT)];
    if (cursor) {
      queries.push(Query.cursorAfter(cursor));
    }

    const response = await tablesDB.listRows({
      databaseId,
      tableId,
      queries,
    });

    const rows = Array.isArray(response?.rows) ? response.rows : [];
    allRows.push(...rows);

    if (rows.length < PAGE_LIMIT) {
      break;
    }

    const lastId = rows[rows.length - 1]?.$id;
    if (!lastId || lastId === cursor) {
      break;
    }
    cursor = lastId;
  }

  return allRows;
}

export function buildPaymentRowPermissions(adminTeamId) {
  return [
    Permission.read(Role.team(adminTeamId)),
    Permission.create(Role.team(adminTeamId)),
    Permission.update(Role.team(adminTeamId)),
    Permission.delete(Role.team(adminTeamId)),
  ];
}

/**
 * Core orchestration for monthly bill generation, separated for direct unit/integration testing.
 */
export async function runMonthlyBilling({
  tablesDB,
  config,
  log = console.log,
  error = console.error,
}) {
  const { databaseId, adminTeamId, dryRun, period, timeZone } = config;

  const [activeTenants, rooms, addons, roomAddons, existingPayments] = await Promise.all([
    listAllRows(tablesDB, databaseId, TABLES.tenants, [Query.equal('status', 'active')]),
    listAllRows(tablesDB, databaseId, TABLES.rooms),
    listAllRows(tablesDB, databaseId, TABLES.addons),
    listAllRows(tablesDB, databaseId, TABLES.roomAddons),
    listAllRows(tablesDB, databaseId, TABLES.payments, [Query.equal('period', period)]),
  ]);

  const plan = buildMonthlyBillsPlan({
    period,
    activeTenants,
    rooms,
    addons,
    roomAddons,
    existingPayments,
  });

  const permissions = buildPaymentRowPermissions(adminTeamId);
  const created = [];
  const failed = [];

  for (const item of plan.toCreate) {
    if (dryRun) {
      created.push({
        rowId: null,
        tenantId: item.tenantId,
        tenantName: item.tenantName,
        roomId: item.roomId,
        roomNumber: item.roomNumber,
        amount: item.data.amount,
        dueDate: item.data.dueDate,
        addonsTotal: item.pricing.addonsTotal,
        status: 'dry_run',
      });
      continue;
    }

    try {
      const row = await tablesDB.createRow({
        databaseId,
        tableId: TABLES.payments,
        rowId: ID.unique(),
        permissions,
        data: item.data,
      });

      created.push({
        rowId: row.$id,
        tenantId: item.tenantId,
        tenantName: item.tenantName,
        roomId: item.roomId,
        roomNumber: item.roomNumber,
        amount: item.data.amount,
        dueDate: item.data.dueDate,
        addonsTotal: item.pricing.addonsTotal,
        status: 'created',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      error(`Failed to create payment for tenant ${item.tenantId}: ${message}`);
      failed.push({
        tenantId: item.tenantId,
        tenantName: item.tenantName,
        error: message,
      });
    }
  }

  const summary = {
    period,
    timeZone,
    dryRun,
    activeTenantsCount: activeTenants.length,
    createdCount: created.length,
    skippedCount: plan.skipped.length,
    failedCount: failed.length,
  };

  log(
    JSON.stringify({
      event: 'monthly_billing_complete',
      summary,
    })
  );

  return {
    ok: failed.length === 0,
    ...summary,
    created,
    skipped: plan.skipped,
    failed,
  };
}

export default async function main({ req, res, log, error }) {
  try {
    const config = resolveRuntimeConfig(req);
    if (!config.endpoint || !config.projectId || !config.apiKey) {
      const msg =
        'Missing required Appwrite server configuration (endpoint, projectId, or API key).';
      error(msg);
      return res.json({ ok: false, error: msg }, 500);
    }

    const client = new Client()
      .setEndpoint(config.endpoint)
      .setProject(config.projectId)
      .setKey(config.apiKey);

    const tablesDB = new TablesDB(client);
    const result = await runMonthlyBilling({ tablesDB, config, log, error });
    return res.json(result, result.ok ? 200 : 207);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    error(`monthly-billing error: ${message}`);
    return res.json({ ok: false, error: message }, 500);
  }
}
