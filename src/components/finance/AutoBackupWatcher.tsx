import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { dataBackupFingerprint, performBackup } from "@/lib/backup";
import { isAutoBackupDue } from "@/lib/finance";
import { useFinance } from "@/lib/finance-store";

export function AutoBackupWatcher() {
  const { data, ready, update } = useFinance();
  const lastFingerprintRef = useRef<string | null>(null);
  const runningRef = useRef(false);

  const enabled = data.settings.autoBackupEnabled === true;
  const frequency = data.settings.autoBackupFrequency ?? "daily";
  const fingerprint = dataBackupFingerprint(data);

  useEffect(() => {
    if (!ready) return;
    if (lastFingerprintRef.current === null) {
      lastFingerprintRef.current = fingerprint;
      return;
    }

    if (!enabled || frequency !== "on_change") {
      lastFingerprintRef.current = fingerprint;
      return;
    }

    if (fingerprint === lastFingerprintRef.current) return;

    const timer = setTimeout(() => {
      if (runningRef.current) return;
      runningRef.current = true;
      lastFingerprintRef.current = fingerprint;
      void performBackup(data, { trigger: "auto" })
        .then((res) => {
          update((d) => ({
            ...d,
            settings: { ...d.settings, lastAutoBackupAt: new Date().toISOString() },
          }));
          toast.success(
            res.mode === "folder" && res.folderName
              ? `Auto-backup saved to ${res.folderName}`
              : "Auto-backup downloaded",
          );
        })
        .finally(() => {
          runningRef.current = false;
        });
    }, 1500);

    return () => clearTimeout(timer);
  }, [ready, enabled, frequency, fingerprint, data, update]);

  useEffect(() => {
    if (!ready || !enabled || frequency === "on_change") return;

    const checkSchedule = () => {
      if (runningRef.current || !isAutoBackupDue(data.settings)) return;
      runningRef.current = true;
      void performBackup(data, { trigger: "auto" })
        .then((res) => {
          update((d) => ({
            ...d,
            settings: { ...d.settings, lastAutoBackupAt: new Date().toISOString() },
          }));
          toast.success(
            res.mode === "folder" && res.folderName
              ? `Scheduled auto-backup saved to ${res.folderName}`
              : "Scheduled auto-backup downloaded",
          );
        })
        .finally(() => {
          runningRef.current = false;
        });
    };

    checkSchedule();
    const interval = setInterval(checkSchedule, 60_000);
    return () => clearInterval(interval);
  }, [ready, enabled, frequency, data, update]);

  return null;
}
