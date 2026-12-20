// Minimal React types for CI, where @types/react is not
// installed (check-typecheck maps react + react/jsx-runtime
// here only when @types/react is absent; local runs keep the
// real types). Covers what client/src/lib uses: ReactNode and
// JSX elements (lucide icons in kind-meta). Deliberately loose:
// component prop checking stays a local full-typecheck job.
export type ReactNode = any;
export type ReactElement = any;
export type ComponentType<P = any> = (props: P) => any;
export type FC<P = any> = (props: P) => any;
export type CSSProperties = Record<string, any>;
export type RefObject<T> = { readonly current: T | null };
export type Dispatch<A> = (value: A) => void;
export type SetStateAction<S> = S | ((prev: S) => S);
export declare function useState<S>(
  initial: S | (() => S),
): [S, Dispatch<SetStateAction<S>>];
export declare function useEffect(
  effect: () => void | (() => void),
  deps?: readonly unknown[],
): void;
export declare function useMemo<T>(factory: () => T, deps: readonly unknown[]): T;
export declare function useRef<T>(initial: T): { current: T };
export declare function useCallback<T extends (...args: any[]) => any>(
  fn: T,
  deps: readonly unknown[],
): T;
export declare function memo<T>(component: T): T;
export declare function createElement(...args: any[]): any;
export declare const Fragment: any;
declare const React: any;
export default React;

export namespace JSX {
  type Element = any;
  interface ElementAttributesProperty {
    props: {};
  }
  interface ElementChildrenAttribute {
    children: {};
  }
  interface IntrinsicAttributes {
    key?: string | number;
  }
  interface IntrinsicElements {
    [elemName: string]: any;
  }
}
