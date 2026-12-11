import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { hashPin, isPin, verifyPin } from "@/lib/finance";
import { useFinance } from "@/lib/finance-store";

interface PinDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  onVerified: () => void;
}

export function PinDialog({ open, onOpenChange, title, description, onVerified }: PinDialogProps) {
  const { data, update } = useFinance();
  const hasPin = !!data.settings.pinHash;
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setPin("");
      setConfirmPin("");
      setError(null);
    }
  }, [open]);

  const submit = async () => {
    if (submitting) return;
    if (!isPin(pin)) {
      setError("Enter a 4-digit PIN.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (hasPin && data.settings.pinHash) {
        const ok = await verifyPin(pin, data.settings.pinHash);
        if (!ok) {
          setError("Incorrect 4-digit PIN.");
          return;
        }
        onOpenChange(false);
        onVerified();
        return;
      }

      if (pin !== confirmPin) {
        setError("PINs do not match.");
        return;
      }
      const nextHash = await hashPin(pin);
      update((d) => ({ ...d, settings: { ...d.settings, pinHash: nextHash } }));
      onOpenChange(false);
      onVerified();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl">
            <Lock className="size-4 text-primary" />
            {hasPin ? (title ?? "Enter 4-digit PIN") : "Set 4-digit PIN"}
          </DialogTitle>
          <DialogDescription>
            {hasPin
              ? (description ?? "Enter your 4-digit Trash Bin PIN to continue.")
              : "Create a 4-digit PIN to protect the Trash Bin and opening balance adjustments."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="pin-input">4-digit PIN</Label>
            <Input
              id="pin-input"
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="••••"
              className="num tracking-widest"
            />
          </div>
          {!hasPin && (
            <div className="space-y-1.5">
              <Label htmlFor="pin-confirm">Confirm 4-digit PIN</Label>
              <Input
                id="pin-confirm"
                type="password"
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="••••"
                className="num tracking-widest"
              />
            </div>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {hasPin ? "Unlock" : "Set PIN & continue"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
