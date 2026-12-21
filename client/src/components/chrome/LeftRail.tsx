import type { MenuKey } from "../../hooks/useCanvasUiState";
import { Divider } from "../ui/Feedback";
import { memo, useEffect, useRef, type RefObject } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { SHAPE_TYPES } from "../../lib/card-layers";
import { CONTENT_BRAND, CONTENT_INK, CONTENT_SHAPE_FILL, ICON_SIZE } from "../../lib/tokens";
import { IconButton } from "../ui/Button";
import { MenuGroup, MenuItem, MenuPanel } from "../ui/Menu";
import { MousePointer2, Hand, Type, Shapes, Circle, Triangle, Diamond, MoveUpRight, Minus, Square, FileText, Image as ImageIcon, PersonStanding, Clapperboard, Film, ScrollText, Link2, Frame, Upload, MoreHorizontal, Fingerprint, LayoutDashboard, Sparkles, AudioLines, CirclePlay, Files, FolderUp, LayoutTemplate, StickyNote, MessageSquarePlus, Blend, ScanFace } from "lucide-react";
import type { CanvasNode } from "../../lib/types";
import type { ShowNotice, AddNodeFn, SetIdState, SetBoolState } from "../../lib/app-shared";
import { EDITOR_NODE } from "../../lib/studio";
import { SCRIPT_NODE } from "../../lib/script";

export const LeftRail = memo(function LeftRail(props: {
  addNode: AddNodeFn;
  batchInputRef: RefObject<HTMLInputElement | null>;
  closeMenus: (except?: MenuKey | undefined) => void;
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
  setConnectFromId: SetIdState;
  setHandTool: (v: boolean) => void;
  setShowMoreTools: SetBoolState;
  setShowShapeMenu: SetBoolState;
  setShowTemplates: SetBoolState;
  setShowUiGenerate: SetBoolState;
  setTextToolArmed: SetBoolState;
  showMoreTools: boolean;
  showNotice: ShowNotice;
  showShapeMenu: boolean;
  textToolArmed: boolean;
}) {
  const {
    addNode, batchInputRef, closeMenus, closePanels, connectFromId, createFrameAround,
    folderInputRef, handTool, moreToolsPresence, pickAudioFor, pickImageFor, pickLottieFor,
    readOnly, selected, selectedNodes, setConnectFromId, setHandTool,
    setShowMoreTools, setShowShapeMenu, setShowTemplates, setShowUiGenerate,
    setTextToolArmed, showMoreTools, showNotice, showShapeMenu, textToolArmed,
  } = props;
  const railRef = useRef<HTMLElement | null>(null);
  // no visible scrollbar to explain where they went.
  useEffect(() => {
    if (readOnly) return;
    const reset = () => {
      if (railRef.current) railRef.current.scrollTop = 0;
    };
    reset();
    window.addEventListener("resize", reset);
    window.addEventListener("orientationchange", reset);
    window.visualViewport?.addEventListener("resize", reset);
    return () => {
      window.removeEventListener("resize", reset);
      window.removeEventListener("orientationchange", reset);
      window.visualViewport?.removeEventListener("resize", reset);
    };
  }, [readOnly]);
  return (
    <>
        {/* Jimeng left rail: floating vertical icon toolbar.
            Pure icons, name shows on hover (tooltip) / long-press
            title. Slides right when the asset drawer is open. */}
        {!readOnly && (
        <nav
          ref={railRef}
          aria-label="添加卡片"
          className="glass-panel tool-rail no-scrollbar absolute z-rail flex flex-col gap-0 overflow-y-auto scroll-fade-y rounded-card p-1"
        >
          <IconButton variant="rail"
            type="button"
            aria-label="选择工具"
            aria-pressed={!handTool && connectFromId == null && !textToolArmed}
            filled={!handTool && connectFromId == null && !textToolArmed}
            onClick={() => {
              setHandTool(false);
              setConnectFromId(null);
              setTextToolArmed(false);
            }}
          >
            <MousePointer2 size={ICON_SIZE.md} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">选择 V</span>
          </IconButton>
          <IconButton variant="rail"
            type="button"
            aria-label="抓手工具：按住拖动画布"
            aria-pressed={handTool}
            filled={handTool}
            onClick={() => {
              const next = !handTool;
              setHandTool(next);
              if (next) {
                setConnectFromId(null);
                setTextToolArmed(false);
                showNotice("抓手模式，点选择退出");
              }
            }}
          >
            <Hand size={ICON_SIZE.md} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">抓手 H</span>
          </IconButton>
          <Divider className="mx-auto w-5" />
          <IconButton variant="rail"
            type="button"
            aria-label="文字工具：点画布任意位置输入文字"
            aria-pressed={textToolArmed}
            filled={textToolArmed}
            onClick={() => {
              setHandTool(false);
              setConnectFromId(null);
              setTextToolArmed((v) => !v);
            }}
          >
            <Type size={ICON_SIZE.md} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">文字 T</span>
          </IconButton>
          <div className="relative shrink-0">
            <IconButton variant="rail"
              type="button"
              data-popup
              aria-label="图形工具：矩形、圆形、线条、箭头"
              aria-haspopup="menu"
              aria-expanded={showShapeMenu}
              className={`${showShapeMenu ? "bg-surface-2 text-text" : ""}`}
              onClick={() => { closeMenus("shape"); closePanels(); setShowShapeMenu((v) => !v); }}
            >
              <Shapes size={ICON_SIZE.md} strokeWidth={1.8} />
              <span className="tool-tip" aria-hidden="true">图形</span>
            </IconButton>
            {showShapeMenu && (
              <MenuPanel data-popup role="menu" aria-label="图形菜单" className="left-full top-0 ml-2.5 origin-top-left">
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
                        data: { shapeType: t.key, fill: slim ? "" : CONTENT_SHAPE_FILL, stroke: slim ? CONTENT_BRAND : CONTENT_INK, strokeWidth: slim ? "4" : "2" },
                      });
                    }}
                  >
                    {t.key === "ellipse" ? <Circle size={ICON_SIZE.md} /> : t.key === "triangle" ? <Triangle size={ICON_SIZE.md} /> : t.key === "diamond" ? <Diamond size={ICON_SIZE.md} /> : t.key === "arrow" ? <MoveUpRight size={ICON_SIZE.md} /> : t.key === "line" ? <Minus size={ICON_SIZE.md} /> : <Square size={ICON_SIZE.md} />}
                    {t.label}
                  </MenuItem>
                ))}
              </MenuPanel>
            )}
          </div>
          <IconButton variant="rail" type="button" aria-label="新建提示词卡" onClick={() => addNode("prompt")}>
            <FileText size={ICON_SIZE.md} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">提示词</span>
          </IconButton>
          <IconButton variant="rail" type="button" aria-label="新建参考图卡" onClick={() => addNode("image")}>
            <ImageIcon size={ICON_SIZE.md} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">图片</span>
          </IconButton>
          <IconButton variant="rail" type="button" aria-label="新建人物卡" onClick={() => addNode("character")}>
            <PersonStanding size={ICON_SIZE.md} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">人物</span>
          </IconButton>
          <IconButton variant="rail" type="button" aria-label="新建镜头卡" onClick={() => addNode("shot")}>
            <Clapperboard size={ICON_SIZE.md} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">镜头</span>
          </IconButton>
          <IconButton variant="rail"
            type="button"
            aria-label="连线"
            aria-pressed={connectFromId != null}
            filled={connectFromId != null}
            onClick={() => {
              if (connectFromId != null) setConnectFromId(null);
              else if (selected) {
                setHandTool(false);
                setConnectFromId(selected.id);
                showNotice("再点一张卡片，就把它们连起来");
              } else showNotice("先点选一张卡片，再点连线");
            }}
          >
            <Link2 size={ICON_SIZE.md} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">连线</span>
          </IconButton>
          <IconButton variant="rail"
            type="button"
            aria-label="新建分组框"

            onClick={() => {
              if (selectedNodes.length > 0) createFrameAround(selectedNodes);
              else addNode("frame");
            }}
          >
            <Frame size={ICON_SIZE.md} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">分组框</span>
          </IconButton>
          <Divider className="mx-auto w-5" />
          <IconButton variant="rail" type="button" aria-label="上传参考图" onClick={() => pickImageFor(null)}>
            <Upload size={ICON_SIZE.md} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">上传</span>
          </IconButton>
          <div className="relative shrink-0">
            <IconButton variant="rail"
              type="button"
              data-popup
              aria-label="更多工具"
              aria-haspopup="menu"
              aria-expanded={showMoreTools}
              className={`${showMoreTools ? "bg-surface-2 text-text" : ""}`}
              onClick={() => {
                closeMenus("moreTools");
                closePanels();
                setShowMoreTools((v) => !v);
              }}
            >
              <MoreHorizontal size={ICON_SIZE.md} strokeWidth={1.8} />
              <span className="tool-tip" aria-hidden="true">更多工具</span>
            </IconButton>
          </div>
        </nav>
        )}
                  {!readOnly && moreToolsPresence.mounted && (
                    <MenuPanel
                      data-popup
                      role="menu"
                      aria-label="更多工具菜单"
                      scroll leaving={moreToolsPresence.leaving} className="chrome-rail-menu max-h-rail-menu origin-top-left overflow-y-auto scroll-fade-y"
                    >
                      {/* #544 menu rule: 添加类图标统一 cat-* 分类色（每项一色相），适配器统一 text-dim；每项一行 menu-hint。 */}
                      <MenuGroup>添加</MenuGroup>
                      <MenuItem type="button" role="menuitem" aria-label="新建多轨剪辑器节点" onClick={() => { setShowMoreTools(false); addNode("frame", undefined, EDITOR_NODE); }}>
                        <Film size={ICON_SIZE.md} className="shrink-0 text-cat-violet" /> 多轨剪辑器
                        <span className="menu-hint">预览 · 视频/字幕/音频轨</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="新建剧本节点" onClick={() => { setShowMoreTools(false); addNode("text", undefined, SCRIPT_NODE); }}>
                        <ScrollText size={ICON_SIZE.md} className="shrink-0 text-cat-amber" /> 剧本
                        <span className="menu-hint">设定 · 大纲 · 正文 · AI助手短剧模式生成</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="新建主体卡"  onClick={() => { setShowMoreTools(false); addNode("subject"); }}>
                        <Fingerprint size={ICON_SIZE.md} className="shrink-0 text-cat-rose" /> 主体
                        <span className="menu-hint">多参考图 · 转文字描述</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="新建 UI 设计画板"  onClick={() => { setShowMoreTools(false); addNode("ui"); }}>
                        <LayoutDashboard size={ICON_SIZE.md} className="shrink-0 text-cat-indigo" /> UI 设计
                        <span className="menu-hint">画板 · 组件 · 令牌</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="AI 一句话生成 UI 界面"  onClick={() => { closeMenus(); setShowUiGenerate(true); }}>
                        <Sparkles size={ICON_SIZE.md} className="shrink-0 text-cat-sky" /> AI 生成 UI
                        <span className="menu-hint">一句话出界面</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="上传音频新建音频卡"  onClick={() => { setShowMoreTools(false); pickAudioFor(null); }}>
                        <AudioLines size={ICON_SIZE.md} className="shrink-0 text-cat-teal" /> 音频
                        <span className="menu-hint">配音 / 音效 / 配乐</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="导入 Lottie JSON 新建动画卡"  onClick={() => { setShowMoreTools(false); pickLottieFor(null); }}>
                        <CirclePlay size={ICON_SIZE.md} className="shrink-0 text-cat-rose" /> Lottie 动画
                        <span className="menu-hint">导入 JSON · 画布播放</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="批量导入图片音频 Lottie"  onClick={() => { setShowMoreTools(false); batchInputRef.current?.click(); }}>
                        <Files size={ICON_SIZE.md} className="shrink-0 text-cat-green" /> 批量导入
                        <span className="menu-hint">多选图片 / 音频 / Lottie</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="导入整个文件夹"  onClick={() => { setShowMoreTools(false); folderInputRef.current?.click(); }}>
                        <FolderUp size={ICON_SIZE.md} className="shrink-0 text-cat-amber" /> 导入文件夹
                        <span className="menu-hint">整文件夹资产一次进画布</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="打开卡片模板"  onClick={() => { closeMenus(); setShowTemplates(true); }}>
                        <LayoutTemplate size={ICON_SIZE.md} className="shrink-0 text-cat-orange" /> 卡片模板
                        <span className="menu-hint">存好的卡一键复用</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="新建便签"  onClick={() => { setShowMoreTools(false); addNode("note"); }}>
                        <StickyNote size={ICON_SIZE.md} className="shrink-0 text-cat-amber" /> 便签
                        <span className="menu-hint">随手记 · 不进成片</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="新建批注卡"  onClick={() => { setShowMoreTools(false); addNode("comment"); }}>
                        <MessageSquarePlus size={ICON_SIZE.md} className="shrink-0 text-cat-sky" /> 批注
                        <span className="menu-hint">评论 · 标记待改</span>

                      </MenuItem>
                      <MenuGroup>适配器（ComfyUI）</MenuGroup>
                      <MenuItem type="button" role="menuitem" aria-label="新建 IP-Adapter 节点"  onClick={() => { setShowMoreTools(false); addNode("ipadapter"); }}>
                        <Blend size={ICON_SIZE.md} className="shrink-0 text-dim" /> IP-Adapter
                        <span className="menu-hint">参考图风格迁移</span>

                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="新建 InstantID 节点"  onClick={() => { setShowMoreTools(false); addNode("instantid"); }}>
                        <ScanFace size={ICON_SIZE.md} className="shrink-0 text-dim" /> InstantID
                        <span className="menu-hint">人脸一致性</span>

                      </MenuItem>
                    </MenuPanel>
                  )}
    </>
  );
}, chromePropsEqual);
