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

      // Below 1800 human online Elo, Stockfish UCI_Elo bottoms out at 1320 (too strong for 600-1600).
      // Use depth-capped MultiPV sampling calibrated to human ACPL, tactical oversight, and mate vision.
      const useHumanSampling = elo < 1800;
      const targetMultiPv = useHumanSampling ? 16 : 1;
      const samplingDepth =
        elo <= 650
          ? 2
          : elo <= 850
            ? 3
            : elo <= 1050
              ? 4
              : elo <= 1250
                ? 5
                : elo <= 1450
                  ? 6
                  : 7;

      const effectiveMovetime =
        elo >= 2400 ? Math.max(movetimeMs, 650) : Math.max(movetimeMs, 500);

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
        // Stockfish 19 UCI_Elo (~CCRL/FIDE) runs ~120 Elo stronger than human online rapid ratings
        const engineElo = Math.max(1350, Math.min(3190, Math.round(elo - 120)));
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
        type CandidateMove = { uci: string; cp: number; mate: number | null };
        const candidatesByDepth = new Map<number, Map<number, CandidateMove>>();
        let highestDepth = 0;
        let done = false;
        let watchdog: ReturnType<typeof setTimeout> | null = null;
        let forcedStopTimer: ReturnType<typeof setTimeout> | null = null;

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
        };

        const pickCalibratedMove = (bestFallback: string): string => {
          if (!useHumanSampling || highestDepth === 0) {
            return bestFallback;
          }

          const depthBucket = candidatesByDepth.get(highestDepth);
          if (!depthBucket || depthBucket.size <= 1) {
            return bestFallback;
          }

          const sorted = Array.from(depthBucket.values()).sort((a, b) => b.cp - a.cp);
          const top = sorted[0];

          const profile =
            elo <= 650
              ? {
                  mate1: 0.50,
                  mateN: 0.24,
                  blunderRate: 0.26,
                  blunderMin: 130,
                  blunderMax: 480,
                  temp: 205,
                  maxGap: 440,
                }
              : elo <= 850
                ? {
                    mate1: 0.68,
                    mateN: 0.38,
                    blunderRate: 0.18,
                    blunderMin: 120,
                    blunderMax: 350,
                    temp: 145,
                    maxGap: 310,
                  }
                : elo <= 1050
                  ? {
                      mate1: 0.80,
                      mateN: 0.52,
                      blunderRate: 0.125,
                      blunderMin: 105,
                      blunderMax: 270,
                      temp: 100,
                      maxGap: 210,
                    }
                  : elo <= 1250
                    ? {
                        mate1: 0.90,
                        mateN: 0.66,
                        blunderRate: 0.08,
                        blunderMin: 95,
                        blunderMax: 215,
                        temp: 68,
                        maxGap: 145,
                      }
                    : elo <= 1450
                      ? {
                          mate1: 0.95,
                          mateN: 0.76,
                          blunderRate: 0.048,
                          blunderMin: 80,
                          blunderMax: 170,
                          temp: 46,
                          maxGap: 96,
                        }
                      : {
                          mate1: 0.985,
                          mateN: 0.86,
                          blunderRate: 0.022,
                          blunderMin: 65,
                          blunderMax: 125,
                          temp: 30,
                          maxGap: 62,
                        };

          // Immediate & multi-move forced mate detection scales realistically with Elo
          if (top.mate !== null && top.mate > 0) {
            const mateChance = top.mate === 1 ? profile.mate1 : profile.mateN;
            if (Math.random() < mateChance) {
              return top.uci;
            }
          }

          // Realistic occasional human blunder / tactical slip
          if (Math.random() < profile.blunderRate) {
            const slipPool = sorted.filter((c, i) => {
              const gap = top.cp - c.cp;
              const avoidsSelfMate1 = elo < 900 || c.mate !== -1;
              return i > 0 && avoidsSelfMate1 && gap >= profile.blunderMin && gap <= profile.blunderMax;
            });
            const fallbackSlipPool =
              slipPool.length > 0
                ? slipPool
                : sorted.filter((c, i) => {
                    const gap = top.cp - c.cp;
                    const avoidsSelfMate1 = elo < 900 || c.mate !== -1;
                    return (
                      i > 0 &&
                      avoidsSelfMate1 &&
                      gap >= Math.round(profile.blunderMin * 0.45) &&
                      gap <= Math.round(profile.blunderMax * 1.4)
                    );
                  });

            if (fallbackSlipPool.length > 0) {
              const picked =
                fallbackSlipPool[Math.floor(Math.random() * fallbackSlipPool.length)];
              return picked.uci || bestFallback;
            }
          }

          // Softmax / Boltzmann sampling over realistic moves for this Elo
          const pool = sorted.filter((c) => {
            const avoidsSelfMate1 = elo < 900 || top.mate === -1 || c.mate !== -1;
            return avoidsSelfMate1 && top.cp - c.cp <= profile.maxGap;
          });
          const activePool = pool.length > 0 ? pool : sorted.slice(0, 2);
          const topBias = elo >= 1300 ? 1.25 : elo >= 950 ? 1.1 : 1.0;

          const weights = activePool.map((c, idx) => {
            const gap = Math.max(0, top.cp - c.cp);
            const expWeight = Math.exp(-gap / profile.temp);
            return expWeight * (idx === 0 ? topBias : 1.0);
          });

          const totalWeight = weights.reduce((a, b) => a + b, 0);
          let roll = Math.random() * totalWeight;
          for (let i = 0; i < activePool.length; i++) {
            roll -= weights[i];
            if (roll <= 0) {
              return activePool[i].uci || bestFallback;
            }
          }
          return activePool[0]?.uci || bestFallback;
        };

        const finish = (bestToken?: string) => {
          if (done) return;
          done = true;
          this.isSearching = false;
          cleanup();
          const best = bestToken && bestToken !== '(none)' ? bestToken : '';
          resolve(pickCalibratedMove(best));
        };

        const onLine = (line: string) => {
          if (done) return;
          if (useHumanSampling && line.startsWith('info ')) {
            if (/\b(lowerbound|upperbound)\b/.test(line)) return;
            const depthMatch = line.match(/\bdepth (\d+)\b/);
            const mpvMatch = line.match(/\bmultipv (\d+)\b/);
            const mateMatch = line.match(/\bscore mate (-?\d+)\b/);
            const cpMatch = line.match(/\bscore cp (-?\d+)\b/);
            const pvMatch = line.match(/\bpv (\S+)/);
            if (depthMatch && mpvMatch && pvMatch && (cpMatch || mateMatch)) {
              const d = Number(depthMatch[1]);
              const mpv = Number(mpvMatch[1]);
              const mateVal = mateMatch ? Number(mateMatch[1]) : null;
              const cpVal =
                mateVal !== null
                  ? mateVal > 0
                    ? 10000 - Math.abs(mateVal) * 10
                    : -10000 + Math.abs(mateVal) * 10
                  : Number(cpMatch?.[1] ?? 0);

              if (d > highestDepth) highestDepth = d;
              let bucket = candidatesByDepth.get(d);
              if (!bucket) {
                bucket = new Map<number, CandidateMove>();
                candidatesByDepth.set(d, bucket);
              }
              bucket.set(mpv, {
                uci: pvMatch[1],
                cp: cpVal,
                mate: mateVal,
              });
            }
          } else if (line.startsWith('bestmove ')) {
            const token = line.split(/\s+/)[1];
            finish(token);
          }
        };

        watchdog = setTimeout(() => {
          if (!done) {
            this.send('stop');
            forcedStopTimer = setTimeout(() => finish(), 450);
          }
        }, Math.max(2500, effectiveMovetime + 2500));

        this.listeners.add(onLine);
        this.isSearching = true;
        this.send(`position fen ${fen}`);
        if (useHumanSampling) {
          this.send(`go depth ${samplingDepth}`);
        } else {
          this.send(`go movetime ${effectiveMovetime}`);
        }
      });
    });
  }
}

export const stockfishEngine = new StockfishEngineManager();
