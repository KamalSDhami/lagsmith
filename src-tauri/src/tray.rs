//! System tray: an icon that shows RAM use as a number (like Mem Reduct), a small menu, and the
//! "close to tray" behaviour that destroys the window (so WebView2's memory is released) while the
//! process and this icon keep running. Background cost here: one GlobalMemoryStatusEx every 3 s.
//! No timed cleaning (docs/CONTEXT.md): "Clean when above" only sets the usual threshold.

use crate::{actions, admin, external, prefs};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tauri::image::Image;
use tauri::menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewWindowBuilder};

const TRAY_ID: &str = "lagsmith-tray";
const WEBSITE: &str = "https://lagsmith.kamaldhami.in";
const TICK: Duration = Duration::from_secs(3);
const NOTE_FOR: Duration = Duration::from_secs(5);
/// "Clean when above" choices; None is Off. All inside prefs' 60..=95.
pub(crate) const CHOICES: [Option<u8>; 7] = [None, Some(70), Some(75), Some(80), Some(85), Some(90), Some(95)];

/// Set by the tray's Exit while an admin task runs, so "Close anyway" really quits instead of closing to the tray.
pub static EXIT_PENDING: AtomicBool = AtomicBool::new(false);
static NOTE: Mutex<Option<(String, Instant)>> = Mutex::new(None);

// ---------- Icon (pure)

const SIZE: usize = 32;
const GLYPH_W: usize = 5;
const GLYPH_H: usize = 9;
const SCALE: usize = 2;
const GAP: usize = 2;

#[rustfmt::skip]
const DIGITS: [[&str; GLYPH_H]; 10] = [
    [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    ["..#..", ".##..", "#.#..", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
    [".###.", "#...#", "....#", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
    [".###.", "#...#", "....#", "....#", "..##.", "....#", "....#", "#...#", ".###."],
    ["...#.", "..##.", ".#.#.", "#..#.", "#..#.", "#####", "...#.", "...#.", "...#."],
    ["#####", "#....", "#....", "####.", "....#", "....#", "....#", "#...#", ".###."],
    [".###.", "#...#", "#....", "#....", "####.", "#...#", "#...#", "#...#", ".###."],
    ["#####", "....#", "....#", "...#.", "...#.", "..#..", "..#..", ".#...", ".#..."],
    [".###.", "#...#", "#...#", "#...#", ".###.", "#...#", "#...#", "#...#", ".###."],
    [".###.", "#...#", "#...#", "#...#", ".####", "....#", "....#", "#...#", ".###."],
];

/// Background by load: under 70 neutral, 70 to 84 amber, 85 and up red.
pub(crate) fn bg_color(pct: u8) -> [u8; 3] {
    match pct {
        0..=69 => [0x2a, 0x2c, 0x30],
        70..=84 => [0xf2, 0xb8, 0x4b],
        _ => [0xe5, 0x48, 0x4d],
    }
}

fn in_rounded_square(x: usize, y: usize) -> bool {
    const R: i32 = 6;
    let (cx, cy) = (x.min(SIZE - 1 - x) as i32, y.min(SIZE - 1 - y) as i32);
    if cx >= R || cy >= R {
        return true;
    }
    let (dx, dy) = (R - cx, R - cy);
    dx * dx + dy * dy <= R * R
}

/// 32x32 RGBA: rounded square coloured by load with the percentage in white. Never more than two digits (100 shows 99).
pub(crate) fn render_icon(pct: u8) -> Vec<u8> {
    let pct = pct.min(99);
    let digits: Vec<usize> = if pct >= 10 { vec![(pct / 10) as usize, (pct % 10) as usize] } else { vec![pct as usize] };
    let (gw, gh) = (GLYPH_W * SCALE, GLYPH_H * SCALE);
    let width = digits.len() * gw + (digits.len() - 1) * GAP;
    let (x0, y0) = ((SIZE - width) / 2, (SIZE - gh) / 2);
    let [r, g, b] = bg_color(pct);
    let mut px = vec![0u8; SIZE * SIZE * 4];
    for y in 0..SIZE {
        for x in 0..SIZE {
            if in_rounded_square(x, y) {
                px[(y * SIZE + x) * 4..][..4].copy_from_slice(&[r, g, b, 255]);
            }
        }
    }
    for (i, d) in digits.iter().enumerate() {
        let left = x0 + i * (gw + GAP);
        for (row, line) in DIGITS[*d].iter().enumerate() {
            for (col, c) in line.bytes().enumerate() {
                if c != b'#' {
                    continue;
                }
                for dy in 0..SCALE {
                    for dx in 0..SCALE {
                        let (x, y) = (left + col * SCALE + dx, y0 + row * SCALE + dy);
                        px[(y * SIZE + x) * 4..][..4].copy_from_slice(&[255, 255, 255, 255]);
                    }
                }
            }
        }
    }
    px
}

fn gb(bytes: u64) -> String {
    format!("{:.1}", bytes as f64 / (1u64 << 30) as f64)
}

pub(crate) fn tooltip(pct: u8, total: u64, avail: u64) -> String {
    format!("Lagsmith: RAM {pct}% used ({} of {} GB)", gb(total.saturating_sub(avail)), gb(total))
}

// ---------- Menu mapping (pure)

pub(crate) fn choice_id(c: Option<u8>) -> String {
    c.map_or("th-off".to_string(), |t| format!("th-{t}"))
}

pub(crate) fn choice_from_id(id: &str) -> Option<Option<u8>> {
    CHOICES.iter().copied().find(|c| choice_id(*c) == id)
}

/// The saved level when auto-clean is on, else None (Off).
pub(crate) fn selected_choice(s: &prefs::Settings) -> Option<u8> {
    s.auto_clean.enabled.then_some(s.auto_clean.threshold_percent)
}

/// Same rules as set_settings: Off keeps the saved level, a level turns auto-clean on.
pub(crate) fn apply_choice(mut s: prefs::Settings, choice: Option<u8>) -> Result<prefs::Settings, String> {
    match choice {
        None => s.auto_clean.enabled = false,
        Some(t) => {
            s.auto_clean.enabled = true;
            s.auto_clean.threshold_percent = t;
        }
    }
    s.validate()?;
    Ok(s)
}

// ---------- Window

/// What a freshly created window should do once its UI is up (an existing window gets events instead).
#[derive(Default, Clone)]
struct Boot {
    nav: Option<&'static str>,
    blocked: Option<String>,
}

impl Boot {
    fn script(&self) -> String {
        let nav = self.nav.map_or("null".to_string(), |n| serde_json::Value::from(n).to_string());
        let blocked = self.blocked.as_deref().map_or("null".to_string(), |b| serde_json::Value::from(b).to_string());
        format!("window.__LAGSMITH_BOOT__ = {{ nav: {nav}, blocked: {blocked} }};")
    }
}

/// A second launch (Start menu, shortcut) while Lagsmith sits in the tray: show this copy instead.
pub fn show(app: &AppHandle) {
    show_main(app, Boot::default());
}

/// Shows and focuses the main window, creating it again if it was closed to the tray.
fn show_main(app: &AppHandle, boot: Boot) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        if let Some(n) = boot.nav {
            let _ = app.emit("navigate", n);
        }
        if let Some(b) = boot.blocked {
            let _ = app.emit("close-blocked", b);
        }
        return;
    }
    // Building a window inside a menu handler on the main thread can deadlock on Windows, so do it off-thread.
    let app = app.clone();
    std::thread::spawn(move || {
        let Some(cfg) = app.config().app.windows.first().cloned() else { return };
        if let Ok(builder) = WebviewWindowBuilder::from_config(&app, &cfg) {
            let _ = builder.initialization_script(boot.script()).build();
        }
    });
}

/// Closes the window the way the close button does: destroyed (WebView2 freed) when closeToTray is on, else hidden.
fn close_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        if prefs::load().close_to_tray {
            let _ = w.destroy();
        } else {
            let _ = w.hide();
        }
    }
}

fn toggle_main(app: &AppHandle) {
    match app.get_webview_window("main") {
        Some(w) if w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false) => close_main(app),
        _ => show_main(app, Boot::default()),
    }
}

fn exit_app(app: &AppHandle) {
    if let Some(task) = admin::running_task() {
        EXIT_PENDING.store(true, Ordering::SeqCst);
        show_main(app, Boot { blocked: Some(task.to_string()), ..Default::default() });
    } else {
        app.exit(0);
    }
}

// ---------- Tray

fn note(text: String) {
    if let Ok(mut n) = NOTE.lock() {
        *n = Some((text, Instant::now()));
    }
}

fn current_note() -> Option<String> {
    let mut n = NOTE.lock().ok()?;
    match &*n {
        Some((t, at)) if at.elapsed() < NOTE_FOR => Some(t.clone()),
        Some(_) => {
            *n = None;
            None
        }
        None => None,
    }
}

pub(crate) fn clean_note(r: &Result<crate::model::MemoryClean, String>) -> String {
    match r {
        Ok(c) => format!("Freed {} GB", gb(c.after_available_bytes.saturating_sub(c.before_available_bytes))),
        Err(e) if e.as_str() == crate::scan::protected::GATE_MESSAGE => "Not cleaned: a protected game is running".to_string(),
        Err(e) => format!("Not cleaned: {e}"),
    }
}

fn ticks(items: &[CheckMenuItem<tauri::Wry>], s: &prefs::Settings) {
    for (item, choice) in items.iter().zip(CHOICES) {
        let on = match choice {
            None => !s.auto_clean.enabled,
            Some(t) => selected_choice(s) == Some(t),
        };
        let _ = item.set_checked(on);
    }
}

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let settings = prefs::load();
    let toggle = MenuItem::with_id(app, "toggle", "Show / Hide", true, None::<&str>)?;
    let clean = MenuItem::with_id(app, "clean", "Clean memory", true, None::<&str>)?;
    let checks: Vec<CheckMenuItem<tauri::Wry>> = CHOICES
        .iter()
        .map(|c| {
            let text = c.map_or("Off".to_string(), |t| format!("{t}%"));
            CheckMenuItem::with_id(app, choice_id(*c), text, true, false, None::<&str>)
        })
        .collect::<tauri::Result<_>>()?;
    ticks(&checks, &settings);
    let refs: Vec<&dyn IsMenuItem<tauri::Wry>> = checks.iter().map(|c| c as &dyn IsMenuItem<tauri::Wry>).collect();
    let when = Submenu::with_items(app, "Clean when above", true, &refs)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let settings_item = MenuItem::with_id(app, "settings", "Settings...", true, None::<&str>)?;
    let website = MenuItem::with_id(app, "website", "Website", true, None::<&str>)?;
    let about = MenuItem::with_id(app, "about", "About", true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let exit = MenuItem::with_id(app, "exit", "Exit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&toggle, &clean, &when, &sep1, &settings_item, &website, &about, &sep2, &exit])?;

    let (pct, total, avail) = read_mem().unwrap_or((0, 0, 0));
    let tray = TrayIconBuilder::with_id(TRAY_ID)
        .icon(Image::new_owned(render_icon(pct), SIZE as u32, SIZE as u32))
        .tooltip(tooltip(pct, total, avail))
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle(), Boot::default());
            }
        })
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "toggle" => toggle_main(app),
            "clean" => clean_from_tray(),
            "settings" | "about" => show_main(app, Boot { nav: Some("settings"), ..Default::default() }),
            "website" => {
                let _ = external::open(WEBSITE);
            }
            "exit" => exit_app(app),
            id => {
                if let Some(choice) = choice_from_id(id) {
                    if let Err(e) = apply_choice(prefs::load(), choice).and_then(prefs::save) {
                        note(format!("Not changed: {e}"));
                    }
                    ticks(&checks, &prefs::load());
                    let _ = app.emit("settings-changed", ());
                }
            }
        })
        .build(app)?;
    spawn_updater(tray, pct);
    Ok(())
}

fn clean_from_tray() {
    std::thread::spawn(|| {
        note("Cleaning memory...".into());
        let r = actions::memclean::clean(false);
        note(clean_note(&r));
    });
}

/// (percent, total bytes, available bytes) from one GlobalMemoryStatusEx call.
fn read_mem() -> Option<(u8, u64, u64)> {
    let ms = crate::scan::memory::status().ok()?;
    Some((ms.dwMemoryLoad.min(100) as u8, ms.ullTotalPhys, ms.ullAvailPhys))
}

fn spawn_updater(tray: TrayIcon, first: u8) {
    std::thread::spawn(move || {
        let (mut last_pct, mut last_tip) = (first.min(99), String::new());
        loop {
            std::thread::sleep(TICK);
            let Some((pct, total, avail)) = read_mem() else { continue };
            if pct.min(99) != last_pct {
                last_pct = pct.min(99);
                let _ = tray.set_icon(Some(Image::new_owned(render_icon(pct), SIZE as u32, SIZE as u32)));
            }
            let mut tip = current_note().unwrap_or_else(|| tooltip(pct, total, avail));
            tip.truncate(120); // the Windows tooltip holds 127 characters
            if tip != last_tip {
                let _ = tray.set_tooltip(Some(tip.clone()));
                last_tip = tip;
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn white(px: &[u8]) -> usize {
        px.chunks(4).filter(|p| p[..3] == [255, 255, 255] && p[3] == 255).count()
    }

    #[test]
    fn digits_draw_and_never_exceed_two() {
        for n in 0..=100u8 {
            let px = render_icon(n);
            assert_eq!(px.len(), SIZE * SIZE * 4);
            assert!(white(&px) > 0, "{n}");
        }
        assert_eq!(render_icon(100), render_icon(99));
        assert_eq!(render_icon(255), render_icon(99));
        assert!(white(&render_icon(88)) > white(&render_icon(11)));
        assert_ne!(render_icon(7), render_icon(70));
        assert!(DIGITS.iter().all(|d| d.iter().all(|r| r.len() == GLYPH_W)));
    }

    #[test]
    fn corners_are_clear_and_digits_fit() {
        let px = render_icon(88);
        assert_eq!(px[3], 0); // top-left corner transparent
        assert_eq!(px[(SIZE * SIZE - 1) * 4 + 3], 0);
        assert_eq!(px[(SIZE / 2 * SIZE) * 4 + 3], 255); // left edge middle is solid
        assert!(2 * GLYPH_W * SCALE + GAP < SIZE - 4);
    }

    #[test]
    fn colour_thresholds() {
        assert_eq!(bg_color(0), [0x2a, 0x2c, 0x30]);
        assert_eq!(bg_color(69), [0x2a, 0x2c, 0x30]);
        assert_eq!(bg_color(70), [0xf2, 0xb8, 0x4b]);
        assert_eq!(bg_color(84), [0xf2, 0xb8, 0x4b]);
        assert_eq!(bg_color(85), [0xe5, 0x48, 0x4d]);
        assert_eq!(bg_color(100), [0xe5, 0x48, 0x4d]);
        assert_eq!(render_icon(50)[16 * SIZE * 4..][..4], [0x2a, 0x2c, 0x30, 255]);
        assert_eq!(render_icon(90)[16 * SIZE * 4..][..4], [0xe5, 0x48, 0x4d, 255]);
    }

    #[test]
    fn tooltip_text() {
        let gib = 1u64 << 30;
        let total = 8 * gib;
        let used = 5 * gib + gib * 7 / 10;
        assert_eq!(tooltip(73, total, total - used), "Lagsmith: RAM 73% used (5.7 of 8.0 GB)");
    }

    #[test]
    fn menu_choices_map_to_settings() {
        assert_eq!(choice_from_id("th-off"), Some(None));
        assert_eq!(choice_from_id("th-70"), Some(Some(70)));
        assert_eq!(choice_from_id("th-95"), Some(Some(95)));
        for bad in ["th-60", "th-100", "th-", "clean", "exit"] {
            assert_eq!(choice_from_id(bad), None, "{bad}");
        }
        for c in CHOICES.into_iter().flatten() {
            assert!((prefs::MIN_THRESHOLD..=prefs::MAX_THRESHOLD).contains(&c));
        }
        let base = prefs::Settings::default();
        let on = apply_choice(base.clone(), Some(75)).unwrap();
        assert_eq!((on.auto_clean.enabled, on.auto_clean.threshold_percent), (true, 75));
        assert_eq!(selected_choice(&on), Some(75));
        let off = apply_choice(on, None).unwrap();
        assert!(!off.auto_clean.enabled);
        assert_eq!(off.auto_clean.threshold_percent, 75); // level is kept
        assert_eq!(selected_choice(&off), None);
        assert!(apply_choice(base, Some(50)).is_err());
    }

    /// Writes tray icons as PNGs for a look: `LAGSMITH_ICON_DIR=... cargo test dump_icons -- --ignored`
    #[test]
    #[ignore]
    fn dump_icons() {
        let dir = std::env::var("LAGSMITH_ICON_DIR").unwrap();
        for n in [5u8, 42, 69, 70, 84, 85, 99] {
            let file = std::fs::File::create(format!("{dir}/icon-{n}.png")).unwrap();
            let mut enc = png::Encoder::new(file, SIZE as u32, SIZE as u32);
            enc.set_color(png::ColorType::Rgba);
            enc.set_depth(png::BitDepth::Eight);
            enc.write_header().unwrap().write_image_data(&render_icon(n)).unwrap();
        }
    }

    #[test]
    fn clean_notes() {
        let ok = Ok(crate::model::MemoryClean {
            before_available_bytes: 1 << 30,
            after_available_bytes: (1 << 30) + (1 << 30) * 6 / 5,
            trimmed: 3,
            skipped_protected: 0,
            skipped_other: 0,
        });
        assert_eq!(clean_note(&ok), "Freed 1.2 GB");
        let refused = Err(crate::scan::protected::GATE_MESSAGE.to_string());
        assert_eq!(clean_note(&refused), "Not cleaned: a protected game is running");
        assert_eq!(clean_note(&Err("boom".into())), "Not cleaned: boom");
    }

    #[test]
    fn boot_script_is_valid_js_object() {
        let b = Boot { nav: Some("settings"), blocked: Some("SFC \"x\"".into()) };
        assert_eq!(b.script(), r#"window.__LAGSMITH_BOOT__ = { nav: "settings", blocked: "SFC \"x\"" };"#);
        assert_eq!(Boot::default().script(), "window.__LAGSMITH_BOOT__ = { nav: null, blocked: null };");
    }
}
