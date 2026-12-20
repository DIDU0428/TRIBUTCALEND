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
    // ignore storage errors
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
        // ignore unlock errors
      }
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('touchstart', unlock, { passive: true, once: true });
  window.addEventListener('click', unlock, { passive: true, once: true });
}

function createMasterBus(ctx: AudioContext): AudioNode {
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-14, ctx.currentTime);
  compressor.knee.setValueAtTime(18, ctx.currentTime);
  compressor.ratio.setValueAtTime(6, ctx.currentTime);
  compressor.attack.setValueAtTime(0.004, ctx.currentTime);
  compressor.release.setValueAtTime(0.14, ctx.currentTime);
  compressor.connect(ctx.destination);
  return compressor;
}

function triggerPulseLayer(
  ctx: AudioContext,
  destination: AudioNode,
  startTime: number,
  startFreq: number,
  endFreq: number,
  duration: number,
  peakGain: number
): void {
  // Capa grave (cuerpo del latido)
  const oscSub = ctx.createOscillator();
  const gainSub = ctx.createGain();
  oscSub.type = 'sine';
  oscSub.frequency.setValueAtTime(startFreq, startTime);
  oscSub.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), startTime + duration);

  // Capa media-grave (audible y envolvente en parlantes pequeños de celular)
  const oscBody = ctx.createOscillator();
  const gainBody = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  oscBody.type = 'triangle';
  oscBody.frequency.setValueAtTime(startFreq * 1.95, startTime);
  oscBody.frequency.exponentialRampToValueAtTime(Math.max(48, endFreq * 1.85), startTime + duration);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(340, startTime);
  filter.Q.setValueAtTime(1.8, startTime);

  gainSub.gain.setValueAtTime(0.0001, startTime);
  gainSub.gain.linearRampToValueAtTime(peakGain, startTime + 0.018);
  gainSub.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  gainBody.gain.setValueAtTime(0.0001, startTime);
  gainBody.gain.linearRampToValueAtTime(peakGain * 0.62, startTime + 0.014);
  gainBody.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.9);

  oscSub.connect(gainSub);
  gainSub.connect(destination);

  oscBody.connect(filter);
  filter.connect(gainBody);
  gainBody.connect(destination);

  oscSub.start(startTime);
  oscBody.start(startTime);
  oscSub.stop(startTime + duration + 0.03);
  oscBody.stop(startTime + duration + 0.03);
}

function triggerSingleHeartbeatCycle(
  ctx: AudioContext,
  startTime: number,
  gainLevel: number,
  urgent: boolean
): void {
  const master = createMasterBus(ctx);
  const lubDuration = urgent ? 0.2 : 0.24;
  const dubOffset = urgent ? 0.19 : 0.23;
  const dubDuration = urgent ? 0.18 : 0.21;

  // LUB (primer impacto fuerte)
  triggerPulseLayer(ctx, master, startTime, urgent ? 96 : 86, 40, lubDuration, gainLevel);
  // DUB (segundo impacto envolvente)
  triggerPulseLayer(
    ctx,
    master,
    startTime + dubOffset,
    urgent ? 82 : 72,
    34,
    dubDuration,
    gainLevel * 0.78
  );
}

export function stopHeartbeatSequence(): void {
  if (activeHeartbeatTimer !== null) {
    window.clearTimeout(activeHeartbeatTimer);
    activeHeartbeatTimer = null;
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
  const gainLevel = isDueTodayOrUrgent ? 0.95 : isDueMonth ? 0.78 : 0.58;

  const now = ctx.currentTime + 0.04;
  for (let i = 0; i < beats; i++) {
    const fadeFactor = i === beats - 1 ? 0.65 : i === beats - 2 ? 0.85 : 1;
    triggerSingleHeartbeatCycle(
      ctx,
      now + i * intervalSec,
      gainLevel * fadeFactor,
      isDueTodayOrUrgent
    );
  }

  const totalMs = Math.ceil((beats * intervalSec + 0.5) * 1000);
  activeHeartbeatTimer = window.setTimeout(() => {
    activeHeartbeatTimer = null;
  }, totalMs);

  return true;
}

export function playNotificationChime(options?: { force?: boolean }): boolean {
  if (!options?.force && !isSoundEnabled()) return false;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime + 0.02;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
    return true;
  } catch {
    return false;
  }
}