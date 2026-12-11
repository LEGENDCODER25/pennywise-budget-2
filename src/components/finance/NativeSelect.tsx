import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function NativeSelect({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "h-9 w-full rounded-md border border-input bg-paper px-2 text-sm outline-hidden focus-visible:ring-3 focus-visible:ring-ring/40",
        className,
      )}
    />
  );
}
