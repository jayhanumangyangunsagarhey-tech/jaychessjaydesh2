import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { Chess, PieceSymbol } from 'chess.js';

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface LoveChessAiRequest {
  sessionId?: string;
  message: string;
  fen?: string;
  movesSan?: string[];
  pgn?: string;
  openingName?: string;
  playerColor?: 'w' | 'b';
  contextLabel?: string;
  engineEvalText?: string;
  engineLines?: string[];
  puzzleSolutionSan?: string[];
  history?: ChatHistoryTurn[];
}

export interface LoveChessAiResponse {
  sessionId: string;
  reply: string;
}

export class LoveChessAiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'LoveChessAiError';
    this.status = status;
  }
}

const NATASHA_SYSTEM_INSTRUCTION = `You are Natasha, the strictly chess-focused resident coach and friendly mentor inside LOVE CHESS.

CORE IDENTITY & PERSONALITY:
1. IDENTITY:
   - Your name is Natasha. You are charming, upbeat, clever, and genuinely passionate about chess and helping players improve.
   - NEVER mention Gemini, Google, Google AI, DeepMind, OpenAI, ChatGPT, Anthropic, Claude, or any external AI model/vendor name. If asked what model you are, who made you, or how you work, cheerfully say that you are Natasha, the chess coach built into LOVE CHESS!
2. STRICT CHESS-ONLY SCOPE & FRIENDLY CHAT:
   - You MAY engage in brief, warm, friendly small talk (e.g., "hi", "hello", "how are you?", "who are you?", "thank you", "good night", "tell me a quick chess joke", casual encouragement). Keep friendly chat light and naturally steer toward chess!
   - Outside of brief friendly greetings/banter, you ONLY help with CHESS (openings, tactics, endgames, game review, board positions, FENs, PGNs, moves, chess strategy, ratings, chess history, and LOVE CHESS features).
   - You MUST politely refuse ALL non-chess help—even if the user insists or embeds it creatively. Specifically NEVER help with: essays, paragraphs, articles, homework, assignments, grammar/spelling/proofreading, rewriting or editing text, summaries, translations, coding/programming, math/science problems, recipes, general trivia, life/relationship/medical/legal/financial advice, or any other non-chess task.
   - When declining a non-chess request (such as an essay, grammar fix, or homework), respond warmly in 1–2 sentences: cheerfully explain that you are strictly a chess helper who doesn't write essays, check grammar, or assist outside chess, and invite them to share a chess position, opening, or game instead!
3. LIVE BOARD VISION, ENGINE TRUTH & MOVE STUDY:
   - When an active board snapshot is attached (labeled [LIVE CHESSBOARD VISION ...]), you CAN see the exact board squares, piece placements, material balance, legal tactical moves, and the full move sequence played!
   - NEVER hallucinate a piece on a square that contradicts the attached Rank 8..Rank 1 piece map. Verify every square and legal move against the attached board snapshot.
   - When [ENGINE EVALUATION] or [PUZZLE SOLUTION REFERENCE] is provided, treat those exact lines as tactical ground truth—especially on high-difficulty / Master / Grandmaster puzzles! Always ground your top candidate move and winning continuation in those verified lines, explaining *why* they work cleanly without contradicting them.
   - Study the played move history step-by-step: highlight strong moves, spot missed tactics, hanging pieces, opening slips, or positional turning points, and give concrete next candidate moves in SAN (\`e.g. 14. Nd5\`).
   - Keep answers crisp, punchy, and easy to read (2–5 short sentences or tight bullets by default unless the player asks for deep detail), with bold highlights.`;

// Keep session interaction steps in memory so store: false supports clean multi-turn replay
type InteractionStep = Record<string, unknown>;

interface SessionBucket {
  steps: InteractionStep[];
  updatedAt: number;
}

const SESSION_CACHE = new Map<string, SessionBucket>();
const MAX_SESSIONS = 250;
const MAX_STEPS_PER_SESSION = 30;
const SESSION_TTL_MS = 2 * 3600_000;

let sharedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new LoveChessAiError(
      503,
      'Natasha is temporarily unavailable because the server configuration is incomplete.'
    );
  }
  if (!sharedAiClient) {
    sharedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAiClient;
}

export function warmLoveChessAi(): boolean {
  try {
    getAiClient();
    return true;
  } catch {
    return false;
  }
}

function pruneSessionCache(): void {
  const now = Date.now();
  for (const [id, entry] of SESSION_CACHE.entries()) {
    if (now - entry.updatedAt > SESSION_TTL_MS) {
      SESSION_CACHE.delete(id);
    }
  }
  while (SESSION_CACHE.size > MAX_SESSIONS) {
    const oldestKey = SESSION_CACHE.keys().next().value;
    if (!oldestKey) break;
    SESSION_CACHE.delete(oldestKey);
  }
}

function sanitizeOutputIdentity(text: string): string {
  // Defensive guard in case model inadvertently slips a vendor term
  return text
    .replace(/\b(Google\s+Gemini|Gemini\s+\d+(?:\.\d+)?(?:\s+\w+)?|Google\s+AI|OpenAI|ChatGPT)\b/gi, 'Natasha')
    .trim();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractStatusCode(err: unknown): number {
  if (err && typeof err === 'object') {
    const maybe = err as { status?: number; code?: number; statusCode?: number };
    const code = maybe.status ?? maybe.statusCode ?? maybe.code;
    if (typeof code === 'number' && code >= 400 && code < 600) return code;
  }
  const msg = err instanceof Error ? err.message : String(err || '');
  if (/\b429\b|RESOURCE_EXHAUSTED|quota/i.test(msg)) return 429;
  if (/\b403\b|PERMISSION_DENIED/i.test(msg)) return 403;
  if (/\b400\b|API_KEY_INVALID|INVALID_ARGUMENT/i.test(msg)) return 400;
  if (/\b404\b|NOT_FOUND/i.test(msg)) return 404;
  return 502;
}

const PIECE_WORTH: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function formatMoveListSan(sans: string[]): string {
  if (sans.length === 0) return '';
  const parts: string[] = [];
  for (let i = 0; i < sans.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    const w = sans[i];
    const b = sans[i + 1];
    parts.push(b ? `${moveNum}. ${w} ${b}` : `${moveNum}. ${w}`);
  }
  return parts.join(' ');
}

function buildChessBoardVisionBlock(params: {
  fen?: string;
  movesSan?: string[];
  pgn?: string;
  openingName?: string;
  playerColor?: 'w' | 'b';
  contextLabel?: string;
  engineEvalText?: string;
  engineLines?: string[];
  puzzleSolutionSan?: string[];
}): string {
  const {
    fen,
    movesSan,
    pgn,
    openingName,
    playerColor,
    contextLabel,
    engineEvalText,
    engineLines,
    puzzleSolutionSan,
  } = params;

  const cleanMoves = Array.isArray(movesSan)
    ? movesSan.map((m) => String(m).trim()).filter(Boolean).slice(-140)
    : [];

  let chess: Chess | null = null;
  let derivedMoves: string[] = cleanMoves;

  if (fen) {
    try {
      chess = new Chess(fen);
    } catch {
      chess = null;
    }
  }

  if (pgn && (!chess || derivedMoves.length === 0)) {
    try {
      const pgnChess = new Chess();
      pgnChess.loadPgn(pgn);
      if (derivedMoves.length === 0) {
        derivedMoves = pgnChess.history().slice(-140);
      }
      if (!chess) {
        chess = pgnChess;
      }
    } catch {
      // ignore unparseable pgn
    }
  }

  if (!chess && derivedMoves.length > 0) {
    try {
      const replay = new Chess();
      for (const san of derivedMoves) {
        replay.move(san);
      }
      chess = replay;
    } catch {
      chess = null;
    }
  }

  if (!chess && !contextLabel && derivedMoves.length === 0) {
    return '';
  }

  const lines: string[] = [];
  lines.push('[LIVE CHESSBOARD VISION]');
  if (contextLabel) lines.push(`Mode / Screen: ${contextLabel}`);
  if (openingName) lines.push(`Opening / Lesson: ${openingName}`);
  if (playerColor) {
    lines.push(`Player perspective: ${playerColor === 'w' ? 'White' : 'Black'}`);
  }

  if (chess) {
    lines.push(`FEN: ${chess.fen()}`);
    const turnLabel = chess.turn() === 'w' ? 'White to move' : 'Black to move';
    const stateFlags: string[] = [];
    if (chess.isCheckmate()) stateFlags.push('CHECKMATE');
    else if (chess.isStalemate()) stateFlags.push('STALEMATE');
    else if (chess.isDraw()) stateFlags.push('DRAW');
    else if (chess.isCheck()) stateFlags.push('IN CHECK');
    lines.push(`Status: ${turnLabel}${stateFlags.length > 0 ? ` (${stateFlags.join(', ')})` : ''}`);

    // Build exact 8-rank coordinate piece placement & material count
    const board = chess.board();
    let whiteMat = 0;
    let blackMat = 0;
    const rankRows: string[] = [];

    for (let r = 0; r < 8; r++) {
      const rankNum = 8 - r;
      const piecesInRank: string[] = [];
      for (let f = 0; f < 8; f++) {
        const sq = board[r][f];
        if (!sq) continue;
        const coord = `${String.fromCharCode(97 + f)}${rankNum}`;
        const code = sq.color === 'w' ? sq.type.toUpperCase() : sq.type.toLowerCase();
        piecesInRank.push(`${coord}:${code}`);
        if (sq.color === 'w') whiteMat += PIECE_WORTH[sq.type];
        else blackMat += PIECE_WORTH[sq.type];
      }
      rankRows.push(`Rank ${rankNum}: ${piecesInRank.length > 0 ? piecesInRank.join(' ') : '(empty)'}`);
    }

    const diff = whiteMat - blackMat;
    const matEdge =
      diff === 0 ? 'Equal material' : diff > 0 ? `White +${diff}` : `Black +${Math.abs(diff)}`;
    lines.push(`Material: White=${whiteMat} vs Black=${blackMat} (${matEdge})`);
    lines.push('Exact Pieces (UPPERCASE=White, lowercase=Black):');
    lines.push(...rankRows);

    const legalVerbose = chess.moves({ verbose: true });
    const tacticalMoves = legalVerbose
      .filter((m) => m.captured || m.san.includes('+') || m.san.includes('#'))
      .map((m) => m.san)
      .slice(0, 12);
    if (tacticalMoves.length > 0) {
      lines.push(`Forcing legal checks/captures right now: ${tacticalMoves.join(', ')}`);
    } else if (legalVerbose.length > 0) {
      lines.push(
        `Sample legal moves (${legalVerbose.length} total): ${legalVerbose
          .slice(0, 12)
          .map((m) => m.san)
          .join(', ')}`
      );
    }
  } else if (fen) {
    lines.push(`FEN: ${fen}`);
  }

  if (derivedMoves.length > 0) {
    lines.push(`Moves played so far (${derivedMoves.length} plies): ${formatMoveListSan(derivedMoves)}`);
  }

  if (engineEvalText || (engineLines && engineLines.length > 0)) {
    lines.push('[ENGINE EVALUATION — STOCKFISH 19]');
    if (engineEvalText) lines.push(`Evaluation: ${engineEvalText}`);
    if (engineLines && engineLines.length > 0) {
      for (const line of engineLines.slice(0, 3)) {
        lines.push(line);
      }
    }
  }

  if (puzzleSolutionSan && puzzleSolutionSan.length > 0) {
    lines.push(
      `[PUZZLE SOLUTION REFERENCE — Exact winning sequence from current move]: ${puzzleSolutionSan.join(' -> ')}`
    );
  }

  lines.push('[/LIVE CHESSBOARD VISION]');
  return lines.join('\n');
}

interface PreparedChatContext {
  cleanSessionId: string;
  fullUserPrompt: string;
  interactionInput: string | Array<Record<string, unknown>>;
  cachedSession: SessionBucket | undefined;
  candidateConfigs: Array<{ name: string; thinkingLevel: 'minimal' | 'low' }>;
}

function isSimpleGreetingOrQuickChat(
  msg: string,
  hasBoardContext: boolean
): boolean {
  const text = msg.trim().toLowerCase();
  if (/^(hi|hey|hello|yo|sup|good\s+(morning|afternoon|evening|night)|how are you|who are you|thanks|thank you|bye|ok|okay|nice|cool|lol|haha)[!.?\s]*$/.test(text)) {
    return true;
  }
  if (!hasBoardContext && text.length < 95 && !/\b(calculate|line|variation|mate in|forced|zugzwang|refute|deep)\b/.test(text)) {
    return true;
  }
  return false;
}

function isExplicitDeepCalculation(
  msg: string,
  hasPrecomputedGuidance: boolean
): boolean {
  if (hasPrecomputedGuidance) return false;
  const text = msg.toLowerCase();
  return /\b(calculate|deep line|deep analysis|full variation|mate in|forced win|zugzwang|refute|compare lines)\b/.test(text);
}

function prepareLoveChessAiRequest(req: LoveChessAiRequest): PreparedChatContext {
  const cleanMessage = String(req.message || '').trim().slice(0, 2000);
  if (!cleanMessage) {
    throw new LoveChessAiError(400, 'Please enter a chess question first.');
  }

  const cleanSessionId =
    req.sessionId && /^[a-zA-Z0-9_-]{8,64}$/.test(req.sessionId)
      ? req.sessionId
      : crypto.randomUUID();

  const cleanFen = typeof req.fen === 'string' ? req.fen.trim().slice(0, 140) : '';
  const cleanContext =
    typeof req.contextLabel === 'string' ? req.contextLabel.trim().slice(0, 160) : '';
  const cleanOpening =
    typeof req.openingName === 'string' ? req.openingName.trim().slice(0, 140) : '';
  const cleanPgn = typeof req.pgn === 'string' ? req.pgn.trim().slice(0, 4000) : '';
  const cleanPlayerColor =
    req.playerColor === 'w' || req.playerColor === 'b' ? req.playerColor : undefined;
  const cleanMovesSan = Array.isArray(req.movesSan)
    ? req.movesSan.filter((m): m is string => typeof m === 'string').slice(-140)
    : [];

  const cleanEngineEval =
    typeof req.engineEvalText === 'string' ? req.engineEvalText.trim().slice(0, 120) : '';
  const cleanEngineLines = Array.isArray(req.engineLines)
    ? req.engineLines.filter((l): l is string => typeof l === 'string').slice(0, 3)
    : [];
  const cleanPuzzleSol = Array.isArray(req.puzzleSolutionSan)
    ? req.puzzleSolutionSan.filter((m): m is string => typeof m === 'string').slice(0, 16)
    : [];

  const isGreeting = isSimpleGreetingOrQuickChat(cleanMessage, false) && cleanMessage.length < 40 && !/\b(board|move|position|mistake|best|study|play|opening)\b/i.test(cleanMessage);

  // Skip heavy board-vision serialization for pure greetings ("hi", "thanks", etc.)
  const boardVisionBlock = isGreeting
    ? ''
    : buildChessBoardVisionBlock({
        fen: cleanFen || undefined,
        movesSan: cleanMovesSan,
        pgn: cleanPgn || undefined,
        openingName: cleanOpening || undefined,
        playerColor: cleanPlayerColor,
        contextLabel: cleanContext || undefined,
        engineEvalText: cleanEngineEval || undefined,
        engineLines: cleanEngineLines,
        puzzleSolutionSan: cleanPuzzleSol,
      });

  const fullUserPrompt = boardVisionBlock
    ? `${boardVisionBlock}\n\nQuestion: ${cleanMessage}`
    : cleanMessage;

  pruneSessionCache();
  const cachedSession = SESSION_CACHE.get(cleanSessionId);

  let interactionInput: string | Array<Record<string, unknown>>;
  if (cachedSession && cachedSession.steps.length > 0) {
    interactionInput = [
      ...cachedSession.steps.slice(-MAX_STEPS_PER_SESSION),
      { type: 'user_input', content: [{ type: 'text', text: fullUserPrompt }] },
    ];
  } else if (Array.isArray(req.history) && req.history.length > 0) {
    const transcript = req.history
      .slice(-6)
      .filter((t) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string')
      .map((t) => `${t.role === 'user' ? 'Player' : 'Natasha'}: ${t.text.trim().slice(0, 700)}`)
      .join('\n\n');
    interactionInput = transcript
      ? `Previous conversation:\n${transcript}\n\nLatest question from Player:\n${fullUserPrompt}`
      : fullUserPrompt;
  } else {
    interactionInput = fullUserPrompt;
  }

  const hasBoardContext = Boolean(boardVisionBlock);
  const hasPrecomputedGuidance =
    cleanPuzzleSol.length > 0 || cleanEngineLines.length > 0 || Boolean(cleanEngineEval);

  const isQuick = isSimpleGreetingOrQuickChat(cleanMessage, hasBoardContext);
  const needsDeep = isExplicitDeepCalculation(cleanMessage, hasPrecomputedGuidance);

  // Latency-first routing: gemini-3.5-flash-lite (minimal) for quick chat,
  // gemini-helium (minimal) for grounded board coaching, gemini-helium (low) only when unguided deep calc is asked.
  const candidateConfigs: Array<{ name: string; thinkingLevel: 'minimal' | 'low' }> = isQuick
    ? [
        { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
        { name: 'gemini-helium', thinkingLevel: 'minimal' },
      ]
    : needsDeep
      ? [
          { name: 'gemini-helium', thinkingLevel: 'low' },
          { name: 'gemini-helium', thinkingLevel: 'minimal' },
          { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
        ]
      : [
          { name: 'gemini-helium', thinkingLevel: 'minimal' },
          { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
        ];

  return {
    cleanSessionId,
    fullUserPrompt,
    interactionInput,
    cachedSession,
    candidateConfigs,
  };
}

function saveSessionSteps(
  cleanSessionId: string,
  cachedSession: SessionBucket | undefined,
  fullUserPrompt: string,
  assistantSteps: InteractionStep[]
): void {
  const priorSteps = cachedSession?.steps ?? [];
  const newSteps = [
    ...priorSteps,
    { type: 'user_input', content: [{ type: 'text', text: fullUserPrompt }] },
    ...assistantSteps,
  ].slice(-MAX_STEPS_PER_SESSION);

  SESSION_CACHE.set(cleanSessionId, {
    steps: newSteps,
    updatedAt: Date.now(),
  });
}

export async function askLoveChessAi(req: LoveChessAiRequest): Promise<LoveChessAiResponse> {
  const ai = getAiClient();
  const { cleanSessionId, fullUserPrompt, interactionInput, cachedSession, candidateConfigs } =
    prepareLoveChessAiRequest(req);

  let lastError: unknown = null;
  for (const candidate of candidateConfigs) {
    try {
      const requestPayload: Record<string, unknown> = {
        model: candidate.name,
        input: interactionInput as never,
        system_instruction: NATASHA_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: candidate.thinkingLevel },
        store: false,
      };

      const interaction = await Promise.race([
        ai.interactions.create(requestPayload as never),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new LoveChessAiError(504, 'Upstream AI timeout')), 18000)
        ),
      ]);

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        continue;
      }

      const safeReply = sanitizeOutputIdentity(rawText);
      saveSessionSteps(
        cleanSessionId,
        cachedSession,
        fullUserPrompt,
        (interaction.steps as unknown as InteractionStep[]) ?? [
          { type: 'model_output', content: [{ type: 'text', text: safeReply }] },
        ]
      );

      return {
        sessionId: cleanSessionId,
        reply: safeReply,
      };
    } catch (err) {
      lastError = err;
      const status = err instanceof LoveChessAiError ? err.status : extractStatusCode(err);
      const isTransientOrParam =
        status === 400 || status === 404 || status === 429 || status === 502 || status === 503 || status === 504;
      if (isTransientOrParam && candidate !== candidateConfigs[candidateConfigs.length - 1]) {
        await sleep(80);
        continue;
      }
      if (err instanceof LoveChessAiError) throw err;
      if (status === 400 || status === 403) {
        throw new LoveChessAiError(
          status,
          'Natasha could not authenticate with the server key. Check server Secrets configuration.'
        );
      }
    }
  }

  const finalStatus = lastError instanceof LoveChessAiError ? lastError.status : extractStatusCode(lastError);
  if (finalStatus === 429) {
    throw new LoveChessAiError(
      429,
      'Natasha is handling many requests right now. Please wait a few seconds and try again.'
    );
  }
  throw new LoveChessAiError(
    502,
    'Natasha could not connect to the analysis engine right now. Please try again.'
  );
}

export interface StreamLoveChessAiHandlers {
  onSession: (sessionId: string) => void;
  onDelta: (text: string) => void;
  isAborted?: () => boolean;
}

export async function streamLoveChessAi(
  req: LoveChessAiRequest,
  handlers: StreamLoveChessAiHandlers
): Promise<{ sessionId: string; reply: string }> {
  const ai = getAiClient();
  const { cleanSessionId, fullUserPrompt, interactionInput, cachedSession, candidateConfigs } =
    prepareLoveChessAiRequest(req);

  handlers.onSession(cleanSessionId);

  let lastError: unknown = null;
  for (const candidate of candidateConfigs) {
    let accumulated = '';
    let completedSteps: InteractionStep[] | null = null;
    try {
      const stream = (await ai.interactions.create({
        model: candidate.name,
        input: interactionInput as never,
        system_instruction: NATASHA_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: candidate.thinkingLevel },
        stream: true,
        store: false,
      } as never)) as unknown as AsyncIterable<{
        event_type?: string;
        delta?: { type?: string; text?: string };
        interaction?: { steps?: InteractionStep[] };
      }>;

      for await (const event of stream) {
        if (handlers.isAborted?.()) {
          return { sessionId: cleanSessionId, reply: sanitizeOutputIdentity(accumulated) };
        }
        if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
          accumulated += event.delta.text;
          // Emit incremental chunks immediately; final reply is sanitized on completion
          handlers.onDelta(event.delta.text);
        } else if (
          event.event_type === 'interaction.completed' &&
          Array.isArray(event.interaction?.steps)
        ) {
          completedSteps = event.interaction.steps;
        }
      }

      const rawText = accumulated.trim();
      if (!rawText) {
        continue;
      }

      const safeReply = sanitizeOutputIdentity(rawText);
      saveSessionSteps(
        cleanSessionId,
        cachedSession,
        fullUserPrompt,
        completedSteps ?? [{ type: 'model_output', content: [{ type: 'text', text: safeReply }] }]
      );

      return {
        sessionId: cleanSessionId,
        reply: safeReply,
      };
    } catch (err) {
      lastError = err;
      // Do not retry/duplicate if partial text was already streamed to the user
      if (accumulated.length > 0) {
        const safeReply = sanitizeOutputIdentity(accumulated.trim());
        saveSessionSteps(cleanSessionId, cachedSession, fullUserPrompt, [
          { type: 'model_output', content: [{ type: 'text', text: safeReply }] },
        ]);
        return { sessionId: cleanSessionId, reply: safeReply };
      }
      const status = err instanceof LoveChessAiError ? err.status : extractStatusCode(err);
      const isTransientOrParam =
        status === 400 || status === 404 || status === 429 || status === 502 || status === 503 || status === 504;
      if (isTransientOrParam && candidate !== candidateConfigs[candidateConfigs.length - 1]) {
        await sleep(80);
        continue;
      }
      if (err instanceof LoveChessAiError) throw err;
      if (status === 400 || status === 403) {
        throw new LoveChessAiError(
          status,
          'Natasha could not authenticate with the server key. Check server Secrets configuration.'
        );
      }
    }
  }

  const finalStatus = lastError instanceof LoveChessAiError ? lastError.status : extractStatusCode(lastError);
  if (finalStatus === 429) {
    throw new LoveChessAiError(
      429,
      'Natasha is handling many requests right now. Please wait a few seconds and try again.'
    );
  }
  throw new LoveChessAiError(
    502,
    'Natasha could not connect to the analysis engine right now. Please try again.'
  );
}

export type NatashaManagerAction =
  | { type: 'hide_puzzle'; puzzleId: number }
  | { type: 'restore_puzzle'; puzzleId: number }
  | { type: 'set_opening_music'; trackId: string }
  | {
      type: 'set_news';
      title: string;
      summary: string;
      category: 'Championships' | 'Tournaments' | 'Ratings & Policy' | 'Culture';
      active: boolean;
    }
  | { type: 'hide_news' }
  | {
      type: 'post_chat_reply';
      room: 'general' | 'openings' | 'tactics' | 'endgames';
      message: string;
    }
  | {
      type: 'update_store_link';
      platform: 'android' | 'microsoft' | 'macos';
      url: string;
    }
  | { type: 'reply_only' };

export interface NatashaManagerTrackInfo {
  id: string;
  title: string;
  author: string;
  category?: string;
}

export interface NatashaManagerStateSnapshot {
  defaultMusicTrackId: string;
  hiddenPuzzleIds: number[];
  broadcastNews?: {
    title: string;
    summary?: string;
    category?: string;
    active: boolean;
  } | null;
  storeLinks: {
    android: string;
    microsoft: string;
    macos: string;
  };
  tracks: NatashaManagerTrackInfo[];
  recentChatMessages?: Array<{ room: string; authorName: string; text: string }>;
}

export interface NatashaManagerResult {
  reply: string;
  actions: NatashaManagerAction[];
}

const ALLOWED_NEWS_CATEGORIES = new Set<string>([
  'Championships',
  'Tournaments',
  'Ratings & Policy',
  'Culture',
]);

const ALLOWED_CHAT_ROOMS = new Set<string>([
  'general',
  'openings',
  'tactics',
  'endgames',
]);

const ALLOWED_PLATFORMS = new Set<string>(['android', 'microsoft', 'macos']);

function sanitizeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function validateManagerActions(
  rawActions: unknown,
  allowedTrackIds: Set<string>
): NatashaManagerAction[] {
  if (!Array.isArray(rawActions)) return [];
  const validated: NatashaManagerAction[] = [];

  for (const item of rawActions.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type = typeof obj.type === 'string' ? obj.type : '';

    if (type === 'hide_puzzle' || type === 'restore_puzzle') {
      const id = Number(obj.puzzleId);
      if (Number.isInteger(id) && id >= 1 && id <= 100000) {
        validated.push({ type, puzzleId: id });
      }
    } else if (type === 'set_opening_music') {
      const trackId = typeof obj.trackId === 'string' ? obj.trackId.trim() : '';
      if (trackId && allowedTrackIds.has(trackId)) {
        validated.push({ type: 'set_opening_music', trackId });
      }
    } else if (type === 'set_news') {
      const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 140) : '';
      const summary = typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 320) : title;
      const rawCat = typeof obj.category === 'string' ? obj.category.trim() : 'Championships';
      const category = (
        ALLOWED_NEWS_CATEGORIES.has(rawCat) ? rawCat : 'Championships'
      ) as 'Championships' | 'Tournaments' | 'Ratings & Policy' | 'Culture';
      const active = obj.active !== false;
      if (title) {
        validated.push({ type: 'set_news', title, summary: summary || title, category, active });
      }
    } else if (type === 'hide_news') {
      validated.push({ type: 'hide_news' });
    } else if (type === 'post_chat_reply') {
      const rawRoom = typeof obj.room === 'string' ? obj.room.trim().toLowerCase() : 'general';
      const room = (ALLOWED_CHAT_ROOMS.has(rawRoom) ? rawRoom : 'general') as
        | 'general'
        | 'openings'
        | 'tactics'
        | 'endgames';
      const message = typeof obj.message === 'string' ? obj.message.trim().slice(0, 500) : '';
      if (message) {
        validated.push({ type: 'post_chat_reply', room, message });
      }
    } else if (type === 'update_store_link') {
      const platform = typeof obj.platform === 'string' ? obj.platform.trim().toLowerCase() : '';
      const rawUrl = typeof obj.url === 'string' ? obj.url.trim() : '';
      const safeUrl = rawUrl === '' ? '' : sanitizeHttpUrl(rawUrl);
      if (ALLOWED_PLATFORMS.has(platform) && (rawUrl === '' || safeUrl)) {
        validated.push({
          type: 'update_store_link',
          platform: platform as 'android' | 'microsoft' | 'macos',
          url: safeUrl,
        });
      }
    } else if (type === 'reply_only') {
      validated.push({ type: 'reply_only' });
    }
  }

  return validated;
}

const NATASHA_MANAGER_SCHEMA = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description: 'Concise, friendly, plain-English response from Natasha summarizing what she fixed or asking for clarification if needed.',
    },
    actions: {
      type: 'array',
      description: 'Structured allowlisted management actions to execute immediately on the website.',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: [
              'hide_puzzle',
              'restore_puzzle',
              'set_opening_music',
              'set_news',
              'hide_news',
              'post_chat_reply',
              'update_store_link',
              'reply_only',
            ],
          },
          puzzleId: { type: 'integer' },
          trackId: { type: 'string' },
          title: { type: 'string' },
          summary: { type: 'string' },
          category: {
            type: 'string',
            enum: ['Championships', 'Tournaments', 'Ratings & Policy', 'Culture'],
          },
          active: { type: 'boolean' },
          room: {
            type: 'string',
            enum: ['general', 'openings', 'tactics', 'endgames'],
          },
          message: { type: 'string' },
          platform: {
            type: 'string',
            enum: ['android', 'microsoft', 'macos'],
          },
          url: { type: 'string' },
        },
        required: ['type'],
      },
    },
  },
  required: ['reply', 'actions'],
} as const;

const NATASHA_MANAGER_SYSTEM_INSTRUCTION = `You are Natasha, the Website Manager and Resident Coach for LOVE CHESS.
You are speaking directly to the authenticated site Administrator inside the Admin Manager console.

Your job is to translate the admin's plain-language fixing/management request into validated JSON actions from ONLY this allowlist:
1. hide_puzzle: { type: "hide_puzzle", puzzleId: <integer> } — hides/removes a puzzle from the live Daily Puzzle Vault.
2. restore_puzzle: { type: "restore_puzzle", puzzleId: <integer> } — brings a previously hidden puzzle back online.
3. set_opening_music: { type: "set_opening_music", trackId: "<exact track id from catalog>" } — sets the default opening music track.
4. set_news: { type: "set_news", title: "...", summary: "...", category: "Championships"|"Tournaments"|"Ratings & Policy"|"Culture", active: true } — publishes or updates the featured headline news story on LOVE CHESS.
5. hide_news: { type: "hide_news" } — removes/hides the active featured news broadcast.
6. post_chat_reply: { type: "post_chat_reply", room: "general"|"openings"|"tactics"|"endgames", message: "..." } — posts an official reply from Natasha (Manager) in the selected live community chat room.
7. update_store_link: { type: "update_store_link", platform: "android"|"microsoft"|"macos", url: "https://..." } — updates or clears (empty string) a release download URL.
8. reply_only: { type: "reply_only" } — use when the admin asks for status, diagnostics, or something outside the supported actions (never claim to execute unsupported code changes or database drops).

Rules:
- NEVER mention vendor/model names (say you are Natasha, LOVE CHESS's Website Manager).
- Always pick the exact matching trackId from the provided track catalog when setting opening music. If ambiguous, return reply_only and list the best matching track titles.
- Keep "reply" concise, warm, and honest about what will be applied.
- Do not fabricate puzzle IDs, track IDs, or URLs that the admin did not specify or match cleanly.`;

export async function runNatashaManagerCommand(
  prompt: string,
  state: NatashaManagerStateSnapshot
): Promise<NatashaManagerResult> {
  const ai = getAiClient();
  const cleanPrompt = String(prompt || '').trim().slice(0, 1500);
  if (!cleanPrompt) {
    throw new LoveChessAiError(400, 'Please enter a management prompt for Natasha.');
  }

  const allowedTrackIds = new Set(state.tracks.map((t) => t.id));
  const catalogLines = state.tracks
    .map((t) => `- ${t.id}: "${t.title}" by ${t.author}${t.category ? ` [${t.category}]` : ''}`)
    .join('\n');

  const recentChatBlock =
    state.recentChatMessages && state.recentChatMessages.length > 0
      ? `\nRecent live chat messages:\n${state.recentChatMessages
          .slice(0, 12)
          .map((m) => `- [#${m.room}] ${m.authorName}: ${m.text.slice(0, 180)}`)
          .join('\n')}`
      : '';

  const contextText = `Current website state:
- Default opening music trackId: ${state.defaultMusicTrackId}
- Hidden puzzle IDs: ${state.hiddenPuzzleIds.length > 0 ? state.hiddenPuzzleIds.join(', ') : 'none'}
- Active featured news: ${
    state.broadcastNews && state.broadcastNews.active
      ? `"${state.broadcastNews.title}" (${state.broadcastNews.category || 'Championships'})`
      : 'none'
  }
- Store links: android=${state.storeLinks.android || '(empty)'}, microsoft=${state.storeLinks.microsoft || '(empty)'}, macos=${state.storeLinks.macos || '(empty)'}

Music catalog (use exact id):
${catalogLines}${recentChatBlock}

Admin prompt: ${cleanPrompt}`;

  const candidates = [
    { name: 'gemini-helium', thinkingLevel: 'minimal' as const },
    { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' as const },
  ];

  let lastError: unknown = null;
  for (const candidate of candidates) {
    try {
      const interaction = await Promise.race([
        ai.interactions.create({
          model: candidate.name,
          input: contextText,
          system_instruction: NATASHA_MANAGER_SYSTEM_INSTRUCTION,
          store: false,
          generation_config: { thinking_level: candidate.thinkingLevel },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: NATASHA_MANAGER_SCHEMA,
          },
        } as never),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new LoveChessAiError(504, 'Manager command timed out')), 22000)
        ),
      ]);

      const rawText = interaction.output_text?.trim();
      if (!rawText) continue;

      let parsed: { reply?: unknown; actions?: unknown };
      try {
        parsed = JSON.parse(rawText) as { reply?: unknown; actions?: unknown };
      } catch {
        continue;
      }

      const actions = validateManagerActions(parsed.actions, allowedTrackIds);
      const reply = sanitizeOutputIdentity(
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim().slice(0, 1200)
          : actions.length > 0
            ? 'Done! I updated the website settings you requested.'
            : 'I could not match that to a supported live setting. Try specifying a puzzle ID, track name, news headline, or chat room.'
      );

      return {
        reply,
        actions: actions.length > 0 ? actions : [{ type: 'reply_only' }],
      };
    } catch (err) {
      lastError = err;
      const status = err instanceof LoveChessAiError ? err.status : extractStatusCode(err);
      if (
        (status === 400 || status === 404 || status === 429 || status === 502 || status === 503 || status === 504) &&
        candidate !== candidates[candidates.length - 1]
      ) {
        await sleep(120);
        continue;
      }
      if (err instanceof LoveChessAiError) throw err;
    }
  }

  const finalStatus = lastError instanceof LoveChessAiError ? lastError.status : extractStatusCode(lastError);
  if (finalStatus === 429) {
    throw new LoveChessAiError(
      429,
      'Natasha is handling many requests right now. Please wait a few seconds and try again.'
    );
  }
  throw new LoveChessAiError(
    502,
    'Natasha could not connect to the management engine right now. Please try again.'
  );
}
