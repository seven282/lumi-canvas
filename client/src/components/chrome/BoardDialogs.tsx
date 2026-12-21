// Board-view dialogs （看板 / 日历 / 批量水印 / 批量压缩
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import type { CardStatusKey } from "../../lib/card-status";
import type { CanvasNode, StringMap } from "../../lib/types";
import { BatchCompressDialog } from "./BatchCompressDialog";
import { BatchWatermarkDialog } from "./BatchWatermarkDialog";
import { CalendarBoard } from "./CalendarBoard";
import { KanbanBoard } from "./KanbanBoard";
import { GanttBoard } from "./GanttBoard";
import type { ShowNotice, NodeFn, VoidFn } from "../../lib/app-shared";

export type BoardView = "kanban" | "calendar" | "gantt" | null;
export type BatchImageTool = {
  kind: "watermark" | "compress";
  targets: CanvasNode[];
} | null;

export const BoardDialogs = memo(function BoardDialogs(props: {
  boardView: BoardView;
  batchImageTool: BatchImageTool;
  nodes: CanvasNode[];
  readOnly: boolean;
  boardName: string;
  onCloseBoardView: VoidFn;
  onCloseBatchImageTool: VoidFn;
  onLocate: NodeFn;
  onSetStatus: (node: CanvasNode, status: CardStatusKey | "") => void;
  onSetDue: (node: CanvasNode, due: string) => void;
  onSetData: (node: CanvasNode, patch: StringMap) => void;
  showNotice: ShowNotice;
}) {
  const tool = props.batchImageTool;
  return (
    <>
      {props.boardView === "kanban" && (
        <KanbanBoard nodes={props.nodes} readOnly={props.readOnly}
          onClose={props.onCloseBoardView} onLocate={props.onLocate}
          onSetStatus={props.onSetStatus} onSetDue={props.onSetDue} />
      )}
      {props.boardView === "calendar" && (
        <CalendarBoard nodes={props.nodes} readOnly={props.readOnly}
          onClose={props.onCloseBoardView} onLocate={props.onLocate}
          onSetDue={props.onSetDue} />
      )}
      {props.boardView === "gantt" && (
        <GanttBoard nodes={props.nodes} readOnly={props.readOnly}
          onClose={props.onCloseBoardView} onLocate={props.onLocate}
          onSetData={props.onSetData} showNotice={props.showNotice} />
      )}
      {tool?.kind === "watermark" && (
        <BatchWatermarkDialog targets={tool.targets}
          boardName={props.boardName} onClose={props.onCloseBatchImageTool}
          showNotice={props.showNotice} />
      )}
      {tool?.kind === "compress" && (
        <BatchCompressDialog targets={tool.targets}
          boardName={props.boardName} onClose={props.onCloseBatchImageTool}
          showNotice={props.showNotice} />
      )}
    </>
  );
}, chromePropsEqual);
