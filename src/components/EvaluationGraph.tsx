import React, { useMemo, useState } from 'react';
import { AnalyzedMove } from '../types/chess';
import { CLASSIFICATION_META } from '../engine/classificationMeta';
import { evalToWhiteWinPct, formatEvalScore } from '../engine/moveClassifier';

interface EvaluationGraphProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

const GRAPH_WIDTH = 480;
const GRAPH_HEIGHT = 84;

export const EvaluationGraph: React.FC<EvaluationGraphProps> = React.memo(({
  moves,
  currentPly,
  onSelectPly,
}) => {
  const [hoverPly, setHoverPly] = useState<number | null>(null);

  const { points, totalPoints, areaPath, linePath, criticalDots } = useMemo(() => {
    const total = moves.length + 1;
    const getX = (ply: number) => (ply / Math.max(1, total - 1)) * GRAPH_WIDTH;
    const getY = (winWhite: number) => GRAPH_HEIGHT - (winWhite / 100) * GRAPH_HEIGHT;

    const pts = [
      { ply: 0, winWhite: 50, move: null as AnalyzedMove | null },
      ...moves.map((m) => ({
        ply: m.ply,
        winWhite: evalToWhiteWinPct(m.evalAfter.cp, m.evalAfter.mate),
        move: m,
      })),
    ];

    const area = [
      `M 0 ${GRAPH_HEIGHT}`,
      ...pts.map((p) => `L ${getX(p.ply).toFixed(1)} ${getY(p.winWhite).toFixed(1)}`),
      `L ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`,
      'Z',
    ].join(' ');

    const line = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(p.ply).toFixed(1)} ${getY(p.winWhite).toFixed(1)}`)
      .join(' ');

    const dots = pts
      .filter((p) => {
        if (!p.move) return false;
        const cls = p.move.classification;
        return cls === 'brilliant' || cls === 'great' || cls === 'miss' || cls === 'blunder';
      })
      .map((p) => ({
        key: `dot-${p.ply}`,
        cx: getX(p.ply),
        cy: getY(p.winWhite),
        color: CLASSIFICATION_META[p.move!.classification].color,
      }));

    return { points: pts, totalPoints: total, areaPath: area, linePath: line, criticalDots: dots };
  }, [moves]);

  if (moves.length === 0) {
    return (
      <div className="h-[74px] w-full rounded-2xl bg-[#F7F8FA] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#2B3E4A] flex items-center justify-center text-xs font-semibold text-[#777777] dark:text-[#94A3B8] shrink-0">
        Analyzing advantage graph...
      </div>
    );
  }

  const currentX = (currentPly / Math.max(1, totalPoints - 1)) * GRAPH_WIDTH;
  const hoveredPoint = hoverPly !== null ? points[hoverPly] : null;
  const activePoint = points[currentPly] ?? points[0];

  return (
    <div className="relative w-full bg-white dark:bg-[#131F24] rounded-2xl border-2 border-[#E5E5E5] dark:border-[#2B3E4A] overflow-hidden shrink-0">
      <div className="flex items-center justify-between px-3.5 pt-1.5 pb-1 text-[11px] text-[#777777] dark:text-[#94A3B8]">
        <span className="font-display font-bold text-[#3C3C3C] dark:text-[#F1F5F9]">Advantage Graph</span>
        <span className="font-mono font-semibold tabular-nums">
          {hoveredPoint && hoveredPoint.move
            ? `${hoveredPoint.move.moveNumber}${hoveredPoint.move.color === 'w' ? '.' : '...'} ${hoveredPoint.move.san} · ${formatEvalScore(hoveredPoint.move.evalAfter.cp, hoveredPoint.move.evalAfter.mate)}`
            : activePoint?.move
              ? `${activePoint.move.moveNumber}${activePoint.move.color === 'w' ? '.' : '...'} ${activePoint.move.san} · ${formatEvalScore(activePoint.move.evalAfter.cp, activePoint.move.evalAfter.mate)}`
              : 'Start · 0.0'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
        className="w-full h-16 cursor-pointer block"
        preserveAspectRatio="none"
        onMouseLeave={() => setHoverPly(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          const nearestPly = Math.round(relX * (totalPoints - 1));
          setHoverPly((prev) => (prev === nearestPly ? prev : nearestPly));
        }}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          const nearestPly = Math.round(relX * (totalPoints - 1));
          onSelectPly(nearestPly);
        }}
      >
        <rect x="0" y="0" width={GRAPH_WIDTH} height={GRAPH_HEIGHT} fill="#2B3E4A" />
        <path d={areaPath} fill="#F7F8FA" />
        <line x1="0" y1={GRAPH_HEIGHT / 2} x2={GRAPH_WIDTH} y2={GRAPH_HEIGHT / 2} stroke="#58CC02" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.6" />
        <path d={linePath} fill="none" stroke="#94A3B8" strokeWidth="1.6" />

        <line
          x1={currentX}
          y1="0"
          x2={currentX}
          y2={GRAPH_HEIGHT}
          stroke="#58CC02"
          strokeWidth="2.5"
        />

        {criticalDots.map((dot) => (
          <circle
            key={dot.key}
            cx={dot.cx}
            cy={dot.cy}
            r="4.2"
            fill={dot.color}
            stroke="#FFFFFF"
            strokeWidth="1.4"
          />
        ))}
      </svg>
    </div>
  );
});
