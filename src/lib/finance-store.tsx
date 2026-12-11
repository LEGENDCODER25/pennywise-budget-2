import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { applyRecurring, emptyData, normalizeData, sampleData, type FinanceData } from "./finance";

/** Local calendar date, YYYY-MM-DD. */
export const today = () => new Date().toLocaleDateString("en-CA");

// Never rename this key: it holds the user's saved books across app versions.
const KEY = "ledgerly:data:v1";
const SAFETY_KEY = "ledgerly:data:v1:previous";
const INIT_TIMEOUT_MS = 3000;

interface Store {
  data: FinanceData;
  ready: boolean;
  update: (fn: (d: FinanceData) => FinanceData) => void;
  reset: (to: "empty" | "sample") => void;
  restore: (d: FinanceData) => void;
}

const Ctx = createContext<Store | null>(null);

function safeGetItem(key: string): string | null | undefined {
  try {
    return localStorage.getItem(key);
  } catch {
    return undefined;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or sandbox restrictions so the UI remains usable.
  }
}

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<FinanceData>(emptyData);
  const [ready, setReady] = useState(false);
  const [canSave, setCanSave] = useState(false);

  useEffect(() => {
    let settled = false;
    const fallbackTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      setData((prev) =>
        prev.accounts.length === 0 && prev.transactions.length === 0 ? sampleData() : prev,
      );
      setReady(true);
    }, INIT_TIMEOUT_MS);

    try {
      const raw = safeGetItem(KEY);
      if (raw === undefined) {
        // Storage unavailable (e.g. restricted iframe): still open dashboard with sample data.
        setData(sampleData());
        setCanSave(false);
      } else if (raw === null) {
        setData(sampleData());
        setCanSave(true);
      } else {
        try {
          setData(applyRecurring(normalizeData(JSON.parse(raw)), today()));
          // Keep a copy of what was there before this version touched it.
          safeSetItem(SAFETY_KEY, raw);
          setCanSave(true);
        } catch {
          // Unreadable data: never overwrite it. Park a copy and keep it untouched.
          safeSetItem(`${KEY}:unreadable:${Date.now()}`, raw);
          setCanSave(false);
        }
      }
    } catch {
      setData(sampleData());
      setCanSave(false);
    } finally {
      settled = true;
      clearTimeout(fallbackTimer);
      setReady(true);
    }

    return () => {
      clearTimeout(fallbackTimer);
    };
  }, []);

  useEffect(() => {
    if (ready && canSave) safeSetItem(KEY, JSON.stringify(data));
  }, [data, ready, canSave]);

  return (
    <Ctx.Provider
      value={{
        data,
        ready,
        update: (fn) => setData((d) => applyRecurring(fn(d), today())),
        reset: (to) => {
          setCanSave(true);
          setData(to === "sample" ? sampleData() : emptyData());
        },
        restore: (d) => {
          setCanSave(true);
          setData(normalizeData(d));
        },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useFinance() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useFinance must be inside FinanceProvider");
  return s;
}
