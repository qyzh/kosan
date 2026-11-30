# Kosan Appwrite — setup awal

Schema + data contoh untuk dashboard kosan di **Appwrite Cloud Free** memakai **TablesDB** (Appwrite 2.x).

## Kenapa desain ini ramah Free plan

| Kebutuhan | Desain kita | Alasan |
|---|---|---|
| Database | 1 database (`kosan`), 3 tabel | Free: >1 database per project dinonaktifkan |
| Storage | 1 bucket (dibuat nanti) | Free membatasi bucket; cukup satu untuk KTP + bukti bayar |
| Function | maks. 2 | Cukup untuk (1) generate tagihan bulanan, (2) reminder |
| Bandwidth | ~5 GB/bln | Dashboard kecil, bukan masalah |
| Backup | tidak ada di Free | Ekspor data rutin lewat Console/CLI |

Catatan: beberapa tracker limit mencatat project Free di-pause setelah ~7 hari tanpa aktivitas development di Console (traffic user saja tidak cukup). Ini tidak tercantum di halaman billing resmi yang gua baca, jadi **cek sendiri** di Console kamu. Kalau project sering dipakai produksi, pertimbangkan upgrade atau buka Console berkala.

## Status (30 Nov 2026)

Setup remote **sudah berhasil dijalankan** di Cloud Free: team `kos-admin`, database `kosan`, 3 tabel, 2 relasi, dan 8 baris data contoh. Dijalankan ulang sekali lagi → `0` baris baru, jadi idempotent. Server Appwrite: 2.7.2. SDK: `node-appwrite@32.5.0` (wajib untuk Node 26).

## Cara pakai

1. Di Console Appwrite: buka project → **Settings** → salin **API endpoint** dan **Project ID**.
2. **Overview → API Keys → Create API Key**, centang scope:
   `databases.write`, `tables.write`, `columns.write`, `rows.read`, `rows.write`, `teams.write`.
3. Salin `.env.example` jadi `.env`, isi tiga variabel tersebut.
4. Jalankan:
   ```sh
   npm install
   npm run setup:dry   # cek rencana, tanpa kirim apa-apa
   npm run setup       # buat team, database, tabel, index, dan data contoh
   ```
5. Buat akun pengelola di **Auth → Users**, lalu masuk ke team `kos-admin` dengan role `owner`.
6. Cek di **Databases → kosan**: harus ada tabel `Kamar`, `Penghuni`, `Pembayaran` berisi data contoh.

Script ini idempotent: bisa dijalankan ulang, tabel/baris yang sudah ada dilewati.

## Struktur data

```
rooms     number, floor, type, pricePerMonth, status, facilities, note
tenants   name, phone, idNumber, origin, moveInDate, moveOutDate,
          dueDay, idScanFileId, status, -> room
payments  -> tenant, period (YYYY-MM), amount, dueDate, paidDate,
          method, proofFileId, note
```

Aturan penting:
- `status` lunas/telat = turunan dari `dueDate` vs `paidDate`, jangan input manual.
- `payments.amount` adalah snapshot harga saat tagihan dibuat, jangan dihitung ulang dari `rooms.pricePerMonth`.
- Semua tabel hanya bisa diakses role team `kos-admin` — jangan pakai `Role.any()`.

## Kalau Console kamu masih pakai istilah lama

Kalau menu yang muncul **Databases → Collections → Documents** (bukan Tables/Columns/Rows), berarti project kamu masih API lama. Kasih tahu gua — script-nya perlu diganti ke service `Databases` (`createCollection`, `createAttribute`, `createDocument`). Konsep data/modelnya tetap sama.

## Troubleshooting

- `TypeError: fetch failed` dengan cause `invalid onError method` → `node-appwrite@19.x` tidak kompatibel dengan Node 26. Fix: `npm install node-appwrite@32.5.0`.
- `missing scopes (["..."])` → tambahkan scope yang diminta di Console → Overview → API Keys → edit key. Script sengaja hanya butuh scope write supaya key tetap minimal.
- `The maximum number of databases allowed ... has reached` saat rerun → script sekarang cek eksistensi pakai `update` / `updateTable` (butuh scope write), bukan `create`.
- `Invalid type for attribute 'room': relationship` → server 2.7.x menolak relationship inline di `createTable`; script sekarang memanggil `createRelationshipColumn` setelah semua tabel dibuat.

## Langkah berikutnya

1. Scaffold frontend: Next.js + TS + Tailwind + shadcn/ui.
2. Login pakai Appwrite Auth, cek role team `kos-admin`.
3. CRUD kamar & penghuni (client SDK untuk operasi user).
4. Modul pembayaran + upload bukti ke Storage bucket private.
5. Function terjadwal: generate tagihan tiap tanggal 1 + reminder H-3/H-1.
6. Dashboard ringkasan: okupansi, pemasukan bulan ini, jatuh tempo terdekat.
