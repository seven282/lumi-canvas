// Board-view dialogs （看板 / 日历 / 批量水印， v1.3.1 split from
// App): App holds which one is open, this renders it. Kanban and
// calendar share locate + due-date wiring so they cannot drift.
import type { CardStatusKey } from "../../lib/card-status";
import type { CanvasNode } from "../../lib/types";
import { BatchWatermarkDialog } from "./BatchWatermarkDialog";
import { CalendarBoard } from "./CalendarBoard";
import { KanbanBoard } from "./KanbanBoard";
import { GanttBoard } from "./GanttBoard";

export type BoardView = "kanban" | "calendar" | "gantt" | null;

export function BoardDialogs(props: {
  boardView: BoardView;
  watermarkTargets: CanvasNode[] | null;
  nodes: CanvasNode[];
  readOnly: boolean;
  boardName: string;
  onCloseBoardView: () => void;
  onCloseWatermark: () => void;
  onLocate: (node: CanvasNode) => void;
  onSetStatus: (node: CanvasNode, status: CardStatusKey | "") => void;
  onSetDue: (node: CanvasNode, due: string) => void;
  onSetData: (node: CanvasNode, patch: Record<string, string>) => void;
  showNotice: (text: string) => void;
}) {
  return (
    <>
      {props.boardView === "kanban" && (
        <KanbanBoard
          nodes={props.nodes}
          readOnly={props.readOnly}
          onClose={props.onCloseBoardView}
          onLocate={props.onLocate}
          onSetStatus={props.onSetStatus}
          onSetDue={props.onSetDue}
        />
      )}
      {props.boardView === "calendar" && (
        <CalendarBoard
          nodes={props.nodes}
          readOnly={props.readOnly}
          onClose={props.onCloseBoardView}
          onLocate={props.onLocate}
          onSetDue={props.onSetDue}
        />
      )}
      {props.boardView === "gantt" && (
        <GanttBoard
          nodes={props.nodes}
          readOnly={props.readOnly}
          onClose={props.onCloseBoardView}
          onLocate={props.onLocate}
          onSetData={props.onSetData}
          showNotice={props.showNotice}
        />
      )}
      {props.watermarkTargets && (
        <BatchWatermarkDialog
          targets={props.watermarkTargets}
          boardName={props.boardName}
          onClose={props.onCloseWatermark}
          showNotice={props.showNotice}
        />
      )}
    </>
  );
}
