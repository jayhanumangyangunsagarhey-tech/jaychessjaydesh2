import React from 'react';
import { Color, PieceSymbol } from 'chess.js';
import { PieceThemeId } from '../types/chess';
import { useBoardPreferences } from '../context/BoardPreferencesContext';

export const PIECE_THEMES: Record<
  PieceThemeId,
  {
    name: string;
    description: string;
    whiteFill: string;
    whiteStroke: string;
    whiteAccent: string;
    blackFill: string;
    blackStroke: string;
    blackAccent: string;
    strokeWidth: number;
    flat?: boolean;
  }
> = {
  ranch: {
    name: 'Ranch Figurines',
    description: 'Cobalt blue & crimson painted tabletop miniatures',
    whiteFill: '#2E70E8',
    whiteStroke: '#142E66',
    whiteAccent: '#F8D46B',
    blackFill: '#DC342A',
    blackStroke: '#5E1310',
    blackAccent: '#FDE68A',
    strokeWidth: 1.5,
  },
  classic: {
    name: 'Staunton',
    description: 'Traditional ivory & ebony tournament pieces',
    whiteFill: '#FCFBF7',
    whiteStroke: '#1C1A17',
    whiteAccent: '#1C1A17',
    blackFill: '#1E1C19',
    blackStroke: '#11100E',
    blackAccent: '#EAE6DC',
    strokeWidth: 1.65,
  },
  wood: {
    name: 'Boxwood',
    description: 'Warm maple & rosewood club set',
    whiteFill: '#F4DFBA',
    whiteStroke: '#52341A',
    whiteAccent: '#6B4423',
    blackFill: '#5C331A',
    blackStroke: '#2E1608',
    blackAccent: '#E7C89E',
    strokeWidth: 1.65,
  },
  neo: {
    name: 'Neo Slate',
    description: 'High-contrast pearl & midnight steel',
    whiteFill: '#F8FAFC',
    whiteStroke: '#0F172A',
    whiteAccent: '#334155',
    blackFill: '#1E293B',
    blackStroke: '#020617',
    blackAccent: '#CBD5E1',
    strokeWidth: 1.85,
  },
  minimal: {
    name: 'Bold Flat',
    description: 'Clean high-visibility blitz outlines',
    whiteFill: '#FFFFFF',
    whiteStroke: '#0F172A',
    whiteAccent: '#0F172A',
    blackFill: '#111827',
    blackStroke: '#000000',
    blackAccent: '#F8FAFC',
    strokeWidth: 2.0,
    flat: true,
  },
};

const RanchFigurinePiece: React.FC<{
  type: PieceSymbol;
  color: Color;
  className: string;
}> = React.memo(({ type, color, className }) => {
  const isBlue = color === 'w';
  const colorKey = isBlue ? 'w' : 'b';

  const bodyId = `rf-${colorKey}-body`;
  const hatId = `rf-${colorKey}-hat`;
  const baseId = `rf-${colorKey}-base`;
  const goldId = `rf-${colorKey}-gold`;

  const outline = isBlue ? '#112A5C' : '#5B110D';
  const bodyTop = isBlue ? '#4E94FF' : '#FF5A4E';
  const bodyMid = isBlue ? '#2765D9' : '#D93127';
  const bodyDark = isBlue ? '#173E91' : '#961A14';
  const hatTop = isBlue ? '#3B78E7' : '#EA4335';
  const hatDark = isBlue ? '#1B449C' : '#9E1E16';
  const scarf = isBlue ? '#F6D365' : '#FFE08A';
  const coatHighlight = isBlue ? '#93C5FD' : '#FCA5A5';
  const faceTone = isBlue ? '#F5D6BA' : '#F6DCC4';
  const baseRim = isBlue ? '#1E4DB7' : '#B3241B';
  const baseTop = isBlue ? '#639BFF' : '#F0594E';
  const horseCoat = isBlue ? '#E8E3D9' : '#FFF9F0';
  const horseShadow = isBlue ? '#C2B9AA' : '#DECFC0';
  const horseMane = isBlue ? '#5C4033' : '#3E2723';

  return (
    <svg
      viewBox="0 0 60 66"
      className={`${className} overflow-visible`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bodyId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={bodyTop} />
          <stop offset="52%" stopColor={bodyMid} />
          <stop offset="100%" stopColor={bodyDark} />
        </linearGradient>
        <linearGradient id={hatId} x1="0%" y1="0%" x2="100%" y2="85%">
          <stop offset="0%" stopColor={hatTop} />
          <stop offset="100%" stopColor={hatDark} />
        </linearGradient>
        <linearGradient id={baseId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={bodyDark} />
          <stop offset="35%" stopColor={baseTop} />
          <stop offset="70%" stopColor={baseRim} />
          <stop offset="100%" stopColor={outline} />
        </linearGradient>
        <linearGradient id={goldId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFF0A6" />
          <stop offset="55%" stopColor="#F4BE37" />
          <stop offset="100%" stopColor="#B97B12" />
        </linearGradient>
      </defs>

      {/* Ground contact shadow beneath figurine pedestal */}
      <ellipse cx="30" cy="60.5" rx="20.5" ry="5" fill="rgba(28,18,10,0.34)" />

      {/* 3D sculpted miniature pedestal disc */}
      <path
        d="M 11,53 L 11,57.5 C 11,61.2 19.5,63.2 30,63.2 C 40.5,63.2 49,61.2 49,57.5 L 49,53 Z"
        fill={`url(#${baseId})`}
        stroke={outline}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <ellipse
        cx="30"
        cy="53"
        rx="19"
        ry="5.4"
        fill={baseTop}
        stroke={outline}
        strokeWidth="2"
      />
      <ellipse
        cx="30"
        cy="52.4"
        rx="14.2"
        ry="3.1"
        fill={isBlue ? '#D9E8FF' : '#FFE4E1'}
        opacity="0.45"
      />

      {type === 'p' && (
        <g stroke={outline} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Coat torso */}
          <path d="M 18,52 C 17.5,42 20,33 23.5,29 L 36.5,29 C 40,33 42.5,42 42,52 Z" fill={`url(#${bodyId})`} />
          {/* Bandana / scarf */}
          <path d="M 22.5,31 Q 30,37 37.5,31 L 34,37.5 L 30,34 L 26,37.5 Z" fill={scarf} strokeWidth="1.6" />
          {/* Belt */}
          <path d="M 19.5,45.5 Q 30,48 40.5,45.5" fill="none" stroke="#5A3921" strokeWidth="3.2" />
          <rect x="27.2" y="43.8" width="5.6" height="4.2" rx="1" fill={`url(#${goldId})`} strokeWidth="1.4" />
          {/* Head */}
          <circle cx="30" cy="24.2" r="7.5" fill={faceTone} />
          {/* Cute figurine eyes */}
          <circle cx="27.4" cy="24.5" r="1" fill="#1F2937" stroke="none" />
          <circle cx="32.6" cy="24.5" r="1" fill="#1F2937" stroke="none" />
          {/* Cowboy hat brim & crown */}
          <ellipse cx="30" cy="18.2" rx="14.5" ry="4" fill={`url(#${hatId})`} />
          <path d="M 20.5,17.5 C 21,9.5 26,8.5 30,10.5 C 34,8.5 39,9.5 39.5,17.5 Z" fill={`url(#${hatId})`} />
          <path d="M 20.8,16.5 Q 30,18.8 39.2,16.5" fill="none" stroke={`url(#${goldId})`} strokeWidth="2.6" />
          {/* Sunlit highlight */}
          <path d="M 21.5,37 Q 20.8,42 21,49" fill="none" stroke={coatHighlight} strokeWidth="1.6" opacity="0.7" />
        </g>
      )}

      {type === 'r' && (
        <g stroke={outline} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Fortified ranch tower base */}
          <path d="M 16,52 L 19,25 L 41,25 L 44,52 Z" fill={`url(#${bodyId})`} />
          {/* Masonry/wood horizontal bands */}
          <path d="M 17.5,43 L 42.5,43" fill="none" stroke={scarf} strokeWidth="2.5" opacity="0.9" />
          <path d="M 18.6,34 L 41.4,34" fill="none" stroke={outline} strokeWidth="1.5" opacity="0.45" />
          {/* Arched fort doorway */}
          <path d="M 25.5,52 L 25.5,44.5 C 25.5,41 34.5,41 34.5,44.5 L 34.5,52 Z" fill="#5C3B22" strokeWidth="1.6" />
          {/* Battlement collar & crown */}
          <path d="M 14.5,25 L 14.5,13 L 21,13 L 21,17.5 L 26.5,17.5 L 26.5,12 L 33.5,12 L 33.5,17.5 L 39,17.5 L 39,13 L 45.5,13 L 45.5,25 Z" fill={`url(#${hatId})`} />
          <rect x="16" y="21.5" width="28" height="3.2" rx="1" fill={`url(#${goldId})`} strokeWidth="1.3" />
          {/* Highlight */}
          <path d="M 21.5,29 L 20,49" fill="none" stroke={coatHighlight} strokeWidth="2" opacity="0.65" />
        </g>
      )}

      {type === 'n' && (
        <g stroke={outline} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Painted saddle pedestal neck */}
          <path
            d="M 18.5,52 C 18,41 21,34 25,30 L 17.5,33 C 14,34 11.5,30.5 13,26 C 14.5,21.5 21,16.5 25,13 L 24,8 L 28.5,11.5 C 30.5,8.5 32.5,8.5 34.5,11.5 C 42,14.5 45,25 43.5,52 Z"
            fill={horseCoat}
          />
          {/* Shaded belly/chest armor */}
          <path
            d="M 28,52 C 28.5,40 31,32 36,24 L 42.5,26 C 43.5,34 43.5,43 43.5,52 Z"
            fill={horseShadow}
            stroke="none"
          />
          {/* Painted team saddle blanket/chest guard */}
          <path
            d="M 22,52 C 22,42 26,35 33,33 L 43,36 L 43.5,52 Z"
            fill={`url(#${bodyId})`}
          />
          {/* Mane crest */}
          <path
            d="M 33,11 C 41,14 45.5,23 44,35 L 38.5,34 C 40,25 38,18 32,14 Z"
            fill={horseMane}
          />
          {/* Cute cowboy/ranch bandana + bridle */}
          <path d="M 15.5,27.5 L 25.5,25" fill="none" stroke={`url(#${bodyId})`} strokeWidth="2.8" />
          <path d="M 24.5,32 Q 33,36 42.5,35" fill="none" stroke={`url(#${goldId})`} strokeWidth="2.6" />
          {/* Little painted cowboy hat perched on pony! */}
          <ellipse cx="29.5" cy="12" rx="10" ry="2.7" fill={`url(#${hatId})`} />
          <path d="M 23.5,11.5 C 24,6.5 27.5,6.2 29.5,7.4 C 31.5,6.2 35,6.5 35.5,11.5 Z" fill={`url(#${hatId})`} />
          {/* Eye & nostril */}
          <circle cx="24" cy="20.5" r="1.45" fill="#1F2937" stroke="none" />
          <circle cx="15.5" cy="29.5" r="1.05" fill="#5C4033" stroke="none" />
        </g>
      )}

      {type === 'b' && (
        <g stroke={outline} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Long coat / poncho */}
          <path d="M 16.5,52 C 16.5,38 20.5,29 24.5,24 L 35.5,24 C 39.5,29 43.5,38 43.5,52 Z" fill={`url(#${bodyId})`} />
          {/* Gold diagonal sash */}
          <path d="M 23,29 L 38.5,47" fill="none" stroke={`url(#${goldId})`} strokeWidth="3.6" />
          {/* Collar */}
          <path d="M 23,26 Q 30,31 37,26" fill="none" stroke={scarf} strokeWidth="2.8" />
          {/* Head */}
          <circle cx="30" cy="20.5" r="6.5" fill={faceTone} />
          <circle cx="27.8" cy="20.8" r="0.9" fill="#1F2937" stroke="none" />
          <circle cx="32.2" cy="20.8" r="0.9" fill="#1F2937" stroke="none" />
          {/* Tall pointed bishop/ranger mitre hat */}
          <path d="M 18.5,17.5 C 19,10 24.5,6 30,4.5 C 35.5,6 41,10 41.5,17.5 Z" fill={`url(#${hatId})`} />
          <ellipse cx="30" cy="17.2" rx="12.5" ry="3.2" fill={`url(#${hatId})`} />
          {/* Golden cross emblem on mitre */}
          <path d="M 30,8.2 L 30,14.5 M 27.2,11 L 32.8,11" fill="none" stroke={`url(#${goldId})`} strokeWidth="2.1" />
          {/* Highlight */}
          <path d="M 20.5,34 Q 19.5,41 20,49" fill="none" stroke={coatHighlight} strokeWidth="1.8" opacity="0.65" />
        </g>
      )}

      {type === 'q' && (
        <g stroke={outline} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Flowing royal ranch gown/coat */}
          <path d="M 14.5,52 C 15.5,37 19.5,28 24,23.5 L 36,23.5 C 40.5,28 44.5,37 45.5,52 Z" fill={`url(#${bodyId})`} />
          {/* Gold center trim & sash */}
          <path d="M 26,27 L 23.5,52 L 36.5,52 L 34,27 Z" fill={isBlue ? '#1B449C' : '#9E1E16'} strokeWidth="1.5" />
          <path d="M 18.5,41.5 Q 30,45 41.5,41.5" fill="none" stroke={`url(#${goldId})`} strokeWidth="3.1" />
          {/* Head */}
          <circle cx="30" cy="20" r="6.8" fill={faceTone} />
          <circle cx="27.5" cy="20.4" r="0.95" fill="#1F2937" stroke="none" />
          <circle cx="32.5" cy="20.4" r="0.95" fill="#1F2937" stroke="none" />
          {/* 5-point sparkling gold crown */}
          <path
            d="M 19.5,15.5 L 17.5,7 L 23.5,11.5 L 26.5,4.8 L 30,10.5 L 33.5,4.8 L 36.5,11.5 L 42.5,7 L 40.5,15.5 Z"
            fill={`url(#${goldId})`}
            strokeWidth="1.7"
          />
          <circle cx="17.5" cy="6.6" r="1.7" fill="#FFF7D1" strokeWidth="1.3" />
          <circle cx="26.5" cy="4.4" r="1.7" fill="#FFF7D1" strokeWidth="1.3" />
          <circle cx="33.5" cy="4.4" r="1.7" fill="#FFF7D1" strokeWidth="1.3" />
          <circle cx="42.5" cy="6.6" r="1.7" fill="#FFF7D1" strokeWidth="1.3" />
          {/* Hat band highlight */}
          <path d="M 18.2,35 Q 17.6,42 18,49" fill="none" stroke={coatHighlight} strokeWidth="1.8" opacity="0.7" />
        </g>
      )}

      {type === 'k' && (
        <g stroke={outline} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Tall Sheriff King royal coat */}
          <path d="M 14,52 C 14.5,36 18.5,27 23,22.5 L 37,22.5 C 41.5,27 45.5,36 46,52 Z" fill={`url(#${bodyId})`} />
          {/* Royal cape lapels */}
          <path d="M 24.5,24 L 30,36 L 35.5,24" fill={scarf} strokeWidth="1.6" />
          {/* Gold sheriff belt & star buckle */}
          <path d="M 16.5,42 Q 30,45.5 43.5,42" fill="none" stroke="#5A3921" strokeWidth="3.6" />
          <rect x="26.3" y="40.2" width="7.4" height="5" rx="1.2" fill={`url(#${goldId})`} strokeWidth="1.4" />
          {/* Gold shoulder epaulets */}
          <ellipse cx="20.5" cy="27.5" rx="4.2" ry="2.4" fill={`url(#${goldId})`} strokeWidth="1.4" />
          <ellipse cx="39.5" cy="27.5" rx="4.2" ry="2.4" fill={`url(#${goldId})`} strokeWidth="1.4" />
          {/* Head */}
          <circle cx="30" cy="19.5" r="7.2" fill={faceTone} />
          <circle cx="27.5" cy="19.5" r="1" fill="#1F2937" stroke="none" />
          <circle cx="32.5" cy="19.5" r="1" fill="#1F2937" stroke="none" />
          {/* Bold Sheriff crown cowboy hat */}
          <ellipse cx="30" cy="14" rx="15.5" ry="4" fill={`url(#${hatId})`} />
          <path d="M 20,13.5 C 20.5,6.2 25.5,5.5 30,7.2 C 34.5,5.5 39.5,6.2 40,13.5 Z" fill={`url(#${hatId})`} />
          <path d="M 20.5,12.5 Q 30,14.8 39.5,12.5" fill="none" stroke={`url(#${goldId})`} strokeWidth="2.8" />
          {/* King cross finial atop hat */}
          <path d="M 30,7 L 30,1.6 M 26.8,4 L 33.2,4" fill="none" stroke={`url(#${goldId})`} strokeWidth="2.5" />
          {/* Highlight */}
          <path d="M 18.2,33 Q 17.5,41 18,49" fill="none" stroke={coatHighlight} strokeWidth="2" opacity="0.7" />
        </g>
      )}
    </svg>
  );
});

interface ChessPieceProps {
  type: PieceSymbol;
  color: Color;
  theme?: PieceThemeId;
  className?: string;
}

export const ChessPiece: React.FC<ChessPieceProps> = React.memo(({
  type,
  color,
  theme,
  className = 'w-full h-full',
}) => {
  const { pieceTheme } = useBoardPreferences();
  const resolvedThemeId = theme ?? pieceTheme;
  if (resolvedThemeId === 'ranch') {
    return <RanchFigurinePiece type={type} color={color} className={className} />;
  }

  const activeTheme = PIECE_THEMES[resolvedThemeId] ?? PIECE_THEMES.classic;

  const isWhite = color === 'w';
  const fill = isWhite ? activeTheme.whiteFill : activeTheme.blackFill;
  const stroke = isWhite ? activeTheme.whiteStroke : activeTheme.blackStroke;
  const innerStroke = isWhite ? activeTheme.whiteAccent : activeTheme.blackAccent;
  const sw = activeTheme.strokeWidth;
  const svgClass = className;

  switch (type) {
    case 'p':
      return (
        <svg viewBox="0 0 45 45" className={svgClass} aria-hidden="true">
          <path
            d="M 22.5,9 C 19.5,9 17.5,11.5 17.5,14 C 17.5,15.8 18.5,17.3 19.9,18.1 C 17.2,19.3 15.5,22 15.5,25 C 15.5,27.1 16.5,28.9 18,30.1 C 15.2,31.3 12,34 12,38.5 L 33,38.5 C 33,34 29.8,31.3 27,30.1 C 28.5,28.9 29.5,27.1 29.5,25 C 29.5,22 27.8,19.3 25.1,18.1 C 26.5,17.3 27.5,15.8 27.5,14 C 27.5,11.5 25.5,9 22.5,9 z"
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {!isWhite && !activeTheme.flat && (
            <path
              d="M 14.5,35.5 L 30.5,35.5"
              stroke={innerStroke}
              strokeWidth="1"
              strokeLinecap="round"
              opacity="0.45"
            />
          )}
        </svg>
      );

    case 'r':
      return (
        <svg viewBox="0 0 45 45" className={svgClass} aria-hidden="true">
          <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
            <path d="M 9,39 L 36,39 L 36,36 L 9,36 L 9,39 z" />
            <path d="M 12,36 L 12,32 L 33,32 L 33,36 L 12,36 z" />
            <path d="M 11,14 L 11,9 L 15,9 L 15,11 L 20,11 L 20,9 L 25,9 L 25,11 L 30,11 L 30,9 L 34,9 L 34,14" />
            <path d="M 34,14 L 31,17 L 14,17 L 11,14" />
            <path d="M 31,17 L 31,29.5 L 14,29.5 L 14,17" />
            <path d="M 31,29.5 L 32.5,32 L 12.5,32 L 14,29.5" />
            <path d="M 11,14 L 34,14" fill="none" />
          </g>
          {!isWhite && !activeTheme.flat && (
            <g stroke={innerStroke} strokeWidth="1" fill="none" opacity="0.55">
              <path d="M 12,35.5 L 33,35.5" />
              <path d="M 13,31.5 L 32,31.5" />
              <path d="M 14,29.5 L 31,29.5" />
              <path d="M 14,16.5 L 31,16.5" />
              <path d="M 11,14 L 34,14" />
            </g>
          )}
        </svg>
      );

    case 'n':
      return (
        <svg viewBox="0 0 45 45" className={svgClass} aria-hidden="true">
          <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
            <path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" />
            <path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" />
            <circle cx="15" cy="15.5" r="0.9" fill={innerStroke} stroke={innerStroke} />
            <path
              d="M 9.5,25.5 A 0.5,0.5 0 1,1 8.5,25.5 A 0.5,0.5 0 1,1 9.5,25.5 z"
              fill={innerStroke}
              stroke={innerStroke}
            />
            {!isWhite && !activeTheme.flat && (
              <path
                d="M 24.55,10.4 L 24.1,11.85 L 24.6,12 C 27.75,13 30.25,14.49 32.5,18.75 C 34.75,23.01 35.75,29.06 35.25,39 L 35.2,39.5 L 37.45,39.5 L 37.5,39 C 38,28.94 36.62,22.15 34.25,17.66 C 31.88,13.17 28.46,11.02 25.06,10.5 L 24.55,10.4 z"
                fill={innerStroke}
                stroke="none"
                opacity="0.35"
              />
            )}
          </g>
        </svg>
      );

    case 'b':
      return (
        <svg viewBox="0 0 45 45" className={svgClass} aria-hidden="true">
          <g fill={fill} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
            <path d="M 9,36 C 12.39,35.03 19.11,36.43 22.5,34 C 25.89,36.43 32.61,35.03 36,36 C 36,36 37.65,36.54 39,38 C 38.32,38.97 37.35,38.99 36,38.5 C 32.61,37.53 25.89,38.96 22.5,37.5 C 19.11,38.96 12.39,37.53 9,38.5 C 7.646,38.99 6.677,38.97 6,38 C 7.354,36.06 9,36 9,36 z" />
            <path d="M 15,32 C 17.5,34.5 27.5,34.5 30,32 C 30.5,30.5 30,30 30,30 C 30,27.5 27.5,26 27.5,26 C 33,24.5 33.5,14.5 22.5,10.5 C 11.5,14.5 12,24.5 17.5,26 C 17.5,26 15,27.5 15,30 C 15,30 14.5,30.5 15,32 z" />
            <circle cx="22.5" cy="8" r="2.5" />
            <path
              d="M 17.5,26 L 27.5,26 M 15,30 L 30,30 M 22.5,15.5 L 22.5,20.5 M 20,18 L 25,18"
              stroke={innerStroke}
              fill="none"
              strokeWidth={isWhite ? '1.5' : '1.4'}
            />
          </g>
        </svg>
      );

    case 'q':
      return (
        <svg viewBox="0 0 45 45" className={svgClass} aria-hidden="true">
          <g fill={fill} stroke={stroke} strokeWidth={sw - 0.1} strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6" cy="12" r="2.25" />
            <circle cx="14" cy="9" r="2.25" />
            <circle cx="22.5" cy="8" r="2.25" />
            <circle cx="31" cy="9" r="2.25" />
            <circle cx="39" cy="12" r="2.25" />
            <path d="M 9,26 C 17.5,24.5 30,24.5 36,26 L 38.5,13.5 L 31,25 L 30.7,10.9 L 25.5,24.5 L 22.5,10 L 19.5,24.5 L 14.3,10.9 L 14,25 L 6.5,13.5 L 9,26 z" />
            <path d="M 9,26 C 9,28 10.5,28 11.5,30 C 12.5,31.5 12.5,31 12,33.5 C 10.5,34.5 10.5,36 10.5,36 C 9,37.5 11,38.5 11,38.5 C 17.5,39.5 27.5,39.5 34,38.5 C 34,38.5 35.5,37.5 34,36 C 34,36 34.5,34.5 33,33.5 C 32.5,31 32.5,31.5 33.5,30 C 34.5,28 36,28 36,26 C 27.5,24.5 17.5,24.5 9,26 z" />
            {!activeTheme.flat && (
              <>
                <path d="M 11.5,30 C 15,29 30,29 33.5,30" fill="none" stroke={innerStroke} />
                <path d="M 12,33.5 C 18,32.5 27,32.5 33,33.5" fill="none" stroke={innerStroke} />
              </>
            )}
          </g>
        </svg>
      );

    case 'k':
      return (
        <svg viewBox="0 0 45 45" className={svgClass} aria-hidden="true">
          <g fill="none" stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M 22.5,25 C 22.5,25 27,17.5 25.5,14.5 C 25.5,14.5 24.5,12 22.5,12 C 20.5,12 19.5,14.5 19.5,14.5 C 18,17.5 22.5,25 22.5,25"
              fill={fill}
            />
            <path
              d="M 11.5,37 C 17,40.5 27,40.5 32.5,37 L 32.5,30 C 32.5,30 41.5,25.5 38.5,19.5 C 34.5,13 25,16 22.5,23.5 L 22.5,27 L 22.5,23.5 C 19,16 9.5,13 6.5,19.5 C 3.5,25.5 11.5,29.5 11.5,29.5 L 11.5,37 z"
              fill={fill}
            />

            {!activeTheme.flat && (
              <>
                <path d="M 11.5,30 C 17,27 27,27 32.5,30" stroke={innerStroke} />
                <path d="M 11.5,33.5 C 17,30.5 27,30.5 32.5,33.5" stroke={innerStroke} />
                <path d="M 11.5,37 C 17,34 27,34 32.5,37" stroke={innerStroke} />
              </>
            )}

            {!isWhite ? (
              <g strokeLinecap="round" strokeLinejoin="round">
                <path d="M 22.5,12.5 L 22.5,5.5" stroke={innerStroke} strokeWidth="3.4" opacity="0.9" />
                <path d="M 19.5,8 L 25.5,8" stroke={innerStroke} strokeWidth="3.4" opacity="0.9" />
                <path d="M 22.5,12.5 L 22.5,5.5" stroke={stroke} strokeWidth="2.2" />
                <path d="M 19.5,8 L 25.5,8" stroke={stroke} strokeWidth="2.2" />
              </g>
            ) : (
              <g stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M 22.5,12 L 22.5,5.8" />
                <path d="M 19.8,8 L 25.2,8" />
              </g>
            )}
          </g>
        </svg>
      );
  }
});
