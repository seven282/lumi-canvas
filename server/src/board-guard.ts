// Board guards barrel (split by responsibility, #546):
// capacity / CAS / retention / blob-reclaim live in their own
// modules; this file only re-exports for existing imports.
// New code should import the source module directly.
export { assertBoardCapacity, boardCapacityGuardStatement, batchWithBoardCapacity, MAX_BOARDS, MAX_BOOKMARKS_PER_BOARD, boardCountGuardStatement, assertBoardCountCapacity, batchWithBoardCountCap, templateCountGuardStatement, batchWithTemplateCap, assertTemplateCapacity } from "./board-capacity";
export { casUpdateNode, touchBoardStatement, touchBoardsStatement, boardRevGuardStatement } from "./board-cas";
export { RETENTION_CAPS, pruneRetention, type PruneResult } from "./board-retention";
export { templateBlobKeys, reclaimBlobs, detachedCleanup, sweepOrphanBlobs } from "./board-blob-reclaim";
