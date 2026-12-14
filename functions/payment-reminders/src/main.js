import { Client, ID, Messaging, Query, TablesDB, Users } from 'node-appwrite';
import {
  assertValidDateString,
  findDuePaymentReminders,
  getTodayDateInTimezone,
} from './reminders.js';

const PAGE_LIMIT = 100;

const TABLES = {
  rooms: 'rooms',
  tenants: 'tenants',
  payments: 'payments',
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
  const timeZone = body.timeZone || env.REMINDER_TIMEZONE || 'Asia/Jakarta';
  const dryRun =
    isTruthyFlag(env.DRY_RUN) ||
    isTruthyFlag(body.dryRun) ||
    isTruthyFlag(body.dry_run) ||
    isTruthyFlag(req?.query?.dryRun);

  const requestedToday = body.today || env.REMINDER_TODAY || null;
  const today = requestedToday
    ? assertValidDateString(String(requestedToday).trim())
    : getTodayDateInTimezone(timeZone);

  return {
    endpoint,
    projectId,
    apiKey,
    databaseId,
    timeZone,
    dryRun,
    today,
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

export async function detectEnabledProviders(messaging, log = console.log) {
  if (!messaging || typeof messaging.listProviders !== 'function') {
    return { email: [], sms: [], error: 'messaging_unavailable' };
  }

  try {
    const response = await messaging.listProviders();
    const providers = Array.isArray(response?.providers) ? response.providers : [];
    const enabled = providers.filter((provider) => provider?.enabled !== false);
    return {
      email: enabled.filter((provider) => provider.type === 'email'),
      sms: enabled.filter((provider) => provider.type === 'sms'),
      error: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log(`Messaging provider check skipped (${message}); falling back to payload logging.`);
    return { email: [], sms: [], error: message };
  }
}

async function resolveUserDeliveryTargets(users, userId) {
  if (!users || !userId) {
    return { user: null, targets: [] };
  }

  let user = null;
  let targets = [];

  try {
    user = await users.get({ userId });
  } catch {
    user = null;
  }

  try {
    const targetList = await users.listTargets({ userId });
    targets = Array.isArray(targetList?.targets) ? targetList.targets : [];
  } catch {
    targets = Array.isArray(user?.targets) ? user.targets : [];
  }

  return { user, targets };
}

async function deliverReminder({ reminder, providers, users, messaging }) {
  const hasEmailProvider = providers.email.length > 0;
  const hasSmsProvider = providers.sms.length > 0;

  if (!hasEmailProvider && !hasSmsProvider) {
    return {
      status: 'skipped_no_provider',
      channel: null,
      messageId: null,
      reason: providers.error || 'no_enabled_provider',
    };
  }

  if (!reminder.tenantUserId) {
    return {
      status: 'skipped_no_target',
      channel: null,
      messageId: null,
      reason: 'tenant_missing_user_id',
    };
  }

  const { user, targets } = await resolveUserDeliveryTargets(users, reminder.tenantUserId);

  if (hasEmailProvider) {
    const emailTarget = targets.find((target) => target.providerType === 'email');
    if (emailTarget?.$id) {
      const sent = await messaging.createEmail({
        messageId: ID.unique(),
        subject: reminder.subject,
        content: reminder.emailText,
        targets: [emailTarget.$id],
        html: false,
      });
      return {
        status: 'sent',
        channel: 'email',
        messageId: sent?.$id ?? null,
        reason: null,
      };
    }

    if (user?.email) {
      const sent = await messaging.createEmail({
        messageId: ID.unique(),
        subject: reminder.subject,
        content: reminder.emailText,
        users: [reminder.tenantUserId],
        html: false,
      });
      return {
        status: 'sent',
        channel: 'email',
        messageId: sent?.$id ?? null,
        reason: null,
      };
    }
  }

  if (hasSmsProvider) {
    const smsTarget = targets.find((target) => target.providerType === 'sms');
    if (smsTarget?.$id) {
      const sent = await messaging.createSMS({
        messageId: ID.unique(),
        content: reminder.smsText,
        targets: [smsTarget.$id],
      });
      return {
        status: 'sent',
        channel: 'sms',
        messageId: sent?.$id ?? null,
        reason: null,
      };
    }

    if (user?.phone) {
      const sent = await messaging.createSMS({
        messageId: ID.unique(),
        content: reminder.smsText,
        users: [reminder.tenantUserId],
      });
      return {
        status: 'sent',
        channel: 'sms',
        messageId: sent?.$id ?? null,
        reason: null,
      };
    }
  }

  return {
    status: 'skipped_no_target',
    channel: null,
    messageId: null,
    reason: 'no_matching_user_target',
  };
}

/**
 * Core orchestration for H-3 and H-1 due-date reminders, separated for direct testing.
 */
export async function runPaymentReminders({
  tablesDB,
  messaging = null,
  users = null,
  config,
  log = console.log,
  error = console.error,
}) {
  const { databaseId, dryRun, today, timeZone } = config;

  const [unpaidPayments, tenants, rooms] = await Promise.all([
    listAllRows(tablesDB, databaseId, TABLES.payments, [Query.isNull('paidDate')]),
    listAllRows(tablesDB, databaseId, TABLES.tenants),
    listAllRows(tablesDB, databaseId, TABLES.rooms),
  ]);

  const matchedReminders = findDuePaymentReminders({
    payments: unpaidPayments,
    tenants,
    rooms,
    todayDateStr: today,
  });

  const providers = dryRun
    ? { email: [], sms: [], error: null }
    : await detectEnabledProviders(messaging, log);

  const results = [];
  let sentCount = 0;
  let dryRunCount = 0;
  let skippedNoProviderCount = 0;
  let skippedNoTargetCount = 0;
  let failedCount = 0;

  for (const reminder of matchedReminders) {
    let delivery;

    if (dryRun) {
      delivery = {
        status: 'dry_run',
        channel: null,
        messageId: null,
        reason: null,
      };
      dryRunCount += 1;
    } else {
      try {
        delivery = await deliverReminder({ reminder, providers, users, messaging });
        if (delivery.status === 'sent') sentCount += 1;
        else if (delivery.status === 'skipped_no_provider') skippedNoProviderCount += 1;
        else if (delivery.status === 'skipped_no_target') skippedNoTargetCount += 1;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        error(`Failed to send reminder for payment ${reminder.paymentId}: ${message}`);
        delivery = {
          status: 'failed',
          channel: null,
          messageId: null,
          reason: message,
        };
        failedCount += 1;
      }
    }

    const entry = {
      paymentId: reminder.paymentId,
      tenantId: reminder.tenantId,
      tenantName: reminder.tenantName,
      tenantPhone: reminder.tenantPhone,
      roomNumber: reminder.roomNumber,
      period: reminder.period,
      amount: reminder.amount,
      dueDate: reminder.dueDate,
      reminderType: reminder.reminderType,
      subject: reminder.subject,
      smsText: reminder.smsText,
      ...delivery,
    };

    // Log IDs and status only: tenant names, phones, SMS text and subjects are
    // personal data and must not land in Appwrite execution logs. The richer
    // `entry` stays in the function's return value.
    log(
      JSON.stringify({
        event: 'payment_reminder',
        paymentId: entry.paymentId,
        tenantId: entry.tenantId,
        period: entry.period,
        reminderType: entry.reminderType,
        status: delivery.status,
        channel: delivery.channel ?? null,
      })
    );
    results.push(entry);
  }

  const summary = {
    today,
    timeZone,
    dryRun,
    unpaidCheckedCount: unpaidPayments.length,
    matchedCount: matchedReminders.length,
    h3Count: matchedReminders.filter((item) => item.reminderType === 'H-3').length,
    h1Count: matchedReminders.filter((item) => item.reminderType === 'H-1').length,
    sentCount,
    dryRunCount,
    skippedNoProviderCount,
    skippedNoTargetCount,
    failedCount,
    providersDetected: {
      email: providers.email.length,
      sms: providers.sms.length,
    },
  };

  log(JSON.stringify({ event: 'payment_reminders_complete', summary }));

  return {
    ok: failedCount === 0,
    ...summary,
    results,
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
    const messaging = new Messaging(client);
    const users = new Users(client);

    const result = await runPaymentReminders({
      tablesDB,
      messaging,
      users,
      config,
      log,
      error,
    });

    return res.json(result, result.ok ? 200 : 207);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    error(`payment-reminders error: ${message}`);
    return res.json({ ok: false, error: message }, 500);
  }
}
