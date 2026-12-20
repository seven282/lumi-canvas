// Automatic backup (review item 100), split from useExports:
// when the board changed since the last successful backup and
// the interval passed, download an asset ZIP to the device.
// lastAt/lastKey move only after exportZip reports success; a
// failure records lastAttemptAt/lastErrorAt and retries after
// 10 minutes instead of reading as backed up forever.
import { useEffect, useRef } from "react";
import { boardStateKey } from "../lib/app-shared";
import type { AutoBackupPrefs } from "../lib/prefs";
import type { CanvasEdge, CanvasNode } from "../lib/types";

export function useAutoBackup(props: {
  activeBoard: { id: number; name: string } | null;
  activeBoardId: number | null;
  autoBackup: AutoBackupPrefs;
  edges: CanvasEdge[];
  exportBusy: string | null;
  exportZip: (
    scope?: undefined,
    opts?: { directDownload?: boolean; maxImageBytes?: number },
  ) => Promise<boolean>;
  logClient: (action: string, detail: string) => void;
  nodes: CanvasNode[];
  readOnly: boolean;
  saveAutoBackup: (next: AutoBackupPrefs) => void;
  serverNodes: CanvasNode[];
  showNotice: (
    text: string,
    opts?: { kind?: "success" | "error" | "info" },
  ) => void;
}) {
  const {
    activeBoard, activeBoardId, autoBackup, edges, exportBusy,
    exportZip, logClient, nodes, readOnly, saveAutoBackup,
    serverNodes, showNotice,
  } = props;
  const autoBackupRef = useRef(autoBackup);
  autoBackupRef.current = autoBackup;
  // Latest state for the interval (v1.6.4): the old closure froze
  // at the last nodes.length change and backed up the OLD canvas.
  const backupStateRef = useRef({ activeBoard, activeBoardId, edges, exportBusy, exportZip, nodes, readOnly, serverNodes });
  backupStateRef.current = { activeBoard, activeBoardId, edges, exportBusy, exportZip, nodes, readOnly, serverNodes }; // latest
  useEffect(() => {
    const check = () => {
      const cfg = autoBackupRef.current;
      const s = backupStateRef.current;
      if (!cfg.enabled || s.readOnly || s.exportBusy) return;
      if (s.activeBoardId == null || s.nodes.length === 0) return;
      const key = `${s.activeBoardId}:${boardStateKey({ nodes: s.serverNodes, edges: s.edges })}`;
      if (key === cfg.lastKey) return;
      if (Date.now() - cfg.lastAt < cfg.intervalMin * 60_000) return;
      // Failed attempts retry after 10 minutes, not every tick.
      if (Date.now() - (cfg.lastAttemptAt ?? 0) < 10 * 60_000 && (cfg.lastErrorAt ?? 0) > cfg.lastAt) return;
      // Idle/battery gate + size cap (item 19): skip while hidden
      // or low-battery/not-charging; next minute tick retries.
      if (document.hidden) return;
      const start = () => {
        // Bookkeeping after success only (item 100): lastAt/
        // lastKey used to be written before packing, so a failed
        // or oversized pack still read as "backed up" and the
        // same board state never retried.
        showNotice("自动备份：正在把资产包 ZIP 下载到你的设备（默认下载文件夹）");
        void s
          .exportZip(undefined, { directDownload: true, maxImageBytes: 150 * 1024 * 1024 })
          .then((ok) => {
            const now = Date.now();
            const current = autoBackupRef.current;
            if (ok) {
              saveAutoBackup({
                ...current,
                lastAt: now,
                lastKey: key,
                lastAttemptAt: now,
              });
              logClient("自动备份", `「${s.activeBoard?.name ?? "项目"}」资产包 ZIP 已下载到设备`);
            } else {
              saveAutoBackup({
                ...current,
                lastAttemptAt: now,
                lastErrorAt: now,
              });
              logClient("自动备份失败", `「${s.activeBoard?.name ?? "项目"}」资产包没打包成功，稍后自动重试`);
              showNotice("自动备份没成功，稍后会自动重试；也可以在数据与备份里手动备份", { kind: "error" });
            }
          });
      };
      const nav = navigator as unknown as {
        getBattery?: () => Promise<{ charging: boolean; level: number }>;
      };
      if (nav.getBattery) {
        void nav.getBattery()
          .then((b) => { if (b.charging || b.level > 0.2) start(); })
          .catch(start);
      } else start();
    };
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, []);
}
