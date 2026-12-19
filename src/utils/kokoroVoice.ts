let context: AudioContext | null = null;
let source: AudioBufferSourceNode | null = null;
let activeAbort: AbortController | null = null;
let backendReady = false;
let backendEnabled = true;
let pollTimer: number | null = null;

const clientWavCache = new Map<string, ArrayBuffer>();

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  context ??= new Ctx();
  return context;
}

// Must be called from a tap or click so mobile browsers allow playback
export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume();
  }
}

export async function refreshBackendAudioStatus(): Promise<{
  status: 'idle' | 'downloading' | 'ready' | 'error';
  progress: number;
}> {
  try {
    const res = await fetch('/api/audio/status');
    if (!res.ok) return { status: 'error', progress: 0 };
    const data = (await res.json()) as {
      status?: 'idle' | 'downloading' | 'ready' | 'error';
      progress?: number;
    };
    const status = data.status || 'idle';
    backendReady = status === 'ready';
    return { status, progress: Number(data.progress || 0) };
  } catch {
    return { status: 'error', progress: 0 };
  }
}

export function startBackendAudioAutoSync(): void {
  if (typeof window === 'undefined' || pollTimer !== null) return;
  const check = async () => {
    const info = await refreshBackendAudioStatus();
    if (info.status === 'ready' || info.status === 'error') {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    }
  };
  void check();
  pollTimer = window.setInterval(() => {
    void check();
  }, 4000);
}

export async function loadKokoro(): Promise<boolean> {
  backendEnabled = true;
  const info = await refreshBackendAudioStatus();
  return info.status === 'ready';
}

export function disableKokoro(): void {
  backendEnabled = false;
  stopKokoro();
}

export const isKokoroReady = () => backendEnabled && backendReady;

export function stopKokoro(): void {
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  if (source) {
    try {
      source.onended = null;
      source.stop();
    } catch {
      // ignore if already stopped
    }
    source = null;
  }
}

async function fetchSentenceWav(sentence: string, signal: AbortSignal): Promise<ArrayBuffer | null> {
  const clean = sentence.trim();
  if (!clean) return null;
  const cached = clientWavCache.get(clean);
  if (cached) {
    return cached.slice(0);
  }

  const res = await fetch('/api/audio/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: clean, voice: 'am_michael' }),
    signal,
  });

  if (res.status !== 200) {
    return null;
  }

  const buffer = await res.arrayBuffer();
  if (clientWavCache.size >= 40) {
    const oldestKey = clientWavCache.keys().next().value;
    if (oldestKey) clientWavCache.delete(oldestKey);
  }
  clientWavCache.set(clean, buffer.slice(0));
  return buffer;
}

export async function playKokoro(
  text: string,
  isCurrent: () => boolean,
  onStart: () => void,
  onEnd: () => void
): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      // Continue; mobile browsers may block until gesture
    }
  }

  const sentences = (text.match(/[^.!?]+[.!?]*/g) || [text])
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) return false;

  const controller = new AbortController();
  activeAbort = controller;

  let started = false;
  let nextPromise: Promise<ArrayBuffer | null> | null = fetchSentenceWav(
    sentences[0],
    controller.signal
  );

  try {
    for (let i = 0; i < sentences.length; i++) {
      if (!isCurrent() || controller.signal.aborted) return started;

      const wavData = await nextPromise;
      if (!isCurrent() || controller.signal.aborted) return started;

      // Prefetch next sentence while decoding & playing current one
      if (i + 1 < sentences.length) {
        nextPromise = fetchSentenceWav(sentences[i + 1], controller.signal);
      } else {
        nextPromise = null;
      }

      if (!wavData) {
        if (!started) return false;
        break;
      }

      const audioBuffer = await ctx.decodeAudioData(wavData);
      if (!isCurrent() || controller.signal.aborted) return started;

      await new Promise<void>((resolve) => {
        const node = ctx.createBufferSource();
        source = node;
        node.buffer = audioBuffer;
        node.connect(ctx.destination);
        node.onended = () => {
          if (source === node) source = null;
          resolve();
        };
        if (!started) {
          started = true;
          onStart();
        }
        node.start();
      });
    }

    if (started && isCurrent()) {
      onEnd();
    }
    return started;
  } catch {
    return started;
  } finally {
    if (activeAbort === controller) {
      activeAbort = null;
    }
  }
}
