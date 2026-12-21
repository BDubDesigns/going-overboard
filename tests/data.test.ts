import { describe, expect, it } from 'vitest';
import { GameDataError, loadGameData, parseGameData, rawGameData } from '../src/data';

describe('game data', () => {
  it('is valid as shipped', () => {
    expect(() => loadGameData()).not.toThrow();
  });

  it('fails loudly on a bad field', () => {
    const bad = { ...rawGameData, tuning: { ...rawGameData.tuning, HITS: -1 } };
    expect(() => parseGameData(bad)).toThrow(GameDataError);
    expect(() => parseGameData(bad)).toThrow(/tuning\.HITS/);
  });

  it('fails loudly on a missing area', () => {
    const bad: Partial<typeof rawGameData> = { ...rawGameData };
    delete bad.quests;
    expect(() => parseGameData(bad)).toThrow(GameDataError);
  });

  it('fails loudly when a recipe names an item that does not exist', () => {
    const items = rawGameData.items;
    const bad = {
      ...rawGameData,
      items: {
        ...items,
        catalog: { ...items.catalog, fence: { ...items.catalog['fence'], cost: { plank: 2 } } },
      },
    };
    expect(() => parseGameData(bad)).toThrow(/"plank" isn't in items/);
  });

  it('fails loudly when the guide hands over something that is not gear, or on a missing line', () => {
    const cs = rawGameData.castaways;
    const owl = cs.castaways['owliver'];
    if (!owl) throw new Error('no owliver');
    const withGives = (gives: typeof owl.gives) => ({
      ...rawGameData,
      castaways: { ...cs, castaways: { ...cs.castaways, owliver: { ...owl, gives } } },
    });
    expect(() => parseGameData(withGives({ hello: { line: 3, item: 'wood', to: 'bar' } }))).toThrow(
      /"wood" isn't gear/,
    );
    expect(() =>
      parseGameData(withGives({ reward: { line: 99, item: 'pick', to: 'gear' } })),
    ).toThrow(/no line 99 in reward/);
    const withPoints = (points: typeof owl.points) => ({
      ...rawGameData,
      castaways: { ...cs, castaways: { ...cs.castaways, owliver: { ...owl, points } } },
    });
    expect(() => parseGameData(withPoints({ hello: [{ line: 4, step: 'nope' }] }))).toThrow(
      /no tutorial step "nope"/,
    );
    expect(() => parseGameData(withPoints({ hello: [{ line: 40, step: 'quickBar' }] }))).toThrow(
      /no line 40 in hello/,
    );
  });

  it('fails loudly when getting up off the beach does not end standing', () => {
    const keys = rawGameData.wake.keys.map((k, i, all) =>
      i === all.length - 1 ? { ...k, lean: 0.3 } : k,
    );
    expect(() => parseGameData({ ...rawGameData, wake: { ...rawGameData.wake, keys } })).toThrow(
      /standing upright/,
    );
  });

  it('fails loudly when the starting look or a face part names something missing', () => {
    const a = rawGameData.avatar;
    expect(() =>
      parseGameData({ ...rawGameData, avatar: { ...a, start: { ...a.start, hair: 'mohawk' } } }),
    ).toThrow(/no hair "mohawk"/);
    const eyes = a.eyes.map((e, i) =>
      i === 0 ? { ...e, shapes: [{ d: 'M0 0 L1 1 Z', color: 'plaid' }] } : e,
    );
    expect(() => parseGameData({ ...rawGameData, avatar: { ...a, eyes } })).toThrow(
      /no palette colour "plaid"/,
    );
  });

  it('fails loudly when timings disagree across files', () => {
    const bad = {
      ...rawGameData,
      tuning: { ...rawGameData.tuning, SUN: rawGameData.tuning.DAY + 1 },
    };
    expect(() => parseGameData(bad)).toThrow(GameDataError);
  });
});
