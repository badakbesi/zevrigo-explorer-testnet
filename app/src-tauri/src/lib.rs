//! Aplikasi Zevrigo Explorer TESTNET untuk Windows dan Android (TSK-M69, RENCANA_T11; DIPISAH dari varian regtest
//! 1 Des 2026 malam, atas instruksi pencipta -- "semua akan kita buat terpisah"). Lihat
//! `ai_advisory_hub/TUJUAN_PEMISAHAN_JARINGAN.md` untuk latar belakang pemisahan.
//!
//! Satu jendela Tauri 2 yang membuka explorer publik TESTNET [`EXPLORER_URL`] saja -- TANPA switcher jaringan (beda
//! dari rancangan 0.1.2 yang sempat menggabungkan regtest+testnet di satu aplikasi). Aplikasi tidak menyimpan dan
//! tidak mengirim data sendiri, dan tidak punya perintah IPC: halaman explorer adalah halaman web biasa tanpa akses
//! ke perangkat (tanpa capabilities). Navigasi ke host lain (termasuk demo-explorer.zevrigo.online/regtest) ditolak.
//! Tanpa internet, jendela menampilkan halaman galat WebView.
//!
//! **CATATAN STATUS (1 Des 2026):** rute tunnel Cloudflare untuk `testnet-explorer.zevrigo.online` BELUM dipasang
//! per RENCANA_TESTNET.md (hanya `testnet-seed-p2p*` yang sudah hidup) -- aplikasi ini akan menampilkan halaman
//! galat WebView sampai rute itu dipasang dan layanan explorer testnet (profile `testnet-pusat`) benar-benar
//! berjalan di VPS demo. Lihat `zevrigo_lab/testnet/zevrigo-testnet/README.md`.
//!
//! - Desktop: program `zevrigo-explorer-app` (`main.rs`) memanggil [`try_run`].
//! - Android: titik masuk aplikasi adalah [`run`] (atribut `tauri::mobile_entry_point`).

#![forbid(unsafe_code)]

/// Host explorer publik yang diizinkan untuk varian TESTNET. HANYA SATU host -- lihat varian REGTEST terpisah di
/// `zevrigo_lab/zevrigo-regtest/zevrigo-explorer-regtest/`.
pub const EXPLORER_HOSTS: &[&str] = &["testnet-explorer.zevrigo.online"];

/// Halaman awal jendela, sama dengan `app.windows[0].url` di `tauri.conf.json`.
pub const EXPLORER_URL: &str = "https://testnet-explorer.zevrigo.online/";

/// Apakah jendela boleh membuka `url`: hanya `https` ke salah satu [`EXPLORER_HOSTS`] di port bawaan, tanpa nama pengguna
/// atau password di tautan. Navigasi lain (situs lain, `http`, skema lain) ditolak dan jendela tetap di halaman sekarang.
#[must_use]
pub fn allowed_url(url: &tauri::Url) -> bool {
    url.scheme() == "https"
        && url
            .host_str()
            .is_some_and(|host| EXPLORER_HOSTS.contains(&host))
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
}

/// Menjalankan aplikasi sampai jendelanya ditutup.
///
/// # Errors
///
/// [`tauri::Error`] jika jendela utama tidak ada di konfigurasi, atau jendela dan WebView gagal dibuat.
pub fn try_run() -> Result<(), tauri::Error> {
    tauri::Builder::default()
        .setup(setup)
        .run(tauri::generate_context!())
}

/// Titik masuk aplikasi Android (dan pemanggilan dari desktop tanpa kode keluar): seperti [`try_run`], galat dicatat ke
/// stderr (logcat di Android).
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    if let Err(error) = try_run() {
        eprintln!("zevrigo-explorer-app-testnet: {error}");
    }
}

/// Membuat jendela utama dari `tauri.conf.json` (`create: false`) dengan pemeriksa navigasi [`allowed_url`].
fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let config = app
        .config()
        .app
        .windows
        .first()
        .cloned()
        .ok_or("jendela utama tidak ada di tauri.conf.json")?;
    tauri::WebviewWindowBuilder::from_config(app.handle(), &config)?
        .on_navigation(allowed_url)
        .build()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{EXPLORER_HOSTS, EXPLORER_URL, allowed_url};

    fn allowed(text: &str) -> bool {
        allowed_url(&tauri::Url::parse(text).unwrap())
    }

    #[test]
    fn only_https_testnet_explorer_origin_is_allowed() {
        for ok in [
            EXPLORER_URL,
            "https://testnet-explorer.zevrigo.online/tx/?id=abab",
            "https://testnet-explorer.zevrigo.online:443/faucet/",
            "https://TESTNET-EXPLORER.zevrigo.online/block/?h=1",
        ] {
            assert!(allowed(ok), "{ok}");
        }
        for bad in [
            "http://testnet-explorer.zevrigo.online/",
            "https://testnet-explorer.zevrigo.online:8443/",
            "https://testnet-faucet.zevrigo.online/api/v1/faucet",
            "https://zevrigo.online/",
            // Sejak pemisahan 1 Des 2026: regtest BUKAN host yang diizinkan di aplikasi testnet ini.
            "https://demo-explorer.zevrigo.online/",
            "https://testnet-explorer.zevrigo.online.example.com/",
            "https://example.com/testnet-explorer.zevrigo.online",
            "https://user@testnet-explorer.zevrigo.online/",
            "https://user:rahasia@testnet-explorer.zevrigo.online/",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "data:text/html,halo",
        ] {
            assert!(!allowed(bad), "{bad}");
        }
    }

    #[test]
    fn config_opens_explorer_window_created_by_setup() {
        let config = include_str!("../tauri.conf.json");
        assert!(
            EXPLORER_HOSTS
                .iter()
                .any(|host| EXPLORER_URL.contains(host))
        );
        assert!(
            config.contains(&format!("\"url\": \"{EXPLORER_URL}\"")),
            "{config}"
        );
        assert!(config.contains("\"create\": false"), "{config}");
        assert!(
            config.contains("\"identifier\": \"com.zevrigo.explorer.testnet\""),
            "{config}"
        );
    }
}
