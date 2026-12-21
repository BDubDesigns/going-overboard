import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './style.css';
import { mountDebugMenu } from '@qcfailed/kit/debug-menu';
import { buildLabel } from '@qcfailed/kit/logs';
import { startLogger } from '@qcfailed/kit/logs/browser';
import { FrameRecorder } from '@qcfailed/kit/perf';
import { createRules } from './core/rules';
import { readSave, type SaveData } from './core/save';
import { loadGameData } from './data';
import { createCoach } from './view/coach';
import { createItemCard } from './view/itemCard';
import { createLookPicker } from './view/lookPicker';
import { startGame, type SaveStore } from './view/legacy/game.js';

// Bad data throws here, at startup, with every problem listed.
const data = loadGameData();
const L = createRules(data);

// The playtest log (qc-kit): kept on this device, JS errors logged by themselves, sent home from the
// grown-ups' menu (a pattern of corner taps, data.logs.gesture; never a button). Log what you'd
// want to read after a playtest you didn't watch: logger.log('area.what', { …plain values }).
const build = buildLabel(import.meta.env.VITE_BRANCH, import.meta.env.VITE_COMMIT);
const screen = 'island';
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

// The one save. A save that doesn't fit is discarded (a new island) and its problems logged.
let writeFailed = false;
const store: SaveStore = {
  load(): SaveData | null {
    let text: string | null;
    try {
      text = localStorage.getItem(data.saves.key);
    } catch (e) {
      logger.log('save.unreadable', { error: String(e) });
      return null;
    }
    const read = readSave(text, data);
    if (read.kind === 'discarded') {
      logger.log('save.discarded', { problems: read.problems, bytes: text?.length ?? 0 });
      return null;
    }
    if (read.kind === 'empty') {
      logger.log('save.none', {});
      return null;
    }
    logger.log('save.loaded', { day: read.save.day ?? 1, bytes: text?.length ?? 0 });
    return read.save;
  },
  write(text: string): boolean {
    try {
      localStorage.setItem(data.saves.key, text);
      writeFailed = false;
      return true;
    } catch (e) {
      // Logged once per run of failures, not every few seconds.
      if (!writeFailed) logger.log('save.write_failed', { error: String(e), bytes: text.length });
      writeFailed = true;
      return false;
    }
  },
};

let last = 0;
let ready = false;
startGame({
  L,
  data,
  store,
  createCoach,
  createItemCard,
  createLookPicker,
  log: (name, values) => {
    logger.log(name, values);
  },
  onFrame: (now) => {
    if (last)
      recorder.frame(
        now - last,
        screen,
        Math.min(window.devicePixelRatio || 1, data.view.maxPixelRatio),
      );
    last = now;
    // Test hook: set once the first frame is drawn (e2e waits for it).
    if (!ready) {
      ready = true;
      document.body.dataset['view'] = 'ready';
    }
  },
});
