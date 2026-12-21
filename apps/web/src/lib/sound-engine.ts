export type SoundEffectName =
  | 'whistleStart'
  | 'whistleFullTime'
  | 'goalHorn'
  | 'cardAlert'
  | 'buzzer'
  | 'tapConfirm';

const STORAGE_KEY = 'street_fut_sound_enabled';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('street-fut:sound-change'));
  } catch {
    // Ignore storage quota errors in restricted browsing contexts
  }
}

export function triggerHaptic(pattern: number | number[] = 18): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported environments
    }
  }
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  wave: OscillatorType = 'sine',
  endFrequency?: number,
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(frequency, now);
  if (endFrequency !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFrequency, now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Zero-asset Web Audio API sports synthesizer (100% offline PWA compatible).
 */
export function playSoundEffect(effect: SoundEffectName): void {
  if (!isSoundEnabled()) {
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  switch (effect) {
    case 'whistleStart': {
      // Crisp referee pea-whistle blast
      playTone(ctx, 2750, 0, 0.34, 0.14, 'triangle', 2920);
      playTone(ctx, 2820, 0.02, 0.3, 0.08, 'sine', 2680);
      triggerHaptic([35, 30, 50]);
      break;
    }
    case 'whistleFullTime': {
      // Classic short - short - long final whistle
      playTone(ctx, 2780, 0, 0.16, 0.14, 'triangle');
      playTone(ctx, 2820, 0.22, 0.16, 0.14, 'triangle');
      playTone(ctx, 2860, 0.44, 0.46, 0.16, 'triangle', 2700);
      triggerHaptic([40, 40, 40, 40, 120]);
      break;
    }
    case 'goalHorn': {
      // Celebratory stadium chord swell
      playTone(ctx, 392, 0, 0.22, 0.12, 'sawtooth', 440);
      playTone(ctx, 523.25, 0.08, 0.28, 0.11, 'triangle', 587.33);
      playTone(ctx, 783.99, 0.14, 0.34, 0.09, 'sine');
      triggerHaptic([30, 20, 60]);
      break;
    }
    case 'cardAlert': {
      // Sharp two-tone disciplinary alert
      playTone(ctx, 880, 0, 0.12, 0.11, 'square');
      playTone(ctx, 620, 0.13, 0.18, 0.11, 'square');
      triggerHaptic([25, 25, 25]);
      break;
    }
    case 'buzzer': {
      // Arena shot-clock / period buzzer
      playTone(ctx, 195, 0, 0.45, 0.14, 'sawtooth', 180);
      playTone(ctx, 245, 0, 0.45, 0.09, 'square', 230);
      triggerHaptic(90);
      break;
    }
    case 'tapConfirm': {
      // Subtle tactile click for creating teams / adding players / tabs
      playTone(ctx, 620, 0, 0.06, 0.06, 'sine', 860);
      triggerHaptic(12);
      break;
    }
  }
}
