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
- **PEXEL (PEX)** — watch-only di BSC: harga, likuiditas total, volume 24j,
  dan transaksi 24j via DexScreener, dengan alert di ambang standing order
  (likuiditas $1.000, pergerakan harga 50% dalam 24j, volume 24j $1.000).
  Harga selalu ditampilkan bersama likuiditas karena likuiditas token ini
  sangat kecil (~$5) sehingga harga tampil tidak bisa dipercaya; pair
  utama = pair likuiditas tertinggi, dipakai konsisten agar pergantian pair
  tidak terbaca sebagai lonjakan harga. Tidak pernah dibeli/dijual.
- **Firstprint** — Season 2: poin (saldo), streak klaim harian, prediksi
  terbuka + stake, poin season, dan saldo TestFPT on-chain (Solana testnet).
  Poin/streak via API resmi, butuh cookie sesi dari
  `~/workspace/firstprint/session.json` (akun edenpikaso) — tanpa sesi, poin
  dilaporkan "tidak tersedia" dan saldo TestFPT tetap dibaca bila wallet
  diketahui; tanpa wallet pun modul tetap melaporkan poin dari API.
- **Loqua** — check-in harian +300 poin, 10 chat/hari, dan status pengumuman
  snapshot, dibaca dari file run harian cron loqua-daily-auto (tanpa
  jaringan). Chat tidak menambah poin terlihat — dilaporkan apa adanya.
- **MetaFishtank** — drawfish harian Season 2 (berakhir 16 Des 2026): FP
  hari ini (tugas + tank), valid days (syarat airdrop 14 hari, sudah
  terlampaui), saldo FP, dan status tiap tugas (care/patrol/kuis/neighbor),
  dibaca dari file run harian cron metafishtank-daily-routine (tanpa
  jaringan). Patrol gagal di server (422) dilaporkan apa adanya — cron
  mencoba lagi besok, bukan error modul.
- **summary** — menjalankan kesebelas modul di atas secara paralel dan menampilkan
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
node src/index.js pexel
node src/index.js firstprint
node src/index.js lithium
node src/index.js loqua
node src/index.js metafishtank
node src/index.js summary
```

Perintah `pexel` menampilkan harga PEXEL dari pair likuiditas tertinggi di
DexScreener, likuiditas total semua pair, volume dan transaksi 24j, plus
alert bila ada ambang standing order yang terlampaui. Bila API tidak
terjangkau, modul melaporkan error tanpa menggagalkan modul lain di summary.

Perintah `flop` menampilkan tinggi blok finalisasi FLOP testnet dan status
faucet (apakah sudah bisa klaim). Tanpa argumen, CLI menampilkan bantuan.
Perintah `kgiwa` menampilkan rank, volume, dan estimasi poin EOA di launchpad
KGIWA (GIWA Sepolia) berdasarkan seluruh event Trade on-chain. Agregasi
Trade di-cache lokal di `.cache/kgiwa-scan.json` (tidak ikut ke repo):
run berikutnya hanya memindai blok baru sejak blok terakhir yang tersimpan,
jadi `kgiwa` tetap cepat walau riwayat chain membesar. Cache yang lebih tua
dari 7 hari otomatis divalidasi ulang dengan pemindaian penuh — hasil penuh
dibandingkan dengan agregasi cache lama dan selisihnya dilaporkan sebagai
drift, supaya event yang terlewat atau reorg ketahuan. `kgiwa --full`
memaksa pemindaian penuh kapan pun. Hapus file cache itu untuk memaksa
pemindaian penuh dari awal.
Perintah `tzero` menampilkan saldo T0 + nilai tukarnya ke ETH menurut router
launchpad di Base Sepolia, serta poin Season 0 bila API poin merespons.
Perintah `vapi` menampilkan keterjangkauan endpoint Router, apakah sudah ada
request Router hari ini, dan status quest + streak vAPI (read-only, tanpa
key).
Perintah `firstprint` menampilkan poin (saldo), streak klaim harian, prediksi
terbuka + stake, poin season, dan saldo TestFPT on-chain. Poin di sini
adalah saldo — stake prediksi menguranginya, dan poin season baru masuk
saat prediksi settle.
Perintah `dialectica` menampilkan jawaban terverifikasi atas 7 pertanyaan
Edy (Q1–Q7) lewat CLI `trued` publik — monitor-only, tanpa sesi login dan
tanpa saldo $TRUED (saldo hanya terbaca lewat browser).
Perintah `lithium` menampilkan saldo wallet on-chain di LitVM testnet
(lithUSDC/lithUSDT/zkLTC + nonce EOA) dan run harian 25 tx terakhir dari
`daily-log.md` beserta verdict posisi bersih (supply 0, borrow 0,
collateral 0,1 zkLTC per market). Posisi market tidak dibaca via eth_call
di modul ini karena selector Comet-nya belum terverifikasi di VM — posisi
diambil dari log harian yang ditulis skrip harian setelah verifikasi
on-chain, dan dilabeli sebagai "dari log".

## Pengujian

Tes memakai `node:test` bawaan Node (tanpa dependensi eksternal). Formatter
tiap modul diuji dengan data sintetis — data lengkap, data sebagian, dan
keadaan error (RPC/API tidak terjangkau, API poin mati, cookie tidak ada) —
plus uji asap CLI (bantuan dan perintah tak dikenal harus keluar 0 tanpa
menyentuh jaringan), uji guard timeout summary (`runWithTimeout` +
badge TIMEOUT), dan uji cache pemindaian KGIWA (serialisasi BigInt,
penggabungan agregasi, cache rusak -> pemindaian penuh, TTL cache 7 hari +
stempel waktu dari mtime file lama, baris format scan penuh saat cache
kedaluwarsa / dipaksa `--full` / drift bukan nol).

Semua fetch memakai `AbortSignal.timeout` (FLOP 15 dtk, KGIWA 30 dtk,
PEXEL 15 dtk, sisanya mengikuti modulnya) supaya request yang menggantung
tidak menahan CLI selamanya; `summary` membatasi tiap modul 90 dtk dan
melaporkan modul yang kehabisan waktu sebagai TIMEOUT, bukan menggagalkan
modul lain.

```sh
npm test
```

## Persyaratan

Node.js 18+. Tidak ada dependensi eksternal — hanya `fetch` bawaan Node.

## Lisensi

MIT.
