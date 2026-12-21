import type { GameDataInput } from './schema';

/* Your look (Brandon, Dec 21): picked lying in the sand, cheek to the camera, on a brand new island, and again any
   time from the pause Menu. Skin tone, hair style and colour, and eyes, nose and mouth.

   Eyes, noses and mouths are flat stickers on the front of the head, so a later layer (sand that slides off
   as you pick, Brandon's polish idea) can sit on top of them. Each part is a list of filled shapes, drawn on a
   small grid centred on the part (y down, like an SVG), `unit` metres per grid step. A shape's colour is a
   palette name, or `skinShade` (a little darker than the skin you picked). An eye is drawn once, for the eye
   on the left of the picture; the other is its mirror. The same shapes draw the editor's buttons.

   A hair style is a name here and a builder in the view (the doll's hair is 3D). Add a part by adding an
   entry: the editor, the save check and the gallery all pick it up. */

type Shape = { d: string; color: string };
const K = 0.5523;
/** An ellipse as an SVG path (four curves), the only kind of path the shapes use besides lines. */
function oval(cx: number, cy: number, rx: number, ry: number): string {
  const kx = rx * K;
  const ky = ry * K;
  return (
    `M${cx - rx} ${cy} C${cx - rx} ${cy - ky} ${cx - kx} ${cy - ry} ${cx} ${cy - ry} ` +
    `C${cx + kx} ${cy - ry} ${cx + rx} ${cy - ky} ${cx + rx} ${cy} ` +
    `C${cx + rx} ${cy + ky} ${cx + kx} ${cy + ry} ${cx} ${cy + ry} ` +
    `C${cx - kx} ${cy + ry} ${cx - rx} ${cy + ky} ${cx - rx} ${cy} Z`
  );
}
const ink = (d: string): Shape => ({ d, color: 'eye' });
const white = (d: string): Shape => ({ d, color: 'white' });

export const avatar: GameDataInput['avatar'] = {
  unit: 0.0105,
  // where each part sits on the face (metres from the middle of the head, x across, y up)
  at: { eyes: { x: 0.1, y: 0.0 }, nose: { x: 0, y: -0.065 }, mouth: { x: 0, y: -0.13 } },
  skins: [
    { id: 'porcelain', name: 'Porcelain', color: 0xffe6d8 },
    { id: 'peach', name: 'Peach', color: 0xf7d7c4 },
    { id: 'sand', name: 'Sand', color: 0xe6b98f },
    { id: 'tan', name: 'Tan', color: 0xc98d63 },
    { id: 'brown', name: 'Brown', color: 0x9a6447 },
    { id: 'deep', name: 'Deep', color: 0x6b4330 },
  ],
  hairColors: [
    { id: 'brown', name: 'Brown', color: 0x8f5f3e },
    { id: 'black', name: 'Black', color: 0x3a2a33 },
    { id: 'blonde', name: 'Blonde', color: 0xf0cf7a },
    { id: 'ginger', name: 'Ginger', color: 0xe0763a },
    { id: 'pink', name: 'Pink', color: 0xff8fc4 },
    { id: 'lilac', name: 'Lilac', color: 0xb79cf0 },
  ],
  hairs: [
    { id: 'bun', name: 'Bun' },
    { id: 'short', name: 'Short' },
    { id: 'bob', name: 'Bob' },
    { id: 'pigtails', name: 'Pigtails' },
  ],
  eyes: [
    { id: 'dot', name: 'Dot', shapes: [ink(oval(0, 0, 3.2, 4.2)), white(oval(1, -1.6, 1.1, 1.1))] },
    {
      id: 'sparkle',
      name: 'Sparkle',
      shapes: [
        ink(oval(0, 0, 4.4, 4.8)),
        white(oval(1.4, -1.8, 1.5, 1.5)),
        white(oval(-1.5, 1.7, 0.8, 0.8)),
      ],
    },
    {
      id: 'happy',
      name: 'Happy',
      shapes: [ink('M-4.5 1.2 C-3 -4.2 3 -4.2 4.5 1.2 C3 -1.4 -3 -1.4 -4.5 1.2 Z')],
    },
    {
      id: 'lashes',
      name: 'Lashes',
      shapes: [
        ink(oval(0, 0.5, 3.2, 4)),
        white(oval(1, -1, 1.1, 1.1)),
        ink('M-1.4 -2.8 L-4.8 -5.6 L-2.6 -2 Z'),
        ink('M-0.2 -3.4 L-1.8 -7 L0.8 -3.3 Z'),
      ],
    },
  ],
  noses: [
    { id: 'none', name: 'None', shapes: [] },
    { id: 'button', name: 'Button', shapes: [{ d: oval(0, 0, 2, 1.4), color: 'skinShade' }] },
    {
      id: 'round',
      name: 'Round',
      shapes: [{ d: oval(0, 0, 3, 2.3), color: 'skinShade' }, white(oval(-1, -0.8, 0.7, 0.6))],
    },
    {
      id: 'pointy',
      name: 'Pointy',
      shapes: [
        {
          d: 'M0 -3.4 C1 -1.2 3 0.8 1.8 1.6 C1 2 -1 2 -1.8 1.6 C-3 0.8 -1 -1.2 0 -3.4 Z',
          color: 'skinShade',
        },
      ],
    },
  ],
  mouths: [
    {
      id: 'smile',
      name: 'Smile',
      shapes: [ink('M-4.5 -1 C-3 3 3 3 4.5 -1 C3 1.2 -3 1.2 -4.5 -1 Z')],
    },
    {
      id: 'grin',
      name: 'Grin',
      shapes: [
        ink('M-4.6 -1.6 L4.6 -1.6 C4.6 3.6 -4.6 3.6 -4.6 -1.6 Z'),
        { d: oval(0, 1.3, 2.4, 1.1), color: 'cheeks' },
      ],
    },
    {
      id: 'oh',
      name: 'Oh',
      shapes: [ink(oval(0, 0, 2, 2.5)), { d: oval(0, 0.5, 1.1, 1.2), color: 'cheeks' }],
    },
    {
      id: 'cat',
      name: 'Cat',
      shapes: [
        ink('M-5 -1 C-4 2.6 -1 2.6 0 0 C1 2.6 4 2.6 5 -1 C4 1 1 1.2 0 -1.6 C-1 1.2 -4 1 -5 -1 Z'),
      ],
    },
  ],
  // the look a new island starts with (the doll's look before the editor existed, plus a smile)
  start: {
    skin: 'peach',
    hair: 'bun',
    hairColor: 'brown',
    eyes: 'dot',
    nose: 'none',
    mouth: 'smile',
  },
  // The picker (Dec 21, Brandon): one row of tabs and the choices for the tab you're on, so the panel stays short
  // and your face shows above it. Hair holds two rows, style and colour.
  tabs: [
    { label: 'Skin', parts: [{ part: 'skin', label: 'Skin tone' }] },
    {
      label: 'Hair',
      parts: [
        { part: 'hair', label: 'Hair style' },
        { part: 'hairColor', label: 'Hair color' },
      ],
    },
    { label: 'Eyes', parts: [{ part: 'eyes', label: 'Eyes' }] },
    { label: 'Nose', parts: [{ part: 'nose', label: 'Nose' }] },
    { label: 'Mouth', parts: [{ part: 'mouth', label: 'Mouth' }] },
  ],
};
