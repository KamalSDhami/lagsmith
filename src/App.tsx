import { useEffect, useRef, useState } from "react";
import { Sidebar, useSidebar } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import { Tour } from "./components/Tour";
import { SettingsPage } from "./pages/SettingsPage";
import { loadSettings, watchSettingsChanged, watchSystemTheme } from "./lib/settings";
import { inTauri } from "./lib/api";
import { navDots } from "./lib/navDots";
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
import { DashboardPage } from "./pages/DashboardPage";
import { PAGE_LAYOUT, type Page } from "./pages/nav";
import { NavContext, type Go } from "./lib/navContext";
import { SysContext, useSystemData, value, type Cmd } from "./lib/useSystemData";
import { FindingsContext, useFindings } from "./lib/findings";

/** Commands a page loads on first visit (the rest load at start). */
const PAGE_NEEDS: Partial<Record<Page, Cmd[]>> = {
  crash: ["list_crash_dumps"],
  hardware: ["get_disk_usage", "get_memory"],
  memory: ["get_memory"],
  storage: ["get_caches", "get_disk_usage", "get_history"],
  history: ["get_history"],
  debloat: ["get_store_apps", "get_storage"],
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
  const { collapsed, toggle } = useSidebar(page);
  const dots = navDots(data);
  const layout = PAGE_LAYOUT[page];

  useEffect(() => {
    void loadSettings();
    const offTheme = watchSystemTheme();
    const offSettings = watchSettingsChanged();
    return () => {
      offTheme();
      offSettings();
    };
  }, []);

  // Tray menu: Settings... and About open the Settings page. A window the tray just created reads __LAGSMITH_BOOT__ instead.
  useEffect(() => {
    if (!inTauri) return;
    const boot = (window as unknown as { __LAGSMITH_BOOT__?: { nav?: string | null } }).__LAGSMITH_BOOT__;
    if (boot?.nav && boot.nav in PAGE_LAYOUT) go(boot.nav as Page);
    const off = import("@tauri-apps/api/event").then(({ listen }) =>
      listen<string>("navigate", (e) => {
        if (e.payload in PAGE_LAYOUT) go(e.payload as Page);
      }),
    );
    return () => void off.then((f) => f());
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


  const scanning = !!scan && !scan.finishedAt && !scan.cancelled;

  return (
    <SysContext.Provider value={sys}>
      <FindingsContext.Provider value={findingsStore}>
      <NavContext.Provider value={{ from: target.from, go, layout, page }}>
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
          <TitleBar />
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
            <div key={page} className={`animate-page mx-auto flex max-w-[1600px] flex-col pr-4 pl-6 ${layout === "fit" ? "h-full pt-3 pb-6" : "min-h-full pt-3 pb-6"}`}>
              {page === "dashboard" && (
                <DashboardPage userName={userName} onScan={startScan} scanning={scanning} finishedAt={scan?.finishedAt ?? null} onOpen={open} />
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
