fn main() {
    // With Cargo's split build/<crate>/<hash>/out layout, tauri-build 2.6
    // looks for the GNU WebView2 loader in build/build. The bundle already
    // supplies the loader, but the directory scan still needs to succeed.
    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("gnu")
        && std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows")
    {
        let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
        if let Some(dir) = out.ancestors().nth(3).filter(|p| p.ends_with("build")) {
            std::fs::create_dir_all(dir.join("build")).expect("prepare Tauri GNU loader scan");
        }
    }
    tauri_build::build()
}
