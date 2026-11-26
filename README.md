# mission-tracker

CLI kecil untuk memantau status misi testnet dalam satu perintah. Dibangun untuk
kebutuhan harian: cek chain, faucet, dan progres misi tanpa membuka banyak
dashboard.

## Misi yang dipantau

- **FLOP Network testnet** — tinggi blok chain, status faucet, dan pengumuman
  activation/voucher block.
- **KGIWA** — rank, volume, dan estimasi poin di launchpad GIWA Sepolia
  (agregasi event Trade on-chain; snapshot 31 Des 2026).
- Tzero, Aura, dan lainnya menyusul sebagai modul terpisah.

## Cara pakai

```sh
node src/index.js flop
node src/index.js kgiwa
```

Perintah `flop` menampilkan tinggi blok finalisasi FLOP testnet dan status
faucet (apakah sudah bisa klaim). Tanpa argumen, CLI menampilkan bantuan.
Perintah `kgiwa` menampilkan rank, volume, dan estimasi poin EOA di launchpad
KGIWA (GIWA Sepolia) berdasarkan seluruh event Trade on-chain.

## Persyaratan

Node.js 18+. Tidak ada dependensi eksternal — hanya `fetch` bawaan Node.

## Lisensi

MIT.
