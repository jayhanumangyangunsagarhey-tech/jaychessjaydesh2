import { MoveClassification } from '../types/chess';

export interface ClassificationStyle {
  id: MoveClassification;
  label: string;
  symbol: string;
  color: string;
  textColor: string;
  bgSubtle: string;
  borderSubtle: string;
  description: string;
}

export const CLASSIFICATION_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationStyle> = {
  brilliant: {
    id: 'brilliant',
    label: 'Brilliant',
    symbol: '!!',
    color: '#1CB0F6',
    textColor: '#0E8AC7',
    bgSubtle: '#E6F7FE',
    borderSubtle: '#90DCF9',
    description: 'A daring sacrifice that maintains or improves your position.',
  },
  great: {
    id: 'great',
    label: 'Great',
    symbol: '!',
    color: '#58CC02',
    textColor: '#3E9100',
    bgSubtle: '#EEFAD9',
    borderSubtle: '#B3E87E',
    description: 'Found the only strong move in a critical position.',
  },
  best: {
    id: 'best',
    label: 'Best',
    symbol: '★',
    color: '#81B64C',
    textColor: '#5C8A30',
    bgSubtle: '#EEFAD9',
    borderSubtle: '#B3E87E',
    description: 'The engine’s top recommended move.',
  },
  excellent: {
    id: 'excellent',
    label: 'Excellent',
    symbol: '✓',
    color: '#81B64C',
    textColor: '#5C8A30',
    bgSubtle: '#F1FAD9',
    borderSubtle: '#C2E688',
    description: 'Nearly as strong as the best engine move.',
  },
  good: {
    id: 'good',
    label: 'Good',
    symbol: '✓',
    color: '#96AF8B',
    textColor: '#5A754E',
    bgSubtle: '#F1F7EE',
    borderSubtle: '#C7DFBE',
    description: 'A solid playable move with minor evaluation loss.',
  },
  book: {
    id: 'book',
    label: 'Book',
    symbol: 'Book',
    color: '#C89B6E',
    textColor: '#8B6239',
    bgSubtle: '#F9F3EC',
    borderSubtle: '#E0C7AF',
    description: 'Established opening theory.',
  },
  inaccuracy: {
    id: 'inaccuracy',
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#F7C631',
    textColor: '#B38900',
    bgSubtle: '#FFF9DF',
    borderSubtle: '#FFE37A',
    description: 'Slightly weakens your position or misses a stronger option.',
  },
  mistake: {
    id: 'mistake',
    label: 'Mistake',
    symbol: '?',
    color: '#E58F2A',
    textColor: '#B56B14',
    bgSubtle: '#FFF3E0',
    borderSubtle: '#FFCC80',
    description: 'A noticeable error that gives the opponent an advantage.',
  },
  miss: {
    id: 'miss',
    label: 'Miss',
    symbol: '×',
    color: '#EE5C4D',
    textColor: '#C23829',
    bgSubtle: '#FFF0EC',
    borderSubtle: '#FFB4A3',
    description: 'Missed a winning tactic, checkmate, or opponent blunder.',
  },
  blunder: {
    id: 'blunder',
    label: 'Blunder',
    symbol: '??',
    color: '#FF4B4B',
    textColor: '#C41C1C',
    bgSubtle: '#FFECEC',
    borderSubtle: '#FFA6A6',
    description: 'A severe mistake that dramatically worsens the position.',
  },
};

export function createEmptyClassificationCounts(): Record<MoveClassification, number> {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}
