import type { BoardActionsProps } from "./board-actions-props";
export type { BoardActionsProps } from "./board-actions-props";
import { useBoardMutations } from "./useBoardMutations";
import { useBoardLayout } from "./useBoardLayout";
import { useBoardFocus } from "./useBoardFocus";



export function useBoardActions(props: BoardActionsProps) {
  const mutations = useBoardMutations(props);
  const layout = useBoardLayout({ ...props, mutations });
  const focus = useBoardFocus({ ...props, mutations, fitAll: layout.fitAll });
  return { ...mutations, ...layout, ...focus };
}
