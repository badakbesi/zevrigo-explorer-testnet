# Zevrigo Explorer — TESTNET

> **Tujuan jaringan `testnet`** — lihat [`ai_advisory_hub/TUJUAN_PEMISAHAN_JARINGAN.md`](../../ai_advisory_hub/TUJUAN_PEMISAHAN_JARINGAN.md).

**DIPISAH 1 Des 2026 malam** (pencipta: "semua akan kita buat terpisah") dari aplikasi Explorer gabungan yang
sebelumnya melayani regtest+testnet lewat switcher. `app/` di folder ini sekarang aplikasi mandiri:

| Hal | Nilai |
|---|---|
| Identifier | `com.zevrigo.explorer.testnet` |
| Nama tampil | Zevrigo Explorer Testnet |
| Host yang diizinkan | HANYA `testnet-explorer.zevrigo.online` (tanpa switcher) |
| Status | Kode siap, **belum bisa dibuka sungguhan** — rute tunnel `testnet-explorer` belum dipasang (lihat `zevrigo_lab/testnet/zevrigo-testnet/README.md`) |

Repo backend (indexer SQLite, API `/api/v1/`, antarmuka web) — bagian non-`app/` folder ini — **dikunci ke testnet
saja 7 Des 2026** (keputusan pencipta "Kunci total ke testnet saja"): CLI tidak lagi menerima `--regtest` (hanya
`--testnet`), `status.network` selalu `testnet`, dan antarmuka web tidak lagi punya switcher jaringan di header
(badge statis "TESTNET", halaman `/mainnet-segera/` tidak lagi menautkan balik ke explorer regtest). Perubahan ini
BELUM diverifikasi `cargo test`/`make check-all` maupun `make web-check` oleh pengguna sejak diedit sesi ini.
Aplikasi desktop/Android (`app/`) sudah diperbarui malam ini: identifier, nama, dan host dikunci ke testnet saja,
kode disalin dari pola regtest lalu diadaptasi (bukan `git clone` — sesi ini tidak punya akses untuk itu).

Ikon aplikasi (`app/src-tauri/icons/`) masih salinan ikon regtest — belum dibedakan warnanya; lihat
`ai_advisory_hub/TUJUAN_PEMISAHAN_JARINGAN.md` bagian ikon untuk rencana.

Rilis dan distribusi (tag GitHub, workflow CI) belum dipisahkan — repo ini belum punya folder `.github/workflows/`
tersalin secara lokal untuk diedit; pekerjaan itu menyusul setelah struktur repo GitHub testnet terpisah
diputuskan/dibuat pencipta (AGENTS.md: agent tidak membuat remote/repo baru).
