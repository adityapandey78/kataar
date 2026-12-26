import { useState } from 'react';
import { MEDIA_FILE_STATUS } from '@kataar/shared';
import { videoProblem } from '@/common/helpers/video-file';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { useFileUpload } from '@/common/hooks/use-file-upload';
import { greetingLinkQuery, sendGreeting } from '@/modules/greeting/services/greeting-api';
import type { GreetingLink } from '@/modules/greeting/types/services';

const ASK_WHILE_CHECKING_MS = 4_000;

export const useGreetingLink = (token: string) => {
  // When the page was answered last before the video arrived. Until it hears more, however long that takes, the form must not come back
  const [answeredBeforeVideo, setAnsweredBeforeVideo] = useState<number>();
  const isChecking = (link: GreetingLink | undefined) =>
    link !== undefined &&
    (link.answeredAt === answeredBeforeVideo ||
      link.invitation?.file?.status === MEDIA_FILE_STATUS.CHECKING);

  const {
    data: link,
    error,
    reload,
  } = useApiQuery(greetingLinkQuery(token), {
    skipCache: true,
    refetchInterval: (latestLink) => isChecking(latestLink) && ASK_WHILE_CHECKING_MS,
  });
  const upload = useFileUpload({ findProblem: videoProblem, send: sendGreeting(token) }, () => {
    setAnsweredBeforeVideo(link?.answeredAt);
    void reload();
  });

  const videoStatus = isChecking(link)
    ? MEDIA_FILE_STATUS.CHECKING
    : link?.invitation?.file?.status;
  return { link, videoStatus, error, reload, upload };
};
