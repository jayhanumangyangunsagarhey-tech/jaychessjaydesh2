import { Chess } from 'chess.js';
import { EngineEvaluation, EngineLine } from '../types/chess';

interface AnalyzeOptions {
  depth?: number;
  movetimeMs?: number;
  multiPv?: number;
  onUpdate?: (evalResult: EngineEvaluation) => void;
  signal?: AbortSignal;
}

interface BotMoveOptions {
  elo: number; // 400 to 2800
  movetimeMs?: number;
}

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

function scoreBoardFallback(c: Chess): number {
  if (c.isCheckmate()) {
    return c.turn() === 'w' ? -9900 : 9900;
  }
  if (c.isDraw() || c.isStalemate() || c.isInsufficientMaterial() || c.isThreefoldRepetition()) {
    return 0;
  }
  let total = 0;
  const board = c.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = board[r][f];
      if (!sq) continue;
      const val = PIECE_VALUES[sq.type] ?? 0;
      const centerBonus =
        sq.type === 'k'
          ? 0
          : (r >= 2 && r <= 5 && f >= 2 && f <= 5 ? 8 : 0) +
            (r >= 3 && r <= 4 && f >= 3 && f <= 4 ? 10 : 0);
      const signed = sq.color === 'w' ? val + centerBonus : -(val + centerBonus);
      total += signed;
    }
  }
  return total;
}

function alphaBetaFallback(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  if (depth === 0 || chess.isGameOver()) {
    return scoreBoardFallback(chess);
  }

  const moves = chess.moves({ verbose: true });
  moves.sort((a, b) => (b.captured ? 10 : 0) - (a.captured ? 10 : 0));

  if (maximizingWhite) {
    let best = -Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = alphaBetaFallback(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = alphaBetaFallback(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

// Fallback evaluator only if Stockfish WASM worker cannot initialize in restricted environments
function fallbackEvaluatePosition(fen: string): EngineEvaluation {
  const chess = new Chess(fen);
  const turn = chess.turn();

  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) {
    const cp = scoreBoardFallback(chess);
    return {
      cp,
      mate: chess.isCheckmate() ? (turn === 'w' ? -1 : 1) : null,
      bestMoveUci: '',
      pvUci: [],
      depth: 1,
      lines: [],
      engineName: 'fallback',
    };
  }

  const candidates: Array<{ move: (typeof moves)[0]; score: number }> = [];
  for (const m of moves) {
    chess.move(m);
    const sc = alphaBetaFallback(chess, 1, -Infinity, Infinity, turn !== 'w');
    chess.undo();
    candidates.push({ move: m, score: sc });
  }

  candidates.sort((a, b) => (turn === 'w' ? b.score - a.score : a.score - b.score));
  const best = candidates[0];
  const topLines: EngineLine[] = candidates.slice(0, 2).map((c, idx) => ({
    multipv: idx + 1,
    cp: c.score,
    mate: null,
    depth: 2,
    pvUci: [`${c.move.from}${c.move.to}${c.move.promotion ?? ''}`],
    bestMoveUci: `${c.move.from}${c.move.to}${c.move.promotion ?? ''}`,
  }));

  return {
    cp: best.score,
    mate: null,
    bestMoveUci: `${best.move.from}${best.move.to}${best.move.promotion ?? ''}`,
    pvUci: [`${best.move.from}${best.move.to}${best.move.promotion ?? ''}`],
    depth: 2,
    lines: topLines,
    engineName: 'fallback',
  };
}

class StockfishEngineManager {
  private worker: Worker | null = null;
  private ready = false;
  private initPromise: Promise<boolean> | null = null;
  private listeners = new Set<(line: string) => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private currentMultiPv = 1;
  private currentElo: number | null = null;
  private currentLimitStrength = false;
  private isSearching = false;

  private async ensureInitialized(): Promise<boolean> {
    if (this.ready && this.worker) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<boolean>((resolve) => {
      if (typeof Worker === 'undefined') {
        resolve(false);
        return;
      }

      try {
        const worker = new Worker('/engine/stockfish-19-lite-single.js');
        this.worker = worker;

        let resolved = false;
        const timeout = setTimeout(() => {
          if (!resolved) {
            resolved = true;
            this.worker = null;
            this.ready = false;
            resolve(false);
          }
        }, 20000);

        const handleLine = (ev: MessageEvent) => {
          const raw = typeof ev.data === 'string' ? ev.data : String(ev.data ?? '');
          const lines = raw.split(/\r?\n/);
          for (const line of lines) {
            if (!line) continue;
            if (!resolved && line.includes('uciok')) {
              worker.postMessage('setoption name Hash value 64');
              worker.postMessage('isready');
            } else if (!resolved && line.includes('readyok')) {
              resolved = true;
              clearTimeout(timeout);
              this.ready = true;
              resolve(true);
            }
            for (const cb of this.listeners) {
              cb(line);
            }
          }
        };

        worker.onmessage = handleLine;
        worker.onerror = () => {
          if (!resolved) {
            resolved = true;
            clearTimeout(timeout);
            this.worker = null;
            this.ready = false;
            resolve(false);
          }
        };

        worker.postMessage('uci');
      } catch {
        resolve(false);
      }
    });

    const ok = await this.initPromise;
    if (!ok) {
      this.initPromise = null;
    }
    return ok;
  }

  private send(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  private waitForReadyBarrier(timeoutMs = 2500): Promise<void> {
    if (!this.worker || !this.ready) return Promise.resolve();
    return new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.listeners.delete(onReady);
        resolve();
      };
      const onReady = (line: string) => {
        if (line.trim() === 'readyok') {
          finish();
        }
      };
      const timer = setTimeout(finish, timeoutMs);
      this.listeners.add(onReady);
      if (this.isSearching) {
        this.send('stop');
        this.isSearching = false;
      }
      this.send('isready');
    });
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => undefined);
    return next;
  }

  public stopCurrent() {
    if (this.worker && this.ready) {
      this.send('stop');
      this.isSearching = false;
    }
  }

  public warmup(): Promise<boolean> {
    return this.ensureInitialized();
  }

  public startNewGame(): Promise<void> {
    return this.enqueue(async () => {
      const ok = await this.ensureInitialized();
      if (!ok || !this.worker) return;
      await this.waitForReadyBarrier();
      this.send('ucinewgame');
      await this.waitForReadyBarrier();
    });
  }

  public analyzePosition(fen: string, options: AnalyzeOptions = {}): Promise<EngineEvaluation> {
    const { depth = 12, movetimeMs, multiPv = 2, onUpdate, signal } = options;

    return this.enqueue(async () => {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const ok = await this.ensureInitialized();
      if (!ok || !this.worker) {
        return fallbackEvaluatePosition(fen);
      }

      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      // Guarantee previous search output is completely flushed before starting a new search
      await this.waitForReadyBarrier();

      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const sideToMove = fen.split(' ')[1] === 'b' ? 'b' : 'w';
      const sign = sideToMove === 'w' ? 1 : -1;

      if (this.currentLimitStrength) {
        this.send('setoption name UCI_LimitStrength value false');
        this.currentLimitStrength = false;
        this.currentElo = null;
      }
      if (this.currentMultiPv !== multiPv) {
        this.send(`setoption name MultiPV value ${multiPv}`);
        this.currentMultiPv = multiPv;
      }

      return new Promise<EngineEvaluation>((resolve, reject) => {
        const lineMap = new Map<number, EngineLine & { isBound?: boolean }>();
        let finished = false;
        let lastBestMove = '';
        let watchdog: ReturnType<typeof setTimeout> | null = null;
        let forcedStopTimer: ReturnType<typeof setTimeout> | null = null;

        const buildEval = (): EngineEvaluation => {
          const sorted = Array.from(lineMap.values())
            .sort((a, b) => a.multipv - b.multipv)
            .map(({ isBound: _b, ...line }) => line);
          const primary = sorted[0];
          const bestMoveUci = lastBestMove || primary?.bestMoveUci || '';
          return {
            cp: primary?.cp ?? 0,
            mate: primary?.mate ?? null,
            bestMoveUci,
            pvUci: primary?.pvUci?.length ? primary.pvUci : bestMoveUci ? [bestMoveUci] : [],
            depth: primary?.depth ?? 0,
            lines: sorted,
            engineName: 'stockfish-19',
          };
        };

        const cleanup = () => {
          if (watchdog) {
            clearTimeout(watchdog);
            watchdog = null;
          }
          if (forcedStopTimer) {
            clearTimeout(forcedStopTimer);
            forcedStopTimer = null;
          }
          this.listeners.delete(onLine);
          signal?.removeEventListener('abort', onAbort);
        };

        const finish = (bestToken?: string) => {
          if (finished) return;
          finished = true;
          this.isSearching = false;
          if (bestToken && bestToken !== '(none)') {
            lastBestMove = bestToken;
          }
          const result = buildEval();
          cleanup();
          resolve(result);
        };

        const onAbort = () => {
          if (finished) return;
          finished = true;
          this.send('stop');
          this.isSearching = false;
          cleanup();
          reject(new DOMException('Aborted', 'AbortError'));
        };

        const onLine = (line: string) => {
          if (finished) return;

          if (line.startsWith('info ')) {
            const depthMatch = line.match(/\bdepth (\d+)\b/);
            if (!depthMatch) return;
            const d = Number(depthMatch[1]);
            const multipvMatch = line.match(/\bmultipv (\d+)\b/);
            const mpv = multipvMatch ? Number(multipvMatch[1]) : 1;

            const isBound = /\b(lowerbound|upperbound)\b/.test(line);
            const existing = lineMap.get(mpv);
            // Never let a provisional fail-high/low bound overwrite an exact evaluation
            if (isBound && existing && !existing.isBound) {
              return;
            }

            const mateMatch = line.match(/\bscore mate (-?\d+)\b/);
            const cpMatch = line.match(/\bscore cp (-?\d+)\b/);
            const pvMatch = line.match(/\bpv (.+)$/);
            if (!pvMatch) return;

            const pvTokens = pvMatch[1].trim().split(/\s+/);
            const bestMoveUci = pvTokens[0] || '';

            let cp = 0;
            let mate: number | null = null;

            if (mateMatch) {
              const rawMate = Number(mateMatch[1]);
              mate = rawMate * sign;
              cp = mate > 0 ? 10000 - Math.abs(mate) * 10 : -10000 + Math.abs(mate) * 10;
            } else if (cpMatch) {
              cp = Number(cpMatch[1]) * sign;
            } else {
              return;
            }

            lineMap.set(mpv, {
              multipv: mpv,
              cp,
              mate,
              depth: d,
              pvUci: pvTokens,
              bestMoveUci,
              isBound,
            });

            if (onUpdate && mpv === 1 && d >= 4 && !isBound) {
              onUpdate(buildEval());
            }
          } else if (line.startsWith('bestmove ')) {
            const token = line.split(/\s+/)[1];
            finish(token);
          }
        };

        if (typeof movetimeMs === 'number' && movetimeMs > 0) {
          watchdog = setTimeout(() => {
            if (!finished) {
              this.send('stop');
              forcedStopTimer = setTimeout(() => finish(), 450);
            }
          }, Math.max(1500, movetimeMs + 2500));
        }

        signal?.addEventListener('abort', onAbort, { once: true });
        this.listeners.add(onLine);

        this.isSearching = true;
        this.send(`position fen ${fen}`);
        if (typeof movetimeMs === 'number' && movetimeMs > 0) {
          this.send(`go movetime ${Math.max(15, Math.round(movetimeMs))}`);
        } else {
          this.send(`go depth ${depth}`);
        }
      });
    });
  }

  public getBotMove(fen: string, options: BotMoveOptions): Promise<string> {
    const { elo, movetimeMs = 550 } = options;

    return this.enqueue(async () => {
      const ok = await this.ensureInitialized();
      if (!ok || !this.worker) {
        const fb = fallbackEvaluatePosition(fen);
        return fb.bestMoveUci;
      }

      await this.waitForReadyBarrier();

      // Stockfish UCI_Elo uses CCRL ratings (~160-300 Elo stronger than human online rapid Elo)
      // and bottoms out at 1320. Use human-calibrated MultiPV sampling below 1750 Elo.
      const useHumanSampling = elo < 1750;
      const targetMultiPv = useHumanSampling ? 12 : 1;
      const samplingDepth =
        elo <= 750 ? 2 : elo <= 1050 ? 3 : elo <= 1350 ? 4 : 5;

      if (useHumanSampling) {
        if (this.currentLimitStrength) {
          this.send('setoption name UCI_LimitStrength value false');
          this.currentLimitStrength = false;
          this.currentElo = null;
        }
        if (this.currentMultiPv !== targetMultiPv) {
          this.send(`setoption name MultiPV value ${targetMultiPv}`);
          this.currentMultiPv = targetMultiPv;
        }
      } else {
        const engineElo = Math.max(1350, Math.min(3190, Math.round(elo - 160)));
        if (this.currentMultiPv !== 1) {
          this.send('setoption name MultiPV value 1');
          this.currentMultiPv = 1;
        }
        if (!this.currentLimitStrength) {
          this.send('setoption name UCI_LimitStrength value true');
          this.currentLimitStrength = true;
        }
        if (this.currentElo !== engineElo) {
          this.send(`setoption name UCI_Elo value ${engineElo}`);
          this.currentElo = engineElo;
        }
      }

      return new Promise<string>((resolve) => {
        const candidateMoves = new Map<
          number,
          { uci: string; cp: number; mate: number | null }
        >();
        let done = false;

        const onLine = (line: string) => {
          if (done) return;
          if (useHumanSampling && line.startsWith('info ')) {
            const mpvMatch = line.match(/\bmultipv (\d+)\b/);
            const mateMatch = line.match(/\bscore mate (-?\d+)\b/);
            const cpMatch = line.match(/\bscore cp (-?\d+)\b/);
            const pvMatch = line.match(/\bpv (\S+)/);
            if (mpvMatch && pvMatch && (cpMatch || mateMatch)) {
              const mateVal = mateMatch ? Number(mateMatch[1]) : null;
              const cpVal =
                mateVal !== null
                  ? mateVal > 0
                    ? 10000 - Math.abs(mateVal) * 10
                    : -10000 + Math.abs(mateVal) * 10
                  : Number(cpMatch?.[1] ?? 0);
              candidateMoves.set(Number(mpvMatch[1]), {
                uci: pvMatch[1],
                cp: cpVal,
                mate: mateVal,
              });
            }
          } else if (line.startsWith('bestmove ')) {
            done = true;
            this.isSearching = false;
            this.listeners.delete(onLine);
            const best = line.split(/\s+/)[1] || '';

            if (useHumanSampling && candidateMoves.size > 1) {
              const sorted = Array.from(candidateMoves.entries())
                .sort((a, b) => a[0] - b[0])
                .map((x) => x[1]);

              const top = sorted[0];

              // Immediate mate-in-1 detection scales realistically with Elo
              if (top.mate === 1) {
                const mateFindChance =
                  elo <= 700 ? 0.52 : elo <= 1050 ? 0.78 : elo <= 1350 ? 0.91 : 0.97;
                if (Math.random() < mateFindChance) {
                  resolve(top.uci);
                  return;
                }
              }

              // Calibrated human error profile by rating band
              const profile =
                elo <= 700
                  ? { blunderRate: 0.24, blunderMin: 140, blunderMax: 480, temp: 185, maxGap: 360 }
                  : elo <= 900
                    ? { blunderRate: 0.17, blunderMin: 130, blunderMax: 350, temp: 135, maxGap: 260 }
                    : elo <= 1100
                      ? { blunderRate: 0.12, blunderMin: 120, blunderMax: 290, temp: 98, maxGap: 195 }
                      : elo <= 1300
                        ? { blunderRate: 0.075, blunderMin: 115, blunderMax: 240, temp: 72, maxGap: 135 }
                        : elo <= 1500
                          ? { blunderRate: 0.045, blunderMin: 100, blunderMax: 195, temp: 52, maxGap: 100 }
                          : { blunderRate: 0.025, blunderMin: 85, blunderMax: 165, temp: 36, maxGap: 72 };

              // Realistic occasional human blunder / tactical slip
              if (Math.random() < profile.blunderRate) {
                const slipPool = sorted.filter((c, i) => {
                  const gap = top.cp - c.cp;
                  return i > 0 && gap >= profile.blunderMin && gap <= profile.blunderMax;
                });
                if (slipPool.length > 0) {
                  const picked = slipPool[Math.floor(Math.random() * slipPool.length)];
                  resolve(picked.uci);
                  return;
                }
              }

              // Softmax / Boltzmann sampling over realistic candidate moves
              const pool = sorted.filter((c) => top.cp - c.cp <= profile.maxGap);
              const activePool = pool.length > 0 ? pool : sorted.slice(0, 3);
              const weights = activePool.map((c, idx) => {
                const gap = Math.max(0, top.cp - c.cp);
                const expWeight = Math.exp(-gap / profile.temp);
                // Mild human intuition preference for cleaner developing/natural moves near the top
                const rankFactor = idx === 0 ? 1.15 : 1.0;
                return expWeight * rankFactor;
              });

              const totalWeight = weights.reduce((a, b) => a + b, 0);
              let roll = Math.random() * totalWeight;
              for (let i = 0; i < activePool.length; i++) {
                roll -= weights[i];
                if (roll <= 0) {
                  resolve(activePool[i].uci || best);
                  return;
                }
              }
              resolve(activePool[0]?.uci || best);
              return;
            }

            resolve(best);
          }
        };

        this.listeners.add(onLine);
        this.isSearching = true;
        this.send(`position fen ${fen}`);
        if (useHumanSampling) {
          this.send(`go depth ${samplingDepth}`);
        } else {
          this.send(`go movetime ${movetimeMs}`);
        }
      });
    });
  }
}

export const stockfishEngine = new StockfishEngineManager();
