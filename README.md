# Kosan Appwrite

Dashboard pengelolaan rumah kos untuk admin, staf, dan penghuni. Data tersimpan di Appwrite Cloud melalui TablesDB.

## Isi repo

- `scripts/setup.mjs` menyiapkan schema TablesDB, relasi, data contoh, dan bucket privat `kos-files`.
- Frontend Next.js menyediakan pengelolaan kamar, penghuni, add-on, pembayaran, tiket, login, dan portal penghuni.
- `functions/monthly-billing` membuat tagihan bulanan; `functions/payment-reminders` mengirim pengingat jatuh tempo.

## Stack

- Next.js 16.4.6, React 19.3.1, TypeScript 7.0.2, Tailwind CSS 4.3.5
- Radix UI 1.8.1 dengan komponen bergaya shadcn/ui
- Appwrite Web SDK 29.5.0 dan Appwrite Cloud TablesDB
- TanStack Query 5.108.4, TanStack Table 9.3.1, Zod 4.6.7

Versi di atas mengikuti `package-lock.json`.

## Menjalankan lokal

```sh
npm install
cp .env.example .env
npm run dev
```

Isi `NEXT_PUBLIC_APPWRITE_ENDPOINT` dan `NEXT_PUBLIC_APPWRITE_PROJECT_ID` untuk frontend. `APPWRITE_ENDPOINT`, `APPWRITE_PROJECT_ID`, dan `APPWRITE_API_KEY` dipakai setup schema serta login server; simpan API key hanya di server, jangan di variabel `NEXT_PUBLIC_*`. ID database dan team dapat diatur melalui `NEXT_PUBLIC_APPWRITE_DATABASE_ID`, `NEXT_PUBLIC_APPWRITE_ADMIN_TEAM_ID`, dan `NEXT_PUBLIC_APPWRITE_STAFF_TEAM_ID`.

Untuk menyiapkan Appwrite Cloud, jalankan `npm run setup:dry` untuk melihat rencana, lalu `npm run setup`. Setup memerlukan variabel server di atas dan scope API key yang tercantum di `.env.example`.
