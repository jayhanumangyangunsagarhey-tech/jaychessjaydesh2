// Synthesized Web Audio API chess sound effects
// Crisp wooden placement, sharp hardwood capture snap, brushed castle, and distinct check chime

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let isMuted = false;

export function setSoundMuted(muted: boolean) {
  isMuted = muted;
}

export function getSoundMuted(): boolean {
  return isMuted;
}

function getContext(): AudioContext | null {
  if (isMuted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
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
    data[i] = Math.max(-1, Math.min(1, pink * 0.65 + white * 0.35));
  }
  noiseBuffer = buf;
  return buf;
}

/**
 * Crisp wooden piece placement ("thock" on tournament board):
 * tight low-mid wood body + sharp transient click.
 */
function playWoodenBoardMove(delay = 0, pitchMultiplier = 1, volumeScale = 1) {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;

  // 1. Tight wood board cavity thump
  const bodyOsc = ctx.createOscillator();
  const bodyFilter = ctx.createBiquadFilter();
  const bodyGain = ctx.createGain();

  bodyOsc.type = 'triangle';
  bodyOsc.frequency.setValueAtTime(210 * pitchMultiplier, now);
  bodyOsc.frequency.exponentialRampToValueAtTime(84 * pitchMultiplier, now + 0.042);

  bodyFilter.type = 'lowpass';
  bodyFilter.frequency.setValueAtTime(560, now);
  bodyFilter.Q.setValueAtTime(1.0, now);

  bodyGain.gain.setValueAtTime(0.001, now);
  bodyGain.gain.linearRampToValueAtTime(0.34 * volumeScale, now + 0.0015);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);

  bodyOsc.connect(bodyFilter);
  bodyFilter.connect(bodyGain);
  bodyGain.connect(ctx.destination);

  bodyOsc.start(now);
  bodyOsc.stop(now + 0.058);

  // 2. Crisp wood contact tick
  const tapSrc = ctx.createBufferSource();
  tapSrc.buffer = getNoiseBuffer(ctx);

  const tapFilter = ctx.createBiquadFilter();
  tapFilter.type = 'bandpass';
  tapFilter.frequency.setValueAtTime(1250 * pitchMultiplier, now);
  tapFilter.Q.setValueAtTime(1.8, now);

  const tapGain = ctx.createGain();
  tapGain.gain.setValueAtTime(0.001, now);
  tapGain.gain.linearRampToValueAtTime(0.28 * volumeScale, now + 0.0009);
  tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.017);

  tapSrc.connect(tapFilter);
  tapFilter.connect(tapGain);
  tapGain.connect(ctx.destination);

  tapSrc.start(now);
  tapSrc.stop(now + 0.022);
}

/**
 * Crisp hardwood capture click:
 * dry piece-on-piece transient snap + firm landing thock.
 */
function playCaptureClick(delay = 0) {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;

  // 1. Sharp dry hardwood contact transient
  const clickSrc = ctx.createBufferSource();
  clickSrc.buffer = getNoiseBuffer(ctx);

  const clickBand = ctx.createBiquadFilter();
  clickBand.type = 'bandpass';
  clickBand.frequency.setValueAtTime(2550, now);
  clickBand.Q.setValueAtTime(1.6, now);

  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(0.001, now);
  clickGain.gain.linearRampToValueAtTime(0.58, now + 0.0006);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);

  clickSrc.connect(clickBand);
  clickBand.connect(clickGain);
  clickGain.connect(ctx.destination);

  clickSrc.start(now);
  clickSrc.stop(now + 0.019);

  // 2. Crisp percussive snap body
  const snapOsc = ctx.createOscillator();
  const snapFilter = ctx.createBiquadFilter();
  const snapGain = ctx.createGain();

  snapOsc.type = 'triangle';
  snapOsc.frequency.setValueAtTime(1120, now);
  snapOsc.frequency.exponentialRampToValueAtTime(280, now + 0.012);

  snapFilter.type = 'bandpass';
  snapFilter.frequency.setValueAtTime(1450, now);
  snapFilter.Q.setValueAtTime(1.1, now);

  snapGain.gain.setValueAtTime(0.001, now);
  snapGain.gain.linearRampToValueAtTime(0.42, now + 0.0007);
  snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);

  snapOsc.connect(snapFilter);
  snapFilter.connect(snapGain);
  snapGain.connect(ctx.destination);

  snapOsc.start(now);
  snapOsc.stop(now + 0.018);

  // 3. Firm secondary board settle
  playWoodenBoardMove(delay + 0.018, 1.12, 0.78);
}

/**
 * Distinct crisp check sound:
 * firm piece placement + bright double acoustic ping.
 */
function playCheckAlert() {
  const ctx = getContext();
  if (!ctx) return;

  playWoodenBoardMove(0, 1.08, 0.92);

  const now = ctx.currentTime + 0.014;
  const freqs = [740, 1046.5];
  freqs.forEach((f, idx) => {
    const start = now + idx * 0.045;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    osc.frequency.exponentialRampToValueAtTime(f * 0.94, start + 0.11);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.13, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + 0.13);
  });
}

/**
 * Crisp castling double-step:
 * subtle slide + two quick staggered wood placements (King then Rook).
 */
function playCastleSweep() {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const sweepSrc = ctx.createBufferSource();
  sweepSrc.buffer = getNoiseBuffer(ctx);

  const sweepBand = ctx.createBiquadFilter();
  sweepBand.type = 'bandpass';
  sweepBand.frequency.setValueAtTime(1200, now);
  sweepBand.frequency.exponentialRampToValueAtTime(480, now + 0.16);
  sweepBand.Q.setValueAtTime(1.3, now);

  const sweepGain = ctx.createGain();
  sweepGain.gain.setValueAtTime(0.001, now);
  sweepGain.gain.linearRampToValueAtTime(0.16, now + 0.025);
  sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

  sweepSrc.connect(sweepBand);
  sweepBand.connect(sweepGain);
  sweepGain.connect(ctx.destination);

  sweepSrc.start(now);
  sweepSrc.stop(now + 0.18);

  playWoodenBoardMove(0.01, 0.95, 0.82);
  playWoodenBoardMove(0.095, 1.12, 0.86);
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.14,
  delay = 0,
  endFreq?: number
) {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.01);
}

function playCowbell(delay = 0, pitchShift = 1) {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;

  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.setValueAtTime(760 * pitchShift, now);
  band.Q.setValueAtTime(2.6, now);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.001, now);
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
  env.connect(ctx.destination);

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
