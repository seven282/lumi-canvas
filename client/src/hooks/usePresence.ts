// Keep a panel mounted for its exit animation after `open` flips
// false. Entrances run 220–320ms; exits ~180ms (65–75% rule).
import { useEffect, useState } from "react";
import { prefersReducedMotion } from "../lib/motion";
import { DUR_MS } from "../lib/tokens";

export function usePresence(
  open: boolean,
  exitMs: number = DUR_MS.exit,
): { mounted: boolean; leaving: boolean } {
  const [mounted, setMounted] = useState(open);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      setLeaving(false);
      return;
    }
    if (!mounted) return;
    if (prefersReducedMotion()) {
      setMounted(false);
      setLeaving(false);
      return;
    }
    setLeaving(true);
    const t = window.setTimeout(() => {
      setMounted(false);
      setLeaving(false);
    }, exitMs);
    return () => window.clearTimeout(t);
  }, [open, exitMs]);
  return { mounted, leaving };
}
