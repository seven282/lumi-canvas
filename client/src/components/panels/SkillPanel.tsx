// Skill/tool panel inside AI助手: search, 全部/我的/收藏, categories,
// one-click apply fills the composer. Preset + personal toolbox unified.
import { useState } from "react";
import { Plus, Search, Star } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";
import { FEATURE_REGISTRY, SKILLS, SKILL_CATEGORIES, filterSkills, parseCustomSkills, type AssistantMode, type Skill } from "../../lib/studio-skills";
import { readChatTemplateFavorites, safeGet, toggleChatTemplateFavoriteStored, writeJson } from "../../lib/prefs";
import { Button, IconButton, ToggleChip } from "../ui/Button";
import { Input } from "../ui/Input";
import { ScrollRow } from "../ui/ScrollRow";

const CUSTOM_KEY = "canvas-custom-skills";
export function SkillPanel(props: { mode: AssistantMode; onPick: (prompt: string) => void }) {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("all");
  const [cat, setCat] = useState("");
  const [favs, setFavs] = useState<string[]>(() => readChatTemplateFavorites());
  const [custom, setCustom] = useState(() => parseCustomSkills(safeGet(CUSTOM_KEY)));
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const mine: Skill[] = custom.map((c) => ({
    id: c.id, mode: c.mode, cat: "画布创作", name: c.name,
    desc: c.prompt, need: "@资产或选中卡", prompt: c.prompt, status: "可用",
  }));
  const list = filterSkills([...mine, ...SKILLS], q, props.mode, tab, favs, mine.map((s) => s.id))
    .filter((s) => !cat || s.cat === cat);
  const create = () => {
    if (!name.trim() || !prompt.trim()) return;
    const next = [...custom, { id: `mine-${Date.now()}`, name: name.trim(), prompt: prompt.trim(), mode: props.mode }];
    setCustom(next); writeJson(CUSTOM_KEY, next);
    setName(""); setPrompt(""); setCreating(false); setTab("mine");
  };
  return (
    <div className="mt-2 px-1" aria-label="技能与工具">
      <div className="flex items-center gap-1.5">
        <Search size={ICON_SIZE.sm} className="shrink-0 text-dim" />
        <Input aria-label="搜索技能" placeholder="搜索技能" value={q}
          onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1" />
        <Button size="sm" onClick={() => setCreating(!creating)}>
          <Plus size={ICON_SIZE.sm} />创建技能
        </Button>
      </div>
      <ScrollRow label="技能筛选" className="mt-1.5">
        {[["all", "全部"], ["mine", "我的"], ["fav", "收藏"]].map(([k, label]) => (
          <ToggleChip key={k} size="sm" active={tab === k} className="shrink-0"
            aria-label={`技能${label}`} onClick={() => setTab(k ?? "all")}>{label}</ToggleChip>
        ))}
        {SKILL_CATEGORIES.map((c) => (
          <ToggleChip key={c} size="sm" active={cat === c} className="shrink-0"
            aria-label={`分类${c}`} onClick={() => setCat(cat === c ? "" : c)}>{c}</ToggleChip>
        ))}
      </ScrollRow>
      {creating && (
        <div className="mt-2 flex flex-col gap-1.5">
          <Input aria-label="技能名称" placeholder="技能名称" value={name}
            onChange={(e) => setName(e.target.value)} />
          <Input aria-label="技能提示词" placeholder="技能提示词" value={prompt}
            onChange={(e) => setPrompt(e.target.value)} />
          <Button size="sm" variant="primary" onClick={create}>保存技能</Button>
        </div>
      )}
      <div className="mt-2 grid max-h-56 grid-cols-2 gap-1.5 scroll-fade-y overflow-y-auto">
        {list.map((s) => (
          <div key={s.id} className="rounded-lg bg-surface-2 p-2">
            <div className="flex items-start gap-1">
              <p className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-label font-medium">{s.name}</p>
              <IconButton size={28} className="shrink-0 justify-center min-h-0"
                aria-label={`收藏技能「${s.name}」`}
                onClick={() => setFavs(toggleChatTemplateFavoriteStored(s.id))}>
                <Star size={ICON_SIZE.xs} className={favs.includes(s.id) ? "text-warning" : "text-dim"} />
              </IconButton>
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs text-dim">{s.desc}</p>
            <p className="mt-0.5 text-xs text-dim">输入：{s.need} · {s.status}</p>
            <Button size="sm" className="mt-1.5 w-full" aria-label={`套用技能「${s.name}」`}
              onClick={() => props.onPick(s.prompt)}>一键套用</Button>
          </div>
        ))}
        {list.length > 0 && <p className="col-span-2 text-center text-xs text-dim">功能注册表 {FEATURE_REGISTRY.length} 项 · 未接通标部分可用</p>}
        {list.length === 0 && <p className="col-span-2 py-3 text-center text-label text-dim">没有匹配的技能</p>}
      </div>
    </div>
  );
}
