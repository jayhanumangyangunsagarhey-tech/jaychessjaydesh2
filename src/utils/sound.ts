// Studio-grade Web Audio API chess sound synthesis
// Acoustic wooden placement, hardwood capture snap, warm room ambience, and authoritative check chime

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let roomIrBuffer: AudioBuffer | null = null;
let dryBus: GainNode | null = null;
let masterBus: DynamicsCompressorNode | null = null;
let isMuted = false;

export function setSoundMuted(muted: boolean) {
  isMuted = muted;
}

export function getSoundMuted(): boolean {
  return isMuted;
}

function buildWoodRoomImpulse(ctx: AudioContext): AudioBuffer {
  if (roomIrBuffer && roomIrBuffer.sampleRate === ctx.sampleRate) {
    return roomIrBuffer;
  }
  const durationSec = 0.115;
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buf = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Fast natural early-reflection decay (warm wood room, no metallic tail)
      const env = Math.pow(1 - t, 3.6);
      const raw = (Math.random() * 2 - 1) * env;
      lp = lp * 0.72 + raw * 0.28;
      data[i] = lp * 0.65;
    }
  }
  roomIrBuffer = buf;
  return buf;
}

function ensureAudioGraph(): { ctx: AudioContext; out: GainNode } | null {
  if (isMuted || typeof window === 'undefined') return null;

  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (!audioCtx) return null;

  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }

  if (!dryBus || !masterBus || masterBus.context !== audioCtx) {
    const comp = audioCtx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-12, audioCtx.currentTime);
    comp.knee.setValueAtTime(14, audioCtx.currentTime);
    comp.ratio.setValueAtTime(3.2, audioCtx.currentTime);
    comp.attack.setValueAtTime(0.002, audioCtx.currentTime);
    comp.release.setValueAtTime(0.08, audioCtx.currentTime);

    const outputGain = audioCtx.createGain();
    outputGain.gain.setValueAtTime(0.95, audioCtx.currentTime);
    comp.connect(outputGain);
    outputGain.connect(audioCtx.destination);

    const dry = audioCtx.createGain();
    dry.gain.setValueAtTime(1.0, audioCtx.currentTime);
    dry.connect(comp);

    const wet = audioCtx.createGain();
    wet.gain.setValueAtTime(0.16, audioCtx.currentTime);

    const convolver = audioCtx.createConvolver();
    convolver.buffer = buildWoodRoomImpulse(audioCtx);
    dry.connect(wet);
    wet.connect(convolver);
    convolver.connect(comp);

    masterBus = comp;
    dryBus = dry;
  }

  return { ctx: audioCtx, out: dryBus };
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (
    noiseBuffer &&
    noiseBuffer.sampleRate === ctx.sampleRate &&
    noiseBuffer.length >= ctx.sampleRate * 0.4
  ) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.45);
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    const pink = (b0 + b1 + b2 + white * 0.1848) * 0.22;
    data[i] = Math.max(-1, Math.min(1, pink * 0.68 + white * 0.32));
  }
  noiseBuffer = buf;
  return buf;
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    if (!isMuted && audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('keydown', unlock, { passive: true, once: true });
}

function organicJitter(amount = 0.025): number {
  return 1 + (Math.random() * 2 - 1) * amount;
}

/**
 * Acoustic tournament wood piece placement ("thock"):
 * - Warm low-mid board resonance (two coupled wood modes)
 * - Felt-base + solid maple surface contact transient
 */
function playWoodenBoardMove(delay = 0, pitchMultiplier = 1, volumeScale = 1) {
  const graph = ensureAudioGraph();
  if (!graph) return;
  const { ctx, out } = graph;

  const pitch = pitchMultiplier * organicJitter(0.025);
  const now = ctx.currentTime + delay;

  // 1. Primary board cavity resonance (warm round wood thump)
  const cavityOsc = ctx.createOscillator();
  const cavityFilter = ctx.createBiquadFilter();
  const cavityGain = ctx.createGain();

  cavityOsc.type = 'sine';
  cavityOsc.frequency.setValueAtTime(162 * pitch, now);
  cavityOsc.frequency.exponentialRampToValueAtTime(76 * pitch, now + 0.044);

  cavityFilter.type = 'lowpass';
  cavityFilter.frequency.setValueAtTime(420, now);
  cavityFilter.Q.setValueAtTime(0.85, now);

  cavityGain.gain.setValueAtTime(0.0001, now);
  cavityGain.gain.linearRampToValueAtTime(0.46 * volumeScale, now + 0.0022);
  cavityGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.062);

  cavityOsc.connect(cavityFilter);
  cavityFilter.connect(cavityGain);
  cavityGain.connect(out);
  cavityOsc.start(now);
  cavityOsc.stop(now + 0.068);

  // 2. Upper wood-knock formant (solid Staunton base weight)
  const woodOsc = ctx.createOscillator();
  const woodFilter = ctx.createBiquadFilter();
  const woodGain = ctx.createGain();

  woodOsc.type = 'triangle';
  woodOsc.frequency.setValueAtTime(325 * pitch, now);
  woodOsc.frequency.exponentialRampToValueAtTime(170 * pitch, now + 0.022);

  woodFilter.type = 'bandpass';
  woodFilter.frequency.setValueAtTime(360 * pitch, now);
  woodFilter.Q.setValueAtTime(1.3, now);

  woodGain.gain.setValueAtTime(0.0001, now);
  woodGain.gain.linearRampToValueAtTime(0.24 * volumeScale, now + 0.0012);
  woodGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

  woodOsc.connect(woodFilter);
  woodFilter.connect(woodGain);
  woodGain.connect(out);
  woodOsc.start(now);
  woodOsc.stop(now + 0.03);

  // 3. Crisp felt-on-maple contact transient
  const tapSrc = ctx.createBufferSource();
  tapSrc.buffer = getNoiseBuffer(ctx);

  const tapFilter = ctx.createBiquadFilter();
  tapFilter.type = 'bandpass';
  tapFilter.frequency.setValueAtTime(1450 * pitch, now);
  tapFilter.Q.setValueAtTime(1.45, now);

  const tapGain = ctx.createGain();
  tapGain.gain.setValueAtTime(0.0001, now);
  tapGain.gain.linearRampToValueAtTime(0.24 * volumeScale, now + 0.0008);
  tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);

  tapSrc.connect(tapFilter);
  tapFilter.connect(tapGain);
  tapGain.connect(out);
  tapSrc.start(now);
  tapSrc.stop(now + 0.018);
}

/**
 * Tactile hardwood capture:
 * - Dry, snappy piece-on-piece strike (two short hardwood wood-clack formants + transient crack)
 * - Clean 17ms separation into a firm weighted landing thump on the square
 */
function playCaptureClick(delay = 0) {
  const graph = ensureAudioGraph();
  if (!graph) return;
  const { ctx, out } = graph;

  const pitch = organicJitter(0.022);
  const now = ctx.currentTime + delay;

  // 1. Sharp hardwood strike transient
  const clickSrc = ctx.createBufferSource();
  clickSrc.buffer = getNoiseBuffer(ctx);

  const clickBand = ctx.createBiquadFilter();
  clickBand.type = 'bandpass';
  clickBand.frequency.setValueAtTime(2150 * pitch, now);
  clickBand.Q.setValueAtTime(1.35, now);

  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(0.0001, now);
  clickGain.gain.linearRampToValueAtTime(0.56, now + 0.0006);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.013);

  clickSrc.connect(clickBand);
  clickBand.connect(clickGain);
  clickGain.connect(out);
  clickSrc.start(now);
  clickSrc.stop(now + 0.018);

  // 2. Crisp hardwood clack body (modal wood impact without oscillator chirp)
  const clackOsc = ctx.createOscillator();
  const clackBand = ctx.createBiquadFilter();
  const clackGain = ctx.createGain();

  clackOsc.type = 'triangle';
  clackOsc.frequency.setValueAtTime(660 * pitch, now);
  clackOsc.frequency.exponentialRampToValueAtTime(340 * pitch, now + 0.011);

  clackBand.type = 'bandpass';
  clackBand.frequency.setValueAtTime(840 * pitch, now);
  clackBand.Q.setValueAtTime(1.6, now);

  clackGain.gain.setValueAtTime(0.0001, now);
  clackGain.gain.linearRampToValueAtTime(0.34, now + 0.0006);
  clackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);

  clackOsc.connect(clackBand);
  clackBand.connect(clackGain);
  clackGain.connect(out);
  clackOsc.start(now);
  clackOsc.stop(now + 0.018);

  // 3. Authoritative weighted landing settle on the captured square
  playWoodenBoardMove(delay + 0.018, 0.94, 1.05);
}

/**
 * Refined acoustic check alert:
 * - Crisp wooden piece placement
 * - Followed by a warm, clear two-note marimba/chime ping with subtle harmonic shimmer
 */
function playCheckAlert() {
  const graph = ensureAudioGraph();
  if (!graph) return;
  const { ctx, out } = graph;

  // Ground the move physically first
  playWoodenBoardMove(0, 1.05, 0.92);

  const now = ctx.currentTime + 0.016;
  const notes = [
    { freq: 880, offset: 0, gain: 0.16, dur: 0.14 },       // A5
    { freq: 1318.51, offset: 0.052, gain: 0.15, dur: 0.19 }, // E6 (bright crisp 5th)
  ];

  notes.forEach(({ freq, offset, gain, dur }) => {
    const start = now + offset;

    // Warm pure fundamental
    const fundOsc = ctx.createOscillator();
    const fundGain = ctx.createGain();
    fundOsc.type = 'sine';
    fundOsc.frequency.setValueAtTime(freq, start);

    fundGain.gain.setValueAtTime(0.0001, start);
    fundGain.gain.linearRampToValueAtTime(gain, start + 0.0035);
    fundGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    fundOsc.connect(fundGain);
    fundGain.connect(out);
    fundOsc.start(start);
    fundOsc.stop(start + dur + 0.015);

    // Delicate 2x harmonic chime shimmer (decays quickly like a real acoustic bar)
    const harmOsc = ctx.createOscillator();
    const harmGain = ctx.createGain();
    harmOsc.type = 'sine';
    harmOsc.frequency.setValueAtTime(freq * 2, start);

    harmGain.gain.setValueAtTime(0.0001, start);
    harmGain.gain.linearRampToValueAtTime(gain * 0.24, start + 0.002);
    harmGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.055);

    harmOsc.connect(harmGain);
    harmGain.connect(out);
    harmOsc.start(start);
    harmOsc.stop(start + 0.065);
  });
}

/**
 * Crisp castling double-step:
 * subtle felt slide + two quick staggered wood placements (King then Rook).
 */
function playCastleSweep() {
  const graph = ensureAudioGraph();
  if (!graph) return;
  const { ctx, out } = graph;

  const now = ctx.currentTime;
  const sweepSrc = ctx.createBufferSource();
  sweepSrc.buffer = getNoiseBuffer(ctx);

  const sweepBand = ctx.createBiquadFilter();
  sweepBand.type = 'bandpass';
  sweepBand.frequency.setValueAtTime(1050, now);
  sweepBand.frequency.exponentialRampToValueAtTime(440, now + 0.15);
  sweepBand.Q.setValueAtTime(1.2, now);

  const sweepGain = ctx.createGain();
  sweepGain.gain.setValueAtTime(0.0001, now);
  sweepGain.gain.linearRampToValueAtTime(0.11, now + 0.02);
  sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

  sweepSrc.connect(sweepBand);
  sweepBand.connect(sweepGain);
  sweepGain.connect(out);

  sweepSrc.start(now);
  sweepSrc.stop(now + 0.17);

  playWoodenBoardMove(0.008, 0.94, 0.86);
  playWoodenBoardMove(0.092, 1.1, 0.9);
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.14,
  delay = 0,
  endFreq?: number
) {
  const graph = ensureAudioGraph();
  if (!graph) return;
  const { ctx, out } = graph;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(out);

  osc.start(now);
  osc.stop(now + duration + 0.015);
}

function playCowbell(delay = 0, pitchShift = 1) {
  const graph = ensureAudioGraph();
  if (!graph) return;
  const { ctx, out } = graph;

  const now = ctx.currentTime + delay;

  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.setValueAtTime(760 * pitchShift, now);
  band.Q.setValueAtTime(2.6, now);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(0.24, now + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

  const osc1 = ctx.createOscillator();
  osc1.type = 'square';
  osc1.frequency.setValueAtTime(545 * pitchShift, now);

  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(815 * pitchShift, now);

  osc1.connect(band);
  osc2.connect(band);
  band.connect(env);
  env.connect(out);

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + 0.21);
  osc2.stop(now + 0.21);
}

export function playChessSound(
  kind:
    | 'move'
    | 'capture'
    | 'castle'
    | 'check'
    | 'brilliant'
    | 'blunder'
    | 'gameover'
    | 'cowbell'
    | 'cowbell-win'
) {
  switch (kind) {
    case 'move':
      playWoodenBoardMove(0, 1);
      break;
    case 'capture':
      playCaptureClick(0);
      break;
    case 'castle':
      playCastleSweep();
      break;
    case 'check':
      playCheckAlert();
      break;
    case 'brilliant':
      playTone(523.25, 0.12, 'sine', 0.1, 0);
      playTone(659.25, 0.14, 'sine', 0.1, 0.055);
      playTone(783.99, 0.2, 'sine', 0.12, 0.11);
      break;
    case 'blunder':
      playTone(190, 0.15, 'sawtooth', 0.075, 0, 130);
      playTone(145, 0.2, 'triangle', 0.09, 0.075, 105);
      break;
    case 'gameover':
      playTone(392, 0.14, 'triangle', 0.12, 0);
      playTone(523.25, 0.24, 'triangle', 0.12, 0.1);
      break;
    case 'cowbell':
      playWoodenBoardMove(0, 1.02, 0.72);
      playCowbell(0.015, 1.0);
      playTone(880, 0.12, 'sine', 0.06, 0.04);
      break;
    case 'cowbell-win':
      playCowbell(0, 0.96);
      playCowbell(0.14, 1.12);
      playTone(523.25, 0.15, 'sine', 0.1, 0.22);
      playTone(659.25, 0.15, 'sine', 0.1, 0.29);
      playTone(783.99, 0.18, 'sine', 0.11, 0.36);
      playTone(1046.5, 0.28, 'sine', 0.12, 0.44);
      break;
  }
}
