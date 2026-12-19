export type TimeControlCategory = 'Bullet' | 'Blitz' | 'Rapid' | 'Untimed';

export interface ChessComTimeControl {
  id: string;
  label: string;
  shortLabel: string;
  category: TimeControlCategory;
  baseSec: number;
  inc: number;
}

export const CHESS_COM_TIME_CONTROLS: ChessComTimeControl[] = [
  { id: '1+0', label: '1 min · Bullet', shortLabel: '1 min', category: 'Bullet', baseSec: 60, inc: 0 },
  { id: '1+1', label: '1 | 1 · Bullet', shortLabel: '1 | 1', category: 'Bullet', baseSec: 60, inc: 1 },
  { id: '2+1', label: '2 | 1 · Bullet', shortLabel: '2 | 1', category: 'Bullet', baseSec: 120, inc: 1 },
  { id: '3+0', label: '3 min · Blitz', shortLabel: '3 min', category: 'Blitz', baseSec: 180, inc: 0 },
  { id: '3+2', label: '3 | 2 · Blitz', shortLabel: '3 | 2', category: 'Blitz', baseSec: 180, inc: 2 },
  { id: '5+0', label: '5 min · Blitz', shortLabel: '5 min', category: 'Blitz', baseSec: 300, inc: 0 },
  { id: '10+0', label: '10 min · Rapid', shortLabel: '10 min', category: 'Rapid', baseSec: 600, inc: 0 },
  { id: '15+10', label: '15 | 10 · Rapid', shortLabel: '15 | 10', category: 'Rapid', baseSec: 900, inc: 10 },
  { id: '30+0', label: '30 min · Rapid', shortLabel: '30 min', category: 'Rapid', baseSec: 1800, inc: 0 },
  { id: 'unlimited', label: 'Unlimited · No Clock', shortLabel: 'Unlimited', category: 'Untimed', baseSec: 0, inc: 0 },
];

export function getTimeControlById(id?: string | null): ChessComTimeControl {
  return (
    CHESS_COM_TIME_CONTROLS.find((tc) => tc.id === id) ??
    CHESS_COM_TIME_CONTROLS.find((tc) => tc.id === '10+0')!
  );
}

export function formatChessClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatChessClockMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  if (ms < 10_000) {
    const wholeSec = Math.floor(ms / 1000);
    const tenths = Math.floor((ms % 1000) / 100);
    return `0:${String(wholeSec).padStart(2, '0')}.${tenths}`;
  }
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
