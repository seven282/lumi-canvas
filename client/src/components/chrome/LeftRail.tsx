// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { SHAPE_TYPES } from "../../lib/core";
import { MenuGroup, MenuItem } from "../ui";
import { MousePointer2, Hand, Type, Shapes, Circle, Triangle, Diamond, MoveUpRight, Minus, Square, FileText, Image as ImageIcon, PersonStanding, Clapperboard, Link2, Frame, Upload, MoreHorizontal, Fingerprint, LayoutDashboard, Sparkles, AudioLines, CirclePlay, Files, FolderUp, LayoutTemplate, Layers, Film, StickyNote, MessageSquarePlus, Blend, ScanFace } from "lucide-react";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../lib/types";

export function LeftRail(props: {
  addNode: (kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie", at?: { x: number; y: number; } | undefined, opts?: { data?: Record<string, string> | undefined; w?: number | undefined; h?: number | undefined; title?: string | undefined; } | undefined) => void;
  batchInputRef: RefObject<HTMLInputElement | null>;
  closeMenus: (except?: string | undefined) => void;
  closePanels: () => void;
  connectFromId: number | null;
  createFrameAround: (targets: CanvasNode[]) => void;
  folderInputRef: RefObject<HTMLInputElement | null>;
  handTool: boolean;
  moreToolsPresence: { mounted: boolean; leaving: boolean; };
  pickAudioFor: (nodeId: number | null) => void;
  pickImageFor: (nodeId: number | null) => void;
  pickLottieFor: (nodeId: number | null) => void;
  readOnly: boolean;
  selected: CanvasNode | null;
  selectedNodes: CanvasNode[];
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setHandTool: (v: boolean) => void;
  setShowAssets: Dispatch<SetStateAction<boolean>>;
  setShowLayers: Dispatch<SetStateAction<boolean>>;
  setShowMoreTools: Dispatch<SetStateAction<boolean>>;
  setShowShapeMenu: Dispatch<SetStateAction<boolean>>;
  setShowTemplates: Dispatch<SetStateAction<boolean>>;
  setShowTimeline: Dispatch<SetStateAction<boolean>>;
  setShowUiGenerate: Dispatch<SetStateAction<boolean>>;
  setTextToolArmed: Dispatch<SetStateAction<boolean>>;
  showMoreTools: boolean;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  showShapeMenu: boolean;
  textToolArmed: boolean;
  toolbarBtn: string;
}) {
  const {
    addNode, batchInputRef, closeMenus, closePanels, connectFromId, createFrameAround,
    folderInputRef, handTool, moreToolsPresence, pickAudioFor, pickImageFor, pickLottieFor,
    readOnly, selected, selectedNodes, setConnectFromId, setHandTool, setShowAssets,
    setShowLayers, setShowMoreTools, setShowShapeMenu, setShowTemplates, setShowTimeline, setShowUiGenerate,
    setTextToolArmed, showMoreTools, showNotice, showShapeMenu, textToolArmed, toolbarBtn,
  } = props;
  return (
    <>
        {/* Jimeng left rail: floating vertical icon toolbar.
            Pure icons, name shows on hover (tooltip) / long-press
            title. Slides right when the asset drawer is open. */}
        {!readOnly && (
        <nav
          aria-label="添加卡片"
          className="glass-panel tool-rail absolute top-[72px] z-30 flex flex-col gap-0 rounded-[18px] p-1"
        >
          <button
            type="button"
            aria-label="选择工具"
            aria-pressed={!handTool && connectFromId == null && !textToolArmed}
            title="选择（V）：点卡片选中，拖空白框选，按住空格临时抓手"
            className={`${toolbarBtn} ${!handTool && connectFromId == null && !textToolArmed ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              setHandTool(false);
              setConnectFromId(null);
              setTextToolArmed(false);
            }}
          >
            <MousePointer2 size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">选择</span>
          </button>
          <button
            type="button"
            aria-label="抓手工具：按住拖动画布"
            aria-pressed={handTool}
            title="抓手（H）：按住任意位置拖动画布，再点一次或按 V 回到选择"
            className={`${toolbarBtn} ${handTool ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              const next = !handTool;
              setHandTool(next);
              if (next) {
                setConnectFromId(null);
                setTextToolArmed(false);
                showNotice("抓手模式：按住任意位置拖动画布，点选择工具退出");
              }
            }}
          >
            <Hand size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">抓手</span>
          </button>
          <span aria-hidden="true" className="mx-auto my-1 h-px w-5 shrink-0 bg-[var(--border)]" />
          <button
            type="button"
            aria-label="文字工具：点画布任意位置输入文字"
            aria-pressed={textToolArmed}
            title="文字（T）：点画布任意位置输入，双击文字再编辑"
            className={`${toolbarBtn} ${textToolArmed ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              setHandTool(false);
              setConnectFromId(null);
              setTextToolArmed((v) => !v);
            }}
          >
            <Type size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">文字</span>
          </button>
          <div className="relative shrink-0">
            <button
              type="button"
              data-popup
              aria-label="图形工具：矩形、圆形、线条、箭头"
              aria-expanded={showShapeMenu}
              title="图形（矩形 / 圆形 / 线条 / 箭头）"
              className={`${toolbarBtn} ${showShapeMenu ? "bg-[var(--surface-2)] text-[var(--text)]" : ""}`}
              onClick={() => { closeMenus("shape"); closePanels(); setShowShapeMenu((v) => !v); }}
            >
              <Shapes size={17} strokeWidth={1.8} />
              <span className="tool-tip" aria-hidden="true">图形</span>
            </button>
            {showShapeMenu && (
              <div data-popup role="menu" aria-label="图形菜单" className="glass-panel menu-panel menu-in absolute left-full top-0 z-50 ml-2.5" style={{ transformOrigin: "0 0" }}>
                <MenuGroup>图形</MenuGroup>
                {SHAPE_TYPES.map((t) => (
                  <MenuItem
                    key={t.key}
                    type="button"
                    role="menuitem"
                    aria-label={`新建${t.label}图形`}

                    onClick={() => {
                      setShowShapeMenu(false);
                      const slim = t.key === "line" || t.key === "arrow";
                      addNode("shape", undefined, {
                        title: t.label,
                        w: slim ? 300 : 240,
                        h: slim ? 72 : t.key === "ellipse" ? 200 : 160,
                        data: { shapeType: t.key, fill: slim ? "" : "#2f8fc4", stroke: slim ? "#f96302" : "#17171a", strokeWidth: slim ? "4" : "2" },
                      });
                    }}
                  >
                    {t.key === "ellipse" ? <Circle size={16} /> : t.key === "triangle" ? <Triangle size={16} /> : t.key === "diamond" ? <Diamond size={16} /> : t.key === "arrow" ? <MoveUpRight size={16} /> : t.key === "line" ? <Minus size={16} /> : <Square size={16} />}
                    {t.label}
                  </MenuItem>
                ))}
              </div>
            )}
          </div>
          <button type="button" aria-label="新建提示词卡" title="提示词卡" className={toolbarBtn} onClick={() => addNode("prompt")}>
            <FileText size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">提示词</span>
          </button>
          <button type="button" aria-label="新建参考图卡" title="参考图卡" className={toolbarBtn} onClick={() => addNode("image")}>
            <ImageIcon size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">图片</span>
          </button>
          <button type="button" aria-label="新建人物卡" title="人物卡" className={toolbarBtn} onClick={() => addNode("character")}>
            <PersonStanding size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">人物</span>
          </button>
          <button type="button" aria-label="新建镜头卡" title="镜头卡（视频）" className={toolbarBtn} onClick={() => addNode("shot")}>
            <Clapperboard size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">镜头</span>
          </button>
          <button
            type="button"
            aria-label="连线"
            aria-pressed={connectFromId != null}
            title="连线"
            className={`${toolbarBtn} ${connectFromId != null ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              if (connectFromId != null) setConnectFromId(null);
              else if (selected) {
                setHandTool(false);
                setConnectFromId(selected.id);
                showNotice("再点一张卡片，就把它们连起来");
              } else showNotice("先点选一张卡片，再点连线");
            }}
          >
            <Link2 size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">连线</span>
          </button>
          <button
            type="button"
            aria-label="新建分组框"
            title="分组框（选中多张时框成一组）"
            className={toolbarBtn}
            onClick={() => {
              if (selectedNodes.length > 0) createFrameAround(selectedNodes);
              else addNode("frame");
            }}
          >
            <Frame size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">分组框</span>
          </button>
          <span aria-hidden="true" className="mx-auto my-1 h-px w-5 shrink-0 bg-[var(--border)]" />
          <button type="button" aria-label="上传参考图" title="上传参考图" className={toolbarBtn} onClick={() => pickImageFor(null)}>
            <Upload size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">上传</span>
          </button>
          <div className="relative shrink-0">
            <button
              type="button"
              data-popup
              aria-label="更多工具"
              aria-expanded={showMoreTools}
              title="更多工具：UI 设计、主体、音频、Lottie、卡片模板、图层、时间线、便签、批注、适配器"
              className={`${toolbarBtn} ${showMoreTools ? "bg-[var(--surface-2)] text-[var(--text)]" : ""}`}
              onClick={() => {
                closeMenus("moreTools");
                closePanels();
                setShowMoreTools((v) => !v);
              }}
            >
              <MoreHorizontal size={17} strokeWidth={1.8} />
              <span className="tool-tip" aria-hidden="true">更多工具</span>
            </button>
          </div>
        </nav>
        )}
                  {!readOnly && moreToolsPresence.mounted && (
                    <div
                      data-popup
                      role="menu"
                      aria-label="更多工具菜单"
                      className={`glass-panel menu-panel scroll-fade-y absolute left-16 top-16 z-50 max-h-[86dvh] overflow-y-auto ${moreToolsPresence.leaving ? "menu-out leaving" : "menu-in"}`}
                      style={{ transformOrigin: "0 0" }}
                    >
                      <MenuGroup>添加</MenuGroup>
                      <MenuItem type="button" role="menuitem" aria-label="新建主体卡"  onClick={() => { setShowMoreTools(false); addNode("subject"); }}>
                        <Fingerprint size={17} className="shrink-0 text-[var(--accent)]" /> 主体
                        <span className="menu-hint">多参考图 · 一致性</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="新建 UI 设计画板"  onClick={() => { setShowMoreTools(false); addNode("ui"); }}>
                        <LayoutDashboard size={17} className="shrink-0 text-[#6366f1]" /> UI 设计
                        <span className="menu-hint">画板 · 组件 · 令牌</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="AI 一句话生成 UI 界面"  onClick={() => { closeMenus(); setShowUiGenerate(true); }}>
                        <Sparkles size={17} className="shrink-0 text-[var(--accent)]" /> AI 生成 UI
                        <span className="menu-hint">一句话出界面</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="上传音频新建音频卡"  onClick={() => { setShowMoreTools(false); pickAudioFor(null); }}>
                        <AudioLines size={17} className="shrink-0 text-[#14b8a6]" /> 音频
                        <span className="menu-hint">配音 / 音效 / 配乐</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="导入 Lottie JSON 新建动画卡"  onClick={() => { setShowMoreTools(false); pickLottieFor(null); }}>
                        <CirclePlay size={17} className="shrink-0 text-[#d94f70]" /> Lottie 动画
                        <span className="menu-hint">导入 JSON · 画布播放</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="批量导入图片音频 Lottie"  onClick={() => { setShowMoreTools(false); batchInputRef.current?.click(); }}>
                        <Files size={17} className="shrink-0 text-[var(--accent)]" /> 批量导入
                        <span className="menu-hint">多选图片 / 音频 / Lottie</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="导入整个文件夹"  onClick={() => { setShowMoreTools(false); folderInputRef.current?.click(); }}>
                        <FolderUp size={17} className="shrink-0 text-[var(--accent)]" /> 导入文件夹
                        <span className="menu-hint">整文件夹资产一次进画布</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="打开卡片模板"  onClick={() => { closeMenus(); setShowTemplates(true); }}>
                        <LayoutTemplate size={17} className="shrink-0 text-[var(--accent)]" /> 卡片模板
                        <span className="menu-hint">存好的卡一键复用</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="打开图层面板"  onClick={() => { closeMenus(); setShowAssets(false); setShowTimeline(false); setShowLayers(true); }}>
                        <Layers size={17} className="shrink-0 text-[var(--dim)]" /> 图层
                        <span className="menu-hint">排序 · 锁定 · 隐藏</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="打开时间线"  onClick={() => { closeMenus(); setShowAssets(false); setShowLayers(false); setShowTimeline(true); }}>
                        <Film size={17} className="shrink-0 text-[var(--dim)]" /> 时间线
                        <span className="menu-hint">镜头轨道 · 预览</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="新建便签"  onClick={() => { setShowMoreTools(false); addNode("note"); }}>
                        <StickyNote size={17} className="shrink-0 text-[var(--dim)]" /> 便签
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="新建批注卡"  onClick={() => { setShowMoreTools(false); addNode("comment"); }}>
                        <MessageSquarePlus size={17} className="shrink-0 text-[var(--dim)]" /> 批注

                      </MenuItem>
                      <MenuGroup>适配器（ComfyUI）</MenuGroup>
                      <MenuItem type="button" role="menuitem" aria-label="新建 IP-Adapter 节点"  onClick={() => { setShowMoreTools(false); addNode("ipadapter"); }}>
                        <Blend size={17} className="shrink-0 text-[#14b8a6]" /> IP-Adapter

                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="新建 InstantID 节点"  onClick={() => { setShowMoreTools(false); addNode("instantid"); }}>
                        <ScanFace size={17} className="shrink-0 text-[#6366f1]" /> InstantID

                      </MenuItem>
                    </div>
                  )}
    </>
  );
}
