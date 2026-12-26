'use client';
import { type CSSProperties, useEffect, useRef } from 'react';
import { Button } from '@/common/components/button';
import { SeekBar } from '@/common/components/controls';
import { Pause, Play, SoundOff, SoundOn, Whole } from '@/common/components/icons';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { PLAYER_STATE } from '@/common/constants/progress';
import { isFocusLost } from '@/common/helpers/focus';
import { formatCountdown } from '@/common/helpers/format';
import { useVideoPlayer } from '@/common/hooks/use-video-player';
import type { VideoControlsProps, VideoPlayerProps } from '@/common/types/components';
import '@/common/components/video-player.css';

/** Nothing of it is loaded before they press play. */
export const VideoPlayer = ({
  video: { url, stillUrl, width, height, seconds },
  transcript,
  name,
}: VideoPlayerProps) => {
  const player = useVideoPlayer();
  const { frameRef, videoRef, videoEvents, state, isRunning, isMuted } = player;
  const hasStarted = state !== PLAYER_STATE.UNTOUCHED;
  const hasFailed = state === PLAYER_STATE.FAILED;
  return (
    <div>
      <fieldset
        ref={frameRef}
        aria-label={name}
        className="video"
        style={{ '--shape': width / height } as CSSProperties}
      >
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- what is said stands under it as text, and the button in the bar does the same as a press on the picture */}
        <video
          ref={videoRef}
          src={url}
          poster={hasStarted ? stillUrl : undefined}
          preload="none"
          playsInline
          muted={isMuted}
          onClick={player.togglePlay}
          {...videoEvents}
        />
        {!hasStarted && (
          <button
            type="button"
            className="video-start"
            aria-label={`Play, ${formatCountdown(seconds)}: ${name}`}
            onClick={player.play}
          >
            {/* oxlint-disable-next-line nextjs/no-img-element -- made in the one size it needs */}
            <img src={stillUrl} width={width} height={height} alt="" loading="lazy" />
            <span className="btn" data-size="small">
              <Play />
              <span className="figures">Play, {formatCountdown(seconds)}</span>
            </span>
          </button>
        )}
        {hasFailed && <VideoFailed onRetry={player.play} />}
        {hasStarted && !hasFailed && (
          <VideoControls
            state={state}
            position={player.position}
            durationSeconds={seconds}
            isRunning={isRunning}
            isMuted={isMuted}
            isFullscreen={player.isFullscreen}
            onTogglePlay={player.togglePlay}
            onSeek={player.seek}
            onToggleMuted={player.toggleMuted}
            onToggleFullscreen={player.toggleFullscreen}
          />
        )}
      </fieldset>
      {transcript && <Transcript>{transcript}</Transcript>}
    </div>
  );
};

const VideoFailed = ({ onRetry }: { onRetry(): void }) => (
  <div role="alert" className="video-failed">
    <p className="font-semibold">This video did not load. Check your connection, then try again.</p>
    <Button size={BUTTON_SIZE.SMALL} onClick={onRetry}>
      Try again
    </Button>
  </div>
);

const VideoControls = ({
  state,
  position,
  durationSeconds,
  isRunning,
  isMuted,
  isFullscreen,
  onTogglePlay,
  onSeek,
  onToggleMuted,
  onToggleFullscreen,
}: VideoControlsProps) => {
  const isLoading = state === PLAYER_STATE.LOADING;
  const playButtonRef = useRef<HTMLButtonElement>(null);
  // The button that was pressed is gone, and the one that stops it is what they may want next
  useEffect(() => {
    if (isRunning && isFocusLost()) {
      playButtonRef.current?.focus({ preventScroll: true });
    }
  }, [isRunning]);
  return (
    <div className="video-bar">
      <button
        ref={playButtonRef}
        type="button"
        aria-label={isRunning ? 'Pause' : 'Play'}
        aria-busy={isLoading || undefined}
        onClick={onTogglePlay}
      >
        {isLoading && <span className="spinner" aria-hidden />}
        {isRunning ? <Pause /> : <Play />}
      </button>
      <SeekBar position={position} durationSeconds={durationSeconds} onSeek={onSeek} />
      <span className="figures px-1 text-[0.9375rem] font-semibold">
        {formatCountdown(position)} / {formatCountdown(durationSeconds)}
      </span>
      <button type="button" aria-label={isMuted ? 'Sound on' : 'Sound off'} onClick={onToggleMuted}>
        {isMuted ? <SoundOff /> : <SoundOn />}
      </button>
      <button
        type="button"
        aria-label={isFullscreen ? 'Leave full screen' : 'Full screen'}
        onClick={onToggleFullscreen}
      >
        <Whole />
      </button>
    </div>
  );
};

const Transcript = ({ children }: { children: string }) => (
  <details className="mt-2 max-w-[40rem]">
    <summary className="inline-flex min-h-11 items-center font-bold underline underline-offset-3">
      What is said
    </summary>
    <p className="break-words whitespace-pre-line">{children}</p>
  </details>
);
