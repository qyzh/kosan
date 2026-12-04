/**
 * Safe orphan cleanup audit script for Appwrite Storage bucket `kos-files`.
 *
 * Dry-run by default: lists files in `kos-files` and verifies references across
 * `user_handles.avatarFileId`, `tenants.idScanFileId`, `payments.proofFileId`,
 * `tickets.attachmentFileId`, and `ticket_messages.attachmentFileId`.
 *
 * Usage:
 *   npm run cleanup:orphans              # dry-run audit (no deletions)
 *   npm run cleanup:orphans -- --apply   # delete unreferenced orphan files
 */
import fs from 'node:fs';
import { Client, Query, Storage, TablesDB } from 'node-appwrite';

const HELP = process.argv.includes('--help') || process.argv.includes('-h');
const APPLY = process.argv.includes('--apply');

if (HELP) {
  console.log(`Usage: node scripts/cleanup-orphans.mjs [--apply]

Audits files in the Appwrite Storage bucket (default: kos-files) against
references in user_handles, tenants, payments, tickets, and ticket_messages.

Options:
  --apply    Delete orphaned files from storage (defaults to dry-run)
  -h, --help Show this help message

Required environment variables (.env or .env.local):
  APPWRITE_ENDPOINT (or NEXT_PUBLIC_APPWRITE_ENDPOINT)
  APPWRITE_PROJECT_ID (or NEXT_PUBLIC_APPWRITE_PROJECT_ID)
  APPWRITE_API_KEY (requires rows.read, files.read, and files.write for --apply)
`);
  process.exit(0);
}

function loadEnvFile(relativePath) {
  const url = new URL(relativePath, import.meta.url);
  if (!fs.existsSync(url)) return;
  for (const raw of fs.readFileSync(url, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const at = line.indexOf('=');
    if (at < 0) continue;
    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim().replace(/^["']|["']$/g, '');
    if (key && value && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile('../.env.local');
loadEnvFile('../.env');

const endpoint =
  process.env.APPWRITE_ENDPOINT || process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || '';
const projectId =
  process.env.APPWRITE_PROJECT_ID || process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID || '';
const apiKey = process.env.APPWRITE_API_KEY || '';
const databaseId = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || 'kosan';
const bucketId = process.env.NEXT_PUBLIC_APPWRITE_BUCKET_ID || 'kos-files';

if (!endpoint || !projectId || !apiKey) {
  console.error(
    'Missing Appwrite credentials. Set APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, and APPWRITE_API_KEY in .env or .env.local.'
  );
  process.exit(1);
}

const client = new Client()
  .setEndpoint(endpoint)
  .setProject(projectId)
  .setKey(apiKey);

const tablesDB = new TablesDB(client);
const storage = new Storage(client);

function isCode(error, code) {
  return error?.code === code || error?.response?.code === code;
}

function isUnauthorizedScope(error) {
  const type = String(error?.type ?? '').toLowerCase();
  const message = String(error?.message ?? '').toLowerCase();
  return (
    isCode(error, 401) ||
    isCode(error, 403) ||
    type === 'general_unauthorized_scope' ||
    message.includes('missing scope')
  );
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const REFERENCE_SOURCES = [
  { tableId: 'user_handles', column: 'avatarFileId' },
  { tableId: 'tenants', column: 'idScanFileId' },
  { tableId: 'payments', column: 'proofFileId' },
  { tableId: 'tickets', column: 'attachmentFileId' },
  { tableId: 'ticket_messages', column: 'attachmentFileId' },
];

async function listAllReferencedIds() {
  const referenced = new Set();
  const countsBySource = {};

  for (const { tableId, column } of REFERENCE_SOURCES) {
    let cursorAfter = null;
    let sourceCount = 0;

    while (true) {
      const queries = [Query.limit(100)];
      if (cursorAfter) {
        queries.push(Query.cursorAfter(cursorAfter));
      }

      let response;
      try {
        response = await tablesDB.listRows({
          databaseId,
          tableId,
          queries,
        });
      } catch (error) {
        if (isUnauthorizedScope(error)) {
          console.error(
            `[ERROR] Cannot read table "${tableId}": APPWRITE_API_KEY lacks the "rows.read" scope. ` +
              'Add "rows.read" in Appwrite Console > Overview > API Keys before running an orphan audit.'
          );
          process.exit(1);
        }
        if (isCode(error, 404)) {
          console.warn(`[WARN] Table "${tableId}" was not found; skipping.`);
          break;
        }
        throw error;
      }

      const rows = response.rows ?? [];
      for (const row of rows) {
        const value = row?.[column];
        if (typeof value === 'string' && value.trim()) {
          referenced.add(value.trim());
          sourceCount += 1;
        }
      }

      if (rows.length < 100) break;
      cursorAfter = rows[rows.length - 1]?.$id ?? null;
      if (!cursorAfter) break;
    }

    countsBySource[`${tableId}.${column}`] = sourceCount;
  }

  return { referenced, countsBySource };
}

async function listAllBucketFiles() {
  const files = [];
  let cursorAfter = null;

  while (true) {
    const queries = [Query.limit(100)];
    if (cursorAfter) {
      queries.push(Query.cursorAfter(cursorAfter));
    }

    let response;
    try {
      response = await storage.listFiles({
        bucketId,
        queries,
      });
    } catch (error) {
      if (isUnauthorizedScope(error)) {
        console.error(
          `[ERROR] Cannot list files in bucket "${bucketId}": APPWRITE_API_KEY lacks the "files.read" scope. ` +
            'Add "files.read" (and "files.write" to use --apply) in Appwrite Console > Overview > API Keys.'
        );
        process.exit(1);
      }
      if (isCode(error, 404)) {
        console.error(
          `[ERROR] Storage bucket "${bucketId}" was not found. Run "npm run setup" first.`
        );
        process.exit(1);
      }
      throw error;
    }

    const batch = response.files ?? [];
    files.push(...batch);

    if (batch.length < 100) break;
    cursorAfter = batch[batch.length - 1]?.$id ?? null;
    if (!cursorAfter) break;
  }

  return files;
}

async function main() {
  console.log(
    `Mode: ${APPLY ? 'APPLY (orphaned files will be deleted)' : 'DRY RUN (no files will be deleted)'}`
  );
  console.log(`Database: ${databaseId} | Bucket: ${bucketId}\n`);

  const [{ referenced, countsBySource }, files] = await Promise.all([
    listAllReferencedIds(),
    listAllBucketFiles(),
  ]);

  const orphans = files.filter((file) => !referenced.has(file.$id));
  const orphanBytes = orphans.reduce((sum, file) => sum + (Number(file.sizeOriginal) || 0), 0);

  console.log('Reference counts:');
  for (const [source, count] of Object.entries(countsBySource)) {
    console.log(`  - ${source}: ${count}`);
  }
  console.log(`\nBucket files: ${files.length}`);
  console.log(`Unique referenced IDs: ${referenced.size}`);
  console.log(`Orphaned files: ${orphans.length} (${formatBytes(orphanBytes)})`);

  if (orphans.length === 0) {
    console.log('\nNo orphaned files found.');
    return;
  }

  console.log('\nOrphaned files:');
  for (const file of orphans) {
    console.log(
      `  - ${file.$id} | ${file.name} | ${file.mimeType || 'unknown'} | ${formatBytes(file.sizeOriginal)} | ${file.$createdAt}`
    );
  }

  if (!APPLY) {
    console.log(
      `\nDry run complete. Re-run with "npm run cleanup:orphans -- --apply" to delete ${orphans.length} orphaned file(s).`
    );
    return;
  }

  console.log('\nDeleting orphaned files...');
  let deleted = 0;
  let failed = 0;

  for (const file of orphans) {
    try {
      await storage.deleteFile({ bucketId, fileId: file.$id });
      deleted += 1;
      console.log(`  [DELETED] ${file.$id} (${file.name})`);
    } catch (error) {
      if (isUnauthorizedScope(error)) {
        console.error(
          `\n[ERROR] Cannot delete "${file.$id}": APPWRITE_API_KEY lacks the "files.write" scope. ` +
            'Add "files.write" in Appwrite Console > Overview > API Keys and re-run with --apply.'
        );
        process.exit(1);
      }
      if (isCode(error, 404)) {
        console.warn(`  [SKIPPED] ${file.$id} was already deleted.`);
        continue;
      }
      failed += 1;
      console.error(`  [FAILED] ${file.$id}: ${error?.message || String(error)}`);
    }
  }

  console.log(`\nCleanup finished. Deleted: ${deleted}, Failed: ${failed}.`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('[ERROR]', error?.message || error);
  process.exit(1);
});
