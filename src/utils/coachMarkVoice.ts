import { isKokoroReady, playKokoro, stopKokoro } from './kokoroVoice';
// Coach Mark voice-line synthesis using Web Speech API
// Tuned for a calm, intelligent, slightly deep male coaching tone

const PIECE_WORDS: Record<string, string> = {
  K: 'King',
  Q: 'Queen',
  R: 'Rook',
  B: 'Bishop',
  N: 'Knight',
};

export function sanToSpoken(san: string): string {
  if (!san) return '';
  let clean = san.replace(/[!?]+/g, '').trim();

  if (clean.startsWith('O-O-O')) {
    return clean.includes('#')
      ? 'castling queenside with checkmate'
      : clean.includes('+')
        ? 'castling queenside with check'
        : 'castling queenside';
  }
  if (clean.startsWith('O-O')) {
    return clean.includes('#')
      ? 'castling kingside with checkmate'
      : clean.includes('+')
        ? 'castling kingside with check'
        : 'castling kingside';
  }

  let suffix = '';
  if (clean.endsWith('#')) {
    suffix = ', checkmate';
    clean = clean.slice(0, -1);
  } else if (clean.endsWith('+')) {
    suffix = ', check';
    clean = clean.slice(0, -1);
  }

  let promo = '';
  const promoMatch = clean.match(/=([QRBN])$/);
  if (promoMatch) {
    promo = ` promoting to a ${PIECE_WORDS[promoMatch[1]] || promoMatch[1]}`;
    clean = clean.replace(/=[QRBN]$/, '');
  }

  clean = clean.replace('x', ' takes ');

  const first = clean[0];
  if (PIECE_WORDS[first]) {
    clean = `${PIECE_WORDS[first]} ${clean.slice(1)}`;
  }

  clean = clean.replace(/([a-h])([1-8])\b/g, '$1 $2');

  return `${clean.replace(/\s+/g, ' ').trim()}${promo}${suffix}`;
}

export function formatCoachTextForSpeech(rawText: string): string {
  return rawText
    .replace(
      /\b(O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)[!?×]*\b/g,
      (match) => sanToSpoken(match)
    )
    .replace(/—/g, ', ')
    .replace(/→/g, 'to')
    .replace(/%/g, ' percent')
    .replace(/[!?×★✓○]+/g, '');
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('speechSynthesis' in window || 'AudioContext' in window || 'webkitAudioContext' in window)
  );
}

let speechRun = 0;

export function stopMarkVoice(): void {
  speechRun++;
  stopKokoro();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

// Warm voice cache for browsers that load voices asynchronously
let cachedVoices: SpeechSynthesisVoice[] = [];
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  cachedVoices = window.speechSynthesis.getVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoices = window.speechSynthesis.getVoices();
  };
}

const FEMALE_VOICE_REGEX =
  /\b(Female|Woman|Girl|Samantha|Victoria|Karen|Ava|Eva|Allison|Susan|Zira|Hazel|Jenny|Aria|Sonia|Libby|Natasha|Clara|Neerja|Tessa|Moira|Fiona|Serena|Veena|Kate|Martha|Emma|Amy|Joanna|Kendra|Kimberly|Salli|Ivy|Nicky|Shelley|Sandy|Flo|Kathy|Grandma|Catherine|Linda|Heera|Emily|Michelle|Amber|Ashley|Cora|Elizabeth|Monica|Ana|Nora)\b/i;

const MALE_VOICE_REGEX =
  /\b(Male|Man|Guy|Ryan|Andrew|Brian|Christopher|Steffan|George|Mark|David|Richard|Sean|Daniel|Arthur|Oliver|Aaron|Evan|Nathan|Tom|Liam|Connor|William|Thomas|Eric|Mitchell|Wayne|Sam|Ravi|Prabhat|Rishi|Gordon|Lee|Malcolm|Jamie|Alex|Eddy|Reed|Rocko)\b/i;

const ROBOTIC_LEGACY_REGEX =
  /Fred|Zarvox|Trinoids|Whisper|Bells|Albert|Bad News|Bahh|Boing|Bubbles|Cellos|Deranged|Hysterical|Pipe Organ|eSpeak/i;

function isKnownFemaleVoice(v: SpeechSynthesisVoice): boolean {
  const n = v.name.trim();
  if (/^Google US English$/i.test(n)) return true;
  return FEMALE_VOICE_REGEX.test(n);
}

function isKnownMaleVoice(v: SpeechSynthesisVoice): boolean {
  return MALE_VOICE_REGEX.test(v.name);
}

function scoreMaleCoachVoice(v: SpeechSynthesisVoice): number {
  if (!v.lang.toLowerCase().startsWith('en')) return -1000;
  let score = 0;
  const n = v.name;

  // Strictly prioritize male voices and demote known female voices
  if (isKnownMaleVoice(v)) score += 250;
  if (isKnownFemaleVoice(v)) score -= 300;

  // Prefer natural / neural / cloud male voices over robotic synths
  if (/Natural|Neural|Online|Premium|Enhanced|Siri/i.test(n + ' ' + v.voiceURI)) score += 120;
  if (/Google UK English Male/i.test(n)) score += 90;
  if (/Microsoft (Ryan|Andrew|Brian|Guy|Christopher|Steffan|Liam|Connor|William|Thomas|Eric|George|Mark|David)/i.test(n)) {
    score += 45;
  }
  if (/Daniel|Arthur|Oliver|Aaron|Evan|Nathan|Tom|Rishi|Gordon|Alex/i.test(n)) {
    score += 35;
  }
  if (ROBOTIC_LEGACY_REGEX.test(n)) {
    score -= 150;
  }
  if (!v.localService) score += 8;
  return score;
}

function pickNaturalMaleCoachVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const liveVoices = window.speechSynthesis.getVoices();
  if (liveVoices && liveVoices.length > 0) {
    cachedVoices = liveVoices;
  }
  const voices = cachedVoices;
  if (!voices || voices.length === 0) return null;

  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  return pool.slice().sort((a, b) => scoreMaleCoachVoice(b) - scoreMaleCoachVoice(a))[0];
}

export function speakAsMark(
  text: string,
  callbacks: { onStart?: () => void; onEnd?: () => void } = {}
): void {
  if (!isSpeechSupported() || !text.trim()) {
    callbacks.onEnd?.();
    return;
  }

  stopMarkVoice();

  const spoken = formatCoachTextForSpeech(text)
    .replace(/\.\.\./g, ',')
    .replace(/\s+/g, ' ')
    .trim();
  const voice = pickNaturalMaleCoachVoice();
  const run = speechRun;

  const speakWithBrowserSynthesis = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      callbacks.onEnd?.();
      return;
    }
    const sentences = spoken.match(/[^.!?]+[.!?]*/g)?.map((p) => p.trim()).filter(Boolean) || [spoken];

    const speakNext = (index: number) => {
      if (run !== speechRun || index >= sentences.length) {
        callbacks.onEnd?.();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(sentences[index]);
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang || 'en-US';
      utterance.rate = 1.0;
      utterance.pitch = voice && isKnownMaleVoice(voice) ? 1.0 : 0.92;
      if (index === 0) utterance.onstart = () => callbacks.onStart?.();
      utterance.onend = () => setTimeout(() => speakNext(index + 1), 120);
      utterance.onerror = () => callbacks.onEnd?.();
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        callbacks.onEnd?.();
      }
    };

    speakNext(0);
  };

  if (isKokoroReady()) {
    void playKokoro(
      spoken,
      () => run === speechRun,
      () => callbacks.onStart?.(),
      () => callbacks.onEnd?.()
    )
      .then((played) => {
        if (!played && run === speechRun) {
          speakWithBrowserSynthesis();
        }
      })
      .catch(() => {
        if (run === speechRun) {
          speakWithBrowserSynthesis();
        }
      });
    return;
  }

  speakWithBrowserSynthesis();
}
