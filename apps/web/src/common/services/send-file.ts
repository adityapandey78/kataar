import { FILE_ERROR, MEDIA_ERROR } from '@kataar/shared';
import { UPLOAD_STEP } from '@/common/constants/progress';
import { ApiError, NetworkError, codeOf } from '@/common/services/api';
import type { PendingUpload, Progress, UploadFlow } from '@/common/types/services';

/** The file does not pass through the API. */
export const sendFile = async <Answer, Result>(
  file: File,
  flow: UploadFlow<Answer, Result>,
  signal: AbortSignal,
  onProgress: (progress: Progress) => void,
): Promise<Result> => {
  onProgress({ step: UPLOAD_STEP.SENDING, share: 0 });
  const { id, upload } = await flow.createUpload();
  signal.throwIfAborted();
  await putFile(file, upload, flow, signal, (share) =>
    onProgress({ step: UPLOAD_STEP.SENDING, share }),
  );
  onProgress({ step: UPLOAD_STEP.CHECKING });
  return waitForResult(id, flow, signal);
};

const waitForResult = async <Answer, Result>(
  id: string,
  flow: UploadFlow<Answer, Result>,
  signal: AbortSignal,
): Promise<Result> => {
  const deadline = Date.now() + flow.pollTimeoutMs;
  let answer: Answer | null = null;
  while (true) {
    // The file is there, whatever becomes of an answer. So it is not sent again, only said again that it is there
    const lastAnswer: Answer | null = answer;
    const request: Promise<Answer | null> =
      lastAnswer === null ? flow.confirmSent(id) : flow.checkStatus(id);
    answer = await request.catch((error: unknown) => {
      if (isWorthAskingAgain(error)) {
        return lastAnswer;
      }
      throw error;
    });
    signal.throwIfAborted();
    const result = answer === null ? null : flow.toResult(answer);
    if (result !== null) {
      return result;
    }
    if (Date.now() >= deadline) {
      throw new ApiError(504, FILE_ERROR.SLOW, flow.messages.slow);
    }
    await new Promise((resolve) => setTimeout(resolve, flow.pollIntervalMs));
    signal.throwIfAborted();
  }
};

const isWorthAskingAgain = (error: unknown): boolean =>
  error instanceof NetworkError || codeOf(error) === MEDIA_ERROR.STILL_CHECKING;

/** `fetch` cannot say how much of a file is gone, and on a phone that is a minute of nothing. */
const putFile = (
  file: File,
  { url, headers }: PendingUpload['upload'],
  { sendForMs, messages }: Pick<UploadFlow<unknown, unknown>, 'sendForMs' | 'messages'>,
  signal: AbortSignal,
  onShare: (share: number) => void,
) =>
  new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) {
      request.setRequestHeader(name, value);
    }
    request.timeout = sendForMs;
    request.upload.onprogress = ({ loaded, total }) => onShare(loaded / total);
    request.onload = () =>
      request.status < 300
        ? resolve()
        : reject(new ApiError(request.status, FILE_ERROR.NOT_SENT, messages.lost));
    request.onerror = request.ontimeout = () => reject(new NetworkError(false));
    request.onabort = () => reject(signal.reason as Error);
    signal.addEventListener('abort', () => request.abort(), { once: true });
    request.send(file);
  });
