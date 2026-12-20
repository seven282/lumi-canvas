// ReactDOM type shim for CI runs where @types/react-dom is
// not installed (v1.6.49, CI #216: "react-dom/client" and
// "react-dom" had no declarations under the remote legacy
// workflow install list). scripts/check-typecheck.mjs maps
// both "react-dom" and "react-dom/client" here only when
// @types/react-dom is absent; the real types always win
// when installed (new gate-deps composite / local). The
// "react" import below resolves to the real @types/react
// or to scripts/react-type-shim.d.ts, whichever is active.
import type { ReactNode, ReactPortal } from "react";

export interface RootOptions {
  identifierPrefix?: string;
  onRecoverableError?: (error: unknown, errorInfo: unknown) => void;
  onCaughtError?: (error: unknown, errorInfo: unknown) => void;
  onUncaughtError?: (error: unknown, errorInfo: unknown) => void;
}

export interface Root {
  render(children: ReactNode): void;
  unmount(): void;
}

export declare function createRoot(
  container: Element | DocumentFragment,
  options?: RootOptions,
): Root;

export declare function hydrateRoot(
  container: Element | Document,
  initialChildren: ReactNode,
  options?: RootOptions,
): Root;

export declare function createPortal(
  children: ReactNode,
  container: Element | DocumentFragment,
  key?: string | null,
): ReactPortal;

export declare function flushSync<R>(fn: () => R): R;
export declare function flushSync(): void;

export declare function findDOMNode(
  instance: unknown,
): Element | Text | null;

export declare const version: string;

declare const ReactDOM: {
  createRoot: typeof createRoot;
  hydrateRoot: typeof hydrateRoot;
  createPortal: typeof createPortal;
  flushSync: typeof flushSync;
  findDOMNode: typeof findDOMNode;
  version: string;
};
export default ReactDOM;
