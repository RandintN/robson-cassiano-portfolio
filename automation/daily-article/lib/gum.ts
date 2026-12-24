export class GumError extends Error {
  exitCode: number;
  stderr: string;
  stdout: string;

  constructor(message: string, exitCode: number, stdout: string, stderr: string) {
    super(message);
    this.name = 'GumError';
    this.exitCode = exitCode;
    this.stdout = stdout;
    this.stderr = stderr;
  }
}

export async function runGumJson<T = unknown>(
  gumBin: string,
  args: string[],
  timeoutMs = 120_000
): Promise<T> {
  const proc = Bun.spawn([gumBin, ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
    stdin: 'ignore',
    env: process.env,
  });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    proc.kill();
  }, timeoutMs);

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]).finally(() => clearTimeout(timer));

  if (timedOut) {
    throw new GumError(`ehmo-gum excedeu ${timeoutMs}ms: ${args.join(' ')}`, exitCode, stdout, stderr);
  }

  if (exitCode !== 0) {
    throw new GumError(
      `ehmo-gum falhou (código ${exitCode}) em "${args.join(' ')}": ${(stderr || stdout).trim().slice(0, 2000)}`,
      exitCode,
      stdout,
      stderr
    );
  }

  const trimmed = stdout.trim();
  if (!trimmed) {
    throw new GumError(`ehmo-gum devolveu saída vazia em "${args.join(' ')}"`, exitCode, stdout, stderr);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new GumError(
      `saída não JSON em "${args.join(' ')}": ${trimmed.slice(0, 1000)}`,
      exitCode,
      stdout,
      stderr
    );
  }

  if (parsed && typeof parsed === 'object' && 'error_code' in parsed && typeof parsed.error_code === 'string') {
    const message = 'message' in parsed && typeof parsed.message === 'string'
      ? parsed.message
      : 'erro sem mensagem';
    const fix = 'how_to_fix' in parsed && typeof parsed.how_to_fix === 'string'
      ? ` (${parsed.how_to_fix})`
      : '';
    throw new GumError(
      `${parsed.error_code}: ${message}${fix}`,
      exitCode,
      stdout,
      stderr
    );
  }

  return parsed as T;
}
