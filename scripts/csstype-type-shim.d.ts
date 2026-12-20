// csstype type shim for CI runs where csstype is not
// installed but @types/react is (v1.6.49). @types/react
// imports csstype for CSSProperties; without it that type
// degrades silently under skipLibCheck. The legacy remote
// workflow installs neither package and the new gate-deps
// composite installs both, so this only covers a mixed
// install; scripts/check-typecheck.mjs maps "csstype" here
// only when the real package is absent.
export interface Properties<
  TLength = string | number,
  TTime = string,
> {
  [key: string]: any;
}

export interface PropertiesHyphen<
  TLength = string | number,
  TTime = string,
> {
  [key: string]: any;
}

export namespace Property {
  type Color = string;
  type FontFamily = string;
  type FontSize<TLength = string | number> = TLength | string;
  type FontWeight = number | string;
  type LineHeight<TLength = string | number> = TLength | number | string;
  type Opacity = number | string;
  type ZIndex = number | string;
}
