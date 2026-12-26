import axios, {
  AxiosError,
  type AxiosProgressEvent,
  type AxiosRequestConfig,
  type AxiosResponse,
  CanceledError,
  type InternalAxiosRequestConfig,
} from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '@/common/services/api';
import { sendFile } from '@/common/services/send-file';
import type { Progress } from '@/common/types/services';

type Answer = { status: 'checking' | 'ready' | 'refused' };

/** Stands in for sending to the storage, and does what a test tells it. */
interface Sending {
  config: AxiosRequestConfig;
  arrive(): void;
  fail(error: Error): void;
}
const logged = vi.spyOn(console, 'error');
const sendings: Sending[] = [];
const lastSending = () => sendings.at(-1)!;
const refusedWith = (status: number) =>
  new AxiosError(
    '',
    undefined,
    { url: 'http://storage' } as InternalAxiosRequestConfig,
    undefined,
    {
      status,
    } as AxiosResponse,
  );

const file = {} as File;
const checkStatus = vi.fn<(id: string) => Promise<Answer>>();
const confirmSent = vi.fn<(id: string) => Promise<Answer>>();
const flow = {
  createUpload: () => Promise.resolve({ id: 'f', upload: { url: 'http://storage', headers: {} } }),
  sendForMs: 1_000,
  confirmSent,
  checkStatus,
  toResult: ({ status }: Answer) => {
    if (status === 'refused') {
      throw new ApiError(422, 'refused', 'No.');
    }
    return status === 'ready' ? 'the file' : null;
  },
  pollIntervalMs: 1_000,
  pollTimeoutMs: 10_000,
  messages: { lost: 'It did not arrive.', slow: 'It takes too long.' },
};

beforeEach(() => {
  vi.useFakeTimers();
  logged.mockReset().mockImplementation(() => {});
  vi.spyOn(axios, 'put').mockImplementation(
    (_url, _file, config = {}) =>
      new Promise((arrive, fail) => {
        sendings.push({ config, arrive: () => arrive({}), fail });
        config.signal?.addEventListener?.('abort', () => fail(new CanceledError()));
      }),
  );
  checkStatus.mockReset();
  confirmSent.mockReset().mockResolvedValue({ status: 'checking' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.mocked(axios.put).mockRestore();
});

const start = (stopping = new AbortController()) => {
  const told: Progress[] = [];
  const sending = sendFile(file, flow, stopping.signal, (progress) => told.push(progress));
  // Somebody listens, or a refusal that comes early counts as one that nobody caught
  sending.catch(() => {});
  return { sending, told, stopping };
};
const untilSent = () => vi.advanceTimersByTimeAsync(0);

describe('sendFile', () => {
  it('says how far the file is, and answers what became of it', async () => {
    checkStatus.mockResolvedValue({ status: 'ready' });
    const { sending, told } = start();
    await untilSent();
    lastSending().config.onUploadProgress!({ progress: 0.25 } as AxiosProgressEvent);
    lastSending().arrive();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await sending).toBe('the file');
    expect(told).toEqual([
      { step: 'sending', share: 0 },
      { step: 'sending', share: 0.25 },
      { step: 'checking' },
    ]);
  });

  it('goes on asking when the connection is gone for a moment, because the file is there', async () => {
    checkStatus
      .mockRejectedValueOnce(new NetworkError(false))
      .mockResolvedValue({ status: 'ready' });
    const { sending } = start();
    await untilSent();
    lastSending().arrive();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await sending).toBe('the file');
  });

  it('says again that the file is there, instead of sending it again, until somebody hears it', async () => {
    confirmSent
      .mockRejectedValueOnce(new NetworkError(true))
      .mockRejectedValueOnce(new ApiError(422, 'media.still_checking', 'Three are before it.'))
      .mockResolvedValue({ status: 'ready' });
    const { sending, told } = start();
    await untilSent();
    lastSending().arrive();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await sending).toBe('the file');
    expect(confirmSent.mock.calls).toEqual([['f'], ['f'], ['f']]);
    expect(checkStatus).not.toHaveBeenCalled();
    expect(told).toEqual([{ step: 'sending', share: 0 }, { step: 'checking' }]);
  });

  it('does not wait for ever for its turn, and takes any other no for a no', async () => {
    confirmSent.mockRejectedValue(
      new ApiError(422, 'media.still_checking', 'Three are before it.'),
    );
    const full = start();
    await untilSent();
    lastSending().arrive();
    await vi.advanceTimersByTimeAsync(11_000);
    await expect(full.sending).rejects.toThrow('It takes too long.');

    confirmSent
      .mockReset()
      .mockRejectedValue(new ApiError(422, 'greeting.event_over', 'This event is over.'));
    const over = start();
    await untilSent();
    lastSending().arrive();
    await untilSent();
    await expect(over.sending).rejects.toThrow('This event is over.');
    expect(confirmSent).toHaveBeenCalledTimes(1);
  });

  it('gives up after a while, and says a refusal of the API as it is', async () => {
    checkStatus.mockResolvedValue({ status: 'checking' });
    const slow = start();
    await untilSent();
    lastSending().arrive();
    await vi.advanceTimersByTimeAsync(11_000);
    await expect(slow.sending).rejects.toThrow('It takes too long.');

    checkStatus.mockResolvedValue({ status: 'refused' });
    const refused = start();
    await untilSent();
    lastSending().arrive();
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(refused.sending).rejects.toThrow('No.');
  });

  it('knows a file that the storage did not take from a connection that was lost', async () => {
    const notTaken = start();
    await untilSent();
    lastSending().fail(refusedWith(403));
    await expect(notTaken.sending).rejects.toThrow('It did not arrive.');
    expect(JSON.stringify(logged.mock.calls)).not.toContain('http://storage');

    const lost = start();
    await untilSent();
    lastSending().fail(new AxiosError('Network Error'));
    await expect(lost.sending).rejects.toBeInstanceOf(NetworkError);
  });

  it('stops when it is told to, on the way and while it waits', async () => {
    const { sending, stopping } = start();
    await untilSent();
    stopping.abort();
    await expect(sending).rejects.toThrow('aborted');

    checkStatus.mockResolvedValue({ status: 'ready' });
    const waiting = start();
    await untilSent();
    lastSending().arrive();
    await untilSent();
    waiting.stopping.abort();
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(waiting.sending).rejects.toThrow('aborted');
  });
});
