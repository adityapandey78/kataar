'use client';
import type { Picture } from '@kataar/shared';
import { useFileUpload, useFileUploads } from '@/common/hooks/use-file-upload';
import { pictureFileError } from '@/modules/shows/helpers/picture-file';
import { sendPicture } from '@/modules/shows/services/pictures-api';

const PICTURES = { findProblem: pictureFileError, send: sendPicture };

export type PictureUploads = ReturnType<typeof usePictureUploads>;

export const usePictureUploads = (onReady: (place: string, picture: Picture) => void) =>
  useFileUploads(PICTURES, onReady);
export const usePictureUpload = (onReady: (picture: Picture) => void) =>
  useFileUpload(PICTURES, onReady);
