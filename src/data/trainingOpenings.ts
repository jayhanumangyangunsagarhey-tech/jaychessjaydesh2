export interface TrainingOpeningLesson {
  id: string;
  order: number;
  slot: 'white' | 'vs_e4' | 'vs_d4';
  slotLabel: string;
  eco: string;
  title: string;
  playerColor: 'w' | 'b';
  fen: string;
  flipped: boolean;
  highlightSquares: string[];
  description: string;
  goal: string;
  moves: string[];
  moveNotes: string[];
}

export interface TrainingOpeningsManifest {
  version: string;
  updatedAt: string;
  openings: TrainingOpeningLesson[];
}

const VALID_SLOTS = new Set(['white', 'vs_e4', 'vs_d4']);

function isValidLesson(item: unknown): item is TrainingOpeningLesson {
  if (!item || typeof item !== 'object') return false;
  const x = item as Partial<TrainingOpeningLesson>;
  return (
    typeof x.id === 'string' &&
    typeof x.order === 'number' &&
    typeof x.slot === 'string' &&
    VALID_SLOTS.has(x.slot) &&
    typeof x.slotLabel === 'string' &&
    typeof x.title === 'string' &&
    (x.playerColor === 'w' || x.playerColor === 'b') &&
    typeof x.fen === 'string' &&
    Array.isArray(x.moves) &&
    x.moves.length >= 2 &&
    Array.isArray(x.moveNotes)
  );
}

export const FALLBACK_TRAINING_OPENINGS: TrainingOpeningLesson[] = [
  {
    id: 'london-system',
    order: 1,
    slot: 'white',
    slotLabel: 'White',
    eco: 'D02',
    title: 'London System',
    playerColor: 'w',
    fen: 'rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/5N2/PPP1PPPP/RN1QKB1R b KQkq - 3 3',
    flipped: false,
    highlightSquares: ['d4', 'f4'],
    description: 'Solid pyramid setup with Bf4, e3, and easy attacking plans.',
    goal: 'Build the rock-solid d4-e3-c3 pyramid and deploy your dark-squared bishop outside the pawn chain.',
    moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2', 'e6'],
    moveNotes: [
      'Claim the center immediately with the queen pawn.',
      'Black stakes an equal claim in the center on d5.',
      'Develop the dark-squared bishop outside the pawn chain before playing e3.',
      'Black develops naturally and controls e4.',
      'Support d4 and open the diagonal for the light-squared bishop.',
      'Black challenges your central d4 pawn right away.',
      'Reinforce d4 to complete the signature London pyramid.',
      'Black develops another piece targeting d4.',
      'Tuck the knight onto d2, backing up e4 and keeping c3 flexible.',
      'Black prepares Bd6 or Be7 to finish development.',
    ],
  },
];

/**
 * Fetches the live updatable Training Hub openings manifest from
 * /data/training-openings.json so lessons can be expanded or updated anytime
 * without changing UI code. Falls back cleanly if offline.
 */
export async function fetchTrainingOpenings(): Promise<{
  openings: TrainingOpeningLesson[];
  updatedAt: string | null;
}> {
  try {
    const res = await fetch('/data/training-openings.json', {
      cache: 'no-cache',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Partial<TrainingOpeningsManifest>;
    if (!Array.isArray(data.openings)) throw new Error('Invalid manifest');
    const valid = data.openings
      .filter(isValidLesson)
      .sort((a, b) => a.order - b.order);
    if (valid.length === 0) throw new Error('Empty manifest');
    return {
      openings: valid,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
    };
  } catch {
    return {
      openings: FALLBACK_TRAINING_OPENINGS,
      updatedAt: null,
    };
  }
}

export function getPassedStorageKey(userId: string): string {
  return `love_chess_training_passed_v1_${userId}`;
}

export function loadPassedOpenings(userId: string): string[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(getPassedStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

export function savePassedOpenings(userId: string, passedIds: string[]): void {
  if (!userId) return;
  try {
    const unique = Array.from(new Set(passedIds));
    localStorage.setItem(getPassedStorageKey(userId), JSON.stringify(unique));
  } catch {
    // ignore storage errors
  }
}
