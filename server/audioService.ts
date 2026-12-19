import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const IS_VERCEL = Boolean(process.env.VERCEL);
const BASE_DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'love-chess-data')
  : path.resolve(process.cwd(), '.data');

const MODEL_CACHE_DIR = path.join(BASE_DATA_DIR, 'tts-model-cache');
const AUDIO_CLIP_CACHE_DIR = path.join(BASE_DATA_DIR, 'audio-clips');
const ALLOWED_VOICES = new Set(['am_michael', 'am_adam', 'bf_emma', 'af_heart']);
const MAX_CACHED_CLIPS = 400;

export type BackendAudioStatus = 'idle' | 'downloading' | 'ready' | 'error';

interface AudioEngineState {
  status: BackendAudioStatus;
  progress: number;
  error?: string;
}

interface KokoroInstance {
  generate: (
    text: string,
    opts?: { voice?: string }
  ) => Promise<{ toBlob: () => Blob }>;
}

const state: AudioEngineState = {
  status: 'idle',
  progress: 0,
};

let ttsPromise: Promise<KokoroInstance | null> | null = null;
let ttsInstance: KokoroInstance | null = null;
let synthesisQueue: Promise<unknown> = Promise.resolve();
let cachedClipCount = 0;

function ensureAudioDirs() {
  fs.mkdirSync(MODEL_CACHE_DIR, { recursive: true });
  fs.mkdirSync(AUDIO_CLIP_CACHE_DIR, { recursive: true });
}

function refreshCachedClipCount() {
  try {
    ensureAudioDirs();
    cachedClipCount = fs.readdirSync(AUDIO_CLIP_CACHE_DIR).filter((f) => f.endsWith('.wav')).length;
  } catch {
    cachedClipCount = 0;
  }
}

function pruneCacheIfNeeded() {
  try {
    const files = fs
      .readdirSync(AUDIO_CLIP_CACHE_DIR)
      .filter((f) => f.endsWith('.wav'))
      .map((name) => {
        const full = path.join(AUDIO_CLIP_CACHE_DIR, name);
        const stat = fs.statSync(full);
        return { full, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => a.mtimeMs - b.mtimeMs);

    if (files.length > MAX_CACHED_CLIPS) {
      const toRemove = files.slice(0, files.length - MAX_CACHED_CLIPS);
      for (const item of toRemove) {
        fs.unlinkSync(item.full);
      }
    }
    cachedClipCount = Math.min(files.length, MAX_CACHED_CLIPS);
  } catch {
    // Non-critical cache pruning
  }
}

function loadKokoroInBackground(): Promise<KokoroInstance | null> {
  if (ttsInstance) return Promise.resolve(ttsInstance);
  if (ttsPromise) return ttsPromise;

  state.status = 'downloading';
  state.progress = 5;
  state.error = undefined;

  ttsPromise = (async () => {
    try {
      ensureAudioDirs();
      refreshCachedClipCount();

      // Configure transformers cache directory to writable backend cache
      const transformers = await import('@huggingface/transformers');
      if (transformers?.env) {
        transformers.env.cacheDir = MODEL_CACHE_DIR;
        transformers.env.allowLocalModels = true;
        transformers.env.allowRemoteModels = true;
      }

      // Use CJS entry so kokoro-js resolves its bundled voices/ directory accurately
      const { KokoroTTS } = require('kokoro-js') as {
        KokoroTTS: {
          from_pretrained: (
            modelId: string,
            opts: {
              dtype?: string;
              device?: string;
              progress_callback?: (info: {
                status?: string;
                progress?: number;
                loaded?: number;
                total?: number;
              }) => void;
            }
          ) => Promise<KokoroInstance>;
        };
      };

      const fileProgress = new Map<string, number>();

      const instance = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype: 'q8',
        device: 'cpu',
        progress_callback: (info) => {
          if (typeof info?.progress === 'number' && Number.isFinite(info.progress)) {
            const key = String((info as { file?: string }).file || 'model');
            fileProgress.set(key, Math.max(0, Math.min(100, info.progress)));
            const values = Array.from(fileProgress.values());
            const avg = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
            state.progress = Math.max(state.progress, Math.min(99, Math.round(avg)));
          }
        },
      });

      ttsInstance = instance;
      state.status = 'ready';
      state.progress = 100;
      console.log('[Audio] Backend Kokoro TTS model downloaded and ready.');
      return instance;
    } catch (err) {
      state.status = 'error';
      state.error = err instanceof Error ? err.message : String(err);
      ttsPromise = null;
      console.warn('[Audio] Backend TTS initialization failed, client fallback active:', state.error);
      return null;
    }
  })();

  return ttsPromise;
}

export function initBackendAudio(): void {
  if (state.status === 'idle') {
    void loadKokoroInBackground();
  }
}

export function getAudioStatus() {
  return {
    status: state.status,
    progress: state.progress,
    cachedClips: cachedClipCount,
    ...(state.error ? { error: state.error } : {}),
  };
}

export async function synthesizeAudioWav(
  rawText: string,
  rawVoice = 'am_michael'
): Promise<
  | { kind: 'wav'; buffer: Buffer; cached: boolean }
  | { kind: 'pending'; progress: number }
  | { kind: 'unavailable'; reason: string }
> {
  const cleanText = rawText.replace(/\s+/g, ' ').trim().slice(0, 700);
  if (!cleanText) {
    return { kind: 'unavailable', reason: 'Empty text' };
  }

  const voice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'am_michael';
  const cacheKey = crypto.createHash('sha256').update(`${voice}:${cleanText}`).digest('hex');
  const clipPath = path.join(AUDIO_CLIP_CACHE_DIR, `${cacheKey}.wav`);

  if (fs.existsSync(clipPath)) {
    try {
      const buffer = await fs.promises.readFile(clipPath);
      return { kind: 'wav', buffer, cached: true };
    } catch {
      // Fall through to regenerate
    }
  }

  if (state.status === 'idle') {
    initBackendAudio();
  }

  if (!ttsInstance) {
    if (state.status === 'downloading') {
      return { kind: 'pending', progress: state.progress };
    }
    return {
      kind: 'unavailable',
      reason: state.error || 'Backend TTS model unavailable',
    };
  }

  const activeTts = ttsInstance;
  const runSynthesis = async () => {
    const audio = await activeTts.generate(cleanText, { voice });
    const ab = await audio.toBlob().arrayBuffer();
    const buffer = Buffer.from(ab);
    try {
      ensureAudioDirs();
      await fs.promises.writeFile(clipPath, buffer);
      pruneCacheIfNeeded();
    } catch {
      // Cache write failure is non-fatal
    }
    return buffer;
  };

  try {
    const nextTask = synthesisQueue.then(runSynthesis, runSynthesis);
    synthesisQueue = nextTask.catch(() => {});
    const buffer = await nextTask;
    return { kind: 'wav', buffer, cached: false };
  } catch (err) {
    return {
      kind: 'unavailable',
      reason: err instanceof Error ? err.message : 'TTS generation failed',
    };
  }
}
