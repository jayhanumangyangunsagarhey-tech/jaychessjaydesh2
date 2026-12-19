export interface ActiveBoardSnapshot {
  sourceKey: string;
  fen: string;
  movesSan: string[];
  lastMoveSan?: string;
  contextLabel: string;
  openingName?: string;
  playerColor?: 'w' | 'b';
  pgn?: string;
  puzzleSolutionSan?: string[];
  puzzleId?: number;
  updatedAt: number;
}

type BoardListener = (snapshot: ActiveBoardSnapshot | null) => void;

let currentSnapshot: ActiveBoardSnapshot | null = null;
const listeners = new Set<BoardListener>();

export function getActiveBoardContext(): ActiveBoardSnapshot | null {
  return currentSnapshot;
}

export function publishActiveBoardContext(
  snapshot: Omit<ActiveBoardSnapshot, 'updatedAt'>
): void {
  const next: ActiveBoardSnapshot = {
    ...snapshot,
    updatedAt: Date.now(),
  };

  if (
    currentSnapshot &&
    currentSnapshot.sourceKey === next.sourceKey &&
    currentSnapshot.fen === next.fen &&
    currentSnapshot.contextLabel === next.contextLabel &&
    currentSnapshot.openingName === next.openingName &&
    currentSnapshot.playerColor === next.playerColor &&
    currentSnapshot.movesSan.length === next.movesSan.length &&
    currentSnapshot.lastMoveSan === next.lastMoveSan &&
    (currentSnapshot.puzzleSolutionSan?.length ?? 0) === (next.puzzleSolutionSan?.length ?? 0)
  ) {
    return;
  }

  currentSnapshot = next;
  listeners.forEach((cb) => cb(currentSnapshot));
}

export function clearActiveBoardContext(sourceKey?: string): void {
  if (!currentSnapshot) return;
  if (sourceKey && currentSnapshot.sourceKey !== sourceKey) return;
  currentSnapshot = null;
  listeners.forEach((cb) => cb(null));
}

export function subscribeActiveBoardContext(listener: BoardListener): () => void {
  listeners.add(listener);
  listener(currentSnapshot);
  return () => {
    listeners.delete(listener);
  };
}
