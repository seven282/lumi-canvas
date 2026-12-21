// Skill picker + store: one large dialog (not squeezed into
// the assistant panel). Left categories / middle list / right
// detail on desktop; phone = full drawer, categories scroll
// across the top, detail below the list. Store view is a card
// grid over the same library state; covers are own colour +
// icon tiles (no copied store artwork or copy).
import { useState } from "react";
import { createPortal } from "react-dom";
import { Box, Clapperboard, Film, Plus, Scissors, Search, Shapes, Star, Store, User } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";
import { ASSISTANT_MODES, FEATURE_REGISTRY, SKILLS, SKILL_CATEGORIES, filterSkills, parseCustomSkills, validateCustomSkill, CUSTOM_SKILL_NAME_MAX, CUSTOM_SKILL_PROMPT_MAX, type AssistantMode, type Skill } from "../../lib/studio-skills";
import { readChatTemplateFavorites, safeGet, toggleChatTemplateFavoriteStored, writeJson } from "../../lib/prefs";
import { Button, IconButton, Pressable, ToggleChip } from "../ui/Button";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { Input, Textarea } from "../ui/Input";
import { ScrollRow } from "../ui/ScrollRow";

const CUSTOM_KEY = "canvas-custom-skills";
const CAT_ICON: Record<string, typeof Shapes> = {
  "短剧剧本": Clapperboard, "画布创作": Shapes, "分镜编辑": Film,
  "3D导演": Box, "智能剪辑": Scissors,
};
const CAT_COLOR = ["text-cat-orange", "text-cat-violet", "text-cat-teal", "text-cat-indigo", "text-cat-rose", "text-cat-green"];
const coverColor = (s: Skill) => CAT_COLOR[(SKILL_CATEGORIES.indexOf(s.cat as never) + CAT_COLOR.length) % CAT_COLOR.length] ?? "text-cat-orange";

function SkillCover(props: { skill: Skill; tall?: boolean }) {
  const Icon = CAT_ICON[props.skill.cat] ?? Shapes;
  return (
    <span aria-hidden="true" className={`flex ${props.tall ? "h-28" : "h-20"} items-center justify-center rounded-card bg-surface`}>
      <Icon size={32} className={coverColor(props.skill)} />
    </span>
  );
}

function SkillCard(props: {
  skill: Skill; fav: boolean; active?: boolean;
  onSelect: () => void; onUse: () => void; onFav: () => void;
}) {
  const s = props.skill;
  return (
    <div className={`flex flex-col gap-1.5 rounded-card p-2 ${props.active ? "bg-accent-soft" : "bg-surface-2"}`}>
      <Pressable type="button" aria-label={`技能详情「${s.name}」`} onClick={props.onSelect}
        className="flex min-h-11 flex-col gap-1.5 text-left">
        <SkillCover skill={s} />
        <span className="flex items-start gap-1">
          <span className="min-w-0 flex-1 truncate text-label font-medium" title={s.name} data-tooltip-text={s.name}>{s.name}</span>
          <span className="shrink-0 text-xs text-dim">{s.status}</span>
        </span>
        <span className="line-clamp-2 text-xs leading-relaxed text-dim">{s.desc}</span>
        <span className="text-xs text-dim">输入：{s.need}</span>
      </Pressable>
      <span className="mt-auto flex items-center gap-1.5">
        <Button size="sm" variant="primary" className="min-w-0 flex-1" aria-label={`使用技能「${s.name}」`}
          onClick={props.onUse}>使用</Button>
        <IconButton size={36} className="shrink-0 justify-center" aria-label={`收藏技能「${s.name}」`}
          aria-pressed={props.fav} onClick={props.onFav}>
          <Star size={ICON_SIZE.sm} className={props.fav ? "text-warning" : "text-dim"} />
        </IconButton>
      </span>
    </div>
  );
}

function SkillDetail(props: { skill: Skill; fav: boolean; onUse: () => void; onFav: () => void }) {
  const s = props.skill;
  return (
    <div className="flex flex-col gap-2" aria-label="技能详情">
      <SkillCover skill={s} tall />
      <p className="text-base font-semibold">{s.name}</p>
      <p className="text-sm leading-relaxed text-dim">{s.desc}</p>
      <p className="text-xs text-dim">输入要求：{s.need} · {s.cat} · {s.status}</p>
      <p className="rounded-card bg-surface-2 px-3 py-2 text-xs leading-relaxed text-dim">{s.prompt}</p>
      <div className="flex gap-1.5">
        <Button size="sm" variant="primary" className="min-w-0 flex-1" aria-label={`套用技能「${s.name}」`}
          onClick={props.onUse}>套用到输入框</Button>
        <IconButton size={36} className="shrink-0 justify-center" aria-label={`收藏技能「${s.name}」`}
          aria-pressed={props.fav} onClick={props.onFav}>
          <Star size={ICON_SIZE.sm} className={props.fav ? "text-warning" : "text-dim"} />
        </IconButton>
      </div>
    </div>
  );
}

function SkillCreateForm(props: { onCreate: (name: string, prompt: string) => string }) {
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="flex flex-col gap-1.5 rounded-card bg-surface-2 p-2.5">
      <Input aria-label="技能名称" placeholder="技能名称" value={name} maxLength={CUSTOM_SKILL_NAME_MAX}
        onChange={(e) => { setName(e.target.value); setError(""); }} />
      <Textarea aria-label="技能提示词" placeholder="技能提示词" rows={2} value={prompt} maxLength={CUSTOM_SKILL_PROMPT_MAX}
        onChange={(e) => { setPrompt(e.target.value); setError(""); }} />
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <Button size="sm" variant="primary" disabled={!name.trim() || !prompt.trim()}
        onClick={() => setError(props.onCreate(name.trim(), prompt.trim()))}>保存技能</Button>
    </div>
  );
}

const CATS = [
  ["all", "全部"], ["mine", "我的技能"], ["fav", "收藏"],
  ...SKILL_CATEGORIES.map((c) => [`cat:${c}`, c] as const),
] as const;

function SkillCategoryList(props: { value: string; onChange: (v: string) => void }) {
  return (
    <ScrollRow label="技能分类" className="shrink-0 sm:h-full sm:w-36"
      contentClassName="gap-1.5 px-0.5 py-0.5 sm:flex-col sm:items-stretch sm:overflow-x-hidden sm:overflow-y-auto">
      {CATS.map(([k, label]) => (
        <ToggleChip key={k} size="sm" active={props.value === k} className="min-h-11 shrink-0 justify-start sm:w-full"
          aria-label={`分类${label}`} onClick={() => props.onChange(k)}>{label}</ToggleChip>
      ))}
    </ScrollRow>
  );
}

/** Picker (list+detail) and store (card grid) over one library. */
export function SkillPickerDialog(props: {
  mode: AssistantMode; onPick: (skill: Skill) => void; onClose: () => void; initialView?: "picker" | "store";
}) {
  const [view, setView] = useState<"picker" | "store">(props.initialView ?? "picker");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [storeMode, setStoreMode] = useState<string>(props.mode);
  const [favs, setFavs] = useState<string[]>(() => readChatTemplateFavorites());
  const [custom, setCustom] = useState(() => parseCustomSkills(safeGet(CUSTOM_KEY)));
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mine: Skill[] = custom.map((c) => ({
    id: c.id, mode: c.mode, cat: "画布创作", name: c.name,
    desc: c.prompt, need: "@资产", prompt: c.prompt, status: "可用",
  }));
  const mineIds = mine.map((s) => s.id);
  const needle = q.trim().toLowerCase();
  const base = cat === "mine" || cat === "fav"
    ? filterSkills([...mine, ...SKILLS], q, props.mode, cat, favs, mineIds)
    : [...mine, ...SKILLS];
  const list = base.filter((s) => {
    if (needle && !`${s.name} ${s.desc} ${s.cat}`.toLowerCase().includes(needle)) return false;
    if (view === "store" && storeMode !== "all" && s.mode !== storeMode && !mineIds.includes(s.id)) return false;
    if (cat === "mine") return mineIds.includes(s.id);
    if (cat === "fav") return favs.includes(s.id);
    if (cat.startsWith("cat:")) return s.cat === cat.slice(4);
    return view === "store" || s.mode === props.mode || mineIds.includes(s.id);
  });
  const selected = list.find((s) => s.id === selectedId) ?? list[0] ?? null;
  const create = (name: string, prompt: string): string => {
    const invalid = validateCustomSkill(name, prompt, custom);
    if (invalid) return invalid;
    const next = [...custom, { id: `mine-${Date.now()}`, name, prompt, mode: props.mode }];
    // #524 honest save: storage refusal keeps the form open.
    if (!writeJson(CUSTOM_KEY, next)) return "保存失败：本机存储不可用或已满，清理后再试";
    setCustom(next); setCreating(false); setCat("mine");
    return "";
  };
  const card = (s: Skill) => (
    <SkillCard key={s.id} skill={s} fav={favs.includes(s.id)} active={selected?.id === s.id}
      onSelect={() => setSelectedId(s.id)} onUse={() => props.onPick(s)}
      onFav={() => setFavs(toggleChatTemplateFavoriteStored(s.id))} />
  );
  const body = (
    <div className="fixed inset-0 z-dialog-nested">
      <DialogShell onClose={props.onClose}>
        <DialogPanel label={view === "store" ? "技能商店" : "技能"} size="full" column maxHeight="94%">
          <DialogHeader title={view === "store" ? "技能商店" : "技能"}
            subtitle={view === "store" ? "挑一个，使用后填入输入框" : "选技能，套用到输入框"}
            onClose={props.onClose} closeLabel="关闭技能" />
          <div className="mt-2 flex shrink-0 flex-wrap items-center gap-1.5">
            <Search size={ICON_SIZE.sm} className="shrink-0 text-dim" />
            <Input aria-label="搜索技能" placeholder="搜索技能" value={q}
              onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1" />
            <Button size="sm" variant="ghost" aria-label={view === "store" ? "返回技能" : "打开技能商店"}
              onClick={() => setView(view === "store" ? "picker" : "store")}>
              <Store size={ICON_SIZE.sm} />{view === "store" ? "返回技能" : "技能商店"}
            </Button>
            <Button size="sm" aria-label="创建技能" onClick={() => setCreating(!creating)}>
              <Plus size={ICON_SIZE.sm} />创建技能
            </Button>
          </div>
          {view === "store" && (
            <ScrollRow label="技能模式" className="mt-1.5 shrink-0">
              {[["all", "全部模式"], ...ASSISTANT_MODES].map(([k, label]) => (
                <ToggleChip key={k} size="sm" active={storeMode === k} className="min-h-11 shrink-0"
                  aria-label={`模式${label}`} onClick={() => setStoreMode(k ?? "all")}>{label}</ToggleChip>
              ))}
            </ScrollRow>
          )}
          {creating && <div className="mt-2 shrink-0"><SkillCreateForm onCreate={create} /></div>}
          <div className="mt-2 flex min-h-0 flex-1 flex-col gap-2 sm:flex-row">
            <SkillCategoryList value={cat} onChange={setCat} />
            {view === "store" ? (
              <div className="scroll-fade-y grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pr-0.5 lg:grid-cols-3"
                aria-label="技能商店列表">
                {list.map(card)}
                {list.length === 0 && <p className="col-span-full py-6 text-center text-label text-dim">没有匹配的技能</p>}
              </div>
            ) : (
              <>
                <div className="scroll-fade-y grid min-h-0 flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pr-0.5"
                  aria-label="技能列表">
                  {list.map(card)}
                  {list.length === 0 && <p className="col-span-full py-6 text-center text-label text-dim">没有匹配的技能</p>}
                </div>
                {selected && (
                  <div className="scroll-fade-y max-h-64 shrink-0 overflow-y-auto sm:max-h-none sm:w-72">
                    <SkillDetail skill={selected} fav={favs.includes(selected.id)}
                      onUse={() => props.onPick(selected)}
                      onFav={() => setFavs(toggleChatTemplateFavoriteStored(selected.id))} />
                  </div>
                )}
              </>
            )}
          </div>
          <p className="mt-2 flex shrink-0 items-center gap-1 text-xs text-dim">
            <User size={ICON_SIZE.xs} />我的技能与收藏存在本机 · 功能注册表 {FEATURE_REGISTRY.length} 项
          </p>
        </DialogPanel>
      </DialogShell>
    </div>
  );
  return typeof document === "undefined" ? body : createPortal(body, document.body);
}
