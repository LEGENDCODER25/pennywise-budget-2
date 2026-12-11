import { useEffect } from "react";
import { BellRing } from "lucide-react";
import { daysBetween, nextDueDate } from "@/lib/finance";
import { today, useFinance } from "@/lib/finance-store";
import { playSound } from "@/lib/sounds";

/** Accounts with a payment due in the next 7 days; plays the chosen sound once a day when one is due within 3. */
export function DueReminders() {
  const { data } = useFinance();
  const now = today();
  const due = data.accounts
    .filter((a) => a.dueDay)
    .map((a) => {
      const date = nextDueDate(a.dueDay ?? 1, now);
      return { a, date, days: daysBetween(now, date) };
    })
    .filter((x) => x.days <= 7)
    .sort((x, y) => x.days - y.days);
  const urgent = due.find((x) => x.days <= 3);
  useEffect(() => {
    if (!urgent) return;
    const key = `ledgerly:reminded:${now}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    playSound(urgent.a.reminderSound ?? "chime");
  }, [urgent, now]);
  if (!due.length) return null;
  return (
    <section className="mb-6 rounded-lg border border-border bg-card p-4" aria-label="Payment reminders">
      <h2 className="mb-2 flex items-center gap-2 font-semibold">
        <BellRing className="size-4 text-loss" /> Payments due soon
      </h2>
      <ul className="space-y-1 text-sm">
        {due.map(({ a, date, days }) => (
          <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <span className="truncate">{a.name}</span>
            <span className={days <= 3 ? "font-medium text-loss" : "text-muted-foreground"}>
              {days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due in ${days} days`} · <span className="num">{date}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
