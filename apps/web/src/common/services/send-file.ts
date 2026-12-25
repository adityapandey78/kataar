import { FILE_ERROR, MEDIA_ERROR } from '@kataar/shared';
import { UPLOAD_STEP } from '@/common/constants/progress';
import { ApiError, NoAnswer } from '@/common/services/api';

/** As the API answers when a file is expected. */
interface Expected {
  id: string;
  upload: { url: string; headers: Record<string, string> };
}

export type Progress =
  | { step: typeof UPLOAD_STEP.SENDING; /** 0 to 1. */ share: number }
  | { step: typeof UPLOAD_STEP.CHECKING };

interface Way<Answer, Result> {
  /** Asks for the address to send it to. */
  expect(): Promise<Expected>;
  /** As long as that address takes a file. Not by its `expiresAt`: the clock of a phone can be wrong. */
  sendForMs: number;
  /** Has to be safe to say again. */
  sent(id: string): Promise<Answer>;
  look(id: string): Promise<Answer>;
  /** Null while it is not known yet. A refusal is thrown. */
  resultOf(answer: Answer): Result | null;
  lookEveryMs: number;
  lookForMs: number;
  /** When the storage did not take it, and when no result came in time. */
  words: { lost: string; slow: string };
}

/** Sends a file to the storage and waits until it was checked. The file does not pass through the API. */
export const sendFile = async <Answer, Result>(
  file: File,
  way: Way<Answer, Result>,
  signal: AbortSignal,
  onProgress: (progress: Progress) => void,
): Promise<Result> => {
  onProgress({ step: UPLOAD_STEP.SENDING, share: 0 });
  const { id, upload } = await way.expect();
  signal.throwIfAborted();
  await put(file, upload, way, signal, (share) => onProgress({ step: UPLOAD_STEP.SENDING, share }));
  onProgress({ step: UPLOAD_STEP.CHECKING });
  let answer: Answer | null = null;
  for (const until = Date.now() + way.lookForMs; ;) {
    // The file is there, whatever becomes of an answer. So it is not sent again, only said again that it is there
    const before: Answer | null = answer;
    answer = await (before === null ? way.sent(id) : way.look(id)).catch((error: unknown) => {
      if (
        error instanceof NoAnswer ||
        (error instanceof ApiError && error.code === MEDIA_ERROR.STILL_CHECKING)
      ) {
        return before;
      }
      throw error;
    });
    signal.throwIfAborted();
    const result = answer === null ? null : way.resultOf(answer);
    if (result !== null) {
      return result;
    }
    if (Date.now() >= until) {
      throw new ApiError(504, FILE_ERROR.SLOW, way.words.slow);
    }
    await new Promise((resolve) => setTimeout(resolve, way.lookEveryMs));
    signal.throwIfAborted();
  }
};

/** `fetch` cannot say how much of a file is gone, and on a phone that is a minute of nothing. */
const put = (
  file: File,
  { url, headers }: Expected['upload'],
  { sendForMs, words }: Pick<Way<unknown, unknown>, 'sendForMs' | 'words'>,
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
        : reject(new ApiError(request.status, FILE_ERROR.NOT_SENT, words.lost));
    request.onerror = request.ontimeout = () => reject(new NoAnswer(false));
    request.onabort = () => reject(signal.reason as Error);
    signal.addEventListener('abort', () => request.abort(), { once: true });
    request.send(file);
  });
