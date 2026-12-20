import { z } from 'zod';

// The playtest log (qc-kit's logs, perf and debug-menu): what the phone keeps, how it's sent to
// /api/logs (functions/api/logs.ts reads `logs.upload` itself) and kept in the LOGS KV namespace,
// the secret corner taps that open the grown-ups' menu, and the frame-rate samples. Its own schema
// here (not in schema.ts) so the Pages Function needn't load the game's. qc-kit's README (logs)
// and AGENTS.md ("Adding logs to a game") say how to use them.

const positive = z.number().positive();
const count = z.number().int().positive();

export const logsSchema = z.object({
  /** The phone's IndexedDB database for the log, and how many events it keeps (oldest go). */
  dbName: z.string().min(1),
  keepEvents: count,
  /** "Save logs to a file" names it `<filePrefix>-<time>.json.txt`. */
  filePrefix: z.string().min(1),
  /** qc-kit's UploadRules: the endpoint's cap (bytes), days kept, the code's length, the key's branch. */
  upload: z.object({
    maxBytes: count,
    keepDays: count,
    codeLength: z.number().int().min(4),
    branchChars: count,
  }),
  /** The secret corner taps that open the menu (checked with qc-kit's gestureProblems). */
  gesture: z.object({
    pattern: z.array(z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right'])).min(3),
    windowMs: positive,
    cornerPx: positive,
  }),
  /** qc-kit's RecorderRules: a frame-rate sample per screen at most every sampleS. */
  recorder: z.object({ sampleS: positive, minS: positive, slowMs: positive, pauseMs: positive }),
});

export const logs = {
  dbName: 'going-overboard-logs',
  keepEvents: 50_000,
  filePrefix: 'going-overboard-log',
  upload: { maxBytes: 2 * 1024 * 1024, keepDays: 90, codeLength: 4, branchChars: 40 },
  gesture: {
    pattern: ['top-left', 'top-left', 'top-right', 'top-right', 'top-left'],
    windowMs: 4000,
    cornerPx: 56,
  },
  recorder: { sampleS: 30, minS: 1, slowMs: 33, pauseMs: 1000 },
} satisfies z.input<typeof logsSchema>;
