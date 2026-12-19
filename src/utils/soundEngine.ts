/* TRIBUTCALEND Dynamic Sound Engine — Pure Web Audio API (Zero External Audio Files)
 * - Gentle realistic lub-dub heartbeat on opening "Mis Vencimientos"
 * - Automatic urgency escalation when daysRemaining <= 2 (faster, more intense, louder)
 * - Distinctive alert chime when a new in-app notification arrives
 * - Respects browser/Android autoplay rules (auto-unlocks on first user gesture)
 */

const SOUND_PREF_STORAGE_KEY = 'tributcalend_sound_enabled_v1';

let sharedAudioCtx: AudioContext | null = null;
let unlocked = false;
let activeHeartbeatTimer: number | null = null;

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(SOUND_PREF_STORAGE_KEY);
    if (saved === null) return true; // Enabled by default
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
  if (typeof window === 'undefined' || unlocked) return;
  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    unlocked = true;
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    window.removeEventListener('touchstart', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

function triggerSingleHeartbeatCycle(ctx: AudioContext, startTime: number, gainLevel: number, urgent: boolean): void {
  // "Lub" (S1) — warm low-frequency thump
  const lubOsc = ctx.createOscillator();
  const lubGain = ctx.createGain();
  const lubFilter = ctx.createBiquadFilter();
  lubFilter.type = 'lowpass';
  lubFilter.frequency.setValueAtTime(urgent ? 185 : 145, startTime);

  lubOsc.type = 'sine';
  lubOsc.frequency.setValueAtTime(urgent ? 94 : 78, startTime);
  lubOsc.frequency.exponentialRampToValueAtTime(38, startTime + 0.13);

  lubGain.gain.setValueAtTime(0.0001, startTime);
  lubGain.gain.linearRampToValueAtTime(gainLevel, startTime + 0.022);
  lubGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.17);

  lubOsc.connect(lubFilter);
  lubFilter.connect(lubGain);
  lubGain.connect(ctx.destination);
  lubOsc.start(startTime);
  lubOsc.stop(startTime + 0.19);

  // "Dub" (S2) — crisp secondary cardiac pulse ~170ms (urgent) or ~215ms (normal) later
  const dubOffset = urgent ? 0.165 : 0.215;
  const dubTime = startTime + dubOffset;
  const dubOsc = ctx.createOscillator();
  const dubGain = ctx.createGain();
  const dubFilter = ctx.createBiquadFilter();
  dubFilter.type = 'lowpass';
  dubFilter.frequency.setValueAtTime(urgent ? 220 : 170, dubTime);

  dubOsc.type = 'triangle';
  dubOsc.frequency.setValueAtTime(urgent ? 115 : 92, dubTime);
  dubOsc.frequency.exponentialRampToValueAtTime(46, dubTime + 0.11);

  dubGain.gain.setValueAtTime(0.0001, dubTime);
  dubGain.gain.linearRampToValueAtTime(gainLevel * 0.78, dubTime + 0.018);
  dubGain.gain.exponentialRampToValueAtTime(0.0001, dubTime + 0.14);

  dubOsc.connect(dubFilter);
  dubFilter.connect(dubGain);
  dubGain.connect(ctx.destination);
  dubOsc.start(dubTime);
  dubOsc.stop(dubTime + 0.16);
}

export function stopHeartbeatSequence(): void {
  if (activeHeartbeatTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(activeHeartbeatTimer);
    activeHeartbeatTimer = null;
  }
}

/**
 * Plays a realistic heartbeat sequence for a few seconds when opening "Mis Vencimientos".
 * - Normal mode (> 2 days remaining): gentle ~68 BPM for 3 beats (~2.7s), soft volume
 * - Urgent mode (<= 2 days remaining or overdue): accelerated ~112 BPM for 6 beats (~3.4s), noticeably stronger
 */
export function playDeadlineHeartbeat(
  daysRemaining: number,
  options?: { force?: boolean; isFiled?: boolean }
): boolean {
  if (!options?.force && !isSoundEnabled()) return false;
  if (options?.isFiled && !options?.force) return false;

  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  stopHeartbeatSequence();

  const isUrgent = daysRemaining <= 2;
  const beats = isUrgent ? 6 : 3;
  const intervalSec = isUrgent ? 0.54 : 0.92;
  const gainLevel = isUrgent ? 0.42 : 0.2;

  const now = ctx.currentTime + 0.04;
  for (let i = 0; i < beats; i++) {
    triggerSingleHeartbeatCycle(ctx, now + i * intervalSec, gainLevel, isUrgent);
  }

  // Subtle vibration on supported mobile phones in urgent mode
  if (isUrgent && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([120, 80, 140, 180, 120, 80, 140]);
    } catch {
      // ignore vibrate restrictions
    }
  }

  return true;
}

/**
 * Plays a distinctive royal crystal alert chime when a new in-app notification arrives.
 */
export function playNotificationChime(options?: { force?: boolean }): boolean {
  if (!options?.force && !isSoundEnabled()) return false;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  const now = ctx.currentTime + 0.02;
  const notes = [659.25, 880.0, 1174.66]; // E5 -> A5 -> D6 executive chime
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.11;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.38);
  });

  return true;
}
