import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { delimiter } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

// Only start fresh, private fixtures. No configurable endpoint or credentials.
export async function launchStudio() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const temp = process.env.DVORNA_TEMP || tmpdir();
  if (process.env.DVORNA_PORTFOLIO) {
    const { launchD1 } = await import('./d1.mjs');
    return launchD1(root, process.env.DVORNA_PORTFOLIO, temp);
  }
  const classpath = [process.env.DVORNA_CLASSES || 'build', 'lib/sqlite-jdbc-3.51.1.0.jar'].join(
    delimiter
  );
  const server = spawn(
    'java',
    ['-Djava.io.tmpdir=' + temp, '-cp', classpath, 'StudioTest', 'browser'],
    { cwd: root, windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] }
  );
  const ended = once(server, 'exit');
  const stop = async () => {
    if (server.exitCode === null) server.stdin.end('x');
    assert.equal((await ended)[0], 0);
  };
  const lines = createInterface({ input: server.stdout });
  try {
    const [base] = await Promise.race([once(lines, 'line'), ended.then(() => [])]);
    assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    return { base, stop, name: 'Java / SQLite' };
  } catch (error) {
    await stop();
    throw error;
  } finally {
    lines.close();
  }
}
