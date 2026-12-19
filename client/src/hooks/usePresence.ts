// Keep a panel mounted for its exit animation after `open` flips
// false. Entrances run 220–320ms; exits ~180ms (65–75% rule).
import { useEffect, useState } from "react";
import { prefersReducedMotion } from "../lib/motion";

export function usePresence(
  open: boolean,
  exitMs = 190,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, exitMs]);
  return { mounted, leaving };
}
