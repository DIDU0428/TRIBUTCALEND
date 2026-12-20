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
    // ignorar errores de almacenamiento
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
  compressor.threshold.setValueAtTime(-16, ctx.currentTime);
  compressor.knee.setValueAtTime(22, ctx.currentTime);
  compressor.ratio.setValueAtTime(5, ctx.currentTime);
  compressor.attack.setValueAtTime(0.006, ctx.currentTime);
  compressor.release.setValueAtTime(0.18, ctx.currentTime);
  compressor.connect(ctx.destination);
  return compressor;
}

function triggerWarmPulse(
  ctx: AudioContext,
  destination: AudioNode,
  startTime: number,
  baseFreq: number,
  endFreq: number,
  duration: number,
  peakGain: number
): void {
  // 1) Capa profunda organica (sensacion de pecho)
  const oscSub = ctx.createOscillator();
  const gainSub = ctx.createGain();
  oscSub.type = 'sine';
  oscSub.frequency.setValueAtTime(baseFreq, startTime);
  oscSub.frequency.exponentialRampToValueAtTime(Math.max(38, endFreq), startTime + duration);

  // 2) Capa calida presente (audible en parlantes pequeños y dentro del bolsillo)
  const oscPocket = ctx.createOscillator();
  const gainPocket = ctx.createGain();
  const lowpass = ctx.createBiquadFilter();
  oscPocket.type = 'triangle';
  oscPocket.frequency.setValueAtTime(baseFreq * 2.15, startTime);
  oscPocket.frequency.exponentialRampToValueAtTime(Math.max(75, endFreq * 2.0), startTime + duration);
  lowpass.type = 'lowpass';
  lowpass.frequency.setValueAtTime(420, startTime);
  lowpass.Q.setValueAtTime(1.2, startTime);

  // Envolvente suave y agradable (sin golpes bruscos)
  gainSub.gain.setValueAtTime(0.0001, startTime);
  gainSub.gain.linearRampToValueAtTime(peakGain, startTime + 0.022);
  gainSub.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  gainPocket.gain.setValueAtTime(0.0001, startTime);
  gainPocket.gain.linearRampToValueAtTime(peakGain * 0.72, startTime + 0.018);
  gainPocket.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.88);

  oscSub.connect(gainSub);
  gainSub.connect(destination);

  oscPocket.connect(lowpass);
  lowpass.connect(gainPocket);
  gainPocket.connect(destination);

  oscSub.start(startTime);
  oscPocket.start(startTime);
  oscSub.stop(startTime + duration + 0.04);
  oscPocket.stop(startTime + duration + 0.04);
}

function triggerSingleHeartbeatCycle(
  ctx: AudioContext,
  startTime: number,
  gainLevel: number,
  urgent: boolean
): void {
  const master = createMasterBus(ctx);
  const lubDuration = urgent ? 0.22 : 0.26;
  const dubOffset = urgent ? 0.2 : 0.25;
  const dubDuration = urgent ? 0.19 : 0.22;

  // LUB (calido y claro)
  triggerWarmPulse(ctx, master, startTime, urgent ? 102 : 92, 46, lubDuration, gainLevel);
  // DUB (eco suave y envolvente)
  triggerWarmPulse(
    ctx,
    master,
    startTime + dubOffset,
    urgent ? 88 : 78,
    40,
    dubDuration,
    gainLevel * 0.82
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
  const intervalSec = isDueTodayOrUrgent ? 0.58 : isDueMonth ? 0.8 : 0.94;
  const gainLevel = isDueTodayOrUrgent ? 0.98 : isDueMonth ? 0.86 : 0.68;

  const now = ctx.currentTime + 0.04;
  for (let i = 0; i < beats; i++) {
    const fadeFactor = i === beats - 1 ? 0.6 : i === beats - 2 ? 0.85 : 1;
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
    gain.gain.linearRampToValueAtTime(0.32, now + 0.02);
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