import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { SkipForward } from 'lucide-react';
import './music.css';

const PREFERENCE_KEY = 'rema.music';
const TRACK_INDEX_KEY = 'rema.music.track';
const TARGET_VOLUME = 0.36;

const PLAYLIST = [
  '/chopin-prelude.mp3',
  '/audio/satie-gymnopedie.mp3',
  '/audio/debussy-clair-de-lune.mp3',
  '/audio/chopin-nocturne.mp3',
] as const;

type Playback = 'off' | 'starting' | 'playing' | 'blocked' | 'failed';

const Music = createContext<{
  playback: Playback;
  trackIndex: number;
  trackCount: number;
  toggle: () => void;
  nextTrack: () => void;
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

function readTrackIndex() {
  try {
    const raw = Number(localStorage.getItem(TRACK_INDEX_KEY));
    return Number.isInteger(raw) && raw >= 0 && raw < PLAYLIST.length ? raw : 0;
  } catch {
    return 0;
  }
}

function writeTrackIndex(index: number) {
  try {
    localStorage.setItem(TRACK_INDEX_KEY, String(index));
  } catch {
    // Ignore unavailable storage.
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
  const [trackIndex, setTrackIndexState] = useState<number>(readTrackIndex);
  const trackIndexRef = useRef(trackIndex);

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
    (gentlePause = false, forceSrc = false) => {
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
      const src = PLAYLIST[trackIndexRef.current];
      if (forceSrc || !player.src || !player.src.endsWith(src) || player.error) {
        player.src = src;
        player.currentTime = 0;
      }
      stopFade();
      try {
        player.volume = player.paused || forceSrc ? 0.02 : player.volume;
      } catch {
        // Ignore read-only volume platforms.
      }
      setPlayback('starting');
      void player
        .play()
        .then(() => {
          if (ticket !== attempt.current) return;
          setPlayback('playing');
          rampVolume(player, TARGET_VOLUME, 460);
        })
        .catch((error: unknown) => {
          if (ticket !== attempt.current) return;
          setPlayback(error instanceof DOMException && error.name === 'NotAllowedError' ? 'blocked' : 'failed');
        });
    },
    [pauseNow, rampVolume, stopFade, setPlayback],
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

  const advanceTrack = useCallback(() => {
    const next = (trackIndexRef.current + 1) % PLAYLIST.length;
    trackIndexRef.current = next;
    setTrackIndexState(next);
    writeTrackIndex(next);
    if (!wanted.current) {
      wanted.current = true;
      writePreference(true);
    }
    sync(false, true);
  }, [sync]);

  function toggle() {
    wanted.current = playback !== 'playing' && playback !== 'starting';
    writePreference(wanted.current);
    sync(!wanted.current);
  }

  return (
    <Music.Provider
      value={{
        playback,
        trackIndex,
        trackCount: PLAYLIST.length,
        toggle,
        nextTrack: advanceTrack,
      }}
    >
      <audio
        ref={audio}
        preload="none"
        onEnded={() => {
          if (wanted.current && !document.hidden) advanceTrack();
        }}
        onPause={(event) => {
          const player = event.currentTarget;
          if (!player.paused || player.error || player.ended) return;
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
  const { playback, trackIndex, trackCount, toggle, nextTrack } = useContext(Music)!;
  const active = playback === 'playing' || playback === 'starting';
  const counter = `${String(trackIndex + 1).padStart(2, '0')}/${String(trackCount).padStart(2, '0')}`;
  const label = {
    off: 'Sound',
    starting: '…',
    playing: counter,
    blocked: 'Play',
    failed: 'Retry',
  }[playback];

  return (
    <div className={'music-group' + (active ? ' is-active' : '')}>
      <button
        type="button"
        className="music-button"
        data-playback={playback}
        aria-label="Background music"
        aria-pressed={active}
        title={active ? `Ambient soundtrack ${counter} — click to pause` : 'Play looping ambient soundtracks'}
        onClick={toggle}
      >
        <span className="music-wave" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="music-label">{label}</span>
        <span className="sr-only" role="status">
          {playback === 'failed'
            ? 'Music could not load. Press the music button to retry.'
            : playback === 'blocked'
              ? 'Press the music button to resume playback.'
              : ''}
        </span>
      </button>
      {active && (
        <button
          type="button"
          className="music-next"
          aria-label="Next soundtrack"
          title="Next soundtrack"
          onClick={nextTrack}
        >
          <SkipForward size={13} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
