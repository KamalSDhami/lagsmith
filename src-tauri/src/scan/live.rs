//! Runs every scanner against this machine and prints the results.
//! `cargo test -j 3 live_scan -- --ignored --nocapture`

#[test]
#[ignore]
fn live_scan() {
    // Drivers first, so its WMI query runs before anything else has set up COM in this process.
    let t = std::time::Instant::now();
    println!("drivers: {:#?} ({:?})", super::drivers::check(), t.elapsed());
    println!("hardware: {:#?}", super::hardware::read());
    println!("storage: {:#?}", super::storage::read());
    println!("caches: {:#?}", super::storage::caches());
    println!("stability: {:#?}", super::stability::read());
    println!("startup: {:#?}", super::startup::read());
    println!("memory: {:#?}", super::memory::read());
    println!("security: {:#?}", super::security::read());
    println!("system: {:#?}", super::system::read());
    println!("anticheat: {:#?}", super::anticheat::read());
    println!("crash dumps: {:#?}", super::dumps::list());
    let t = std::time::Instant::now();
    println!("disk usage: {:#?} ({:?})", super::diskusage::read(), t.elapsed());
    println!("store apps: {:#?}", super::storeapps::read());
}

#[test]
#[ignore]
fn live_power() {
    println!("battery driver (design, full mWh): {:?}", super::battery::capacity_mwh());
    println!("power: {:#?}", super::system::read().map(|s| s.power));
}

#[test]
#[ignore]
fn live_v3() {
    println!("perf (first): {:?}", super::perf::read());
    std::thread::sleep(std::time::Duration::from_millis(1000));
    println!("perf (second): {:?}", super::perf::read());
    println!("breakdown via memory: {:?}", super::memory::read().map(|m| m.breakdown));
    super::perf::start_history();
    std::thread::sleep(std::time::Duration::from_millis(500));
    println!("history: {:?}", super::perf::history());
    let icons = super::icons::read();
    if let Ok(m) = &icons {
        for (k, v) in m { println!("icon {k}: {} chars, {}", v.len(), &v[..40.min(v.len())]); }
    }
    println!("icon count: {:?}", icons.map(|m| m.len()));
    println!("cycle count: {:?}", super::battery::cycle_count());
}
