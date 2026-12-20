import { mountDebugMenu } from '@qcfailed/kit/debug-menu';
import { buildLabel } from '@qcfailed/kit/logs';
import { startLogger } from '@qcfailed/kit/logs/browser';
import { FrameRecorder } from '@qcfailed/kit/perf';
import { newGame, step } from './core/state';
import { loadGameData } from './data';
import { DemoView } from './view/scene';

// Bad data throws here, at startup, with every problem listed.
const data = loadGameData();
const host = document.getElementById('app');
if (!host) throw new Error('Missing #app');

// The playtest log (qc-kit): kept on this device, JS errors logged by themselves, sent home from the
// grown-ups' menu (a pattern of corner taps, data.logs.gesture; never a button). Log what you'd
// want to read after a playtest you didn't watch: logger.log('area.what', { …plain values }).
const build = buildLabel(import.meta.env.VITE_BRANCH, import.meta.env.VITE_COMMIT);
const screen = 'demo';
const logger = await startLogger({
  dbName: data.logs.dbName,
  keepEvents: data.logs.keepEvents,
  build,
  screen: () => screen,
});
// The frame rate, per screen, in the log.
const recorder = new FrameRecorder(logger, data.logs.recorder);
mountDebugMenu({
  root: document.body,
  logger,
  build,
  upload: data.logs.upload,
  filePrefix: data.logs.filePrefix,
  gesture: data.logs.gesture,
  beforeExport: () => {
    recorder.flush();
  },
});

const view = new DemoView(host, data);
let state = newGame('demo');
let last = performance.now();
let ready = false;

window.addEventListener('resize', () => {
  view.resize();
});

function frame(now: number): void {
  const frameMs = now - last;
  state = step(state, frameMs / 1000, data);
  last = now;
  view.render(state);
  recorder.frame(frameMs, screen, view.pixelRatio);
  // Test hook: set once the first frame is drawn (e2e/app.spec.ts waits for it).
  if (!ready) {
    ready = true;
    document.body.dataset['view'] = 'ready';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
