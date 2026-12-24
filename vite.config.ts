import { execFileSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';

/** A git answer, or undefined where there's no git (or no repo). */
function git(...args: string[]): string | undefined {
  try {
    return execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return undefined;
  }
}

/**
 * The build the playtest log names (`session.start`, and every log sent): its branch and commit.
 * Cloudflare Pages says them as it builds; elsewhere git does.
 */
const branch = process.env['CF_PAGES_BRANCH'] ?? git('rev-parse', '--abbrev-ref', 'HEAD') ?? '';
const commit = process.env['CF_PAGES_COMMIT_SHA'] ?? git('rev-parse', 'HEAD') ?? '';

export default defineConfig({
  define: {
    'import.meta.env.VITE_BRANCH': JSON.stringify(branch),
    'import.meta.env.VITE_COMMIT': JSON.stringify(commit),
  },
  build: {
    target: 'es2022',
    // three.js is about 550 kB minified and the ported view about 400 kB (272 kB gzipped together,
    // Dec 2026): expected, not a regression. Past 1 MB, look at what grew.
    chunkSizeWarningLimit: 1000,
  },
  test: {
    include: ['tests/**/*.test.ts', 'tests/play/*.test.js'],
    // The play-throughs calculate the whole way and never wait, so a slow computer only makes them
    // take longer. This limit is there to catch a hang.
    testTimeout: 60_000,
  },
});
