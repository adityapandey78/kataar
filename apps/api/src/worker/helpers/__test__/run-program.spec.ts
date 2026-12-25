import { describe, expect, it } from 'vitest';
import { ProgramFailed, runProgram } from '@/worker/helpers/run-program.js';

const limits = { signal: new AbortController().signal, memoryMb: 500 };
const sh = (script: string) => runProgram('/bin/sh', ['-c', script], limits);

describe('running a program', () => {
  it('gives what it says, and tells it nothing about us but where programs are', async () => {
    process.env.SECRET_OF_A_TEST = 'nobody may read this';
    try {
      const names = (await runProgram('/usr/bin/env', [], limits))
        .trim()
        .split('\n')
        .map((row) => row.split('=')[0]);
      expect(names).toEqual(['PATH']);
    } finally {
      delete process.env.SECRET_OF_A_TEST;
    }
  });

  it('knows a program that gave the file up from one that never began', async () => {
    await expect(sh('echo "moov atom not found" >&2; exit 1')).rejects.toMatchObject({
      name: 'ProgramFailed',
      because: 'refused',
      message: expect.stringContaining('moov atom not found'),
    });
    await expect(runProgram('/nowhere/ffmpeg', [], limits)).rejects.not.toBeInstanceOf(
      ProgramFailed,
    );
  });

  it('does not blame the file when the machine ended it, or has no room left', async () => {
    await expect(sh('kill -KILL $$')).rejects.toMatchObject({
      name: 'ProgramFailed',
      because: 'stopped',
    });
    // Worth another try, when there is room again
    await expect(
      sh('echo "av_interleaved_write_frame(): No space left on device" >&2; exit 1'),
    ).rejects.not.toBeInstanceOf(ProgramFailed);
  });

  it('ends it when it is told to', async () => {
    await expect(
      runProgram('/bin/sleep', ['60'], { ...limits, signal: AbortSignal.timeout(50) }),
    ).rejects.toMatchObject({ name: 'TimeoutError' });
  });
});
