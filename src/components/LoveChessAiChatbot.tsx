import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Chess, Square } from 'chess.js';
import {
  ActiveBoardSnapshot,
  subscribeActiveBoardContext,
} from '../services/activeBoardContext';
import { stockfishEngine } from '../engine/stockfishService';
import {
  NatashaSimsAvatar,
  NatashaSimsMood,
  detectNatashaSimsMood,
} from './NatashaSimsAvatar';
import { OpeningMiniBoard } from './OpeningMiniBoard';

function uciLineToSanPreview(fen: string, pvUci: string[], maxPlies = 6): string[] {
  if (!pvUci.length) return [];
  try {
    const sim = new Chess(fen);
    const out: string[] = [];
    for (const uci of pvUci.slice(0, maxPlies)) {
      if (uci.length < 4) break;
      const from = uci.slice(0, 2) as Square;
      const to = uci.slice(2, 4) as Square;
      const promo = uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined;
      const mv = sim.move({ from, to, promotion: promo });
      if (!mv) break;
      out.push(mv.san);
    }
    return out;
  } catch {
    return [];
  }
}

function formatEvalFromWhite(cp: number, mate: number | null): string {
  if (mate !== null) {
    return mate > 0 ? `White mates in ${mate}` : `Black mates in ${Math.abs(mate)}`;
  }
  const pawns = (cp / 100).toFixed(2);
  if (cp > 15) return `White +${pawns}`;
  if (cp < -15) return `Black +${Math.abs(cp / 100).toFixed(2)}`;
  return `Equal (${cp >= 0 ? '+' : ''}${pawns})`;
}

const QUICK_ENGINE_CACHE = new Map<string, { evalText?: string; lines?: string[] }>();
const MAX_ENGINE_CACHE = 40;

function shouldRunEngineSight(msg: string, hasPuzzleSolution: boolean): boolean {
  if (hasPuzzleSolution) return false;
  const text = msg.trim().toLowerCase();
  if (
    /^(hi|hey|hello|yo|sup|good\s+(morning|afternoon|evening|night)|how are you|who are you|thanks|thank you|bye|ok|okay|nice|cool|lol|haha)[!.?\s]*$/.test(
      text
    )
  ) {
    return false;
  }
  return true;
}

async function computeQuickEngineSight(
  fen: string
): Promise<{ evalText?: string; lines?: string[] }> {
  const cached = QUICK_ENGINE_CACHE.get(fen);
  if (cached) return cached;

  const ac = new AbortController();
  let timer: number | null = null;
  try {
    const timeoutPromise = new Promise<null>((resolve) => {
      timer = window.setTimeout(() => {
        ac.abort();
        resolve(null);
      }, 650);
    });
    const evalPromise = stockfishEngine.analyzePosition(fen, {
      movetimeMs: 400,
      multiPv: 2,
      signal: ac.signal,
    });
    const result = await Promise.race([evalPromise, timeoutPromise]);
    if (!result) return {};

    const evalText = formatEvalFromWhite(result.cp, result.mate);
    const sourceLines = result.lines.length
      ? result.lines
      : result.pvUci.length
        ? [
            {
              multipv: 1,
              cp: result.cp,
              mate: result.mate,
              depth: result.depth,
              pvUci: result.pvUci,
              bestMoveUci: result.bestMoveUci,
            },
          ]
        : [];

    const lines = sourceLines
      .slice(0, 2)
      .map((line, idx) => {
        const sans = uciLineToSanPreview(fen, line.pvUci, 6);
        if (!sans.length) return '';
        const scoreTag = formatEvalFromWhite(line.cp, line.mate);
        return `Line ${idx + 1} (${scoreTag}, depth ${line.depth}): ${sans.join(' ')}`;
      })
      .filter(Boolean);

    const payload = { evalText, lines };
    if (QUICK_ENGINE_CACHE.size >= MAX_ENGINE_CACHE) {
      const oldest = QUICK_ENGINE_CACHE.keys().next().value;
      if (oldest) QUICK_ENGINE_CACHE.delete(oldest);
    }
    QUICK_ENGINE_CACHE.set(fen, payload);
    return payload;
  } catch {
    return {};
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}

export interface LoveChessChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  fen?: string;
  movesCount?: number;
}

export interface QueuedLoveChessPrompt {
  text: string;
  fen?: string;
  nonce: number;
}

interface LoveChessAiChatbotProps {
  currentBoardFen?: string;
  currentMovesSan?: string[];
  currentPgn?: string;
  contextLabel?: string;
  queuedPrompt?: QueuedLoveChessPrompt | null;
}

const STARTER_CHESS_QUESTIONS = [
  'How do I stop hanging pieces in the middlegame?',
  'Hey Natasha, how are you doing today?',
  'Explain the key plans in the Italian Game: Giuoco Pianissimo.',
  'What is King-and-Pawn opposition and how do I win it?',
];

function renderFormattedChessText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <React.Fragment key={lineIdx}>
        {tokens.map((tok, tokIdx) => {
          if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
            return (
              <strong key={tokIdx} className="font-extrabold text-[#0F172A] dark:text-white">
                {tok.slice(2, -2)}
              </strong>
            );
          }
          if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
            return (
              <code
                key={tokIdx}
                className="px-1.5 py-0.5 rounded-md bg-[#E8F7FE] dark:bg-[#1CB0F6]/20 text-[#0E7EB5] dark:text-[#38BDF8] font-mono text-[11px] font-bold"
              >
                {tok.slice(1, -1)}
              </code>
            );
          }
          return <React.Fragment key={tokIdx}>{tok}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export const LoveChessAiChatbot: React.FC<LoveChessAiChatbotProps> = memo(({
  currentBoardFen,
  currentMovesSan,
  currentPgn,
  contextLabel,
  queuedPrompt,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isDockedMobile, setIsDockedMobile] = useState(false);
  const [input, setInput] = useState('');
  const [includeBoardFen, setIncludeBoardFen] = useState(true);
  const [liveSnapshot, setLiveSnapshot] = useState<ActiveBoardSnapshot | null>(null);
  const [sessionId, setSessionId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [moodOverrides, setMoodOverrides] = useState<Record<string, NatashaSimsMood>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPayload, setLastFailedPayload] = useState<{
    text: string;
    fen?: string;
  } | null>(null);

  const [messages, setMessages] = useState<LoveChessChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: "Hi! I'm **Natasha**, your chess coach! I can see your active chessboard and study every move you play—open any board and ask me what's happening, or just chat!",
    },
  ]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const warmedRef = useRef<boolean>(false);
  const lastHandledNonceRef = useRef<number>(0);

  const prewarmCoach = useCallback(() => {
    if (warmedRef.current) return;
    warmedRef.current = true;
    void fetch('/api/lovechess-ai/warmup', { method: 'GET', cache: 'no-store' }).catch(() => {
      warmedRef.current = false;
    });
  }, []);

  useEffect(() => {
    return subscribeActiveBoardContext(setLiveSnapshot);
  }, []);

  useEffect(() => {
    if (isOpen) {
      prewarmCoach();
      const t = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 40);
      return () => window.clearTimeout(t);
    }
  }, [isOpen, prewarmCoach]);

  // Prefer explicit Review props when on Game Review, otherwise use live active board context
  const resolvedBoard = useMemo(() => {
    if (currentBoardFen) {
      const moves = currentMovesSan ?? [];
      return {
        fen: currentBoardFen,
        movesSan: moves,
        lastMoveSan: moves[moves.length - 1],
        contextLabel: contextLabel || 'Game Review',
        openingName: undefined as string | undefined,
        playerColor: undefined as 'w' | 'b' | undefined,
        pgn: currentPgn,
        puzzleSolutionSan: undefined as string[] | undefined,
      };
    }
    if (liveSnapshot?.fen) {
      return {
        fen: liveSnapshot.fen,
        movesSan: liveSnapshot.movesSan,
        lastMoveSan: liveSnapshot.lastMoveSan,
        contextLabel: liveSnapshot.contextLabel,
        openingName: liveSnapshot.openingName,
        playerColor: liveSnapshot.playerColor,
        pgn: liveSnapshot.pgn,
        puzzleSolutionSan: liveSnapshot.puzzleSolutionSan,
      };
    }
    return null;
  }, [currentBoardFen, currentMovesSan, currentPgn, contextLabel, liveSnapshot]);

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: streamingMsgId ? 'auto' : 'smooth' });
    }
  }, [messages, loading, isOpen, streamingMsgId]);

  const sendMessage = useCallback(
    async (rawText: string, overrideFen?: string, isRetry = false) => {
      const clean = rawText.trim();
      if (!clean || loading) return;

      const attachBoard = overrideFen !== undefined || (includeBoardFen && Boolean(resolvedBoard?.fen));
      const fenToSend =
        overrideFen !== undefined
          ? overrideFen
          : includeBoardFen && resolvedBoard?.fen
            ? resolvedBoard.fen
            : undefined;
      const movesToSend = attachBoard && resolvedBoard?.movesSan?.length ? resolvedBoard.movesSan : undefined;
      const pgnToSend = attachBoard ? resolvedBoard?.pgn : undefined;
      const openingToSend = attachBoard ? resolvedBoard?.openingName : undefined;
      const colorToSend = attachBoard ? resolvedBoard?.playerColor : undefined;
      const labelToSend = attachBoard ? resolvedBoard?.contextLabel || contextLabel : contextLabel;

      setErrorMsg(null);
      setLastFailedPayload(null);

      if (!isRetry) {
        const userMsg: LoveChessChatMessage = {
          id: `u-${Date.now()}`,
          role: 'user',
          text: clean,
          fen: fenToSend,
          movesCount: movesToSend?.length ?? 0,
        };
        setMessages((prev) => [...prev, userMsg]);
        setInput('');
      }

      const puzzleSolToSend = attachBoard ? resolvedBoard?.puzzleSolutionSan : undefined;
      const assistantId = `a-${Date.now()}`;
      let streamedAny = false;

      setLoading(true);
      try {
        const needsSight =
          attachBoard &&
          Boolean(fenToSend) &&
          shouldRunEngineSight(clean, Boolean(puzzleSolToSend?.length));
        const engineSight = needsSight && fenToSend ? await computeQuickEngineSight(fenToSend) : {};

        const historyPayload = messages
          .filter((m) => m.id !== 'welcome')
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.text }));

        const requestBody = JSON.stringify({
          sessionId: sessionId || undefined,
          message: clean,
          fen: fenToSend,
          movesSan: movesToSend,
          pgn: pgnToSend,
          openingName: openingToSend,
          playerColor: colorToSend,
          contextLabel: labelToSend,
          engineEvalText: engineSight.evalText,
          engineLines: engineSight.lines,
          puzzleSolutionSan: puzzleSolToSend,
          history: historyPayload,
        });

        let finalReply = '';
        let streamFailed = false;

        try {
          const streamResp = await fetch('/api/lovechess-ai/chat/stream', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'text/event-stream',
            },
            body: requestBody,
          });

          if (!streamResp.ok || !streamResp.body) {
            streamFailed = true;
          } else {
            const reader = streamResp.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const frames = buffer.split('\n\n');
              buffer = frames.pop() ?? '';

              for (const frame of frames) {
                const line = frame.trim();
                if (!line.startsWith('data:')) continue;
                const jsonStr = line.slice(5).trim();
                if (!jsonStr) continue;
                let evt: {
                  type?: string;
                  sessionId?: string;
                  text?: string;
                  reply?: string;
                  error?: string;
                };
                try {
                  evt = JSON.parse(jsonStr);
                } catch {
                  continue;
                }

                if (evt.type === 'session' && evt.sessionId) {
                  setSessionId(evt.sessionId);
                } else if (evt.type === 'delta' && evt.text) {
                  finalReply += evt.text;
                  if (!streamedAny) {
                    streamedAny = true;
                    setStreamingMsgId(assistantId);
                    setMessages((prev) => [
                      ...prev,
                      { id: assistantId, role: 'assistant', text: finalReply },
                    ]);
                  } else {
                    const snapshotText = finalReply;
                    setMessages((prev) =>
                      prev.map((m) => (m.id === assistantId ? { ...m, text: snapshotText } : m))
                    );
                  }
                } else if (evt.type === 'done') {
                  if (evt.sessionId) setSessionId(evt.sessionId);
                  if (evt.reply) {
                    finalReply = evt.reply;
                    if (!streamedAny) {
                      streamedAny = true;
                      setMessages((prev) => [
                        ...prev,
                        { id: assistantId, role: 'assistant', text: evt.reply! },
                      ]);
                    } else {
                      const cleanFinal = evt.reply;
                      setMessages((prev) =>
                        prev.map((m) => (m.id === assistantId ? { ...m, text: cleanFinal } : m))
                      );
                    }
                  }
                } else if (evt.type === 'error') {
                  throw new Error(evt.error || 'Natasha could not answer right now.');
                }
              }
            }
          }
        } catch (streamErr) {
          if (streamedAny) throw streamErr;
          streamFailed = true;
        }

        if (streamFailed && !streamedAny) {
          const resp = await fetch('/api/lovechess-ai/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: requestBody,
          });
          const data = (await resp.json().catch(() => ({}))) as {
            sessionId?: string;
            reply?: string;
            error?: string;
          };
          if (!resp.ok || !data.reply) {
            throw new Error(data.error || 'Natasha could not answer right now.');
          }
          if (data.sessionId) {
            setSessionId(data.sessionId);
          }
          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: 'assistant',
              text: data.reply!,
            },
          ]);
        } else if (!streamedAny && !finalReply.trim()) {
          throw new Error('Natasha could not answer right now.');
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to reach Natasha right now.';
        setErrorMsg(msg);
        setLastFailedPayload({ text: clean, fen: fenToSend });
      } finally {
        setStreamingMsgId(null);
        setLoading(false);
      }
    },
    [loading, includeBoardFen, resolvedBoard, messages, sessionId, contextLabel]
  );

  useEffect(() => {
    if (!queuedPrompt || queuedPrompt.nonce === lastHandledNonceRef.current) return;
    lastHandledNonceRef.current = queuedPrompt.nonce;
    setIsOpen(true);
    void sendMessage(queuedPrompt.text, queuedPrompt.fen);
  }, [queuedPrompt, sendMessage]);

  const handleResetChat = () => {
    setSessionId('');
    setErrorMsg(null);
    setLastFailedPayload(null);
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: "Fresh board! Ask me a chess question, have me study the moves played so far, or just say hi!",
      },
    ]);
  };

  const starterQuestions = useMemo(() => {
    if (!resolvedBoard) return STARTER_CHESS_QUESTIONS;
    const dynamicBoardPrompt =
      resolvedBoard.movesSan.length > 0
        ? 'Study this board and the moves played so far — any mistakes or better plans?'
        : 'Study my current chessboard position and suggest the best move and plan.';
    return [dynamicBoardPrompt, ...STARTER_CHESS_QUESTIONS.slice(0, 3)];
  }, [resolvedBoard]);

  const SIMS_MOOD_CYCLE: NatashaSimsMood[] = ['idle', 'happy', 'proud', 'thinking', 'shocked'];

  const cycleMessageMood = useCallback((msgId: string, currentMood: NatashaSimsMood) => {
    const nextIdx = (SIMS_MOOD_CYCLE.indexOf(currentMood) + 1) % SIMS_MOOD_CYCLE.length;
    setMoodOverrides((prev) => ({
      ...prev,
      [msgId]: SIMS_MOOD_CYCLE[nextIdx],
    }));
  }, []);

  const latestAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return 'welcome';
  }, [messages]);

  const headerMood: NatashaSimsMood = useMemo(() => {
    if (loading) return 'thinking';
    const latest = messages.find((m) => m.id === latestAssistantId);
    if (!latest) return 'idle';
    return moodOverrides[latest.id] ?? detectNatashaSimsMood(latest.text);
  }, [loading, messages, latestAssistantId, moodOverrides]);

  return (
    <>
      {/* Floating Natasha Launcher Button (offset cleanly above bottom player & mobile tabs; collapsible on mobile) */}
      <div className="fixed bottom-[calc(126px+env(safe-area-inset-bottom))] right-0 md:bottom-4 md:right-5 z-40 pointer-events-none">
        <AnimatePresence>
          {!isOpen && (
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              className="pointer-events-auto flex items-center"
            >
              {/* Mobile (< md) Docked Right-Edge Chevron Tab */}
              {isDockedMobile && (
                <div className="md:hidden flex items-center">
                  <button
                    type="button"
                    onClick={() => setIsDockedMobile(false)}
                    aria-label="Show Ask Natasha"
                    title="Show Ask Natasha"
                    className="h-11 w-9 rounded-l-xl bg-white dark:bg-[#1E2228] border border-r-0 border-[#CBD5E1] dark:border-[#343942] text-[#059669] dark:text-[#34D399] shadow-md inline-flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                </div>
              )}

              {/* Mobile Launcher + Minimize Chevron (hidden on mobile when docked so it takes zero flex width) */}
              <div
                className={`items-center gap-1 pr-3 md:pr-0 ${
                  isDockedMobile ? 'hidden md:flex' : 'flex'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setIsDockedMobile(true)}
                  aria-label="Dock Ask Natasha to edge"
                  title="Hide Ask Natasha"
                  className="md:hidden h-10 w-8 rounded-xl bg-white dark:bg-[#1E2228] border border-[#CBD5E1] dark:border-[#343942] text-[#475569] dark:text-[#CBD5E1] inline-flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onPointerEnter={prewarmCoach}
                  onFocus={prewarmCoach}
                  onClick={() => setIsOpen(true)}
                  aria-label="Ask Natasha"
                  className="h-12 pl-2 pr-3.5 sm:pr-4 rounded-2xl bg-[#58CC02] hover:bg-[#4FB802] border-2 border-[#46A302] border-b-4 active:translate-y-[3px] active:border-b-2 text-white shadow-lg shadow-[#58CC02]/25 inline-flex items-center gap-2 cursor-pointer transition-transform"
                >
                  <NatashaSimsAvatar size="launcher" />
                  <span className="text-xs sm:text-sm font-display font-black whitespace-nowrap">
                    Ask Natasha
                  </span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Natasha Chat Drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            role="dialog"
            aria-label="Natasha Chess Assistant & Mentor"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-[calc(72px+env(safe-area-inset-bottom))] right-2.5 sm:right-5 md:bottom-5 z-50 w-[min(94vw,430px)] h-[min(74dvh,610px)] rounded-2xl md:rounded-3xl bg-[#F7F7F7] dark:bg-[#131F24] border border-[#CBD5E1] dark:border-[#2C3741] md:border-2 md:border-b-4 md:border-[#DCE2E8] md:shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="bg-white dark:bg-[#1A232B] border-b border-[#E2E8F0] dark:border-[#2C3741] px-4 py-2.5 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <NatashaSimsAvatar mood={headerMood} size="header" active />
                <div className="min-w-0">
                  <div className="text-sm font-display font-black text-[#1E293B] dark:text-white flex items-center gap-1.5">
                    <span>Natasha</span>
                    <Sparkles className="w-3.5 h-3.5 text-[#58CC02] shrink-0" />
                    {resolvedBoard && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#EBF9E0] dark:bg-[#1E3B25] text-[#2E7D11] dark:text-[#86EFAC] text-[10px] font-bold">
                        <Eye className="w-2.5 h-2.5" />
                        <span>Board Sight</span>
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] truncate">
                    {resolvedBoard
                      ? `Watching: ${resolvedBoard.contextLabel}`
                      : 'Chess Coach · Chess Help & Friendly Chat'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setIsDockedMobile(true);
                  }}
                  title="Dock Natasha to edge"
                  aria-label="Minimize and dock Natasha"
                  className="md:hidden p-2 rounded-xl bg-[#F8FAFC] dark:bg-[#131F24] border border-[#E2E8F0] dark:border-[#2C3741] text-[#475569] dark:text-[#CBD5E1] cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetChat}
                  title="New Chat with Natasha"
                  aria-label="New Chat with Natasha"
                  className="p-2 rounded-xl bg-[#F7F7F7] dark:bg-[#131F24] hover:bg-[#E5E5E5] dark:hover:bg-[#233642] text-[#64748B] dark:text-[#CBD5E1] cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close Natasha Chat"
                  className="p-2 rounded-xl bg-[#F7F7F7] dark:bg-[#131F24] hover:bg-[#E5E5E5] dark:hover:bg-[#233642] text-[#64748B] dark:text-[#CBD5E1] cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages Scroll Body */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
              {messages.map((m) => {
                if (m.role === 'user') {
                  return (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed bg-[#1CB0F6] text-white font-semibold border-b-2 border-[#1899D6]">
                        {m.text}
                        {m.fen && (
                          <div className="mt-1.5 pt-1 border-t border-white/25 text-[10px] font-mono opacity-90 truncate">
                            {m.movesCount && m.movesCount > 0
                              ? `Board + ${m.movesCount} plies attached`
                              : 'Board position attached'}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                const resolvedMood = moodOverrides[m.id] ?? detectNatashaSimsMood(m.text);
                const isLatest = m.id === latestAssistantId && !loading;

                return (
                  <div key={m.id} className="flex items-start justify-start gap-2.5">
                    <NatashaSimsAvatar
                      mood={resolvedMood}
                      size="answer"
                      active={isLatest}
                      showMoodBadge={isLatest || Boolean(moodOverrides[m.id])}
                      onClick={() => cycleMessageMood(m.id, resolvedMood)}
                    />
                    <div className="min-w-0 flex-1 max-w-[84%] rounded-2xl rounded-tl-md px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed bg-white dark:bg-[#1A232B] text-[#1E293B] dark:text-[#E2E8F0] font-medium border-2 border-[#E5E5E5] dark:border-[#2C3741]">
                      {renderFormattedChessText(m.text)}
                    </div>
                  </div>
                );
              })}

              {/* Starter Prompt Chips on Initial Conversation */}
              {messages.length === 1 && !loading && (
                <div className="pt-1 space-y-1.5">
                  <div className="text-[11px] font-mono font-bold text-[#64748B] dark:text-[#94A3B8] px-1">
                    Try asking Natasha:
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {starterQuestions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendMessage(q)}
                        className="text-left px-3 py-2 rounded-xl bg-white dark:bg-[#1A232B] hover:bg-[#EEFAD9] dark:hover:bg-[#58CC02]/15 border border-[#E5E5E5] dark:border-[#2C3741] hover:border-[#58CC02] text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] cursor-pointer transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {loading && !streamingMsgId && (
                <div className="flex items-start justify-start gap-2.5">
                  <NatashaSimsAvatar
                    mood="thinking"
                    size="answer"
                    active
                    showMoodBadge
                  />
                  <div className="mt-2.5 inline-flex items-center gap-2 rounded-2xl rounded-tl-md bg-white dark:bg-[#1A232B] border-2 border-[#E5E5E5] dark:border-[#2C3741] px-3.5 py-2.5 text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#58CC02]" />
                    <span>{resolvedBoard ? 'Studying board…' : 'Replying…'}</span>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-2xl bg-[#FFF1F1] dark:bg-[#FF4B4B]/15 border border-[#FF4B4B]/40 p-3 text-xs text-[#C81E1E] dark:text-[#FCA5A5] flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                  {lastFailedPayload && (
                    <button
                      type="button"
                      onClick={() =>
                        void sendMessage(lastFailedPayload.text, lastFailedPayload.fen, true)
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FF4B4B] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Retry
                    </button>
                  )}
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Composer Footer */}
            <div className="bg-white dark:bg-[#1A232B] border-t-2 border-[#E5E5E5] dark:border-[#2C3741] p-3 space-y-2 shrink-0">
              {resolvedBoard && (
                <div className="flex items-center gap-2.5 p-2 rounded-2xl bg-[#F4F6F8] dark:bg-[#131F24] border border-[#E2E8F0] dark:border-[#2C3741]">
                  <OpeningMiniBoard
                    fen={resolvedBoard.fen}
                    flipped={resolvedBoard.playerColor === 'b'}
                    className="w-11 h-11 rounded-xl! p-0.5! border-b-2!"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#1E293B] dark:text-[#F1F5F9] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeBoardFen}
                        onChange={(e) => setIncludeBoardFen(e.target.checked)}
                        className="accent-[#58CC02] rounded cursor-pointer shrink-0"
                      />
                      <span className="truncate">
                        See board ({resolvedBoard.contextLabel})
                      </span>
                    </label>
                    <div className="text-[10.5px] font-mono text-[#64748B] dark:text-[#94A3B8] truncate">
                      {resolvedBoard.movesSan.length > 0
                        ? `${resolvedBoard.movesSan.length} plies · Last: ${resolvedBoard.lastMoveSan || ''}`
                        : 'Starting / current position ready'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      void sendMessage(
                        resolvedBoard.movesSan.length > 0
                          ? 'Study this exact board and the moves played so far. What happened, and what is the best next move?'
                          : 'Study this exact board position and tell me the best plan and candidate moves.'
                      )
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-[#2D5A3D] hover:bg-[#234830] disabled:opacity-50 text-white text-[11px] font-display font-bold whitespace-nowrap cursor-pointer shrink-0"
                  >
                    Study Moves
                  </button>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(input);
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage(input);
                    }
                  }}
                  placeholder={
                    resolvedBoard
                      ? 'Ask Natasha about this board or moves...'
                      : 'Ask a chess question or say hi...'
                  }
                  className="flex-1 resize-none rounded-xl bg-[#F7F7F7] dark:bg-[#131F24] border-2 border-[#E5E5E5] dark:border-[#2C3741] focus:border-[#1CB0F6] px-3 py-2 text-xs sm:text-sm font-medium text-[#1E293B] dark:text-white placeholder:text-[#94A3B8] focus:outline-none max-h-24"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  aria-label="Send message to Natasha"
                  className="min-h-[38px] min-w-[38px] px-3 rounded-xl bg-[#58CC02] hover:bg-[#4FB802] border-b-4 border-[#46A302] active:translate-y-[2px] active:border-b-0 disabled:opacity-45 text-white flex items-center justify-center cursor-pointer transition-all shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
});

LoveChessAiChatbot.displayName = 'LoveChessAiChatbot';
