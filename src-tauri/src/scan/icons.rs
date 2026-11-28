//! App icons for the UI. Only paths the backend already listed (startup entries, top memory apps)
//! are used, and nothing that protected.rs treats as a game or anti-cheat is ever touched.
//! Icons are drawn twice (on black and on white) so true alpha can be recovered, then PNG + base64.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use windows::Win32::Graphics::Gdi::{
    BITMAPINFO, BITMAPINFOHEADER, BI_RGB, CreateCompatibleDC, CreateDIBSection, DIB_RGB_COLORS, DeleteDC, DeleteObject, HGDIOBJ,
    SelectObject,
};
use windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES;
use windows::Win32::UI::Shell::{SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON, SHGetFileInfoW};
use windows::Win32::UI::WindowsAndMessaging::{DI_NORMAL, DestroyIcon, DrawIconEx};
use windows::core::PCWSTR;

const SIZE: usize = 32;
const MAX_ICONS: usize = 64;

/// lower-case full path -> data URL (None = tried and failed, don't retry).
static CACHE: Mutex<Option<HashMap<String, Option<String>>>> = Mutex::new(None);

pub fn read() -> Result<HashMap<String, String>, String> {
    let mut out = HashMap::new();
    for (key, path) in candidates() {
        if out.len() >= MAX_ICONS { break; }
        if out.contains_key(&key) { continue; }
        if let Some(url) = cached_icon(&path) { out.insert(key, url); }
    }
    Ok(out)
}

/// (lower-case exe name, path) from startup entries and top memory apps, protected and missing ones removed.
fn candidates() -> Vec<(String, PathBuf)> {
    let mut raw: Vec<(String, PathBuf)> = Vec::new();
    if let Ok(apps) = super::memory::top_apps_with_paths() {
        for (app, path) in apps {
            if let Some(p) = path { raw.push((app.name, p)); }
        }
    }
    if let Ok(apps) = super::startup::read() {
        for a in apps {
            if super::startup::never_toggle(&a.name, &a.command) { continue; }
            if let Some(p) = exe_from_command(&a.command) {
                let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
                raw.push((name, p));
            }
        }
    }
    raw.into_iter()
        .filter(|(name, path)| keep(name, path))
        .map(|(name, path)| (name.to_ascii_lowercase(), path))
        .collect()
}

/// Never a protected name (on the listed name or the path's file name); must be an existing .exe.
fn keep(name: &str, path: &Path) -> bool {
    let file = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let ext_ok = path.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe"));
    !name.is_empty() && ext_ok && !super::protected::is_protected(name) && !super::protected::is_protected(&file) && path.is_file()
}

/// The executable path out of a Run-key command line: quoted, or unquoted up to ".exe". Expands %VARS%.
pub(crate) fn exe_from_command(command: &str) -> Option<PathBuf> {
    let c = command.trim();
    let raw = if let Some(rest) = c.strip_prefix('"') {
        rest.split('"').next()?.to_string()
    } else {
        let lower = c.to_ascii_lowercase();
        let end = lower.find(".exe")? + 4;
        c[..end].to_string()
    };
    let raw = expand_env(&raw);
    (!raw.is_empty() && raw.to_ascii_lowercase().ends_with(".exe")).then(|| PathBuf::from(raw))
}

fn expand_env(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(i) = rest.find('%') {
        out.push_str(&rest[..i]);
        let tail = &rest[i + 1..];
        match tail.find('%') {
            Some(j) => match std::env::var(&tail[..j]) {
                Ok(v) => { out.push_str(&v); rest = &tail[j + 1..]; }
                Err(_) => { out.push('%'); rest = tail; }
            },
            None => { out.push('%'); rest = tail; }
        }
    }
    out.push_str(rest);
    out
}

fn cached_icon(path: &Path) -> Option<String> {
    let key = path.to_string_lossy().to_ascii_lowercase();
    if let Some(hit) = CACHE.lock().ok()?.as_ref().and_then(|m| m.get(&key)) { return hit.clone(); }
    let url = extract(path);
    CACHE.lock().ok()?.get_or_insert_with(HashMap::new).insert(key, url.clone());
    url
}

fn extract(path: &Path) -> Option<String> {
    use base64::Engine;
    let rgba = icon_rgba(path)?;
    let png = encode_png(&rgba)?;
    Some(format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(png)))
}

fn icon_rgba(path: &Path) -> Option<Vec<u8>> {
    let wide = super::wide(&path.to_string_lossy());
    let mut sfi = SHFILEINFOW::default();
    let r = unsafe {
        SHGetFileInfoW(PCWSTR(wide.as_ptr()), FILE_FLAGS_AND_ATTRIBUTES(0), Some(&mut sfi), size_of::<SHFILEINFOW>() as u32, SHGFI_ICON | SHGFI_LARGEICON)
    };
    if r == 0 || sfi.hIcon.is_invalid() { return None; }
    let on_black = draw(sfi.hIcon, 0x00);
    let on_white = draw(sfi.hIcon, 0xFF);
    let _ = unsafe { DestroyIcon(sfi.hIcon) };
    Some(combine(&on_black?, &on_white?))
}

/// Draws the icon at 32x32 over a solid grey level into a top-down 32bpp DIB; returns BGRA bytes.
fn draw(icon: windows::Win32::UI::WindowsAndMessaging::HICON, level: u8) -> Option<Vec<u8>> {
    let hdc = unsafe { CreateCompatibleDC(None) };
    if hdc.is_invalid() { return None; }
    let mut bi = BITMAPINFO::default();
    bi.bmiHeader = BITMAPINFOHEADER {
        biSize: size_of::<BITMAPINFOHEADER>() as u32,
        biWidth: SIZE as i32,
        biHeight: -(SIZE as i32),
        biPlanes: 1,
        biBitCount: 32,
        biCompression: BI_RGB.0,
        ..Default::default()
    };
    let mut bits: *mut core::ffi::c_void = std::ptr::null_mut();
    let result = (|| {
        let bmp = unsafe { CreateDIBSection(Some(hdc), &bi, DIB_RGB_COLORS, &mut bits, None, 0) }.ok()?;
        if bits.is_null() { let _ = unsafe { DeleteObject(HGDIOBJ(bmp.0)) }; return None; }
        let old = unsafe { SelectObject(hdc, HGDIOBJ(bmp.0)) };
        let buf = unsafe { std::slice::from_raw_parts_mut(bits.cast::<u8>(), SIZE * SIZE * 4) };
        buf.fill(level);
        let ok = unsafe { DrawIconEx(hdc, 0, 0, icon, SIZE as i32, SIZE as i32, 0, None, DI_NORMAL) }.is_ok();
        let copy = ok.then(|| buf.to_vec());
        unsafe { SelectObject(hdc, old) };
        let _ = unsafe { DeleteObject(HGDIOBJ(bmp.0)) };
        copy
    })();
    let _ = unsafe { DeleteDC(hdc) };
    result
}

/// Recovers straight-alpha RGBA from the same icon drawn over black and over white (BGRA in, RGBA out).
pub(crate) fn combine(black: &[u8], white: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(black.len());
    for (b, w) in black.chunks_exact(4).zip(white.chunks_exact(4)) {
        // over black = c*a; over white = c*a + 255*(1-a), so the difference is 255*(1-a).
        let diff = (0..3).map(|i| w[i].saturating_sub(b[i]) as u32).sum::<u32>() / 3;
        let a = 255u32.saturating_sub(diff);
        if a == 0 { out.extend_from_slice(&[0, 0, 0, 0]); continue; }
        let un = |v: u8| ((v as u32 * 255 + a / 2) / a).min(255) as u8;
        out.extend_from_slice(&[un(b[2]), un(b[1]), un(b[0]), a as u8]);
    }
    out
}

fn encode_png(rgba: &[u8]) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    let mut enc = png::Encoder::new(&mut out, SIZE as u32, SIZE as u32);
    enc.set_color(png::ColorType::Rgba);
    enc.set_depth(png::BitDepth::Eight);
    let mut w = enc.write_header().ok()?;
    w.write_image_data(rgba).ok()?;
    w.finish().ok()?;
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_exe_from_commands() {
        assert_eq!(exe_from_command(r#""C:\Program Files\Foo\foo.exe" --silent"#), Some(PathBuf::from(r"C:\Program Files\Foo\foo.exe")));
        assert_eq!(exe_from_command(r"C:\Tools\bar.exe /min"), Some(PathBuf::from(r"C:\Tools\bar.exe")));
        assert_eq!(exe_from_command(r"C:\Program Files\Foo Bar\baz.EXE -x"), Some(PathBuf::from(r"C:\Program Files\Foo Bar\baz.EXE")));
        assert_eq!(exe_from_command(r"C:\x\startup.lnk"), None);
        assert_eq!(exe_from_command(""), None);
        assert_eq!(exe_from_command(r#""C:\a\b.dll",Run"#), None);
    }

    #[test]
    fn expands_env_vars() {
        unsafe { std::env::set_var("LAGSMITH_T", r"C:\T") };
        assert_eq!(exe_from_command(r"%LAGSMITH_T%\a.exe -q"), Some(PathBuf::from(r"C:\T\a.exe")));
    }

    #[test]
    fn protected_and_missing_are_skipped() {
        let me = std::env::current_exe().unwrap();
        assert!(keep("lagsmith.exe", &me));
        assert!(!keep("vgc.exe", &me), "protected name must be skipped even if the file exists");
        assert!(!keep("EasyAntiCheat.exe", &me));
        assert!(!keep("ghost.exe", Path::new(r"C:\definitely\not\here\ghost.exe")));
        assert!(!keep("a.dll", Path::new(r"C:\Windows\System32\kernel32.dll")));
    }

    #[test]
    fn alpha_recovery() {
        // opaque red, fully transparent, half-transparent white (BGRA)
        let black = [0, 0, 255, 255, 0, 0, 0, 0, 128, 128, 128, 255];
        let white = [0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255];
        let o = combine(&black, &white);
        assert_eq!(&o[0..4], &[255, 0, 0, 255]);
        assert_eq!(&o[4..8], &[0, 0, 0, 0]);
        assert_eq!(o[11], 128);
        assert!(o[8] >= 254);
    }

    #[test]
    fn png_encodes() {
        let p = encode_png(&vec![255u8; SIZE * SIZE * 4]).unwrap();
        assert_eq!(&p[1..4], b"PNG");
    }
}
