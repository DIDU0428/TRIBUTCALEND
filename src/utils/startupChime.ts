let playedThisBoot = false;
let armed = false;

function tryPlayChime(): Promise<boolean> {
  if (playedThisBoot) return Promise.resolve(true);
  try {
    const audio = new Audio('./tc-startup-chime.wav');
    audio.volume = 0.75;
    audio.preload = 'auto';
    return audio
      .play()
      .then(() => {
        playedThisBoot = true;
        return true;
      })
      .catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

export function initStartupChime(): void {
  if (playedThisBoot || armed) return;
  try {
    if (sessionStorage.getItem('tc_chime_played') === '1') return;
  } catch {
    // ignorar si storage no está disponible
  }

  void tryPlayChime().then((ok) => {
    if (ok) {
      try { sessionStorage.setItem('tc_chime_played', '1'); } catch {}
      return;
    }
    if (armed) return;
    armed = true;
    const onFirstGesture = () => {
      if (playedThisBoot) return;
      void tryPlayChime().then((started) => {
        if (started) {
          try { sessionStorage.setItem('tc_chime_played', '1'); } catch {}
          window.removeEventListener('pointerdown', onFirstGesture, true);
          window.removeEventListener('touchstart', onFirstGesture, true);
          window.removeEventListener('click', onFirstGesture, true);
        }
      });
    };
    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('click', onFirstGesture, { capture: true, passive: true });
  });
}