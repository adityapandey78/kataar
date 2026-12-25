import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { PROGRAM_FAILURE, type ProgramFailure } from '@/worker/constants/worker.js';

const start = promisify(execFile);

/** Of what a program says. One that says more has lost its way in a broken file. */
const MOST_OUTPUT = 1024 * 1024;
const LOOK_EVERY_MS = 250;

/** The program ran, and gave the file up (`refused`) or was ended before it was done (`stopped`): by us, because it took more memory than it may, or by the machine. */
export class ProgramFailed extends Error {
  constructor(
    readonly because: ProgramFailure,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

interface Limits {
  /** Ends it at once, and then this throws what the signal says. */
  signal: AbortSignal;
  memoryMb: number;
}

/**
 * Runs a program with these arguments and gives what it says. Never through a shell, behind everything else that the machine does,
 * and without our settings, which hold secrets.
 */
export const runProgram = async (
  path: string,
  args: string[],
  { signal, memoryMb }: Limits,
): Promise<string> => {
  signal.throwIfAborted();
  const running = start('nice', ['-n', '19', path, ...args], {
    signal,
    killSignal: 'SIGKILL',
    maxBuffer: MOST_OUTPUT,
    env: { PATH: process.env.PATH },
  });
  let isTooLarge = false;
  // ponytail: looks four times a second, so it can take more for a moment. A limit of the container's own (cgroups) is exact; set one per program when the worker has them.
  const watch = setInterval(async () => {
    if ((await memoryOf(running.child.pid)) <= memoryMb) {
      return;
    }
    isTooLarge = true;
    running.child.kill('SIGKILL');
  }, LOOK_EVERY_MS);
  try {
    return (await running).stdout;
  } catch (error) {
    signal.throwIfAborted();
    if (isTooLarge) {
      throw new ProgramFailed(PROGRAM_FAILURE.STOPPED, `${path} needs more than ${memoryMb} MB`);
    }
    // `nice` says 126 and 127 when it cannot start the program, which is our mistake and not the file's
    const {
      code,
      stderr,
      signal: endedBy,
    } = error as { code?: number | string; stderr?: string; signal?: string | null };
    if (code === 126 || code === 127 || code === 'ENOENT') {
      throw error;
    }
    // Nor is a full disk
    if (stderr?.includes('No space left on device')) {
      throw error;
    }
    if (endedBy) {
      throw new ProgramFailed(PROGRAM_FAILURE.STOPPED, `${path} was ended by ${endedBy}`);
    }
    throw new ProgramFailed(
      PROGRAM_FAILURE.REFUSED,
      `${path} ended with ${code}: ${stderr?.slice(0, 500)}`,
    );
  } finally {
    clearInterval(watch);
  }
};

/** What a process holds in memory, in MB. 0 once it is gone. */
const memoryOf = async (pid: number | undefined): Promise<number> => {
  try {
    if (process.platform === 'linux') {
      return (
        Number(/^VmRSS:\s+(\d+)/m.exec(await readFile(`/proc/${pid}/status`, 'utf8'))?.[1] ?? 0) /
        1024
      );
    }
    return Number((await start('ps', ['-o', 'rss=', '-p', String(pid)])).stdout) / 1024;
  } catch {
    return 0;
  }
};
