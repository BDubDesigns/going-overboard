import { describe, expect, it } from 'vitest';
import { readSave, saveText } from '../src/core/save';
import { loadGameData } from '../src/data';

const data = loadGameData();

describe('the save', () => {
  it('is empty when nothing is stored', () => {
    expect(readSave(null, data)).toEqual({ kind: 'empty' });
    expect(readSave('', data)).toEqual({ kind: 'empty' });
  });

  it('reads back what was written', () => {
    const save = { day: 3, t: 120, bar: [{ id: 'wood', n: 12 }, null], opts: { sound: false } };
    const read = readSave(saveText(save), data);
    expect(read.kind).toBe('ok');
    if (read.kind === 'ok') expect(read.save).toMatchObject(save);
  });

  it('keeps your look', () => {
    const look = {
      skin: 'deep',
      hair: 'bob',
      hairColor: 'lilac',
      eyes: 'lashes',
      nose: 'round',
      mouth: 'cat',
    };
    const read = readSave(saveText({ look }), data);
    expect(read.kind === 'ok' && read.save.look).toEqual(look);
  });

  it('fills a missing field the way the toy did', () => {
    const read = readSave(JSON.stringify({ kit: { gear: [{ id: 'axe', n: 1 }] } }), data);
    expect(read.kind === 'ok' && read.save.kit).toEqual({
      gear: [{ id: 'axe', n: 1 }],
      wear: [],
      dur: {},
    });
  });

  it.each([
    ['not JSON', '{oops'],
    ['an old format (toy 3 inv)', JSON.stringify({ inv: { wood: 3 } })],
    ['an old nested format (toy 3 kit.tools)', JSON.stringify({ kit: { tools: { axe: 2 } } })],
    ['a wrong type', JSON.stringify({ day: 'three' })],
    ['an unknown item', JSON.stringify({ bar: [{ id: 'plank', n: 1 }] })],
    ['an unknown castaway', JSON.stringify({ cast: { nobody: { at: 'home', fs: 1 } } })],
    ['an unknown creature', JSON.stringify({ dex: { yeti: { met: 1, bonked: 0, seen: false } } })],
    [
      'a look with an unknown part',
      JSON.stringify({ look: { ...data.avatar.start, eyes: 'laser' } }),
    ],
  ])('discards %s, saying why', (_what, text) => {
    const read = readSave(text, data);
    expect(read.kind).toBe('discarded');
    if (read.kind === 'discarded') expect(read.problems.length).toBeGreaterThan(0);
  });
});
