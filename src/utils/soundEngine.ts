const SOUND_PREF_STORAGE_KEY = 'tributcalend_sound_enabled';

let sharedAudioCtx: AudioContext | null = null;
let unlocked = false;
let activeHeartbeatTimer: number | null = null;

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(SOUND_PREF_STORAGE_KEY);
    if (saved === null) return true;
    return saved === '1' || saved === 'true';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREF_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignorar
  }
  if (!enabled) {
    stopHeartbeatSequence();
  }
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockAudioOnFirstGesture(): void {
  if (typeof window === 'undefined') return;
  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (!unlocked) {
      try {
        const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
        unlocked = true;
      } catch {
        // ignorar
      }
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('touchstart', unlock, { passive: true, once: true });
  window.addEventListener('click', unlock, { passive: true, once: true });
}

function createMasterBus(ctx: AudioContext): AudioNode {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-12, ctx.currentTime);
  compressor.knee.setValueAtTime(14, ctx.currentTime);
  compressor.ratio.setValueAtTime(8, ctx.currentTime);
  compressor.attack.setValueAtTime(0.003, ctx.currentTime);
  compressor.release.setValueAtTime(0.14, ctx.currentTime);
  compressor.connect(ctx.destination);
  return compressor;
}

function triggerPocketPulse(
  ctx: AudioContext,
  destination: AudioNode,
  startTime: number,
  baseFreq: number,
  endFreq: number,
  duration: number,
  peakGain: number
): void {
  const oscSub = ctx.createOscillator();
  const gainSub = ctx.createGain();
  oscSub.type = 'sine';
  oscSub.frequency.setValueAtTime(baseFreq, startTime);
  oscSub.frequency.exponentialRampToValueAtTime(Math.max(48, endFreq), startTime + duration);

  const oscMid = ctx.createOscillator();
  const gainMid = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  oscMid.type = 'sawtooth';
  oscMid.frequency.setValueAtTime(baseFreq * 2.4, startTime);
  oscMid.frequency.exponentialRampToValueAtTime(Math.max(115, endFreq * 2.1), startTime + duration);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(580, startTime);
  filter.Q.setValueAtTime(1.5, startTime);

  gainSub.gain.setValueAtTime(0.0001, startTime);
  gainSub.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
  gainSub.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  gainMid.gain.setValueAtTime(0.0001, startTime);
  gainMid.gain.linearRampToValueAtTime(peakGain * 0.62, startTime + 0.012);
  gainMid.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.85);

  oscSub.connect(gainSub);
  gainSub.connect(destination);
  oscMid.connect(filter);
  filter.connect(gainMid);
  gainMid.connect(destination);

  oscSub.start(startTime);
  oscMid.start(startTime);
  oscSub.stop(startTime + duration + 0.04);
  oscMid.stop(startTime + duration + 0.04);
}

function triggerSingleHeartbeatCycle(
  ctx: AudioContext,
  startTime: number,
  gainLevel: number,
  urgent: boolean
): void {
  const master = createMasterBus(ctx);
  const lubDuration = urgent ? 0.22 : 0.25;
  const dubOffset = urgent ? 0.19 : 0.24;
  const dubDuration = urgent ? 0.19 : 0.22;

  triggerPocketPulse(ctx, master, startTime, urgent ? 122 : 108, 56, lubDuration, gainLevel);
  triggerPocketPulse(
    ctx,
    master,
    startTime + dubOffset,
    urgent ? 104 : 92,
    48,
    dubDuration,
    gainLevel * 0.88
  );
}

export function stopHeartbeatSequence(): void {
  if (activeHeartbeatTimer !== null) {
    window.clearTimeout(activeHeartbeatTimer);
    activeHeartbeatTimer = null;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {
    // ignorar
  }
}

export function playStartupChime(options?: { force?: boolean }): boolean { if (typeof window !== 'undefined') return false; // desactivado
  if (!options?.force && !isSoundEnabled()) return false;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const master = createMasterBus(ctx);
    const now = ctx.currentTime + 0.03;
    const notes = [
      { freq: 523.25, offset: 0.0, dur: 0.42, gain: 0.36 }, // C5
      { freq: 659.25, offset: 0.09, dur: 0.48, gain: 0.34 }, // E5
      { freq: 783.99, offset: 0.18, dur: 0.65, gain: 0.38 }, // G5
      { freq: 1046.5, offset: 0.28, dur: 0.8, gain: 0.24 }, // C6
    ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.offset);
      gain.gain.setValueAtTime(0.0001, now + n.offset);
      gain.gain.linearRampToValueAtTime(n.gain, now + n.offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.offset + n.dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + n.offset);
      osc.stop(now + n.offset + n.dur + 0.03);
    });
    return true;
  } catch {
    return false;
  }
}

export function playDeadlineHeartbeat(
  daysRemaining: number,
  options?: { force?: boolean; isFiled?: boolean }
): boolean {
  if (!options?.force && !isSoundEnabled()) return false;
  if (options?.isFiled && !options?.force) {
    stopHeartbeatSequence();
    return false;
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  stopHeartbeatSequence();

  const isDueTodayOrUrgent = daysRemaining <= 2 && daysRemaining >= 0;
  const isDueMonth = daysRemaining >= 0 && daysRemaining <= 31;

  const beats = isDueTodayOrUrgent ? 10 : isDueMonth ? 7 : 4;
  const intervalSec = isDueTodayOrUrgent ? 0.56 : isDueMonth ? 0.78 : 0.92;
  const gainLevel = isDueTodayOrUrgent ? 1.0 : isDueMonth ? 0.92 : 0.78;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const pattern: number[] = [];
      for (let i = 0; i < Math.min(beats, 6); i++) {
        pattern.push(120, 85, 165, isDueTodayOrUrgent ? 260 : 420);
      }
      navigator.vibrate(pattern);
    }
  } catch {
    // ignorar
  }

  const now = ctx.currentTime + 0.04;
  for (let i = 0; i < beats; i++) {
    const fadeFactor = i === beats - 1 ? 0.65 : i === beats - 2 ? 0.88 : 1;
    triggerSingleHeartbeatCycle(
      ctx,
      now + i * intervalSec,
      gainLevel * fadeFactor,
      isDueTodayOrUrgent
    );
  }

  const totalMs = Math.ceil((beats * intervalSec + 0.6) * 1000);
  activeHeartbeatTimer = window.setTimeout(() => {
    activeHeartbeatTimer = null;
  }, totalMs);

  return true;
}

export function playNotificationChime(options?: { force?: boolean }): boolean {
  if (!options?.force && !isSoundEnabled()) return false;
  return playStartupChime({ force: true });
}