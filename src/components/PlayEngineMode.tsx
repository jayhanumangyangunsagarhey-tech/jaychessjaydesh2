import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import { ArrowLeft, ChevronLeft, ChevronRight, Flag, Lock, Sparkles } from 'lucide-react';
import { BoardThemeId } from '../types/chess';
import { stockfishEngine } from '../engine/stockfishService';
import {
  ASHOK_MOHAN_SHRESTHA_BOT,
  BotSourcePlatform,
  STYLE_MIMIC_BOTS,
  TrainedBotProfile,
  createCustomStyleBot,
  getTrainedBotMove,
  studyPlayerProfileForBot,
} from '../services/botTrainer';
import { playChessSound } from '../utils/sound';
import {
  clearActiveBoardContext,
  publishActiveBoardContext,
} from '../services/activeBoardContext';
import { ChessBoard } from './ChessBoard';
import { PlayerBanner } from './PlayerBanner';
import { ScrollableDropdown } from './ScrollableDropdown';
import { CustomStyleConfig, MatchSidebar, MoveListPanel, OpponentMode } from './MatchSidebar';
import { FamousBotsGallery } from './FamousBotsGallery';
import {
  CHESS_COM_TIME_CONTROLS,
  formatChessClock,
  getTimeControlById,
} from '../constants/timeControls';

interface PlayEngineModeProps {
  boardTheme: BoardThemeId;
  connectedUsername?: string;
  onConnectUsername?: (username: string) => void;
  challengeRequest?: { username: string; nonce: number } | null;
  legendRequest?: { botId: string; nonce: number } | null;
  modeScope?: 'all' | 'bots-only' | 'clone-only';
  onAnalyzePlayedGame: (pgn: string) => void;
  onOpenPlayFriend?: () => void;
}

const BOT_TIERS = [
  { elo: 600, label: '600 · Novice' },
  { elo: 800, label: '800 · Beginner' },
  { elo: 1000, label: '1000 · Casual' },
  { elo: 1200, label: '1200 · Intermediate' },
  { elo: 1400, label: '1400 · Club' },
  { elo: 1600, label: '1600 · Advanced' },
  { elo: 1800, label: '1800 · Expert' },
  { elo: 2200, label: '2200 · Master' },
  { elo: 2600, label: '2600 · Grandmaster' },
];

const TIME_CONTROLS = CHESS_COM_TIME_CONTROLS;

export const PlayEngineMode: React.FC<PlayEngineModeProps> = ({
  boardTheme,
  connectedUsername = '',
  onConnectUsername,
  challengeRequest = null,
  legendRequest = null,
  modeScope = 'all',
  onAnalyzePlayedGame,
  onOpenPlayFriend,
}) => {
  const [opponentMode, setOpponentMode] = useState<OpponentMode>(
    modeScope === 'clone-only' ? 'personal' : 'mimic'
  );
  const [botsView, setBotsView] = useState<'gallery' | 'playing'>(
    modeScope === 'bots-only' ? 'gallery' : 'playing'
  );

  useEffect(() => {
    if (modeScope === 'clone-only') {
      setOpponentMode('personal');
      setBotsView('playing');
    } else if (modeScope === 'bots-only' && opponentMode === 'personal') {
      setOpponentMode('mimic');
    }
  }, [modeScope, opponentMode]);

  // Style-Mimic Bots & Custom Style Lab state
  const [selectedStyleId, setSelectedStyleId] = useState<string>(STYLE_MIMIC_BOTS[0].id);
  const [customStyleConfig, setCustomStyleConfig] = useState({
    elo: 1750,
    aggression: 82,
    gambitHunger: 76,
    endgameGrind: 45,
    queenTradeAversion: 78,
  });

  // Personal Chess.com / Lichess 1-on-1 Clone Bot State
  const initialLinkedRaw = (connectedUsername || '').trim();
  const initialIsLichess = initialLinkedRaw.toLowerCase().startsWith('lichess:');
  const cleanLinkedName = initialIsLichess ? initialLinkedRaw.slice(8).trim() : initialLinkedRaw;

  const [personalPlatform, setPersonalPlatform] = useState<BotSourcePlatform>(
    initialIsLichess ? 'lichess' : 'chesscom'
  );
  const [personalUsername, setPersonalUsername] = useState(cleanLinkedName);
  const [personalBot, setPersonalBot] = useState<TrainedBotProfile | null>(null);
  const [isStudyingPersonal, setIsStudyingPersonal] = useState(false);
  const [personalStudyError, setPersonalStudyError] = useState<string | null>(null);

  useEffect(() => {
    const raw = (connectedUsername || '').trim();
    if (!raw) return;
    const isLichess = raw.toLowerCase().startsWith('lichess:');
    const handle = isLichess ? raw.slice(8).trim() : raw;
    if (!handle) return;
    setPersonalPlatform(isLichess ? 'lichess' : 'chesscom');
    setPersonalUsername(handle);
  }, [connectedUsername]);

  const [botUsedBook, setBotUsedBook] = useState(false);
  const [botMoveReason, setBotMoveReason] = useState<string>('');
  const [botElo, setBotElo] = useState(1200);
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [timeControlId, setTimeControlId] = useState('10+0');

  const [chess, setChess] = useState(() => new Chess());
  const [fen, setFen] = useState(() => new Chess().fen());
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [replayNonce, setReplayNonce] = useState(0);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [gameStatus, setGameStatus] = useState<string>('Your move');
  const [gameOverReason, setGameOverReason] = useState<string | null>(null);

  const [whiteClock, setWhiteClock] = useState(600);
  const [blackClock, setBlackClock] = useState(600);
  const gameIdRef = useRef(0);

  const selectedTc = getTimeControlById(timeControlId);
  const ashokBot = ASHOK_MOHAN_SHRESTHA_BOT;

  const activeMimicBot: TrainedBotProfile = useMemo(
    () =>
      selectedStyleId === 'custom-lab'
        ? createCustomStyleBot(customStyleConfig)
        : STYLE_MIMIC_BOTS.find((b) => b.id === selectedStyleId) ?? STYLE_MIMIC_BOTS[0],
    [selectedStyleId, customStyleConfig]
  );

  const portraitBots = useMemo(
    () => STYLE_MIMIC_BOTS.filter((b) => Boolean(b.avatarUrl)),
    []
  );

  const styleDropdownOptions = useMemo(
    () => [
      ...STYLE_MIMIC_BOTS.map((bot) => ({
        value: bot.id,
        label: bot.name,
        sublabel: bot.tagline,
        badge: `${bot.elo} ELO`,
      })),
      {
        value: 'custom-lab',
        label: 'Custom Style Lab',
        sublabel: 'Configure aggression, gambits & endgame bias',
        badge: `${customStyleConfig.elo} ELO`,
      },
    ],
    [customStyleConfig.elo]
  );

  const engineTierOptions = useMemo(
    () =>
      BOT_TIERS.map((tier) => ({
        value: String(tier.elo),
        label: tier.label,
        badge: `${tier.elo} ELO`,
      })),
    []
  );

  const isPersonalLocked = opponentMode === 'personal' && !personalBot;

  const activeTrainedBot =
    opponentMode === 'mimic'
      ? activeMimicBot
      : opponentMode === 'ashok'
        ? ashokBot
        : opponentMode === 'personal'
          ? personalBot
          : null;

  const activeBotName =
    opponentMode === 'mimic'
      ? activeMimicBot.name
      : opponentMode === 'ashok'
        ? ashokBot.name
        : opponentMode === 'personal'
          ? personalBot
            ? personalBot.name
            : cleanLinkedName
              ? `${cleanLinkedName} Clone`
              : 'YourClonebot'
          : 'Stockfish';

  const activeBotTitle =
    opponentMode === 'mimic'
      ? activeMimicBot.title
      : opponentMode === 'ashok'
        ? ashokBot.title
        : opponentMode === 'personal'
          ? personalBot?.title ?? 'CLONE'
          : 'ENG';

  const activeBotRating =
    opponentMode === 'mimic'
      ? activeMimicBot.elo
      : opponentMode === 'ashok'
        ? ashokBot.elo
        : opponentMode === 'personal'
          ? personalBot?.elo
          : botElo;

  const activeBotTagline =
    opponentMode === 'mimic'
      ? activeMimicBot.tagline || 'Classic grandmaster playing style'
      : opponentMode === 'ashok'
        ? ashokBot.tagline || 'Club style repertoire trained from real games'
        : opponentMode === 'personal'
          ? personalBot?.tagline ||
            (cleanLinkedName
              ? `Linked profile @${cleanLinkedName} (${initialIsLichess ? 'Lichess' : 'Chess.com'}) — tap study to build your 1-on-1 clone`
              : 'Link your Chess.com or Lichess profile to study moves & mistakes 1-on-1')
          : `Engine evaluation strength (${botElo} ELO)`;

  const activeBotAvatarUrl =
    opponentMode === 'stockfish' ? null : activeTrainedBot?.avatarUrl ?? null;

  const activeBotAvatarCredit =
    opponentMode === 'stockfish'
      ? 'Love Chess clay emblem'
      : activeTrainedBot?.avatarCredit ?? 'Love Chess clay emblem fallback';

  const startNewGame = (
    nextColor: 'w' | 'b' = playerColor,
    nextTcId: string = timeControlId,
    nextMode: OpponentMode = opponentMode,
    overrideBot?: TrainedBotProfile | null,
    overrideElo?: number
  ) => {
    gameIdRef.current += 1;
    const tc = getTimeControlById(nextTcId);
    const fresh = new Chess();

    const targetElo = overrideElo ?? botElo;
    const pBot = overrideBot !== undefined ? overrideBot : personalBot;
    const mimicTarget =
      overrideBot !== undefined && nextMode === 'mimic' && overrideBot
        ? overrideBot
        : activeMimicBot;

    const oppLabel =
      nextMode === 'mimic'
        ? mimicTarget.botName
        : nextMode === 'ashok'
          ? ashokBot.botName
          : nextMode === 'personal'
            ? pBot?.botName || 'Your Clone Bot'
            : `Stockfish (${targetElo})`;
    const oppElo =
      nextMode === 'mimic'
        ? mimicTarget.avgRating
        : nextMode === 'ashok'
          ? ashokBot.avgRating
          : nextMode === 'personal'
            ? pBot?.avgRating || 1600
            : targetElo;

    fresh.setHeader('White', nextColor === 'w' ? 'You' : oppLabel);
    fresh.setHeader('Black', nextColor === 'b' ? 'You' : oppLabel);
    fresh.setHeader(nextColor === 'w' ? 'BlackElo' : 'WhiteElo', String(oppElo));
    fresh.setHeader('Event', `Play vs ${oppLabel}`);

    setChess(fresh);
    setFen(fresh.fen());
    setLastMove(null);
    setViewPly(null);
    setGameOverReason(null);
    setIsBotThinking(false);
    setBotUsedBook(false);
    setBotMoveReason('');
    setWhiteClock(tc.baseSec);
    setBlackClock(tc.baseSec);

    if (nextMode === 'personal' && !pBot) {
      setGameStatus(
        cleanLinkedName
          ? `Study @${cleanLinkedName}'s games to unlock ${cleanLinkedName} Clone`
          : 'Link your Profile first to unlock YourClonebot'
      );
      return;
    }

    setGameStatus(nextColor === 'w' ? 'Your move' : `${oppLabel} is thinking...`);

    if (nextColor === 'b') {
      triggerBotReply(fresh, gameIdRef.current, nextMode, targetElo, tc.inc, pBot, mimicTarget);
    }
  };

  const evaluateGameEnd = (c: Chess): string | null => {
    if (c.isCheckmate()) {
      const winner = c.turn() === 'w' ? 'Black' : 'White';
      c.setHeader('Result', c.turn() === 'w' ? '0-1' : '1-0');
      playChessSound('gameover');
      return `Checkmate — ${winner} wins!`;
    }
    if (c.isStalemate()) {
      c.setHeader('Result', '1/2-1/2');
      playChessSound('gameover');
      return 'Draw by stalemate.';
    }
    if (c.isThreefoldRepetition()) {
      c.setHeader('Result', '1/2-1/2');
      playChessSound('gameover');
      return 'Draw by threefold repetition.';
    }
    if (c.isInsufficientMaterial()) {
      c.setHeader('Result', '1/2-1/2');
      playChessSound('gameover');
      return 'Draw by insufficient material.';
    }
    if (c.isDraw()) {
      c.setHeader('Result', '1/2-1/2');
      playChessSound('gameover');
      return 'Draw by 50-move rule.';
    }
    return null;
  };

  const triggerBotReply = async (
    currentChess: Chess,
    activeGameId: number,
    mode: OpponentMode,
    elo: number,
    incSec: number,
    pBot: TrainedBotProfile | null = personalBot,
    mBot: TrainedBotProfile = activeMimicBot
  ) => {
    if (currentChess.isGameOver()) return;
    const trainedProfile =
      mode === 'mimic' ? mBot : mode === 'ashok' ? ashokBot : mode === 'personal' ? pBot : null;
    if (mode === 'personal' && !trainedProfile) return;

    setIsBotThinking(true);
    setGameStatus(
      trainedProfile
        ? `${trainedProfile.botName} is thinking...`
        : 'Stockfish is thinking...'
    );

    const startMs = Date.now();
    let uci = '';
    let fromBook = false;
    let reason = '';

    if (trainedProfile) {
      const choice = await getTrainedBotMove(currentChess.fen(), trainedProfile);
      uci = choice.uci;
      fromBook = choice.fromBook;
      reason = choice.reason;
    } else {
      uci = await stockfishEngine.getBotMove(currentChess.fen(), {
        elo,
        movetimeMs: 450,
      });
    }

    const elapsed = Date.now() - startMs;
    if (elapsed < 400) {
      await new Promise((r) => setTimeout(r, 400 - elapsed));
    }

    if (activeGameId !== gameIdRef.current) return;

    try {
      const botColor = currentChess.turn();
      const move = currentChess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });

      if (move) {
        if (incSec > 0) {
          if (botColor === 'w') setWhiteClock((s) => s + incSec);
          else setBlackClock((s) => s + incSec);
        }

        if (currentChess.isCheck()) playChessSound('check');
        else if (move.isKingsideCastle() || move.isQueensideCastle()) playChessSound('castle');
        else if (move.captured) playChessSound('capture');
        else playChessSound('move');

        setFen(currentChess.fen());
        setLastMove({ from: move.from, to: move.to });
        setViewPly(null);
        setReplayNonce((n) => n + 1);
        setBotUsedBook(fromBook);
        setBotMoveReason(reason);

        const ended = evaluateGameEnd(currentChess);
        if (ended) {
          setGameOverReason(ended);
          setGameStatus(ended);
        } else {
          setGameStatus(
            reason
              ? `Your move · ${reason} (${move.san})`
              : 'Your move'
          );
        }
      }
    } catch {
      // ignore
    } finally {
      if (activeGameId === gameIdRef.current) {
        setIsBotThinking(false);
      }
    }
  };

  const handlePlayerMove = ({
    from,
    to,
    promotion,
  }: {
    from: Square;
    to: Square;
    promotion?: PieceSymbol;
  }) => {
    if (isPersonalLocked || isBotThinking || gameOverReason) return false;
    if (chess.turn() !== playerColor) return false;

    try {
      const move = chess.move({ from, to, promotion });
      if (!move) return false;

      if (selectedTc.inc > 0) {
        if (playerColor === 'w') setWhiteClock((s) => s + selectedTc.inc);
        else setBlackClock((s) => s + selectedTc.inc);
      }

      if (chess.isCheck()) playChessSound('check');
      else if (move.isKingsideCastle() || move.isQueensideCastle()) playChessSound('castle');
      else if (move.captured) playChessSound('capture');
      else playChessSound('move');

      setFen(chess.fen());
      setLastMove({ from: move.from, to: move.to });
      setViewPly(null);
      setReplayNonce((n) => n + 1);

      const ended = evaluateGameEnd(chess);
      if (ended) {
        setGameOverReason(ended);
        setGameStatus(ended);
        return true;
      }

      triggerBotReply(
        chess,
        gameIdRef.current,
        opponentMode,
        botElo,
        selectedTc.inc,
        personalBot,
        activeMimicBot
      );
      return true;
    } catch {
      return false;
    }
  };

  const handleBuildPersonalBot = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = personalUsername.trim();
    const platformName = personalPlatform === 'lichess' ? 'Lichess' : 'Chess.com';
    if (!clean) {
      setPersonalStudyError(`Enter your ${platformName} username first.`);
      return;
    }
    setIsStudyingPersonal(true);
    setPersonalStudyError(null);

    try {
      const cloned = await studyPlayerProfileForBot(
        clean,
        personalPlatform,
        `${clean} 1-on-1 Clone`,
        100
      );
      setPersonalBot(cloned);
      setOpponentMode('personal');
      onConnectUsername?.(personalPlatform === 'lichess' ? `lichess:${clean}` : clean);
      startNewGame(playerColor, timeControlId, 'personal', cloned);
    } catch (err) {
      setPersonalStudyError(
        err instanceof Error
          ? err.message
          : `Unable to study ${platformName} games for that username.`
      );
    } finally {
      setIsStudyingPersonal(false);
    }
  };

  useEffect(() => {
    if (!challengeRequest?.username) return;
    const rawTarget = challengeRequest.username.trim();
    if (!rawTarget) return;

    const isLichessPrefixed = rawTarget.toLowerCase().startsWith('lichess:');
    const targetPlatform: BotSourcePlatform = isLichessPrefixed ? 'lichess' : personalPlatform;
    const target = isLichessPrefixed ? rawTarget.slice('lichess:'.length).trim() : rawTarget;
    if (!target) return;

    if (!isLichessPrefixed && (target.toLowerCase() === 'ashokmohan' || target.toLowerCase() === 'ashok')) {
      setOpponentMode('ashok');
      startNewGame(playerColor, timeControlId, 'ashok');
      return;
    }

    setPersonalPlatform(targetPlatform);
    setPersonalUsername(target);
    setOpponentMode('personal');
    setIsStudyingPersonal(true);
    setPersonalStudyError(null);

    studyPlayerProfileForBot(target, targetPlatform, `${target} 1-on-1 Clone`, 100)
      .then((cloned) => {
        setPersonalBot(cloned);
        startNewGame(playerColor, timeControlId, 'personal', cloned);
      })
      .catch((err) => {
        setPersonalStudyError(
          err instanceof Error
            ? err.message
            : `Unable to study ${targetPlatform === 'lichess' ? 'Lichess' : 'Chess.com'} games for that username.`
        );
      })
      .finally(() => {
        setIsStudyingPersonal(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeRequest?.nonce]);

  useEffect(() => {
    if (!legendRequest?.botId) return;
    const match = STYLE_MIMIC_BOTS.find((b) => b.id === legendRequest.botId);
    if (!match) return;
    setSelectedStyleId(match.id);
    setOpponentMode('mimic');
    setBotsView('playing');
    startNewGame(playerColor, timeControlId, 'mimic', match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legendRequest?.nonce]);

  useEffect(() => {
    if (
      selectedTc.baseSec === 0 ||
      gameOverReason ||
      isPersonalLocked ||
      chess.history().length === 0
    ) {
      return;
    }

    const timer = setInterval(() => {
      const turn = chess.turn();
      if (turn === 'w') {
        setWhiteClock((prev) => {
          if (prev <= 1) {
            setGameOverReason('Time out — Black wins!');
            setGameStatus('Time out — Black wins!');
            chess.setHeader('Result', '0-1');
            playChessSound('gameover');
            return 0;
          }
          return prev - 1;
        });
      } else {
        setBlackClock((prev) => {
          if (prev <= 1) {
            setGameOverReason('Time out — White wins!');
            setGameStatus('Time out — White wins!');
            chess.setHeader('Result', '1-0');
            playChessSound('gameover');
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [chess, selectedTc.baseSec, gameOverReason, isPersonalLocked]);

  const formatClock = formatChessClock;

  const handleResign = useCallback(() => {
    if (gameOverReason || isPersonalLocked) return;
    const winner = playerColor === 'w' ? 'Black' : 'White';
    chess.setHeader('Result', playerColor === 'w' ? '0-1' : '1-0');
    playChessSound('gameover');
    setGameOverReason(`You resigned — ${winner} wins.`);
    setGameStatus(`You resigned — ${winner} wins.`);
  }, [gameOverReason, isPersonalLocked, playerColor, chess]);

  const historySans = useMemo(() => chess.history(), [chess, fen]);
  const moveFrames = useMemo(() => {
    const frames: Array<{ fen: string; lastMove: { from: Square; to: Square } | null }> = [
      { fen: new Chess().fen(), lastMove: null },
    ];
    const sim = new Chess();
    for (const m of chess.history({ verbose: true })) {
      try {
        const mv = sim.move({ from: m.from, to: m.to, promotion: m.promotion });
        if (mv) {
          frames.push({ fen: sim.fen(), lastMove: { from: mv.from, to: mv.to } });
        }
      } catch {
        break;
      }
    }
    return frames;
  }, [chess, fen]);

  const maxPly = Math.max(0, moveFrames.length - 1);
  const activePly = viewPly !== null ? Math.min(viewPly, maxPly) : maxPly;
  const isViewingLive = viewPly === null || viewPly >= maxPly;
  const displayFrame = moveFrames[activePly] ?? { fen, lastMove };

  const handleSelectPly = useCallback(
    (ply: number) => {
      const clamped = Math.max(0, Math.min(ply, maxPly));
      setViewPly(clamped >= maxPly ? null : clamped);
    },
    [maxPly]
  );

  const handleStepBackward = useCallback(() => {
    if (maxPly <= 0) return;
    const target = Math.max(0, activePly - 1);
    setViewPly(target >= maxPly ? null : target);
  }, [activePly, maxPly]);

  const handleStepForward = useCallback(() => {
    if (viewPly === null) return;
    const target = activePly + 1;
    setViewPly(target >= maxPly ? null : target);
  }, [activePly, maxPly, viewPly]);

  const movePairs = useMemo(() => {
    const pairs: Array<{ num: number; w?: string; b?: string }> = [];
    for (let i = 0; i < historySans.length; i += 2) {
      pairs.push({ num: Math.floor(i / 2) + 1, w: historySans[i], b: historySans[i + 1] });
    }
    return pairs;
  }, [historySans]);

  useEffect(() => {
    if (isPersonalLocked) {
      clearActiveBoardContext('play-engine');
      return;
    }
    publishActiveBoardContext({
      sourceKey: 'play-engine',
      fen,
      movesSan: historySans,
      lastMoveSan: historySans[historySans.length - 1],
      contextLabel: `Play vs ${activeBotName}`,
      playerColor,
      pgn: chess.pgn(),
    });
  }, [isPersonalLocked, fen, historySans, activeBotName, playerColor, chess]);

  useEffect(() => {
    return () => clearActiveBoardContext('play-engine');
  }, []);

  const handleNewMatchClick = useCallback(() => {
    startNewGame(playerColor, timeControlId, opponentMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerColor, timeControlId, opponentMode, botElo, personalBot, activeMimicBot]);

  const handleSelectMode = useCallback(
    (tabId: OpponentMode) => {
      setOpponentMode(tabId);
      if (tabId === 'mimic') {
        startNewGame(playerColor, timeControlId, 'mimic', activeMimicBot);
      } else {
        startNewGame(playerColor, timeControlId, tabId);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playerColor, timeControlId, activeMimicBot, botElo, personalBot]
  );

  const handleSelectPortraitBot = useCallback(
    (gm: TrainedBotProfile) => {
      setSelectedStyleId(gm.id);
      startNewGame(playerColor, timeControlId, 'mimic', gm);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playerColor, timeControlId]
  );

  const handleChangeStyleDropdown = useCallback(
    (val: string) => {
      setSelectedStyleId(val);
      if (val === 'custom-lab') {
        const bot = createCustomStyleBot(customStyleConfig);
        startNewGame(playerColor, timeControlId, 'mimic', bot);
      } else {
        const bot = STYLE_MIMIC_BOTS.find((b) => b.id === val);
        if (bot) startNewGame(playerColor, timeControlId, 'mimic', bot);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [customStyleConfig, playerColor, timeControlId]
  );

  const handleChangeCustomStyle = useCallback(
    (key: keyof CustomStyleConfig, value: number) => {
      setCustomStyleConfig((prev) => ({
        ...prev,
        [key]: value,
      }));
    },
    []
  );

  const handleChangeEngineLevel = useCallback(
    (val: string) => {
      const nextElo = Number(val);
      setBotElo(nextElo);
      startNewGame(playerColor, timeControlId, 'stockfish', null, nextElo);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playerColor, timeControlId]
  );

  const handleReviewClick = useCallback(() => {
    onAnalyzePlayedGame(chess.pgn());
  }, [onAnalyzePlayedGame, chess]);

  const galleryBots = useMemo(
    () => [...STYLE_MIMIC_BOTS, ashokBot],
    [ashokBot]
  );

  const handleLaunchGalleryBot = useCallback(
    (bot: TrainedBotProfile, color: 'w' | 'b' = 'w', tcId: string = '10+0') => {
      const nextMode: OpponentMode = bot.id === ashokBot.id ? 'ashok' : 'mimic';
      if (nextMode === 'mimic') setSelectedStyleId(bot.id);
      setPlayerColor(color);
      setTimeControlId(tcId);
      setOpponentMode(nextMode);
      setBotsView('playing');
      startNewGame(color, tcId, nextMode, bot);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ashokBot.id]
  );

  const handleLaunchGalleryStockfish = useCallback(
    (elo: number, color: 'w' | 'b' = 'w', tcId: string = '10+0') => {
      setBotElo(elo);
      setPlayerColor(color);
      setTimeControlId(tcId);
      setOpponentMode('stockfish');
      setBotsView('playing');
      startNewGame(color, tcId, 'stockfish', null, elo);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const flipped = playerColor === 'b';
  const topColor = flipped ? 'w' : 'b';
  const bottomColor = flipped ? 'b' : 'w';

  // Play Bot Tab: Famous Players clay gallery
  if (modeScope === 'bots-only' && botsView === 'gallery') {
    return (
      <FamousBotsGallery
        bots={galleryBots}
        onPlayBot={handleLaunchGalleryBot}
        onPlayStockfish={handleLaunchGalleryStockfish}
        onOpenPlayFriend={onOpenPlayFriend}
      />
    );
  }

  // Play Bot Tab active match: pure board + moves played + Resign & Ask Coach to Review below board in clay housing
  if (modeScope === 'bots-only' && botsView === 'playing') {
    return (
      <div className="max-w-[1100px] mx-auto w-full px-2 sm:px-4 pt-2 pb-24 lg:pb-8 space-y-3">
        <div className="max-w-[min(96vw,680px)] lg:max-w-full mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setBotsView('gallery')}
            className="min-h-[42px] px-3.5 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#DFD5C1] dark:border-[#3A332C] border-b-[4px] border-b-[#CEC3AD] dark:border-b-[#12100E] text-xs font-display font-extrabold text-[#241E18] dark:text-[#F5EFE4] inline-flex items-center gap-1.5 hover:bg-[#F2ECE0] dark:hover:bg-[#312B25] active:translate-y-[2px] cursor-pointer transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Bots</span>
          </button>
          <span className="text-xs font-mono font-bold text-[#6E6253] dark:text-[#B9B0A2] px-3 py-1.5 rounded-xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#DFD5C1] dark:border-[#3A332C] tabular-nums">
            {selectedTc.shortLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-3 lg:gap-5 items-start">
          <div className="board-col w-full max-w-[min(96vw,680px)] lg:w-[min(calc(100dvh-165px),100%,680px)] lg:max-w-full mx-auto space-y-2 rounded-[26px] bg-[#EFE9DD] dark:bg-[#1E1B18] border border-white/85 dark:border-[#342F2A] border-b-[5px] border-b-[#D5CCB9] dark:border-b-[#110F0D] p-2.5 sm:p-3.5 shadow-[0_18px_40px_-18px_rgba(38,28,14,0.28)]">
            <PlayerBanner
              player={{
                username: topColor === playerColor ? 'You' : activeBotName,
                rating: topColor === playerColor ? undefined : activeBotRating,
                title: topColor === playerColor ? undefined : 'BOT',
                avatar:
                  topColor !== playerColor && activeTrainedBot
                    ? activeTrainedBot.avatarUrl ?? undefined
                    : undefined,
              }}
              color={topColor}
              isTurn={!isPersonalLocked && !gameOverReason && chess.turn() === topColor}
              clockText={
                selectedTc.baseSec > 0
                  ? formatClock(topColor === 'w' ? whiteClock : blackClock)
                  : undefined
              }
            />

            <ChessBoard
              fen={displayFrame.fen}
              flipped={flipped}
              theme={boardTheme}
              interactive={!isBotThinking && !gameOverReason && isViewingLive}
              allowedColor={playerColor}
              lastMove={displayFrame.lastMove}
              replayNonce={replayNonce}
              onMove={handlePlayerMove}
            />

            <PlayerBanner
              player={{
                username: bottomColor === playerColor ? 'You' : activeBotName,
                rating: bottomColor === playerColor ? undefined : activeBotRating,
                title: bottomColor === playerColor ? undefined : 'BOT',
                avatar:
                  bottomColor !== playerColor && activeTrainedBot
                    ? activeTrainedBot.avatarUrl ?? undefined
                    : undefined,
              }}
              color={bottomColor}
              isTurn={!isPersonalLocked && !gameOverReason && chess.turn() === bottomColor}
              clockText={
                selectedTc.baseSec > 0
                  ? formatClock(bottomColor === 'w' ? whiteClock : blackClock)
                  : undefined
              }
            />

            {/* Backward / Forward move navigation */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleStepBackward}
                disabled={activePly <= 0}
                aria-label="Previous move"
                className="flex-1 min-h-[40px] px-3 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] hover:bg-[#F2ECE0] dark:hover:bg-[#312B25] border border-[#DFD5C1] dark:border-[#3A332C] border-b-[3px] border-b-[#CEC3AD] dark:border-b-[#12100E] active:translate-y-[1px] text-xs font-display font-extrabold text-[#241E18] dark:text-[#F5EFE4] disabled:opacity-40 inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-default transition-all"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev</span>
              </button>
              <span className="px-2.5 text-[11px] font-mono font-bold text-[#6E6253] dark:text-[#B9B0A2] tabular-nums shrink-0">
                {activePly}/{maxPly}
              </span>
              <button
                type="button"
                onClick={handleStepForward}
                disabled={isViewingLive}
                aria-label="Next move"
                className="flex-1 min-h-[40px] px-3 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] hover:bg-[#F2ECE0] dark:hover:bg-[#312B25] border border-[#DFD5C1] dark:border-[#3A332C] border-b-[3px] border-b-[#CEC3AD] dark:border-b-[#12100E] active:translate-y-[1px] text-xs font-display font-extrabold text-[#241E18] dark:text-[#F5EFE4] disabled:opacity-40 inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-default transition-all"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {gameOverReason && (
              <div className="rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#DFD5C1] dark:border-[#3A332C] border-b-[4px] border-b-[#CEC3AD] dark:border-b-[#12100E] px-3.5 py-2.5 text-center text-xs sm:text-sm font-display font-extrabold text-[#241E18] dark:text-[#F0C86B]">
                {gameOverReason}
              </div>
            )}

            {/* Resign & Ask Coach to Review directly below the chessboard */}
            <div className="grid grid-cols-[minmax(96px,34%)_1fr] sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleResign}
                disabled={Boolean(gameOverReason)}
                className="min-h-[44px] px-2.5 sm:px-3 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1E1E] border border-[#DFD5C1] dark:border-[#3A332C] border-b-[4px] border-b-[#CEC3AD] dark:border-b-[#12100E] active:translate-y-[2px] text-xs sm:text-sm font-display font-extrabold text-[#B91C1C] dark:text-[#FCA5A5] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default transition-all whitespace-nowrap"
              >
                <Flag className="w-4 h-4 shrink-0" />
                <span>Resign</span>
              </button>
              <button
                type="button"
                onClick={handleReviewClick}
                disabled={historySans.length === 0}
                className="min-h-[44px] px-2.5 sm:px-3 rounded-2xl bg-[#E8BE5E] hover:bg-[#F0C86B] border border-[#FCE19C] border-b-[4px] border-b-[#B58927] active:translate-y-[2px] text-[#281D06] disabled:opacity-45 text-xs sm:text-sm font-display font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default transition-all whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span className="truncate">Ask Coach to Review</span>
              </button>
            </div>
          </div>

          <div className="w-full max-w-[min(96vw,680px)] lg:max-w-full mx-auto">
            <MoveListPanel
              moveCount={historySans.length}
              movePairs={movePairs}
              isPersonalLocked={false}
              currentPly={activePly}
              onSelectPly={handleSelectPly}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto w-full px-2 sm:px-4 py-2.5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_360px] gap-3 lg:gap-5 items-start">
      <div className="board-col w-full max-w-[min(96vw,720px)] lg:w-[min(calc(100dvh-150px),100%,720px)] lg:max-w-full lg:min-w-[400px] mx-auto space-y-1.5">
        <PlayerBanner
          player={{
            username: topColor === playerColor ? 'You' : activeBotName,
            rating: topColor === playerColor ? undefined : activeBotRating,
            title: topColor === playerColor ? undefined : 'BOT',
            avatar:
              topColor !== playerColor && activeTrainedBot
                ? activeTrainedBot.avatarUrl ?? undefined
                : undefined,
          }}
          color={topColor}
          isTurn={!isPersonalLocked && !gameOverReason && chess.turn() === topColor}
          clockText={
            selectedTc.baseSec > 0
              ? formatClock(topColor === 'w' ? whiteClock : blackClock)
              : undefined
          }
        />

        <div className="relative">
          <ChessBoard
            fen={displayFrame.fen}
            flipped={flipped}
            theme={boardTheme}
            interactive={!isPersonalLocked && !isBotThinking && !gameOverReason && isViewingLive}
            autoCenterOnMount={!isPersonalLocked}
            allowedColor={playerColor}
            lastMove={displayFrame.lastMove}
            replayNonce={replayNonce}
            onMove={handlePlayerMove}
          />

          {isPersonalLocked && (
            <div className="absolute inset-0 z-30 rounded-2xl bg-black/65 flex items-center justify-center p-6">
              <div className="max-w-sm bg-white dark:bg-[#1B2B34] border-2 border-[#DCE2E8] dark:border-[#2A3E4A] border-b-4 rounded-2xl p-6 text-center space-y-3 shadow-2xl">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-[#E8F7FE] dark:bg-[#1CB0F6]/20 flex items-center justify-center">
                  <Lock className="w-6 h-6 text-[#1CB0F6]" />
                </div>
                <h3 className="text-lg font-display font-black text-[#1E293B] dark:text-white">
                  Link your Profile first
                </h3>
                <p className="text-xs font-bold text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  Link your Chess.com or Lichess profile on the right to study your openings, mistakes, and moves 1-on-1 before playing YourClonebot.
                </p>
              </div>
            </div>
          )}
        </div>

        <PlayerBanner
          player={{
            username: bottomColor === playerColor ? 'You' : activeBotName,
            rating: bottomColor === playerColor ? undefined : activeBotRating,
            title: bottomColor === playerColor ? undefined : 'BOT',
            avatar:
              bottomColor !== playerColor && activeTrainedBot
                ? activeTrainedBot.avatarUrl ?? undefined
                : undefined,
          }}
          color={bottomColor}
          isTurn={!isPersonalLocked && !gameOverReason && chess.turn() === bottomColor}
          clockText={
            selectedTc.baseSec > 0
              ? formatClock(bottomColor === 'w' ? whiteClock : blackClock)
              : undefined
          }
        />

        {/* Backward / Forward move navigation */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={handleStepBackward}
            disabled={activePly <= 0}
            aria-label="Previous move"
            className="flex-1 min-h-[40px] px-3 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] hover:bg-[#F2ECE0] dark:hover:bg-[#312B25] border border-[#DFD5C1] dark:border-[#3A332C] border-b-[3px] border-b-[#CEC3AD] dark:border-b-[#12100E] active:translate-y-[1px] text-xs font-display font-extrabold text-[#241E18] dark:text-[#F5EFE4] disabled:opacity-40 inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-default transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>
          <span className="px-2.5 text-[11px] font-mono font-bold text-[#6E6253] dark:text-[#B9B0A2] tabular-nums shrink-0">
            {activePly}/{maxPly}
          </span>
          <button
            type="button"
            onClick={handleStepForward}
            disabled={isViewingLive}
            aria-label="Next move"
            className="flex-1 min-h-[40px] px-3 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] hover:bg-[#F2ECE0] dark:hover:bg-[#312B25] border border-[#DFD5C1] dark:border-[#3A332C] border-b-[3px] border-b-[#CEC3AD] dark:border-b-[#12100E] active:translate-y-[1px] text-xs font-display font-extrabold text-[#241E18] dark:text-[#F5EFE4] disabled:opacity-40 inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-default transition-all"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {gameOverReason && (
          <div className="rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] border border-[#DFD5C1] dark:border-[#3A332C] border-b-[4px] border-b-[#CEC3AD] dark:border-b-[#12100E] px-3.5 py-2.5 text-center text-xs sm:text-sm font-display font-extrabold text-[#241E18] dark:text-[#F0C86B]">
            {gameOverReason}
          </div>
        )}

        {/* Resign & Ask Coach to Review directly below the chessboard in bot matches */}
        <div className="grid grid-cols-[minmax(96px,34%)_1fr] sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleResign}
            disabled={Boolean(gameOverReason) || isPersonalLocked}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-2xl bg-[#FAF6ED] dark:bg-[#26221E] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1E1E] border border-[#DFD5C1] dark:border-[#3A332C] border-b-[4px] border-b-[#CEC3AD] dark:border-b-[#12100E] active:translate-y-[2px] text-xs sm:text-sm font-display font-extrabold text-[#B91C1C] dark:text-[#FCA5A5] disabled:opacity-45 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default transition-all whitespace-nowrap"
          >
            <Flag className="w-4 h-4 shrink-0" />
            <span>Resign</span>
          </button>
          <button
            type="button"
            onClick={handleReviewClick}
            disabled={historySans.length === 0}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-2xl bg-[#E8BE5E] hover:bg-[#F0C86B] border border-[#FCE19C] border-b-[4px] border-b-[#B58927] active:translate-y-[2px] text-[#281D06] disabled:opacity-45 text-xs sm:text-sm font-display font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-default transition-all whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate">Ask Coach to Review</span>
          </button>
        </div>

        {/* Play As & Time Control directly below the board */}
        <div className="bg-white dark:bg-[#1B2B34] border-2 border-[#DCE2E8] dark:border-[#2A3E4A] border-b-4 rounded-2xl p-3.5 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label className="block text-xs font-display font-black text-[#1E293B] dark:text-[#F1F5F9]">
              Play As
            </label>
            <ScrollableDropdown
              options={[
                { value: 'w', label: 'White (First Move)', swatch: '#FFFFFF' },
                { value: 'b', label: 'Black (Respond)', swatch: '#1E293B' },
              ]}
              value={playerColor}
              onChange={(val) => {
                const c = val === 'b' ? 'b' : 'w';
                setPlayerColor(c);
                startNewGame(c, timeControlId, opponentMode);
              }}
              ariaLabel="Play As Color"
              variant="compact"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-display font-black text-[#1E293B] dark:text-[#F1F5F9]">
              Time Control
            </label>
            <ScrollableDropdown
              options={TIME_CONTROLS.map((tc) => ({
                value: tc.id,
                label: tc.label,
                sublabel: tc.baseSec === 0 ? 'No clock' : `${tc.baseSec / 60} min + ${tc.inc}s`,
              }))}
              value={timeControlId}
              onChange={(val) => {
                setTimeControlId(val);
                startNewGame(playerColor, val, opponentMode);
              }}
              ariaLabel="Time Control"
              variant="compact"
            />
          </div>
        </div>
      </div>

      <MatchSidebar
        activeBotName={activeBotName}
        activeBotTitle={activeBotTitle}
        activeBotElo={activeBotRating}
        activeBotTagline={activeBotTagline}
        activeBotAvatarUrl={activeBotAvatarUrl}
        activeBotAvatarCredit={activeBotAvatarCredit}
        playerColor={playerColor}
        botUsedBook={botUsedBook}
        gameStatus={gameStatus}
        isPersonalLocked={isPersonalLocked}
        modeScope={modeScope}
        opponentMode={opponentMode}
        portraitBots={portraitBots}
        selectedStyleId={selectedStyleId}
        styleDropdownOptions={styleDropdownOptions}
        engineTierOptions={engineTierOptions}
        customStyleConfig={customStyleConfig}
        activeMimicBot={activeMimicBot}
        ashokBot={ashokBot}
        personalBot={personalBot}
        personalPlatform={personalPlatform}
        personalUsername={personalUsername}
        isStudyingPersonal={isStudyingPersonal}
        personalStudyError={personalStudyError}
        botElo={botElo}
        moveCount={historySans.length}
        movePairs={movePairs}
        currentPly={activePly}
        onSelectPly={handleSelectPly}
        gameOverReason={gameOverReason}
        onNewMatch={handleNewMatchClick}
        onSelectMode={handleSelectMode}
        onSelectPortraitBot={handleSelectPortraitBot}
        onChangeStyleDropdown={handleChangeStyleDropdown}
        onChangeCustomStyle={handleChangeCustomStyle}
        onChangePersonalPlatform={setPersonalPlatform}
        onChangePersonalUsername={setPersonalUsername}
        onBuildPersonalBot={handleBuildPersonalBot}
        onChangeEngineLevel={handleChangeEngineLevel}
        onResign={handleResign}
        onReview={handleReviewClick}
      />
    </div>
  );
};
