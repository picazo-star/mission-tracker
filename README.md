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

## Cara pakai

```sh
node src/index.js flop
node src/index.js kgiwa
node src/index.js tzero
node src/index.js aura
```

Perintah `flop` menampilkan tinggi blok finalisasi FLOP testnet dan status
faucet (apakah sudah bisa klaim). Tanpa argumen, CLI menampilkan bantuan.
Perintah `kgiwa` menampilkan rank, volume, dan estimasi poin EOA di launchpad
KGIWA (GIWA Sepolia) berdasarkan seluruh event Trade on-chain.
Perintah `tzero` menampilkan saldo T0 + nilai tukarnya ke ETH menurut router
launchpad di Base Sepolia, serta poin Season 0 bila API poin merespons.

## Persyaratan

Node.js 18+. Tidak ada dependensi eksternal — hanya `fetch` bawaan Node.

## Lisensi

MIT.
