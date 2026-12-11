import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Pencil, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle, Panel } from "@/components/finance/AppShell";
import { uid, type Category } from "@/lib/finance";
import { useFinance } from "@/lib/finance-store";
import { useConfirm } from "@/components/finance/ConfirmDialog";

export const Route = createFileRoute("/categories")({
  head: () => ({
    meta: [
      { title: "Categories — Ledgerly" },
      {
        name: "description",
        content: "Organise spending into parent categories and subcategories.",
      },
      { property: "og:title", content: "Categories — Ledgerly" },
      {
        property: "og:description",
        content: "Organise spending into parent categories and subcategories.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Categories,
});

function Categories() {
  const ask = useConfirm();
  const { data, update } = useFinance();
  const [name, setName] = useState("");
  const used = (pred: (s: { categoryId: string; subcategoryId?: string }) => boolean) =>
    data.transactions.some((t) => t.splits.some(pred));
  const setCat = (id: string, fn: (c: Category) => Category) =>
    update((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? fn(c) : c)) }));

  return (
    <>
      <PageTitle title="Categories" sub="Parent categories with nested subcategories." />
      <Panel className="mb-6">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            update((d) => ({
              ...d,
              categories: [...d.categories, { id: uid(), name: name.trim(), subcategories: [] }],
            }));
            setName("");
          }}
        >
          <Input
            aria-label="New category name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New category, e.g. Health"
          />
          <Button type="submit" disabled={!name.trim()}>
            <Plus className="size-4" /> Add
          </Button>
        </form>
      </Panel>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {data.categories.map((c) => (
          <CategoryCard
            key={c.id}
            cat={c}
            onRename={(n) => setCat(c.id, (x) => ({ ...x, name: n }))}
            onAddSub={(n) =>
              setCat(c.id, (x) => ({
                ...x,
                subcategories: [...x.subcategories, { id: uid(), name: n }],
              }))
            }
            onRenameSub={(sid, n) =>
              setCat(c.id, (x) => ({
                ...x,
                subcategories: x.subcategories.map((s) => (s.id === sid ? { ...s, name: n } : s)),
              }))
            }
            onRemoveSub={async (sid) => {
              if (used((s) => s.subcategoryId === sid)) {
                toast.error("Transactions use this subcategory.");
                return;
              }
              if (!(await ask({ title: "Delete this subcategory?" }))) return;
              setCat(c.id, (x) => ({
                ...x,
                subcategories: x.subcategories.filter((s) => s.id !== sid),
              }));
            }}
            onDelete={async () => {
              if (used((s) => s.categoryId === c.id)) {
                toast.error("Transactions use this category.");
                return;
              }
              if (
                !(await ask({
                  title: `Delete category "${c.name}"?`,
                  description: "Its subcategories will be deleted too. This can't be undone.",
                }))
              )
                return;
              update((d) => ({ ...d, categories: d.categories.filter((x) => x.id !== c.id) }));
            }}
          />
        ))}
      </div>
    </>
  );
}

function CategoryCard({
  cat,
  onRename,
  onAddSub,
  onRenameSub,
  onRemoveSub,
  onDelete,
}: {
  cat: Category;
  onRename: (n: string) => void;
  onAddSub: (n: string) => void;
  onRenameSub: (id: string, n: string) => void;
  onRemoveSub: (id: string) => void;
  onDelete: () => void;
}) {
  const ask = useConfirm();
  const [sub, setSub] = useState("");
  const [draftName, setDraftName] = useState(cat.name);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [subDraft, setSubDraft] = useState("");

  useEffect(() => {
    setDraftName(cat.name);
  }, [cat.name]);

  const trimmedCat = draftName.trim();
  const catDirty = trimmedCat !== "" && trimmedCat !== cat.name;

  const confirmRenameCategory = async () => {
    if (!catDirty) return;
    if (
      !(await ask({
        title: "Save changes?",
        description: `Rename category "${cat.name}" to "${trimmedCat}"?`,
        action: "Save",
        destructive: false,
      }))
    ) {
      return;
    }
    onRename(trimmedCat);
    toast.success("Category renamed");
  };

  const confirmRenameSub = async (sid: string, currentName: string) => {
    const next = subDraft.trim();
    if (!next || next === currentName) {
      setEditingSubId(null);
      return;
    }
    if (
      !(await ask({
        title: "Save changes?",
        description: `Rename subcategory "${currentName}" to "${next}"?`,
        action: "Save",
        destructive: false,
      }))
    ) {
      return;
    }
    onRenameSub(sid, next);
    setEditingSubId(null);
    toast.success("Subcategory renamed");
  };

  return (
    <Panel>
      <form
        className="mb-3 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void confirmRenameCategory();
        }}
      >
        <input
          aria-label="Category name"
          value={draftName}
          onChange={(e) => setDraftName(e.target.value)}
          className="min-w-0 flex-1 bg-transparent font-display text-xl font-semibold outline-hidden focus:underline"
        />
        {catDirty ? (
          <div className="flex shrink-0 items-center gap-1">
            <Button type="submit" size="sm">
              Save
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setDraftName(cat.name)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={onDelete}
          >
            Delete
          </Button>
        )}
      </form>
      <ul className="mb-3 flex flex-wrap gap-1.5">
        {cat.subcategories.map((s) =>
          editingSubId === s.id ? (
            <li key={s.id} className="flex items-center gap-1">
              <Input
                aria-label={`Rename ${s.name}`}
                value={subDraft}
                onChange={(e) => setSubDraft(e.target.value)}
                className="h-7 w-32 text-xs"
                autoFocus
              />
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="size-7"
                aria-label={`Save ${s.name}`}
                disabled={!subDraft.trim() || subDraft.trim() === s.name}
                onClick={() => void confirmRenameSub(s.id, s.name)}
              >
                <Check className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7"
                aria-label={`Cancel renaming ${s.name}`}
                onClick={() => setEditingSubId(null)}
              >
                <X className="size-3.5" />
              </Button>
            </li>
          ) : (
            <li
              key={s.id}
              className="flex items-center gap-1 rounded-full bg-secondary py-0.5 pl-3 pr-1 text-sm"
            >
              <span>{s.name}</span>
              <button
                type="button"
                aria-label={`Rename ${s.name}`}
                onClick={() => {
                  setEditingSubId(s.id);
                  setSubDraft(s.name);
                }}
                className="rounded-full p-0.5 hover:bg-muted"
              >
                <Pencil className="size-3" />
              </button>
              <button
                type="button"
                aria-label={`Remove ${s.name}`}
                onClick={() => onRemoveSub(s.id)}
                className="rounded-full p-0.5 hover:bg-muted"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ),
        )}
        {cat.subcategories.length === 0 && (
          <li className="text-xs text-muted-foreground">No subcategories</li>
        )}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (sub.trim()) {
            onAddSub(sub.trim());
            setSub("");
          }
        }}
      >
        <Input
          aria-label={`New subcategory for ${cat.name}`}
          value={sub}
          onChange={(e) => setSub(e.target.value)}
          placeholder="Add subcategory"
          className="h-8"
        />
        <Button type="submit" size="sm" variant="outline" disabled={!sub.trim()}>
          Add
        </Button>
      </form>
    </Panel>
  );
}
