'use client';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import type { Json, ShownVideo } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { SeekBar } from '@/common/components/controls';
import { Pause, Play, SoundOff, SoundOn, Whole } from '@/common/components/icons';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { PLAYER_STATE, type PlayerState } from '@/common/constants/progress';
import { clockOf } from '@/common/helpers/video-file';
import '@/common/components/video-player.css';

/** The one that plays. A second one would talk over it. */
let playing: HTMLVideoElement | null = null;

type State = PlayerState;

interface Props {
  video: Json<Omit<ShownVideo, 'words'>>;
  /** What is said in it, for whoever cannot hear it. */
  words: string | null;
  /** To stand after "Play": "the video of Opening Night". */
  name: string;
}

/** A video that nobody hears or loads before they press play, and that stops when it leaves the screen. */
export const VideoPlayer = ({
  video: { url, stillUrl, width, height, seconds },
  words,
  name,
}: Props) => {
  const frame = useRef<HTMLFieldSetElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<State>(PLAYER_STATE.UNTOUCHED);
  const [at, setAt] = useState(0);
  const [muted, setMuted] = useState(false);
  const [filling, setFilling] = useState(false);
  const started = state !== PLAYER_STATE.UNTOUCHED;
  const runs = state === PLAYER_STATE.PLAYING || state === PLAYER_STATE.LOADING;

  useEffect(() => {
    const [box, it] = [frame.current!, film.current!];
    const pause = () => it.pause();
    const watcher = new IntersectionObserver((entries) => {
      if (!entries.at(-1)?.isIntersecting) {
        pause();
      }
    });
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        pause();
      }
    };
    const onFill = () => setFilling(document.fullscreenElement === box);
    watcher.observe(box);
    document.addEventListener('visibilitychange', onHide);
    box.addEventListener('fullscreenchange', onFill);
    return () => {
      watcher.disconnect();
      document.removeEventListener('visibilitychange', onHide);
      box.removeEventListener('fullscreenchange', onFill);
    };
  }, []);
  // The button that was pressed is gone, and the one that stops it is what they may want next
  useEffect(() => {
    if (runs && document.activeElement === document.body) {
      toggle.current?.focus({ preventScroll: true });
    }
  }, [runs]);

  const play = () => {
    const it = film.current!;
    setState(PLAYER_STATE.LOADING);
    if (it.error) {
      it.load();
    }
    it.play().catch(() => {
      // Stopped before it began, or not allowed by the browser. What did not load is said by `onError`
      if (!it.error) {
        setState(PLAYER_STATE.PAUSED);
      }
    });
  };
  const seek = (to: number) => {
    film.current!.currentTime = to;
    setAt(to);
  };
  const fill = () => {
    if (document.fullscreenElement) {
      return void document.exitFullscreen();
    }
    // An iPhone fills its screen only with the video itself, and then with its own controls
    const it = film.current as HTMLVideoElement & { webkitEnterFullscreen?(): void };
    if ('requestFullscreen' in HTMLElement.prototype) {
      frame.current!.requestFullscreen().catch(() => undefined);
    } else {
      it.webkitEnterFullscreen?.();
    }
  };

  return (
    <div>
      <fieldset
        ref={frame}
        aria-label={name}
        className="video"
        style={{ '--shape': width / height } as CSSProperties}
      >
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- what is said stands under it as text, and the button in the bar does the same as a press on the picture */}
        <video
          ref={film}
          src={url}
          poster={started ? stillUrl : undefined}
          preload="none"
          playsInline
          muted={muted}
          onClick={() => (runs ? film.current?.pause() : play())}
          onPlay={({ currentTarget }) => {
            if (playing !== currentTarget) {
              playing?.pause();
            }
            playing = currentTarget;
          }}
          onPlaying={() => setState(PLAYER_STATE.PLAYING)}
          onWaiting={() => setState(PLAYER_STATE.LOADING)}
          // Chrome also says this after a video that did not load
          onPause={({ currentTarget }) =>
            setState(currentTarget.error ? PLAYER_STATE.FAILED : PLAYER_STATE.PAUSED)
          }
          onTimeUpdate={({ currentTarget }) => setAt(currentTarget.currentTime)}
          onError={() => setState(PLAYER_STATE.FAILED)}
        />
        {!started && (
          <button
            type="button"
            className="video-start"
            aria-label={`Play, ${clockOf(seconds)}: ${name}`}
            onClick={play}
          >
            {/* oxlint-disable-next-line nextjs/no-img-element -- made in the one size it needs */}
            <img src={stillUrl} width={width} height={height} alt="" loading="lazy" />
            <span className="btn" data-size="small">
              <Play />
              <span className="figures">Play, {clockOf(seconds)}</span>
            </span>
          </button>
        )}
        {state === PLAYER_STATE.FAILED && (
          <div role="alert" className="video-failed">
            <p className="font-semibold">
              This video did not load. Check your connection, then try again.
            </p>
            <Button size={BUTTON_SIZE.SMALL} onClick={play}>
              Try again
            </Button>
          </div>
        )}
        {started && state !== PLAYER_STATE.FAILED && (
          <div className="video-bar">
            <button
              ref={toggle}
              type="button"
              aria-label={runs ? 'Pause' : 'Play'}
              aria-busy={state === PLAYER_STATE.LOADING || undefined}
              onClick={() => (runs ? film.current?.pause() : play())}
            >
              {state === PLAYER_STATE.LOADING && <span className="spinner" aria-hidden />}
              {runs ? <Pause /> : <Play />}
            </button>
            <SeekBar at={at} seconds={seconds} onSeek={seek} />
            <span className="figures px-1 text-[0.9375rem] font-semibold">
              {clockOf(at)} / {clockOf(seconds)}
            </span>
            <button
              type="button"
              aria-label={muted ? 'Sound on' : 'Sound off'}
              onClick={() => setMuted(!muted)}
            >
              {muted ? <SoundOff /> : <SoundOn />}
            </button>
            <button
              type="button"
              aria-label={filling ? 'Leave full screen' : 'Full screen'}
              onClick={fill}
            >
              <Whole />
            </button>
          </div>
        )}
      </fieldset>
      {words && (
        <details className="mt-2 max-w-[40rem]">
          <summary className="inline-flex min-h-11 items-center font-bold underline underline-offset-3">
            What is said
          </summary>
          <p className="break-words whitespace-pre-line">{words}</p>
        </details>
      )}
    </div>
  );
};
