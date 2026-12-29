// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

fn main() {
    // ort-sys 2.0.0-rc.15's prebuilt ONNX Runtime (CoreML objects) references
    // `___isPlatformVersionAtLeast`, a compiler-rt builtin. rustc links Apple
    // targets without clang's runtime library, so the release build for
    // aarch64-apple-darwin failed to link (v1.34.0). `-fapple-link-rtlib` makes
    // clang add libclang_rt.osx.a back; upstream ort documents it as the fix.
    // Harmless on Apple targets that do not link ort (x86_64 macOS).
    if std::env::var("CARGO_CFG_TARGET_VENDOR").as_deref() == Ok("apple") {
        println!("cargo:rustc-link-arg=-fapple-link-rtlib");
    }
    tauri_build::build()
}
