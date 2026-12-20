// React type shim for CI runs where @types/react is not
// installed (v1.6.49, CI #216). The remote workflows still
// carry the pre-v1.6.48 inline install list (react/react-dom
// runtime only, no @types/react/@types/react-dom/csstype)
// because the GitHub App cannot push .github/workflows/*;
// the new gate-deps composite that installs the real types
// only takes effect after the owner pastes the new
// workflows (docs/WORKFLOWS.md). Until then
// scripts/check-typecheck.mjs maps "react" and
// "react/jsx-runtime" here so CI still typechecks the full
// client + server source instead of failing on missing
// React declarations (382 errors in CI #216) or silently
// skipping the client.
//
// Scope honesty: this models the React 19 surface this
// codebase (plus lucide-react / @tanstack/react-query type
// declarations) actually uses, with the same shapes as
// @types/react where checking matters (hooks, refs, event
// handlers, JSX intrinsics, memo/forwardRef, Component).
// It is deliberately looser than @types/react on attribute
// catalogues (index signatures) and CSS properties, so
// exact prop/attribute precision stays a local/pre-commit
// job with the real types, which always win when installed
// (the mapping only applies when @types/react is absent).
declare namespace React {
  type Key = string | number;
  type ReactNode =
    | ReactElement
    | string
    | number
    | bigint
    | boolean
    | null
    | undefined
    | Iterable<ReactNode>
    | ReactPortal;
  interface ReactElement<P = any, T = any> {
    type: T;
    props: P;
    key: Key | null;
  }
  interface ReactPortal {
    key: Key | null;
    children: ReactNode;
    containerInfo: any;
  }
  type JSXElementConstructor<P> =
    | ((props: P) => ReactNode)
    | (new (props: P) => Component<P, any>);
  type ElementType<P = any> = string | JSXElementConstructor<P>;
  type ComponentType<P = {}> = ComponentClass<P> | FunctionComponent<P>;
  interface FunctionComponent<P = {}> {
    (props: P): ReactNode;
    displayName?: string;
  }
  type FC<P = {}> = FunctionComponent<P>;
  interface ComponentClass<P = {}, S = ComponentState> {
    new (props: P): Component<P, S>;
    displayName?: string;
    defaultProps?: Partial<P>;
  }
  interface ExoticComponent<P = {}> {
    (props: P): ReactNode;
    displayName?: string;
  }
  interface NamedExoticComponent<P = {}> extends ExoticComponent<P> {
    displayName?: string;
  }
  type MemoExoticComponent<T extends ComponentType<any>> =
    NamedExoticComponent<ComponentProps<T>>;
  interface ForwardRefExoticComponent<P> extends NamedExoticComponent<P> {
    defaultProps?: Partial<P>;
  }
  interface LazyExoticComponent<T extends ComponentType<any>>
    extends ExoticComponent<ComponentProps<T>> {
    _result: T;
  }
  type PropsWithChildren<P = unknown> = P & { children?: ReactNode };
  type PropsWithoutRef<P> = Omit<P, "ref">;
  type PropsWithRef<P> = P;
  type ComponentProps<T extends ElementType> =
    T extends JSXElementConstructor<infer P> ? P : Record<string, any>;
  type ComponentPropsWithoutRef<T extends ElementType> =
    PropsWithoutRef<ComponentProps<T>>;
  type ComponentPropsWithRef<T extends ElementType> = ComponentProps<T>;
  type ElementRef<T extends ElementType> = any;
  type ComponentRef<T extends ElementType> = any;
  interface Attributes {
    key?: Key | null;
  }
  interface RefAttributes<T> extends Attributes {
    ref?: Ref<T>;
  }
  interface ClassAttributes<T> extends Attributes {
    ref?: LegacyRef<T>;
  }
  interface RefObject<T> {
    current: T;
  }
  type MutableRefObject<T> = RefObject<T>;
  type RefCallback<T> = (instance: T | null) => void | (() => void);
  type Ref<T> = RefCallback<T> | RefObject<T | null> | null;
  type LegacyRef<T> = string | Ref<T>;
  type ForwardedRef<T> = Ref<T>;
  type Dispatch<A> = (value: A) => void;
  type DispatchWithoutAction = () => void;
  type SetStateAction<S> = S | ((prevState: S) => S);
  type Reducer<S, A> = (state: S, action: A) => S;
  type ReducerState<R extends Reducer<any, any>> =
    R extends Reducer<infer S, any> ? S : never;
  type ReducerAction<R extends Reducer<any, any>> =
    R extends Reducer<any, infer A> ? A : never;
  type DependencyList = readonly unknown[];
  type EffectCallback = () => void | (() => void);
  interface ProviderProps<T> {
    value: T;
    children?: ReactNode;
  }
  interface ConsumerProps<T> {
    children: (value: T) => ReactNode;
  }
  type Provider<T> = ExoticComponent<ProviderProps<T>>;
  type Consumer<T> = ExoticComponent<ConsumerProps<T>>;
  interface Context<T> {
    Provider: Provider<T>;
    Consumer: Consumer<T>;
    displayName?: string;
  }
  type ContextType<C extends Context<any>> =
    C extends Context<infer T> ? T : never;
  interface CSSProperties {
    [key: string]: any;
  }
  type AriaRole = string;
  interface AriaAttributes {
    [key: `aria-${string}`]: any;
  }
  interface SyntheticEvent<T = Element, E = Event> {
    bubbles: boolean;
    cancelable: boolean;
    currentTarget: T;
    defaultPrevented: boolean;
    eventPhase: number;
    isTrusted: boolean;
    nativeEvent: E;
    target: EventTarget & T;
    timeStamp: number;
    type: string;
    preventDefault(): void;
    isDefaultPrevented(): boolean;
    stopPropagation(): void;
    isPropagationStopped(): boolean;
    persist(): void;
  }
  interface ClipboardEvent<T = Element>
    extends SyntheticEvent<T, globalThis.ClipboardEvent> {
    clipboardData: DataTransfer;
  }
  interface CompositionEvent<T = Element>
    extends SyntheticEvent<T, globalThis.CompositionEvent> {
    data: string;
  }
  interface DragEvent<T = Element> extends MouseEvent<T> {
    dataTransfer: DataTransfer;
  }
  interface PointerEvent<T = Element>
    extends MouseEvent<T, globalThis.PointerEvent> {
    pointerId: number;
    pointerType: string;
    isPrimary: boolean;
    width: number;
    height: number;
    pressure: number;
    tangentialPressure: number;
    tiltX: number;
    tiltY: number;
    twist: number;
  }
  interface FocusEvent<T = Element, RelatedTarget = Element>
    extends SyntheticEvent<T, globalThis.FocusEvent> {
    relatedTarget: (EventTarget & RelatedTarget) | null;
  }
  interface FormEvent<T = Element> extends SyntheticEvent<T> {}
  interface ChangeEvent<T = Element> extends SyntheticEvent<T> {
    target: EventTarget & T;
  }
  interface InvalidEvent<T = Element> extends SyntheticEvent<T> {
    target: EventTarget & T;
  }
  interface KeyboardEvent<T = Element>
    extends SyntheticEvent<T, globalThis.KeyboardEvent> {
    altKey: boolean;
    charCode: number;
    code: string;
    ctrlKey: boolean;
    key: string;
    keyCode: number;
    locale: string;
    location: number;
    metaKey: boolean;
    repeat: boolean;
    shiftKey: boolean;
    which: number;
    getModifierState(key: string): boolean;
  }
  interface MouseEvent<T = Element, E = globalThis.MouseEvent>
    extends SyntheticEvent<T, E> {
    altKey: boolean;
    button: number;
    buttons: number;
    clientX: number;
    clientY: number;
    ctrlKey: boolean;
    metaKey: boolean;
    movementX: number;
    movementY: number;
    pageX: number;
    pageY: number;
    relatedTarget: EventTarget | null;
    screenX: number;
    screenY: number;
    shiftKey: boolean;
    getModifierState(key: string): boolean;
  }
  interface TouchEvent<T = Element>
    extends SyntheticEvent<T, globalThis.TouchEvent> {
    altKey: boolean;
    changedTouches: TouchList;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
    targetTouches: TouchList;
    touches: TouchList;
    getModifierState(key: string): boolean;
  }
  interface UIEvent<T = Element>
    extends SyntheticEvent<T, globalThis.UIEvent> {
    detail: number;
    view: Window;
  }
  interface WheelEvent<T = Element>
    extends MouseEvent<T, globalThis.WheelEvent> {
    deltaMode: number;
    deltaX: number;
    deltaY: number;
    deltaZ: number;
  }
  interface AnimationEvent<T = Element>
    extends SyntheticEvent<T, globalThis.AnimationEvent> {
    animationName: string;
    elapsedTime: number;
    pseudoElement: string;
  }
  interface TransitionEvent<T = Element>
    extends SyntheticEvent<T, globalThis.TransitionEvent> {
    elapsedTime: number;
    propertyName: string;
    pseudoElement: string;
  }
  type EventHandler<E extends SyntheticEvent<any, any>> = (event: E) => void;
  type ReactEventHandler<T = Element> = EventHandler<SyntheticEvent<T>>;
  type ClipboardEventHandler<T = Element> = EventHandler<ClipboardEvent<T>>;
  type CompositionEventHandler<T = Element> =
    EventHandler<CompositionEvent<T>>;
  type DragEventHandler<T = Element> = EventHandler<DragEvent<T>>;
  type PointerEventHandler<T = Element> = EventHandler<PointerEvent<T>>;
  type FocusEventHandler<T = Element> = EventHandler<FocusEvent<T>>;
  type FormEventHandler<T = Element> = EventHandler<FormEvent<T>>;
  type ChangeEventHandler<T = Element> = EventHandler<ChangeEvent<T>>;
  type KeyboardEventHandler<T = Element> = EventHandler<KeyboardEvent<T>>;
  type MouseEventHandler<T = Element> = EventHandler<MouseEvent<T>>;
  type TouchEventHandler<T = Element> = EventHandler<TouchEvent<T>>;
  type UIEventHandler<T = Element> = EventHandler<UIEvent<T>>;
  type WheelEventHandler<T = Element> = EventHandler<WheelEvent<T>>;
  type AnimationEventHandler<T = Element> = EventHandler<AnimationEvent<T>>;
  type TransitionEventHandler<T = Element> =
    EventHandler<TransitionEvent<T>>;
  interface DOMAttributes<T> {
    children?: ReactNode;
    dangerouslySetInnerHTML?: { __html: string };
    onCopy?: ClipboardEventHandler<T>;
    onCopyCapture?: ClipboardEventHandler<T>;
    onCut?: ClipboardEventHandler<T>;
    onCutCapture?: ClipboardEventHandler<T>;
    onPaste?: ClipboardEventHandler<T>;
    onPasteCapture?: ClipboardEventHandler<T>;
    onCompositionEnd?: CompositionEventHandler<T>;
    onCompositionEndCapture?: CompositionEventHandler<T>;
    onCompositionStart?: CompositionEventHandler<T>;
    onCompositionStartCapture?: CompositionEventHandler<T>;
    onCompositionUpdate?: CompositionEventHandler<T>;
    onCompositionUpdateCapture?: CompositionEventHandler<T>;
    onFocus?: FocusEventHandler<T>;
    onFocusCapture?: FocusEventHandler<T>;
    onBlur?: FocusEventHandler<T>;
    onBlurCapture?: FocusEventHandler<T>;
    onChange?: ChangeEventHandler<T>;
    onChangeCapture?: ChangeEventHandler<T>;
    onBeforeInput?: FormEventHandler<T>;
    onBeforeInputCapture?: FormEventHandler<T>;
    onInput?: FormEventHandler<T>;
    onInputCapture?: FormEventHandler<T>;
    onReset?: FormEventHandler<T>;
    onResetCapture?: FormEventHandler<T>;
    onSubmit?: FormEventHandler<T>;
    onSubmitCapture?: FormEventHandler<T>;
    onInvalid?: FormEventHandler<T>;
    onInvalidCapture?: FormEventHandler<T>;
    onLoad?: ReactEventHandler<T>;
    onLoadCapture?: ReactEventHandler<T>;
    onError?: ReactEventHandler<T>;
    onErrorCapture?: ReactEventHandler<T>;
    onKeyDown?: KeyboardEventHandler<T>;
    onKeyDownCapture?: KeyboardEventHandler<T>;
    onKeyPress?: KeyboardEventHandler<T>;
    onKeyPressCapture?: KeyboardEventHandler<T>;
    onKeyUp?: KeyboardEventHandler<T>;
    onKeyUpCapture?: KeyboardEventHandler<T>;
    onAbort?: ReactEventHandler<T>;
    onAbortCapture?: ReactEventHandler<T>;
    onCanPlay?: ReactEventHandler<T>;
    onCanPlayCapture?: ReactEventHandler<T>;
    onCanPlayThrough?: ReactEventHandler<T>;
    onCanPlayThroughCapture?: ReactEventHandler<T>;
    onDurationChange?: ReactEventHandler<T>;
    onDurationChangeCapture?: ReactEventHandler<T>;
    onEmptied?: ReactEventHandler<T>;
    onEmptiedCapture?: ReactEventHandler<T>;
    onEncrypted?: ReactEventHandler<T>;
    onEncryptedCapture?: ReactEventHandler<T>;
    onEnded?: ReactEventHandler<T>;
    onEndedCapture?: ReactEventHandler<T>;
    onLoadedData?: ReactEventHandler<T>;
    onLoadedDataCapture?: ReactEventHandler<T>;
    onLoadedMetadata?: ReactEventHandler<T>;
    onLoadedMetadataCapture?: ReactEventHandler<T>;
    onLoadStart?: ReactEventHandler<T>;
    onLoadStartCapture?: ReactEventHandler<T>;
    onPause?: ReactEventHandler<T>;
    onPauseCapture?: ReactEventHandler<T>;
    onPlay?: ReactEventHandler<T>;
    onPlayCapture?: ReactEventHandler<T>;
    onPlaying?: ReactEventHandler<T>;
    onPlayingCapture?: ReactEventHandler<T>;
    onProgress?: ReactEventHandler<T>;
    onProgressCapture?: ReactEventHandler<T>;
    onRateChange?: ReactEventHandler<T>;
    onRateChangeCapture?: ReactEventHandler<T>;
    onSeeked?: ReactEventHandler<T>;
    onSeekedCapture?: ReactEventHandler<T>;
    onSeeking?: ReactEventHandler<T>;
    onSeekingCapture?: ReactEventHandler<T>;
    onStalled?: ReactEventHandler<T>;
    onStalledCapture?: ReactEventHandler<T>;
    onSuspend?: ReactEventHandler<T>;
    onSuspendCapture?: ReactEventHandler<T>;
    onTimeUpdate?: ReactEventHandler<T>;
    onTimeUpdateCapture?: ReactEventHandler<T>;
    onVolumeChange?: ReactEventHandler<T>;
    onVolumeChangeCapture?: ReactEventHandler<T>;
    onWaiting?: ReactEventHandler<T>;
    onWaitingCapture?: ReactEventHandler<T>;
    onAuxClick?: MouseEventHandler<T>;
    onAuxClickCapture?: MouseEventHandler<T>;
    onClick?: MouseEventHandler<T>;
    onClickCapture?: MouseEventHandler<T>;
    onContextMenu?: MouseEventHandler<T>;
    onContextMenuCapture?: MouseEventHandler<T>;
    onDoubleClick?: MouseEventHandler<T>;
    onDoubleClickCapture?: MouseEventHandler<T>;
    onDrag?: DragEventHandler<T>;
    onDragCapture?: DragEventHandler<T>;
    onDragEnd?: DragEventHandler<T>;
    onDragEndCapture?: DragEventHandler<T>;
    onDragEnter?: DragEventHandler<T>;
    onDragEnterCapture?: DragEventHandler<T>;
    onDragExit?: DragEventHandler<T>;
    onDragExitCapture?: DragEventHandler<T>;
    onDragLeave?: DragEventHandler<T>;
    onDragLeaveCapture?: DragEventHandler<T>;
    onDragOver?: DragEventHandler<T>;
    onDragOverCapture?: DragEventHandler<T>;
    onDragStart?: DragEventHandler<T>;
    onDragStartCapture?: DragEventHandler<T>;
    onDrop?: DragEventHandler<T>;
    onDropCapture?: DragEventHandler<T>;
    onMouseDown?: MouseEventHandler<T>;
    onMouseDownCapture?: MouseEventHandler<T>;
    onMouseEnter?: MouseEventHandler<T>;
    onMouseLeave?: MouseEventHandler<T>;
    onMouseMove?: MouseEventHandler<T>;
    onMouseMoveCapture?: MouseEventHandler<T>;
    onMouseOut?: MouseEventHandler<T>;
    onMouseOutCapture?: MouseEventHandler<T>;
    onMouseOver?: MouseEventHandler<T>;
    onMouseOverCapture?: MouseEventHandler<T>;
    onMouseUp?: MouseEventHandler<T>;
    onMouseUpCapture?: MouseEventHandler<T>;
    onSelect?: ReactEventHandler<T>;
    onSelectCapture?: ReactEventHandler<T>;
    onTouchCancel?: TouchEventHandler<T>;
    onTouchCancelCapture?: TouchEventHandler<T>;
    onTouchEnd?: TouchEventHandler<T>;
    onTouchEndCapture?: TouchEventHandler<T>;
    onTouchMove?: TouchEventHandler<T>;
    onTouchMoveCapture?: TouchEventHandler<T>;
    onTouchStart?: TouchEventHandler<T>;
    onTouchStartCapture?: TouchEventHandler<T>;
    onPointerDown?: PointerEventHandler<T>;
    onPointerDownCapture?: PointerEventHandler<T>;
    onPointerMove?: PointerEventHandler<T>;
    onPointerMoveCapture?: PointerEventHandler<T>;
    onPointerUp?: PointerEventHandler<T>;
    onPointerUpCapture?: PointerEventHandler<T>;
    onPointerCancel?: PointerEventHandler<T>;
    onPointerCancelCapture?: PointerEventHandler<T>;
    onPointerEnter?: PointerEventHandler<T>;
    onPointerEnterCapture?: PointerEventHandler<T>;
    onPointerLeave?: PointerEventHandler<T>;
    onPointerLeaveCapture?: PointerEventHandler<T>;
    onPointerOver?: PointerEventHandler<T>;
    onPointerOverCapture?: PointerEventHandler<T>;
    onPointerOut?: PointerEventHandler<T>;
    onPointerOutCapture?: PointerEventHandler<T>;
    onGotPointerCapture?: PointerEventHandler<T>;
    onGotPointerCaptureCapture?: PointerEventHandler<T>;
    onLostPointerCapture?: PointerEventHandler<T>;
    onLostPointerCaptureCapture?: PointerEventHandler<T>;
    onScroll?: UIEventHandler<T>;
    onScrollCapture?: UIEventHandler<T>;
    onWheel?: WheelEventHandler<T>;
    onWheelCapture?: WheelEventHandler<T>;
    onAnimationStart?: AnimationEventHandler<T>;
    onAnimationStartCapture?: AnimationEventHandler<T>;
    onAnimationEnd?: AnimationEventHandler<T>;
    onAnimationEndCapture?: AnimationEventHandler<T>;
    onAnimationIteration?: AnimationEventHandler<T>;
    onAnimationIterationCapture?: AnimationEventHandler<T>;
    onTransitionEnd?: TransitionEventHandler<T>;
    onTransitionEndCapture?: TransitionEventHandler<T>;
    onToggle?: ReactEventHandler<T>;
  }
  interface HTMLAttributes<T> extends AriaAttributes, DOMAttributes<T> {
    accessKey?: string;
    autoCapitalize?: string;
    autoFocus?: boolean;
    className?: string;
    contentEditable?: boolean | "true" | "false" | "plaintext-only";
    contextMenu?: string;
    dir?: string;
    draggable?: boolean;
    enterKeyHint?: string;
    hidden?: boolean;
    id?: string;
    inert?: boolean;
    inputMode?: string;
    lang?: string;
    nonce?: string;
    popover?: string;
    ref?: Ref<T>;
    role?: AriaRole;
    slot?: string;
    spellCheck?: boolean;
    style?: CSSProperties;
    suppressContentEditableWarning?: boolean;
    suppressHydrationWarning?: boolean;
    tabIndex?: number;
    title?: string;
    translate?: "yes" | "no";
    about?: string;
    autoCorrect?: string;
    autoSave?: string;
    color?: string;
    itemID?: string;
    itemProp?: string;
    itemRef?: string;
    itemScope?: boolean;
    itemType?: string;
    prefix?: string;
    property?: string;
    resource?: string;
    results?: number;
    security?: string;
    typeof?: string;
    unselectable?: "on" | "off";
    vocab?: string;
  }
  interface SVGAttributes<T> extends AriaAttributes, DOMAttributes<T> {
    className?: string;
    color?: string;
    height?: number | string;
    href?: string;
    id?: string;
    lang?: string;
    max?: number | string;
    media?: string;
    method?: string;
    min?: number | string;
    name?: string;
    role?: AriaRole;
    style?: CSSProperties;
    target?: string;
    type?: string;
    width?: number | string;
    ref?: Ref<T>;
    accentHeight?: number | string;
    accumulate?: number | string;
    additive?: number | string;
    alignmentBaseline?: number | string;
    allowReorder?: number | string;
    alphabetic?: number | string;
    amplitude?: number | string;
    arabicForm?: number | string;
    ascent?: number | string;
    attributeName?: number | string;
    attributeType?: number | string;
    autoReverse?: number | string;
    azimuth?: number | string;
    baseFrequency?: number | string;
    baseProfile?: number | string;
    baselineShift?: number | string;
    bbox?: number | string;
    begin?: number | string;
    bias?: number | string;
    by?: number | string;
    calcMode?: number | string;
    capHeight?: number | string;
    clip?: number | string;
    clipPath?: number | string;
    clipPathUnits?: number | string;
    clipRule?: number | string;
    colorInterpolation?: number | string;
    colorInterpolationFilters?: number | string;
    colorProfile?: number | string;
    colorRendering?: number | string;
    contentScriptType?: number | string;
    contentStyleType?: number | string;
    cursor?: number | string;
    cx?: number | string;
    cy?: number | string;
    d?: number | string;
    decelerate?: number | string;
    descent?: number | string;
    diffuseConstant?: number | string;
    direction?: number | string;
    display?: number | string;
    divisor?: number | string;
    dominantBaseline?: number | string;
    dur?: number | string;
    dx?: number | string;
    dy?: number | string;
    edgeMode?: number | string;
    elevation?: number | string;
    enableBackground?: number | string;
    end?: number | string;
    exponent?: number | string;
    externalResourcesRequired?: number | string;
    fill?: number | string;
    fillOpacity?: number | string;
    fillRule?: number | string;
    filter?: number | string;
    filterRes?: number | string;
    filterUnits?: number | string;
    floodColor?: number | string;
    floodOpacity?: number | string;
    focusable?: number | string;
    fontFamily?: number | string;
    fontSize?: number | string;
    fontSizeAdjust?: number | string;
    fontStretch?: number | string;
    fontStyle?: number | string;
    fontVariant?: number | string;
    fontWeight?: number | string;
    format?: number | string;
    from?: number | string;
    fx?: number | string;
    fy?: number | string;
    g1?: number | string;
    g2?: number | string;
    glyphName?: number | string;
    glyphOrientationHorizontal?: number | string;
    glyphOrientationVertical?: number | string;
    glyphRef?: number | string;
    gradientTransform?: number | string;
    gradientUnits?: number | string;
    hanging?: number | string;
    horizAdvX?: number | string;
    horizOriginX?: number | string;
    ideographic?: number | string;
    imageRendering?: number | string;
    in?: number | string;
    in2?: number | string;
    intercept?: number | string;
    k?: number | string;
    k1?: number | string;
    k2?: number | string;
    k3?: number | string;
    k4?: number | string;
    kernelMatrix?: number | string;
    kernelUnitLength?: number | string;
    kerning?: number | string;
    keyPoints?: number | string;
    keySplines?: number | string;
    keyTimes?: number | string;
    lengthAdjust?: number | string;
    letterSpacing?: number | string;
    lightingColor?: number | string;
    limitingConeAngle?: number | string;
    local?: number | string;
    markerEnd?: number | string;
    markerHeight?: number | string;
    markerMid?: number | string;
    markerStart?: number | string;
    markerUnits?: number | string;
    markerWidth?: number | string;
    mask?: number | string;
    maskContentUnits?: number | string;
    maskUnits?: number | string;
    mathematical?: number | string;
    mode?: number | string;
    numOctaves?: number | string;
    offset?: number | string;
    opacity?: number | string;
    operator?: number | string;
    order?: number | string;
    orient?: number | string;
    orientation?: number | string;
    origin?: number | string;
    overflow?: number | string;
    overlinePosition?: number | string;
    overlineThickness?: number | string;
    paintOrder?: number | string;
    panose1?: number | string;
    pathLength?: number | string;
    patternContentUnits?: number | string;
    patternTransform?: number | string;
    patternUnits?: number | string;
    pointerEvents?: number | string;
    points?: number | string;
    pointsAtX?: number | string;
    pointsAtY?: number | string;
    pointsAtZ?: number | string;
    preserveAlpha?: number | string;
    preserveAspectRatio?: number | string;
    primitiveUnits?: number | string;
    r?: number | string;
    radius?: number | string;
    refX?: number | string;
    refY?: number | string;
    renderingIntent?: number | string;
    repeatCount?: number | string;
    repeatDur?: number | string;
    requiredExtensions?: number | string;
    requiredFeatures?: number | string;
    restart?: number | string;
    result?: number | string;
    rotate?: number | string;
    rx?: number | string;
    ry?: number | string;
    scale?: number | string;
    seed?: number | string;
    shapeRendering?: number | string;
    slope?: number | string;
    spacing?: number | string;
    specularConstant?: number | string;
    specularExponent?: number | string;
    speed?: number | string;
    spreadMethod?: number | string;
    startOffset?: number | string;
    stdDeviation?: number | string;
    stemh?: number | string;
    stemv?: number | string;
    stitchTiles?: number | string;
    stopColor?: number | string;
    stopOpacity?: number | string;
    strikethroughPosition?: number | string;
    strikethroughThickness?: number | string;
    string?: number | string;
    stroke?: number | string;
    strokeDasharray?: number | string;
    strokeDashoffset?: number | string;
    strokeLinecap?: number | string;
    strokeLinejoin?: number | string;
    strokeMiterlimit?: number | string;
    strokeOpacity?: number | string;
    strokeWidth?: number | string;
    surfaceScale?: number | string;
    systemLanguage?: number | string;
    tableValues?: number | string;
    targetX?: number | string;
    targetY?: number | string;
    textAnchor?: number | string;
    textDecoration?: number | string;
    textLength?: number | string;
    textRendering?: number | string;
    to?: number | string;
    transform?: number | string;
    u1?: number | string;
    u2?: number | string;
    underlinePosition?: number | string;
    underlineThickness?: number | string;
    unicode?: number | string;
    unicodeBidi?: number | string;
    unicodeRange?: number | string;
    unitsPerEm?: number | string;
    vAlphabetic?: number | string;
    vHanging?: number | string;
    vIdeographic?: number | string;
    vMathematical?: number | string;
    values?: number | string;
    vectorEffect?: number | string;
    version?: number | string;
    vertAdvX?: number | string;
    vertAdvY?: number | string;
    vertOriginX?: number | string;
    vertOriginY?: number | string;
    viewBox?: number | string;
    viewTarget?: number | string;
    visibility?: number | string;
    widths?: number | string;
    wordSpacing?: number | string;
    writingMode?: number | string;
    x?: number | string;
    x1?: number | string;
    x2?: number | string;
    xChannelSelector?: number | string;
    xHeight?: number | string;
    xlinkActuate?: number | string;
    xlinkArcrole?: number | string;
    xlinkHref?: number | string;
    xlinkRole?: number | string;
    xlinkShow?: number | string;
    xlinkTitle?: number | string;
    xlinkType?: number | string;
    xmlBase?: number | string;
    xmlLang?: number | string;
    xmlSpace?: number | string;
    y?: number | string;
    y1?: number | string;
    y2?: number | string;
    yChannelSelector?: number | string;
    z?: number | string;
    zoomAndPan?: number | string;
  }
  interface ReactSVGElement extends ReactElement {
    type: string;
  }
  interface ReactSVG {
    [elemName: string]: ReactSVGElement;
  }
  type DetailedHTMLProps<E extends HTMLAttributes<T>, T> =
    E & ClassAttributes<T>;
  interface HTMLProps<T> extends HTMLAttributes<T>, ClassAttributes<T> {}
  interface SVGProps<T> extends SVGAttributes<T>, ClassAttributes<T> {}
  interface AnchorHTMLAttributes<T> extends HTMLAttributes<T> {
    download?: any;
    href?: string;
    hrefLang?: string;
    media?: string;
    ping?: string;
    rel?: string;
    target?: string;
    type?: string;
    referrerPolicy?: string;
  }
  interface AudioHTMLAttributes<T> extends HTMLAttributes<T> {
    autoPlay?: boolean;
    controls?: boolean;
    crossOrigin?: string;
    loop?: boolean;
    muted?: boolean;
    preload?: string;
    src?: string;
  }
  interface ButtonHTMLAttributes<T> extends HTMLAttributes<T> {
    autoFocus?: boolean;
    disabled?: boolean;
    form?: string;
    formAction?: string;
    formEncType?: string;
    formMethod?: string;
    formNoValidate?: boolean;
    formTarget?: string;
    name?: string;
    type?: "submit" | "reset" | "button";
    value?: string | readonly string[] | number;
  }
  interface CanvasHTMLAttributes<T> extends HTMLAttributes<T> {
    height?: number | string;
    width?: number | string;
  }
  interface DetailsHTMLAttributes<T> extends HTMLAttributes<T> {
    open?: boolean;
    name?: string;
  }
  interface DialogHTMLAttributes<T> extends HTMLAttributes<T> {
    open?: boolean;
  }
  interface FormHTMLAttributes<T> extends HTMLAttributes<T> {
    acceptCharset?: string;
    action?: string;
    autoComplete?: string;
    encType?: string;
    method?: string;
    name?: string;
    noValidate?: boolean;
    target?: string;
  }
  interface IframeHTMLAttributes<T> extends HTMLAttributes<T> {
    allow?: string;
    allowFullScreen?: boolean;
    height?: number | string;
    loading?: "eager" | "lazy";
    name?: string;
    sandbox?: string;
    src?: string;
    srcDoc?: string;
    width?: number | string;
  }
  interface ImgHTMLAttributes<T> extends HTMLAttributes<T> {
    alt?: string;
    crossOrigin?: string;
    decoding?: "async" | "auto" | "sync";
    fetchPriority?: "high" | "low" | "auto";
    height?: number | string;
    loading?: "eager" | "lazy";
    referrerPolicy?: string;
    sizes?: string;
    src?: string;
    srcSet?: string;
    useMap?: string;
    width?: number | string;
  }
  interface InputHTMLAttributes<T> extends HTMLAttributes<T> {
    accept?: string;
    alt?: string;
    autoComplete?: string;
    autoFocus?: boolean;
    capture?: boolean | string;
    checked?: boolean;
    defaultChecked?: boolean;
    defaultValue?: string | number | readonly string[];
    disabled?: boolean;
    form?: string;
    height?: number | string;
    list?: string;
    max?: number | string;
    maxLength?: number;
    min?: number | string;
    minLength?: number;
    multiple?: boolean;
    name?: string;
    pattern?: string;
    placeholder?: string;
    readOnly?: boolean;
    required?: boolean;
    size?: number;
    src?: string;
    step?: number | string;
    type?: string;
    value?: string | number | readonly string[];
    width?: number | string;
  }
  interface LabelHTMLAttributes<T> extends HTMLAttributes<T> {
    form?: string;
    htmlFor?: string;
  }
  interface LiHTMLAttributes<T> extends HTMLAttributes<T> {
    value?: string | readonly string[] | number;
  }
  interface LinkHTMLAttributes<T> extends HTMLAttributes<T> {
    as?: string;
    crossOrigin?: string;
    href?: string;
    hrefLang?: string;
    integrity?: string;
    media?: string;
    rel?: string;
    sizes?: string;
    type?: string;
  }
  interface MetaHTMLAttributes<T> extends HTMLAttributes<T> {
    charSet?: string;
    content?: string;
    httpEquiv?: string;
    name?: string;
  }
  interface OlHTMLAttributes<T> extends HTMLAttributes<T> {
    reversed?: boolean;
    start?: number;
    type?: string;
  }
  interface OptionHTMLAttributes<T> extends HTMLAttributes<T> {
    disabled?: boolean;
    label?: string;
    selected?: boolean;
    value?: string | readonly string[] | number;
  }
  interface ScriptHTMLAttributes<T> extends HTMLAttributes<T> {
    async?: boolean;
    crossOrigin?: string;
    defer?: boolean;
    integrity?: string;
    noModule?: boolean;
    nonce?: string;
    src?: string;
    type?: string;
  }
  interface SelectHTMLAttributes<T> extends HTMLAttributes<T> {
    autoComplete?: string;
    autoFocus?: boolean;
    defaultValue?: string | number | readonly string[];
    disabled?: boolean;
    form?: string;
    multiple?: boolean;
    name?: string;
    required?: boolean;
    size?: number;
    value?: string | number | readonly string[];
  }
  interface StyleHTMLAttributes<T> extends HTMLAttributes<T> {
    media?: string;
    nonce?: string;
    type?: string;
  }
  interface TableHTMLAttributes<T> extends HTMLAttributes<T> {
    cellPadding?: number | string;
    cellSpacing?: number | string;
    summary?: string;
    width?: number | string;
  }
  interface TdHTMLAttributes<T> extends HTMLAttributes<T> {
    colSpan?: number;
    headers?: string;
    rowSpan?: number;
  }
  interface TextareaHTMLAttributes<T> extends HTMLAttributes<T> {
    autoComplete?: string;
    autoFocus?: boolean;
    cols?: number;
    defaultValue?: string | number | readonly string[];
    dirName?: string;
    disabled?: boolean;
    form?: string;
    maxLength?: number;
    minLength?: number;
    name?: string;
    placeholder?: string;
    readOnly?: boolean;
    required?: boolean;
    rows?: number;
    value?: string | number | readonly string[];
    wrap?: string;
  }
  interface ThHTMLAttributes<T> extends HTMLAttributes<T> {
    colSpan?: number;
    headers?: string;
    rowSpan?: number;
    scope?: string;
  }
  interface VideoHTMLAttributes<T> extends HTMLAttributes<T> {
    autoPlay?: boolean;
    controls?: boolean;
    crossOrigin?: string;
    height?: number | string;
    loop?: boolean;
    muted?: boolean;
    playsInline?: boolean;
    poster?: string;
    preload?: string;
    src?: string;
    width?: number | string;
  }
  type ComponentState = any;
  interface ErrorInfo {
    componentStack?: string | null;
    digest?: string | null;
  }
  class Component<P = {}, S = {}, SS = any> {
    constructor(props: P);
    props: Readonly<P>;
    state: Readonly<S>;
    context: any;
    refs: Record<string, any>;
    setState(
      state:
        | Partial<S>
        | ((prevState: Readonly<S>, props: Readonly<P>) => Partial<S> | null),
      callback?: () => void,
    ): void;
    forceUpdate(callback?: () => void): void;
    render(): ReactNode;
    componentDidMount?(): void;
    shouldComponentUpdate?(
      nextProps: Readonly<P>,
      nextState: Readonly<S>,
      nextContext: any,
    ): boolean;
    componentWillUnmount?(): void;
    componentDidCatch?(error: Error, errorInfo: ErrorInfo): void;
    componentDidUpdate?(
      prevProps: Readonly<P>,
      prevState: Readonly<S>,
      snapshot?: SS,
    ): void;
    getSnapshotBeforeUpdate?(
      prevProps: Readonly<P>,
      prevState: Readonly<S>,
    ): SS | null;
  }
  class PureComponent<P = {}, S = {}, SS = any> extends Component<P, S, SS> {}
  const Fragment: ExoticComponent<{ children?: ReactNode }>;
  const StrictMode: ExoticComponent<{ children?: ReactNode }>;
  interface SuspenseProps {
    children?: ReactNode;
    fallback?: ReactNode;
    name?: string;
  }
  const Suspense: ExoticComponent<SuspenseProps>;
  type ProfilerOnRenderCallback = (
    id: string,
    phase: "mount" | "update" | "nested-update",
    actualDuration: number,
    baseDuration: number,
    startTime: number,
    commitTime: number,
  ) => void;
  interface ProfilerProps {
    children?: ReactNode;
    id: string;
    onRender: ProfilerOnRenderCallback;
  }
  const Profiler: ExoticComponent<ProfilerProps>;
  function createContext<T>(defaultValue: T): Context<T>;
  function createElement(
    type: any,
    props?: any,
    ...children: ReactNode[]
  ): ReactElement;
  function cloneElement<P>(
    element: ReactElement<P>,
    props?: Partial<P> & Attributes,
    ...children: ReactNode[]
  ): ReactElement<P>;
  function createRef<T>(): RefObject<T | null>;
  function forwardRef<T, P = {}>(
    render: (props: P, ref: ForwardedRef<T>) => ReactNode,
  ): ForwardRefExoticComponent<PropsWithoutRef<P> & RefAttributes<T>>;
  function lazy<T extends ComponentType<any>>(
    factory: () => Promise<{ default: T }>,
  ): LazyExoticComponent<T>;
  function memo<P extends object>(
    component: ComponentType<P>,
    propsAreEqual?: (
      prevProps: Readonly<P>,
      nextProps: Readonly<P>,
    ) => boolean,
  ): NamedExoticComponent<P>;
  type TransitionStartFunction = (
    scope: () => void | Promise<void>,
  ) => void;
  function startTransition(scope: () => void | Promise<void>): void;
  function use<T>(usable: Promise<T> | Context<T>): T;
  function useActionState<S, P>(
    fn: (state: S, payload: P) => S | Promise<S>,
    initialState: S,
    permalink?: string,
  ): [S, (payload: P) => void, boolean];
  function useCallback<T extends (...args: any[]) => any>(
    callback: T,
    deps: DependencyList,
  ): T;
  function useContext<T>(context: Context<T>): T;
  function useDebugValue<T>(
    value: T,
    format?: (value: T) => any,
  ): void;
  function useDeferredValue<T>(value: T, initialValue?: T): T;
  function useEffect(effect: EffectCallback, deps?: DependencyList): void;
  function useId(): string;
  function useImperativeHandle<T, R extends T>(
    ref: Ref<T> | undefined,
    init: () => R,
    deps?: DependencyList,
  ): void;
  function useInsertionEffect(
    effect: EffectCallback,
    deps?: DependencyList,
  ): void;
  function useLayoutEffect(
    effect: EffectCallback,
    deps?: DependencyList,
  ): void;
  function useMemo<T>(factory: () => T, deps: DependencyList): T;
  function useOptimistic<S, A>(
    passthrough: S,
    reducer?: (state: S, action: A) => S,
  ): [S, (action: A) => void];
  function useReducer<R extends Reducer<any, any>, I>(
    reducer: R,
    initializerArg: I,
    initializer: (arg: I) => ReducerState<R>,
  ): [ReducerState<R>, Dispatch<ReducerAction<R>>];
  function useReducer<R extends Reducer<any, any>>(
    reducer: R,
    initializerArg: ReducerState<R>,
    initializer?: undefined,
  ): [ReducerState<R>, Dispatch<ReducerAction<R>>];
  function useRef<T>(initialValue: T): RefObject<T>;
  function useRef<T>(initialValue: T | null): RefObject<T | null>;
  function useRef<T = undefined>(
    initialValue?: T | null,
  ): RefObject<T | null | undefined>;
  function useState<S>(
    initialState: S | (() => S),
  ): [S, Dispatch<SetStateAction<S>>];
  function useState<S = undefined>(): [
    S | undefined,
    Dispatch<SetStateAction<S | undefined>>,
  ];
  function useSyncExternalStore<T>(
    subscribe: (onStoreChange: () => void) => () => void,
    getSnapshot: () => T,
    getServerSnapshot?: () => T,
  ): T;
  function useTransition(): [boolean, TransitionStartFunction];
  const Children: {
    map<T, C>(
      children: C | C[],
      fn: (child: C, index: number) => T,
    ): T[] | null | undefined;
    forEach<C>(
      children: C | C[],
      fn: (child: C, index: number) => void,
    ): void;
    count(children: any): number;
    only<C>(children: C): C;
    toArray(children: ReactNode): ReactElement[];
  };
  function isValidElement<P = any>(
    object: unknown,
  ): object is ReactElement<P>;
  function cache<T extends (...args: any[]) => any>(fn: T): T;
  function act(callback: () => void | Promise<void>): Promise<void>;
  const version: string;
  namespace JSX {
    type ElementType = React.ElementType;
    interface Element extends ReactElement<any, any> {}
    interface ElementClass extends Component<any, any> {}
    interface ElementAttributesProperty {
      props: {};
    }
    interface ElementChildrenAttribute {
      children: {};
    }
    type LibraryManagedAttributes<C, P> = P;
    interface IntrinsicAttributes extends Attributes {}
    interface IntrinsicClassAttributes<T> extends ClassAttributes<T> {}
    interface IntrinsicElements {
      a: DetailedHTMLProps<AnchorHTMLAttributes<HTMLAnchorElement>, HTMLAnchorElement>;
      abbr: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      address: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      area: DetailedHTMLProps<HTMLAttributes<HTMLAreaElement>, HTMLAreaElement>;
      article: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      aside: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      audio: DetailedHTMLProps<AudioHTMLAttributes<HTMLAudioElement>, HTMLAudioElement>;
      b: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      base: DetailedHTMLProps<HTMLAttributes<HTMLBaseElement>, HTMLBaseElement>;
      bdi: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      bdo: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      big: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      blockquote: DetailedHTMLProps<HTMLAttributes<HTMLQuoteElement>, HTMLQuoteElement>;
      body: DetailedHTMLProps<HTMLAttributes<HTMLBodyElement>, HTMLBodyElement>;
      br: DetailedHTMLProps<HTMLAttributes<HTMLBRElement>, HTMLBRElement>;
      button: DetailedHTMLProps<ButtonHTMLAttributes<HTMLButtonElement>, HTMLButtonElement>;
      canvas: DetailedHTMLProps<CanvasHTMLAttributes<HTMLCanvasElement>, HTMLCanvasElement>;
      caption: DetailedHTMLProps<HTMLAttributes<HTMLTableCaptionElement>, HTMLTableCaptionElement>;
      cite: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      code: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      col: DetailedHTMLProps<HTMLAttributes<HTMLTableColElement>, HTMLTableColElement>;
      colgroup: DetailedHTMLProps<HTMLAttributes<HTMLTableColElement>, HTMLTableColElement>;
      data: DetailedHTMLProps<HTMLAttributes<HTMLDataElement>, HTMLDataElement>;
      datalist: DetailedHTMLProps<HTMLAttributes<HTMLDataListElement>, HTMLDataListElement>;
      dd: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      del: DetailedHTMLProps<HTMLAttributes<HTMLModElement>, HTMLModElement>;
      details: DetailedHTMLProps<DetailsHTMLAttributes<HTMLDetailsElement>, HTMLDetailsElement>;
      dfn: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      dialog: DetailedHTMLProps<DialogHTMLAttributes<HTMLDialogElement>, HTMLDialogElement>;
      div: DetailedHTMLProps<HTMLAttributes<HTMLDivElement>, HTMLDivElement>;
      dl: DetailedHTMLProps<HTMLAttributes<HTMLDListElement>, HTMLDListElement>;
      dt: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      em: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      embed: DetailedHTMLProps<HTMLAttributes<HTMLEmbedElement>, HTMLEmbedElement>;
      fieldset: DetailedHTMLProps<HTMLAttributes<HTMLFieldSetElement>, HTMLFieldSetElement>;
      figcaption: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      figure: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      footer: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      form: DetailedHTMLProps<FormHTMLAttributes<HTMLFormElement>, HTMLFormElement>;
      h1: DetailedHTMLProps<HTMLAttributes<HTMLHeadingElement>, HTMLHeadingElement>;
      h2: DetailedHTMLProps<HTMLAttributes<HTMLHeadingElement>, HTMLHeadingElement>;
      h3: DetailedHTMLProps<HTMLAttributes<HTMLHeadingElement>, HTMLHeadingElement>;
      h4: DetailedHTMLProps<HTMLAttributes<HTMLHeadingElement>, HTMLHeadingElement>;
      h5: DetailedHTMLProps<HTMLAttributes<HTMLHeadingElement>, HTMLHeadingElement>;
      h6: DetailedHTMLProps<HTMLAttributes<HTMLHeadingElement>, HTMLHeadingElement>;
      head: DetailedHTMLProps<HTMLAttributes<HTMLHeadElement>, HTMLHeadElement>;
      header: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      hgroup: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      hr: DetailedHTMLProps<HTMLAttributes<HTMLHRElement>, HTMLHRElement>;
      html: DetailedHTMLProps<HTMLAttributes<HTMLHtmlElement>, HTMLHtmlElement>;
      i: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      iframe: DetailedHTMLProps<IframeHTMLAttributes<HTMLIFrameElement>, HTMLIFrameElement>;
      img: DetailedHTMLProps<ImgHTMLAttributes<HTMLImageElement>, HTMLImageElement>;
      input: DetailedHTMLProps<InputHTMLAttributes<HTMLInputElement>, HTMLInputElement>;
      ins: DetailedHTMLProps<HTMLAttributes<HTMLModElement>, HTMLModElement>;
      kbd: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      keygen: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      label: DetailedHTMLProps<LabelHTMLAttributes<HTMLLabelElement>, HTMLLabelElement>;
      legend: DetailedHTMLProps<HTMLAttributes<HTMLLegendElement>, HTMLLegendElement>;
      li: DetailedHTMLProps<LiHTMLAttributes<HTMLLIElement>, HTMLLIElement>;
      link: DetailedHTMLProps<LinkHTMLAttributes<HTMLLinkElement>, HTMLLinkElement>;
      main: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      map: DetailedHTMLProps<HTMLAttributes<HTMLMapElement>, HTMLMapElement>;
      mark: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      menu: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      meta: DetailedHTMLProps<MetaHTMLAttributes<HTMLMetaElement>, HTMLMetaElement>;
      meter: DetailedHTMLProps<HTMLAttributes<HTMLMeterElement>, HTMLMeterElement>;
      nav: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      noscript: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      object: DetailedHTMLProps<HTMLAttributes<HTMLObjectElement>, HTMLObjectElement>;
      ol: DetailedHTMLProps<OlHTMLAttributes<HTMLOListElement>, HTMLOListElement>;
      optgroup: DetailedHTMLProps<HTMLAttributes<HTMLOptGroupElement>, HTMLOptGroupElement>;
      option: DetailedHTMLProps<OptionHTMLAttributes<HTMLOptionElement>, HTMLOptionElement>;
      output: DetailedHTMLProps<HTMLAttributes<HTMLOutputElement>, HTMLOutputElement>;
      p: DetailedHTMLProps<HTMLAttributes<HTMLParagraphElement>, HTMLParagraphElement>;
      param: DetailedHTMLProps<HTMLAttributes<HTMLParamElement>, HTMLParamElement>;
      picture: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      pre: DetailedHTMLProps<HTMLAttributes<HTMLPreElement>, HTMLPreElement>;
      progress: DetailedHTMLProps<HTMLAttributes<HTMLProgressElement>, HTMLProgressElement>;
      q: DetailedHTMLProps<HTMLAttributes<HTMLQuoteElement>, HTMLQuoteElement>;
      rp: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      rt: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      ruby: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      s: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      samp: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      script: DetailedHTMLProps<ScriptHTMLAttributes<HTMLScriptElement>, HTMLScriptElement>;
      search: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      section: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      select: DetailedHTMLProps<SelectHTMLAttributes<HTMLSelectElement>, HTMLSelectElement>;
      slot: DetailedHTMLProps<HTMLAttributes<HTMLSlotElement>, HTMLSlotElement>;
      small: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      source: DetailedHTMLProps<HTMLAttributes<HTMLSourceElement>, HTMLSourceElement>;
      span: DetailedHTMLProps<HTMLAttributes<HTMLSpanElement>, HTMLSpanElement>;
      strong: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      style: DetailedHTMLProps<StyleHTMLAttributes<HTMLStyleElement>, HTMLStyleElement>;
      sub: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      summary: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      sup: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      table: DetailedHTMLProps<TableHTMLAttributes<HTMLTableElement>, HTMLTableElement>;
      tbody: DetailedHTMLProps<HTMLAttributes<HTMLTableSectionElement>, HTMLTableSectionElement>;
      td: DetailedHTMLProps<TdHTMLAttributes<HTMLTableCellElement>, HTMLTableCellElement>;
      template: DetailedHTMLProps<HTMLAttributes<HTMLTemplateElement>, HTMLTemplateElement>;
      textarea: DetailedHTMLProps<TextareaHTMLAttributes<HTMLTextAreaElement>, HTMLTextAreaElement>;
      tfoot: DetailedHTMLProps<HTMLAttributes<HTMLTableSectionElement>, HTMLTableSectionElement>;
      th: DetailedHTMLProps<ThHTMLAttributes<HTMLTableCellElement>, HTMLTableCellElement>;
      thead: DetailedHTMLProps<HTMLAttributes<HTMLTableSectionElement>, HTMLTableSectionElement>;
      time: DetailedHTMLProps<HTMLAttributes<HTMLTimeElement>, HTMLTimeElement>;
      title: DetailedHTMLProps<HTMLAttributes<HTMLTitleElement>, HTMLTitleElement>;
      tr: DetailedHTMLProps<HTMLAttributes<HTMLTableRowElement>, HTMLTableRowElement>;
      track: DetailedHTMLProps<HTMLAttributes<HTMLTrackElement>, HTMLTrackElement>;
      u: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      ul: DetailedHTMLProps<HTMLAttributes<HTMLUListElement>, HTMLUListElement>;
      var: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      video: DetailedHTMLProps<VideoHTMLAttributes<HTMLVideoElement>, HTMLVideoElement>;
      wbr: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>;
      animate: SVGProps<SVGSVGElement>;
      animateMotion: SVGProps<SVGSVGElement>;
      animateTransform: SVGProps<SVGSVGElement>;
      circle: SVGProps<SVGSVGElement>;
      clipPath: SVGProps<SVGSVGElement>;
      defs: SVGProps<SVGSVGElement>;
      desc: SVGProps<SVGSVGElement>;
      ellipse: SVGProps<SVGSVGElement>;
      feBlend: SVGProps<SVGSVGElement>;
      feColorMatrix: SVGProps<SVGSVGElement>;
      feComponentTransfer: SVGProps<SVGSVGElement>;
      feComposite: SVGProps<SVGSVGElement>;
      feConvolveMatrix: SVGProps<SVGSVGElement>;
      feDiffuseLighting: SVGProps<SVGSVGElement>;
      feDisplacementMap: SVGProps<SVGSVGElement>;
      feDistantLight: SVGProps<SVGSVGElement>;
      feDropShadow: SVGProps<SVGSVGElement>;
      feFlood: SVGProps<SVGSVGElement>;
      feFuncA: SVGProps<SVGSVGElement>;
      feFuncB: SVGProps<SVGSVGElement>;
      feFuncG: SVGProps<SVGSVGElement>;
      feFuncR: SVGProps<SVGSVGElement>;
      feGaussianBlur: SVGProps<SVGSVGElement>;
      feImage: SVGProps<SVGSVGElement>;
      feMerge: SVGProps<SVGSVGElement>;
      feMergeNode: SVGProps<SVGSVGElement>;
      feMorphology: SVGProps<SVGSVGElement>;
      feOffset: SVGProps<SVGSVGElement>;
      fePointLight: SVGProps<SVGSVGElement>;
      feSpecularLighting: SVGProps<SVGSVGElement>;
      feSpotLight: SVGProps<SVGSVGElement>;
      feTile: SVGProps<SVGSVGElement>;
      feTurbulence: SVGProps<SVGSVGElement>;
      filter: SVGProps<SVGSVGElement>;
      foreignObject: SVGProps<SVGSVGElement>;
      g: SVGProps<SVGSVGElement>;
      image: SVGProps<SVGSVGElement>;
      line: SVGProps<SVGSVGElement>;
      linearGradient: SVGProps<SVGSVGElement>;
      marker: SVGProps<SVGSVGElement>;
      mask: SVGProps<SVGSVGElement>;
      metadata: SVGProps<SVGSVGElement>;
      mpath: SVGProps<SVGSVGElement>;
      path: SVGProps<SVGSVGElement>;
      pattern: SVGProps<SVGSVGElement>;
      polygon: SVGProps<SVGSVGElement>;
      polyline: SVGProps<SVGSVGElement>;
      radialGradient: SVGProps<SVGSVGElement>;
      rect: SVGProps<SVGSVGElement>;
      stop: SVGProps<SVGSVGElement>;
      switch: SVGProps<SVGSVGElement>;
      symbol: SVGProps<SVGSVGElement>;
      text: SVGProps<SVGSVGElement>;
      textPath: SVGProps<SVGSVGElement>;
      tspan: SVGProps<SVGSVGElement>;
      use: SVGProps<SVGSVGElement>;
      view: SVGProps<SVGSVGElement>;
      svg: SVGProps<SVGSVGElement>;
    }
  }
  function jsx(
    type: ElementType,
    props: Record<string, any> | null,
    key?: Key,
  ): ReactElement;
  function jsxs(
    type: ElementType,
    props: Record<string, any> | null,
    key?: Key,
  ): ReactElement;
  function jsxDEV(
    type: ElementType,
    props: Record<string, any> | null,
    key?: Key,
    isStatic?: boolean,
    source?: any,
    self?: any,
  ): ReactElement;
}
export = React;
export as namespace React;
