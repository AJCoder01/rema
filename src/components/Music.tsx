import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import './music.css';

const PREFERENCE_KEY = 'rema.music';
const TRACK_SRC = '/chopin-prelude.mp3';
const TRACK_TITLE = 'Chopin, Prelude in E minor · Piano by Ivan Ilić';
const TARGET_VOLUME = 0.38;

type Playback = 'off' | 'starting' | 'playing' | 'blocked' | 'failed';

const Music = createContext<{
  playback: Playback;
  toggle: () => void;
} | null>(null);

function readPreference() {
  try {
    return localStorage.getItem(PREFERENCE_KEY) === 'on';
  } catch {
    return false;
  }
}

function writePreference(on: boolean) {
  try {
    localStorage.setItem(PREFERENCE_KEY, on ? 'on' : 'off');
  } catch {
    // Playback still works for this visit when browser storage is unavailable.
  }
}

export function MusicProvider({ children }: { children: ReactNode }) {
  const audio = useRef<HTMLAudioElement>(null);
  const wanted = useRef(false);
  const attempt = useRef(0);
  const fadeFrame = useRef(0);
  const programmaticPause = useRef(false);
  const statusRef = useRef<Playback>('off');
  const [playback, setPlaybackState] = useState<Playback>('off');
  const setPlayback = useCallback((next: Playback) => {
    statusRef.current = next;
    setPlaybackState(next);
  }, []);

  const stopFade = useCallback(() => {
    if (fadeFrame.current) {
      cancelAnimationFrame(fadeFrame.current);
      fadeFrame.current = 0;
    }
  }, []);

  const rampVolume = useCallback(
    (player: HTMLAudioElement, to: number, durationMs: number, onDone?: () => void) => {
      stopFade();
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced || durationMs <= 0 || document.hidden) {
        try {
          player.volume = to;
        } catch {
          // Ignore read-only volume platforms.
        }
        onDone?.();
        return;
      }
      const from = player.volume;
      const start = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - start) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        try {
          player.volume = Math.max(0, Math.min(1, from + (to - from) * eased));
        } catch {
          // Ignore read-only volume platforms.
        }
        if (progress < 1) {
          fadeFrame.current = requestAnimationFrame(step);
        } else {
          fadeFrame.current = 0;
          onDone?.();
        }
      };
      fadeFrame.current = requestAnimationFrame(step);
    },
    [stopFade],
  );

  const pauseNow = useCallback(
    (player: HTMLAudioElement) => {
      stopFade();
      if (!player.paused) {
        programmaticPause.current = true;
        player.pause();
      }
    },
    [stopFade],
  );

  const sync = useCallback(
    (gentlePause = false) => {
      const player = audio.current;
      if (!player) return;
      const ticket = ++attempt.current;
      if (!wanted.current || document.hidden) {
        setPlayback('off');
        if (gentlePause && !player.paused && !document.hidden) {
          rampVolume(player, 0, 220, () => {
            if (ticket === attempt.current) pauseNow(player);
          });
        } else {
          pauseNow(player);
        }
        return;
      }
      if (!player.src || player.error) player.src = TRACK_SRC;
      stopFade();
      try {
        player.volume = player.paused ? 0.02 : player.volume;
      } catch {
        // Ignore read-only volume platforms.
      }
      setPlayback('starting');
      // Keep play() inside the click call stack for browsers that require a user gesture.
      void player
        .play()
        .then(() => {
          if (ticket !== attempt.current) return;
          setPlayback('playing');
          rampVolume(player, TARGET_VOLUME, 420);
        })
        .catch((error: unknown) => {
          if (ticket !== attempt.current) return;
          setPlayback(error instanceof DOMException && error.name === 'NotAllowedError' ? 'blocked' : 'failed');
        });
    },
    [pauseNow, rampVolume, stopFade],
  );

  useEffect(() => {
    wanted.current = readPreference();
    if (wanted.current) sync();
    const onVisibility = () => sync(false);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopFade();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sync, stopFade]);

  function toggle() {
    wanted.current = playback !== 'playing' && playback !== 'starting';
    writePreference(wanted.current);
    sync(!wanted.current);
  }

  return (
    <Music.Provider value={{ playback, toggle }}>
      <audio
        ref={audio}
        loop
        preload="none"
        onPause={(event) => {
          const player = event.currentTarget;
          if (!player.paused || player.error) return;
          const wasProgrammatic = programmaticPause.current;
          programmaticPause.current = false;
          if (statusRef.current !== 'playing') return;
          if (!wasProgrammatic && !document.hidden) {
            wanted.current = false;
            writePreference(false);
          }
          setPlayback('off');
        }}
        onError={() => {
          stopFade();
          setPlayback('failed');
        }}
      />
      {children}
    </Music.Provider>
  );
}

export function MusicButton() {
  const { playback, toggle } = useContext(Music)!;
  const active = playback === 'playing' || playback === 'starting';
  const text = {
    off: 'Music off',
    starting: 'Loading…',
    playing: 'Music on',
    blocked: 'Play music',
    failed: 'Retry music',
  }[playback];
  return (
    <button
      type="button"
      className="music-button"
      data-playback={playback}
      aria-label="Background music"
      aria-pressed={active}
      title={text + ' · ' + TRACK_TITLE}
      onClick={toggle}
    >
      <span className="music-wave" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="music-label">{text}</span>
      <span className="sr-only" role="status">
        {playback === 'failed'
          ? 'Music could not load. Press the music button to retry.'
          : playback === 'blocked'
            ? 'Press the music button to resume playback.'
            : ''}
      </span>
    </button>
  );
}
