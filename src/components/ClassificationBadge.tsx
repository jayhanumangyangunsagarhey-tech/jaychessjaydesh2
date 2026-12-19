import React from 'react';
import { BookOpen, Check, Star, ThumbsUp, X } from 'lucide-react';
import { MoveClassification } from '../types/chess';
import { CLASSIFICATION_META } from '../engine/classificationMeta';

interface ClassificationBadgeProps {
  classification: MoveClassification;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const ClassificationBadge: React.FC<ClassificationBadgeProps> = ({
  classification,
  size = 'md',
  className = '',
}) => {
  const meta = CLASSIFICATION_META[classification];

  const boxSizes = {
    xs: 'w-[18px] h-[18px] rounded-full',
    sm: 'w-6 h-6 rounded-full',
    md: 'w-8 h-8 rounded-full',
    lg: 'w-10 h-10 rounded-full',
  };

  const iconSizes = {
    xs: 'w-3 h-3',
    sm: 'w-3.5 h-3.5',
    md: 'w-[18px] h-[18px]',
    lg: 'w-[22px] h-[22px]',
  };

  const singleGlyphSizes = {
    xs: 'text-[11px]',
    sm: 'text-[14px]',
    md: 'text-[19px]',
    lg: 'text-[23px]',
  };

  const doubleGlyphSizes = {
    xs: 'text-[9.5px] tracking-[-0.07em]',
    sm: 'text-[11.5px] tracking-[-0.06em]',
    md: 'text-[15px] tracking-[-0.06em]',
    lg: 'text-[18px] tracking-[-0.06em]',
  };

  const renderGlyph = () => {
    switch (classification) {
      case 'book':
        return <BookOpen className={iconSizes[size]} strokeWidth={2.7} aria-hidden="true" />;
      case 'best':
        return <Star className={`${iconSizes[size]} fill-current`} strokeWidth={2.2} aria-hidden="true" />;
      case 'excellent':
        return <ThumbsUp className={`${iconSizes[size]} fill-current`} strokeWidth={2.2} aria-hidden="true" />;
      case 'good':
        return <Check className={iconSizes[size]} strokeWidth={3.5} aria-hidden="true" />;
      case 'miss':
        return <X className={iconSizes[size]} strokeWidth={3.6} aria-hidden="true" />;
      case 'brilliant':
      case 'inaccuracy':
      case 'blunder':
        return (
          <span className={`font-display font-black leading-none ${doubleGlyphSizes[size]}`}>
            {meta.symbol}
          </span>
        );
      default:
        return (
          <span className={`font-display font-black leading-none ${singleGlyphSizes[size]}`}>
            {meta.symbol}
          </span>
        );
    }
  };

  const glowStyle =
    classification === 'brilliant'
      ? { backgroundColor: meta.color, boxShadow: '0 0 12px rgba(28, 176, 246, 0.72)' }
      : classification === 'great'
        ? { backgroundColor: meta.color, boxShadow: '0 0 10px rgba(88, 204, 2, 0.55)' }
        : { backgroundColor: meta.color };

  return (
    <span
      title={`${meta.label}: ${meta.description}`}
      className={`inline-flex items-center justify-center font-display font-black text-white shadow-sm ring-1 ring-inset ring-white/25 shrink-0 leading-none select-none ${boxSizes[size]} ${className}`}
      style={glowStyle}
    >
      {renderGlyph()}
    </span>
  );
};
