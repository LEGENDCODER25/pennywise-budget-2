import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Lock,
  Pencil,
  RotateCcw,
  Trash2,
  Unlock,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageTitle, Panel } from "@/components/finance/AppShell";
import { useConfirm } from "@/components/finance/ConfirmDialog";
import { NativeSelect } from "@/components/finance/NativeSelect";
import { PinDialog } from "@/components/finance/PinDialog";
import {
  clearBackupDirectoryHandle,
  isFolderPickerSupported,
  loadBackupDirectoryHandle,
  performBackup,
  pickBackupFolder,
} from "@/lib/backup";
import { exportExcel } from "@/lib/excel";
import {
  allTags,
  deleteForever,
  hashPin,
  isBackupLike,
  isPin,
  KIND_LABEL,
  money,
  normalizeData,
  renamePurpose,
  renameTag,
  restoreFromTrash,
  trashDaysLeft,
  type AutoBackupFrequency,
} from "@/lib/finance";
import { useFinance } from "@/lib/finance-store";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Ledgerly" },
      { name: "description", content: "Back up and restore all your Ledgerly data." },
      { property: "og:title", content: "Settings — Ledgerly" },
      { property: "og:description", content: "Back up and restore all your Ledgerly data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Settings,
});

function Settings() {
  const { data, restore, update } = useFinance();
  const ask = useConfirm();
  const [purpose, setPurpose] = useState("");
  const [editingPurpose, setEditingPurpose] = useState<string | null>(null);
  const [purposeDraft, setPurposeDraft] = useState("");
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState("");
  const [folderSupported, setFolderSupported] = useState(false);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [trashUnlocked, setTrashUnlocked] = useState(false);
  const [pinDialogAction, setPinDialogAction] = useState<
    null | "unlock-trash" | "change-pin" | "remove-pin"
  >(null);
  const [newPinInput, setNewPinInput] = useState("");
  const [changingPin, setChangingPin] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const tags = allTags(data);
  const hasPin = !!data.settings.pinHash;

  useEffect(() => {
    setFolderSupported(isFolderPickerSupported());
    void loadBackupDirectoryHandle().then((handle) => {
      if (handle) setFolderName(handle.name);
    });
  }, []);

  const addPurpose = () => {
    const p = purpose.trim();
    if (!p) return;
    if (data.purposes.some((x) => x.toLowerCase() === p.toLowerCase())) {
      toast.error("That purpose already exists.");
      return;
    }
    update((d) => ({ ...d, purposes: [...d.purposes, p] }));
    setPurpose("");
  };

  const savePurposeRename = async (oldName: string) => {
    const next = purposeDraft.trim();
    if (!next || next === oldName) {
      setEditingPurpose(null);
      return;
    }
    if (
      !(await ask({
        title: "Save changes?",
        description: `Rename label "${oldName}" to "${next}"?`,
        action: "Save",
        destructive: false,
      }))
    ) {
      return;
    }
    update((d) => renamePurpose(d, oldName, next));
    setEditingPurpose(null);
    toast.success("Label renamed");
  };

  const saveTagRename = async (oldTag: string) => {
    const next = tagDraft.trim().toLowerCase();
    if (!next || next === oldTag) {
      setEditingTag(null);
      return;
    }
    if (
      !(await ask({
        title: "Save changes?",
        description: `Rename tag "#${oldTag}" to "#${next}"?`,
        action: "Save",
        destructive: false,
      }))
    ) {
      return;
    }
    update((d) => renameTag(d, oldTag, next));
    setEditingTag(null);
    toast.success("Tag renamed");
  };

  const backup = async () => {
    const res = await performBackup(data, { trigger: "manual" });
    toast.success(
      res.mode === "folder" && res.folderName
        ? `Backup saved to ${res.folderName}/${res.filename}`
        : "Backup downloaded",
    );
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const parsed: unknown = JSON.parse(await f.text());
      if (!isBackupLike(parsed)) throw new Error("bad");
      const { app: _a, exportedAt: _e, ...rest } = parsed as Record<string, unknown>;
      if (
        !(await ask({
          title: "Replace everything in this browser with this backup?",
          action: "Restore",
        }))
      )
        return;
      restore(normalizeData(rest));
      toast.success("Backup restored.");
    } catch {
      toast.error("That file isn't a Ledgerly backup.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const chooseFolder = async () => {
    try {
      const chosen = await pickBackupFolder();
      if (chosen) {
        setFolderName(chosen);
        toast.success(`Backup folder set to "${chosen}"`);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      toast.error("Could not access the chosen folder.");
    }
  };

  const clearFolder = async () => {
    await clearBackupDirectoryHandle();
    setFolderName(null);
    toast("Backup folder cleared. Browser downloads will be used.");
  };

  const saveNewPin = async () => {
    if (!isPin(newPinInput)) {
      toast.error("Enter a 4-digit PIN.");
      return;
    }
    const nextHash = await hashPin(newPinInput);
    update((d) => ({ ...d, settings: { ...d.settings, pinHash: nextHash } }));
    setNewPinInput("");
    setChangingPin(false);
    toast.success("4-digit PIN saved");
  };

  const autoEnabled = data.settings.autoBackupEnabled === true;
  const autoFreq: AutoBackupFrequency = data.settings.autoBackupFrequency ?? "daily";

  return (
    <>
      <PageTitle title="Settings" sub="Keep a copy of your books safe." />
      <Panel title="Purpose options" className="mb-6">
        <p className="mb-3 text-sm text-muted-foreground">
          These appear in the Purpose dropdown on every transaction.
        </p>
        <ul className="mb-3 flex flex-wrap gap-1.5">
          {data.purposes.map((p) =>
            editingPurpose === p ? (
              <li key={p} className="flex items-center gap-1">
                <Input
                  aria-label={`Rename label ${p}`}
                  value={purposeDraft}
                  onChange={(e) => setPurposeDraft(e.target.value)}
                  className="h-8 w-36 text-sm"
                  autoFocus
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={`Save label ${p}`}
                  disabled={!purposeDraft.trim() || purposeDraft.trim() === p}
                  onClick={() => void savePurposeRename(p)}
                >
                  <Check className="size-3.5" /> Save
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label={`Cancel renaming ${p}`}
                  onClick={() => setEditingPurpose(null)}
                >
                  <X className="size-3.5" />
                </Button>
              </li>
            ) : (
              <li
                key={p}
                className="flex items-center gap-1 rounded-full bg-secondary py-0.5 pl-3 pr-1 text-sm"
              >
                <span>{p}</span>
                <button
                  type="button"
                  aria-label={`Rename ${p}`}
                  className="rounded-full p-0.5 hover:bg-muted"
                  onClick={() => {
                    setEditingPurpose(p);
                    setPurposeDraft(p);
                  }}
                >
                  <Pencil className="size-3" />
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${p}`}
                  className="rounded-full p-0.5 hover:bg-muted"
                  onClick={async () => {
                    if (
                      !(await ask({
                        title: `Remove "${p}"?`,
                        description: "Transactions already using it keep their purpose.",
                        action: "Remove",
                      }))
                    )
                      return;
                    update((d) => ({ ...d, purposes: d.purposes.filter((x) => x !== p) }));
                  }}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ),
          )}
          {data.purposes.length === 0 && (
            <li className="text-xs text-muted-foreground">No options yet</li>
          )}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addPurpose();
          }}
        >
          <Input
            aria-label="New purpose"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="Add a purpose, e.g. Travel"
            className="h-9"
          />
          <Button type="submit" variant="outline" disabled={!purpose.trim()}>
            Add
          </Button>
        </form>
        {tags.length > 0 && (
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-2 text-sm font-medium">Tags / labels</p>
            <ul className="flex flex-wrap gap-1.5">
              {tags.map((g) =>
                editingTag === g ? (
                  <li key={g} className="flex items-center gap-1">
                    <Input
                      aria-label={`Rename tag ${g}`}
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      className="h-8 w-36 text-sm"
                      autoFocus
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={`Save tag ${g}`}
                      disabled={!tagDraft.trim() || tagDraft.trim().toLowerCase() === g}
                      onClick={() => void saveTagRename(g)}
                    >
                      <Check className="size-3.5" /> Save
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      aria-label={`Cancel renaming tag ${g}`}
                      onClick={() => setEditingTag(null)}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </li>
                ) : (
                  <li
                    key={g}
                    className="flex items-center gap-1 rounded-full bg-secondary py-0.5 pl-3 pr-1.5 text-sm"
                  >
                    <span>#{g}</span>
                    <button
                      type="button"
                      aria-label={`Rename tag ${g}`}
                      className="rounded-full p-0.5 hover:bg-muted"
                      onClick={() => {
                        setEditingTag(g);
                        setTagDraft(g);
                      }}
                    >
                      <Pencil className="size-3" />
                    </button>
                  </li>
                ),
              )}
            </ul>
          </div>
        )}
      </Panel>
      <Panel title="Recurring payments" className="mb-6">
        <p className="mb-3 text-sm text-muted-foreground">
          Created when you pick "Repeat" on a new transaction. Due entries are added automatically
          each time you open the app.
        </p>
        {data.recurring.length === 0 ? (
          <p className="text-xs text-muted-foreground">No recurring payments yet</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.recurring.map((r) => (
              <li
                key={r.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.template.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {KIND_LABEL[r.template.kind]} ·{" "}
                    <span className="num">{money(r.template.amount)}</span> ·{" "}
                    {r.frequency === "weekly" ? "every week" : "every month"} · next{" "}
                    <span className="num">{r.nextDate}</span>
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Stop ${r.template.description}`}
                  onClick={async () => {
                    if (
                      !(await ask({
                        title: `Stop "${r.template.description}"?`,
                        description: "Entries already created stay in your books.",
                        action: "Stop",
                      }))
                    )
                      return;
                    update((d) => ({ ...d, recurring: d.recurring.filter((x) => x.id !== r.id) }));
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Trash Bin & 4-Digit PIN" className="mb-6">
        <p className="mb-3 text-sm text-muted-foreground">
          Protect the Trash Bin and account opening balance adjustments with one 4-digit PIN.
        </p>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {!hasPin || changingPin ? (
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void saveNewPin();
              }}
            >
              <Input
                aria-label="4-digit PIN"
                type="password"
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                value={newPinInput}
                onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="4-digit PIN"
                className="num h-9 w-32 tracking-widest"
              />
              <Button type="submit" size="sm" disabled={!isPin(newPinInput)}>
                {hasPin ? "Save new PIN" : "Set 4-digit PIN"}
              </Button>
              {changingPin && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setChangingPin(false);
                    setNewPinInput("");
                  }}
                >
                  Cancel
                </Button>
              )}
            </form>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                <Lock className="size-3.5" /> 4-digit PIN is active
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPinDialogAction("change-pin")}
              >
                Change PIN
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => setPinDialogAction("remove-pin")}
              >
                Remove PIN
              </Button>
            </>
          )}
        </div>
        {hasPin && !trashUnlocked ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPinDialogAction("unlock-trash")}
          >
            <Unlock className="size-4" /> Unlock Trash Bin ({data.trash.length})
          </Button>
        ) : data.trash.length === 0 ? (
          <p className="text-xs text-muted-foreground">Trash Bin is empty.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.trash.map((t) => {
              const label = "description" in t.item ? t.item.description : t.item.name;
              return (
                <li
                  key={t.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{label}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.type} · {trashDaysLeft(t)}d left
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        update((d) => restoreFromTrash(d, t.id));
                        toast.success("Restored from Trash Bin");
                      }}
                    >
                      <RotateCcw className="size-3.5" /> Restore
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete ${label} forever`}
                      onClick={() => update((d) => deleteForever(d, t.id))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Panel title="Backup & restore">
        <p className="mb-4 text-sm text-muted-foreground">
          The backup includes accounts, categories, sub-categories, tags, transactions, debts and
          loans, money lent and borrowed, budgets, recurring payments and stock items. On iPhone,
          choose "Save to Files" after downloading.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void backup()}>
            <Download className="size-4" /> Download Full Backup (.json)
          </Button>
          <Button variant="outline" onClick={() => void exportExcel(data)}>
            <FileSpreadsheet className="size-4" /> Export to Excel (.xlsx)
          </Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload className="size-4" /> Restore From Backup (.json)
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            data-testid="restore-input"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </div>
        <div className="mt-6 space-y-4 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <Label htmlFor="auto-backup-toggle" className="text-base font-medium">
                Auto-Backup
              </Label>
              <p className="text-xs text-muted-foreground">
                Automatically export a JSON backup file on schedule or when your books change.
              </p>
            </div>
            <Switch
              id="auto-backup-toggle"
              checked={autoEnabled}
              onCheckedChange={(checked) =>
                update((d) => ({
                  ...d,
                  settings: {
                    ...d.settings,
                    autoBackupEnabled: checked,
                    autoBackupFrequency: d.settings.autoBackupFrequency ?? "daily",
                  },
                }))
              }
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="auto-backup-frequency">Backup frequency</Label>
              <NativeSelect
                id="auto-backup-frequency"
                value={autoFreq}
                onChange={(e) =>
                  update((d) => ({
                    ...d,
                    settings: {
                      ...d.settings,
                      autoBackupFrequency: e.target.value as AutoBackupFrequency,
                    },
                  }))
                }
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="on_change">On change</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label>Backup destination</Label>
              {folderSupported ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void chooseFolder()}
                  >
                    <FolderOpen className="size-4" />{" "}
                    {folderName ? `Folder: ${folderName}` : "Choose folder"}
                  </Button>
                  {folderName && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => void clearFolder()}
                    >
                      Clear
                    </Button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Automatic JSON file download (folder selection is unsupported in this browser).
                </p>
              )}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Last auto-backup:{" "}
            {data.settings.lastAutoBackupAt
              ? new Date(data.settings.lastAutoBackupAt).toLocaleString()
              : "Never"}
          </p>
        </div>
      </Panel>
      <PinDialog
        open={pinDialogAction !== null}
        onOpenChange={(open) => {
          if (!open) setPinDialogAction(null);
        }}
        title={
          pinDialogAction === "unlock-trash"
            ? "Unlock Trash Bin"
            : pinDialogAction === "change-pin"
              ? "Confirm current PIN"
              : "Remove 4-digit PIN"
        }
        onVerified={() => {
          if (pinDialogAction === "unlock-trash") {
            setTrashUnlocked(true);
          } else if (pinDialogAction === "change-pin") {
            setChangingPin(true);
          } else if (pinDialogAction === "remove-pin") {
            update((d) => {
              const { pinHash: _removed, ...restSettings } = d.settings;
              return { ...d, settings: restSettings };
            });
            setTrashUnlocked(false);
            toast("4-digit PIN removed");
          }
          setPinDialogAction(null);
        }}
      />
    </>
  );
}
