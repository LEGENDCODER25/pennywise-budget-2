import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageTitle, Panel } from "@/components/finance/AppShell";
import { adjustStockQuantity, uid } from "@/lib/finance";
import { useFinance } from "@/lib/finance-store";
import { useConfirm } from "@/components/finance/ConfirmDialog";

export const Route = createFileRoute("/stock")({
  head: () => ({
    meta: [
      { title: "Stock — Ledgerly" },
      { name: "description", content: "Track inventory items, units, and quantities." },
      { property: "og:title", content: "Stock — Ledgerly" },
      { property: "og:description", content: "Track inventory items, units, and quantities." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Stock,
});
function Stock() {
  const { data, update } = useFinance();
  const ask = useConfirm();
  const [edit, setEdit] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [quantity, setQuantity] = useState("0");
  const clear = () => {
    setEdit(null);
    setName("");
    setUnit("");
    setQuantity("0");
  };
  const valid =
    name.trim() &&
    unit.trim() &&
    quantity.trim() &&
    Number.isFinite(Number(quantity)) &&
    Number(quantity) >= 0;
  return (
    <>
      <PageTitle title="Stock" sub={`${data.stock.length} items`} />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Panel>
          {!data.stock.length ? (
            <p className="text-sm text-muted-foreground">No stock items yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.stock.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="break-words font-medium">{item.name}</p>
                    <p className="text-sm text-muted-foreground">
                      <span className="num">{item.quantity}</span> {item.unit}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {([-1, 1] as const).map((delta) => (
                      <Button
                        key={delta}
                        size="icon"
                        variant="outline"
                        aria-label={`${delta > 0 ? "Increase" : "Decrease"} ${item.name}`}
                        disabled={delta < 0 && item.quantity <= 0}
                        onClick={() =>
                          update((d) => ({
                            ...d,
                            stock: d.stock.map((s) =>
                              s.id === item.id
                                ? { ...s, quantity: adjustStockQuantity(s.quantity, delta) }
                                : s,
                            ),
                          }))
                        }
                      >
                        {delta > 0 ? <Plus className="size-4" /> : <Minus className="size-4" />}
                      </Button>
                    ))}
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Edit ${item.name}`}
                      onClick={() => {
                        setEdit(item.id);
                        setName(item.name);
                        setUnit(item.unit);
                        setQuantity(String(item.quantity));
                      }}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete ${item.name}`}
                      onClick={async () => {
                        if (!(await ask({ title: `Delete ${item.name}?` }))) return;
                        update((d) => ({ ...d, stock: d.stock.filter((s) => s.id !== item.id) }));
                        if (edit === item.id) clear();
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={edit ? "Edit item" : "New item"}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!valid) return;
              const item = {
                id: edit ?? uid(),
                name: name.trim(),
                unit: unit.trim(),
                quantity: Number(quantity),
              };
              update((d) => ({
                ...d,
                stock: edit ? d.stock.map((s) => (s.id === edit ? item : s)) : [...d.stock, item],
              }));
              clear();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="stock-name">Item name</Label>
              <Input id="stock-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stock-unit">Unit</Label>
              <Input
                id="stock-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="e.g. pieces, kg"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stock-quantity">Quantity</Label>
              <Input
                id="stock-quantity"
                type="number"
                min="0"
                step="0.001"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={!valid}>
                {edit ? "Save item" : "Add item"}
              </Button>
              {edit && (
                <Button type="button" variant="outline" onClick={clear}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </Panel>
      </div>
    </>
  );
}
