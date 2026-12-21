// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { createLookPicker, type PickerTab } from '../src/view/lookPicker';

it('the look picker: a row of tabs and the choices for the tab you are on', () => {
  document.body.innerHTML = '<div id="p"></div>';
  const root = document.getElementById('p');
  if (!root) throw new Error('no root');
  const picked: Record<string, string> = { skin: 'a', hair: 'x', color: 'r' };
  const picks: string[] = [];
  let done = 0;
  const tabs = (): PickerTab[] => [
    {
      label: 'Skin',
      rows: [
        {
          key: 'skin',
          label: 'Skin',
          choices: [
            { id: 'a', name: 'A', swatch: '#fff' },
            { id: 'b', name: 'B', swatch: '#000' },
          ],
        },
      ],
    },
    {
      label: 'Hair',
      rows: [
        {
          key: 'hair',
          label: 'Style',
          choices: [{ id: 'x', name: 'X', art: `<svg>${picked['color'] ?? ''}</svg>` }],
        },
        {
          key: 'color',
          label: 'Color',
          choices: [
            { id: 'r', name: 'R', swatch: 'red' },
            { id: 'g', name: 'G', swatch: 'green' },
          ],
        },
      ],
    },
  ];
  const p = createLookPicker(document, root, {
    tabs,
    picked: () => picked,
    onPick: (k, id) => {
      picked[k] = id;
      picks.push(k + ':' + id);
    },
    onDone: () => {
      done++;
    },
    done: { text: 'Done', id: 'ok' },
  });
  p.start();
  const tabEls = () => [...root.querySelectorAll<HTMLButtonElement>('.lp-tab')];
  const chips = () => [...root.querySelectorAll<HTMLButtonElement>('.lchip')];
  expect(tabEls().map((b) => b.textContent)).toEqual(['Skin', 'Hair']);
  expect(tabEls()[0]?.getAttribute('aria-selected')).toBe('true');
  expect(chips().map((c) => c.dataset['id'])).toEqual(['a', 'b']);
  expect(chips()[0]?.classList.contains('on')).toBe(true);
  chips()[1]?.click();
  expect(picks).toEqual(['skin:b']);
  expect(chips()[1]?.classList.contains('on') && !chips()[0]?.classList.contains('on')).toBe(true);
  tabEls()[1]?.click();
  expect(p.current).toBe(1);
  expect(root.querySelectorAll('.lp-row').length).toBe(2);
  root.querySelector<HTMLButtonElement>('.lchip[data-k="color"][data-id="g"]')?.click();
  expect(p.current).toBe(1); // a pick keeps you on the tab
  expect(root.querySelector('.lchip[data-k="hair"]')?.innerHTML).toBe('<svg>g</svg>'); // pictures redraw
  p.start();
  expect(p.current).toBe(0); // opening again starts on the first tab
  document.getElementById('ok')?.click();
  expect(done).toBe(1);
});
