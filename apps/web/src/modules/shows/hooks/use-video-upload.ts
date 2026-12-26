'use client';
import type { Video } from '@kataar/shared';
import { videoProblem } from '@/common/helpers/video-file';
import { useFileUpload } from '@/common/hooks/use-file-upload';
import { sendVideo } from '@/modules/shows/services/videos-api';

export const useVideoUpload = (onReady: (video: Video) => void) =>
  useFileUpload({ findProblem: videoProblem, send: sendVideo }, onReady);
