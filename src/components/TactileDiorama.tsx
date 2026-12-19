import React, { useCallback, useRef, useState } from 'react';
import {
  usePageVisible,
  usePrefersReducedMotion,
  useViewportActive,
} from '../lib/motionTokens';

interface TactileDioramaProps {
  children: React.ReactNode;
  className?: string;
  /** Maximum tilt angle in degrees (recommended 1.5 - 3). Default 2.2deg. */
  maxTiltDeg?: number;
  /** Vertical hover lift in px (GPU translate3d). Default 4px. */
  liftPx?: number;
  /** Enable ultra-slow ambient miniature float while visible in viewport. */
  ambientFloat?: boolean;
  /** Optional slower phase delay string (e.g. "0s", "1.4s") for sibling cards. */
  ambientDelay?: string;
  /** Render a slightly deeper shadow expansion pseudo-layer on hover. */
  elevatedShadow?: boolean;
  /** Click handler if the diorama wrapper itself acts as a surface. */
  onClick?: () => void;
  /** Custom wrapper element id */
  id?: string;
}

/**
 * GPU-accelerated tactile 3D/clay miniature wrapper:
 * - Subtle pointer-tracked micro-tilt (1.5–3deg) & lift via transform: translate3d/rotateX/rotateY
 * - Compositor-only soft shadow expansion (opacity fade on shadow layer)
 * - Ultra-slow optional idle float, automatically paused outside the viewport
 * - Zero live WebGL contexts; strictly respects prefers-reduced-motion
 */
export const TactileDiorama: React.FC<TactileDioramaProps> = ({
  children,
  className = '',
  maxTiltDeg = 2.2,
  liftPx = 4,
  ambientFloat = false,
  ambientDelay,
  elevatedShadow = true,
  id,
}) => {
  const { ref: viewportRef, inView } = useViewportActive<HTMLDivElement>();
  const reducedMotion = usePrefersReducedMotion();
  const pageVisible = usePageVisible();
  const frameRef = useRef<number | null>(null);
  const rectCacheRef = useRef<DOMRect | null>(null);
  const [hovered, setHovered] = useState(false);

  const applyTransform = useCallback(
    (rx: number, ry: number, lift: number, scale: number) => {
      const node = viewportRef.current;
      if (!node || reducedMotion) return;
      node.style.transform = `perspective(960px) translate3d(0, ${-lift}px, 0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
    },
    [reducedMotion, viewportRef]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (reducedMotion || e.pointerType === 'touch') return;
      const node = viewportRef.current;
      if (!node) return;
      const rect = rectCacheRef.current || node.getBoundingClientRect();
      rectCacheRef.current = rect;
      if (!rect.width || !rect.height) return;
      const px = (e.clientX - rect.left) / rect.width - 0.5;
      const py = (e.clientY - rect.top) / rect.height - 0.5;

      const targetRy = Math.max(-maxTiltDeg, Math.min(maxTiltDeg, px * maxTiltDeg * 2));
      const targetRx = Math.max(-maxTiltDeg, Math.min(maxTiltDeg, -py * maxTiltDeg * 2));

      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
      frameRef.current = requestAnimationFrame(() => {
        applyTransform(targetRx, targetRy, liftPx, 1.008);
      });
    },
    [applyTransform, liftPx, maxTiltDeg, reducedMotion, viewportRef]
  );

  const handlePointerEnter = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'touch') return;
      if (viewportRef.current) {
        rectCacheRef.current = viewportRef.current.getBoundingClientRect();
      }
      setHovered(true);
      if (!reducedMotion) {
        applyTransform(0, 0, liftPx, 1.006);
      }
    },
    [applyTransform, liftPx, reducedMotion, viewportRef]
  );

  const handlePointerLeave = useCallback(() => {
    setHovered(false);
    rectCacheRef.current = null;
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    const node = viewportRef.current;
    if (node) {
      node.style.transform = '';
    }
  }, [viewportRef]);

  return (
    <div
      id={id}
      ref={viewportRef}
      data-in-view={inView && pageVisible ? 'true' : 'false'}
      data-hovered={hovered ? 'true' : 'false'}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        animationDelay: ambientFloat && ambientDelay ? ambientDelay : undefined,
      }}
      className={`tactile-diorama ${
        ambientFloat && !hovered && !reducedMotion && pageVisible ? 'tactile-diorama-idle' : ''
      } ${elevatedShadow ? 'tactile-diorama-shadow' : ''} ${className}`}
    >
      {children}
    </div>
  );
};

interface DioramaMediaProps {
  src: string;
  alt: string;
  /** Optional pre-rendered WebM/MP4 looping asset to play when in viewport (zero WebGL). */
  videoSrc?: string;
  className?: string;
  imgClassName?: string;
}

/**
 * Asset-budget-friendly diorama media slot:
 * Prefers pre-rendered MP4/WebM loops with poster frame when provided,
 * automatically pausing playback when outside the viewport or under reduced motion.
 */
export const DioramaMedia: React.FC<DioramaMediaProps> = ({
  src,
  alt,
  videoSrc,
  className = '',
  imgClassName = 'w-full h-full object-cover',
}) => {
  const { ref, inView } = useViewportActive<HTMLDivElement>();
  const reducedMotion = usePrefersReducedMotion();
  const pageVisible = usePageVisible();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  React.useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (inView && pageVisible && !reducedMotion) {
      vid.play().catch(() => {
        // Ignore autoplay rejections gracefully; poster frame remains visible.
      });
    } else {
      vid.pause();
    }
  }, [inView, pageVisible, reducedMotion]);

  return (
    <div ref={ref} data-in-view={inView && pageVisible ? 'true' : 'false'} className={className}>
      {videoSrc && !reducedMotion ? (
        <video
          ref={videoRef}
          src={videoSrc}
          poster={src}
          muted
          loop
          playsInline
          preload="none"
          aria-label={alt}
          className={imgClassName}
        />
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={imgClassName}
          draggable={false}
        />
      )}
    </div>
  );
};
