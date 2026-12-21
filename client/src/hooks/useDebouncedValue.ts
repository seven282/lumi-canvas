// Debounced value for server search inputs (review #393):
// typing must not fire one listLibrary per keystroke.
import { useEffect, useState } from "react";

export function useDebouncedValue(value: string, ms = 200): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}
