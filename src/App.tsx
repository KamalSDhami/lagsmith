import { useEffect, useRef, useState } from "react";
import { Sidebar, useSidebar } from "./components/Sidebar";
import { SampleBanner } from "./components/SampleBanner";
import { TitleBar } from "./components/TitleBar";
import { Tour } from "./components/Tour";
import { SettingsPage } from "./pages/SettingsPage";
import { loadSettings, watchSystemTheme } from "./lib/settings";
import { navDots } from "./lib/navDots";
import { TopBar } from "./components/TopBar";
import { ScanHero } from "./components/ScanHero";
import { StatCards } from "./components/StatCards";
import { TopFindings } from "./components/TopFindings";
import { ReviewProvider } from "./components/Review";
import { MemoryPage } from "./pages/MemoryPage";
import { ScanPage } from "./pages/ScanPage";
import { CrashPage } from "./pages/CrashPage";
import { HardwarePage } from "./pages/HardwarePage";
import { StoragePage } from "./pages/StoragePage";
import { StartupPage } from "./pages/StartupPage";
import { GamingPage } from "./pages/GamingPage";
import { CloseGuard } from "./components/CloseGuard";
import { RepairPage } from "./pages/RepairPage";
import { HistoryPage } from "./pages/HistoryPage";
import { DebloatPage } from "./pages/DebloatPage";
import { PAGE_LAYOUT, type Page } from "./pages/nav";
import { NavContext, type Go } from "./lib/navContext";
import { SysContext, useSystemData, value, type Cmd } from "./lib/useSystemData";
import { greeting, formatAgo, plural } from "./lib/format";
import { FindingsContext, useFindings } from "./lib/findings";
import { deriveFindings } from "./lib/derive";

/** Commands a page loads on first visit (the rest load at start). */
const PAGE_NEEDS: Partial<Record<Page, Cmd[]>> = {
  crash: ["list_crash_dumps"],
  hardware: ["get_disk_usage"],
  memory: ["get_memory"],
  storage: ["get_caches", "get_disk_usage", "get_history"],
  history: ["get_history"],
  debloat: ["get_store_apps"],
};

export default function App() {
  const [target, setTarget] = useState<{ page: Page; focus?: string; from: Page | null }>({ page: "dashboard", from: null });
  const { page } = target;
  const go: Go = (p, focus, from) => setTarget({ page: p, focus, from: from ?? null });
  const firstRender = useRef(true);
  const sys = useSystemData();
  const { data, load, ensure, scan, runScan } = sys;
  const findingsStore = useFindings(data, scan);
  const main = useRef<HTMLElement>(null);

  const hw = value(data.get_hardware);
  const userName = hw?.userName || null;
  const { collapsed, toggle } = useSidebar();
  const dots = navDots(data);
  const layout = PAGE_LAYOUT[page];

  useEffect(() => {
    void loadSettings();
    return watchSystemTheme();
  }, []);

  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
    ensure(...(PAGE_NEEDS[page] ?? []));
    // Keyboard and screen-reader users land on the new page heading, not on the sidebar button they pressed.
    if (!firstRender.current) main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
    firstRender.current = false;
    if (!target.focus) return;
    // Rows can arrive after the page opens (lazy loads), so wait for the target, then scroll to it and flash it.
    let tries = 0;
    let clear: number | undefined;
    const t = window.setInterval(() => {
      const el = document.querySelector(`[data-focus-id="${target.focus}"]`);
      if (el) {
        window.clearInterval(t);
        el.scrollIntoView({ block: "center" });
        el.setAttribute("data-flash", "");
        clear = window.setTimeout(() => el.removeAttribute("data-flash"), 1500);
      } else if (++tries > 40) window.clearInterval(t);
    }, 100);
    return () => {
      window.clearInterval(t);
      window.clearTimeout(clear);
    };
  }, [target, page, ensure]);

  const startScan = () => {
    runScan();
    go("scan");
  };
  const open = (p: Page, focus?: string) => go(p, focus, "dashboard");
  const ok = <T,>(l: { status: string; data?: T }) => (l.status === "ok" ? l.data : undefined);
  const dashFindings = deriveFindings({
    stability: ok(data.get_stability), storage: ok(data.get_storage), hardware: ok(data.get_hardware), startup: ok(data.get_startup),
    security: ok(data.get_security), system: ok(data.get_system), anticheat: ok(data.get_anticheat), gpuPreferences: ok(data.get_gpu_preferences),
  });
  const dashSubtitle = scan?.finishedAt
    ? `Last scan ${formatAgo(scan.finishedAt)}, ${plural(dashFindings.length, "finding", "findings")}`
    : "Not scanned yet. Scan to read this PC in one pass.";
  const scanning = !!scan && !scan.finishedAt && !scan.cancelled;

  return (
    <SysContext.Provider value={sys}>
      <FindingsContext.Provider value={findingsStore}>
      <NavContext.Provider value={{ from: target.from, go, layout }}>
      <ReviewProvider>
        <CloseGuard />
        <Tour />
        <button
          onClick={() => main.current?.querySelector<HTMLElement>("h1")?.focus()}
          className="sr-only z-50 rounded-lg bg-surface px-3 py-2 text-[0.875rem] font-medium shadow-pop focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
        >
          Skip to content
        </button>
        <div className="flex h-full min-w-[1100px] flex-col">
          <TitleBar collapsed={collapsed} onToggle={toggle} />
          <SampleBanner />
          <div className="flex min-h-0 flex-1">
          <Sidebar
            page={page}
            onNavigate={(p) => go(p)}
            scanning={scanning}
            finishedAt={scan?.finishedAt ?? null}
            onScan={startScan}
            collapsed={collapsed}
            onToggle={toggle}
            dots={dots}
          />
          <main ref={main} id="main" className="min-w-0 flex-1 overflow-y-auto">
            <div key={page} className={`animate-page mx-auto flex max-w-[1200px] flex-col px-6 ${layout === "fit" ? "h-full pt-5 pb-5" : "min-h-full pt-5 pb-5"}`}>
              {page === "dashboard" && (
                <div className="flex flex-col gap-4">
                  <TopBar
                    title={userName ? `${greeting()}, ${userName}` : greeting()}
                    subtitle={dashSubtitle}
                  />
                  <ScanHero onScan={startScan} scanning={scanning} finishedAt={scan?.finishedAt ?? null} />
                  <StatCards data={data} retry={load} onOpen={open} />
                  <div data-tour="findings"><TopFindings data={data} retry={load} onOpen={open} /></div>
                </div>
              )}
              {page === "scan" && <ScanPage onStart={runScan} onOpen={(p, f) => go(p, f, "scan")} />}
              {page === "crash" && <CrashPage />}
              {page === "hardware" && <HardwarePage />}
              {page === "memory" && <MemoryPage mem={data.get_memory} onRefresh={() => load("get_memory")} />}
              {page === "storage" && <StoragePage />}
              {page === "startup" && <StartupPage />}
              {page === "gaming" && <GamingPage />}
              {page === "repair" && <RepairPage />}
              {page === "history" && <HistoryPage />}
              {page === "debloat" && <DebloatPage />}
              {page === "settings" && <SettingsPage />}
            </div>
          </main>
          </div>
        </div>
      </ReviewProvider>
      </NavContext.Provider>
    </FindingsContext.Provider>
    </SysContext.Provider>
  );
}
