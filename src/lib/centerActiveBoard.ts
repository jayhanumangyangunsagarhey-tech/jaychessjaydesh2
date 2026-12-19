let cancelActiveCenter: (() => void) | null = null;
let lastAutoCenterAt = 0;

function isMobileOrTablet(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 1024;
}

function getVisibleBoardTarget(): HTMLElement | null {
  if (typeof document === 'undefined') return null;

  const interactiveBoards = Array.from(
    document.querySelectorAll<HTMLElement>('[data-chessboard-interactive="true"]')
  );

  let best: HTMLElement | null = null;
  let bestArea = 0;

  for (const el of interactiveBoards) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 200 || rect.height < 200) continue;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
      continue;
    }
    const area = rect.width * rect.height;
    if (area > bestArea) {
      best = el;
      bestArea = area;
    }
  }

  if (best) return best;

  const largeBoards = Array.from(
    document.querySelectorAll<HTMLElement>('[data-chessboard-root="true"]')
  );
  for (const el of largeBoards) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 240 || rect.height < 240) continue;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
      continue;
    }
    const area = rect.width * rect.height;
    if (area > bestArea) {
      best = el;
      bestArea = area;
    }
  }

  return best;
}

export interface CenterBoardOptions {
  force?: boolean;
  target?: HTMLElement | null;
  allowDesktop?: boolean;
}

const BOARD_TOP_GAP_PX = 12;

function getTopBarOffset(): number {
  const topBar = document.querySelector<HTMLElement>('header.sticky, header.fixed, [data-mobile-header]');
  return topBar ? Math.min(84, topBar.getBoundingClientRect().height) : 0;
}

export function centerBoardElement(
  el: HTMLElement,
  behavior: ScrollBehavior = 'smooth',
  options?: { allowDesktop?: boolean }
): number | null {
  if (!options?.allowDesktop && !isMobileOrTablet()) return null;

  const rect = el.getBoundingClientRect();
  if (rect.width < 180 || rect.height < 180) return null;

  const desiredTopY = getTopBarOffset() + BOARD_TOP_GAP_PX;
  const deltaY = rect.top - desiredTopY;

  if (Math.abs(deltaY) < 12) return window.scrollY;

  const targetTop = Math.max(0, window.scrollY + deltaY);
  lastAutoCenterAt = Date.now();
  window.scrollTo({ top: targetTop, behavior });
  return targetTop;
}

/**
 * Schedules positioning the primary chessboard box just below the top bar after route/view/phase transitions.
 * Automatically retries briefly while lazy-loaded pages or controls settle, and cancels on user interaction.
 */
export function scheduleCenterActiveBoard(options?: CenterBoardOptions): void {
  const allowDesktop = Boolean(options?.allowDesktop);
  if (!allowDesktop && !isMobileOrTablet()) return;
  if (!options?.force && Date.now() - lastAutoCenterAt < 120) return;

  if (cancelActiveCenter) {
    cancelActiveCenter();
    cancelActiveCenter = null;
  }

  let cancelled = false;
  let lastTargetTop: number | null = null;
  let rafId: number | null = null;
  const timers: number[] = [];

  const cleanup = () => {
    cancelled = true;
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    for (const id of timers) window.clearTimeout(id);
    window.removeEventListener('touchstart', onUserInteract);
    window.removeEventListener('wheel', onUserInteract);
    if (cancelActiveCenter === cleanup) cancelActiveCenter = null;
  };

  const onUserInteract = () => {
    cleanup();
  };

  window.addEventListener('touchstart', onUserInteract, { passive: true, once: true });
  window.addEventListener('wheel', onUserInteract, { passive: true, once: true });
  cancelActiveCenter = cleanup;

  const attempt = (isLast: boolean) => {
    if (cancelled) return;
    const explicit = options?.target;
    const target = explicit && explicit.isConnected ? explicit : getVisibleBoardTarget();
    if (target) {
      const rect = target.getBoundingClientRect();
      if (rect.width >= 180 && rect.height >= 180) {
        const desiredTopY = getTopBarOffset() + BOARD_TOP_GAP_PX;
        const projectedTop = Math.max(0, window.scrollY + (rect.top - desiredTopY));

        if (lastTargetTop === null || Math.abs(projectedTop - lastTargetTop) > 12) {
          const nextTop = centerBoardElement(target, 'smooth', { allowDesktop });
          if (nextTop !== null) lastTargetTop = nextTop;
        }
      }
      if (isLast) cleanup();
    } else if (isLast) {
      cleanup();
    }
  };

  rafId = window.requestAnimationFrame(() => attempt(false));
  timers.push(window.setTimeout(() => attempt(false), 120));
  timers.push(window.setTimeout(() => attempt(false), 300));
  timers.push(window.setTimeout(() => attempt(true), 560));
}
