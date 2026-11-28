import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { FindingId, FindingRecord } from "../types";
import { act, call } from "./api";
import { buildScanReport } from "./derive";
import type { ScanRun, SystemData } from "./useSystemData";

/** Persisted findings (spec 10). Resolved comes only from a stored record, never from a click. */
export interface FindingsStore {
  records: FindingRecord[];
  resolved: FindingRecord[];
  byId: (id: FindingId) => FindingRecord | undefined;
}

const Ctx = createContext<FindingsStore>({ records: [], resolved: [], byId: () => undefined });
export const FindingsContext = Ctx;
export const useFindingsStore = () => useContext(Ctx);

function inputs(data: SystemData) {
  const ok = <T,>(l: { status: string; data?: T }) => (l.status === "ok" ? l.data : undefined);
  return {
    stability: ok(data.get_stability),
    storage: ok(data.get_storage),
    hardware: ok(data.get_hardware),
    startup: ok(data.get_startup),
    security: ok(data.get_security),
    system: ok(data.get_system),
    anticheat: ok(data.get_anticheat),
    gpuPreferences: ok(data.get_gpu_preferences),
  };
}

/** Reads the stored records at start and sends one report after each finished scan. */
export function useFindings(data: SystemData, scan: ScanRun | null): FindingsStore {
  const [records, setRecords] = useState<FindingRecord[]>([]);
  const dataRef = useRef(data);
  dataRef.current = data;
  const recorded = useRef<number | null>(null);

  useEffect(() => {
    call("get_findings_history").then(setRecords, () => {});
  }, []);

  const finished = scan && scan.finishedAt && !scan.cancelled ? scan.id : null;
  useEffect(() => {
    if (finished === null || recorded.current === finished) return;
    // Let the last read land in state before reading it.
    const t = window.setTimeout(() => {
      recorded.current = finished;
      act("record_scan", { report: buildScanReport(inputs(dataRef.current)) }).then(setRecords, () => {});
    }, 50);
    return () => window.clearTimeout(t);
  }, [finished]);

  return useMemo(
    () => ({
      records,
      resolved: records.filter((r) => r.state === "resolved"),
      byId: (id) => records.find((r) => r.id === id),
    }),
    [records],
  );
}
