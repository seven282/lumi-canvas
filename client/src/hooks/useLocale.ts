// React binding for the single locale state (v1.6.26, see
// lib/i18n.ts): components that render locale-dependent copy
// or formats subscribe here; switching re-renders them, and
// the global DOM layer re-applies the glossary to the rest.
import { useSyncExternalStore } from "react";
import { getLocale, subscribeLocale, type Locale } from "../lib/i18n";

export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale);
}
