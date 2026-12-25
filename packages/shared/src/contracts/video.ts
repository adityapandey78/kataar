import { MEDIA_FILE_STATUS, type MediaFileStatus } from '../constants/media.ts';
import type { GreetingState, VideoProblem } from '../constants/video.ts';

/** A video as we made it anew: MP4 with H.264 and AAC, at most 1280 by 720 or the other way up. */
export interface Video {
  id: string;
  width: number;
  height: number;
  /** Rounded, and never 0. */
  seconds: number;
  url: string;
  /** WebP of the same size, to show until somebody presses play. */
  stillUrl: string;
}

/** With what is said in it, for whoever cannot hear it. */
export interface ShownVideo extends Video {
  words: string | null;
}

export interface VideoFile {
  id: string;
  status: Exclude<MediaFileStatus, typeof MEDIA_FILE_STATUS.REMOVED>;
  problem: VideoProblem | null;
  /** Once it is `ready`. */
  video: Video | null;
}

export interface NewVideo extends VideoFile {
  /** Send the file there with PUT and these headers. The address takes this one file only, until it runs out. */
  upload: { url: string; headers: Record<string, string>; expiresAt: Date };
}

/** A greeting on the page of an event: who sent it, as its organizer writes the name. */
export interface ShownGreeting {
  id: string;
  performer: string;
  video: ShownVideo;
}

/** A greeting as its organizer sees it. */
export interface Greeting {
  id: string;
  /** Of one of the `performers` of the event it was asked for, and what they are called there. */
  performerId: string;
  performer: string;
  state: GreetingState;
  /** Of the link. Null once a video came through it. */
  linkExpiresAt: Date | null;
  /** Once it is there. Buyers see it when the state is `shown`. */
  video: ShownVideo | null;
  /** Every date of the series shows it. */
  onAllDates: boolean;
  createdAt: Date;
}

/** The only answer that has the link: we keep no more than a fingerprint of it. */
export interface NewGreeting extends Greeting {
  link: string;
}

/** What the page behind the link says to a performer. */
export interface GreetingInvitation {
  performer: string;
  event: { name: string; startsAt: Date; timezone: string; venue: string };
  organizer: string;
  /** Where Kataar can be reached, for when the organizer does not answer. */
  support: string;
  expiresAt: Date;
  /** The last file that was sent through this link. Once it is `checking` or `ready`, or refused as `too_slow`, the link is used up. */
  file: Pick<VideoFile, 'status' | 'problem'> | null;
}
