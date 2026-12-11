import type { FinanceData } from "./finance";
import { downloadFile } from "./sounds";

interface DirectoryHandleLike {
  name: string;
  queryPermission?: (opts?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (opts?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  getFileHandle: (
    name: string,
    opts?: { create?: boolean },
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

const DB_NAME = "ledgerly:backup-handles";
const STORE_NAME = "handles";
const HANDLE_KEY = "backup-folder";

let memoryHandle: DirectoryHandleLike | null = null;

export function isFolderPickerSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "showDirectoryPicker" in window &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker ===
      "function"
  );
}

export function buildBackupJson(data: FinanceData, now = new Date()): string {
  return JSON.stringify(
    {
      app: "ledgerly",
      exportedAt: now.toISOString(),
      ...data,
    },
    null,
    2,
  );
}

export function backupFilename(now = new Date(), includeTime = false): string {
  const date = now.toISOString().slice(0, 10);
  if (!includeTime) return `ledgerly-backup-${date}.json`;
  const time = now.toISOString().slice(11, 19).replace(/:/g, "");
  return `ledgerly-backup-${date}-${time}.json`;
}

export function dataBackupFingerprint(data: FinanceData): string {
  const { settings, ...records } = data;
  const { lastAutoBackupAt: _ignored, ...stableSettings } = settings;
  return JSON.stringify({ ...records, settings: stableSettings });
}

function openHandleDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveBackupDirectoryHandle(handle: DirectoryHandleLike): Promise<void> {
  memoryHandle = handle;
  const db = await openHandleDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadBackupDirectoryHandle(): Promise<DirectoryHandleLike | null> {
  if (memoryHandle) return memoryHandle;
  const db = await openHandleDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
      req.onsuccess = () => {
        const val = (req.result as DirectoryHandleLike | undefined) ?? null;
        memoryHandle = val;
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearBackupDirectoryHandle(): Promise<void> {
  memoryHandle = null;
  const db = await openHandleDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function pickBackupFolder(): Promise<string | null> {
  if (!isFolderPickerSupported()) return null;
  const picker = (
    window as unknown as {
      showDirectoryPicker: (opts?: { mode?: "read" | "readwrite" }) => Promise<DirectoryHandleLike>;
    }
  ).showDirectoryPicker;
  const handle = await picker({ mode: "readwrite" });
  await saveBackupDirectoryHandle(handle);
  return handle.name;
}

export async function performBackup(
  data: FinanceData,
  options: { trigger?: "manual" | "auto"; now?: Date } = {},
): Promise<{ mode: "folder" | "download"; filename: string; folderName?: string }> {
  const now = options.now ?? new Date();
  const isOnChange =
    options.trigger === "auto" && data.settings.autoBackupFrequency === "on_change";
  const filename = backupFilename(now, isOnChange);
  const body = buildBackupJson(data, now);

  const handle = await loadBackupDirectoryHandle();
  if (handle) {
    try {
      let granted = (await handle.queryPermission?.({ mode: "readwrite" })) === "granted";
      if (!granted && options.trigger === "manual") {
        granted = (await handle.requestPermission?.({ mode: "readwrite" })) === "granted";
      }
      if (granted) {
        const fileHandle = await handle.getFileHandle(filename, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(body);
        await writable.close();
        return { mode: "folder", filename, folderName: handle.name };
      }
    } catch {
      // Fall back to standard JSON file download if directory handle is unavailable.
    }
  }

  downloadFile(filename, body, "application/json");
  return { mode: "download", filename };
}
