//! Live load for the Dashboard: CPU from GetSystemTimes deltas, memory from GlobalMemoryStatusEx,
//! disk busy and GPU 3D from PDH counters in one long-lived query. Read-only; no process is opened.

use crate::model::{MemoryBreakdown, MemoryHistory, MemorySample, Perf};
use std::collections::VecDeque;
use std::sync::Mutex;
use windows::Win32::Foundation::FILETIME;
use windows::Win32::System::Performance::{
    PDH_FMT_COUNTERVALUE, PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY, PDH_MORE_DATA, PdhAddEnglishCounterW,
    PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterArrayW, PdhGetFormattedCounterValue, PdhOpenQueryW,
};
use windows::Win32::System::Threading::GetSystemTimes;
use windows::core::PCWSTR;

const DISK_IDLE: &str = r"\PhysicalDisk(_Total)\% Idle Time";
const GPU_3D: &str = r"\GPU Engine(*engtype_3D)\Utilization Percentage";

fn ft(f: FILETIME) -> u64 { (f.dwHighDateTime as u64) << 32 | f.dwLowDateTime as u64 }

fn system_times() -> Option<(u64, u64, u64)> {
    let (mut idle, mut kernel, mut user) = (FILETIME::default(), FILETIME::default(), FILETIME::default());
    unsafe { GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)) }.ok()?;
    Some((ft(idle), ft(kernel), ft(user)))
}

/// Busy percent between two (idle, kernel, user) samples. Kernel time already includes idle time.
pub(crate) fn cpu_percent(prev: (u64, u64, u64), now: (u64, u64, u64)) -> f32 {
    let idle = now.0.saturating_sub(prev.0);
    let total = now.1.saturating_sub(prev.1) + now.2.saturating_sub(prev.2);
    if total == 0 { return 0.0; }
    (100.0 * total.saturating_sub(idle) as f64 / total as f64).clamp(0.0, 100.0) as f32
}

pub(crate) fn clamp_pct(v: f64) -> f32 { if v.is_finite() { v.clamp(0.0, 100.0) as f32 } else { 0.0 } }

struct Pdh { query: PDH_HQUERY, disk: Option<PDH_HCOUNTER>, gpu: Option<PDH_HCOUNTER> }
// PDH handles are plain tokens; every use is behind the PERF mutex.
unsafe impl Send for Pdh {}

struct State { cpu: Option<(u64, u64, u64)>, pdh: Option<Pdh> }
static PERF: Mutex<State> = Mutex::new(State { cpu: None, pdh: None });

fn open_pdh() -> Option<Pdh> {
    let mut query = PDH_HQUERY::default();
    if unsafe { PdhOpenQueryW(PCWSTR::null(), 0, &mut query) } != 0 { return None; }
    let add = |path: &str| -> Option<PDH_HCOUNTER> {
        let w = super::wide(path);
        let mut c = PDH_HCOUNTER::default();
        (unsafe { PdhAddEnglishCounterW(query, PCWSTR(w.as_ptr()), 0, &mut c) } == 0).then_some(c)
    };
    let (disk, gpu) = (add(DISK_IDLE), add(GPU_3D));
    // Rate counters need a baseline collection.
    unsafe { PdhCollectQueryData(query) };
    Some(Pdh { query, disk, gpu })
}

pub fn read() -> Result<Perf, String> {
    let mem = super::memory::status()?;
    let mut st = PERF.lock().map_err(|_| "perf state poisoned".to_string())?;
    let first = st.pdh.is_none();
    if first { st.pdh = open_pdh(); }
    let prev = match st.cpu {
        Some(p) => p,
        None => system_times().ok_or("Could not read CPU times")?,
    };
    if first || st.cpu.is_none() {
        std::thread::sleep(std::time::Duration::from_millis(200));
    }
    let now = system_times().ok_or("Could not read CPU times")?;
    st.cpu = Some(now);
    let cpu = cpu_percent(prev, now);

    let (mut disk, mut gpu) = (0.0f32, None);
    if let Some(p) = &st.pdh {
        if unsafe { PdhCollectQueryData(p.query) } == 0 {
            if let Some(c) = p.disk { disk = clamp_pct(100.0 - double(c).unwrap_or(100.0)); }
            if let Some(c) = p.gpu { gpu = gpu_sum(c).map(clamp_pct); }
        }
    }
    Ok(Perf { cpu, memory: mem.dwMemoryLoad as f32, disk, gpu })
}

fn double(c: PDH_HCOUNTER) -> Option<f64> {
    let mut v = PDH_FMT_COUNTERVALUE::default();
    (unsafe { PdhGetFormattedCounterValue(c, PDH_FMT_DOUBLE, None, &mut v) } == 0 && v.CStatus == 0)
        .then(|| unsafe { v.Anonymous.doubleValue })
}

/// Sum over every engine instance of the wildcard counter. None when it can't be read.
fn gpu_sum(c: PDH_HCOUNTER) -> Option<f64> {
    let (mut bytes, mut count) = (0u32, 0u32);
    let r = unsafe { PdhGetFormattedCounterArrayW(c, PDH_FMT_DOUBLE, &mut bytes, &mut count, None) };
    if r != PDH_MORE_DATA { return (r == 0).then_some(0.0); }
    let mut buf = vec![0u64; (bytes as usize).div_ceil(8)]; // 8-aligned
    let items = buf.as_mut_ptr().cast::<PDH_FMT_COUNTERVALUE_ITEM_W>();
    let r = unsafe { PdhGetFormattedCounterArrayW(c, PDH_FMT_DOUBLE, &mut bytes, &mut count, Some(items)) };
    if r != 0 { return None; }
    let list = unsafe { std::slice::from_raw_parts(items, count as usize) };
    Some(list.iter().filter(|i| i.FmtValue.CStatus == 0).map(|i| unsafe { i.FmtValue.Anonymous.doubleValue }).sum())
}

/// RAM breakdown from the Memory counters, or None on any failure. A fresh query per call: these are instantaneous counters.
pub fn breakdown(total: u64, available: u64) -> Option<MemoryBreakdown> {
    const NAMES: [&str; 8] = [
        "Standby Cache Reserve Bytes", "Standby Cache Normal Priority Bytes", "Standby Cache Core Bytes",
        "Free & Zero Page List Bytes",
        "Pool Nonpaged Bytes", "Pool Paged Resident Bytes", "System Driver Resident Bytes", "System Code Resident Bytes",
    ];
    let mut query = PDH_HQUERY::default();
    if unsafe { PdhOpenQueryW(PCWSTR::null(), 0, &mut query) } != 0 { return None; }
    let result = (|| {
        let mut vals = [0f64; 8];
        let mut counters = Vec::new();
        for n in NAMES {
            let w = super::wide(&format!(r"\Memory\{n}"));
            let mut c = PDH_HCOUNTER::default();
            if unsafe { PdhAddEnglishCounterW(query, PCWSTR(w.as_ptr()), 0, &mut c) } != 0 { return None; }
            counters.push(c);
        }
        if unsafe { PdhCollectQueryData(query) } != 0 { return None; }
        for (v, c) in vals.iter_mut().zip(&counters) { *v = double(*c)?; }
        let b = |i: usize| vals[i].max(0.0) as u64;
        Some(compute_breakdown(total, available, b(0) + b(1) + b(2), b(3), b(4) + b(5) + b(6) + b(7)))
    })();
    unsafe { PdhCloseQuery(query) };
    result
}

/// apps = (total - available) - system, floored at 0.
pub(crate) fn compute_breakdown(total: u64, available: u64, standby: u64, free: u64, system: u64) -> MemoryBreakdown {
    let in_use = total.saturating_sub(available);
    MemoryBreakdown { apps_bytes: in_use.saturating_sub(system), system_bytes: system, standby_bytes: standby, free_bytes: free }
}

// ---- memory history: one sample every 30 s for the last hour --------------------------------

const CAP: usize = 120;
const EVERY: std::time::Duration = std::time::Duration::from_secs(30);
static HISTORY: Mutex<VecDeque<MemorySample>> = Mutex::new(VecDeque::new());

pub(crate) fn push_capped(buf: &mut VecDeque<MemorySample>, s: MemorySample, cap: usize) {
    buf.push_back(s);
    while buf.len() > cap { buf.pop_front(); }
}

fn sample_now() {
    let Ok(ms) = super::memory::status() else { return };
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_secs() as i64);
    let s = MemorySample { t: super::rfc3339_from_unix(secs), used_percent: ms.dwMemoryLoad as f32 };
    if let Ok(mut h) = HISTORY.lock() { push_capped(&mut h, s, CAP); }
}

/// Starts the sampler thread: first sample now, then every 30 s.
pub fn start_history() {
    let _ = std::thread::Builder::new().name("mem-history".into()).spawn(|| loop {
        sample_now();
        std::thread::sleep(EVERY);
    });
}

pub fn history() -> Result<MemoryHistory, String> {
    let h = HISTORY.lock().map_err(|_| "history poisoned".to_string())?;
    Ok(MemoryHistory { samples: h.iter().cloned().collect() })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ring_buffer_caps_and_drops_oldest() {
        let mut b = VecDeque::new();
        for i in 0..130 { push_capped(&mut b, MemorySample { t: i.to_string(), used_percent: i as f32 }, CAP); }
        assert_eq!(b.len(), 120);
        assert_eq!(b.front().unwrap().t, "10");
        assert_eq!(b.back().unwrap().t, "129");
    }

    #[test]
    fn breakdown_apps_floors_at_zero() {
        let b = compute_breakdown(16_000, 10_000, 3_000, 1_000, 2_000);
        assert_eq!((b.apps_bytes, b.system_bytes, b.standby_bytes, b.free_bytes), (4_000, 2_000, 3_000, 1_000));
        let b = compute_breakdown(16_000, 15_000, 0, 0, 5_000); // system larger than in-use
        assert_eq!(b.apps_bytes, 0);
    }

    #[test]
    fn cpu_delta() {
        assert_eq!(cpu_percent((0, 0, 0), (50, 100, 0)), 50.0); // kernel includes idle
        assert_eq!(cpu_percent((10, 10, 10), (10, 10, 10)), 0.0);
        assert_eq!(cpu_percent((0, 0, 0), (0, 100, 100)), 100.0);
    }

    #[test]
    fn clamps() {
        assert_eq!(clamp_pct(-4.0), 0.0);
        assert_eq!(clamp_pct(250.0), 100.0);
        assert_eq!(clamp_pct(f64::NAN), 0.0);
    }
}
