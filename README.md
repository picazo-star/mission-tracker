# mission-tracker

CLI kecil untuk memantau status misi testnet dalam satu perintah. Dibangun untuk
kebutuhan harian: cek chain, faucet, dan progres misi tanpa membuka banyak
dashboard.

## Misi yang dipantau

- **FLOP Network testnet** — tinggi blok chain, status faucet, dan pengumuman
  activation/voucher block.
- **KGIWA** — rank, volume, dan estimasi poin di launchpad GIWA Sepolia
  (agregasi event Trade on-chain; snapshot 31 Des 2026), plus rincian
  beli/jual, total fee Trade, dan selisih `totalVolume()` kontrak terhadap
  agregasi log (rekonsiliasi volume, lihat bawah).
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
- **DecaLabs** — rewards: poin, level, streak mingguan (berisiko bila
  belum ada poin minggu ini), dan task yang masih terbuka beserta sisa
  waktu tenggatnya, dibaca dari file state cron pengecekan
  (`decalabs-seen-tasks.json`, tanpa jaringan). Task X/medsos adalah
  langkah Edy sendiri (agen tidak posting ke X) dan task berbayar
  ditandai SKIP sesuai aturan free-only; task terbuka yang tutup
  <24 jam ditandai MENDESAK. Data cek terakhir >6 jam ditandai BASI.
- **Gamatiles** — launchpad testnet GIWA Sepolia: tile terakhir yang
  di-launch run harian otomatis (nama/ticker/call id/first trade), total
  tile tercatat, saldo ETH GIWA Sepolia, dan sisa hari kiln (diperkirakan
  tutup 23 Des 2026), dibaca dari file catatan tile cron harian (tanpa
  jaringan). Heat tidak terbaca lewat API publik — dilaporkan apa adanya.
  Launch terakhir >= 2 hari lalu ditandai BASI (run harian terlewat).
- **Polyester** — DEX spot testnet (paper funds): rutinitas harian 10 trade
  BTC-USDT + 10 swap, tiap leg minimal 3.000 USDT, dibaca dari file hasil
  run harian cron (tanpa jaringan/API key). Status selain "completed",
  notional leg di bawah minimum, dan run yang bukan hari ini (BASI)
  ditandai apa adanya; klaim reward harian adalah langkah manual di
  aplikasi dan tidak terbaca modul.
- **Lightchain** — AI testnet chain 8200 (LCAI): saldo + nonce EOA, blok
  terakhir, dan keberadaan kode kontrak ter-deploy + eth_call return 42,
  dibaca read-only via RPC publik. Saldo di bawah 0,5 LCAI ditandai RENDAH
  (klaim faucet 2 LCAI/24 jam); kontrak tanpa kode menandakan chain
  mungkin di-reset. Tidak ada quest/poin resmi (cek 14 Des 2026).
- **ASI Chain** — testnet blockDAG non-EVM (ASI): saldo wallet dan
  kelayakan klaim faucet (100 ASI tanpa cooldown, hanya bila saldo di
  bawah ceiling 1.500 ASI), dibaca read-only via API faucet publik.
  Saldo di bawah 10 ASI ditandai RENDAH. Tidak ada quest/poin resmi
  (cek 14 Des 2026); modul tidak mengklaim faucet dan tidak memakai
  private key.
- **BuzzChain** — validator testnet di Ethereum Sepolia ($BUZZ): seat
  NFT #2842 ter-stake di Vault, pending reward, saldo BUZZ EOA, total
  seat, dan blok sequencer terakhir, dibaca read-only via RPC publik.
  Pending >= 1 BUZZ ditandai SIAP KLAIM (ambang klaim rutinitas harian);
  seat yang tidak lagi atas nama EOA ditandai apa adanya. Sequencer
  macet di blok 698 sejak 27 Nov 2026; snapshot/BGE belum diumumkan
  (cek 16 Des 2026). Modul tidak mengklaim reward.
- **nilly** — launchpad testnet Base Sepolia: trade harian 0,0001 ETH
  (beli token baru tiap hari, +20 poin/hari trade), dibaca dari
  `daily-state.json` + `daily-log.md` run harian otomatis (tanpa jaringan).
  Poin resmi hanya terbaca lewat profil browser (verifikasi mingguan,
  indexing lag ~20 poin) — modul menampilkan estimasi poin log beserta
  verifikasi profil terakhir, progres graduation koin Edy, dan menandai
  BASI bila trade terakhir >= 2 hari lalu serta state/log tidak sinkron.
  Tanpa launch/graduation/takeover/claim otomatis.
- **Kenomic** — platform launch token AI testnet Arbitrum Sepolia
  (chain 421614): saldo ETH EOA (gas), saldo K2USD (modal trade/launch,
  mint harian maks 50.000), dan saldo NASGR (token Nasgor Edy, launch
  19 Des 2026; saldo 0 = alokasi creator vesting), dibaca read-only via
  RPC publik dengan fallback (RPC resmi menolak 403 dari VM). Poin/rank
  hanya terbaca lewat API terautentikasi — modul tidak memakai cookie
  sesi, jadi poin ditampilkan sebagai catatan terverifikasi terakhir
  bertanggal (4.678, rank #11.165 per 19 Des 2026). ETH < 0,01 atau
  K2USD < 1.000 ditandai RENDAH.
- **GlobalMPC** — mining/quest harian otomatis penuh (signing lokal EOA,
  relayer opBNB): run log harian, rentetan hari terblokir HTTP 429 Vercel
  Security Checkpoint (sejak 15 Des 2026; cek harian saja tanpa workaround
  sesuai keputusan Edy 19 Des), dan state terverifikasi terakhir (quest
  17/22, energy/Crew 131 per 14 Des 2026), dibaca dari file run log cron
  (tanpa jaringan). Run terakhir >= 2 hari lalu ditandai BASI; $MPC belum
  terbit (cek 19 Des 2026).
- **ZentraOne** — quest harian otomatis di app beta/simulasi Canton
  Network (XP jadi $ZNT di akhir season): XP, peringkat, Quest Progress,
  dan quest Open yang selesai pada run terakhir, dibaca dari baris catatan
  run harian cron di file memori harian (tanpa jaringan; XP live hanya
  terbaca lewat sesi browser). Baris turunan [event]/[fact] dilewati supaya
  satu run tidak terhitung dua kali; Quest Progress belum tuntas dan
  catatan run >= 2 hari lalu (BASI) ditandai apa adanya.
- **Crytex** — bonus gratis + staking CTX (rutinitas otomatis 6 jam:
  klaim profit stake, spin Mystery Box gratis, stake ulang hanya bila
  CTX bebas >= 1.000, withdraw hanya bila USD bebas >= $10 via BEP20;
  tanpa deposit/fee): saldo USD/CTX bebas, staking, dan total claimed
  run terakhir, dibaca dari baris catatan run 6 jam di file memori
  harian (tanpa jaringan; saldo live hanya terbaca lewat sesi browser).
  Bonus/CTX internal dan belum bisa ditarik menurut docs resmi Crytex —
  tidak pernah dilaporkan sebagai uang tunai; catatan run >= 2 hari
  lalu ditandai BASI.
- **Asentum** — testnet (chain 1423): XP, rank, streak, saldo ASE, dan
  status quest check-in/dig ASE Vegas run terakhir, dibaca dari baris
  catatan run harian di file memori harian (tanpa jaringan; XP live
  hanya terbaca lewat sesi browser dashboard). Saldo >= 5 ASE ditandai
  SIAP Wormhole City Practice; faucet dashboard yang ditolak (X
  strength belum ter-skor) dan catatan run >= 2 hari lalu (BASI)
  ditandai apa adanya. Stake ASE mainnet berbayar dilewati.
- **Xcroll** — quest harian otomatis sampai snapshot (check-in web +
  misi sosial klik-link; onchain daily check-in +60P dan vote poll
  +40P hanya gas BNB, value 0, maks 0,0003 BNB/hari): poin, misi
  selesai/total, dan hari check-in web run terakhir, dibaca dari
  baris catatan run harian di file memori harian (tanpa jaringan;
  poin live hanya terbaca lewat sesi browser, sesi API httpOnly).
  Reply X harian dan Telegram daily message adalah langkah Edy,
  misi app hanya di app mobile, dan leg onchain yang berhenti di
  dialog wallet ekstensi ditandai apa adanya. Akhir season belum
  pasti (halaman 4 Jan 2027 vs API 17 Jan 2027); catatan run >= 2
  hari lalu ditandai BASI.
- **Seasons** — Holiday check-in Solana (s.d. 2 Jan 2027, double
  rewards 25 Des 2026–2 Jan 2027): streak, reward hari ini, total dan
  claimable $SEAS run terakhir, dibaca dari baris catatan run harian
  di file memori harian (tanpa jaringan; klaim butuh tanda tangan
  wallet Edy dan tercatat on hold karena wallet under review tim
  Seasons — modul tidak pernah mengklaim). Check-in yang gagal
  Turnstile dan menunggu check-in manual Edy, bonus yang belum
  diterima, dan catatan run >= 2 hari lalu (BASI) ditandai apa adanya.
- **VPERP** — perp DEX testnet di VCore L1 (chain 20261028):
  rutinitas harian 10 trade mengikuti arah market (margin 50 tUSDC,
  leverage 20x, TP +8% margin / SL -5% / maks 12 menit), dibaca dari
  `state.json` runner harian (tanpa jaringan/private key; modul
  tidak membuka/menutup posisi). Posisi yang masih terbuka
  (orphan runner mati, tanpa monitoring TP/SL lokal), state basi,
  dan status ambang volume referral 10.000 USDC ditandai apa
  adanya; rank kompetisi dari snapshot per jam bisa tertinggal
  dari trade terakhir.
- **RaveNet** — misi testnet multi-jaringan (Base/Ethereum/Arbitrum
  Sepolia) untuk PTS (maks ~520 PTS/hari): tx harian runner (3 swap +
  2 vault + 1 bridge + 1 self-tx) dibaca dari `state-YYYY-MM-DD.json`
  terbaru di `~/workspace/ravenet/` (tanpa jaringan/private key/cookie
  sesi; modul tidak mengirim tx/record/verify/claim). Tx yang belum
  tercatat ke backend ditandai menunggu record+verify+claim Edy di
  wallet app (sesi resmi; sign-in Turnstile + wallet extension-only),
  dan state basi (>= 2 hari) ditandai apa adanya.
- **Blink** — rutinitas harian testnet Solana di app.blink.trade
  (faucet Deposit, Enable Trading, lalu Spot/Perp/UP-DOWN/Coin
  Race/Vault jumlah kecil): equity, volume, dan fitur yang dicoba
  run terakhir dibaca dari catatan run harian cron di
  `~/workspace/blink/README.md` (tanpa jaringan/login; equity live
  hanya terbaca lewat sesi browser kode email Privy). Tidak ada
  poin/quest/referral/snapshot per 27 Des 2026 — bila catatan run
  menyebutnya tanpa "tidak ada", ditandai untuk dicek; catatan
  >= 2 hari lalu ditandai BASI dan fitur belum 5/5 apa adanya.
- **Writ.fi** — opsi BTC testnet GIWA Sepolia (chain 91342): posisi
  harian runner (maks 6/hari, 0,001 BTC, strike OTM) dibaca dari
  `~/workspace/writ/state.json` (tanpa jaringan/private key; modul
  tidak menulis opsi). Put/call, strike, total premi test USDC, dan
  expiry terdekat dilaporkan apa adanya; posisi < 6/6 dan state basi
  (>= 2 hari) ditandai. Poin WP live butuh sesi SIWE; quest sosial
  X 02–11 (800 WP) adalah langkah Edy sendiri.
- **Ammora** — Builder Program GIWA Sepolia (chain 91342): Picazo
  Launchpad Config #229 (fee 1%); rutinitas harian meluncurkan 1 token
  di bawah Config itu, membeli sedikit di curve, dan mengklaim fee
  creator+partner, dibaca dari `~/workspace/ammora/state.json` (tanpa
  jaringan/private key; modul tidak meluncurkan/membeli/mengklaim).
  Hari hanya lengkap bila launch+buy+klaim ada dan claimable sesudah
  klaim 0; total token (termasuk MUSENG awal), total fee terklaim
  WETH, saldo GIWA, dan state basi (>= 2 hari) dilaporkan apa adanya.
  Tidak ada quest/poin/snapshot resmi; leaderboard belum terdaftar.
- **Cancore Genesis** — program poin mainnet (trading berbayar di-skip
  sesuai free-only; hanya Genesis Voice/referral yang dipantau): PTS,
  rank, rincian poin, drop mingguan berikutnya, dan tenggat task
  Genesis Voice dari catatan pantau mingguan Senin di
  `~/workspace/cancore/README.md` (tanpa jaringan/sesi; modul tidak
  trade dan tidak posting X). Cek terakhir >9 hari ditandai BASI;
  jumlah rincian yang tidak sama dengan total PTS ditandai apa adanya.
- **Bullshot/Bullgem** — misi testnet harian sampai snapshot (QUEST
  klik-Start + klaim XP, MINING maksimal, akun wallet EOA): run terakhir,
  rentetan hari login terblokir, dan keadaan akun terakhir terverifikasi
  (22 Des 2026: Level 3, 397/520 XP, 1.780 GEMS) dibaca dari catatan run
  harian cron di file memori harian (tanpa jaringan; modul tidak login dan
  tidak deposit). Login terblokir sejak 23 Des 2026 — pairing WalletConnect
  disetujui signer lokal tetapi situs tetap guest "Not connected" (dugaan
  IndexedDB origin rusak) — jadi angka guest Level 1/0 XP tidak pernah
  dilaporkan sebagai keadaan akun; catatan run >= 2 hari lalu ditandai BASI.
- **Verio** — misi poin harian sampai snapshot (wallet EOA, hanya fee
  jaringan Base; deposit/stake/credits dilarang): total poin beserta
  rincian quest vs counted, kelengkapan quest harian (check-in on-chain,
  spotChange, hunt; kunci tanggal UTC), streak check-in, kemajuan
  fiveFinds, dan publish dataset/model terakhir dibaca dari
  `~/workspace/verio/state.json` (tanpa jaringan/sesi; modul tidak login
  dan tidak mengirim transaksi). State >= 2 hari tidak diperbarui
  ditandai BASI.
- **summary** — menjalankan tiga puluh tiga modul di atas secara paralel dan menampilkan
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
node src/index.js decalabs
node src/index.js gamatiles
node src/index.js polyester
node src/index.js lightchain
node src/index.js asichain
node src/index.js buzzchain
node src/index.js nilly
node src/index.js kenomic
node src/index.js globalmpc
node src/index.js zentraone
node src/index.js crytex
node src/index.js asentum
node src/index.js xcroll
node src/index.js seasons
node src/index.js vperp
node src/index.js ravenet
node src/index.js blink
node src/index.js writ
node src/index.js ammora
node src/index.js cancore
node src/index.js bullshot
node src/index.js verio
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
Perintah `kgiwa` juga menampilkan rincian beli/jual, total fee Trade (kata
ke-3 event Trade, ~1% dari ethAmount), dan selisih antara `totalVolume()`
kontrak dengan agregasi log. Selisih ini diselidiki 11 Des 2026: selisih
BUKAN fee (fee kumulatif 5 Des ~557,6 ETH, lebih kecil dari selisih
1.057,5 ETH — dan irisan dengan selisih 0 tetap memuat fee), BUKAN volume
sebelum pemindaian (0 event Trade di blok 40.000.000–41.639.999), dan BUKAN
event yang terlewat (pemindaian penuh 5 Des mereproduksi cache persis;
biseksi per 500 blok menunjukkan Δ`totalVolume()` sama persis dengan Σ
ethAmount Trade di sebagian besar irisan). Selisih tumbuh dalam loncatan
diskret bernilai bulat (mis. +536 ETH di blok 42.530.000–42.534.999:
+21/+200/+300/+15 ETH) yang bertepatan dengan panggilan fungsi
`0xc1cbbca7(uint256 tokenId)` payable (diduga graduate token, kebanyakan
dari satu operator), tetapi selisih TIDAK sama dengan ETH yang dikirim
transaksi itu (Σ 531,7 ETH vs selisih 536 ETH di irisan yang sama; ada
irisan berisi transaksi graduate tapi selisih 0) — mekanisme pastinya belum
terverifikasi karena kontrak tidak terverifikasi di Blockscout (hanya
bytecode). `totalVolume()` dibaca pada blok akhir pemindaian (eth_call
historis) supaya perbandingan tepat pada blok yang sama; bila RPC arsip
gagal, modul jatuh ke bacaan "latest" dan menandai selisih sebagai
perkiraan. Cache v2 menyimpan fee per trader; cache v1 lama otomatis
dianggap tidak valid dan dipindai penuh sekali.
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
Perintah `decalabs` menampilkan poin/level/streak DecaLabs dan task yang
masih terbuka terurut tenggat terdekat, dari file state cron pengecekan
DecaLabs (tanpa jaringan).
Perintah `gamatiles` menampilkan tile terakhir dari run harian otomatis
Gamatiles (launch + make-a-call + first trade terverifikasi on-chain),
total tile, saldo ETH GIWA Sepolia, dan sisa hari kiln dari file catatan
tile cron (tanpa jaringan); Heat tidak diekspos API publik.
Perintah `polyester` menampilkan run trade + swap harian terakhir dari
file hasil cron: jumlah trade/swap terhadap target 10+10, status run,
fee trade total, notional leg terkecil terhadap minimum 3.000 USDT/leg,
dan tanda BASI bila run terakhir bukan hari ini.
Perintah `lightchain` menampilkan saldo LCAI + nonce EOA, blok terakhir,
dan status kontrak ter-deploy (kode ada + eth_call return 42) via RPC
publik chain 8200; saldo rendah dan kontrak hilang ditandai apa adanya.
Perintah `asichain` menampilkan saldo ASI wallet dan status faucet
(jumlah per klaim, ceiling kelayakan, layak/tidak layak klaim) via API
faucet publik; saldo rendah ditandai apa adanya.
Perintah `nilly` menampilkan trade harian terakhir (token, hari ke-berapa,
blok), jumlah market terbeli unik, estimasi poin dari log + verifikasi
profil terakhir, dan koin Edy yang sudah graduated, dari file state + log
run harian (tanpa jaringan); trade terakhir >= 2 hari lalu ditandai BASI
dan selisih tanggal state vs log ditandai tidak sinkron.
Perintah `kenomic` menampilkan saldo ETH/K2USD/NASGR EOA di Arbitrum
Sepolia via RPC publik (fallback dua RPC) beserta poin terakhir
terverifikasi bertanggal; poin live tidak dibaca karena butuh cookie sesi.
Perintah `globalmpc` menampilkan run harian terakhir, rentetan hari
terblokir 429 checkpoint, dan state terverifikasi terakhir dari file run
log (tanpa jaringan); terblokir dilaporkan apa adanya, bukan error modul.
Perintah `zentraone` menampilkan XP/peringkat/Quest Progress ZentraOne
run terakhir beserta selisih XP terhadap run sebelumnya, dari catatan
run harian di file memori harian (tanpa jaringan).
Perintah `crytex` menampilkan saldo USD/CTX bebas, staking, dan hasil
klaim/box run 6 jam terakhir beserta status ambang stake ulang
(>= 1.000 CTX bebas) dan withdraw (>= $10 bebas), dari catatan run di
file memori harian (tanpa jaringan).
Perintah `asentum` menampilkan XP/rank/streak/saldo ASE Asentum run
terakhir beserta selisih XP terhadap run sebelumnya dan status ambang
Wormhole City Practice (>= 5 ASE), dari catatan run di file memori
harian (tanpa jaringan).
Perintah `xcroll` menampilkan poin/misi/check-in web Xcroll run
terakhir beserta selisih poin terhadap run sebelumnya dan daftar
terblokir (reply X/Telegram langkah Edy, misi app, dialog wallet
ekstensi untuk leg onchain), dari catatan run di file memori harian
(tanpa jaringan).
Perintah `seasons` menampilkan streak check-in Holiday, reward hari
ini, total/claimable $SEAS, dan status klaim on hold Seasons run
terakhir beserta selisih total terhadap run sebelumnya, dari catatan
run harian di file memori harian (tanpa jaringan; klaim tidak pernah
otomatis karena butuh tanda tangan wallet Edy).
Perintah `vperp` menampilkan progres trade harian VPERP (selesai/
target 10), PnL hari itu beserta menang/kalah dan trade terbaik/
terburuk, equity tUSDC, rank kompetisi testnet-s1, dan volume
kumulatif terhadap ambang reward referral 10.000 USDC, dari
`state.json` runner harian (tanpa jaringan).
Perintah `ravenet` menampilkan tx on-chain harian RaveNet run
terakhir (selesai/target 7, rincian per aksi dan jaringan) dan berapa
tx yang belum tercatat ke backend menunggu record+verify+claim Edy,
dari state harian runner (tanpa jaringan).
Perintah `blink` menampilkan run harian Blink terakhir (equity testnet,
volume, fitur Spot/Perp/UP-DOWN/Coin Race/Vault yang dicoba, selisih
equity terhadap run sebelumnya) dari catatan run cron; modul tidak
login, tidak deposit, dan tidak trade.
Perintah `writ` menampilkan posisi opsi BTC Writ.fi run terakhir
(jumlah terhadap target 6/hari, put/call, strike, total premi, expiry)
dari state runner harian; modul tidak login dan tidak menulis opsi.
Perintah `ammora` menampilkan launch token harian Picazo Launchpad
terakhir (nama/simbol, kelengkapan launch+buy+klaim fee, fee terklaim
run itu dan totalnya, saldo GIWA) dari state runner harian; modul
tidak login dan tidak mengirim transaksi.
Perintah `cancore` menampilkan PTS/rank/rincian Cancore Genesis dan
drop mingguan berikutnya dari catatan pantau mingguan; trading mainnet
berbayar tidak pernah dijalankan modul ini.
Perintah `bullshot` menampilkan run harian Bullshot/Bullgem terakhir
(status login, pairing WalletConnect yang disetujui, quest/mining jalan
atau tidak), rentetan hari login terblokir, dan keadaan akun terakhir
terverifikasi dari catatan run harian; modul tidak login dan tidak deposit.
Perintah `lithium` menampilkan saldo wallet on-chain di LitVM testnet
(lithUSDC/lithUSDT/zkLTC + nonce EOA) dan run harian 25 tx terakhir dari
`daily-log.md` beserta verdict posisi bersih (supply 0, borrow 0,
collateral 0,1 zkLTC per market). Posisi market tidak dibaca via eth_call
di modul ini karena selector Comet-nya belum terverifikasi di VM — posisi
diambil dari log harian yang ditulis skrip harian setelah verifikasi
on-chain, dan dilabeli sebagai "dari log".

Perintah `verio` menampilkan status Verio dari state runner harian:
total poin (quest + counted), quest harian hari ini, streak check-in
menuju fiveDays, fiveFinds, dan publish dataset/model terakhir beserta
gas prove-nya; quest harian yang belum lengkap dan state basi muncul
sebagai perhatian di `summary`.

## Pengujian

Tes memakai `node:test` bawaan Node (tanpa dependensi eksternal). Formatter
tiap modul diuji dengan data sintetis — data lengkap, data sebagian, dan
keadaan error (RPC/API tidak terjangkau, API poin mati, cookie tidak ada) —
plus uji asap CLI (bantuan dan perintah tak dikenal harus keluar 0 tanpa
menyentuh jaringan), uji guard timeout summary (`runWithTimeout` +
badge TIMEOUT), dan uji cache pemindaian KGIWA (serialisasi BigInt,
penggabungan agregasi, cache rusak -> pemindaian penuh, TTL cache 7 hari +
stempel waktu dari mtime file lama, baris format scan penuh saat cache
kedaluwarsa / dipaksa `--full` / drift bukan nol, fee Trade per trader
+ cache lama tanpa feeVol, baris format beli/jual/fee/selisih
`totalVolume()` + tanda perkiraan saat dibaca latest). Tes live
Loqua/MetaFishtank memakai direktori run contoh (bukan file run asli di
workspace) supaya suite tidak merah hanya karena rutinitas harian berjalan
atau sebuah run gagal login; tes CLI menegaskan exit code sesuai status
live (0 bila ok, 1 bila run terbaru gagal).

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
