// UI design element rendering （v1.2.3 split from UiDesign.tsx):
// how one design element and a whole frame preview paint, shared
// by the canvas card, the editor stage and the prototype player.
import { type CSSProperties } from "react";
import { Bell, Calendar, Camera, Check, ChevronDown, CirclePlay, Clock, Download, File, Folder, Grid2x2, Heart, Home, Image as ImageIcon, Inbox, LayoutDashboard, Activity, ChevronRight, MapPin, MessageSquare, Moon, Music, Play, Plus, Search, Settings, Share2, Shield, ShoppingBag, Star, TrendingUp, User, Video, Zap } from "lucide-react";
import { resolveColor, type UiDesign, type UiElement } from "../../lib/ui-design";

const ICONS: Record<string, typeof Star> = {
  search: Search, bell: Bell, user: User, settings: Settings, home: Home,
  plus: Plus, check: Check, star: Star, heart: Heart, chart: TrendingUp,
  calendar: Calendar, folder: Folder, message: MessageSquare, shield: Shield,
  zap: Zap, grid: Grid2x2, inbox: Inbox, layout: LayoutDashboard,
  moon: Moon, activity: Activity, clock: Clock, chevron: ChevronRight,
  share: Share2, download: Download, camera: Camera, image: ImageIcon,
  video: Video, music: Music, play: Play, file: File,
  "map-pin": MapPin, "shopping-bag": ShoppingBag,
};

export function UiElementView(props: { design: UiDesign; element: UiElement }) {
  const { design, element: e } = props;
  const t = design.theme;
  const radius = e.radius >= 0 ? e.radius : t.radius;
  const style: CSSProperties = {
    position: "absolute",
    left: e.x, top: e.y, width: e.w, height: e.h,
    opacity: e.state === "disabled" ? Math.min(e.opacity, 0.4) : e.opacity,
    filter: e.state === "disabled" ? "grayscale(0.6)" : e.state === "pressed" ? "brightness(0.88)" : undefined,
    transform: e.state === "pressed" ? "scale(0.98)" : undefined,
    fontSize: e.fontSize,
    fontWeight: e.weight,
    color: resolveColor(t, e.color, e.type === "button" || e.type === "badge" ? "onPrimary" : "text"),
    // A chart's fill is its series colour, not a container
    // background — painting the box hides the bars in a solid block.
    background: e.fill && e.type !== "chart" ? resolveColor(t, e.fill, "surface") : undefined,
    borderRadius: radius,
    border: ["input", "select", "card", "table"].includes(e.type) ? `1px solid ${t.border}` : undefined,
    boxSizing: "border-box",
    overflow: "hidden",
    whiteSpace: "pre-wrap",
    lineHeight: e.fontSize >= 28 ? 1.2 : 1.35,
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    letterSpacing: e.fontSize >= 28 ? "-0.02em" : undefined,
    textAlign: e.align,
    pointerEvents: "none",
  };
  if (e.type === "button" || e.type === "badge" || e.type === "avatar") {
    style.display = "flex"; style.alignItems = "center"; style.justifyContent = "center"; style.textAlign = "center";
  }
  if (e.type === "card") style.padding = 18;
  if (e.type === "input" || e.type === "select") {
    style.padding = "0 14px"; style.display = "flex"; style.alignItems = "center";
  }
  let inner: React.ReactNode = e.text;
  if (e.type === "tabs") {
    inner = (
      <div style={{ display: "flex", gap: 20, height: "100%", alignItems: "center", overflow: "hidden" }}>
        {e.items.map((s, i) => (
          <span key={i} style={{ fontWeight: i === 0 ? 700 : 400, color: i === 0 ? t.primary : t.muted, whiteSpace: "nowrap" }}>{s}</span>
        ))}
      </div>
    );
  } else if (e.type === "table") {
    inner = (
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <thead><tr>{e.items.map((s, i) => <th key={i} style={{ textAlign: "left", padding: "10px 12px", color: t.muted, fontWeight: 600 }}>{s}</th>)}</tr></thead>
        <tbody>{e.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={{ padding: "10px 12px", borderTop: `1px solid ${t.border}` }}>{c}</td>)}</tr>)}</tbody>
      </table>
    );
  } else if (e.type === "chart") {
    const max = Math.max(...e.data, 1);
    const series = e.fill ? resolveColor(t, e.fill, "primary") : t.primary;
    if (e.chartKind === "donut") {
      const total = e.data.reduce((a, b) => a + b, 0) || 1;
      const pct = Math.round(((e.data[0] ?? 0) / total) * 100);
      inner = (
        <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: 120, height: 120, borderRadius: "50%", background: `conic-gradient(${series} ${pct}%, ${t.surface2} 0)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 76, height: 76, borderRadius: "50%", background: t.surface, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>{pct}%</div>
          </div>
        </div>
      );
    } else if (e.chartKind === "line") {
      const pts = e.data.map((v, i) => `${(i / Math.max(1, e.data.length - 1)) * 100},${100 - (v / max) * 92}`).join(" ");
      inner = (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }} aria-hidden="true">
          <polyline points={pts} fill="none" stroke={series} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        </svg>
      );
    } else {
      inner = (
        <div style={{ display: "flex", flexDirection: "column", height: "100%", padding: "8px 4px 0", boxSizing: "border-box" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 10, flex: 1, borderBottom: `1px solid ${t.border}`, padding: "0 4px" }}>
            {e.data.map((v, i) => <div key={i} style={{ flex: 1, background: series, borderRadius: "4px 4px 0 0", height: `${Math.max(4, (v / max) * 96)}%`, opacity: i === e.data.length - 1 ? 1 : 0.55 }} />)}
          </div>
          {e.items.length > 0 && (
            <div style={{ display: "flex", gap: 10, padding: "6px 4px 2px" }}>
              {e.data.map((_, i) => (
                <span key={i} style={{ flex: 1, textAlign: "center", fontSize: 11, color: t.muted }}>{e.items[i] ?? ""}</span>
              ))}
            </div>
          )}
        </div>
      );
    }
  } else if (e.type === "toggle") {
    inner = (
      <div style={{ width: 51, height: 31, borderRadius: 999, background: e.checked ? t.success : t.surface2, position: "relative", flexShrink: 0 }}>
        <div style={{ position: "absolute", top: 2, [e.checked ? "right" : "left"]: 2, width: 27, height: 27, borderRadius: "50%", background: "var(--switch-thumb)", boxShadow: "var(--shadow-thumb)" } as CSSProperties} />
      </div>
    );
    style.display = "flex"; style.alignItems = "center";
  } else if (e.type === "checkbox") {
    inner = (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <span style={{ width: 22, height: 22, borderRadius: 6, border: `1px solid ${t.border}`, background: e.checked ? t.primary : "transparent", color: "var(--on-solid)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }}>{e.checked ? "✓" : ""}</span>
        {e.text}
      </span>
    );
    style.display = "flex"; style.alignItems = "center";
  } else if (e.type === "image") {
    inner = <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: t.muted, fontSize: 14 }}>{e.text || "图片"}</div>;
  } else if (e.type === "lottie") {
    // Placeholder component: the real animation file ships with
    // the exported code; on the canvas it reads as a play slot.
    inner = (
      <div style={{ display: "flex", height: "100%", flexDirection: "column", gap: 6, alignItems: "center", justifyContent: "center", color: t.muted, fontSize: 13 }}>
        <CirclePlay size={Math.max(22, Math.min(e.w, e.h) * 0.28)} strokeWidth={1.6} color={t.primary} />
        <span>Lottie · {e.text || "animation.json"}</span>
      </div>
    );
  } else if (e.type === "icon") {
    const Icon = ICONS[e.icon] ?? Star;
    inner = (
      <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center" }}>
        <Icon size={Math.max(14, Math.min(e.w, e.h) * 0.62)} strokeWidth={1.9} />
      </div>
    );
  } else if (e.type === "select") {
    inner = (<><span style={{ flex: 1 }}>{e.text}</span><ChevronDown size={16} /></>);
  } else if (e.type === "divider") {
    inner = null;
  }
  return <div aria-hidden="true" style={style}>{inner}</div>;
}

/** Scaled live preview used on the canvas card itself. */
export function UiDesignPreview(props: { design: UiDesign; width: number; height: number }) {
  const { design } = props;
  const scale = Math.min(props.width / design.frame.w, props.height / design.frame.h);
  const w = design.frame.w * scale;
  const h = design.frame.h * scale;
  return (
    <div aria-hidden="true" className="relative h-full w-full overflow-hidden" style={{ background: "var(--surface-2)" }}>
      <div
        className="absolute overflow-hidden"
        style={{
          left: (props.width - w) / 2, top: (props.height - h) / 2,
          width: design.frame.w, height: design.frame.h,
          transform: `scale(${scale})`, transformOrigin: "0 0",
          background: design.theme.bg, color: design.theme.text,
        }}
      >
        {design.elements.filter((e) => !e.hidden).map((e) => (
          <UiElementView key={e.id} design={design} element={e} />
        ))}
      </div>
    </div>
  );
}

