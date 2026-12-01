# mission-tracker

CLI kecil untuk memantau status misi testnet dalam satu perintah. Dibangun untuk
kebutuhan harian: cek chain, faucet, dan progres misi tanpa membuka banyak
dashboard.

## Misi yang dipantau

- **FLOP Network testnet** — tinggi blok chain, status faucet, dan pengumuman
  activation/voucher block.
- **KGIWA** — rank, volume, dan estimasi poin di launchpad GIWA Sepolia
  (agregasi event Trade on-chain; snapshot 31 Des 2026).
- **Tzero** — saldo T0, nilai tukarnya ke ETH (quote router launchpad), dan
  poin Season 0 via API resmi (API poin mati sejak 19 Nov 2026, jadi poin
  dilaporkan "tidak tersedia" sampai API pulih; status on-chain tetap jalan).
- **Aura** — poin, counter transaksi, dan streak login harian di launchpad
  LitVM testnet (saldo zkLTC + AURA on-chain; poin/streak via API resmi,
  butuh `AURA_SESSION_COOKIE` — tanpa cookie, poin dilaporkan "tidak
  tersedia" dan status on-chain tetap jalan).
- **vAPI Router** — keterjangkauan endpoint Router, request Router hari ini
  (dari log harian), dan status quest: "Use Router on 5 different days"
  selesai 5/5 (+600 poin, 24–28 Nov 2026), "Try 3 different models" selesai
  (+300 poin), streak 6/7. Modul ini read-only: tidak mengirim chat request
  dan tidak memakai key Router.
- **summary** — menjalankan kelima modul di atas secara paralel dan menampilkan
  semuanya dalam satu tampilan, plus hitungan modul OK dan daftar "perhatian"
  (aksi tertunda / data tidak tersedia, mis. revoke key vAPI, API poin Tzero
  mati, streak Aura). Satu modul yang gagal tidak menggagalkan modul lain.

## Cara pakai

```sh
node src/index.js flop
node src/index.js kgiwa
node src/index.js tzero
node src/index.js aura
node src/index.js vapi
node src/index.js summary
```

Perintah `flop` menampilkan tinggi blok finalisasi FLOP testnet dan status
faucet (apakah sudah bisa klaim). Tanpa argumen, CLI menampilkan bantuan.
Perintah `kgiwa` menampilkan rank, volume, dan estimasi poin EOA di launchpad
KGIWA (GIWA Sepolia) berdasarkan seluruh event Trade on-chain.
Perintah `tzero` menampilkan saldo T0 + nilai tukarnya ke ETH menurut router
launchpad di Base Sepolia, serta poin Season 0 bila API poin merespons.
Perintah `vapi` menampilkan keterjangkauan endpoint Router, apakah sudah ada
request Router hari ini, dan status quest + streak vAPI (read-only, tanpa
key).

## Pengujian

Tes memakai `node:test` bawaan Node (tanpa dependensi eksternal). Formatter
tiap modul diuji dengan data sintetis — data lengkap, data sebagian, dan
keadaan error (RPC/API tidak terjangkau, API poin mati, cookie tidak ada) —
plus uji asap CLI (bantuan dan perintah tak dikenal harus keluar 0 tanpa
menyentuh jaringan).

```sh
npm test
```

## Persyaratan

Node.js 18+. Tidak ada dependensi eksternal — hanya `fetch` bawaan Node.

## Lisensi

MIT.
