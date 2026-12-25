import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NoAnswer } from '@/common/services/api';
import { type Progress, sendFile } from '@/common/services/send-file';

type Answer = { status: 'checking' | 'ready' | 'refused' };

/** What a test decides about the way to the storage. */
let request: {
  status: number;
  upload: { onprogress(event: { loaded: number; total: number }): void };
  onload(): void;
  onerror(): void;
};
const Request = () => {
  const made = {
    status: 200,
    upload: { onprogress: () => {} },
    onload: () => {},
    onerror: () => {},
    onabort: () => {},
    open: () => {},
    setRequestHeader: () => {},
    send: () => {},
    abort: () => made.onabort(),
  };
  request = made;
  return made;
};

const file = {} as File;
const look = vi.fn<(id: string) => Promise<Answer>>();
const sent = vi.fn<(id: string) => Promise<Answer>>();
const way = {
  expect: () => Promise.resolve({ id: 'f', upload: { url: 'http://storage', headers: {} } }),
  sendForMs: 1_000,
  sent,
  look,
  resultOf: ({ status }: Answer) => {
    if (status === 'refused') {
      throw new ApiError(422, 'refused', 'No.');
    }
    return status === 'ready' ? 'the file' : null;
  },
  lookEveryMs: 1_000,
  lookForMs: 10_000,
  words: { lost: 'It did not arrive.', slow: 'It takes too long.' },
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('XMLHttpRequest', Request);
  look.mockReset();
  sent.mockReset().mockResolvedValue({ status: 'checking' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const start = (stopping = new AbortController()) => {
  const told: Progress[] = [];
  const sending = sendFile(file, way, stopping.signal, (progress) => told.push(progress));
  // Somebody listens, or a refusal that comes early counts as one that nobody caught
  sending.catch(() => {});
  return { sending, told, stopping };
};
const untilSent = () => vi.advanceTimersByTimeAsync(0);

describe('sendFile', () => {
  it('says how far the file is, and answers what became of it', async () => {
    look.mockResolvedValue({ status: 'ready' });
    const { sending, told } = start();
    await untilSent();
    request.upload.onprogress({ loaded: 1, total: 4 });
    request.onload();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await sending).toBe('the file');
    expect(told).toEqual([
      { step: 'sending', share: 0 },
      { step: 'sending', share: 0.25 },
      { step: 'checking' },
    ]);
  });

  it('goes on asking when the connection is gone for a moment, because the file is there', async () => {
    look.mockRejectedValueOnce(new NoAnswer(false)).mockResolvedValue({ status: 'ready' });
    const { sending } = start();
    await untilSent();
    request.onload();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await sending).toBe('the file');
  });

  it('says again that the file is there, instead of sending it again, until somebody hears it', async () => {
    sent
      .mockRejectedValueOnce(new NoAnswer(true))
      .mockRejectedValueOnce(new ApiError(422, 'media.still_checking', 'Three are before it.'))
      .mockResolvedValue({ status: 'ready' });
    const { sending, told } = start();
    await untilSent();
    request.onload();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await sending).toBe('the file');
    expect(sent.mock.calls).toEqual([['f'], ['f'], ['f']]);
    expect(look).not.toHaveBeenCalled();
    expect(told).toEqual([{ step: 'sending', share: 0 }, { step: 'checking' }]);
  });

  it('does not wait for ever for its turn, and takes any other no for a no', async () => {
    sent.mockRejectedValue(new ApiError(422, 'media.still_checking', 'Three are before it.'));
    const full = start();
    await untilSent();
    request.onload();
    await vi.advanceTimersByTimeAsync(11_000);
    await expect(full.sending).rejects.toThrow('It takes too long.');

    sent
      .mockReset()
      .mockRejectedValue(new ApiError(422, 'greeting.event_over', 'This event is over.'));
    const over = start();
    await untilSent();
    request.onload();
    await untilSent();
    await expect(over.sending).rejects.toThrow('This event is over.');
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('gives up after a while, and says a refusal of the API as it is', async () => {
    look.mockResolvedValue({ status: 'checking' });
    const slow = start();
    await untilSent();
    request.onload();
    await vi.advanceTimersByTimeAsync(11_000);
    await expect(slow.sending).rejects.toThrow('It takes too long.');

    look.mockResolvedValue({ status: 'refused' });
    const refused = start();
    await untilSent();
    request.onload();
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(refused.sending).rejects.toThrow('No.');
  });

  it('knows a file that the storage did not take from a connection that was lost', async () => {
    const notTaken = start();
    await untilSent();
    request.status = 403;
    request.onload();
    await expect(notTaken.sending).rejects.toThrow('It did not arrive.');

    const lost = start();
    await untilSent();
    request.onerror();
    await expect(lost.sending).rejects.toBeInstanceOf(NoAnswer);
  });

  it('stops when it is told to, on the way and while it waits', async () => {
    const { sending, stopping } = start();
    await untilSent();
    stopping.abort();
    await expect(sending).rejects.toThrow('aborted');

    look.mockResolvedValue({ status: 'ready' });
    const waiting = start();
    await untilSent();
    request.onload();
    await untilSent();
    waiting.stopping.abort();
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(waiting.sending).rejects.toThrow('aborted');
  });
});
