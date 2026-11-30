# Kosan Appwrite Scheduled Functions

This directory contains the **2 scheduled Appwrite Functions** allowed on **Appwrite Cloud Free** (hard cap: 2 functions total):

1. **`functions/monthly-billing/`** (`monthly-billing`) — Generates monthly `payments` bills for all active tenants on the 1st of every month.
2. **`functions/payment-reminders/`** (`payment-reminders`) — Checks unpaid bills daily and dispatches H-3 and H-1 due-date reminders via Appwrite Messaging.

Both functions pin `node-appwrite` at `32.5.0` and use Appwrite TablesDB (`kosan` database).

---

## 1. Cron Schedules (UTC -> WIB / UTC+7)

Appwrite evaluates Function CRON schedules in **UTC**.

| Function ID | CRON (UTC) | Local Time (WIB / `Asia/Jakarta`) | Purpose |
|---|---|---|---|
| `monthly-billing` | `0 1 1 * *` | 1st of every month at `08:00 WIB` | Create monthly rent + active add-on snapshot bills for `YYYY-MM` |
| `payment-reminders` | `0 2 * * *` | Every day at `09:00 WIB` | Send H-3 and H-1 reminders for unpaid bills (`paidDate` is null/empty) |

---

## 2. Environment Variables & Scopes

Never hardcode API keys in code or `appwrite.json`. Configure secrets only in **Appwrite Console -> Functions -> `<Function>` -> Settings -> Environment Variables** (or use Appwrite's dynamic execution scopes).

### Shared / Automatically Injected by Appwrite
Appwrite automatically injects:
- `APPWRITE_FUNCTION_API_ENDPOINT` (fallback: `APPWRITE_ENDPOINT`)
- `APPWRITE_FUNCTION_PROJECT_ID` (fallback: `APPWRITE_PROJECT_ID`)

If you use a Function API key env var instead of (or alongside) dynamic `scopes`:
- `APPWRITE_API_KEY` — Server API key stored strictly as a secret Function env var.

### Function-Specific Environment Variables

#### `monthly-billing`
- `APPWRITE_DATABASE_ID` — Defaults to `kosan`
- `APPWRITE_ADMIN_TEAM_ID` — Defaults to `kos-admin` (used for row permissions on created `payments` rows)
- `BILLING_TIMEZONE` — Defaults to `Asia/Jakarta`
- `DRY_RUN` — Optional (`true` / `false`, default `false`). Can also pass `{ "dryRun": true }` in manual execution JSON body.
- `BILLING_PERIOD` — Optional `YYYY-MM` override for manual backfill/testing (also accepted via JSON body `{ "period": "2026-12" }`).

Required Scopes (Function Scopes or `APPWRITE_API_KEY`):
- `rows.read`
- `rows.write`

#### `payment-reminders`
- `APPWRITE_DATABASE_ID` — Defaults to `kosan`
- `REMINDER_TIMEZONE` — Defaults to `Asia/Jakarta`
- `DRY_RUN` — Optional (`true` / `false`, default `false`). Can also pass `{ "dryRun": true }` in manual execution JSON body.
- `REMINDER_TODAY` — Optional `YYYY-MM-DD` override for testing (also accepted via JSON body `{ "today": "2026-12-02" }`).

Required Scopes (Function Scopes or `APPWRITE_API_KEY`):
- `rows.read`
- `users.read`
- `targets.read`
- `providers.read`
- `messages.write`

---

## 3. Billing Snapshot & Idempotency Rules

- **Snapshot at billing time**: `payments.amount` is computed once as `room.pricePerMonth + sum(active room_addons)`, honoring `room_addons.customPricePerMonth` and skipping assignments where `room_addons.isActive === false` or catalog `addons.isActive === false` (matching `src/lib/pricing.ts`). Historical `payments.amount` rows are never recalculated or modified.
- **Idempotency**: `monthly-billing` queries existing `payments` rows for the target `YYYY-MM` period and skips any tenant who already has a row for that period.
- **Permissions**: Created `payments` rows grant `read/create/update/delete` only to `Role.team('kos-admin')` — never `Role.any()`.
- **Derived status**: `payments` rows are created with `paidDate` unset (`null`); `payment-reminders` only targets rows where `paidDate` is null/empty.

---

## 4. Connecting an Email / SMS Provider (Appwrite Messaging)

If no Email or SMS provider is enabled yet in Appwrite Messaging, `payment-reminders` runs safely, logs structured reminder payloads to the execution log, and marks each item as `skipped_no_provider`.

To enable live delivery:

1. In **Appwrite Console**, open **Messaging -> Providers -> Add provider**:
   - **Email**: Connect SMTP, Resend, Mailgun, or SendGrid and mark it **Enabled**.
   - **SMS** (optional): Connect Twilio, Vonage, Bird, etc. and mark it **Enabled**.
2. Ensure tenants who should receive notifications have a linked `tenants.userId` pointing to an Appwrite Auth user (with a verified email / phone or Messaging target).
3. Ensure the `payment-reminders` function scopes (or `APPWRITE_API_KEY`) include `users.read`, `targets.read`, `providers.read`, and `messages.write`.

---

## 5. Deploying the 2 Functions to Appwrite Cloud

### Option A — Appwrite CLI
1. Install and log in to the Appwrite CLI:
   ```sh
   npm install -g appwrite-cli
   appwrite login
   ```
2. Set your Appwrite Project ID in root `appwrite.json` (`"projectId": "<YOUR_PROJECT_ID>"`) and verify `"endpoint"` matches your region (e.g., `https://fra.cloud.appwrite.io/v1`).
3. Push the 2 Functions:
   ```sh
   appwrite push functions
   ```
4. In **Appwrite Console -> Functions**, verify both `monthly-billing` and `payment-reminders`:
   - Runtime is `node-22`, entrypoint is `src/main.js`, build command is `npm install`.
   - Cron schedules (`0 1 1 * *` and `0 2 * * *`) are active.
   - Add `APPWRITE_API_KEY` (if not relying solely on dynamic execution scopes) in each function's **Settings -> Environment Variables**.
5. Run a manual execution with `{ "dryRun": true }` in **Console -> Functions -> Execute** before enabling live runs.

### Option B — Manual Console / Git Deploy
1. Create at most **2** functions in **Console -> Functions** with IDs `monthly-billing` and `payment-reminders`, runtime `Node.js 22` (`node-22`), entrypoint `src/main.js`, build command `npm install`, specification `s-0.5vcpu-512mb`.
2. Upload/connect each folder (`functions/monthly-billing` and `functions/payment-reminders`), configure scopes/env vars and cron schedules as listed above, and test with `{ "dryRun": true }`.

---

## 6. Local Verification

Run syntax checks and the built-in `node:test` unit suites locally (no extra test framework required):

```sh
node --check functions/monthly-billing/src/billing.js
node --check functions/monthly-billing/src/main.js
node --check functions/payment-reminders/src/reminders.js
node --check functions/payment-reminders/src/main.js
node --test functions/monthly-billing/tests/billing.test.js functions/payment-reminders/tests/reminders.test.js
```
