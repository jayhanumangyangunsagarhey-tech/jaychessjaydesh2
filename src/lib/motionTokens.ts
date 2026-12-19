import { useEffect, useRef, useState } from 'react';

/**
 * Shared tactile motion curves & durations for Love Chess.
 * Crisp ease-out and critically damped springs — zero bouncy cartoon overshoot.
 */
export const EASE_OUT_CRISP = [0.22, 1, 0.36, 1] as const;

export const SPRING_CRISP = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 36,
  mass: 0.9,
};

export const SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

export const DURATION_FAST = 0.16;
export const DURATION_PANEL = 0.24;
export const DURATION_REVEAL = 0.38;

/**
 * Tracks whether an element is currently inside (or near) the viewport so
 * ambient CSS / diorama animations pause automatically when off-screen.
 */
export function useViewportActive<T extends HTMLElement>(
  rootMargin = '80px 0px',
  threshold = 0.05
) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setInView(entry.isIntersecting);
        }
      },
      { rootMargin, threshold }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [rootMargin, threshold]);

  return { ref, inView };
}

/**
 * Subscribes to the user's `prefers-reduced-motion: reduce` setting.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/**
 * Tracks document visibility so ambient animations and media loops pause
 * automatically when the browser tab is hidden.
 */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => {
    if (typeof document === 'undefined') return true;
    return !document.hidden;
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      setVisible(!document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  return visible;
}

/**
 * Debounces rapidly changing filter or search strings to avoid redundant
 * list re-renders on every keystroke.
 */
export function useDebouncedValue<T>(value: T, delayMs = 200): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

