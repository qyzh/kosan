/**
 * Setup schema + data contoh untuk dashboard kosan di Appwrite Cloud.
 * Pakai TablesDB (Appwrite 2.x). Aman dijalankan ulang (idempotent).
 *
 *   npm run setup:dry   -> lihat rencana tanpa konek ke Appwrite
 *   npm run setup       -> jalankan ke project Appwrite sesuai .env
 */
import fs from 'node:fs';
import { Client, Storage, TablesDB, Teams, Permission, Query, Role } from 'node-appwrite';

const DB_ID = 'kosan';
const TEAM_ID = 'kos-admin';
const STAFF_TEAM_ID = 'kos-staff';
const BUCKET_ID = 'kos-files';
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MiB
const ALLOWED_FILE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf'];
const DRY_RUN = process.argv.includes('--dry-run');

// ---------- env loader kecil, nggak perlu dotenv ----------
function loadEnv() {
  const path = new URL('../.env', import.meta.url);
  if (!fs.existsSync(path)) return;
  for (const raw of fs.readFileSync(path, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const at = line.indexOf('=');
    if (at < 0) continue;
    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim().replace(/^["']|["']$/g, '');
    if (key && value && !process.env[key]) process.env[key] = value;
  }
}
loadEnv();

// ---------- tanggal relatif terhadap bulan berjalan (WIB) ----------
const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
const period = now.toISOString().slice(0, 7); // YYYY-MM
const [year, month] = period.split('-').map(Number);
const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
const prev = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
const dueDate = `${period}-05`;
const moveInDate = iso(prev.y, prev.m, 10);
const moveInBudi = iso(prev.y, prev.m, 3);

const tablePermissions = () => [
  Permission.read(Role.team(TEAM_ID)),
  Permission.create(Role.team(TEAM_ID)),
  Permission.update(Role.team(TEAM_ID)),
  Permission.delete(Role.team(TEAM_ID)),
];

const staffReadTablePermissions = () => [
  ...tablePermissions(),
  Permission.read(Role.team(STAFF_TEAM_ID)),
];

// Tickets and ticket messages have NO table-level create for Role.users().
// Residents create tickets and replies only through POST /api/portal/tickets and
// POST /api/portal/tickets/[id]/messages (server API key), which resolve the
// tenant, room and reporter from the verified session. A direct client-SDK
// create by a resident would let them forge those fields. Staff and admin write
// through their team permissions.
const ticketTablePermissions = () => [
  ...tablePermissions(),
  Permission.read(Role.team(STAFF_TEAM_ID)),
  Permission.create(Role.team(STAFF_TEAM_ID)),
  Permission.update(Role.team(STAFF_TEAM_ID)),
];

const ticketMessageTablePermissions = () => [
  ...tablePermissions(),
  Permission.read(Role.team(STAFF_TEAM_ID)),
  Permission.create(Role.team(STAFF_TEAM_ID)),
  Permission.update(Role.team(STAFF_TEAM_ID)),
];

const userHandleTablePermissions = () => [
  ...tablePermissions(),
  Permission.create(Role.users()),
];

const bucketPermissions = () => [
  Permission.read(Role.team(TEAM_ID)),
  Permission.create(Role.team(TEAM_ID)),
  Permission.update(Role.team(TEAM_ID)),
  Permission.delete(Role.team(TEAM_ID)),
  Permission.read(Role.team(STAFF_TEAM_ID)),
  Permission.create(Role.team(STAFF_TEAM_ID)),
  Permission.create(Role.users()),
];

// ---------- rencana schema ----------
const tables = [
  {
    id: 'rooms',
    name: 'Kamar',
    // kos-staff: read only. Status/note edits go through /api/operator/rooms/[id]
    // (API key + field whitelist) so staff can never change base rent.
    permissions: staffReadTablePermissions(),
    columns: [
      { key: 'number', type: 'varchar', size: 16, required: true },
      { key: 'floor', type: 'integer', required: false },
      { key: 'type', type: 'enum', elements: ['studio', '1br', '2br'], required: true },
      { key: 'pricePerMonth', type: 'integer', required: true },
      { key: 'status', type: 'enum', elements: ['empty', 'occupied', 'maintenance'], required: true },
      { key: 'facilities', type: 'text', required: false },
      { key: 'note', type: 'text', required: false },
    ],
    indexes: [{ key: 'idx_number', type: 'unique', attributes: ['number'] }],
  },
  {
    id: 'tenants',
    name: 'Penghuni',
    rowSecurity: true,
    permissions: staffReadTablePermissions(),
    columns: [
      { key: 'name', type: 'varchar', size: 100, required: true },
      { key: 'phone', type: 'varchar', size: 20, required: true },
      { key: 'idNumber', type: 'varchar', size: 32, required: true },
      { key: 'origin', type: 'varchar', size: 100, required: false },
      { key: 'moveInDate', type: 'datetime', required: true },
      { key: 'moveOutDate', type: 'datetime', required: false },
      { key: 'dueDay', type: 'integer', required: true },
      { key: 'idScanFileId', type: 'varchar', size: 64, required: false },
      { key: 'status', type: 'enum', elements: ['active', 'moved_out'], required: true },
      { key: 'userId', type: 'varchar', size: 64, required: false },
      { key: 'roomNumberSnapshot', type: 'varchar', size: 40, required: false },
    ],
    indexes: [
      { key: 'idx_status', type: 'key', attributes: ['status'] },
      { key: 'idx_moveInDate', type: 'key', attributes: ['moveInDate'] },
      { key: 'idx_userId', type: 'key', attributes: ['userId'] },
    ],
  },
  {
    id: 'payments',
    name: 'Pembayaran',
    // kos-staff: read only. Mark-paid/proof edits go through
    // /api/operator/payments/[id] so staff can never change billed amounts.
    permissions: staffReadTablePermissions(),
    columns: [
      { key: 'period', type: 'varchar', size: 7, required: true },
      { key: 'amount', type: 'integer', required: true },
      { key: 'dueDate', type: 'datetime', required: true },
      { key: 'paidDate', type: 'datetime', required: false },
      { key: 'method', type: 'enum', elements: ['transfer', 'cash', 'other'], required: false },
      { key: 'proofFileId', type: 'varchar', size: 64, required: false },
      { key: 'note', type: 'text', required: false },
    ],
    indexes: [
      { key: 'idx_period', type: 'key', attributes: ['period'] },
      { key: 'idx_dueDate', type: 'key', attributes: ['dueDate'] },
    ],
  },
  {
    id: 'addons',
    name: 'Add-ons',
    permissions: staffReadTablePermissions(),
    columns: [
      { key: 'name', type: 'varchar', size: 100, required: true },
      { key: 'description', type: 'text', required: false },
      { key: 'pricePerMonth', type: 'integer', required: true, min: 0 },
      { key: 'isActive', type: 'boolean', required: false, default: true },
    ],
    indexes: [
      { key: 'idx_name', type: 'unique', attributes: ['name'] },
      { key: 'idx_isActive', type: 'key', attributes: ['isActive'] },
    ],
  },
  {
    id: 'room_addons',
    name: 'Add-on Kamar',
    permissions: staffReadTablePermissions(),
    columns: [
      { key: 'pairKey', type: 'varchar', size: 80, required: false },
      { key: 'isActive', type: 'boolean', required: false, default: true },
      { key: 'customPricePerMonth', type: 'integer', required: false, min: 0 },
      { key: 'notes', type: 'text', required: false },
    ],
    indexes: [
      { key: 'idx_pairKey', type: 'unique', attributes: ['pairKey'] },
      { key: 'idx_isActive', type: 'key', attributes: ['isActive'] },
    ],
  },
  {
    id: 'tickets',
    name: 'Tiket',
    rowSecurity: true,
    permissions: ticketTablePermissions(),
    columns: [
      { key: 'reporterUserId', type: 'varchar', size: 64, required: true },
      { key: 'roomNumberSnapshot', type: 'varchar', size: 40, required: false },
      {
        key: 'category',
        type: 'enum',
        elements: ['repair', 'replacement', 'key_request', 'billing', 'other'],
        required: true,
        // Existing projects were created before `billing`; add missing elements in place.
        syncElements: true,
      },
      { key: 'title', type: 'varchar', size: 160, required: true },
      { key: 'description', type: 'text', required: true },
      { key: 'priority', type: 'enum', elements: ['low', 'medium', 'high'], required: false, default: 'medium' },
      { key: 'status', type: 'enum', elements: ['open', 'in_progress', 'resolved', 'closed'], required: false, default: 'open' },
      { key: 'attachmentFileId', type: 'varchar', size: 64, required: false },
      { key: 'adminNotes', type: 'text', required: false },
      { key: 'resolvedAt', type: 'datetime', required: false },
      { key: 'lastMessageAt', type: 'datetime', required: false },
      {
        key: 'lastResponderRole',
        type: 'enum',
        elements: ['admin', 'staff', 'tenant'],
        required: false,
      },
      // Related bill: a plain `payments` row ID, not a relationship. Residents
      // cannot read `payments`, and a relationship would break their reads of
      // their own ticket. The period snapshot labels the bill if it is deleted.
      { key: 'paymentId', type: 'varchar', size: 64, required: false },
      { key: 'paymentPeriodSnapshot', type: 'varchar', size: 7, required: false },
    ],
    indexes: [
      { key: 'idx_reporterUserId', type: 'key', attributes: ['reporterUserId'] },
      { key: 'idx_status', type: 'key', attributes: ['status'] },
      { key: 'idx_category', type: 'key', attributes: ['category'] },
      { key: 'idx_paymentId', type: 'key', attributes: ['paymentId'] },
    ],
  },
  {
    id: 'ticket_messages',
    name: 'Ticket Messages',
    rowSecurity: true,
    permissions: ticketMessageTablePermissions(),
    columns: [
      { key: 'ticketId', type: 'varchar', size: 64, required: true },
      { key: 'senderUserId', type: 'varchar', size: 64, required: true },
      {
        key: 'senderRole',
        type: 'enum',
        elements: ['admin', 'staff', 'tenant'],
        required: true,
      },
      { key: 'senderName', type: 'varchar', size: 120, required: true },
      { key: 'body', type: 'text', required: false },
      { key: 'attachmentFileId', type: 'varchar', size: 64, required: false },
      { key: 'isInternal', type: 'boolean', required: false, default: false },
    ],
    indexes: [
      { key: 'idx_ticketId', type: 'key', attributes: ['ticketId'] },
      { key: 'idx_senderUserId', type: 'key', attributes: ['senderUserId'] },
    ],
  },
  {
    id: 'user_handles',
    name: 'User Handles',
    rowSecurity: true,
    permissions: userHandleTablePermissions(),
    columns: [
      { key: 'authUserId', type: 'varchar', size: 64, required: true },
      { key: 'loginId', type: 'varchar', size: 40, required: true },
      { key: 'customByAdmin', type: 'boolean', required: false, default: false },
      { key: 'avatarFileId', type: 'varchar', size: 64, required: false },
    ],
    indexes: [
      { key: 'idx_authUserId_unique', type: 'unique', attributes: ['authUserId'] },
      { key: 'idx_loginId_unique', type: 'unique', attributes: ['loginId'] },
    ],
  },
  {
    id: 'announcements',
    name: 'Pengumuman',
    // kos-staff: read all only; creates/edits/deletes go through /api/operator/announcements*
    // so ownership (staff edit/delete own only) and createdBy are enforced server-side.
    // Residents have no table-level read and instead fetch filtered active notices from
    // GET /api/portal/announcements so drafts and other rooms' notices stay private.
    permissions: staffReadTablePermissions(),
    columns: [
      { key: 'title', type: 'varchar', size: 120, required: true },
      { key: 'body', type: 'text', required: true },
      {
        key: 'category',
        type: 'enum',
        elements: ['general', 'info', 'maintenance', 'urgent'],
        required: true,
      },
      {
        key: 'service',
        type: 'enum',
        elements: ['wifi', 'water', 'electricity', 'building'],
        required: false,
      },
      { key: 'startsAt', type: 'datetime', required: true },
      { key: 'endsAt', type: 'datetime', required: false },
      { key: 'pinned', type: 'boolean', required: false, default: false },
      { key: 'audience', type: 'enum', elements: ['all', 'rooms'], required: true },
      { key: 'roomIds', type: 'varchar', size: 64, required: false, array: true },
      { key: 'status', type: 'enum', elements: ['draft', 'published', 'archived'], required: true },
      { key: 'createdBy', type: 'varchar', size: 64, required: true },
      { key: 'createdByName', type: 'varchar', size: 120, required: true },
    ],
    indexes: [
      { key: 'idx_status', type: 'key', attributes: ['status'] },
      { key: 'idx_startsAt', type: 'key', attributes: ['startsAt'] },
      { key: 'idx_createdBy', type: 'key', attributes: ['createdBy'] },
    ],
  },
];

// Relationship dibuat terpisah: createTable tidak menerima tipe relationship di server 2.7.x
const relationships = [
  { tableId: 'tenants', key: 'room', relatedTableId: 'rooms', type: 'manyToOne', onDelete: 'restrict' },
  { tableId: 'payments', key: 'tenant', relatedTableId: 'tenants', type: 'manyToOne', onDelete: 'restrict' },
  { tableId: 'room_addons', key: 'room', relatedTableId: 'rooms', type: 'manyToOne', onDelete: 'cascade' },
  { tableId: 'room_addons', key: 'addon', relatedTableId: 'addons', type: 'manyToOne', onDelete: 'restrict' },
  { tableId: 'tickets', key: 'room', relatedTableId: 'rooms', type: 'manyToOne', onDelete: 'setNull' },
  { tableId: 'tickets', key: 'tenant', relatedTableId: 'tenants', type: 'manyToOne', onDelete: 'setNull' },
  {
    tableId: 'ticket_messages',
    key: 'ticket',
    relatedTableId: 'tickets',
    type: 'manyToOne',
    onDelete: 'cascade',
  },
];

// Tabel yang tidak boleh ditulis langsung oleh kos-staff. Izin tabel di atas
// sudah tanpa update; selain itu izin tulis kos-staff di level baris (kalau ada,
// mis. dari versi lama atau diedit manual di Console) dihapus supaya tetap aman
// walaupun row security nanti dinyalakan.
const STAFF_READ_ONLY_TABLE_IDS = ['rooms', 'payments', 'announcements'];
const STAFF_WRITE_PERMISSION = new RegExp(
  `^(create|update|delete|write)\\("team:${STAFF_TEAM_ID}(/[^"]*)?"\\)$`
);

// ---------- data contoh ----------
const rooms = [
  { rowId: 'room-a1', data: { number: 'A1', floor: 1, type: 'studio', pricePerMonth: 1500000, status: 'occupied', facilities: 'AC, kamar mandi dalam' } },
  { rowId: 'room-a2', data: { number: 'A2', floor: 1, type: 'studio', pricePerMonth: 1500000, status: 'occupied', facilities: 'AC, kamar mandi dalam' } },
  { rowId: 'room-b1', data: { number: 'B1', floor: 2, type: '1br', pricePerMonth: 2200000, status: 'empty', facilities: 'AC, dapur kecil' } },
];

const tenants = [
  {
    rowId: 'tenant-budi',
    data: { name: 'Budi Santoso', phone: '081234567890', idNumber: '3201011205960001', origin: 'Bandung', moveInDate: moveInBudi, dueDay: 5, status: 'active', room: 'room-a1' },
  },
  {
    rowId: 'tenant-siti',
    data: { name: 'Siti Rahmawati', phone: '081298765432', idNumber: '3201012308970002', origin: 'Yogyakarta', moveInDate, dueDay: 5, status: 'active', room: 'room-a2' },
  },
];

const payments = [
  {
    rowId: `pay-budi-${period}`,
    data: { tenant: 'tenant-budi', period, amount: 1500000, dueDate, paidDate: `${period}-04`, method: 'transfer' },
  },
  {
    rowId: `pay-siti-${period}`,
    data: { tenant: 'tenant-siti', period, amount: 1500000, dueDate, method: 'transfer', note: 'Belum bayar - data contoh' },
  },
  {
    rowId: `pay-budi-${prev.y}-${String(prev.m).padStart(2, '0')}`,
    data: {
      tenant: 'tenant-budi',
      period: `${prev.y}-${String(prev.m).padStart(2, '0')}`,
      amount: 1500000,
      dueDate: `${prev.y}-${String(prev.m).padStart(2, '0')}-05`,
      paidDate: `${prev.y}-${String(prev.m).padStart(2, '0')}-05`,
      method: 'transfer',
    },
  },
];

const addons = [
  {
    rowId: 'addon-wifi',
    data: { name: 'Wi-Fi', description: 'High-speed shared boarding-house Wi-Fi', pricePerMonth: 100000, isActive: true },
  },
  {
    rowId: 'addon-laundry',
    data: { name: 'Laundry', description: 'Weekly wash & fold laundry service', pricePerMonth: 150000, isActive: true },
  },
  {
    rowId: 'addon-parking',
    data: { name: 'Parking', description: 'Covered motorcycle parking slot', pricePerMonth: 50000, isActive: true },
  },
];

const room_addons = [
  {
    rowId: 'ra-a1-wifi',
    data: { room: 'room-a1', addon: 'addon-wifi', pairKey: 'room-a1:addon-wifi', isActive: true },
  },
  {
    rowId: 'ra-a2-wifi',
    data: { room: 'room-a2', addon: 'addon-wifi', pairKey: 'room-a2:addon-wifi', isActive: true },
  },
  {
    rowId: 'ra-a2-laundry',
    data: { room: 'room-a2', addon: 'addon-laundry', pairKey: 'room-a2:addon-laundry', isActive: true },
  },
];

const seeds = { rooms, tenants, payments, addons, room_addons };

// ---------- dry run ----------
if (DRY_RUN) {
  console.log(JSON.stringify({
    mode: 'dry-run (tidak ada data yang dikirim)',
    database: DB_ID,
    team: TEAM_ID,
    bucket: {
      id: BUCKET_ID,
      fileSecurity: true,
      maximumFileSize: MAX_FILE_SIZE_BYTES,
      allowedFileExtensions: ALLOWED_FILE_EXTENSIONS,
    },
    periode_contoh: period,
    tables: tables.map((t) => ({
      id: t.id,
      name: t.name,
      rowSecurity: Boolean(t.rowSecurity),
      permissions: t.permissions ?? tablePermissions(),
      columns: t.columns.map((c) => c.key),
      indexes: t.indexes.map((i) => i.key),
    })),
    relationships: relationships.map((r) => `${r.tableId}.${r.key} -> ${r.relatedTableId}`),
    sinkron_enum: tables.flatMap((t) =>
      t.columns
        .filter((c) => c.type === 'enum' && c.syncElements)
        .map((c) => ({ column: `${t.id}.${c.key}`, elements: c.elements }))
    ),
    migrasi_izin_staff: {
      tabel_tanpa_update_staff: STAFF_READ_ONLY_TABLE_IDS,
      catatan:
        'updateTable menimpa izin tabel (update team:kos-staff dihapus dari rooms & payments); ' +
        'izin tulis team:kos-staff di level baris pada tabel tersebut juga dihapus. ' +
        'Edit staff lewat /api/operator/rooms/[id] dan /api/operator/payments/[id].',
    },
    seed_rows: Object.fromEntries(Object.entries(seeds).map(([k, v]) => [k, v.length])),
    contoh_row_pembayaran: payments[1].data,
  }, null, 2));
  process.exit(0);
}

// ---------- jalankan ke Appwrite ----------
const { APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY } = process.env;
if (!APPWRITE_ENDPOINT || !APPWRITE_PROJECT_ID || !APPWRITE_API_KEY) {
  console.error('Isi APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, dan APPWRITE_API_KEY di file .env');
  process.exit(1);
}

const client = new Client()
  .setEndpoint(APPWRITE_ENDPOINT)
  .setProject(APPWRITE_PROJECT_ID)
  .setKey(APPWRITE_API_KEY);

const tablesDB = new TablesDB(client);
const teams = new Teams(client);
const storage = new Storage(client);
const isCode = (e, code) => e?.code === code || e?.response?.code === code;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function ensureColumn(tableId, col) {
  try {
    if (col.type === 'varchar') {
      await tablesDB.createVarcharColumn({
        databaseId: DB_ID,
        tableId,
        key: col.key,
        size: col.size,
        required: Boolean(col.required),
        xdefault: col.default ?? null,
        array: Boolean(col.array),
      });
    } else if (col.type === 'text') {
      await tablesDB.createTextColumn({
        databaseId: DB_ID,
        tableId,
        key: col.key,
        required: Boolean(col.required),
        xdefault: col.default ?? null,
      });
    } else if (col.type === 'integer') {
      await tablesDB.createIntegerColumn({
        databaseId: DB_ID,
        tableId,
        key: col.key,
        required: Boolean(col.required),
        min: col.min ?? null,
        max: col.max ?? null,
        xdefault: col.default ?? null,
      });
    } else if (col.type === 'boolean') {
      await tablesDB.createBooleanColumn({
        databaseId: DB_ID,
        tableId,
        key: col.key,
        required: Boolean(col.required),
        xdefault: col.default ?? null,
      });
    } else if (col.type === 'datetime') {
      await tablesDB.createDatetimeColumn({
        databaseId: DB_ID,
        tableId,
        key: col.key,
        required: Boolean(col.required),
        xdefault: col.default ?? null,
      });
    } else if (col.type === 'enum') {
      await tablesDB.createEnumColumn({
        databaseId: DB_ID,
        tableId,
        key: col.key,
        elements: col.elements,
        required: Boolean(col.required),
        xdefault: col.default ?? null,
      });
    }
    console.log(`Kolom ${tableId}.${col.key} ditambahkan.`);
    return true;
  } catch (e) {
    if (!isCode(e, 409)) throw e;
    return false;
  }
}

/**
 * `ensureColumn` never changes a column that already exists. For enum columns
 * marked `syncElements`, add any planned elements the live column is missing.
 * Elements are only ever added here, never removed.
 */
async function syncEnumElements(tableId, col) {
  const live = await tablesDB.getColumn({ databaseId: DB_ID, tableId, key: col.key });
  const current = Array.isArray(live.elements) ? live.elements : [];
  const missing = col.elements.filter((el) => !current.includes(el));
  if (missing.length === 0) return false;
  await tablesDB.updateEnumColumn({
    databaseId: DB_ID,
    tableId,
    key: col.key,
    elements: [...current, ...missing],
    required: Boolean(col.required),
    xdefault: col.required ? null : (col.default ?? null),
  });
  console.log(`Enum ${tableId}.${col.key} ditambah: ${missing.join(', ')}.`);
  return true;
}

async function ensureIndex(tableId, idx) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await tablesDB.createIndex({
        databaseId: DB_ID,
        tableId,
        key: idx.key,
        type: idx.type,
        columns: idx.attributes,
      });
      console.log(`Index ${tableId}.${idx.key} ditambahkan.`);
      return;
    } catch (e) {
      if (isCode(e, 409)) return;
      // Newly added columns on Appwrite Cloud may briefly be in 'processing' status.
      if (isCode(e, 400) && attempt < 3) {
        await sleep(1500);
        continue;
      }
      throw e;
    }
  }
}

try {
  await teams.create({ teamId: TEAM_ID, name: 'Pengelola Kos' });
  console.log(`Team ${TEAM_ID} dibuat.`);
} catch (e) {
  if (!isCode(e, 409)) throw e; // sudah ada -> aman dijalankan ulang
  console.log(`Team ${TEAM_ID} sudah ada.`);
}

try {
  await teams.create({ teamId: STAFF_TEAM_ID, name: 'Penjaga Kos' });
  console.log(`Team ${STAFF_TEAM_ID} dibuat.`);
} catch (e) {
  if (!isCode(e, 409)) throw e;
  console.log(`Team ${STAFF_TEAM_ID} sudah ada.`);
}

try {
  await tablesDB.update({ databaseId: DB_ID, name: 'Kosan' }); // butuh databases.write, bukan databases.read
  console.log(`Database ${DB_ID} sudah ada.`);
} catch (e) {
  if (!isCode(e, 404)) throw e;
  await tablesDB.create({ databaseId: DB_ID, name: 'Kosan' });
  console.log(`Database ${DB_ID} dibuat.`);
}

for (const table of tables) {
  const perms = table.permissions ?? tablePermissions();
  const rowSecurity = Boolean(table.rowSecurity);
  try {
    await tablesDB.updateTable({
      databaseId: DB_ID,
      tableId: table.id,
      name: table.name,
      permissions: perms,
      rowSecurity,
    }); // tables.write saja
    console.log(`Tabel ${table.id} sudah ada, cek kolom/index tambahan...`);
    let addedColumn = false;
    for (const col of table.columns) {
      if (await ensureColumn(table.id, col)) {
        addedColumn = true;
      } else if (col.type === 'enum' && col.syncElements) {
        await syncEnumElements(table.id, col);
      }
    }
    if (addedColumn) await sleep(1500);
    for (const idx of table.indexes) {
      await ensureIndex(table.id, idx);
    }
  } catch (e) {
    if (!isCode(e, 404)) throw e;
    await tablesDB.createTable({
      databaseId: DB_ID,
      tableId: table.id,
      name: table.name,
      // `syncElements` is a local setup flag, not an Appwrite column field.
      columns: table.columns.map((col) => {
        const apiCol = { ...col };
        delete apiCol.syncElements;
        return apiCol;
      }),
      indexes: table.indexes,
      permissions: perms,
      rowSecurity,
    });
    console.log(`Tabel ${table.id} dibuat (${table.columns.length} kolom, ${table.indexes.length} index).`);
  }
}

for (const rel of relationships) {
  try {
    await tablesDB.createRelationshipColumn({
      databaseId: DB_ID,
      tableId: rel.tableId,
      relatedTableId: rel.relatedTableId,
      type: rel.type,
      twoWay: false,
      key: rel.key,
      onDelete: rel.onDelete ?? 'restrict',
    });
    console.log(`Relasi ${rel.tableId}.${rel.key} -> ${rel.relatedTableId} dibuat.`);
  } catch (e) {
    if (!isCode(e, 409)) throw e;
    console.log(`Relasi ${rel.tableId}.${rel.key} sudah ada, dilewati.`);
  }
}

// ---------- migrasi: cabut izin tulis kos-staff di level baris ----------
async function stripStaffRowWritePermissions(tableId) {
  let cursor = null;
  let stripped = 0;
  while (true) {
    const queries = [Query.limit(100), Query.orderAsc('$id')];
    if (cursor) queries.push(Query.cursorAfter(cursor));
    const page = await tablesDB.listRows({ databaseId: DB_ID, tableId, queries });
    for (const row of page.rows) {
      const current = row.$permissions ?? [];
      const kept = current.filter((perm) => !STAFF_WRITE_PERMISSION.test(perm));
      if (kept.length !== current.length) {
        await tablesDB.updateRow({ databaseId: DB_ID, tableId, rowId: row.$id, permissions: kept });
        stripped += 1;
      }
    }
    if (page.rows.length < 100) break;
    cursor = page.rows[page.rows.length - 1].$id;
  }
  return stripped;
}

for (const tableId of STAFF_READ_ONLY_TABLE_IDS) {
  const stripped = await stripStaffRowWritePermissions(tableId);
  console.log(
    stripped > 0
      ? `Izin tulis ${STAFF_TEAM_ID} dicabut dari ${stripped} baris ${tableId}.`
      : `Tabel ${tableId}: tidak ada izin tulis ${STAFF_TEAM_ID} di level baris.`
  );
}

let bucketActionRequired = false;
try {
  await storage.updateBucket({
    bucketId: BUCKET_ID,
    name: 'Kosan Files',
    permissions: bucketPermissions(),
    fileSecurity: true,
    enabled: true,
    maximumFileSize: MAX_FILE_SIZE_BYTES,
    allowedFileExtensions: ALLOWED_FILE_EXTENSIONS,
  });
  console.log(`Bucket ${BUCKET_ID} sudah ada, konfigurasi diperbarui.`);
} catch (e) {
  if (isCode(e, 401) || e?.type === 'general_unauthorized_scope') {
    bucketActionRequired = true;
    console.warn(
      `[ACTION REQUIRED] Bucket ${BUCKET_ID} dilewati: API key belum memiliki scope "buckets.write". ` +
      'Tambahkan scope "buckets.write" pada API key di Appwrite Console lalu jalankan ulang npm run setup.'
    );
  } else if (isCode(e, 404)) {
    await storage.createBucket({
      bucketId: BUCKET_ID,
      name: 'Kosan Files',
      permissions: bucketPermissions(),
      fileSecurity: true,
      enabled: true,
      maximumFileSize: MAX_FILE_SIZE_BYTES,
      allowedFileExtensions: ALLOWED_FILE_EXTENSIONS,
    });
    console.log(`Bucket ${BUCKET_ID} dibuat (fileSecurity: true).`);
  } else {
    throw e;
  }
}

const inserted = {};
for (const [tableId, rows] of Object.entries(seeds)) {
  let count = 0;
  for (const row of rows) {
    try {
      await tablesDB.createRow({ databaseId: DB_ID, tableId, rowId: row.rowId, data: row.data });
      count += 1;
    } catch (e) {
      if (!isCode(e, 409)) throw e; // sudah ada -> aman dijalankan ulang
    }
  }
  inserted[tableId] = count;
}

console.log('\nSelesai. Baris baru:', inserted);
if (bucketActionRequired) {
  console.warn(`Perhatian: Bucket ${BUCKET_ID} belum terprovision (butuh scope buckets.write pada API key).`);
}
console.log('Berikutnya: buat user di Auth > Users, lalu tambahkan ke team kos-admin sebagai owner.');
