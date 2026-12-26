'use client';
import { useEffect, useRef, useState } from 'react';
import { PLAYER_STATE, type PlayerState } from '@/common/constants/progress';
import { logFailure } from '@/common/helpers/log-failure';
import type { VideoEvents } from '@/common/types/hooks';

/** A second one would talk over it. */
let playingVideo: HTMLVideoElement | null = null;

/** Only the video itself fills the screen of an iPhone, and then with its own controls. */
const showFullscreen = (frame: HTMLElement, video: HTMLVideoElement) => {
  if ('requestFullscreen' in HTMLElement.prototype) {
    frame.requestFullscreen().catch(() => undefined);
    return;
  }
  (video as HTMLVideoElement & { webkitEnterFullscreen?(): void }).webkitEnterFullscreen?.();
};

export const useVideoPlayer = () => {
  const frameRef = useRef<HTMLFieldSetElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<PlayerState>(PLAYER_STATE.UNTOUCHED);
  const [position, setPosition] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isRunning = state === PLAYER_STATE.PLAYING || state === PLAYER_STATE.LOADING;

  useEffect(() => {
    const frame = frameRef.current!;
    const video = videoRef.current!;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.at(-1)?.isIntersecting) {
        video.pause();
      }
    });
    const pauseWhenHidden = () => {
      if (document.visibilityState === 'hidden') {
        video.pause();
      }
    };
    const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === frame);
    observer.observe(frame);
    document.addEventListener('visibilitychange', pauseWhenHidden);
    frame.addEventListener('fullscreenchange', updateFullscreen);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      frame.removeEventListener('fullscreenchange', updateFullscreen);
    };
  }, []);

  const play = () => {
    const video = videoRef.current!;
    setState(PLAYER_STATE.LOADING);
    if (video.error) {
      video.load();
    }
    video.play().catch((failure: unknown) => {
      logFailure(failure);
      // Stopped before it began, or not allowed by the browser. What did not load is said by `onError`
      if (!video.error) {
        setState(PLAYER_STATE.PAUSED);
      }
    });
  };

  const togglePlay = () => (isRunning ? videoRef.current?.pause() : play());

  const seek = (seconds: number) => {
    videoRef.current!.currentTime = seconds;
    setPosition(seconds);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      showFullscreen(frameRef.current!, videoRef.current!);
    }
  };

  const videoEvents: VideoEvents = {
    onPlay: ({ currentTarget }) => {
      if (playingVideo !== currentTarget) {
        playingVideo?.pause();
      }
      playingVideo = currentTarget;
    },
    onPlaying: () => setState(PLAYER_STATE.PLAYING),
    onWaiting: () => setState(PLAYER_STATE.LOADING),
    // Chrome also says this after a video that did not load
    onPause: ({ currentTarget }) =>
      setState(currentTarget.error ? PLAYER_STATE.FAILED : PLAYER_STATE.PAUSED),
    onTimeUpdate: ({ currentTarget }) => setPosition(currentTarget.currentTime),
    onError: () => setState(PLAYER_STATE.FAILED),
  };

  return {
    frameRef,
    videoRef,
    videoEvents,
    state,
    position,
    isRunning,
    isMuted,
    isFullscreen,
    play,
    togglePlay,
    seek,
    toggleMuted: () => setIsMuted(!isMuted),
    toggleFullscreen,
  };
};
