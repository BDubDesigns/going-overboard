// @ts-nocheck
/* The toy's view, ported as is (Unicorn Island toy 16): Three.js scene, HUD, menus and the game loop.
   Quarantined legacy code: not linted or typechecked. It gets the typed rules (src/core/rules.ts), the
   checked data and a save store from src/main.ts. New work goes in typed modules beside it; pieces move
   out of here one at a time (see the Build Plan on Notion). Made by a one-off script from the toy, then
   edited by hand. */
import * as THREE from 'three';

/* The toy ran three r128 with its legacy lighting. r187 lights are physically based, so to keep the same
   look: no colour management (r128 drew raw sRGB colours), intensities x pi (legacy lights were scaled
   by pi inside the shader), and point lights fade to nothing at their distance the old way. */
const LI = Math.PI;
let patched = false;
function lookLikeR128(renderer) {
  THREE.ColorManagement.enabled = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  if (patched) return;
  patched = true;
  const k = 'lights_pars_begin', src = THREE.ShaderChunk[k];
  const a = src.indexOf('float getDistanceAttenuation('), b = src.indexOf('\n}', a);
  if (a < 0 || b < 0) throw new Error('three: getDistanceAttenuation not found, the r128 look patch needs updating');
  THREE.ShaderChunk[k] = src.slice(0, a) +
    'float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {\n' +
    '\tif ( cutoffDistance > 0.0 && decayExponent > 0.0 ) return pow( saturate( - lightDistance / cutoffDistance + 1.0 ), decayExponent );\n' +
    '\treturn 1.0;' + src.slice(b);
}

/** Starts the game. `L` is the rules, `store` loads and writes the save, `log` writes the playtest log,
    `onFrame` runs after each drawn frame. */
export function startGame({ L, data, store, log, onFrame, createCoach, createItemCard, createLookPicker }) {
const C = L.C, T = C.TILE;
const errBox = document.getElementById('err');
window.addEventListener('error', e => { errBox.style.display = 'block'; errBox.textContent = 'Error: ' + (e.message || e); });

/* ---------------- palette (Unicorn Ranch colours, plum ink) ---------------- */
const P = data.look.palette;
// your unicorn's mane and tail, and the sparkles it leaves behind
const RAINBOW = data.look.rainbow;

/* ---------------- renderer, scene, camera ---------------- */
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('c'));
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, data.view.maxPixelRatio));
lookLikeR128(renderer);
renderer.shadowMap.enabled = false; // shadows are soft blobs on the ground instead (see blob shadows): cheap and sure to show on phones
const scene = new THREE.Scene();
scene.background = new THREE.Color(P.sky);
scene.fog = new THREE.Fog(P.sky, 50, 130);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);

const hemi = new THREE.HemisphereLight(0xffffff, 0x9ab7a0, 0.6 * LI);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2dd, 0.85 * LI);
scene.add(sun, sun.target);

const grad = (() => {
  const d = new Uint8Array([120, 120, 120, 255, 195, 195, 195, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
})();
const mats = {};
function M(c) { return mats[c] || (mats[c] = new THREE.MeshToonMaterial({ color: c, gradientMap: grad })); }
// Low-poly facets: MeshToonMaterial has no flatShading, so split the faces and give each its own normal.
function flatGeo(geo) {
  if (geo.userData.flat) return geo.userData.flat;
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.computeVertexNormals(); geo.userData.flat = g; return g;
}
const inkMat = new THREE.MeshBasicMaterial({ color: P.ink, side: THREE.BackSide });
function mesh(geo, color, o = {}) {
  if (o.flat) geo = flatGeo(geo);
  const m = new THREE.Mesh(geo, o.mat || M(color));
  m.castShadow = o.cast !== false; m.receiveShadow = !!o.recv;
  if (o.line) { const l = new THREE.Mesh(geo, inkMat); l.scale.setScalar(1 + o.line); m.add(l); }
  return m;
}
/* ---------------- tool art: one outline per tool head, shared by its icon and the tool in your hand ----------------
   Item art pass (Brandon, Dec 21: the axe had the right colours but didn't look like an axe). Each head is drawn
   once, upright, on the icons' 54x54 grid: the handle runs up x=27 to y=9 and the eye sits round (27, 13), the
   blade off to the right. The icon draws the outline flat (toolIcon); the 3D tool extrudes the very same outline
   (toolHead), so what you see in your bar is what you hold. The silhouette test: every icon has to read as its
   object in solid black at a small size (the gallery shows each one that way: open the game with ?gallery). */
const hex = c => '#' + c.toString(16).padStart(6, '0'), INK = hex(P.ink);
const TOOL_HEADS = {
  // the fire axe off the cruise ship: a red head with a bare steel edge, and the pick spike on the back
  axe: { paint: 'fireAxe', head: 'M23 7 H31 L44 2.5 C50 8 51 21 46 27 L31 19 H23 V16.5 L9 15.2 C7.8 14.8 7.8 13.2 9 12.8 L23 10.5 Z',
    edge: 'M44.6 4.4 C49 10 49.2 19.6 45.3 25.2 L42.5 23.6 C45.6 18.8 45.5 11 41.9 6.3 Z' },
  // the sturdy axe: a bigger stone head with a crystal stud
  axe2: { paint: 'rock', head: 'M22 5.5 H31 L42 1.5 C51 8 52.5 22 45 29.5 L31 20.5 H22 Z',
    edge: 'M43.2 3.6 C49.6 10 50.4 21.4 45.2 27.6 L42.4 25.8 C46.6 20.6 46 12 40.8 6.4 Z', stud: [40, 12.5] },
  // the ice pick off the ship's bar (Brandon, Dec 24: laughably small, and it has to look like an ice pick): no
  // head across the handle, just a steel collar and one long thin spike straight out of a stubby wooden grip
  pick: { paint: 'axe', spike: { from: 34, to: 50, w: 11 },
    head: 'M23 34 H31 V30 H29.5 L28.3 8.5 L27 3 L25.7 8.5 L24.5 30 H23 Z' },
};
// a crab's pincer (the claw drop, and the claw gloves' mitt): two prongs with a gap between them
const CLAW_PATH = 'M12 45 C7 35 10 24 19 19 C22 12 29 6 41 4 C39 11 34 16 28.5 21 C34 17.5 41 16.5 48 18.5 C45 27 37 32 30.5 33 C30 40 24 46.5 17 48 C14.5 48.4 13 47 12 45 Z';
function toolIcon(id, tf = 'translate(2.5 4) scale(.91) rotate(40 27 29)') {
  const h = TOOL_HEADS[id], ink = hex(P.ink), sp = h.spike;
  if (sp) return `<g transform="${tf}"><path d="M27 ${sp.to - sp.w / 2 + 2} L27 ${sp.from + sp.w / 2 - 2}" stroke="${ink}" stroke-width="${sp.w + 3}" stroke-linecap="round"/>` +
    `<path d="M27 ${sp.to - sp.w / 2 + 2} L27 ${sp.from + sp.w / 2 - 2}" stroke="${hex(P.trunk)}" stroke-width="${sp.w - 1}" stroke-linecap="round"/>` +
    `<path d="M24.5 ${sp.to - 7} H29.5" stroke="${ink}" stroke-width="1.6" opacity=".35"/><path d="M24 ${sp.to - 12} H30" stroke="${ink}" stroke-width="1.6" opacity=".35"/>` +
    `<path d="${h.head}" fill="${hex(P[h.paint])}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/></g>`;
  return `<g transform="${tf}"><path d="M27 50 L27 9" stroke="${ink}" stroke-width="8" stroke-linecap="round"/><path d="M27 50 L27 9" stroke="${hex(P.trunk)}" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="${h.head}" fill="${hex(P[h.paint])}" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>` +
    (h.edge ? `<path d="${h.edge}" fill="#eef0f6"/>` : '') + '<rect x="23.5" y="8.5" width="7" height="9" rx="1.5" fill="' + ink + '" opacity=".25"/>' +
    (h.stud ? `<path d="M${h.stud[0]} ${h.stud[1] - 3.5} l3 3.5 l-3 3.5 l-3 -3.5 Z" fill="${hex(P.crystal)}" stroke="${ink}" stroke-width="1.8"/>` : '') + '</g>';
}
// An SVG path (absolute M, L, H, V, C, Z only) as a THREE.Shape, mapped by map(x, y) => [X, Y].
function pathShape(d, map) {
  const sh = new THREE.Shape(), tk = d.match(/[MLHVCZ]|-?[\d.]+/g); let i = 0, cmd = '', x = 0, y = 0, first = true;
  const num = () => +tk[i++], at = (px, py) => map(px, py);
  while (i < tk.length) {
    if (/[MLHVCZ]/.test(tk[i])) cmd = tk[i++];
    if (cmd === 'Z') { sh.closePath(); continue; }
    if (cmd === 'C') { const a = at(num(), num()), b = at(num(), num()); x = num(); y = num(); const c = at(x, y); sh.bezierCurveTo(a[0], a[1], b[0], b[1], c[0], c[1]); continue; }
    if (cmd === 'H') x = num(); else if (cmd === 'V') y = num(); else { x = num(); y = num(); }
    const p = at(x, y);
    if (cmd === 'M' && first) { sh.moveTo(p[0], p[1]); first = false; } else sh.lineTo(p[0], p[1]);
  }
  return sh;
}
// an outline spun round its centre line x=27 (absolute M, L, H, V only): its right half, from the bottom up
function spunMesh(d, size, y0, color) {
  const tk = d.match(/[MLHVZ]|-?[\d.]+/g), pts = []; let i = 0, cmd = '', x = 0, y = 0;
  while (i < tk.length) { if (/[MLHVZ]/.test(tk[i])) cmd = tk[i++]; if (cmd === 'Z') continue;
    if (cmd === 'H') x = +tk[i++]; else if (cmd === 'V') y = +tk[i++]; else { x = +tk[i++]; y = +tk[i++]; }
    if (x >= 27) pts.push(new THREE.Vector2((x - 27) * size, (y0 - y) * size)); }
  pts.sort((a, b) => a.y - b.y || b.x - a.x); pts.unshift(new THREE.Vector2(0, pts[0].y));
  const g = new THREE.Group(), m = mesh(new THREE.LatheGeometry(pts, 10), color, { line: 0.08 }); g.add(m); g.userData.part = m; return g;
}
// an outline, extruded `depth` thick and centred on itself (so its ink outline grows evenly all round)
function extrudeMesh(d, map, depth, color, o = {}) {
  const geo = new THREE.ExtrudeGeometry(pathShape(d, map), { depth, bevelEnabled: true, bevelThickness: depth * 0.25, bevelSize: depth * 0.18, bevelSegments: 1, curveSegments: 6 });
  geo.computeBoundingBox(); const c = new THREE.Vector3(); geo.boundingBox.getCenter(c); geo.translate(-c.x, -c.y, -c.z);
  const m = mesh(geo, color, o), g = new THREE.Group(); m.position.copy(c); g.add(m); g.userData.part = m; return g;
}
// A tool head as a 3D piece: the handle runs along +y and the blade points +x (thickness along z), with the eye
// at the origin, `size` metres per icon unit. Callers turn it to fit (the hand, a toss).
function toolHead(id, size = 0.0072) {
  const h = TOOL_HEADS[id], g = new THREE.Group(), y0 = h.spike ? h.spike.from : 13, map = (x, y) => [(x - 27) * size, (y0 - y) * size];
  // the ice pick's spike is round, so its outline is spun (its right half, collar to tip) rather than pressed out
  const head = h.spike ? spunMesh(h.head, size, y0, P[h.paint]) : extrudeMesh(h.head, map, 0.034, P[h.paint], { flat: true, line: 0.08 }); g.add(head);
  if (h.edge) g.add(extrudeMesh(h.edge, map, 0.042, P.axe, { flat: true }));
  if (h.stud) { const st = mesh(new THREE.OctahedronGeometry(0.035, 0), P.crystal, { flat: true }); const [sx, sy] = map(h.stud[0], h.stud[1]); st.position.set(sx, sy, 0.03); g.add(st); }
  g.userData.paint = head.userData.part; g.userData.id = id;
  return g;
}
// the claw mitt: the claw's own outline, puffed up, with a cuff; the pincer points along +x and up (+y)
// (the wrist at the origin, the arm running off down -y)
function clawMitt(size = 0.0046) {
  const g = new THREE.Group(), map = (x, y) => [(x - 15) * size, (45 - y) * size];
  g.add(extrudeMesh(CLAW_PATH, map, 0.075, P.crab, { line: 0.08 }));
  const cuff = mesh(new THREE.TorusGeometry(0.05, 0.022, 6, 12), P.crabSpot, { cast: false }); cuff.rotation.x = Math.PI / 2; cuff.position.y = 0.01; g.add(cuff);
  return g;
}

/* ---------------- your look: skin, hair, and face stickers (src/data/avatar.ts) ----------------
   Eyes, nose and mouth are flat stickers on the front of the head, built from the same filled shapes that draw
   the editor's buttons, so the two always match. Each sticker sits on the head's surface, turned to face out
   from it. A later sand layer (Brandon's polish idea) can go on top of the face group. */
const AV = data.avatar, LOOK_LISTS = { skin: AV.skins, hair: AV.hairs, hairColor: AV.hairColors, eyes: AV.eyes, nose: AV.noses, mouth: AV.mouths };
const lookOpt = (k, id) => LOOK_LISTS[k].find(o => o.id === id) || LOOK_LISTS[k].find(o => o.id === AV.start[k]);
const shade = c => { const k = new THREE.Color(c); k.multiplyScalar(0.82); return k.getHex(); };
const partColor = (name, skin) => name === 'skinShade' ? shade(skin) : P[name];
// one face part as a flat sticker group (mirror: the other eye), the grid's y down flipped to 3D's y up
function stickerOf(shapes, skin, mirror) {
  const g = new THREE.Group(), u = AV.unit * (mirror ? -1 : 1);
  shapes.forEach((sh, i) => {
    const geo = new THREE.ShapeGeometry(pathShape(sh.d, (x, y) => [x * u, -y * AV.unit]), 6);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: partColor(sh.color, skin), side: THREE.DoubleSide }));
    m.position.z = i * 0.0015; m.renderOrder = 2; g.add(m);
  });
  return g;
}
// the 3D hair, by style
function hairOf(style, color) {
  const g = new THREE.Group();
  const cap = (theta, rot) => { const h = mesh(new THREE.SphereGeometry(0.3, 16, 12, 0, Math.PI * 2, 0, Math.PI * theta), color, { line: 0.04 }); h.rotation.x = rot; h.position.set(0, 0.03, -0.03); g.add(h); return h; };
  const ball = (r, x, y, z) => { const b = mesh(new THREE.SphereGeometry(r, 16, 12), color, { line: 0.06 }); b.position.set(x, y, z); g.add(b); return b; };
  if (style === 'short') cap(0.5, -0.3);
  else if (style === 'bob') { cap(0.55, -0.35); const back = mesh(new THREE.SphereGeometry(0.305, 16, 10, Math.PI * 0.9, Math.PI * 1.2, Math.PI * 0.25, Math.PI * 0.42), color, { line: 0.04 }); back.position.y = 0.01; g.add(back); }
  else if (style === 'pigtails') { cap(0.55, -0.35); [-1, 1].forEach(sd => { ball(0.1, sd * 0.3, 0.02, -0.08); const tie = mesh(new THREE.TorusGeometry(0.045, 0.016, 6, 10), P.crystal, { cast: false }); tie.rotation.y = Math.PI / 2; tie.position.set(sd * 0.235, 0.04, -0.06); g.add(tie); }); }
  else { cap(0.55, -0.35); ball(0.11, 0, 0.24, -0.16); } // bun (the old look)
  return g;
}
// put a sticker group onto the head's surface at (x, y) on the face, facing out
function onFace(g, x, y, r = 0.284) {
  const n = new THREE.Vector3(x, y, Math.sqrt(Math.max(0, r * r - x * x - y * y))).normalize();
  g.position.copy(n).multiplyScalar(r); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); return g;
}
function clearGroup(g) { while (g.children.length) { const c = g.children.pop(); c.traverse(o => { if (o.geometry && o.geometry.type !== 'SphereGeometry') o.geometry.dispose(); }); } }
// dress a doll (yours, or the gallery's) in a look: { skin, hair, hairColor, eyes, nose, mouth } ids
function dressLook(d, lk) {
  const skin = lookOpt('skin', lk.skin).color;
  d.skull.material = M(skin); d.arms.forEach(a => { a.userData.hand.material = M(skin); });
  clearGroup(d.hairG); d.hairG.add(hairOf(lookOpt('hair', lk.hair).id, lookOpt('hairColor', lk.hairColor).color));
  clearGroup(d.faceG);
  const A = AV.at, eyes = lookOpt('eyes', lk.eyes).shapes;
  d.faceG.add(onFace(stickerOf(eyes, skin, false), -A.eyes.x, A.eyes.y), onFace(stickerOf(eyes, skin, true), A.eyes.x, A.eyes.y));
  d.faceG.add(onFace(stickerOf(lookOpt('nose', lk.nose).shapes, skin, false), A.nose.x, A.nose.y));
  d.faceG.add(onFace(stickerOf(lookOpt('mouth', lk.mouth).shapes, skin, false), A.mouth.x, A.mouth.y));
}
// a face part (or a pair of eyes) as an SVG, on a little face of the given skin: the editor's buttons
function partSvg(k, id, skin) {
  const sk = hex(lookOpt('skin', skin).color), o = lookOpt(k, id), s = k === 'eyes' ? 1 : 1.75; // a nose or mouth alone is drawn bigger
  const draw = (shapes, x, y, mirror) => `<g transform="translate(${x} ${y}) scale(${(mirror ? -1 : 1) * 1.6 * s} ${1.6 * s})">` + shapes.map(sh => `<path d="${sh.d}" fill="${hex(partColor(sh.color, lookOpt('skin', skin).color))}"/>`).join('') + '</g>';
  const face = `<circle cx="27" cy="27" r="22" fill="${sk}" stroke="${INK}" stroke-width="3"/>`;
  if (k === 'eyes') return `<svg viewBox="0 0 54 54" aria-hidden="true">${face}${draw(o.shapes, 18, 27, false)}${draw(o.shapes, 36, 27, true)}</svg>`;
  return `<svg viewBox="0 0 54 54" aria-hidden="true">${face}${draw(o.shapes, 27, 28, false)}</svg>`;
}
// a hair style as a little SVG head, in the hair colour you have
function hairSvg(id, color, skin) {
  const hc = hex(lookOpt('hairColor', color).color), sk = hex(lookOpt('skin', skin).color), st = `fill="${hc}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"`;
  const cap = `<path d="M8 30 C8 14 18 8 27 8 C36 8 46 14 46 30 C40 22 34 20 27 20 C20 20 14 22 8 30 Z" ${st}/>`;
  const head = `<circle cx="27" cy="31" r="17" fill="${sk}" stroke="${INK}" stroke-width="2.6"/>`;
  const extra = { bun: `<circle cx="27" cy="7" r="6.5" ${st}/>`, short: '', bob: `<path d="M8 30 C6 38 8 44 13 46 L15 30 Z M46 30 C48 38 46 44 41 46 L39 30 Z" ${st}/>`,
    pigtails: `<circle cx="7" cy="26" r="6" ${st}/><circle cx="47" cy="26" r="6" ${st}/>` }[id] || '';
  return `<svg viewBox="0 0 54 54" aria-hidden="true">${id === 'bob' || id === 'pigtails' ? extra : ''}${head}${cap}${id === 'bun' ? extra : ''}</svg>`;
}

// Soft light: a round glow that fades smoothly to nothing at its edge, added onto what's behind it (additive),
// never written to the depth buffer. glowBall is a camera-facing sprite (a halo round a lamp, a horn, a fire);
// glowPool is the same falloff laid flat on the ground. Both are groups sized `size` across with .material on
// them, so callers set .material.opacity and .scale as before. No post effects or real lights: phones in the
// Claude app viewer didn't show those.
const glowTex = (() => { // built from numbers, no canvas: white, with alpha falling smoothly to 0 at the rim
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.min(1, Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2)), a = Math.pow(1 - r * r, 2.2) * (1 - r);
    const i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(255 * a);
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
})();
function glowBall(color, size, opacity = 0) {
  const g = new THREE.Group(), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  sp.scale.setScalar(size); g.add(sp); g.material = sp.material; g.userData.glowFx = sp.userData.glowFx = true; g.renderOrder = sp.renderOrder = 2; return g;
}
function glowPool(color, size, opacity = 0) {
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; g.add(m); g.material = m.material; g.userData.glowFx = m.userData.glowFx = true; m.renderOrder = 1; return g;
}
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const tmpM = new THREE.Matrix4();
function instanced(geo, mat, list, place, o = {}) {
  if (!list.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((it, i) => { place(tmpM, it); im.setMatrixAt(i, tmpM); });
  im.instanceMatrix.needsUpdate = true; im.receiveShadow = o.recv !== false; im.castShadow = !!o.cast;
  scene.add(im); return im;
}

/* ---------------- sea (follows the camera, so it never runs out) ---------------- */
const sea = mesh(new THREE.PlaneGeometry(600, 600), P.sea, { cast: false, recv: true });
sea.rotation.x = -Math.PI / 2;
scene.add(sea);

/* ---------------- islands on the tile grid ----------------
   Each island is a map in L.MAPS. Islands sit far apart, out of sight of each other:
   you sail off screen from one and arrive on screen at the next, the way a friend's island will work. */
// The home map grew 10 rows to the south (Starflower Meadow). Its centre moves 10 units south with it,
// so every old tile, and anything an old save put there, stays where it was in the world.
// Dec 21 (the plaza slice) it grew 8 columns to the east; its centre moves east with it the same way.
const ISLAND_Z = (L.MAPS.home.length - 18) * T / 2, ISLAND_X = (L.MAPS.home[0].length - 22) * T / 2;
// The home island's trees, rocks and flowers come from its seed (L.homeMap), so the save is read before the
// world is built. A brand new island gets a new seed; an island saved before seeds keeps the first layout.
const saved0 = store.load();
// ?seed=N on the address picks a brand new island's seed (for looking at a layout; a save's own seed wins)
const askedSeed = +((/[?&]seed=(\d+)/.exec(location.search) || [])[1] || 0);
const homeSeed = saved0 && saved0.seed ? saved0.seed : saved0 && Object.keys(saved0).some(k => k !== 'opts') ? L.HOME_SEED : askedSeed > 0 && askedSeed < 2147483647 ? askedSeed : L.newSeed();
const islands = [
  { id: 'home', name: 'Home island', x: ISLAND_X, z: ISLAND_Z, theme: 'green' },
  { id: 'pebble', name: 'Pebble Rock', x: 0, z: -700, theme: 'rock' }
];
const PEBBLE = 1;
const trees = [], rocks = [], benches = [], blooms = [], streaks = [];
const foamMat = new THREE.MeshBasicMaterial({ color: P.foam, transparent: true, opacity: 0.6, depthWrite: false });
const hAt = (I, x, z) => L.heightAt(I.g, x, z);

function buildIsland(I, idx) {
  const g = I.g = L.makeGrid(I.id === 'home' ? L.homeMap(homeSeed) : L.MAPS[I.id], I.x, I.z);
  I.idx = idx;
  // river tiles are water your unicorn can leap; land you can't reach on foot is across the river (the meadow)
  const riv = new Set((g.marks.r || []).map(k => k.c + ',' + k.r));
  I.isRiver = (c, r) => riv.has(c + ',' + r);
  const st0 = (g.marks['@'] || [])[0], foot = st0 ? L.landFrom(g, st0.c, st0.r) : null;
  I.onFoot = (c, r) => !foot || !!foot[c + ',' + r];
  const land = [], top = { grass: [], stone: [], meadow: [] }, shallow = [], foam = [], dock = [], river = [];
  for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) {
    const t = L.groundOf(g, c, r), p = L.center(g, c, r);
    if (t === 'dock') { dock.push({ c, r, ...p }); if (hasSandUnder(g, c, r)) land.push(p); continue; }
    if (t) {
      land.push(p); if (t === 'grass' && !I.onFoot(c, r)) top.meadow.push(p); else if (top[t]) top[t].push(p);
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
        const n = L.groundOf(g, c + dc, r + dr);
        if (!n || n === 'dock' && !hasSandUnder(g, c + dc, r + dr)) foam.push({ x: p.x + dc * (T / 2 + 0.18), z: p.z + dr * (T / 2 + 0.18), rot: dc ? Math.PI / 2 : 0 });
      });
    } else if (I.isRiver(c, r)) river.push({ c, r, ...p });
    else {
      let near = false;
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) { const n = L.groundOf(g, c + dc, r + dr); if (n && n !== 'dock') near = true; }
      if (near) shallow.push(p);
    }
  }
  // sand blocks under every land tile, then a grass or stone layer on top
  instanced(new THREE.BoxGeometry(T, 1.2, T), M(P.sand), land, (m, p) => m.makeTranslation(p.x, L.HEIGHT.sand - 0.6, p.z));
  instanced(new THREE.BoxGeometry(T, 0.3, T), M(P.grass), top.grass, (m, p) => m.makeTranslation(p.x, L.HEIGHT.grass - 0.15, p.z));
  instanced(new THREE.BoxGeometry(T, 0.3, T), M(P.stoneG), top.stone, (m, p) => m.makeTranslation(p.x, L.HEIGHT.stone - 0.15, p.z));
  instanced(new THREE.BoxGeometry(T, 0.3, T), M(P.meadow), top.meadow, (m, p) => m.makeTranslation(p.x, L.HEIGHT.grass - 0.15, p.z));
  if (river.length) buildRiver(I, river);
  instanced(new THREE.PlaneGeometry(T, T), M(P.shallow), shallow, (m, p) => m.makeRotationX(-Math.PI / 2).setPosition(p.x, 0.02, p.z), { recv: true });
  const fq = new THREE.PlaneGeometry(T, 0.36); fq.rotateX(-Math.PI / 2);
  const fm = instanced(fq, foamMat, foam, (m, p) => m.makeRotationY(p.rot).setPosition(p.x, 0.05, p.z), { recv: false });
  // the dock: planks across each dock tile, posts where it stands in water
  const plankG = new THREE.BoxGeometry(T * 0.95, 0.14, 0.42), postG = new THREE.CylinderGeometry(0.11, 0.11, 1.6, 6);
  dock.forEach(d => {
    for (let k = 0; k < 4; k++) { const p = mesh(plankG, P.plank, { recv: true, flat: true }); p.position.set(d.x, L.HEIGHT.dock - 0.07, d.z - T / 2 + 0.25 + k * 0.5); p.rotation.y = (rnd() - 0.5) * 0.05; scene.add(p); }
    if (!hasSandUnder(g, d.c, d.r)) [-0.85, 0.85].forEach(dx => { const p = mesh(postG, P.post, { flat: true, line: 0.06 }); p.position.set(d.x + dx, L.HEIGHT.dock - 0.6, d.z + 0.5); scene.add(p); });
  });
  // mooring and dock end: the dock tile next to the B mark
  const B = g.marks.B[0], end = g.marks.D.find(d => Math.abs(d.c - B.c) + Math.abs(d.r - B.r) === 1);
  const bp = L.center(g, B.c, B.r), ep = L.center(g, end.c, end.r);
  // outward: from the island's centre toward the dock end, snapped to an axis
  const ox = ep.x - I.x, oz = ep.z - I.z;
  I.out = Math.abs(ox) > Math.abs(oz) ? { x: Math.sign(ox), z: 0 } : { x: 0, z: Math.sign(oz) };
  I.dockEnd = ep; I.dockCell = end; I.moor = { x: bp.x, z: bp.z - I.out.z * 0.4 };
  I.moorYaw = Math.atan2(-I.out.x, -I.out.z); // a boat that has just come in faces the island
  // trees and home rocks from the map
  (g.marks.T || []).forEach(k => { const t = makeTree(I, idx, k, I.theme === 'green' ? 'green' : undefined); t.wild = true; trees.push(t); L.setSolid(g, k.c, k.r, true); });
  (g.marks.P || []).forEach(k => { const t = makeTree(I, idx, k, 'pink'); t.wild = true; trees.push(t); L.setSolid(g, k.c, k.r, true); });
  // the low things just past where you wash up (Dec 24): stumps of trees already felled, and saplings
  (g.marks.S || []).forEach(k => { const t = makeTree(I, idx, k, I.theme === 'green' ? 'green' : undefined); t.wild = true; t.wild0 = 'down'; asStump(t, C.REGROW); trees.push(t); L.setSolid(g, k.c, k.r, true); });
  (g.marks.y || []).forEach(k => { const t = makeTree(I, idx, k, I.theme === 'green' ? 'green' : undefined); t.wild = true; t.wild0 = 'young'; asSapling(t); trees.push(t); L.setSolid(g, k.c, k.r, true); });
  (g.marks.R || []).forEach(k => { const rk = makeRock(idx, 'stone'); placeRock(rk, k); rk.wild = true; rocks.push(rk); });
  (g.marks.Q || []).forEach(k => { const rk = makeRock(idx, 'crystal'); placeRock(rk, k); rocks.push(rk); });
  (g.marks['*'] || []).forEach(k => blooms.push(makeBloom(I, idx, k)));
  (g.marks.W || []).forEach(k => { benches.push(makeBench(I, idx, k)); L.setSolid(g, k.c, k.r, true); });
  // flowers and tufts on open grass (no collision)
  const fcols = [P.flower1, P.flower2, P.flower3];
  const stemG = new THREE.CylinderGeometry(0.02, 0.02, 0.25, 4), headG = new THREE.IcosahedronGeometry(0.09, 0), tuftG = new THREE.ConeGeometry(0.12, 0.35, 4);
  const flowerAt = (x, z, col) => {
    const f = new THREE.Group(); f.position.set(x, L.HEIGHT.grass, z);
    const st = mesh(stemG, P.leaf2, { cast: false }); st.position.y = 0.12;
    const hd = mesh(headG, col, { cast: false, flat: true }); hd.position.y = 0.27;
    f.add(st, hd); scene.add(f);
  };
  (g.marks.f || []).forEach(k => { const p = L.center(g, k.c, k.r); for (let i = 0; i < 6; i++) flowerAt(p.x + (rnd() - 0.5) * 1.5, p.z + (rnd() - 0.5) * 1.5, fcols[i % 3]); });
  top.grass.concat(top.meadow).forEach(p => {
    const k = L.cellAt(g, p.x, p.z); if (L.isSolid(g, k.c, k.r) || rnd() > 0.35) return;
    const t = mesh(tuftG, P.grass2, { cast: false, flat: true }); t.position.set(p.x + (rnd() - 0.5) * 1.4, L.HEIGHT.grass + 0.15, p.z + (rnd() - 0.5) * 1.4); scene.add(t);
  });
  top.stone.forEach(p => {
    if (rnd() > 0.25) return;
    const pb = mesh(new THREE.DodecahedronGeometry(0.12 + rnd() * 0.08, 0), P.rock2, { flat: true, cast: false }); pb.position.set(p.x + (rnd() - 0.5) * 1.5, L.HEIGHT.stone + 0.04, p.z + (rnd() - 0.5) * 1.5); pb.scale.y = 0.5; scene.add(pb);
  });
}
function hasSandUnder(g, c, r) {
  // a dock tile is over land if land touches it on both sides across the dock, or it is in a sand row
  const l = L.groundOf(g, c - 1, r), rr = L.groundOf(g, c + 1, r);
  return !!(l && l !== 'dock' && rr && rr !== 'dock');
}

/* ---------------- the river and Starflower Meadow ----------------
   The river is water too wide to cross on foot. Pale streaks drift down it so it reads as flowing,
   with lily pads on the water and reeds along the banks. Starflowers grow only across it. */
const starShape = (r1, r2) => {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r2 : r1; if (i) sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  sh.closePath(); return sh;
};
const bloomStarG = (() => { const g = new THREE.ExtrudeGeometry(starShape(0.2, 0.09), { depth: 0.05, bevelEnabled: false }); g.translate(0, 0, -0.025); g.rotateX(-Math.PI / 2); return g; })();
function buildRiver(I, river) {
  instanced(new THREE.PlaneGeometry(T, T), M(P.river), river, (m, p) => m.makeRotationX(-Math.PI / 2).setPosition(p.x, 0.03, p.z), { recv: true });
  const g = I.g, rows = {};
  river.forEach(p => { const b = rows[p.r] || (rows[p.r] = { min: 1e9, max: -1e9, z: p.z }); b.min = Math.min(b.min, p.x - T / 2); b.max = Math.max(b.max, p.x + T / 2); });
  // flow streaks (moved each frame in stepRiver)
  const smat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
  const sg = new THREE.PlaneGeometry(1, 0.09); sg.rotateX(-Math.PI / 2);
  const keys = Object.keys(rows);
  for (let i = 0; i < keys.length * 7; i++) {
    const b = rows[keys[i % keys.length]], m = new THREE.Mesh(sg, smat.clone());
    m.scale.x = 0.5 + rnd() * 0.9; m.position.set(b.min + rnd() * (b.max - b.min), 0.05, b.z + (rnd() - 0.5) * T * 0.8);
    scene.add(m); streaks.push({ m, b, v: 0.7 + rnd() * 0.6, ph: rnd() * 6 });
  }
  // lily pads, some with a pink flower
  const padG = new THREE.CylinderGeometry(0.36, 0.36, 0.04, 10, 1, false, 0.5, Math.PI * 2 - 0.7);
  river.forEach(p => {
    if (rnd() > 0.32) return;
    const pad = mesh(padG, P.pad, { flat: true, cast: false, line: 0.06 }); pad.position.set(p.x + (rnd() - 0.5) * 1.2, 0.06, p.z + (rnd() - 0.5) * 1.1); pad.rotation.y = rnd() * 6; pad.scale.setScalar(0.7 + rnd() * 0.5); scene.add(pad);
    if (rnd() < 0.5) { const f = mesh(new THREE.IcosahedronGeometry(0.11, 0), P.bloom, { flat: true, cast: false, line: 0.1 }); f.position.y = 0.08; pad.add(f); }
  });
  // reeds and cattails where land meets the river
  const reedG = new THREE.ConeGeometry(0.05, 0.75, 4), tailG = new THREE.CylinderGeometry(0.06, 0.06, 0.26, 7);
  for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) {
    const t = L.groundOf(g, c, r); if (!t || t === 'dock') continue;
    [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([dc, dr]) => {
      if (!I.isRiver(c + dc, r + dr) || rnd() > 0.45) return;
      const p = L.center(g, c, r), bx = p.x + dc * (T / 2 - 0.25) + (dr ? (rnd() - 0.5) * 1.4 : 0), bz = p.z + dr * (T / 2 - 0.25) + (dc ? (rnd() - 0.5) * 1.4 : 0);
      for (let i = 0; i < 3; i++) {
        const rd = mesh(reedG, P.reed, { flat: true, cast: false }); rd.position.set(bx + (rnd() - 0.5) * 0.3, L.HEIGHT[t] + 0.33, bz + (rnd() - 0.5) * 0.3); rd.rotation.z = (rnd() - 0.5) * 0.3; scene.add(rd);
        if (i === 0) { const ct = mesh(tailG, P.cattail, { line: 0.12, cast: false }); ct.position.set(rd.position.x, L.HEIGHT[t] + 0.78, rd.position.z); scene.add(ct); }
      }
    });
  }
}
function stepRiver(dt, tt) {
  if (actor.isl !== 0 && !voyage) return;
  const day = 0.4 + 0.6 * skyNow.day;
  for (const s of streaks) {
    s.m.position.x -= s.v * dt; // the river flows west
    if (s.m.position.x < s.b.min - 0.4) { s.m.position.x = s.b.max + 0.3; s.m.position.z = s.b.z + (Math.random() - 0.5) * T * 0.8; }
    const edge = Math.min(s.m.position.x - s.b.min, s.b.max - s.m.position.x);
    s.m.material.opacity = Math.max(0, Math.min(1, edge / 1.2)) * (0.3 + 0.25 * Math.sin(tt * 1.7 + s.ph)) * day;
  }
}
// starflowers: three little star blooms on a tuft, glowing softly (brighter at night). Pick them; they grow back at sunrise.
function makeBloom(I, idx, k) {
  const p = L.center(I.g, k.c, k.r), root = new THREE.Group(); root.position.set(p.x + (rnd() - 0.5) * 0.5, L.HEIGHT.grass, p.z + (rnd() - 0.5) * 0.5); scene.add(root);
  const glow = glowPool(P.starflower, 2.4, 0.1); glow.position.y = 0.03; root.add(glow);
  const heads = new THREE.Group(); root.add(heads);
  const stemG = new THREE.CylinderGeometry(0.025, 0.03, 1, 5), leafG2 = new THREE.ConeGeometry(0.08, 0.3, 4);
  [[0, 0, 0.55, 0], [0.24, 0.12, 0.4, 1], [-0.2, 0.16, 0.34, 2]].forEach(([x, z, h, i]) => {
    const st = mesh(stemG, P.leaf2, { cast: false }); st.scale.y = h; st.position.set(x, h / 2, z); heads.add(st);
    const hd = new THREE.Group(); hd.position.set(x, h + 0.02, z); hd.rotation.y = rnd() * 6; heads.add(hd);
    const star = mesh(bloomStarG, i === 1 ? P.bloom : P.starflower, { cast: false, line: 0.12 }); hd.add(star);
    const mid = mesh(new THREE.SphereGeometry(0.06, 8, 6), i === 1 ? P.starflower : P.bloom2, { cast: false }); mid.position.y = 0.04; mid.scale.y = 0.6; hd.add(mid);
  });
  [-0.6, 0.9, 2.6].forEach(a => { const lf = mesh(leafG2, P.leaf, { flat: true, cast: false }); lf.position.set(Math.sin(a) * 0.12, 0.13, Math.cos(a) * 0.12); lf.rotation.set(Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6); root.add(lf); });
  return { kind: 'bloom', root, heads, glow, isl: idx, x: root.position.x, z: root.position.z, cell: k, picked: false, grow: 1, ph: rnd() * 6 };
}
function makeTree(I, isl, k, look) {
  const p = L.center(I.g, k.c, k.r), x = p.x, z = p.z, gy = L.HEIGHT.grass;
  const root = new THREE.Group(); root.position.set(x, gy, z); scene.add(root);
  const pivot = new THREE.Group(); root.add(pivot);
  const theme = look || (I.theme === 'rock' ? 'pine' : (k.c + k.r) % 4 === 0 ? 'pink' : 'green');
  const pink = theme === 'pink';
  const h = 1.5 + rnd() * 0.5;
  const trunk = mesh(new THREE.CylinderGeometry(0.24, 0.34, h, 7), pink ? P.trunkB : P.trunk, { flat: true, line: 0.07 });
  trunk.position.y = h / 2; pivot.add(trunk);
  const crown = new THREE.Group(); crown.position.y = h; crown.scale.setScalar(0.85 + rnd() * 0.35); pivot.add(crown); // each tree its own size
  if (theme === 'pine') {
    [[0, 0.2, 1.05, 1.2], [0, 0.9, 0.82, 1.0], [0, 1.5, 0.56, 0.8]].forEach((b, i) => {
      const m = mesh(new THREE.ConeGeometry(b[2], b[3], 7), i % 2 ? P.pine2 : P.pine, { flat: true, line: 0.05 }); m.position.y = b[1]; crown.add(m);
    });
  } else {
    const blobs = pink ? [[0, 0.55, 0, 1.0], [0.65, 0.25, 0.15, 0.7], [-0.6, 0.3, -0.1, 0.75], [0.1, 0.35, 0.6, 0.65], [0, 1.1, 0, 0.6]]
                       : [[0, 0.6, 0, 1.05], [0.55, 0.3, 0.2, 0.7], [-0.5, 0.35, -0.2, 0.72], [0, 1.25, 0, 0.62]];
    blobs.forEach((b, i) => {
      const m = mesh(new THREE.IcosahedronGeometry(b[3], 1), pink ? (i % 2 ? P.bloom2 : P.bloom) : (i % 2 ? P.leaf2 : P.leaf), { flat: true, line: 0.05 });
      m.position.set(b[0], b[1], b[2]); crown.add(m);
    });
  }
  const stump = mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.3, 7), pink ? P.trunkB : P.trunk, { flat: true, line: 0.07 });
  stump.position.y = 0.15; root.add(stump); stump.visible = false;
  const ring = mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 7), P.woodEnd, { cast: false, flat: true });
  ring.position.y = 0.31; stump.add(ring);
  root.rotation.y = rnd() * Math.PI * 2;
  return {
    kind: 'tree', root, pivot, crown, trunk, stump, h, isl, pink, leafCol: pink ? P.bloom : theme === 'pine' ? P.pine : P.leaf, x, z, cell: k,
    s: L.newTree(), wob: 0, wobV: 0, axis: new THREE.Vector3(1, 0, 0), fall: 0, fallV: 0, landed: 0, grow: 1
  };
}

/* ---------------- the workbench ---------------- */
function makeBench(I, idx, k) {
  const p = L.center(I.g, k.c, k.r), root = new THREE.Group(); root.position.set(p.x, L.HEIGHT.grass, p.z); scene.add(root);
  const body = new THREE.Group(); root.add(body);
  const top = mesh(new THREE.BoxGeometry(1.55, 0.2, 0.95), P.bench, { flat: true, line: 0.05 }); top.position.y = 0.8; body.add(top);
  [[-0.62, -0.33], [0.62, -0.33], [-0.62, 0.33], [0.62, 0.33]].forEach(([x, z]) => {
    const l = mesh(new THREE.BoxGeometry(0.17, 0.72, 0.17), P.post, { flat: true, line: 0.08 }); l.position.set(x, 0.36, z); body.add(l);
  });
  const shelf = mesh(new THREE.BoxGeometry(1.32, 0.08, 0.72), P.bark, { flat: true }); shelf.position.y = 0.26; body.add(shelf);
  // a hammer and a little log on top
  const hh = mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.6, 6), P.trunk, { line: 0.12 }); hh.rotation.z = Math.PI / 2; hh.rotation.y = 0.5; hh.position.set(-0.25, 0.94, 0.1); body.add(hh);
  const hd = mesh(new THREE.BoxGeometry(0.14, 0.14, 0.3), P.axe, { flat: true, line: 0.1 }); hd.position.set(-0.52, 0.96, 0.27); hd.rotation.y = 0.5; body.add(hd);
  const lg = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 8), P.bark, { flat: true, line: 0.08 }); lg.rotation.x = Math.PI / 2; lg.position.set(0.4, 0.99, -0.05); body.add(lg);
  // the marker: a pink crystal bobbing above it says "you can use this"
  const mark = mesh(new THREE.OctahedronGeometry(0.17, 0), P.crystal, { flat: true, line: 0.1, cast: false }); mark.scale.y = 1.5; mark.position.y = 1.75; root.add(mark);
  return { kind: 'bench', root, body, mark, isl: idx, x: p.x, z: p.z, cell: k, squash: 0 };
}

/* ---------------- things you make and place ----------------
   LOOKS draws an item from the catalog. An item with no look gets a crate, so new catalog rows
   (say, generated ones) can be placed before anyone draws them. */
const ghostMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
const LOOKS = {
  fence() {
    const g = new THREE.Group();
    const post = mesh(new THREE.BoxGeometry(0.28, 1.0, 0.28), P.fence, { flat: true, line: 0.08 }); post.position.y = 0.5; g.add(post);
    const cap = mesh(new THREE.ConeGeometry(0.22, 0.22, 4), P.fence, { flat: true, line: 0.08 }); cap.position.y = 1.1; cap.rotation.y = Math.PI / 4; g.add(cap);
    const railG = new THREE.BoxGeometry(0.12, 0.14, T / 2);
    const rails = {};
    [['n', 0, -1], ['s', 0, 1], ['w', -1, 0], ['e', 1, 0]].forEach(([k, dx, dz]) => {
      const side = new THREE.Group(); side.rotation.y = Math.atan2(dx, dz); g.add(side);
      [0.36, 0.74].forEach(y => { const r = mesh(railG, P.fence, { flat: true, line: 0.1 }); r.position.set(0, y, T / 4); side.add(r); });
      rails[k] = side;
    });
    g.userData.rails = rails; setLinks(g, {});
    return g;
  },
  lamp() {
    const g = new THREE.Group();
    const base = mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.18, 8), P.rock, { flat: true, line: 0.06 }); base.position.y = 0.09; g.add(base);
    const pole = mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.35, 7), P.lampPost, { flat: true, line: 0.12 }); pole.position.y = 0.85; g.add(pole);
    const cage = new THREE.Group(); cage.position.y = 1.72; g.add(cage);
    const roof = mesh(new THREE.ConeGeometry(0.34, 0.26, 6), P.lampPost, { flat: true, line: 0.08 }); roof.position.y = 0.36; cage.add(roof);
    const floor = mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 6), P.lampPost, { flat: true }); floor.position.y = -0.22; cage.add(floor);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, b = mesh(new THREE.BoxGeometry(0.05, 0.46, 0.05), P.lampPost, { flat: true }); b.position.set(Math.cos(a) * 0.2, 0.02, Math.sin(a) * 0.2); cage.add(b); }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), new THREE.MeshBasicMaterial({ color: P.glow })); gem.scale.y = 1.5; gem.position.y = 0.03; cage.add(gem);
    const halo = glowBall(P.glow, 1.7); halo.position.y = 0.03; cage.add(halo);
    const pool = glowPool(P.glow, 3.6); pool.position.y = 0.04; g.add(pool);
    g.userData.glow = { gem, halo, pool };
    return g;
  },
  // the plaza sign (Dec 21): a plank board on two posts with a gold star, facing the camera
  plazaSign() {
    const g = new THREE.Group();
    [-0.48, 0.48].forEach(x => { const p = mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.4, 7), P.bark, { flat: true, line: 0.12 }); p.position.set(x, 0.7, 0); g.add(p); });
    const board = mesh(new THREE.BoxGeometry(1.45, 0.72, 0.1), P.wood, { flat: true, line: 0.06 }); board.position.y = 1.18; g.add(board);
    const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? 0.1 : 0.24; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, -Math.sin(a) * rr); }
    const st = mesh(new THREE.ExtrudeGeometry(star, { depth: 0.05, bevelEnabled: false }), 0xffc93d, { flat: true, line: 0.15, cast: false }); st.position.set(0, 1.18, 0.05); g.add(st);
    return g;
  },
  // the shell chest: a wooden box with Clacker's shell as its lid, hinged at the back
  chest() {
    const g = new THREE.Group();
    const box = mesh(new THREE.BoxGeometry(1.15, 0.5, 0.82), P.bench, { flat: true, line: 0.05 }); box.position.y = 0.33; g.add(box);
    [-0.32, 0.32].forEach(x => { const b = mesh(new THREE.BoxGeometry(0.11, 0.54, 0.87), P.bark, { flat: true }); b.position.set(x, 0.33, 0); g.add(b); });
    const band = mesh(new THREE.BoxGeometry(1.19, 0.08, 0.86), P.bark, { flat: true }); band.position.y = 0.15; g.add(band);
    [[-0.47, -0.31], [0.47, -0.31], [-0.47, 0.31], [0.47, 0.31]].forEach(([x, z]) => { const f = mesh(new THREE.BoxGeometry(0.17, 0.1, 0.17), P.post, { flat: true, line: 0.1 }); f.position.set(x, 0.05, z); g.add(f); });
    // little claw handles on each side
    [-1, 1].forEach(sd => {
      const h = new THREE.Group(); h.position.set(sd * 0.62, 0.36, 0); h.rotation.z = sd * -0.3; g.add(h);
      const up = mesh(new THREE.SphereGeometry(0.1, 10, 8), P.crab2, { line: 0.12 }); up.scale.set(0.7, 0.55, 1.35); up.position.set(sd * 0.04, 0.05, 0); h.add(up);
      const lo = mesh(new THREE.SphereGeometry(0.07, 8, 6), P.crab2, { line: 0.14 }); lo.scale.set(0.7, 0.5, 1.2); lo.position.set(sd * 0.03, -0.07, 0.03); h.add(lo);
    });
    const hinge = new THREE.Group(); hinge.position.set(0, 0.58, -0.42); g.add(hinge);
    const lid = new THREE.Group(); lid.position.z = 0.42; hinge.add(lid);
    const rim = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.07, 16), P.crab2, { flat: true, line: 0.06 }); rim.scale.set(1.24, 1, 0.92); lid.add(rim);
    const dome = mesh(new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), P.crab, { flat: true, line: 0.05 }); dome.scale.set(1.18, 0.6, 0.88); dome.position.y = 0.02; lid.add(dome);
    [[-0.22, 0.08, 0.075], [0.18, -0.06, 0.065], [0.3, 0.16, 0.05], [-0.04, 0.24, 0.055], [-0.33, -0.12, 0.045]].forEach(([x, z, r]) => {
      const y = 0.3 * Math.sqrt(Math.max(0, 1 - (x / 0.59) ** 2 - (z / 0.44) ** 2));
      const sp = mesh(new THREE.SphereGeometry(r, 8, 6), P.crabSpot, { cast: false }); sp.scale.y = 0.4; sp.position.set(x, y + 0.02, z); lid.add(sp);
    });
    // two eye bumps at the front, so it reads as a crab shell
    [-0.15, 0.15].forEach(x => { const b = mesh(new THREE.SphereGeometry(0.06, 8, 6), P.crab2, { line: 0.15 }); b.position.set(x, 0.08, 0.4); lid.add(b); });
    const clasp = mesh(new THREE.SphereGeometry(0.075, 10, 8), P.clasp, { line: 0.14 }); clasp.position.set(0, 0.5, 0.43); g.add(clasp);
    g.userData.lid = hinge; g.userData.open = 0;
    return g;
  },
  // the bed: a wooden frame, a pink blanket, a fat pillow and a headboard of cracked crab shell, head to the north
  bed() {
    const g = new THREE.Group();
    const frame = mesh(new THREE.BoxGeometry(1.25, 0.28, 1.78), P.bench, { flat: true, line: 0.04 }); frame.position.y = 0.32; g.add(frame);
    [[-0.54, -0.78], [0.54, -0.78], [-0.54, 0.78], [0.54, 0.78]].forEach(([x, z]) => { const l = mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), P.post, { flat: true, line: 0.1 }); l.position.set(x, 0.12, z); g.add(l); });
    const mat = mesh(new THREE.BoxGeometry(1.12, 0.2, 1.64), P.white, { flat: true, line: 0.04 }); mat.position.y = 0.55; g.add(mat);
    const blanket = mesh(new THREE.BoxGeometry(1.18, 0.12, 1.1), P.shirt, { flat: true, line: 0.05 }); blanket.position.set(0, 0.66, 0.29); g.add(blanket);
    const fold = mesh(new THREE.BoxGeometry(1.2, 0.08, 0.2), P.meat, { flat: true, line: 0.08 }); fold.position.set(0, 0.73, -0.2); g.add(fold);
    const pillow = mesh(new THREE.SphereGeometry(0.3, 12, 8), P.white, { line: 0.08 }); pillow.scale.set(1.45, 0.42, 0.8); pillow.position.set(0, 0.74, -0.55); g.add(pillow);
    const head = new THREE.Group(); head.position.set(0, 0.42, -0.86); g.add(head);
    // two halves of a cracked shell, standing up as a headboard with a little gap down the middle
    [[Math.PI / 2, 0.035], [Math.PI, -0.035]].forEach(([th, dx]) => {
      const h = mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.12, 12, 1, false, th, Math.PI / 2), P.crabSpot, { flat: true, line: 0.05 });
      h.rotation.x = Math.PI / 2; h.position.x = dx; head.add(h);
    });
    [[-0.3, 0.3, 0.07], [0.22, 0.42, 0.06], [0.36, 0.17, 0.05], [-0.14, 0.5, 0.045]].forEach(([x, y, r]) => { const sp = mesh(new THREE.SphereGeometry(r, 8, 6), P.crab, { cast: false }); sp.scale.z = 0.4; sp.position.set(x, y, 0.07); head.add(sp); });
    return g;
  },
  // the campfire: a ring of stones, crossed logs and a three-colour flame that flickers. A little spit
  // stands over it and shows what's cooking; a warm pool of light spreads wider after dark
  campfire() {
    const g = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + 0.2, st = mesh(new THREE.DodecahedronGeometry(0.17 + (i % 3) * 0.025, 0), i % 2 ? P.rock2 : P.rock, { flat: true, line: 0.1 });
      st.scale.y = 0.7; st.position.set(Math.cos(a) * 0.56, 0.1, Math.sin(a) * 0.56); st.rotation.y = i; g.add(st);
    }
    const ash = mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.06, 12), 0x6e5a74, { flat: true, cast: false }); ash.position.y = 0.04; g.add(ash);
    const logs = new THREE.Group(); g.add(logs);
    [0, 1, 2].forEach(i => {
      const lg = mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.8, 7), P.bark, { flat: true, line: 0.1 });
      lg.rotation.z = Math.PI / 2 - 0.35; lg.rotation.y = i * Math.PI * 2 / 3; lg.position.y = 0.2; logs.add(lg);
    });
    const coals = mesh(new THREE.SphereGeometry(0.22, 8, 6), 0x5a3f5e, { flat: true, cast: false }); coals.scale.y = 0.35; coals.position.y = 0.08; g.add(coals);
    const fire = new THREE.Group(); fire.position.y = 0.18; g.add(fire);
    const flames = [[0.3, 0.85, P.flame, 0], [0.21, 0.62, P.flame2, 0.06], [0.12, 0.38, 0xfff6d8, 0.1]].map(([r, h, c, y], i) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95 }));
      f.position.y = y + h / 2; f.userData.h = h; f.userData.ph = i * 1.7; fire.add(f); return f;
    });
    const side = [[-0.17, 0.08], [0.16, -0.1]].map(([x, z], i) => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 6), new THREE.MeshBasicMaterial({ color: P.flame3, transparent: true, opacity: 0.9 })); f.position.set(x, 0.21, z); f.userData.h = 0.42; f.userData.ph = 3 + i; fire.add(f); return f; });
    const halo = glowBall(P.fireGlow, 2.4); halo.position.y = 0.5; g.add(halo);
    const pool = glowPool(P.fireGlow, 4.6); pool.position.y = 0.04; g.add(pool);
    // the spit: two forked sticks and a rod; a crab chunk or a tiny kettle hangs on it while cooking
    const spit = new THREE.Group(); g.add(spit);
    [-0.62, 0.62].forEach(x => { const st = mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.25, 6), P.post, { flat: true, line: 0.14 }); st.position.set(x, 0.62, 0.05); spit.add(st); });
    const rod = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.36, 6), P.trunk, { line: 0.16 }); rod.rotation.z = Math.PI / 2; rod.position.set(0, 1.2, 0.05); spit.add(rod);
    const chunk = new THREE.Group(); chunk.position.set(0, 1.05, 0.05); spit.add(chunk);
    const cm = mesh(new THREE.SphereGeometry(0.17, 10, 8), 0, { line: 0.1, mat: new THREE.MeshToonMaterial({ color: P.meat, gradientMap: grad }) }); cm.scale.set(1.25, 0.8, 0.9); chunk.add(cm);
    [-0.07, 0.07].forEach(x => { const b = mesh(new THREE.TorusGeometry(0.15, 0.03, 5, 12), P.crab, { cast: false }); b.rotation.y = Math.PI / 2; b.position.x = x; b.scale.set(1, 0.8, 1.02); chunk.add(b); });
    const kettle = new THREE.Group(); kettle.position.set(0, 0.95, 0.05); spit.add(kettle);
    const pot = mesh(new THREE.SphereGeometry(0.2, 12, 8), P.kettle, { line: 0.08 }); pot.scale.y = 0.85; kettle.add(pot);
    const lid = mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.06, 10), P.kettle, { flat: true, line: 0.12 }); lid.position.y = 0.17; kettle.add(lid);
    const sp = mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.22, 6), P.kettle, { line: 0.14 }); sp.rotation.z = -1; sp.position.set(0.21, 0.06, 0); kettle.add(sp);
    const hd = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 4, 12, Math.PI), M(P.ink)); hd.position.y = 0.12; kettle.add(hd);
    const star = mesh(new THREE.OctahedronGeometry(0.05, 0), P.starflower, { cast: false }); star.position.set(0, 0.02, 0.19); kettle.add(star);
    // toy 12: a bog meat leg turning on the rod, and a hide hung over it to dry
    const leg = new THREE.Group(); leg.position.set(0, 1.05, 0.05); spit.add(leg);
    const lm = mesh(new THREE.SphereGeometry(0.17, 10, 8), 0, { line: 0.1, mat: new THREE.MeshToonMaterial({ color: P.rawMeat, gradientMap: grad }) }); lm.scale.set(1.2, 0.8, 0.95); leg.add(lm);
    const lb = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 6), P.fang, { line: 0.12 }); lb.rotation.z = Math.PI / 2; lb.position.x = 0.24; leg.add(lb);
    const rack = new THREE.Group(); rack.position.set(0, 1.2, 0.05); spit.add(rack);
    const hm = mesh(new THREE.BoxGeometry(0.62, 0.5, 0.035), 0, { flat: true, line: 0.06, mat: new THREE.MeshToonMaterial({ color: P.hide, gradientMap: grad }) }); hm.position.y = -0.27; rack.add(hm);
    const hp = mesh(new THREE.SphereGeometry(0.12, 8, 6), P.moss, { cast: false }); hp.scale.set(1.3, 1, 0.2); hp.position.set(0.08, -0.22, 0.02); rack.add(hp);
    chunk.visible = kettle.visible = leg.visible = rack.visible = false;
    g.userData.fire = { flames: flames.concat(side), halo, pool, fire, chunk, cm, kettle, leg, lm, rack, hm, hp, logs, coals };
    return g;
  },
  crate() {
    const g = new THREE.Group();
    const b = mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), P.bench, { flat: true, line: 0.06 }); b.position.y = 0.45; g.add(b);
    return g;
  }
};
function setLinks(obj, k) {
  const r = obj.userData.rails; if (!r) return;
  const none = !k.n && !k.s && !k.e && !k.w;
  r.n.visible = !!k.n; r.s.visible = !!k.s; r.e.visible = !!k.e || none; r.w.visible = !!k.w || none;
}
function makeLook(id, ghost) {
  const obj = (LOOKS[id] || LOOKS.crate)();
  if (ghost) obj.traverse(m => { if (m.userData.glowFx) { m.visible = false; return; } if (!m.isMesh) return; if (m.material === inkMat) m.visible = false; else m.material = ghostMat; m.castShadow = false; });
  return obj;
}

/* ---------------- rocks ---------------- */
function makeRock(isl, kind) {
  const root = new THREE.Group(); scene.add(root);
  const body = new THREE.Group(); root.add(body);
  const big = mesh(new THREE.DodecahedronGeometry(0.62, 0), P.rock, { flat: true, line: 0.05 }); big.scale.set(1, 0.72, 0.9); big.position.y = 0.3; body.add(big);
  const small = mesh(new THREE.DodecahedronGeometry(0.36, 0), P.rock2, { flat: true, line: 0.07 }); small.position.set(0.5, 0.2, 0.25); small.scale.y = 0.8; body.add(small);
  if (kind === 'crystal') {
    [[0, 0.75, 0, 0.32, 0], [0.28, 0.6, -0.12, 0.22, 0.5], [-0.25, 0.58, 0.15, 0.2, -0.5]].forEach((c, i) => {
      const m = mesh(new THREE.OctahedronGeometry(c[3], 0), i ? P.crystal2 : P.crystal, { flat: true, line: 0.08 }); m.scale.y = 1.8; m.position.set(c[0], c[1], c[2]); m.rotation.z = c[4]; body.add(m);
    });
  }
  return { kind: 'rock', root, body, isl, x: 0, z: 0, cell: null, s: L.newRock(kind), squash: 0, show: 1 };
}
// takes a tree or rock that the home island's layout put on a tile off it again (under something you built)
// a tree as a stump (felled, `timer` seconds from growing back) or as a sapling (a tree by the next sunrise)
function asStump(t, timer) { L.felled(t.s); t.s.timer = timer; t.pivot.visible = false; t.stump.visible = true; }
function asSapling(t) { t.young = true; t.sap = 1; t.grow = 1; t.pivot.visible = true; t.stump.visible = false; t.pivot.scale.setScalar(0.36); }
function asTree(t) { t.young = false; t.s.state = 'up'; t.s.hits = 0; t.s.timer = 0; t.grow = 1; t.pivot.visible = true; t.stump.visible = false; t.pivot.quaternion.identity(); t.pivot.scale.setScalar(1); }
/* What's changed in the home island's wild since its seed laid it out (felled, dug up, grown, mined), so a
   reload keeps it: otherwise a reload would grow every tree back at once (Brandon: nothing grows back
   instantly). `wildCells` is what the seed put where. */
let wildCells = [];
function wildNow(q) {
  if (q.kind === 'rock') return rocks.includes(q.obj) && q.obj.cell ? q.obj : null;
  return trees.includes(q.obj) ? q.obj : null;
}
function wildSave() {
  const tr = [], rk = [];
  wildCells.forEach(q => {
    const o = wildNow(q);
    if (q.kind === 'rock') { if (!o) rk.push({ c: q.c, r: q.r, left: 0, gone: true }); else if (o.s.left < o.s.max) rk.push({ c: q.c, r: q.r, left: o.s.left }); return; }
    const now = !o ? 'gone' : o.s.state === 'down' || o.s.state === 'falling' ? 'down' : o.young ? 'young' : 'up';
    if (now !== q.kind) tr.push(now === 'down' ? { c: q.c, r: q.r, s: now, t: Math.round((o.s.state === 'down' ? o.s.timer : C.REGROW) * 10) / 10 } : { c: q.c, r: q.r, s: now });
  });
  return tr.length || rk.length ? { trees: tr, rocks: rk } : undefined;
}
function wildLoad(w) {
  if (!w) return;
  const g = islands[0].g;
  (w.trees || []).forEach(e => {
    const q = wildCells.find(x => x.kind !== 'rock' && x.c === e.c && x.r === e.r), t = q && wildNow(q); if (!t) return;
    if (e.s === 'gone') { scene.remove(t.root); trees.splice(trees.indexOf(t), 1); L.setSolid(g, e.c, e.r, false); }
    else if (e.s === 'down') asStump(t, Math.min(C.REGROW, e.t || C.REGROW));
    else if (e.s === 'young') asSapling(t);
    else asTree(t);
  });
  (w.rocks || []).forEach(e => {
    const q = wildCells.find(x => x.kind === 'rock' && x.c === e.c && x.r === e.r), rk = q && wildNow(q); if (!rk) return;
    if (e.gone) { scene.remove(rk.root); rocks.splice(rocks.indexOf(rk), 1); L.setSolid(g, e.c, e.r, false); rk.cell = null; }
    else rk.s.left = Math.max(0, Math.min(rk.s.max, e.left | 0));
  });
}
function clearWild(c, r) {
  const g = islands[0].g, t = trees.findIndex(q => q.isl === 0 && q.wild && q.cell.c === c && q.cell.r === r), k = rocks.findIndex(q => q.isl === 0 && q.wild && q.cell && q.cell.c === c && q.cell.r === r);
  if (t >= 0) { scene.remove(trees[t].root); trees.splice(t, 1); L.setSolid(g, c, r, false); }
  if (k >= 0) { scene.remove(rocks[k].root); rocks.splice(k, 1); L.setSolid(g, c, r, false); }
}
function placeRock(rk, k) {
  const g = islands[rk.isl].g, p = L.center(g, k.c, k.r);
  if (rk.cell) L.setSolid(g, rk.cell.c, rk.cell.r, false);
  rk.cell = { c: k.c, r: k.r }; rk.x = p.x; rk.z = p.z; L.setSolid(g, k.c, k.r, true);
  rk.root.position.set(p.x, L.HEIGHT[L.groundOf(g, k.c, k.r)] || 0.65, p.z); rk.root.rotation.y = rnd() * Math.PI * 2;
  L.refillRock(rk.s); rk.show = 1; rk.root.visible = true;
}
// Pebble Rock gets a new rock layout each day (the same layout for the same day).
const pebbleRocks = [];
function layoutPebble(day) {
  const I = islands[PEBBLE], g = I.g;
  pebbleRocks.forEach(rk => { if (rk.cell) L.setSolid(g, rk.cell.c, rk.cell.r, false); rk.cell = null; rk.root.visible = false; });
  const spots = L.rockSpots(g, day, C.PEBBLE_ROCKS, C.PEBBLE_PINK, g.marks.D);
  spots.forEach(sp => {
    let rk = pebbleRocks.find(q => !q.cell && q.s.kind === sp.kind);
    if (!rk) { rk = makeRock(PEBBLE, sp.kind); pebbleRocks.push(rk); rocks.push(rk); }
    placeRock(rk, sp);
  });
}

/* ---------------- toy 13: creatures ----------------
   Every creature comes from L.CREATURES (the logic script): one entry each. This is the one runtime they share:
   spawning (how many are out by day and night, popping in away from you), roaming their patch, noticing you,
   chasing, hurting you, getting bonked, poofing and dropping things, their speech bubble, and the bestiary count.
   What differs is a look builder per kind (MOB_LOOK) and a brain per way of moving (BRAIN): Clacker scuttles
   sideways and pinches; Bogdog revs, dashes, bites and pants. A new creature is one entry plus its look (and a
   brain, if none of these fit). `crabs` and `bogs` are the same objects as `mobs`, by kind. */
const mobs = [], MOB_LIST = {};
L.CREATURE_IDS.forEach(id => { MOB_LIST[L.CREATURES[id].kind] = []; });
const crabs = MOB_LIST.crab, bogs = MOB_LIST.bog;
let crabPause = false;               // tests only: every creature holds still
const mobOff = {}, mobRand = {};     // tests: mobOff.bog hides every Bogdog; mobRand.crab picks the drops
const CRAB = L.CREATURES.crab.move, BOG = L.CREATURES.bog.move;
const mobKey = (c, r) => c + ',' + r;

/* ---- looks ---- */
// Clacker the beach crab: a round coral shell, eyes on stalks, six legs and two big claws
function lookCrab(root) {
  const body = new THREE.Group(); body.scale.setScalar(1.15); root.add(body);
  const shell = mesh(new THREE.SphereGeometry(0.34, 16, 10), P.crab, { line: 0.06 }); shell.scale.set(1.25, 0.62, 0.95); shell.position.y = 0.3; body.add(shell);
  const belly = mesh(new THREE.SphereGeometry(0.3, 12, 8), P.crabBelly, { cast: false }); belly.scale.set(1.18, 0.42, 0.85); belly.position.y = 0.22; body.add(belly);
  [[-0.14, 0.05], [0.12, -0.07], [0.2, 0.12], [-0.02, -0.16]].forEach(([x, z]) => { const sp = mesh(new THREE.SphereGeometry(0.045, 8, 6), P.crabSpot, { cast: false }); sp.scale.y = 0.45; sp.position.set(x, 0.5, z); body.add(sp); });
  const eyes = [];
  [-0.11, 0.11].forEach(x => {
    const st = new THREE.Group(); st.position.set(x, 0.44, 0.17); body.add(st);
    const stalk = mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.17, 6), P.crab2, { line: 0.15 }); stalk.position.y = 0.08; st.add(stalk);
    const ball = mesh(new THREE.SphereGeometry(0.07, 10, 8), P.white, { line: 0.1 }); ball.position.y = 0.19; st.add(ball);
    const pup = mesh(new THREE.SphereGeometry(0.034, 8, 6), P.eye, { cast: false }); pup.position.set(0, 0.2, 0.05); st.add(pup);
    eyes.push(st);
  });
  [-0.17, 0.17].forEach(x => { const ck = mesh(new THREE.SphereGeometry(0.04, 8, 6), P.cheeks, { cast: false }); ck.scale.set(1, 0.6, 0.4); ck.position.set(x, 0.3, 0.31); body.add(ck); });
  const legs = [];
  [-1, 1].forEach(sd => [-0.13, 0, 0.13].forEach((z, i) => {
    const pv = new THREE.Group(); pv.position.set(sd * 0.34, 0.24, z); body.add(pv);
    const lg = mesh(new THREE.CylinderGeometry(0.028, 0.018, 0.3, 5), P.crab2, { line: 0.14 }); lg.position.set(sd * 0.11, -0.08, 0); lg.rotation.z = sd * 1.05; pv.add(lg);
    legs.push({ pv, sd, ph: i * 2.1 + (sd > 0 ? 1 : 0) });
  }));
  const claws = [-1, 1].map(sd => {
    const pv = new THREE.Group(); pv.position.set(sd * 0.3, 0.3, 0.2); body.add(pv);
    const arm = mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.2, 6), P.crab2, { line: 0.12 }); arm.rotation.x = Math.PI / 2; arm.position.z = 0.08; pv.add(arm);
    const hand = new THREE.Group(); hand.position.set(sd * 0.03, 0.02, 0.2); pv.add(hand);
    const top = mesh(new THREE.SphereGeometry(0.11, 12, 8), P.crab, { line: 0.08 }); top.scale.set(0.9, 0.62, 1.4); top.position.set(0, 0.03, 0.06); hand.add(top);
    const jaw = new THREE.Group(); jaw.position.set(0, -0.03, 0); hand.add(jaw);
    const lo = mesh(new THREE.SphereGeometry(0.07, 10, 6), P.crab2, { line: 0.1 }); lo.scale.set(0.85, 0.5, 1.4); lo.position.set(0, -0.02, 0.08); jaw.add(lo);
    return { pv, hand, jaw, sd };
  });
  return { body, eyes, legs, claws };
}
// Bogdog: a round, chubby swamp wolf on stubby legs, muddy brown with a mossy back (he napped in the bog), an
// underbite with one big fang poking up (his rare drop) and eyes that glow yellow at night. Toon shapes like the owl.
const bogEyeOff = new THREE.Color(P.white), bogEyeOn = new THREE.Color(P.bogEye);
function lookBog(root) {
  const body = new THREE.Group(); root.add(body);
  const S = (r, c, sx, sy, sz, o) => { const m = mesh(new THREE.SphereGeometry(r, 14, 10), c, o || { line: 0.06 }); m.scale.set(sx, sy, sz); return m; };
  const torso = S(0.42, P.bog, 1.02, 0.84, 1.16); torso.position.y = 0.46; body.add(torso);
  const belly = S(0.34, P.bogBelly, 0.86, 0.62, 0.96, { cast: false }); belly.position.set(0, 0.36, 0.08); body.add(belly);
  // the mossy back: a cap of moss over the top, with tufts and a little sprout, like he napped in the bog
  const moss = mesh(new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), P.moss, { line: 0.05 }); moss.scale.set(0.98, 0.84, 1.1); moss.position.y = 0.5; moss.rotation.x = -0.12; body.add(moss);
  [[-0.17, 0.83, -0.08, 0.09], [0.15, 0.82, 0.05, 0.08], [0.02, 0.86, -0.25, 0.07], [-0.05, 0.84, 0.16, 0.06]].forEach(([x, y, z, r]) => { const t = S(r, P.moss2, 1, 0.55, 1, { cast: false }); t.position.set(x, y, z); body.add(t); });
  const sprout = new THREE.Group(); sprout.position.set(0.06, 0.86, -0.1); body.add(sprout);
  const stem = mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 5), P.moss2, { cast: false }); stem.position.y = 0.07; sprout.add(stem);
  [-1, 1].forEach(sd => { const lf = S(0.055, P.leaf, 1.5, 0.35, 0.8, { line: 0.12, cast: false }); lf.position.set(sd * 0.06, 0.15, 0); lf.rotation.z = -sd * 0.5; sprout.add(lf); });
  // mud splotches
  [[-0.38, 0.38, 0.12, 0.07], [0.37, 0.42, -0.15, 0.08], [0.3, 0.3, 0.3, 0.05], [-0.25, 0.25, -0.35, 0.06]].forEach(([x, y, z, r]) => { const m = S(r, P.bog2, 0.5, 1, 1, { cast: false }); m.position.set(x, y, z); m.lookAt(0, y, 0); body.add(m); });
  // the head, low and forward, with an underbite
  const head = new THREE.Group(); head.position.set(0, 0.6, 0.44); body.add(head);
  const skull = S(0.3, P.bog, 1.12, 0.94, 1); head.add(skull);
  const mossHat = mesh(new THREE.SphereGeometry(0.3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3.2), P.moss, { line: 0.06, cast: false }); mossHat.scale.set(1.14, 0.9, 1.02); mossHat.position.y = 0.02; mossHat.rotation.x = -0.35; head.add(mossHat);
  const snout = S(0.16, P.bogBelly, 1.25, 0.78, 1.1); snout.position.set(0, -0.06, 0.25); head.add(snout);
  const nose = S(0.065, P.ink, 1.3, 0.85, 1, { line: 0.15, cast: false }); nose.position.set(0, 0.02, 0.41); head.add(nose);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.13, 0.1); head.add(jaw);
  const chin = S(0.15, P.bog2, 1.3, 0.62, 1.25); chin.position.set(0, -0.04, 0.2); jaw.add(chin); // juts past the snout: the underbite
  const fang = mesh(new THREE.ConeGeometry(0.045, 0.17, 7), P.fang, { line: 0.12 }); fang.position.set(0.08, 0.08, 0.31); fang.rotation.set(0.15, 0, -0.18); jaw.add(fang);
  const nub = mesh(new THREE.ConeGeometry(0.022, 0.06, 5), P.fang, { line: 0.15, cast: false }); nub.position.set(-0.08, 0.04, 0.32); jaw.add(nub);
  // grumpy eyes: half shut under heavy lids, thick brows in a V. At night the whites glow yellow
  const eyeMat = new THREE.MeshBasicMaterial({ color: P.white }), eyes = [], glows = [];
  [-1, 1].forEach(sd => {
    const e = new THREE.Group(); e.position.set(sd * 0.13, 0.07, 0.24); head.add(e);
    const ball = mesh(new THREE.SphereGeometry(0.068, 10, 8), 0, { line: 0.12, mat: eyeMat, cast: false }); e.add(ball);
    const pup = mesh(new THREE.SphereGeometry(0.032, 8, 6), P.eye, { cast: false }); pup.position.set(-sd * 0.008, -0.012, 0.055); e.add(pup);
    const lid = mesh(new THREE.SphereGeometry(0.075, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), P.bog, { line: 0.1, cast: false }); lid.rotation.x = 0.55; e.add(lid);
    const brow = mesh(new THREE.BoxGeometry(0.15, 0.04, 0.05), P.ink, { cast: false }); brow.position.set(sd * 0.01, 0.085, 0.04); brow.rotation.z = sd * 0.42; e.add(brow);
    const gl = glowBall(P.bogEye, 0.34); gl.position.set(0, 0, 0.05); e.add(gl); glows.push(gl);
    eyes.push({ e, lid, brow, sd });
  });
  // ears: one stands up, one flops over (he can't be bothered)
  const ears = [-1, 1].map(sd => {
    const pv = new THREE.Group(); pv.position.set(sd * 0.17, 0.2, -0.04); head.add(pv);
    const ear = mesh(new THREE.ConeGeometry(0.09, 0.22, 6), P.bog, { line: 0.1 }); ear.position.y = 0.09; pv.add(ear);
    const inner = mesh(new THREE.ConeGeometry(0.05, 0.13, 5), P.cheeks, { cast: false }); inner.position.set(0, 0.07, 0.035); pv.add(inner);
    pv.rotation.z = sd > 0 ? -1.25 : 0.32; return { pv, sd };
  });
  // four stubby legs: he scurries
  const legs = [];
  [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], i) => {
    const pv = new THREE.Group(); pv.position.set(sx * 0.22, 0.2, sz * 0.24); body.add(pv);
    const lg = mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.16, 7), P.bog2, { line: 0.1 }); lg.position.y = -0.07; pv.add(lg);
    const paw = S(0.09, P.bog2, 1.1, 0.6, 1.25, { line: 0.1 }); paw.position.set(0, -0.15, 0.03); pv.add(paw);
    legs.push({ pv, ph: i === 0 || i === 3 ? 0 : Math.PI });
  });
  const tail = new THREE.Group(); tail.position.set(0, 0.55, -0.46); body.add(tail);
  const tl = S(0.1, P.bog, 0.85, 0.85, 1.5); tl.position.z = -0.08; tl.rotation.x = 0.5; tail.add(tl);
  const tip = S(0.07, P.moss, 1, 1, 1, { line: 0.12, cast: false }); tip.position.set(0, 0.06, -0.18); tail.add(tip);
  return { body, head, jaw, eyes, glows, eyeMat, ears, legs, tail };
}
const MOB_LOOK = { crab: lookCrab, bog: lookBog };   // by def.model (or def.kind): a new creature can borrow a look
const MOB_POSE = { crab: (m, dt, tt) => poseCrab(m, dt, tt, true), bog: (m, dt, tt) => poseBog(m, dt, tt, 0, true) }; // its calm pose, for the bestiary
const lookOf = def => def.model || def.kind;

function makeMob(def, isl) {
  const root = new THREE.Group(); scene.add(root); root.visible = false;
  const m = Object.assign({ kind: def.kind, def, root, isl, x: 0, z: 0, s: L.newMob(def), yaw: 0, mood: 'calm', goal: null,
    rest: 1 + Math.random() * 2, moving: 0, squash: 0, stun: 0, cool: 0, wind: 0, kb: null, grow: 1, on: false, out: 0,
    sayT: 0, said: '', metHere: false }, MOB_LOOK[lookOf(def)](root));
  BRAIN[def.brain].init(m);
  mobs.push(m); MOB_LIST[def.kind].push(m);
  return m;
}
function setupMobs() {
  L.CREATURE_IDS.forEach(id => {
    const def = L.CREATURES[id], I = islands[def.island];
    let zone = L.mobTiles(def, I.g);
    if (def.zone.onFoot) zone = zone.filter(k => I.onFoot(k.c, k.r)); // never across the river
    I[def.kind + 'Zone'] = zone; I[def.kind + 'Set'] = new Set(zone.map(k => mobKey(k.c, k.r)));
    const most = Math.max(...[def.count.day, def.count.night].map(n => typeof n === 'number' ? n : n[1]));
    const list = [];
    for (let i = 0; i < most; i++) list.push(makeMob(def, def.island));
    if (def.spawn.spread) { // the first ones start spread out round the island
      const n = L.mobCount(def, clock.day, L.isNight(clock));
      const ring = zone.slice().sort((a, b) => Math.atan2(a.r - I.g.h / 2, a.c - I.g.w / 2) - Math.atan2(b.r - I.g.h / 2, b.c - I.g.w / 2));
      for (let i = 0; i < n && ring.length; i++) {
        let k = ring[Math.floor((i + 0.5) / n * ring.length)];
        for (let j = 0; j < ring.length && L.isSolid(I.g, k.c, k.r); j++) k = ring[(ring.indexOf(k) + 1) % ring.length];
        putMob(list[i], k, false);
      }
    }
  });
}
// an open tile on its patch, away from you and from others of its kind
function mobSpot(m, awayFrom) {
  const I = islands[m.isl], sp = m.def.spawn, zone = I[m.kind + 'Zone'];
  const open = zone.filter(k => !L.isSolid(I.g, k.c, k.r) && !placedAt(m.isl, k.c, k.r));
  if (!awayFrom) return open[Math.floor(Math.random() * open.length)];
  const ok = k => { const p = L.center(I.g, k.c, k.r); return Math.hypot(p.x - awayFrom.x, p.z - awayFrom.z) > sp.away * T && !MOB_LIST[m.kind].some(o => o !== m && o.on && o.s.hp > 0 && o.root.visible && Math.hypot(o.x - p.x, o.z - p.z) < sp.apart * T); };
  const far = open.filter(ok), list = far.length ? far : open;
  return list[Math.floor(Math.random() * list.length)];
}
// pop: it grows in (and, for a 'puff' creature, comes out of a puff of mud) rather than just being there
function putMob(m, k, pop) {
  const g = islands[m.isl].g, p = L.center(g, k.c, k.r), j = m.def.spawn.jitter || 0;
  m.x = p.x + (Math.random() - 0.5) * j; m.z = p.z + (Math.random() - 0.5) * j; m.yaw = Math.random() * Math.PI * 2;
  m.mood = 'calm'; m.goal = null; m.kb = null; m.wind = 0; m.stun = 0; m.on = true; m.out = 0; m.metHere = false;
  BRAIN[m.def.brain].reset(m);
  m.root.visible = true; m.grow = pop ? 0 : 1;
  m.root.position.set(m.x, L.heightAt(g, m.x, m.z) || 0.5, m.z);
  if (pop && m.def.spawn.pop === 'puff' && actor.isl === m.isl) for (let i = 0; i < 6; i++) spawn('puff', m.x + (Math.random() - 0.5), L.HEIGHT.stone + 0.2, m.z + (Math.random() - 0.5), (Math.random() - 0.5) * 0.6, 0.7, (Math.random() - 0.5) * 0.6, 0.8);
}
// it goes home (shrinks into a puff): at sunrise, for the night ones
function mobLeave(m) { m.out = 0.001; m.mood = 'calm'; BRAIN[m.def.brain].reset(m); }

/* ---- moving about its patch ---- */
const inMobZone = (m, x, z) => { const I = islands[m.isl], k = L.cellAt(I.g, x, z); return I[m.kind + 'Set'].has(mobKey(k.c, k.r)) && !L.isSolid(I.g, k.c, k.r); };
// step toward (x,z), but never off its patch
function mobMove(m, vx, vz, dt) {
  const g = islands[m.isl].g, mv = L.move(g, m.x, m.z, m.x + vx * dt, m.z + vz * dt, m.def.move.R);
  if (inMobZone(m, mv[0], mv[1])) { m.x = mv[0]; m.z = mv[1]; return true; }
  if (inMobZone(m, mv[0], m.z)) { m.x = mv[0]; return true; }
  if (inMobZone(m, m.x, mv[1])) { m.z = mv[1]; return true; }
  return false;
}
// when the straight line is blocked (a rock, the edge of its patch): the next tile on the shortest way toward (x,z)
function mobStep(m, x, z) {
  const I = islands[m.isl], g = I.g, zone = I[m.kind + 'Zone'], set = I[m.kind + 'Set'], from = L.cellAt(g, m.x, m.z), to = L.cellAt(g, x, z);
  const ok = k => set.has(mobKey(k.c, k.r)) && !L.isSolid(g, k.c, k.r);
  let goal = null, best = 1e9;
  for (const k of zone) { if (!ok(k)) continue; const d = Math.abs(k.c - to.c) + Math.abs(k.r - to.r); if (d < best) { best = d; goal = k; } }
  if (!goal || (goal.c === from.c && goal.r === from.r)) return null;
  const prev = new Map([[mobKey(from.c, from.r), null]]), q = [from];
  while (q.length) {
    const k = q.shift();
    if (k.c === goal.c && k.r === goal.r) {
      let at = k, back = prev.get(mobKey(at.c, at.r));
      while (back && !(back.c === from.c && back.r === from.r)) { at = back; back = prev.get(mobKey(at.c, at.r)); }
      return L.center(g, at.c, at.r);
    }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { c: k.c + dc, r: k.r + dr }, key = mobKey(n.c, n.r);
      if (prev.has(key) || !ok(n)) continue; prev.set(key, k); q.push(n);
    }
  }
  return null;
}
function mobToward(m, x, z, speed, dt) {
  const dx = x - m.x, dz = z - m.z, d = Math.hypot(dx, dz) || 1;
  if (mobMove(m, dx / d * speed, dz / d * speed, dt)) return true;
  const n = mobStep(m, x, z); if (!n) return false;
  const nx = n.x - m.x, nz = n.z - m.z, nd = Math.hypot(nx, nz) || 1;
  return mobMove(m, nx / nd * speed, nz / nd * speed, dt);
}
// somewhere close by on its patch to amble to
function mobWander(m) {
  const I = islands[m.isl], here = L.cellAt(I.g, m.x, m.z);
  const near = I[m.kind + 'Zone'].filter(k => Math.abs(k.c - here.c) + Math.abs(k.r - here.r) <= 3 && !L.isSolid(I.g, k.c, k.r) && !(k.c === here.c && k.r === here.r));
  if (!near.length) return null;
  const k = near[Math.floor(Math.random() * near.length)], p = L.center(I.g, k.c, k.r);
  return { x: p.x + (Math.random() - 0.5) * T * 0.6, z: p.z + (Math.random() - 0.5) * T * 0.6 };
}
// a calm amble: rest a moment, pick a spot nearby, walk there. Returns 1 while walking. sideways: crabs
function mobAmble(m, dt, sideways, turn) {
  if (m.rest > 0) { m.rest -= dt; return 0; }
  if (!m.goal) m.goal = mobWander(m);
  const gx = m.goal ? m.goal.x - m.x : 0, gz = m.goal ? m.goal.z - m.z : 0, gd = Math.hypot(gx, gz), W = m.def.move.WALK;
  if (!m.goal || gd < 0.15 || !mobMove(m, gx / gd * W, gz / gd * W, dt)) { m.goal = null; m.rest = sideways ? 1 + Math.random() * 2.5 : 1.5 + Math.random() * 3; return 0; }
  m.yaw = L.angTo(m.yaw, Math.atan2(gx, gz) + (sideways ? Math.PI / 2 : 0), dt * turn);
  return 1;
}

/* ---- speech: one bubble for all of them. The newest line wins; it follows whoever said it (even after a poof) ---- */
let sayBy = null, sayBubT = 0, sayAt = new THREE.Vector3();
function mobLine(m, kind, force) {
  if (!m.def.says) return;
  if (!force && (m.sayT > 0 || sayBubT > 1.2)) return;
  m.said = L.mobSay(m.def, kind); m.sayT = 2.6;
  const el = document.getElementById('bogsay'); el.textContent = m.said; el.classList.add('on'); sayBy = m; sayBubT = kind === 'down' ? 2.6 : 2.1;
  sayAt.set(m.x, m.root.position.y + 1.35, m.z);
}
const bogLine = mobLine;
function stepMobSay(dt) {
  if (sayBubT <= 0) return;
  sayBubT -= dt;
  const el = document.getElementById('bogsay');
  if (sayBubT <= 0 || !sayBy || sayBy.isl !== actor.isl || voyage) { sayBubT = 0; el.classList.remove('on'); return; }
  if (sayBy.root.visible) sayAt.set(sayBy.x, sayBy.root.position.y + 1.35, sayBy.z);
  const [x, y] = screenOf(sayAt); el.style.left = x + 'px'; el.style.top = y + 'px';
}

/* ---- hurting you, being bonked, poofing ---- */
let hitRand = Math.random; // tests pin it
// toy 14: a hit is in half hearts. The creature list says how hard (sometimes a big one); armor takes some off.
function hurtYou(m, dx, dz, d) {
  const h = m.def.hurts;
  if (h.always) { Sfx[h.always](); m.chomp = 0.35; }
  if (health.hp <= 0 || health.safe > 0) return; // just hit: a moment's grace before the next one counts
  const naked = L.hitHearts(m.def, hitRand()), big = naked > h.hearts, ar = L.armorHit(kit, naked);
  const res = L.hurt(health, ar.n);
  lastHit = { naked, n: ar.n, blocked: ar.blocked, big };
  h.sfx.forEach(s => Sfx[s]()); buzz(h.buzz); shake = Math.min(1, shake + h.shake * (big ? 1.4 : 1));
  if (ar.blocked) { Sfx.clink(0.6); armorPuff(); }
  actor.kb = { vx: dx / d * h.kb, vz: dz / d * h.kb, t: 0.25 };
  m.squash = 0.6; hurtFlash = 1;
  if (h.line) mobLine(m, h.line, true);
  if (h.ouch || big) popText(big && h.big.pop ? h.big.pop : 'Ouch!', new THREE.Vector3(actor.pos.x, actor.pos.y + 1.8, actor.pos.z), false);
  renderHearts(health.hp); shakeEl(heartsEl);
  if (ar.id) armorNews(ar);
  if (res === 'ko') { faint(); return; }
  BRAIN[m.def.brain].hurtTip(m);
}
let lastHit = null;
// what your armor just did: wearing down, cracking
function armorNews(ar) {
  renderArmor();
  const nm = L.nameOf(ar.id);
  if (ar.broke) { Sfx.crack ? Sfx.crack() : Sfx.nope(); tellAgain('armorBroke', 'Your ' + nm.toLowerCase() + ' cracked! It blocks nothing until you fix it at the workbench with ' + C.SHELL_FIX + ' cracked shells', 5.5); return; }
  if (ar.low) { tellAgain('armorLow', 'Your ' + nm.toLowerCase() + ' is wearing thin: ' + ar.left + ' hits left. ' + C.SHELL_FIX + ' cracked shells fix it at the workbench', 5); return; }
  if (ar.blocked) tellOnce('armorTip', 'Your ' + nm.toLowerCase() + ' took ' + L.heartsText(ar.blocked) + ' off that! It wears down a little with every hit', 4.5);
}
// a few shell chips fly off you when armor blocks
function armorPuff() { for (let i = 0; i < 5; i++) spawn('chip', actor.pos.x + (Math.random() - 0.5) * 0.5, actor.pos.y + 0.8, actor.pos.z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 2.4, 2 + Math.random() * 1.5, (Math.random() - 0.5) * 2.4, 0.6, P.crab); }
const pinch = hurtYou, biteYou = hurtYou;
function bonkMob(m) {
  const def = m.def, b = def.bonk, dmg = L.weaponDmg(kit), res = L.hitMob(def, m.s, dmg);
  if (res === 'none') { L.cancelQueue(swing); return; }
  const dx = m.x - actor.pos.x, dz = m.z - actor.pos.z, d = Math.hypot(dx, dz) || 1, p = hitPoint(m);
  const done = Math.min(def.hp, def.hp - m.s.hp), prog = L.hitProg(done, def.hp);
  Sfx.bonk(dmg > 1, prog); if (b.sfx) Sfx[b.sfx](prog); buzz(dmg > 1 ? [20, 20, 20] : 18);
  showPips(m, done, def.hp, res === 'down'); shake = Math.min(1, shake + (dmg > 1 ? 0.35 : 0.25));
  m.squash = 1; m.stun = b.stun; m.wind = 0; m.cool = Math.max(m.cool, b.cool); m.kb = { vx: dx / d * b.kb, vz: dz / d * b.kb, t: 0.18 };
  BRAIN[def.brain].bonked(m);
  meetMob(m);
  for (let i = 0; i < 5 * dmg; i++) spawn('star', p.x, p.y + 0.2, p.z, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.5);
  if (res === 'down') { popText('Bonk!', new THREE.Vector3(m.x, m.root.position.y + 1.2, m.z), true); L.cancelQueue(swing); mobGone(m); }
}
const bonkCrab = bonkMob, bonkBog = bonkMob;
function mobGone(m) {
  const def = m.def, y = m.root.position.y, sp = def.bonk.spread;
  Sfx.poof(); buzz([12, 30, 20]);
  for (let i = 0; i < def.bonk.puffs; i++) spawn('puff', m.x + (Math.random() - 0.5) * sp, y + 0.3, m.z + (Math.random() - 0.5) * sp, (Math.random() - 0.5), 0.8, (Math.random() - 0.5), 0.8);
  mobLine(m, 'down', true);
  m.root.visible = false; m.kb = null; m.mood = 'calm'; BRAIN[def.brain].reset(m);
  const dx = actor.pos.x - m.x, dz = actor.pos.z - m.z, base = Math.atan2(dz, dx);
  L.mobDrops(def, mobRand[def.kind] || Math.random).forEach((dr, i, all) => {
    const a = base + (i - (all.length - 1) / 2) * 0.7 + (Math.random() - 0.5) * 0.3, v = 1.4 + Math.random() * 0.6;
    for (let n = 0; n < dr.n; n++) spawnDrop(dr.id, m.x, y + 0.5, m.z, Math.cos(a) * v, 4.2 + Math.random(), Math.sin(a) * v, m.isl);
  });
  tellOnce(def.downTip.id, def.downTip.text, def.downTip.secs);
  quest(def.ev);
  L.dexBonk(dex, def.kind); showMenuDot();
}
// the bestiary: each one you come close to counts as met (once per one; a new one after a poof counts again)
function meetMob(m) {
  if (m.metHere) return;
  m.metHere = true; L.dexMeet(dex, m.kind); showMenuDot();
}

/* ---- out and about: how many by day and night, coming and going, then each one's brain ---- */
function mobWant(def) { return mobOff[def.kind] ? 0 : L.mobCount(def, clock.day, L.isNight(clock)); }
const bogWant = () => mobWant(L.CREATURES.bog);
function stepMobs(dt, tt) {
  const nk = 1 - skyNow.day;
  if (surfThen && !mobs.some(m => m.surf)) { const f = surfThen; surfThen = null; f(); }
  L.CREATURE_IDS.forEach(id => {
    const def = L.CREATURES[id], br = BRAIN[def.brain], want = mobWant(def);
    MOB_LIST[def.kind].forEach((m, i) => {
      const here = actor.isl === m.isl && !voyage;
      m.sayT = Math.max(0, m.sayT - dt);
      if (m.s.hp <= 0) { if (L.tickMobBack(def, m.s, dt)) m.on = false; return; } // beaten: a new one turns up a while later
      if (mobOff[def.kind] || heldBack(def)) { m.root.visible = false; m.on = false; m.surf = null; return; }
      if (m.surf) { stepSurf(m, dt); return; }
      if (!m.on) { // not out yet: come out when the day (or the night) wants one more, away from you
        if (i < want) { const k = mobSpot(m, here || def.spawn.awayAlways ? actor.pos : null); if (k) putMob(m, k, def.spawn.pop === 'grow' || here); }
        return;
      }
      if (i >= want && !m.out && m.mood === 'calm') mobLeave(m); // sunrise: the night ones slink home
      if (m.out) {
        m.out += dt * 2.5;
        if (m.out >= 1) { m.on = false; m.root.visible = false; if (here) for (let k = 0; k < 5; k++) spawn('puff', m.x + (Math.random() - 0.5), m.root.position.y + 0.2, m.z + (Math.random() - 0.5), 0, 0.7, 0, 0.7); return; }
      }
      br.step(m, dt, tt, here, nk);
      if (here && m.root.visible && !m.metHere && !m.out && (actor.mode === 'walk' || actor.mode === 'ride') && !introBusy()
        && Math.hypot(actor.pos.x - m.x, actor.pos.z - m.z) < C.MEET_TILES * T) meetMob(m);
    });
  });
}

/* ---- held back until the opening's done, then up out of the surf (creature data: spawn.afterIntro) ----
   No crabs while you're still getting your axe on and chopping your first tree (Brandon, Dec 21: you could fill
   your bar with crab drops before your guide hands you anything). Once the opening ends, the first few scuttle up
   out of the sea near you, one after another, and your guide says a word about them. */
const heldBack = def => !!def.spawn.afterIntro && intro.step !== 'done';
let surfThen = null; // what happens once the last one is up the beach (your guide's line)
function surfIn(kind) {
  const def = L.CREATURES[kind], I = home(), g = I.g, want = mobWant(def);
  const seaBy = k => [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dc, dr]) => { const p = L.center(g, k.c + dc, k.r + dr); return !L.groundAt(g, p.x, p.z); });
  const from = actor.pos, d = k => { const p = L.center(g, k.c, k.r); return Math.hypot(p.x - from.x, p.z - from.z) / T; };
  const shore = I[kind + 'Zone'].filter(k => !L.isSolid(g, k.c, k.r) && !placedAt(0, k.c, k.r) && seaBy(k))
    .sort((a, b) => Math.abs(d(a) - 5) - Math.abs(d(b) - 5)); // about five tiles off: close enough to see, not on top of you
  const used = [];
  MOB_LIST[kind].filter(m => m.isl === 0).slice(0, want).forEach((m, i) => {
    const k = shore.find(q => used.every(u => Math.hypot(u.c - q.c, u.r - q.r) >= def.spawn.apart)); if (!k) return;
    used.push(k); putMob(m, k, false);
    const [dc, dr] = seaBy(k);
    m.surf = { fx: m.x + dc * C.SURF_OUT * T, fz: m.z + dr * C.SURF_OUT * T, tx: m.x, tz: m.z, t: -i * C.SURF_GAP };
    m.yaw = Math.atan2(-dc, -dr); m.root.visible = false;
  });
  return used.length;
}
function stepSurf(m, dt) {
  const s = m.surf, was = s.t; s.t += dt;
  if (s.t < 0) { m.root.visible = false; return; }
  const g = islands[m.isl].g, u = Math.min(1, s.t / C.SURF_TIME), e = 1 - (1 - u) * (1 - u);
  if (was < 0) { // out of the water: a splash
    Sfx.splash(); for (let i = 0; i < 6; i++) spawn('puff', s.fx + (Math.random() - 0.5) * 0.6, 0.15, s.fz + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.2, 1.4 + Math.random(), (Math.random() - 0.5) * 1.2, 0.5);
  }
  m.x = s.fx + (s.tx - s.fx) * e; m.z = s.fz + (s.tz - s.fz) * e; m.grow = 1;
  const ground = L.heightAt(g, s.tx, s.tz) || 0.5;
  m.root.visible = true; m.root.position.set(m.x, -0.35 + (ground + 0.35) * Math.min(1, e * 1.25), m.z);
  m.root.rotation.y = m.yaw + Math.sin(s.t * 18) * 0.12; // a little sideways wiggle as it scuttles
  if (u >= 1) { m.surf = null; m.root.position.y = ground; }
}

/* ---- brains ---- */
const BRAIN = {};
/* scuttle (Clacker): sideways along the beach. At `warn` tiles it raises its claws and clacks; within `angry` it
   comes at you and pinches, which bumps you back and takes a heart. It wanders even while you're away. */
BRAIN.scuttle = {
  init(m) { Object.assign(m, { cell: null, step: 0, clackT: 0, clackEvery: 0, raise: 0 }); },
  reset(m) { },
  bonked(m) { },
  hurtTip(m) {
    if (!tellOnce('pinch', 'Ouch! A pinch takes ' + L.hitsText(m.def) + ' hearts. Bonk back, or walk away and your hearts come back', 5) && health.hp <= 2)
      tellOnce('low', 'Low on hearts! Step away from the beach for a bit and they come back', 4);
  },
  step(cr, dt, tt) {
    const I = islands[cr.isl], g = I.g, MV = cr.def.move;
    if (crabPause) return; // tests only: crabs hold still
    cr.grow = Math.min(1, (cr.grow || 0) + dt * 2.5);
    { const k = L.cellAt(g, cr.x, cr.z); if (L.isSolid(g, k.c, k.r)) { const n = mobSpot(cr, null); if (n) putMob(cr, n, true); } } // something got built on it
    const awake = !crabPause && !menuOpen && !koOn() && !talkOn() && intro.step !== 'wake' && actor.isl === cr.isl && actor.mode === 'walk';
    const dx = actor.pos.x - cr.x, dz = actor.pos.z - cr.z, dist = Math.hypot(dx, dz) || 0.01;
    const was = cr.mood;
    cr.mood = awake ? L.mobMood(cr.def, dist / T) : 'calm';
    cr.cool = Math.max(0, cr.cool - dt); cr.clackT += dt;
    let mv = 0;
    if (cr.kb) { mobMove(cr, cr.kb.vx, cr.kb.vz, dt); cr.kb.t -= dt; if (cr.kb.t <= 0) cr.kb = null; }
    if (cr.stun > 0) { cr.stun -= dt; cr.wind = 0; }
    else if (cr.mood === 'calm') { cr.wind = 0; mv = mobAmble(cr, dt, true, 6); } // crabs walk sideways
    else {
      cr.goal = null; cr.rest = 0.6;
      cr.yaw = L.angTo(cr.yaw, Math.atan2(dx, dz), dt * 10);
      if (was === 'calm') { popText('!', new THREE.Vector3(cr.x, cr.root.position.y + 1.1, cr.z), true); cr.clackEvery = 0; }
      if (cr.mood === 'warn') {
        tellOnce('crab', 'A crab! It clacks when you come close and pinches if you get closer. ' + (touchy ? 'Tap' : 'Press Space') + ' to bonk it', 5);
        cr.wind = 0;
      } else { // angry: scuttle in and pinch
        if (dist > MV.CLOSE && cr.wind <= 0 && mobToward(cr, actor.pos.x, actor.pos.z, MV.CHASE, dt)) mv = 1;
        if (cr.wind > 0) {
          cr.wind -= dt;
          if (cr.wind <= 0) { cr.cool = MV.COOL; if (dist < MV.PINCH) hurtYou(cr, dx, dz, dist); }
        } else if (cr.cool <= 0 && dist < MV.PINCH) { cr.wind = MV.WIND; Sfx.clack(1.2); cr.clackT = 0; }
      }
      cr.clackEvery -= dt;
      if (cr.clackEvery <= 0 && cr.wind <= 0) { Sfx.clack(cr.mood === 'angry' ? 1 : 0.7); cr.clackT = 0; cr.clackEvery = cr.mood === 'angry' ? 0.5 : 0.8; }
    }
    cr.moving += (mv - cr.moving) * Math.min(1, dt * 10);
    poseCrab(cr, dt, tt);
  }
};
function poseCrab(cr, dt, tt, show) {
  const g = islands[cr.isl].g;
  const up = cr.mood === 'calm' ? 0 : cr.wind > 0 ? 1.4 : 1;
  cr.raise += (up - cr.raise) * Math.min(1, dt * 10);
  cr.squash = Math.max(0, cr.squash - dt * 3);
  const q = Math.sin(cr.squash * Math.PI * 2) * 0.2 * cr.squash, sc = Math.max(0.01, cr.grow < 1 ? cr.grow * (1 + Math.sin(cr.grow * Math.PI) * 0.25) : 1);
  cr.root.scale.set(sc * (1 + q), sc * (1 - q), sc * (1 + q));
  if (!show) {
    const gy = L.heightAt(g, cr.x, cr.z) || L.HEIGHT.sand || 0.5;
    cr.root.position.set(cr.x, gy + Math.abs(Math.sin(tt * 14)) * 0.04 * cr.moving + (cr.stun > 0 ? Math.sin(cr.stun / 0.6 * Math.PI) * 0.25 : 0), cr.z);
    cr.root.rotation.y = cr.yaw;
  }
  cr.body.rotation.z = Math.sin(tt * 14) * 0.05 * cr.moving;
  cr.legs.forEach(l => { l.pv.rotation.x = Math.sin(tt * 16 + l.ph) * 0.45 * cr.moving; l.pv.rotation.z = l.sd * Math.max(0, Math.sin(tt * 16 + l.ph)) * 0.25 * cr.moving; });
  const snap = Math.min(1, cr.clackT * 7);
  cr.claws.forEach(c => {
    c.pv.rotation.x = -cr.raise * 0.75 + Math.sin(tt * 3 + c.sd) * 0.05;
    c.pv.rotation.z = -c.sd * cr.raise * 0.25;
    c.jaw.rotation.x = (0.15 + cr.raise * 0.35) * snap;
  });
  cr.eyes.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * (0.12 + cr.raise * 0.15); e.scale.y = cr.stun > 0 ? 0.6 : 1; });
}
/* charger (Bogdog): sees you a few tiles off, barks, revs his little legs, then charges, a touch faster than you
   walk. After a short dash he has to stop and huff. Bites for a heart after a wind-up with his jaw open. Up on your
   unicorn he can't reach you: he hops and yaps. He naps while you're away from his island. */
BRAIN.charger = {
  init(m) { Object.assign(m, { phase: 'roam', pt: 0, rest: 1, chomp: 0, huff: 0, growlT: 0, sniff: 0, speed: 0 }); },
  reset(m) { m.phase = 'roam'; m.rest = 1 + Math.random() * 2; },
  bonked(b) { if (b.mood === 'calm') { b.mood = 'charge'; b.phase = 'pant'; b.pt = 0.6; } }, // bonk a napping Bogdog and he's cross with you
  hurtTip(b) {
    const out = uni.met ? 'Bonk him back, run for the dock, or call ' + uniName() + ' and gallop off' : 'Bonk him back, or run for the dock. He never goes near it';
    if (!tellOnce('bite', 'Chomp! A Bogdog bite takes ' + L.heartsText(b.def.hurts.hearts) + '. ' + out, 5.5) && health.hp <= 2)
      tellOnce('bogLow', 'Low on hearts! The dock is safe: Bogdogs stay away from it', 4);
  },
  step(b, dt, tt, here, nk) {
    const MV = b.def.move;
    if (!here) { b.mood = 'calm'; b.phase = 'roam'; b.kb = null; poseBog(b, dt, tt, nk); return; } // asleep while you're away
    b.grow = Math.min(1, b.grow + dt * 2.2);
    if (crabPause) { poseBog(b, dt, tt, nk); return; } // tests only: hold still
    const awake = !menuOpen && !koOn() && !talkOn() && !sleepOn() && (actor.mode === 'walk' || actor.mode === 'ride');
    const dx = actor.pos.x - b.x, dz = actor.pos.z - b.z, dist = Math.hypot(dx, dz) || 0.01;
    const was = b.mood;
    b.mood = awake && !b.out ? L.mobMood(b.def, dist / T, was) : 'calm';
    b.cool = Math.max(0, b.cool - dt); b.chomp = Math.max(0, b.chomp - dt);
    let mv = 0, speed = 0;
    if (b.kb) { mobMove(b, b.kb.vx, b.kb.vz, dt); b.kb.t -= dt; if (b.kb.t <= 0) b.kb = null; }
    if (b.mood === 'calm' && was !== 'calm' && awake) { mobLine(b, 'lose'); Sfx.huff(0.6); b.rest = 1.5; }
    if (b.stun > 0) { b.stun -= dt; b.wind = 0; }
    else if (b.mood === 'calm') {
      b.wind = 0; b.phase = 'roam';
      if (b.rest > 0) b.sniff += dt;
      mv = mobAmble(b, dt, false, 5); if (mv) speed = MV.WALK;
      b.growlT -= dt; if (b.growlT <= 0) { b.growlT = 4 + Math.random() * 6; if (dist < 14 && actor.mode === 'walk') Sfx.growl(0.35); }
    } else { // cross with you
      b.goal = null;
      const face = Math.atan2(dx, dz);
      if (was === 'calm') {
        popText('!', new THREE.Vector3(b.x, b.root.position.y + 1.2, b.z), true); Sfx.bark();
        b.phase = 'rev'; b.pt = MV.REV; mobLine(b, 'see');
        tellOnce('bog', 'A Bogdog! Grumpy, and he bites. ' + (touchy ? 'Tap' : 'Press Space') + ' to bonk him' + (uni.met ? ', or call ' + uniName() + ' and gallop off' : ', or run for the dock'), 5.5);
      }
      const riding = actor.mode === 'ride';
      if (b.phase === 'rev') { // paws scrabbling, a little dust, then off he goes
        b.yaw = L.angTo(b.yaw, face, dt * 12); b.pt -= dt; mv = 0.6;
        if (Math.random() < dt * 14) spawn('puff', b.x - Math.sin(b.yaw) * 0.45, b.root.position.y + 0.05, b.z - Math.cos(b.yaw) * 0.45, -Math.sin(b.yaw) * 0.8, 0.4, -Math.cos(b.yaw) * 0.8, 0.45);
        if (b.pt <= 0) { b.phase = 'dash'; b.pt = MV.DASH; Sfx.growl(0.8); }
      } else if (b.phase === 'dash') {
        b.yaw = L.angTo(b.yaw, face, dt * 9); b.pt -= dt;
        if (dist > MV.CLOSE && b.wind <= 0) { if (mobToward(b, actor.pos.x, actor.pos.z, MV.CHASE, dt)) { mv = 1; speed = MV.CHASE; } }
        if (riding) { // up on your unicorn he can't reach you: he hops and yaps
          if (dist < 2.4) { b.wind = 0; if (b.cool <= 0) { b.cool = 0.7; b.chomp = 0.3; Sfx.yip(); mobLine(b, 'ride'); } }
        } else if (b.wind > 0) {
          b.wind -= dt;
          if (b.wind <= 0) { b.cool = MV.COOL; if (dist < MV.BITE) hurtYou(b, dx, dz, dist); else Sfx.chomp(0.5); b.phase = 'pant'; b.pt = MV.PANT * 0.8; }
        } else if (b.cool <= 0 && dist < MV.BITE) { b.wind = MV.WIND; Sfx.growl(1); }
        if (b.pt <= 0 && b.wind <= 0) { b.phase = 'pant'; b.pt = MV.PANT; if (Math.random() < 0.6) mobLine(b, 'pant'); }
      } else { // pant: stubby legs need a rest. Huff, puff, glare
        b.yaw = L.angTo(b.yaw, face, dt * 4); b.pt -= dt;
        b.huff -= dt; if (b.huff <= 0) { b.huff = 0.45; if (dist < 16) Sfx.huff(0.5); }
        if (b.pt <= 0) { b.phase = 'rev'; b.pt = MV.REV * 0.6; }
      }
    }
    b.moving += (mv - b.moving) * Math.min(1, dt * 10); b.speed = speed;
    poseBog(b, dt, tt, nk);
  }
};

function poseBog(b, dt, tt, nk, show) {
  const I = islands[b.isl], g = I.g;
  b.squash = Math.max(0, b.squash - dt * 3);
  const q = Math.sin(b.squash * Math.PI * 2) * 0.2 * b.squash;
  let sc = b.grow < 1 ? b.grow * (1 + Math.sin(b.grow * Math.PI) * 0.25) : 1;
  if (b.out) sc *= Math.max(0, 1 - b.out);
  sc = Math.max(0.01, sc);
  const pant = b.phase === 'pant' ? 1 : 0, rev = b.phase === 'rev' ? 1 : 0, wind = b.wind > 0 ? 1 : 0;
  const heave = pant ? Math.sin(tt * 13) * 0.06 : 0;
  b.root.scale.set(sc * (1 + q + heave * 0.5), sc * (1 - q - heave * 0.3), sc * (1 + q));
  const fast = b.moving * (b.speed > 2 ? 1 : 0.4), stepK = b.speed > 2 ? 26 : 10;
  if (!show) {
    const gy = L.heightAt(g, b.x, b.z) || L.HEIGHT.stone;
    b.root.position.set(b.x, gy + Math.abs(Math.sin(tt * stepK)) * 0.07 * b.moving + (b.stun > 0 ? Math.sin(b.stun / 0.55 * Math.PI) * 0.3 : 0) + (b.chomp > 0 && actor.mode === 'ride' ? Math.sin(b.chomp / 0.3 * Math.PI) * 0.35 : 0), b.z);
    b.root.rotation.y = b.yaw;
  }
  b.body.rotation.x = fast * 0.12 - wind * 0.15 + rev * 0.18;
  b.body.rotation.z = Math.sin(tt * stepK) * 0.06 * b.moving;
  b.legs.forEach(l => { l.pv.rotation.x = Math.sin(tt * (b.speed > 2 ? 30 : 12) + l.ph) * (b.speed > 2 ? 0.9 : 0.45) * Math.max(b.moving, rev); });
  // the head: sniffs about when calm, drops low to charge, jaw opens wide before a bite (and lolls open when he pants)
  b.head.rotation.x = b.mood === 'calm' ? Math.sin(b.sniff * 2.2) * 0.12 + 0.08 : 0.15 + wind * 0.2;
  b.head.rotation.y = b.mood === 'calm' ? Math.sin(b.sniff * 0.9) * 0.3 : 0;
  b.jaw.rotation.x = Math.max(wind * 0.55, pant * (0.25 + Math.sin(tt * 13) * 0.1), b.chomp > 0 ? Math.sin(b.chomp / 0.35 * Math.PI) * 0.6 : 0);
  b.tail.rotation.y = Math.sin(tt * (b.mood === 'calm' ? 2.2 : 9)) * (b.mood === 'calm' ? 0.25 : 0.5);
  b.tail.rotation.x = b.mood === 'calm' ? 0.2 : -0.35;
  b.ears.forEach(e => { e.pv.rotation.x = b.mood === 'calm' ? 0 : -0.35; });
  // grumpy lids: half shut, and lower still when he's cross
  b.eyes.forEach(e => { e.lid.rotation.x = b.mood === 'calm' ? 0.55 + Math.sin(tt * 0.7 + e.sd) * 0.05 : 0.85; e.brow.rotation.z = e.sd * (b.mood === 'calm' ? 0.32 : 0.55); });
  b.eyeMat.color.copy(bogEyeOff).lerp(bogEyeOn, Math.min(1, nk * 1.3));
  b.glows.forEach(gl => { gl.material.opacity = nk * 0.85; gl.visible = nk > 0.05; });
}

/* ---------------- boat ---------------- */
function makeBoat() {
  const g = new THREE.Group(); scene.add(g);
  const hullG = new THREE.BoxGeometry(1.5, 0.55, 2.8, 2, 1, 4);
  const p = hullG.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i); const y = p.getY(i), z = p.getZ(i);
    if (y < 0) x *= 0.62;                          // narrower keel
    if (z > 0.6) x *= 1 - (z - 0.6) / 0.8 * 0.85;   // pointed bow
    p.setX(i, x); if (z > 1.2) p.setY(i, y + 0.12);
  }
  hullG.computeVertexNormals();
  const hull = mesh(hullG, P.bark, { flat: true, line: 0.05 }); hull.position.y = 0.2; g.add(hull);
  const trim = mesh(new THREE.BoxGeometry(1.52, 0.1, 2.0), P.foam, { flat: true }); trim.position.set(0, 0.45, -0.25); g.add(trim);
  const seat = mesh(new THREE.BoxGeometry(1.1, 0.1, 0.4), P.plank, { flat: true }); seat.position.set(0, 0.4, -0.55); g.add(seat);
  const mast = mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6), P.post, { line: 0.08 }); mast.position.set(0, 1.55, 0.35); g.add(mast);
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0, 2.0); sh.lineTo(1.25, 0.15); sh.lineTo(0, 0);
  const sailM = new THREE.MeshToonMaterial({ color: P.sail, gradientMap: grad, side: THREE.DoubleSide });
  const sail = new THREE.Mesh(new THREE.ShapeGeometry(sh), sailM); sail.castShadow = true;
  sail.rotation.y = Math.PI / 2; sail.position.set(0, 0.5, 0.07);
  const sailPivot = new THREE.Group(); sailPivot.position.set(0, 0, 0.35); sailPivot.add(sail); g.add(sailPivot);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1.5), new THREE.MeshBasicMaterial({ color: P.shirt, side: THREE.DoubleSide }));
  stripe.position.set(0.01, 1.2, 0.4); stripe.rotation.y = Math.PI / 2; sailPivot.add(stripe);
  return { g, sailPivot, seat: new THREE.Vector3(0, 0.45, -0.55), yaw: 0, at: 0 };
}

/* ---------------- the player (plush doll, Unicorn Ranch style) ----------------
   Movement lives on `actor`; the doll is only its look. A mount (a unicorn to ride)
   can later carry the doll by swapping actor.rig, actor.speed and actor.r, with no change to input. */
function makeDoll() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const sphere = (r, c, sx = 1, sy = 1, sz = 1, line = 0.06) => { const m = mesh(new THREE.SphereGeometry(r, 16, 12), c, { line }); m.scale.set(sx, sy, sz); return m; };
  const limb = (len, r, c) => { const g = new THREE.Group(); const m = mesh(new THREE.CylinderGeometry(r, r * 0.9, len, 8), c, { line: 0.12 }); m.position.y = -len / 2; g.add(m); return g; };
  // each leg is a thigh with a shin at the knee (userData.shin), so you can kneel; walking only swings the thigh
  const legs = [-0.11, 0.11].map(x => {
    const g = limb(0.16, 0.075, P.pants); g.position.set(x, 0.4, 0);
    const shin = limb(0.16, 0.072, P.pants); shin.position.y = -0.15; g.add(shin); g.userData.shin = shin;
    const shoe = sphere(0.085, P.shoes, 1, 0.75, 1.3); shoe.position.set(0, -0.17, 0.03); shin.add(shoe);
    body.add(g); return g;
  });
  const torso = sphere(0.24, P.shirt, 1, 1.05, 0.82); torso.position.y = 0.56; body.add(torso);
  const arms = [-0.26, 0.26].map(x => {
    const g = limb(0.28, 0.055, P.shirt); g.position.set(x, 0.7, 0);
    const hand = sphere(0.065, P.skin); hand.position.y = -0.3; g.add(hand); g.userData.hand = hand;
    body.add(g); return g;
  });
  // tools in the right hand (arms[0] is the doll's right, on -x when facing +z)
  const grip = new THREE.Group(); grip.position.y = -0.3; grip.rotation.x = -C.TOOL_CARRY_TILT; arms[0].add(grip); // poseDoll tilts it
  const handle = mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.55, 6), P.trunk, { line: 0.15 }); handle.rotation.x = Math.PI / 2; handle.position.z = 0.22; grip.add(handle);
  // the heads are the icons' own outlines (toolHead), turned so the handle runs forward and the blade hangs down
  const inGrip = g => { g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0))); g.position.set(0, 0, 0.44); grip.add(g); return g; };
  const axeHead = inGrip(toolHead('axe')); // the fire axe off the cruise ship: red, with a bare steel edge and a pick spike
  // the ice pick, laughably small: held like a dagger, the grip in your fist and the spike out in front
  const pickHead = inGrip(icePick(0.0085)); pickHead.position.z = 0.12;
  pickHead.visible = false;
  const shovel = shovelModel(); shovel.position.z = -0.25; grip.add(shovel); shovel.visible = false;
  const headG = new THREE.Group(); headG.position.y = 1.0; body.add(headG);
  const skull = sphere(0.28, P.skin); headG.add(skull);
  // your look (dressLook): the hair and the face stickers are rebuilt in these groups when you pick
  const hairG = new THREE.Group(), faceG = new THREE.Group(); headG.add(hairG, faceG);
  [-0.1, 0.1].forEach(x => {
    const c = mesh(new THREE.SphereGeometry(0.045, 8, 6), P.cheeks, { cast: false }); c.position.set(x * 1.6, -0.08, 0.22); c.scale.set(1, 0.6, 0.4); headG.add(c);
  });
  // the sturdy axe: a bigger stone head with a crystal stud, hidden until you make it
  const axe2 = inGrip(toolHead('axe2')); axe2.visible = false;
  // claw gloves: a crab-claw mitt on each hand, worn when a crab is the target
  const gloves = arms.map((a, i) => {
    // the claw icon's own outline, as a mitt: the pincer reaches forward and down from the wrist
    const g = clawMitt(); g.position.y = -0.27; a.add(g);
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0)));
    g.visible = false; return g;
  });
  // toy 14: sockets, named attach points that gear snaps onto (L.SOCKETS.player). They ride along with the part
  // they're on, so a helmet nods with the head and a chest plate leans with the body.
  const sock = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const sockets = { head: sock(headG, 0, 0, 0), chest: sock(body, 0, 0.56, 0), back: sock(body, 0, 0.58, 0), handR: sock(arms[0], 0, -0.3, 0), handL: sock(arms[1], 0, -0.3, 0) };
  return { root, body, legs, arms, skull, hairG, faceG, grip, handle, axeHead, axe2, pickHead, shovel, gloves, head: headG, sockets, stride: 0, walk: 0, tool: 'axe' };
}
/* toy 14: pieces that snap onto sockets, by name (an item's `fit` in the logic script names them). Each builder gets
   `cracked` (worn out armor looks pale with a crack). A piece with no builder shows as a small crate, like items. */
function shellSpots(g, pts, r, cracked) { pts.forEach(([x, y, z]) => { const d = mesh(new THREE.SphereGeometry(r, 8, 6), cracked ? P.crab : P.crabSpot, { cast: false }); d.scale.set(1, 1, 0.35); d.position.set(x, y, z); g.add(d); }); }
function shellCrack(g, x, y, z, len, ry = 0) {
  [[0, 0.45], [len * 0.5, -0.5], [len, 0.5]].forEach(([o, a], i) => { const c = mesh(new THREE.BoxGeometry(0.012, len * 0.55, 0.012), P.eye, { cast: false }); c.position.set(x + (i - 1) * 0.03, y - o * 0.6 + len * 0.3, z); c.rotation.set(0, ry, a); g.add(c); });
}
const PIECES = {
  shellPlate(cracked) { // a round shell over the front of your shirt
    const g = new THREE.Group(), c = cracked ? P.crabBelly : P.crab2;
    const p = mesh(new THREE.SphereGeometry(0.21, 16, 12), c, { line: 0.07 }); p.scale.set(1, 0.95, 0.5); p.position.set(0, 0, 0.13); g.add(p);
    shellSpots(g, [[-0.07, 0.06, 0.232], [0.06, 0.08, 0.232], [0.01, -0.06, 0.236]], 0.035, cracked);
    if (cracked) shellCrack(g, 0.02, 0.02, 0.238, 0.2);
    return g;
  },
  shellBack(cracked) { // a bigger shell on your back, like a crab's own
    const g = new THREE.Group(), c = cracked ? P.crabBelly : P.crab;
    const p = mesh(new THREE.SphereGeometry(0.25, 16, 12), c, { line: 0.07 }); p.scale.set(1.05, 0.95, 0.55); p.position.set(0, 0.02, -0.15); g.add(p);
    const rim = mesh(new THREE.TorusGeometry(0.235, 0.025, 6, 18), cracked ? P.crabSpot : P.crab2, { cast: false }); rim.scale.set(1.05, 0.95, 1); rim.position.set(0, 0.02, -0.13); g.add(rim);
    shellSpots(g, [[-0.09, 0.08, -0.28], [0.08, 0.1, -0.28], [0, -0.05, -0.29], [0.12, -0.06, -0.26]], 0.04, cracked);
    if (cracked) { const k = new THREE.Group(); k.rotation.y = Math.PI; g.add(k); shellCrack(k, -0.03, 0.04, 0.29, 0.22); }
    return g;
  },
  shellCap(cracked) { // half a shell as a helmet, with two little crab eyes on stalks
    const g = new THREE.Group(), c = cracked ? P.crabBelly : P.crab;
    const cap = mesh(new THREE.SphereGeometry(0.315, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), c, { line: 0.05 }); cap.rotation.x = -0.28; cap.position.set(0, 0.03, -0.02); g.add(cap);
    shellSpots(g, [[-0.15, 0.24, -0.02], [0.14, 0.23, 0.0], [0.0, 0.29, -0.12]], 0.033, cracked);
    [-0.08, 0.08].forEach(x => {
      const st = mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.1, 6), cracked ? P.crabSpot : P.crab2, { cast: false }); st.position.set(x, 0.33, 0.1); st.rotation.x = 0.35; g.add(st);
      const e = mesh(new THREE.SphereGeometry(0.03, 8, 6), P.eye, { cast: false }); e.position.set(x, 0.38, 0.12); g.add(e);
      const hi = mesh(new THREE.SphereGeometry(0.01, 5, 4), P.white, { cast: false }); hi.position.set(x + 0.008, 0.39, 0.145); g.add(hi);
    });
    if (cracked) shellCrack(g, 0.05, 0.22, 0.2, 0.12);
    return g;
  }
};
// Dress a rig (anything with `sockets`) in the pieces its worn items fit. kind: 'player' | 'unicorn' | 'pet'.
// Pieces are built once and kept, so putting armor on and off is just showing and hiding.
function dress(rig, kind, ids, isCracked) {
  const on = {};
  L.fitList(kind, ids).forEach(w => { on[w.socket] = w.piece + (isCracked && isCracked(w.item) ? '~cracked' : ''); });
  (L.SOCKETS[kind] || []).forEach(sk => {
    const s = rig.sockets && rig.sockets[sk]; if (!s) return;
    let have = false;
    s.children.forEach(c => { if (!c.userData.piece) return; c.visible = c.userData.piece === on[sk]; if (c.visible) have = true; });
    if (on[sk] && !have) {
      const [name, cr] = on[sk].split('~'), make = PIECES[name];
      const g = make ? make(!!cr) : (() => { const q = new THREE.Group(); q.add(mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), P.fence, { line: 0.1 })); return q; })();
      g.userData.piece = on[sk]; s.add(g);
    }
  });
  return on;
}
// your armor on your avatar (cracked when it's worn out)
function renderArmor() {
  const a = L.armorOn(kit);
  doll.dressed = dress(doll, 'player', a ? [a] : [], id => L.cracked(kit, id));
  if (gearOpen) renderGear();
}
function holdTool(k) { if (doll.tool === k) return; doll.tool = k; showTool(); }
// the Shovelboard (Dec 21): a long striped shuffleboard cue with a blue scoop on the end, the same as its icon
// the ice pick as a whole: a stubby wooden grip with the spike head (its collar at the grip's end) pointing on along +y
function icePick(size = 0.0072) {
  const sp = TOOL_HEADS.pick.spike, g = new THREE.Group(), len = (sp.to - sp.from) * size, r = sp.w / 2 * size;
  const grip = mesh(new THREE.CylinderGeometry(r * 0.92, r, len, 8), P.trunk, { line: 0.12 }); grip.position.y = -len / 2; g.add(grip);
  const knob = mesh(new THREE.SphereGeometry(r, 8, 6), P.trunk, { line: 0.12 }); knob.position.y = -len; g.add(knob);
  const head = toolHead('pick', size); g.add(head); g.userData.id = 'pick'; g.userData.paint = head.userData.paint; g.userData.head = head;
  return g;
}
function shovelModel() {
  const g = new THREE.Group();
  const pole = mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.35, 6), P.wood, { line: 0.15 }); pole.rotation.x = Math.PI / 2; pole.position.z = 0.67; g.add(pole);
  [0.12, 0.22].forEach(z => { const b = mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 6), 0xff4f9a, { cast: false }); b.rotation.x = Math.PI / 2; b.position.z = z; g.add(b); });
  const cup = new THREE.Shape(); cup.moveTo(-0.22, 0); cup.bezierCurveTo(-0.24, 0.26, 0.24, 0.26, 0.22, 0); cup.lineTo(0.14, 0); cup.bezierCurveTo(0.15, 0.15, -0.15, 0.15, -0.14, 0); cup.closePath();
  const scoop = mesh(new THREE.ExtrudeGeometry(cup, { depth: 0.07, bevelEnabled: false }), 0x7fd0e6, { flat: true, line: 0.1 });
  scoop.rotation.x = -Math.PI / 2; scoop.position.set(0, -0.035, 1.55); g.add(scoop); // the U opens away from the pole, flat to the ground
  return g;
}
// Show whatever is on in the gear slot for the job at hand ('axe' | 'pick' | 'weapon'); nothing on, empty hands.
function showTool() {
  const t = doll.tool, ax = L.equipped(kit, 'axe'), pk = L.equipped(kit, 'pick'), wp = L.equipped(kit, 'weapon');
  doll.axeHead.visible = t === 'axe' && !!ax && ax !== 'axe2'; doll.axe2.visible = t === 'axe' && ax === 'axe2';
  doll.pickHead.visible = t === 'pick' && !!pk;
  doll.shovel.visible = t === 'shovel' && !!L.equipped(kit, 'shovel');
  doll.handle.visible = t === 'axe' && !!ax; // the ice pick brings its own little grip
  doll.gloves.forEach(g => { g.visible = t === 'weapon' && wp === 'gloves'; });
  renderArmor();
}

const actor = {
  pos: new THREE.Vector3(), yaw: Math.PI, speed: C.SPEED, r: C.BODY,
  isl: 0, mode: 'walk', // 'walk' | 'hop' | 'sail'
  rig: null
};

/* ---------------- particles ---------------- */
const parts = [];
const chipG = new THREE.BoxGeometry(0.1, 0.06, 0.14), leafG = new THREE.TetrahedronGeometry(0.1), starG = new THREE.OctahedronGeometry(0.12);
const puffG = new THREE.SphereGeometry(0.3, 8, 6);
// 'spark': a little star in any colour, unlit, so it twinkles even at night. 'heart': a pink heart that floats up.
const sparkG = new THREE.OctahedronGeometry(0.09), sparkMats = {};
const sparkMat = c => sparkMats[c] || (sparkMats[c] = new THREE.MeshBasicMaterial({ color: c }));
const heartG = (() => {
  const s = new THREE.Shape(); s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.15, -0.32, -0.62, -0.12, -0.5, 0.22); s.bezierCurveTo(-0.4, 0.5, -0.08, 0.52, 0, 0.26);
  s.bezierCurveTo(0.08, 0.52, 0.4, 0.5, 0.5, 0.22); s.bezierCurveTo(0.62, -0.12, 0.15, -0.32, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false }); g.translate(0, 0, -0.07); g.scale(0.34, 0.34, 0.34); return g;
})();
const heartMat = new THREE.MeshBasicMaterial({ color: 0xff4f9a });
function spawn(kind, x, y, z, vx, vy, vz, life, color) {
  let p = parts.find(q => !q.alive && q.kind === kind);
  if (!p) {
    const geo = kind === 'puff' || kind === 'wake' ? puffG : kind === 'star' ? starG : kind === 'spark' ? sparkG : kind === 'heart' ? heartG : kind === 'leaf' ? leafG : chipG;
    const mat = kind === 'puff' || kind === 'wake' ? new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false })
      : kind === 'star' ? new THREE.MeshBasicMaterial({ color: 0xffc93d }) : kind === 'spark' ? sparkMat(color || 0xffffff) : kind === 'heart' ? heartMat : M(color);
    p = { kind, m: new THREE.Mesh(geo, mat) }; p.m.castShadow = false; scene.add(p.m); parts.push(p);
  }
  if (color && p.kind === 'spark') p.m.material = sparkMat(color);
  else if (color && p.kind !== 'puff' && p.kind !== 'wake' && p.kind !== 'star' && p.kind !== 'heart') p.m.material = M(color);
  const fl = hAt(islands[actor.isl], x, z);
  Object.assign(p, { alive: true, x, y, z, vx, vy, vz, life, t: 0, spin: (Math.random() - 0.5) * 18, floor: (fl === null ? 0.1 : fl) + 0.04 });
  p.m.visible = true; p.m.position.set(x, y, z); p.m.scale.setScalar(1);
  return p;
}
function stepParts(dt) {
  for (const p of parts) {
    if (!p.alive) continue;
    p.t += dt;
    if (p.t >= p.life) { p.alive = false; p.m.visible = false; continue; }
    const k = p.t / p.life;
    if (p.kind === 'puff' || p.kind === 'wake') {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.m.scale.setScalar((p.kind === 'wake' ? 0.5 : 0.6) + k * 1.6); p.m.material.opacity = 0.75 * (1 - k);
    } else if (p.kind === 'heart') { // floats up, wobbling, always facing you
      p.vx *= 1 - 2 * dt; p.vz *= 1 - 2 * dt;
      p.x += p.vx * dt + Math.sin(p.t * 9 + p.spin) * 0.4 * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.m.scale.setScalar(k < 0.18 ? k / 0.18 * 1.25 : k > 0.75 ? (1 - k) / 0.25 * 1.05 : 1.25 - (k - 0.18) * 0.35);
      p.m.quaternion.copy(camera.quaternion);
    } else {
      p.vy -= (p.kind === 'leaf' ? 5 : p.kind === 'spark' ? 4 : 16) * dt;
      if (p.kind === 'leaf') { p.vx *= 1 - 2 * dt; p.vz *= 1 - 2 * dt; if (p.vy < -1.2) p.vy = -1.2; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.5; p.vz *= 0.5; p.spin *= 0.5; }
      p.m.rotation.x += p.spin * dt; p.m.rotation.y += p.spin * 0.7 * dt;
      if (k > 0.75) p.m.scale.setScalar((1 - k) / 0.25);
    }
    p.m.position.set(p.x, p.y, p.z);
  }
}

/* ---------------- drops: logs, stones and crystals you walk over to collect ---------------- */
const drops = [];
const DROP = {
  wood: () => {
    const m = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.7, 8), P.bark, { flat: true, line: 0.08 });
    const capG = new THREE.CircleGeometry(0.15, 8);
    [0.351, -0.351].forEach(y => { const c = new THREE.Mesh(capG, M(P.woodEnd)); c.position.y = y; c.rotation.x = y > 0 ? -Math.PI / 2 : Math.PI / 2; m.add(c); });
    m.rotation.z = Math.PI / 2; return { m, half: 0.17 };
  },
  stone: () => { const m = mesh(new THREE.DodecahedronGeometry(0.2, 0), P.rock, { flat: true, line: 0.1 }); m.scale.y = 0.8; return { m, half: 0.16 }; },
  crystal: () => { const m = mesh(new THREE.OctahedronGeometry(0.18, 0), P.crystal, { flat: true, line: 0.1 }); m.scale.y = 1.6; return { m, half: 0.26 }; },
  meat: () => {
    const m = mesh(new THREE.SphereGeometry(0.17, 10, 8), P.meat, { line: 0.1 }); m.scale.set(1.25, 0.75, 0.9);
    [-0.07, 0.07].forEach(x => { const b = mesh(new THREE.TorusGeometry(0.15, 0.03, 5, 12), P.crab, { cast: false }); b.rotation.y = Math.PI / 2; b.position.x = x; b.scale.set(1, 0.78, 1.02); m.add(b); });
    return { m, half: 0.13 };
  },
  claw: () => {
    const m = new THREE.Group();
    const top = mesh(new THREE.SphereGeometry(0.15, 10, 8), P.crab, { line: 0.1 }); top.scale.set(0.8, 0.55, 1.4); top.position.y = 0.03; m.add(top);
    const lo = mesh(new THREE.SphereGeometry(0.1, 8, 6), P.crab2, { line: 0.12 }); lo.scale.set(0.8, 0.5, 1.3); lo.position.set(0, -0.05, 0.05); m.add(lo);
    return { m, half: 0.12 };
  },
  shellIntact: () => {
    const m = mesh(new THREE.SphereGeometry(0.26, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), P.crab, { flat: true, line: 0.08 }); m.scale.set(1.2, 0.65, 0.9);
    [[-0.08, 0.04], [0.09, -0.05]].forEach(([x, z]) => { const sp = mesh(new THREE.SphereGeometry(0.045, 6, 5), P.crabSpot, { cast: false }); sp.scale.y = 0.4; sp.position.set(x, 0.2, z); m.add(sp); });
    return { m, half: 0.02 };
  },
  starflower: () => {
    const m = new THREE.Group();
    const st = mesh(bloomStarG, P.starflower, { line: 0.12 }); st.scale.setScalar(1.25); m.add(st);
    const mid = mesh(new THREE.SphereGeometry(0.07, 8, 6), P.bloom2, { cast: false }); mid.position.y = 0.04; mid.scale.y = 0.6; m.add(mid);
    return { m, half: 0.05 };
  },
  flint: () => { const m = mesh(new THREE.OctahedronGeometry(0.19, 0), P.flint, { flat: true, line: 0.1 }); m.scale.set(1.2, 0.7, 0.85); return { m, half: 0.13 }; },
  crabCooked: () => {
    const m = mesh(new THREE.SphereGeometry(0.17, 10, 8), P.flame2, { line: 0.1 }); m.scale.set(1.25, 0.75, 0.9);
    [-0.07, 0.07].forEach(x => { const b = mesh(new THREE.TorusGeometry(0.15, 0.03, 5, 12), P.ember, { cast: false }); b.rotation.y = Math.PI / 2; b.position.x = x; b.scale.set(1, 0.78, 1.02); m.add(b); });
    return { m, half: 0.13 };
  },
  tea: () => {
    const m = mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.26, 10), P.white, { line: 0.1 });
    const t = mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.02, 10), P.tea, { cast: false }); t.position.y = 0.12; m.add(t);
    const hd = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.025, 4, 8), M(P.white)); hd.position.x = 0.16; m.add(hd);
    return { m, half: 0.13 };
  },
  // toy 12: what a Bogdog leaves
  hide: () => {
    const m = mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.05, 9), P.hide, { flat: true, line: 0.08 }); m.scale.set(1.15, 1, 0.85);
    const sp = mesh(new THREE.SphereGeometry(0.12, 8, 6), P.moss, { cast: false }); sp.scale.set(1.2, 0.2, 0.9); sp.position.set(0.05, 0.03, -0.02); m.add(sp);
    return { m, half: 0.03 };
  },
  leather: () => {
    const m = mesh(new THREE.BoxGeometry(0.5, 0.08, 0.38), P.leather, { flat: true, line: 0.08 });
    const st = mesh(new THREE.BoxGeometry(0.42, 0.02, 0.02), P.fence, { cast: false }); st.position.set(0, 0.045, 0.13); m.add(st);
    const st2 = st.clone(); st2.position.z = -0.13; m.add(st2);
    return { m, half: 0.04 };
  },
  bogMeat: () => {
    const m = new THREE.Group();
    const mt = mesh(new THREE.SphereGeometry(0.17, 10, 8), P.rawMeat, { line: 0.1 }); mt.scale.set(1.2, 0.8, 0.95); m.add(mt);
    const bone = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 6), P.fang, { line: 0.12 }); bone.rotation.z = Math.PI / 2; bone.position.x = 0.24; m.add(bone);
    [0.05, -0.05].forEach(z => { const k = mesh(new THREE.SphereGeometry(0.05, 6, 5), P.fang, { line: 0.12, cast: false }); k.position.set(0.36, 0, z); m.add(k); });
    return { m, half: 0.13 };
  },
  bogCooked: () => {
    const m = new THREE.Group();
    const mt = mesh(new THREE.SphereGeometry(0.17, 10, 8), P.roast, { line: 0.1 }); mt.scale.set(1.2, 0.8, 0.95); m.add(mt);
    const bone = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 6), P.fang, { line: 0.12 }); bone.rotation.z = Math.PI / 2; bone.position.x = 0.24; m.add(bone);
    [0.05, -0.05].forEach(z => { const k = mesh(new THREE.SphereGeometry(0.05, 6, 5), P.fang, { line: 0.12, cast: false }); k.position.set(0.36, 0, z); m.add(k); });
    return { m, half: 0.13 };
  },
  fang: () => { const m = mesh(new THREE.ConeGeometry(0.07, 0.3, 7), P.fang, { line: 0.1 }); m.rotation.z = 0.25; return { m, half: 0.15 }; },
  shellCracked: () => {
    const m = new THREE.Group();
    [-1, 1].forEach(sd => { const h = mesh(new THREE.SphereGeometry(0.24, 10, 6, sd > 0 ? 0 : Math.PI, Math.PI, 0, Math.PI / 2), P.crabSpot, { flat: true, line: 0.08 }); h.scale.set(1.15, 0.6, 0.9); h.position.z = sd * 0.06; h.rotation.x = sd * 0.25; m.add(h); });
    return { m, half: 0.02 };
  }
};
function spawnDrop(item, x, y, z, vx, vy, vz, isl) {
  let d = drops.find(q => !q.alive && q.item === item);
  if (!d) { const b = (DROP[item] || DROP.stone)(), g = new THREE.Group(); g.add(b.m); scene.add(g); d = { item, g, half: b.half }; drops.push(d); }
  const g = islands[isl].g;
  for (let i = 1; i <= 10 && !L.canStand(g, x, z, 0.2); i++) { x += (actor.pos.x - x) * i / 10; z += (actor.pos.z - z) * i / 10; }
  if (!L.canStand(g, x, z, 0.2)) { x = actor.pos.x; z = actor.pos.z; }
  Object.assign(d, { alive: true, x, y, z, vx, vy, vz, isl, t: 0, yaw: Math.random() * 6, spin: (Math.random() - 0.5) * 10, roll: 0, mag: false, find: false, lost: false, n: 1, hold: false });
  d.g.visible = true; d.g.scale.setScalar(1);
  return d;
}

/* ---------------- sound (Web Audio) ---------------- */
const Sfx = (() => {
  let ctx = null, noise = null, master = null, muted = false;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  function tone(type, f0, f1, peak, dec, delay = 0) {
    if (!ctx) return; const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dec);
    env(g, t, 0.005, peak, dec); o.connect(g).connect(master); o.start(t); o.stop(t + dec + 0.05);
  }
  function hiss(ftype, f0, f1, q, peak, att, dec, delay = 0) {
    if (!ctx) return; const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = ftype; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + att + dec);
    env(g, t, att, peak, dec); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5); s.stop(t + att + dec + 0.05);
  }
  const chime = () => { tone('triangle', 1320, 1320, 0.22, 0.3, 0.02); tone('triangle', 1980, 1980, 0.14, 0.35, 0.08); };
  return {
    init, chime,
    setOn(on) { muted = !on; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.03); },
    get on() { return !muted; },
    whoosh() { hiss('bandpass', 350, 1600, 1.2, 0.18, 0.06, 0.12); },
    thunk(big, prog = 0) { const k = 1 + prog * 0.35; tone('sine', (big ? 140 : 170) * k, (big ? 52 : 70) * k, big ? 1.0 : 0.9, big ? 0.18 : 0.14); hiss('bandpass', (big ? 900 : 1100) * k, 700 * k, 1.4, 0.5, 0.002, 0.07); tone('triangle', 520 * k, 520 * k, 0.05, 0.08, 0.01); },
    clink(prog = 0) { const k = 1 + prog * 0.3; tone('square', 980 * k, 760 * k, 0.12, 0.09); tone('sine', 2400 * k, 1800 * k, 0.16, 0.12); hiss('highpass', 3000, 2000, 1, 0.3, 0.002, 0.05); tone('sine', 150, 70, 0.4, 0.08); },
    craft() { [0, 0.13, 0.26].forEach(d => { tone('sine', 260, 120, 0.6, 0.08, d); hiss('bandpass', 1500, 900, 2, 0.25, 0.002, 0.05, d); }); tone('triangle', 784, 784, 0.18, 0.3, 0.38); tone('triangle', 1175, 1175, 0.16, 0.4, 0.46); },
    place() { tone('sine', 220, 90, 0.8, 0.12); hiss('lowpass', 800, 300, 0.8, 0.35, 0.003, 0.12); },
    lift() { tone('sine', 380, 760, 0.2, 0.12); },
    nope() { tone('square', 200, 170, 0.07, 0.12); },
    crack() { tone('square', 620, 180, 0.16, 0.11); tone('triangle', 300, 90, 0.3, 0.12, 0.05); tone('square', 900, 400, 0.06, 0.06, 0.12); },
    open() { tone('triangle', 660, 990, 0.12, 0.12); },
    crumble() { hiss('lowpass', 900, 200, 0.7, 0.5, 0.01, 0.4); tone('sine', 90, 50, 0.5, 0.3); },
    creak() { tone('sawtooth', 110, 70, 0.08, 0.5); hiss('bandpass', 600, 300, 4, 0.12, 0.05, 0.4); },
    thud() { tone('sine', 80, 34, 1.0, 0.45); hiss('lowpass', 500, 120, 0.7, 0.55, 0.004, 0.35); },
    pop(n) { const f = 520 * Math.pow(1.06, Math.min(n, 12)); tone('sine', f, f * 1.6, 0.25, 0.09); },
    splash() { hiss('lowpass', 1400, 400, 0.5, 0.25, 0.15, 0.6); },
    grow() { tone('sine', 400, 900, 0.12, 0.25); },
    clack(v = 1) { [0, 0.085].forEach(d => { tone('square', 2300, 1700, 0.05 * v, 0.03, d); hiss('highpass', 4200, 3200, 2, 0.22 * v, 0.001, 0.025, d); }); },
    pinch() { tone('sawtooth', 640, 260, 0.13, 0.1); [0, 0.05].forEach(d => tone('square', 2500, 1800, 0.08, 0.03, d)); },
    bonk(hard, prog = 0) { tone('sine', 430 * (1 + prog * 0.3), 150, 0.75, 0.13); hiss('bandpass', 1300, 600, 1.5, 0.3, 0.002, 0.06); if (hard) [0, 0.05].forEach(d => tone('square', 2400, 1700, 0.07, 0.03, d)); },
    ouch() { tone('triangle', 620, 300, 0.3, 0.2); tone('sine', 180, 90, 0.5, 0.15); },
    // Bogdog: a low grumble, a gruff little bark, a chomp, a yelp when bonked, huffing, and a frustrated yip
    growl(v = 1) {
      if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(96, t); o.frequency.linearRampToValueAtTime(78, t + 0.5);
      lfo.frequency.value = 23; lg.gain.value = 14; lfo.connect(lg).connect(o.frequency);
      f.type = 'lowpass'; f.frequency.value = 520; env(g, t, 0.06, 0.16 * v, 0.5);
      o.connect(f).connect(g).connect(master); o.start(t); lfo.start(t); o.stop(t + 0.62); lfo.stop(t + 0.62);
    },
    bark() { tone('sawtooth', 300, 170, 0.14, 0.12); tone('triangle', 420, 240, 0.12, 0.1); hiss('bandpass', 900, 500, 1.2, 0.12, 0.004, 0.08); tone('sawtooth', 280, 160, 0.1, 0.1, 0.16); },
    chomp(v = 1) { tone('square', 300, 110, 0.12 * v, 0.07); hiss('lowpass', 1600, 400, 1, 0.3 * v, 0.002, 0.06); tone('sine', 140, 70, 0.4 * v, 0.08, 0.05); },
    yelp(prog = 0) { const k = 1 + prog * 0.3; tone('triangle', 760 * k, 1150 * k, 0.1, 0.09, 0.04); },
    huff(v = 1) { hiss('lowpass', 900, 400, 0.7, 0.16 * v, 0.03, 0.14); },
    yip() { tone('triangle', 820, 1100, 0.12, 0.07); tone('triangle', 900, 1250, 0.12, 0.08, 0.11); },
    heal() { tone('triangle', 880, 1320, 0.12, 0.18); },
    faint() { [523, 440, 349, 262].forEach((f, i) => tone('triangle', f, f * 0.98, 0.16, 0.35, i * 0.16)); },
    poof() { hiss('lowpass', 1700, 300, 0.6, 0.45, 0.01, 0.35); chime(); },
    shut() { tone('sine', 300, 140, 0.6, 0.1); hiss('lowpass', 900, 300, 0.8, 0.3, 0.003, 0.08); },
    dawn() { [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.15, 0.5, i * 0.12)); },
    // your unicorn
    whistle() { tone('sine', 1180, 1520, 0.2, 0.13); tone('sine', 1480, 1980, 0.22, 0.24, 0.17); },
    neigh(v = 1, delay = 0) { // a short, cute whinny: up, then a wobbly slide down, then a little snort
      if (!ctx) return; const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(640, t); o.frequency.exponentialRampToValueAtTime(1180, t + 0.09); o.frequency.exponentialRampToValueAtTime(600, t + 0.68);
      lfo.frequency.value = 13; lg.gain.value = 60; lfo.connect(lg).connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2 * v, t + 0.03); g.gain.setValueAtTime(0.2 * v, t + 0.42); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
      o.connect(g).connect(master); o.start(t); lfo.start(t); o.stop(t + 0.76); lfo.stop(t + 0.76);
      hiss('bandpass', 900, 450, 1, 0.14 * v, 0.01, 0.12, delay + 0.7);
    },
    clop(v = 1) { tone('sine', 430, 250, 0.2 * v, 0.045); hiss('highpass', 2600, 1800, 1.5, 0.08 * v, 0.001, 0.03); },
    leap() { hiss('bandpass', 400, 2200, 1.1, 0.2, 0.08, 0.3); [784, 988, 1175, 1568].forEach((f, i) => tone('triangle', f, f, 0.12, 0.2, 0.05 + i * 0.07)); },
    land() { tone('sine', 130, 55, 0.7, 0.2); hiss('lowpass', 700, 200, 0.7, 0.35, 0.004, 0.2); chime(); },
    pluck() { tone('triangle', 880, 1320, 0.16, 0.12); tone('triangle', 1760, 1760, 0.1, 0.25, 0.08); },
    ding() { tone('triangle', 1568, 1568, 0.12, 0.25); tone('triangle', 2093, 2093, 0.09, 0.3, 0.06); },
    hearts() { [1047, 1319, 1568].forEach((f, i) => tone('sine', f, f * 1.02, 0.12, 0.22, i * 0.08)); },
    // the phone
    phone() { tone('triangle', 880, 1320, 0.12, 0.1); tone('triangle', 1320, 1760, 0.1, 0.12, 0.07); },
    ping() { tone('sine', 1568, 1568, 0.14, 0.15); tone('sine', 2093, 2093, 0.14, 0.25, 0.12); },
    coin() { [1319, 1760, 2349].forEach((f, i) => tone('triangle', f, f, 0.14, 0.18, i * 0.06)); hiss('highpass', 5000, 4000, 2, 0.08, 0.002, 0.1); },
    // the campfire
    sizzle(tea) {
      if (tea) { hiss('bandpass', 2400, 3600, 3, 0.07, 0.06, 0.35); tone('sine', 1100, 1500, 0.03, 0.3); return; }
      for (let i = 0; i < 4; i++) hiss('highpass', 5200, 3000, 0.7, 0.13, 0.002, 0.03 + Math.random() * 0.05, i * 0.07 + Math.random() * 0.04);
      hiss('bandpass', 3200, 2200, 1, 0.07, 0.04, 0.3);
    },
    crackle() { hiss('bandpass', 1900, 900, 4, 0.07, 0.001, 0.035); if (Math.random() < 0.5) hiss('bandpass', 2600, 1200, 5, 0.05, 0.001, 0.025, 0.07); },
    ignite() { hiss('lowpass', 300, 2200, 0.8, 0.35, 0.12, 0.4); tone('sine', 120, 260, 0.3, 0.35); },
    eat() { [0, 0.13, 0.26].forEach(d => { tone('sine', 320, 170, 0.35, 0.06, d); hiss('lowpass', 1400, 600, 1, 0.18, 0.003, 0.05, d); }); },
    sip() { tone('sine', 420, 980, 0.14, 0.32); hiss('bandpass', 1800, 3200, 2, 0.07, 0.05, 0.25); [1319, 1760].forEach((f, i) => tone('triangle', f, f, 0.1, 0.25, 0.4 + i * 0.1)); },
    // your guide: a soft two-note hoot, and tiny blips as the words type out
    hoot() { tone('sine', 520, 470, 0.16, 0.22); tone('sine', 470, 400, 0.16, 0.3, 0.24); },
    // the Emperor: two short, unimpressed honks
    honk() { tone('square', 340, 290, 0.06, 0.12); hiss('bandpass', 900, 700, 6, 0.08, 0.005, 0.1); tone('square', 300, 240, 0.06, 0.18, 0.17); hiss('bandpass', 800, 600, 6, 0.08, 0.005, 0.14, 0.17); },
    blip() { tone('triangle', 560 + Math.random() * 160, 520, 0.05, 0.05); },
    stamp() { tone('sine', 150, 60, 0.9, 0.15); hiss('lowpass', 1200, 300, 0.8, 0.4, 0.003, 0.1); tone('triangle', 988, 988, 0.12, 0.25, 0.14); tone('triangle', 1319, 1319, 0.12, 0.3, 0.22); }
  };
})();
function buzz(p) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } }

/* ---------------- HUD ---------------- */
const $ = id => document.getElementById(id);
const placeEl = $('place'), act = $('act'), ico = $('ico'), fadeEl = $('fade'), voyEl = $('voy');
const joyEl = $('joy'), knob = joyEl.firstElementChild, hint = $('hint'), dayEl = $('day'), dayPill = $('dayp'), orbEl = $('orb'), sunOrb = $('sunorb'), moonOrb = $('moonorb'), starsEl = $('stars'), nightEl = $('night');
const touchy = window.matchMedia && matchMedia('(pointer:coarse)').matches;
// a five-pointed star as an SVG path (for starflowers and the flower crown)
function starPath(cx, cy, R, r) { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + (cx + Math.cos(a) * q).toFixed(1) + ' ' + (cy + Math.sin(a) * q).toFixed(1) + ' '; } return d + 'Z'; }
const ICONS = {
  // Dec 21: the Shovelboard, a shuffleboard cue with a scoop on the end (the action button while you dig)
  shovel: '<g transform="translate(29 25) scale(.8) translate(-27 -27) rotate(-38 27 27)"><path d="M25 2 H29 V37 H25 Z" fill="#e8c08a" stroke="#4a2850" stroke-width="2.6" stroke-linejoin="round"/><path d="M25 6 H29 M25 10 H29" stroke="#ff4f9a" stroke-width="2.4"/><path d="M12 52 C11 37 43 37 42 52 L36 52 C36 44 18 44 18 52 Z" fill="#7fd0e6" stroke="#4a2850" stroke-width="2.6" stroke-linejoin="round"/><path d="M24 37 C24 40 30 40 30 37" fill="none" stroke="#4a2850" stroke-width="2.2"/></g>',
  talk: '<path d="M8 13 C8 9 11 6 15 6 H39 C43 6 46 9 46 13 V30 C46 34 43 37 39 37 H25 L14 47 L16 37 H15 C11 37 8 34 8 30 Z" fill="#fff6ee" stroke="#4a2850" stroke-width="4" stroke-linejoin="round"/><circle cx="18" cy="22" r="3.2" fill="#4a2850"/><circle cx="27" cy="22" r="3.2" fill="#ff4f9a"/><circle cx="36" cy="22" r="3.2" fill="#4a2850"/>',
  axe: toolIcon('axe'),
  pick: toolIcon('pick'),
  anchor: '<circle cx="27" cy="12" r="5" fill="#fff6ee" stroke="#4a2850" stroke-width="4"/><path d="M27 17 V45 M17 24 H37 M10 32 C12 42 20 46 27 46 C34 46 42 42 44 32" fill="none" stroke="#4a2850" stroke-width="4.5" stroke-linecap="round"/>',
  hammer: '<path d="M23 46 L31 22" stroke="#4a2850" stroke-width="8" stroke-linecap="round"/><path d="M23 46 L31 22" stroke="#9a6b4a" stroke-width="4" stroke-linecap="round"/><rect x="17" y="9" width="26" height="13" rx="4" transform="rotate(18 30 15)" fill="#eef0f6" stroke="#4a2850" stroke-width="3"/>',
  place: '<rect x="9" y="30" width="36" height="14" rx="4" fill="#d7f4e3" stroke="#4a2850" stroke-width="3"/><path d="M27 7 V27 M17 17 H37" stroke="#4a2850" stroke-width="5.5" stroke-linecap="round"/>',
  pickup: '<rect x="9" y="30" width="36" height="14" rx="4" fill="#fff0b3" stroke="#4a2850" stroke-width="3"/><path d="M27 27 V8 M18 16 L27 7 L36 16" fill="none" stroke="#4a2850" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  check: '<path d="M12 28 L23 39 L43 15" fill="none" stroke="#4a2850" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>',
  bonk: '<path d="M27 4 L32 17 L46 12 L38 24 L50 32 L35 34 L37 49 L27 39 L17 49 L19 34 L4 32 L16 24 L8 12 L22 17 Z" fill="#ffc93d" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><path d="M22 25 L25 29 M32 25 L29 29" stroke="#4a2850" stroke-width="3" stroke-linecap="round"/>',
  chest: '<rect x="8" y="27" width="38" height="20" rx="4" fill="#e2b07e" stroke="#4a2850" stroke-width="3"/><path d="M19 27 V47 M35 27 V47" stroke="#c98a5a" stroke-width="3"/><path d="M6 20 C6 4 48 4 48 20 Z" transform="rotate(-14 8 20)" fill="#ff9478" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><circle cx="27" cy="30" r="3.5" fill="#ffc93d" stroke="#4a2850" stroke-width="2"/>',
  gloves: `<g transform="translate(1 -3)"><path d="${CLAW_PATH}" fill="#ff9478" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><circle cx="31" cy="11.5" r="2" fill="#fff"/><circle cx="40" cy="22" r="1.7" fill="#fff"/><path d="M8 41 L27 47 L24 54 L5 48 Z" fill="#ffc2ae" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M10 45 L24 49.5" stroke="#ff9478" stroke-width="2.2" stroke-linecap="round"/></g>`,
  gear: toolIcon('pick', 'translate(54 0) scale(-1 1) translate(4 4) scale(.85) rotate(40 27 29)') + toolIcon('axe', 'translate(4 4) scale(.85) rotate(40 27 29)'),
  uni: '<circle cx="15" cy="21" r="6.5" fill="#ff9cc6" stroke="#4a2850" stroke-width="2.5"/><circle cx="12" cy="31" r="6.5" fill="#ffc29a" stroke="#4a2850" stroke-width="2.5"/><circle cx="14" cy="41" r="6" fill="#ffe58a" stroke="#4a2850" stroke-width="2.5"/><circle cx="19" cy="48" r="5" fill="#9fe3b9" stroke="#4a2850" stroke-width="2.5"/><path d="M29 18 L39 3 L34 20 Z" fill="#ffd66b" stroke="#4a2850" stroke-width="2.5" stroke-linejoin="round"/><path d="M31.5 14 L36 12.5 M33 9.5 L37 8" stroke="#4a2850" stroke-width="1.6" stroke-linecap="round"/><path d="M26 20 L23 9 L31 16 Z" fill="#fffafd" stroke="#4a2850" stroke-width="2.5" stroke-linejoin="round"/><path d="M18 51 C17 39 18 28 24 21 C29 15 37 16 42 22 C46 26 50 30 48 35 C46 40 39 41 34 39 C32 43 32 47 33 51 Z" fill="#fffafd" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><ellipse cx="43.5" cy="34.5" rx="5" ry="4.3" fill="#ffe3ef"/><circle cx="45.5" cy="33.5" r="1.2" fill="#4a2850"/><ellipse cx="33" cy="27.5" rx="2.7" ry="3.5" fill="#4a2850"/><circle cx="34" cy="26.2" r="1" fill="#fff"/><ellipse cx="37" cy="33.5" rx="3" ry="1.8" fill="#ffb3c8"/><circle cx="26" cy="19" r="4.2" fill="#c9a8ff" stroke="#4a2850" stroke-width="2.2"/>',
  off: '<path d="M27 7 V34 M16 24 L27 35 L38 24" fill="none" stroke="#4a2850" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 46 H45" stroke="#4a2850" stroke-width="5" stroke-linecap="round"/><path d="M14 46 H40" stroke="#a8d98a" stroke-width="2" stroke-linecap="round"/>',
  jump: '<path d="M7 44 A20 20 0 0 1 47 44" fill="none" stroke="#4a2850" stroke-width="8.5"/><path d="M7 44 A20 20 0 0 1 47 44" fill="none" stroke="#ff9cc6" stroke-width="4.5"/><path d="M13 44 A14 14 0 0 1 41 44" fill="none" stroke="#4a2850" stroke-width="8.5"/><path d="M13 44 A14 14 0 0 1 41 44" fill="none" stroke="#ffe58a" stroke-width="4.5"/><path d="M19 44 A8 8 0 0 1 35 44" fill="none" stroke="#4a2850" stroke-width="8.5"/><path d="M19 44 A8 8 0 0 1 35 44" fill="none" stroke="#9fd4ff" stroke-width="4.5"/><path d="M45 5 L47 11 L53 13 L47 15 L45 21 L43 15 L37 13 L43 11 Z" fill="#fff6ee" stroke="#4a2850" stroke-width="2" stroke-linejoin="round"/>',
  bloom: '<path d="M27 50 V28" stroke="#4a2850" stroke-width="6" stroke-linecap="round"/><path d="M27 50 V28" stroke="#68c06e" stroke-width="2.5" stroke-linecap="round"/><path d="M27 42 C21 36 14 38 12 41 C17 45 23 45 27 42 Z" fill="#7fcf7a" stroke="#4a2850" stroke-width="2.4" stroke-linejoin="round"/><path d="' + starPath(27, 19, 15, 6.5) + '" fill="#ffe36b" stroke="#4a2850" stroke-width="2.8" stroke-linejoin="round"/><circle cx="27" cy="19.5" r="4" fill="#ff9cc6" stroke="#4a2850" stroke-width="2"/>',
  sleep: '<path d="M25 8 A17 17 0 1 0 44 33 A13 13 0 1 1 25 8 Z" fill="#fff0b3" stroke="#4a2850" stroke-width="3.2" stroke-linejoin="round"/><path d="M33 9 H42 L33 19 H42 M43 23 H49 L43 30 H49" fill="none" stroke="#4a2850" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
};
ICONS.cook = '<path d="M9 47 L45 38 M9 38 L45 47" stroke="#4a2850" stroke-width="7" stroke-linecap="round"/><path d="M9 47 L45 38 M9 38 L45 47" stroke="#c98a5a" stroke-width="3.5" stroke-linecap="round"/>' + '<path d="M27 6 C31 15 40 18 40 30 C40 38 34 43 27 43 C20 43 14 38 14 30 C14 23 19 20 20 13 C23 17 24 20 25 22 C26 16 25 11 27 6 Z" fill="#ffa94d" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><path d="M27 22 C30 27 33 29 33 34 C33 38 30 41 27 41 C24 41 21 38 21 34 C21 30 25 28 27 22 Z" fill="#ffe36b" stroke="#4a2850" stroke-width="2.2" stroke-linejoin="round"/>';
ICONS.light = '<path d="M9 47 L45 38 M9 38 L45 47" stroke="#4a2850" stroke-width="7" stroke-linecap="round"/><path d="M9 47 L45 38 M9 38 L45 47" stroke="#c98a5a" stroke-width="3.5" stroke-linecap="round"/><path d="M12 30 L15 15 L27 9 L39 14 L41 27 L31 37 L17 37 Z" fill="#7d7896" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><path d="M40 4 L42 9 L47 10 L42 12 L40 17 L38 12 L33 10 L38 9 Z" fill="#ffe36b" stroke="#4a2850" stroke-width="1.6" stroke-linejoin="round"/>';
const LABEL = { shovel: 'Dig', talk: 'Talk', light: 'Campfire', cook: 'Cook', axe: 'Chop', pick: 'Mine', anchor: 'Sail', hammer: 'Craft', place: 'Place', pickup: 'Pick up', bonk: 'Bonk', gloves: 'Bonk', chest: 'Open chest', sleep: 'Sleep', gear: 'Gear', uni: 'Ride', off: 'Hop off', jump: 'Leap the river', bloom: 'Pick' };
// pictures of items, for the bar, the chest and the workbench
const big = inner => '<g transform="translate(2 2) scale(1.47)">' + inner + '</g>';
const ITEM_SVG = {
  shovel: '<g transform="translate(29 25) scale(.8) translate(-27 -27) rotate(-38 27 27)"><path d="M25 2 H29 V37 H25 Z" fill="#e8c08a" stroke="#4a2850" stroke-width="2.6" stroke-linejoin="round"/><path d="M25 6 H29 M25 10 H29" stroke="#ff4f9a" stroke-width="2.4"/><path d="M12 52 C11 37 43 37 42 52 L36 52 C36 44 18 44 18 52 Z" fill="#7fd0e6" stroke="#4a2850" stroke-width="2.6" stroke-linejoin="round"/><path d="M24 37 C24 40 30 40 30 37" fill="none" stroke="#4a2850" stroke-width="2.2"/></g>',
  // Dec 21: the plaza sign Owliver hands you (a board on two posts with a star)
  plazaSign: '<path d="M17 30 V49 M37 30 V49" stroke="#4a2850" stroke-width="7" stroke-linecap="round"/><path d="M17 30 V49 M37 30 V49" stroke="#c98a5a" stroke-width="3.5" stroke-linecap="round"/><rect x="6" y="9" width="42" height="23" rx="4" fill="#e8c08a" stroke="#4a2850" stroke-width="3"/><path d="M27 12.5 L29.6 17.8 L35.4 18.5 L31.2 22.4 L32.3 28 L27 25.2 L21.7 28 L22.8 22.4 L18.6 18.5 L24.4 17.8 Z" fill="#ffc93d" stroke="#4a2850" stroke-width="2" stroke-linejoin="round"/>',
  // toy 15: the Emperor's throne (a gift: carried in your bar, handed over by talking to him)
  throne: big('<path d="M8 30 V8 C8 3 26 3 26 8 V30" fill="#e2b07e" stroke="#4a2850" stroke-width="2.5" stroke-linejoin="round"/><path d="M11 10 C11 6 23 6 23 10" fill="none" stroke="#f2b93b" stroke-width="2.5" stroke-linecap="round"/><circle cx="17" cy="12" r="2.6" fill="#ffb8d6" stroke="#4a2850" stroke-width="1.6"/><rect x="5" y="18" width="24" height="7" rx="2.5" fill="#c8324a" stroke="#4a2850" stroke-width="2.5"/><path d="M8 25 V31 M26 25 V31" stroke="#4a2850" stroke-width="3" stroke-linecap="round"/><path d="M4 31 H30" stroke="#4a2850" stroke-width="2.5" stroke-linecap="round"/>'),
  wood: big('<rect x="3" y="11" width="26" height="12" rx="6" fill="#c98a5a" stroke="#4a2850" stroke-width="2.5"/><ellipse cx="27" cy="17" rx="4" ry="6" fill="#f3d3a4" stroke="#4a2850" stroke-width="2.5"/><circle cx="27" cy="17" r="1.6" fill="#c98a5a"/>'),
  // a little heap of sand, with a shell in it (it had no picture before the item art pass)
  sand: `<path d="M4 44 C8 31 17 22 27 22 C37 22 46 31 50 44 Z" fill="${hex(P.sand)}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M12 36 C17 31 22 29 26 29" stroke="#fffaf0" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="20" cy="38" r="1.4" fill="#d8b878"/><circle cx="31" cy="34" r="1.3" fill="#d8b878"/><circle cx="38" cy="39" r="1.4" fill="#d8b878"/><path d="M33 44 C33 39 41 39 41 44 Z" fill="#ffc2ae" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
  stone: big('<path d="M7 24 L5 16 L11 9 L21 8 L28 14 L29 23 L21 27 L12 27 Z" fill="#c3bfd6" stroke="#4a2850" stroke-width="2.5" stroke-linejoin="round"/><path d="M11 13 L16 12" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>'),
  crystal: big('<path d="M17 3 L27 14 L17 31 L7 14 Z" fill="#ff9cd0" stroke="#4a2850" stroke-width="2.5" stroke-linejoin="round"/><path d="M7 14 H27 M17 3 V31" stroke="#4a2850" stroke-width="1.6"/>'),
  // a crab leg, cracked open at the end (item art pass, Dec 21: the old round fillet didn't read as crab)
  meat: `<path d="M7 46 L19 36 L33 16" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 46 L19 36" stroke="#ff7466" stroke-width="7" stroke-linecap="round"/><path d="M19 36 L33 16" stroke="#ff9478" stroke-width="7" stroke-linecap="round"/><path d="M12 38 L9 34 M27 22 L23 20" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><circle cx="19" cy="36" r="5.2" fill="#ff7466" stroke="${INK}" stroke-width="2.6"/><path d="M28 15 C28 8 34 4 40 6 C44 3 49 6 48 10.5 C52 13 50 19 45.5 19 C44.5 24 37 25 34.5 21 C30 21 27 19 28 15 Z" fill="#fff0e6" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M35 12 C38 10.5 41 11.5 43 13.5 M37 17 C39 16.5 41 17 42 18" stroke="#ff9cb0" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  claw: `<path d="${CLAW_PATH}" fill="#ff9478" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M17 40 C19 33 23 28 28 25" stroke="#ff7466" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="31" cy="11.5" r="2" fill="#fff"/><circle cx="40" cy="22" r="1.7" fill="#fff"/>`,
  shellIntact: '<path d="M14 22 L11 15 M40 22 L43 15" stroke="#4a2850" stroke-width="3.5" stroke-linecap="round"/><path d="M5 36 C5 15 49 15 49 36 C40 41 14 41 5 36 Z" fill="#ff9478" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><circle cx="19" cy="27" r="3.2" fill="#ffc2ae"/><circle cx="30" cy="23" r="2.6" fill="#ffc2ae"/><circle cx="37" cy="30" r="2.2" fill="#ffc2ae"/>',
  shellCracked: '<path d="M4 37 C4 22 14 16 24 16 L20 24 L26 29 L21 40 C13 40 7 39 4 37 Z" fill="#ffc2ae" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><path d="M29 15 C40 16 50 23 50 36 C44 40 34 41 26 41 L31 29 L25 24 Z" fill="#ffc2ae" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/>',
  chest: '<rect x="8" y="26" width="38" height="21" rx="4" fill="#e2b07e" stroke="#4a2850" stroke-width="3"/><path d="M19 26 V47 M35 26 V47" stroke="#c98a5a" stroke-width="3"/><path d="M6 27 C6 9 48 9 48 27 Z" fill="#ff9478" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><circle cx="20" cy="19" r="2.5" fill="#ffc2ae"/><circle cx="32" cy="16" r="2" fill="#ffc2ae"/><circle cx="27" cy="30" r="3.5" fill="#ffc93d" stroke="#4a2850" stroke-width="2"/>',
  axe2: toolIcon('axe2'),
  fence: '<path d="M5 22 H49 M5 34 H49" stroke="#4a2850" stroke-width="7" stroke-linecap="round"/><path d="M5 22 H49 M5 34 H49" stroke="#fff1e0" stroke-width="3.5" stroke-linecap="round"/><path d="M12 46 V16 L16 11 L20 16 V46 Z M34 46 V16 L38 11 L42 16 V46 Z" fill="#fff1e0" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/>',
  lamp: '<circle cx="27" cy="18" r="13" fill="#ff7fbf" opacity=".28"/><path d="M27 30 V47 M20 48 H34" stroke="#4a2850" stroke-width="4.5" stroke-linecap="round"/><path d="M17 12 L27 5 L37 12 Z" fill="#8b6a9a" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><rect x="19" y="12" width="16" height="17" rx="3" fill="#fff6ee" stroke="#4a2850" stroke-width="3"/><path d="M27 14 L31 20 L27 27 L23 20 Z" fill="#ff7fbf" stroke="#4a2850" stroke-width="2"/>',
  // a bed side on: tall headboard, pillow, blanket, short footboard (the cracked shells make the headboard)
  bed: `<path d="M6 47 V14 C6 9 13 9 13 14 V47" fill="#ffc2ae" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M9.5 15 L8.5 20 L11 23 L9.5 28" fill="none" stroke="${INK}" stroke-width="1.8"/><path d="M41 47 V30 C41 26 48 26 48 30 V47" fill="#ffc2ae" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><rect x="11" y="31" width="32" height="10" rx="3" fill="#fff" stroke="${INK}" stroke-width="2.6"/><rect x="13" y="24" width="12" height="8" rx="4" fill="#fff6ee" stroke="${INK}" stroke-width="2.4"/><path d="M22 30 C28 27 36 27 42 29 V41 H22 Z" fill="#ff94c2" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M22 35 H42" stroke="#fff6ee" stroke-width="2" stroke-dasharray="3 3"/><path d="M11 41 H43" stroke="${INK}" stroke-width="3"/>`,
  starflower: ICONS.bloom,
  crown: '<path d="M8 33 C8 41 46 41 46 33 C46 26 8 26 8 33 Z" fill="none" stroke="#4a2850" stroke-width="8"/><path d="M8 33 C8 41 46 41 46 33 C46 26 8 26 8 33 Z" fill="none" stroke="#7fcf7a" stroke-width="4"/>' +
    [[10, 29, '#ffe36b'], [19, 24, '#ff9cc6'], [27, 22.5, '#ffe36b'], [35, 24, '#ff9cc6'], [44, 29, '#ffe36b'], [27, 41, '#c9a8ff']].map(([x, y, c]) => '<path d="' + starPath(x, y, 7.5, 3.4) + '" fill="' + c + '" stroke="#4a2850" stroke-width="2" stroke-linejoin="round"/>').join(''),
  flint: '<path d="M10 33 L14 16 L28 8 L43 14 L46 30 L35 44 L18 45 Z" fill="#7d7896" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><path d="M14 16 L26 24 L28 8 M26 24 L46 30 M26 24 L18 45" fill="none" stroke="#4a2850" stroke-width="1.8" opacity=".55"/><path d="M19 17 L25 13" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M44 6 L46 11 L51 12 L46 14 L44 19 L42 14 L37 12 L42 11 Z" fill="#ffe36b" stroke="#4a2850" stroke-width="1.6" stroke-linejoin="round"/>',
  campfire: '<g transform="translate(0 -3)"><path d="M27 6 C31 15 40 18 40 30 C40 38 34 43 27 43 C20 43 14 38 14 30 C14 23 19 20 20 13 C23 17 24 20 25 22 C26 16 25 11 27 6 Z" fill="#ffa94d" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><path d="M27 22 C30 27 33 29 33 34 C33 38 30 41 27 41 C24 41 21 38 21 34 C21 30 25 28 27 22 Z" fill="#ffe36b" stroke="#4a2850" stroke-width="2.2" stroke-linejoin="round"/></g><path d="M6 47 L48 38 M6 38 L48 47" stroke="#4a2850" stroke-width="7" stroke-linecap="round"/><path d="M6 47 L48 38 M6 38 L48 47" stroke="#c98a5a" stroke-width="3.5" stroke-linecap="round"/>',
  // a whole cooked crab, steaming
  crabCooked: `<path d="M19 13 C18 9 21 7 19 3 M27 13 C26 9 29 7 27 3 M35 13 C34 9 37 7 35 3" fill="none" stroke="#c9b8d8" stroke-width="2.4" stroke-linecap="round"/>` + [-1, 1].map(sd => { const leg = `M${27 + sd * 13} 34 L${27 + sd * 22} 30 M${27 + sd * 13} 38 L${27 + sd * 22} 39 M${27 + sd * 12} 42 L${27 + sd * 19} 47`; return `<path d="${leg}" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/><path d="${leg}" stroke="#e8563c" stroke-width="2.4" stroke-linecap="round"/>`; }).join('') + `<path d="M15 30 C9 26 5 22 6 16 C9 15 12 17 13 20 C14 16 17 14 20 16 C19 21 18 26 20 29 Z" fill="#e8563c" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M39 30 C45 26 49 22 48 16 C45 15 42 17 41 20 C40 16 37 14 34 16 C35 21 36 26 34 29 Z" fill="#e8563c" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><ellipse cx="27" cy="37" rx="15" ry="10" fill="#ff6a4d" stroke="${INK}" stroke-width="3"/><path d="M16 35 C22 31 32 31 38 35" stroke="#ffb07a" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="22" cy="40" r="1.8" fill="${INK}"/><circle cx="32" cy="40" r="1.8" fill="${INK}"/>`,
  tea: '<path d="M21 12 C19 8 23 6 21 2 M31 12 C29 8 33 6 31 2" fill="none" stroke="#4a2850" stroke-width="2.2" stroke-linecap="round" opacity=".5"/><path d="M38 22 C48 21 49 34 37 35" fill="none" stroke="#4a2850" stroke-width="7"/><path d="M38 22 C48 21 49 34 37 35" fill="none" stroke="#fff" stroke-width="3"/><path d="M8 17 H42 L39 40 C38 45 33 47 25 47 C17 47 12 45 11 40 Z" fill="#fff" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><path d="M10 21 H40" stroke="#ffd98a" stroke-width="5"/><path d="' + starPath(25, 33, 8, 3.6) + '" fill="#ffe36b" stroke="#4a2850" stroke-width="2" stroke-linejoin="round"/>',
  // a stretched pelt: four leg tabs, so it reads as a hide even in solid black
  hide: `<path d="M14 11 C19 14 23 14 27 12 C31 14 35 14 40 11 L48 5 L46 16 C44 21 44 27 46 31 L49 45 L39 40.5 C35 43.5 19 43.5 15 40.5 L5 45 L8 31 C10 27 10 21 8 16 L6 5 Z" fill="#b88a66" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M20 20 C25 16 31 17 35 21 C33 26 26 28 20 25 Z" fill="#9cc77c" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><circle cx="20" cy="33" r="2.3" fill="#94705a"/><circle cx="33" cy="35" r="1.8" fill="#94705a"/>`,
  // the hide once dried: the same pelt, trimmed tidy and stitched round the edge
  leather: `<path d="M13 10 C19 12.5 35 12.5 41 10 L46 8 L45 15 C43.5 21 43.5 29 45 35 L46.5 44 L40 42.5 C34 45 20 45 14 42.5 L7.5 44 L9 35 C10.5 29 10.5 21 9 15 L8 8 Z" fill="#d9a36e" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M14.5 16 C20 18 34 18 39.5 16 C38.5 24 38.5 30 39.5 37.5 C34 39.5 20 39.5 14.5 37.5 C15.5 30 15.5 24 14.5 16 Z" fill="none" stroke="#fff1e0" stroke-width="2.2" stroke-dasharray="3 3" stroke-linecap="round"/>`,
  bogMeat: '<path d="M33 25 L45 13" stroke="#4a2850" stroke-width="8" stroke-linecap="round"/><path d="M33 25 L45 13" stroke="#fff8e4" stroke-width="4" stroke-linecap="round"/><circle cx="45" cy="10" r="4" fill="#fff8e4" stroke="#4a2850" stroke-width="2.5"/><circle cx="48" cy="14" r="4" fill="#fff8e4" stroke="#4a2850" stroke-width="2.5"/><path d="M8 33 C5 21 17 14 28 18 C38 21 40 33 34 40 C27 47 11 45 8 33 Z" fill="#ff9ea6" stroke="#4a2850" stroke-width="3"/><path d="M14 30 C19 26 26 26 31 30" stroke="#fff0e6" stroke-width="3" fill="none" stroke-linecap="round"/>',
  bogCooked: '<path d="M33 25 L45 13" stroke="#4a2850" stroke-width="8" stroke-linecap="round"/><path d="M33 25 L45 13" stroke="#fff8e4" stroke-width="4" stroke-linecap="round"/><circle cx="45" cy="10" r="4" fill="#fff8e4" stroke="#4a2850" stroke-width="2.5"/><circle cx="48" cy="14" r="4" fill="#fff8e4" stroke="#4a2850" stroke-width="2.5"/><path d="M8 33 C5 21 17 14 28 18 C38 21 40 33 34 40 C27 47 11 45 8 33 Z" fill="#e0954f" stroke="#4a2850" stroke-width="3"/><path d="M13 28 L18 24 M18 34 L25 28 M24 39 L31 33" stroke="#a8613a" stroke-width="3" stroke-linecap="round"/><path d="M5 13 C4 9 7 8 6 4 M12 12 C11 8 14 7 13 3" fill="none" stroke="#4a2850" stroke-width="2" stroke-linecap="round" opacity=".45"/>',
  fang: '<path d="M18 46 C16 34 19 18 30 6 C34 18 37 32 34 46 C29 49 22 49 18 46 Z" fill="#fff8e4" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/><path d="M25 40 C24 31 26 22 29 15" stroke="#e8d4b4" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M40 10 L42 15 L47 16 L42 18 L40 23 L38 18 L33 16 L38 15 Z" fill="#ffe14d" stroke="#4a2850" stroke-width="1.6" stroke-linejoin="round"/>',
  // toy 14: crab shell armor, a shell chest plate with straps and a little helmet
  shellArmor: '<path d="M17 21 L11 14 M37 21 L43 14" stroke="#4a2850" stroke-width="3" stroke-linecap="round"/><circle cx="11" cy="13" r="2.6" fill="#4a2850"/><circle cx="43" cy="13" r="2.6" fill="#4a2850"/>' +
    '<path d="M8 30 C8 15 46 15 46 30 L44 40 C38 49 16 49 10 40 Z" fill="#ff7466" stroke="#4a2850" stroke-width="3" stroke-linejoin="round"/>' +
    '<path d="M10 30 C20 34 34 34 44 30" fill="none" stroke="#ff9478" stroke-width="3.5" stroke-linecap="round"/><circle cx="20" cy="25" r="3" fill="#ffc2ae"/><circle cx="32" cy="23" r="2.4" fill="#ffc2ae"/><circle cx="27" cy="39" r="2.6" fill="#ffc2ae"/><path d="M14 23 C15 21 17 20 19 20" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  axe: ICONS.axe, pick: ICONS.pick, gloves: ICONS.gloves,
  crate: '<rect x="10" y="12" width="34" height="32" rx="4" fill="#e2b07e" stroke="#4a2850" stroke-width="3"/><path d="M10 28 H44 M27 12 V44" stroke="#4a2850" stroke-width="2.5"/>'
};
const itemSvg = id => '<svg viewBox="0 0 54 54" aria-hidden="true">' + (ITEM_SVG[id] || ITEM_SVG.crate) + '</svg>';
let iconNow = '';
function setIcon(k, state) { // state: 'ready' | 'idle' | 'gone' | 'busy'
  if (iconNow !== k) { ico.innerHTML = ICONS[k]; iconNow = k; act.setAttribute('aria-label', LABEL[k]); }
  act.classList.toggle('ready', state === 'ready'); act.classList.toggle('idle', state === 'idle'); act.classList.toggle('gone', state === 'gone');
}
const kit = L.newKit(); // your gear: one slot per job (axe, pickaxe, weapon); what's on there takes no bar slot
/* ---------------- the quick bar: 5 slots, stacks with caps, no weight ----------------
   Tap a slot to see what it is. Tap something you can place to start building with it. */
const bar = L.newSlots(C.BAR);
let sel = -1; // the selected slot (what build mode places)
const barEl = $('bar');
const hasPlaceable = () => bar.some(q => q && L.placeable(q.id));
// toy 14: armor shows how many hits it has left as a little bar
function durHtml(id) {
  const mx = L.durMax(id); if (!mx) return '';
  const d = L.durOf(kit, id);
  return `<i class="dur${d <= 0 ? ' out' : d <= C.ARMOR_LOW ? ' low' : ''}"><s style="width:${Math.round(d / mx * 100)}%"></s></i>`;
}
const durText = id => L.durMax(id) ? (L.cracked(kit, id) ? ', cracked, fix it at the workbench' : ', ' + L.durOf(kit, id) + ' of ' + L.durMax(id) + ' hits left') : '';
function slotHtml(q) { return q ? itemSvg(q.id) + (L.capOf(q.id) > 1 || q.n > 1 ? `<b class="${q.n >= L.capOf(q.id) ? 'max' : ''}">${q.n}</b>` : '') + durHtml(q.id) : ''; }
function fillSlot(el, q, label) {
  el.innerHTML = slotHtml(q); el.classList.toggle('empty', !q); el.classList.toggle('cracked', !!q && L.cracked(kit, q.id));
  el.setAttribute('aria-label', q ? L.nameOf(q.id) + ', ' + q.n + ' of ' + L.capOf(q.id) + durText(q.id) : label);
}
function renderBar() {
  barEl.classList.toggle('hide', menuOpen);
  if (barEl.children.length !== bar.length) {
    barEl.innerHTML = '';
    bar.forEach((_, i) => { const b = document.createElement('button'); b.className = 'slot'; b.dataset.list = 'bar'; b.dataset.i = i; b.addEventListener('click', () => tapSlot(i)); barEl.appendChild(b); });
  }
  bar.forEach((q, i) => { const el = barEl.children[i]; fillSlot(el, q, 'Empty slot ' + (i + 1)); el.classList.toggle('sel', build.on && i === sel); });
  if (chestOpen) renderChest();
  if (gearOpen) renderGear();
}
function bumpSlots(list, wrap = barEl) { list.forEach(i => { const el = wrap.children[i]; if (!el) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }); }
function shakeEl(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
// put something you picked up into the bar; returns how many didn't fit
function gain(id, n) {
  const touched = [], left = L.addTo(bar, id, n, touched);
  renderBar(); bumpSlots(touched);
  if (id === 'shellIntact' && n > left) tellOnce('shell', 'A whole shell! Bring it and 4 wood to the workbench to make a shell chest', 5);
  if (id === 'flint' && n > left) tellOnce('flint', 'Flint! It lights a campfire. Build the fire ring at the workbench from 3 wood and 5 stone', 5.5);
  if (id === 'hide' && n > left) tellOnce('hideTip', 'Raw hide! Hang it by your campfire to dry it into leather', 5);
  if (id === 'fang' && n > left) tellOnce('fangTip', 'A Bogdog fang! The rare one. Hang on to it', 4.5);
  if (id === 'bogCooked' && n > left) tellOnce('roastTip', 'Bog roast! Tap it in your bar to eat it and get ' + C.HEAL_BOG + ' hearts back', 5);
  else if (L.foodOf(id) && n > left) tellOnce(id === 'tea' ? 'teaTip' : 'eatTip', id === 'tea' ? 'Starflower tea! Tap it in your bar, and ' + uniName() + ' gallops faster while you ride' : 'Cooked crab! Tap it in your bar to eat it and get 2 hearts back', 5);
  return left;
}
let fullT = -1e9;
function barFull(why) {
  if (performance.now() - fullT < 2500) return; fullT = performance.now();
  Sfx.nope(); buzz(10); shakeEl(barEl);
  showHint(why || 'Your bar is full. Things wait on the ground until you make room', 2.6);
}
function tapSlot(i) {
  Sfx.init(); if (menuOpen) return;
  const q = bar[i];
  if (build.on) { sel = i; Sfx.pop(2); renderBar(); return; }
  if (!q) return;
  if (L.placeable(q.id) && canBuildHere()) { sel = i; setBuild(true); return; }
  if (L.gearOf(q.id)) { equipFromBar(i); return; }
  if (L.foodOf(q.id)) { eatSlot(i); return; }
  Sfx.pop(1); bumpSlots([i]);
  showHint(L.nameOf(q.id) + ': ' + q.n + ' of ' + L.capOf(q.id) + ' in this stack', 2.2);
}
function screenOf(wp) { const v = wp.clone().project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }
function popText(txt, wp, gold) {
  const [x, y] = screenOf(wp);
  const el = document.createElement('div'); el.className = 'pop' + (gold ? ' gold' : ''); el.textContent = txt;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  document.body.appendChild(el); setTimeout(() => el.remove(), 950);
}
const told = {};
let hintTimer = 0;
// tips sit just under the whole top row (place and day pills, Horseshoes, Phone, Menu, Gear), never over it
function placeHint() {
  const je = document.getElementById('job'); if (je && !je.classList.contains('hide')) placeJob(); // toy 16: put the quest pill in its place first, so the tip clears it
  let b = 0;
  ['.hud', '#hsp', '#phoneb', '#menub', '#gearb', '#job'].forEach(q => { const el = document.querySelector(q); if (!el || el.classList.contains('hide')) return; const r = el.getBoundingClientRect(); if (r.height > 0) b = Math.max(b, r.bottom); });
  if (b > 0) hint.style.top = Math.round(b + 12) + 'px';
}
window.addEventListener('resize', () => placeHint());
function showHint(t, secs) { placeHint(); hint.textContent = t; hint.classList.remove('off'); clearTimeout(hintTimer); if (secs) hintTimer = setTimeout(hideHint, secs * 1000); }
function hideHint() { hint.classList.add('off'); }
hint.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); clearTimeout(hintTimer); hideHint(); });
function tellOnce(k, t, secs) { if (told[k]) return false; told[k] = true; showHint(t, secs); return true; }
function tellAgain(k, t, secs) { told[k] = true; showHint(t, secs); return true; } // news that's worth saying every time

/* ---------------- input ---------------- */
const keys = {};
const joy = { id: null, ox: 0, oy: 0, v: L.joyVec(0, 0) };
window.addEventListener('pointerdown', e => {
  Sfx.init();
  if (e.target instanceof Node && act.contains(e.target)) return;
  if (menuOpen || (e.target && e.target.closest && e.target.closest('[data-ui]'))) return;
  if (intro.step === 'wake') { wakeUp(); return; }
  if (talkOn()) return; // talk moves on from the bubble or the button only (Brandon, Dec 24: no skipping lines by accident)
  if (introBusy()) return;
  if (build.on) { buildDown(e); return; } // building: tap a tile, drag to look round, pinch to zoom
  if (joy.id !== null) return;
  if (e.clientX > innerWidth * 0.6 && e.pointerType !== 'mouse') return; // right side is for the button
  joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.v = L.joyVec(0, 0);
  joyEl.style.left = joy.ox + 'px'; joyEl.style.top = joy.oy + 'px'; joyEl.style.display = 'block';
  knob.style.transform = 'translate(0,0)';
});
window.addEventListener('pointermove', e => {
  if (build.on) buildMove(e);
  if (e.pointerId !== joy.id) return;
  joy.v = L.joyVec(e.clientX - joy.ox, e.clientY - joy.oy);
  knob.style.transform = `translate(${joy.v.kx}px,${joy.v.ky}px)`;
});
function joyEnd(e) { if (e.pointerId !== joy.id) return; joy.id = null; joy.v = L.joyVec(0, 0); joyEl.style.display = 'none'; }
window.addEventListener('pointerup', e => { buildUp(e, true); joyEnd(e); }); window.addEventListener('pointercancel', e => { buildUp(e, false); joyEnd(e); });
window.addEventListener('wheel', e => { if (!build.on || menuOpen) return; e.preventDefault(); buildZoom(build.zoom * Math.exp(e.deltaY * 0.0012)); }, { passive: false });
// jelly press: squash on the way down, bounce on the way up
act.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.init(); act.classList.remove('jel'); act.classList.add('down'); doAction(); });
function release() { if (!act.classList.contains('down')) return; act.classList.remove('down'); void act.offsetWidth; act.classList.add('jel'); }
['pointerup', 'pointercancel', 'pointerleave'].forEach(n => act.addEventListener(n, release));
act.addEventListener('animationend', () => act.classList.remove('jel'));
act.addEventListener('click', e => { if (e.detail === 0) doAction(); }); // keyboard activation of the focused button
window.addEventListener('keydown', e => {
  Sfx.init();
  if (e.target && e.target.tagName === 'INPUT') { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); closeSheet(); } return; } // typing a name
  const k = e.key.toLowerCase(); keys[k] = true;
  if (lookOpen) { if ((k === 'enter' || k === 'escape') && !e.repeat) { e.preventDefault(); finishLook(); } return; }
  if (menuOpen && nameOpen) { if ((k === 'enter' || k === ' ' || k === 'escape') && !e.repeat) { e.preventDefault(); closeSheet(); } return; }
  if (!menuOpen && k === 'c' && !e.repeat) callUni();
  if (menuOpen) {
    if (chestOpen) { if (k === 'q' && !e.repeat) quickStackNow(); }
    else if (gearOpen) { if (/^[1-9]$/.test(k) && +k <= bar.length && !e.repeat) equipFromBar(+k - 1); }
    else if (phoneOpen) { if (k === 'backspace' && !e.repeat) showView('home'); }
    else if (paused) { if (dexOpen && !e.repeat && (k === 'arrowleft' || k === 'arrowright')) stepDexSel(k === 'arrowleft' ? -1 : 1); else if (dexOpen && k === 'backspace' && !e.repeat) showDex(false); }
    else if (fireOpen) { if (e.repeat) { } else if (/^[1-9]$/.test(k) && L.COOKS[+k - 1]) cookItem(L.COOKS[+k - 1]); else if (k === 'l') lightFireNow(); else if (k === 'f') logsNow(); }
    else if (/^[1-9]$/.test(k)) { const id = L.recipesIn(craftTab, L.questRecipes(cast))[+k - 1]; if (id) craftItem(id); }
    else if ((k === 'arrowleft' || k === 'arrowright' || k === 'tab') && !e.repeat) { e.preventDefault(); stepTab(k === 'arrowleft' || e.shiftKey ? -1 : 1); }
    if (k === 'escape' || ['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].includes(k) || ((chestOpen || gearOpen) && (k === 'arrowleft' || k === 'arrowright')) || (gearOpen && (k === 'g' || k === 'i') && !e.repeat) || (phoneOpen && k === 't' && !e.repeat)) closeSheet();
  } else if ((k === 'g' || k === 'i') && !e.repeat) openGear();
  else if (k === 't' && !e.repeat) openPhone();
  else if (build.on && BUILD_KEYS[k]) { e.preventDefault(); nudgeAim(BUILD_KEYS[k][0], BUILD_KEYS[k][1]); }
  else if (k === 'b' && !e.repeat) setBuild(!build.on);
  else if (k === 'escape' && build.on) setBuild(false);
  else if ((k === 'p' || k === 'escape') && !e.repeat) openPause();
  else if (/^[1-9]$/.test(k) && +k <= bar.length && !e.repeat) tapSlot(+k - 1);
  if ((k === ' ' || k === 'e' || k === 'enter') && !e.repeat) { if (document.activeElement !== act || k !== 'enter') { e.preventDefault(); doAction(); } }
  if (k.startsWith('arrow') || k === ' ') e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
function moveInput() {
  if (menuOpen || sleepT >= 0 || koOn() || introBusy() || build.on) return { x: 0, y: 0, m: 0 }; // building: you stand still and aim with the marker
  let x = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  let y = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  if (x || y) { const d = Math.hypot(x, y); return { x: x / d, y: y / d, m: 1 }; }
  return joy.v;
}

/* ---------------- world build ---------------- */
islands.forEach((I, i) => buildIsland(I, i));
wildCells = trees.filter(t => t.isl === 0 && t.wild).map(t => ({ kind: t.wild0 || 'up', c: t.cell.c, r: t.cell.r, obj: t }))
  .concat(rocks.filter(q => q.isl === 0 && q.wild && q.cell).map(q => ({ kind: 'rock', c: q.cell.c, r: q.cell.r, obj: q })));
const clock = L.newClock();
layoutPebble(clock.day);
let pebbleStale = false;
const boat = makeBoat();
const look = Object.assign({}, data.avatar.start); // your look (src/data/avatar.ts); the editor is further down
let lookOpen = false, lookPicked = false, lookFrom = null, wakeLook = false, editHold = false, liftK = 0;
const doll = makeDoll(); dressLook(doll, look); scene.add(doll.root); actor.rig = doll.root; doll.root.rotation.order = 'YXZ'; // so it can lean with the unicorn
const swing = L.newSwing();
let flintOff = false; // tests switch flint off
let flintDry = 0; // rock hits since the last flint (a flint is sure by C.FLINT_SURE)
let target = null, swingTarget = null, shake = 0, voyage = null, hop = null, pickCombo = 0, comboT = 0;
const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

// clouds ride along with the camera, drifting slowly
const cloudG = new THREE.Group(); scene.add(cloudG);
const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false });
const clouds = [];
for (let i = 0; i < 8; i++) {
  const g = new THREE.Group();
  for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 + Math.random(), 1), cloudMat); m.position.set(k * 1.5 - 2, Math.random() * 0.6, Math.random() - 0.5); g.add(m); }
  // clouds drift far out over the sea at the top of the view, never between the camera and you
  g.position.set(-60 + i * 15 + Math.random() * 8, 5 + Math.random() * 1.5, -13 - Math.random() * 11); cloudG.add(g); clouds.push(g);
}

function placeBoat(i) { const I = islands[i]; boat.at = i; boat.g.position.set(I.moor.x, 0, I.moor.z); boat.yaw = I.moorYaw; boat.g.rotation.y = boat.yaw; }
function standAt(i, x, z) { actor.isl = i; actor.pos.set(x, hAt(islands[i], x, z), z); placeEl.textContent = islands[i].name; }
function start(d) {
  d = d || {};
  (d.tips || []).forEach(k => { if (typeof k === 'string') told[k] = true; });
  if (d.opts && d.opts.sound === false) setSound(false);
  (d.bar || []).forEach(q => { if (q && q.id && q.n > 0) L.addTo(bar, q.id, q.n | 0); });
  if (d.inv) for (const k in d.inv) if (d.inv[k] > 0) L.addTo(bar, k, d.inv[k] | 0); // saves from before the bar
  if (d.kit) { const k2 = L.kitFrom(d.kit); kit.gear = k2.gear; kit.wear = k2.wear; kit.dur = k2.dur; for (const k in d.kit.bag || {}) L.addTo(bar, k, d.kit.bag[k] | 0); }
  if (d.look) { setLook(d.look); lookPicked = true; }
  if (d.uni && d.uni.met) { uni.met = true; uni.name = L.cleanName(d.uni.name) || L.NAMES[0]; }
  (d.blooms || []).forEach(i => { const b = blooms[i | 0]; if (b) { b.picked = true; b.grow = 0; } });
  if (d.buffs && +d.buffs.gallop > 0) buffs.gallop = Math.min(C.TEA_MAX, +d.buffs.gallop);
  if (d.flintDry > 0) flintDry = Math.min(C.FLINT_SURE - 1, d.flintDry | 0);
  if (d.hp >= 0 && d.hp <= health.max) health.hp = d.hp > 0 ? Math.max(0.5, Math.round(d.hp * 2) / 2) : 1; // half hearts since toy 14
  wildLoad(d.wild);
  (d.placed || []).forEach(q => {
    if (!islands[q.isl]) return;
    if (q.isl === 0) clearWild(q.c, q.r); // an island saved before seeds: its things win over the new layout
    if (L.isSolid(islands[q.isl].g, q.c, q.r)) return;
    const p = placeItem(q.id, q.isl, q.c, q.r, false);
    if (p.store && q.store) q.store.forEach(x => { if (x && x.id && x.n > 0) L.addTo(p.store, x.id, x.n | 0); });
    if (p.cook && q.cook) p.cook = L.fireFrom(q.cook);
  });
  const hg = islands[0].g;
  plazaStart(d);
  (d.grown || []).forEach(q => { if (L.groundOf(hg, q.c, q.r) === 'grass' && !L.isSolid(hg, q.c, q.r) && !inPlaza(q.c, q.r) && trees.filter(t => t.extra).length < C.EXTRA_TREES) addTree(q.c, q.r, q.young); });
  if (d.glimmer && L.groundOf(hg, d.glimmer.c, d.glimmer.r) === 'grass' && !L.isSolid(hg, d.glimmer.c, d.glimmer.r)) setGlimmer(d.glimmer, d.glimmer.left);
  (d.finds || []).slice(0, C.FINDS_MAX).forEach(q => { if (L.ITEMS[q.id] && islands[q.isl]) { const p = spawnDrop(q.id, +q.x, L.HEIGHT.sand + 0.25, +q.z, 0, 0, 0, q.isl | 0); p.find = true; } });
  (d.lost || []).slice(0, 60).forEach(q => { if (L.ITEMS[q.id] && islands[q.isl] && L.canStand(islands[q.isl].g, +q.x, +q.z, 0.2)) { const p = spawnDrop(q.id, +q.x, (L.heightAt(islands[q.isl].g, +q.x, +q.z) || 0.6) + 0.25, +q.z, 0, 0, 0, q.isl | 0); p.lost = true; p.n = Math.max(1, Math.min(L.capOf(q.id), q.n | 0 || 1)); } });
  (d.sea || []).slice(0, 20).forEach(q => { if (L.ITEMS[q.id] && q.n > 0) seaLost.push({ id: q.id, n: Math.min(L.capOf(q.id), q.n | 0) }); });
  setupMobs(); renderBar(); renderHearts(health.hp);
  showTool();
  if (d.day > 1 || d.t > 0) { clock.day = Math.max(1, d.day | 0); clock.t = Math.min(C.DAY - 0.01, Math.max(0, +d.t || 0)); layoutPebble(clock.day); }
  else clock.t = C.START_T;
  if (d.isl === PEBBLE) { const I = islands[PEBBLE]; standAt(PEBBLE, I.dockEnd.x - I.out.x * T, I.dockEnd.z - I.out.z * T * 1.5); placeBoat(PEBBLE); }
  else { const s = islands[0].g.marks['@'][0], p = L.center(islands[0].g, s.c, s.r); standAt(0, p.x, p.z); placeBoat(0); }
  camPos.copy(actor.pos).add(CAM_WALK); camLook.copy(actor.pos);
  // your unicorn: beside the start tile once you've met, else waiting in Starflower Meadow
  { const hg = islands[0].g, s = hg.marks['@'][0], p = L.center(hg, s.c, s.r), U = (hg.marks.U || [])[0];
    const sp = uni.met ? uniSpotNear(p.x, p.z) : null, u = uni.met ? (sp || p) : L.center(hg, U.c, U.r);
    placeUni(u.x, u.z, uni.met ? Math.atan2(p.x - u.x, p.z - u.z) : Math.PI); showUniWear(); poseUni(0, 0); }
  if (d.quests) quests = L.questsFrom(d.quests);
  dex = L.dexFrom(d.dex, quests); showMenuDot();
  L.questDay(quests, clock.day); L.fillTasks(quests, questAvail(), Math.random); showPhoneDot();
  showDay();
  $('jobi').innerHTML = ICONS.axe;
  if (!introStart(d)) showHint(touchy ? 'Drag on the left side to walk' : 'WASD or arrows to walk');
  else wakeK = 1, camFocus.set(Math.sin(actor.yaw) * C.WAKE_CAM_AHEAD, 0, Math.cos(actor.yaw) * C.WAKE_CAM_AHEAD).add(actor.pos), camPos.copy(camFocus).add(CAM_WAKE), camLook.copy(camFocus).add(new THREE.Vector3(0, 0.25, 0));
  castStart(d);
  // everything a save holds (src/core/save.ts checks it on the way back in)
  saveData = () => wiping ? { opts: { sound: Sfx.on } } : ({ opts: { sound: Sfx.on }, intro: L.introSave(intro), cast: L.castSave(cast), tips: Object.keys(told), quests: L.cloneQuests(quests), dex: L.dexSave(dex), bar: L.cloneSlots(bar), kit: { gear: L.cloneSlots(kit.gear), wear: kit.wear.slice(), dur: Object.assign({}, kit.dur) }, hp: health.hp, look: lookPicked ? Object.assign({}, look) : undefined,
    uni: { met: uni.met, name: uni.name }, blooms: blooms.map((b, i) => b.picked ? i : -1).filter(i => i >= 0), placed: placed.map(q => ({ id: q.id, isl: q.isl, c: q.c, r: q.r, store: q.store ? L.cloneSlots(q.store) : undefined, cook: q.cook ? L.fireSave(q.cook) : undefined })),
    buffs: { gallop: Math.round(buffs.gallop * 10) / 10 }, flintDry, isl: actor.isl, day: clock.day, t: clock.t, seed: homeSeed, wild: wildSave(), plaza: plaza.step === 'asked' || plaza.step === 'built' ? { step: plaza.step, c: plaza.c, r: plaza.r } : undefined,
    grown: trees.filter(t => t.extra).map(t => ({ c: t.cell.c, r: t.cell.r, young: !!t.young })),
    glimmer: glimmer && glimmer.cell ? { c: glimmer.cell.c, r: glimmer.cell.r, left: glimmer.s.left } : null,
    finds: drops.filter(q => q.alive && q.find && !q.mag).map(q => ({ id: q.item, isl: q.isl, x: +q.x.toFixed(2), z: +q.z.toFixed(2) })),
    lost: drops.filter(q => q.alive && q.lost && !q.mag).slice(0, 60).map(q => ({ id: q.item, n: q.n || 1, isl: q.isl, x: +q.x.toFixed(2), z: +q.z.toFixed(2) })).concat(tosses.filter(q => !q.sea).map(q => ({ id: q.id, n: q.n, isl: q.isl, x: +q.to.x.toFixed(2), z: +q.to.z.toFixed(2) }))),
    sea: seaLost.concat(tosses.filter(q => q.sea).map(q => ({ id: q.id, n: q.n }))) });
  startSaves();
  requestAnimationFrame(frame);
}

/* ---------------- actions ---------------- */
const hittables = () => trees.concat(rocks, mobs);
const isFoe = k => !!L.CREATURES[k]; // creatures: things you bonk with your weapon (or paws)
function canHit(h) { return h.kind === 'tree' ? h.s.state === 'up' && !h.young : isFoe(h.kind) ? h.on && !h.out && h.root.visible && h.s.hp > 0 && h.grow >= 1 : h.cell && h.s.left > 0; }
function nearestHit() {
  let best = null, bd = C.REACH;
  for (const h of hittables()) {
    if (h.isl !== actor.isl || !canHit(h)) continue;
    const d = Math.hypot(h.x - actor.pos.x, h.z - actor.pos.z);
    if (d < bd) { bd = d; best = h; }
  }
  return best ? { kind: best.kind, h: best, d: bd } : null;
}
// a stump you can dig up with the Shovelboard (Dec 21): a felled tree's stump, close enough to reach
function nearStump() {
  let best = null;
  for (const t of trees) {
    if (t.isl !== actor.isl || !((t.s.state === 'down' && t.stump.visible) || (t.young && t.s.state === 'up'))) continue; // a stump, or a sapling
    const d = Math.hypot(t.x - actor.pos.x, t.z - actor.pos.z);
    if (d < C.REACH && (!best || d < best.d)) best = { kind: 'stump', t, d };
  }
  return best;
}
/* ---------------- digging up a stump (Dec 21) ----------------
   Tap at a stump with the Shovelboard on and you dig: DIG_TIME seconds of scooping, sand flying, pips filling.
   Walk away (or get busy with anything else) and it stops, with nothing lost. Once it's out, the tree is gone
   for good and its tile is clear. */
let dig = null;
const DIG_PIPS = 5;
function startDig(t) {
  if (dig) return;
  face(t); holdTool('shovel'); dig = { t, k: 0, beat: 0 }; Sfx.whoosh(); log('dig.start', { c: t.cell.c, r: t.cell.r });
}
function stopDig() { if (dig) { dig = null; pipsEl.classList.remove('on'); } }
function stepDig(dt, inp) {
  if (!dig) return;
  const t = dig.t;
  if (actor.mode !== 'walk' || inp.m > 0.15 || menuOpen || talkOn() || build.on || (t.s.state !== 'down' && !t.young) || !trees.includes(t) || Math.hypot(t.x - actor.pos.x, t.z - actor.pos.z) > C.REACH + 0.6 || !L.equipped(kit, 'shovel')) { stopDig(); return; }
  dig.k += dt; dig.beat += dt;
  if (dig.beat >= C.DIG_TIME / DIG_PIPS) { // a scoop of sand over your shoulder
    dig.beat = 0;
    const n = Math.min(DIG_PIPS, Math.round(dig.k / (C.DIG_TIME / DIG_PIPS)));
    Sfx.thunk(false, n / DIG_PIPS); buzz(10); showPips(t, n, DIG_PIPS, false);
    const dx = actor.pos.x - t.x, dz = actor.pos.z - t.z, d = Math.hypot(dx, dz) || 1;
    chips(new THREE.Vector3(t.x, L.HEIGHT.grass + 0.2, t.z), dx / d, dz / d, P.sand, 6);
  }
  if (dig.k >= C.DIG_TIME) digUp(t);
}
function digUp(t) {
  dig = null; const g = islands[t.isl].g;
  showPips(t, DIG_PIPS, DIG_PIPS, true);
  for (let i = 0; i < 8; i++) spawn('puff', t.x + (Math.random() - 0.5) * 1.2, L.HEIGHT.grass + 0.2, t.z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5), 0.8, (Math.random() - 0.5), 0.7);
  chips(new THREE.Vector3(t.x, L.HEIGHT.grass + 0.3, t.z), 0, 0, P.trunk, 8);
  scene.remove(t.root); trees.splice(trees.indexOf(t), 1); L.setSolid(g, t.cell.c, t.cell.r, false);
  shake = Math.min(1, shake + 0.25); Sfx.pop(4); log('dig.done', { c: t.cell.c, r: t.cell.r });
  tellOnce('dugTip', (t.young ? 'Sapling' : 'Stump') + ' gone for good. That tile is clear now', 3);
}
function nearBench() {
  let best = null;
  for (const b of benches) {
    if (b.isl !== actor.isl) continue;
    const d = Math.hypot(b.x - actor.pos.x, b.z - actor.pos.z);
    if (d < C.BENCH_REACH && (!best || d < best.d)) best = { kind: 'bench', b, d };
  }
  return best;
}
function nearChest() {
  let best = null;
  for (const q of placed) {
    if (q.id !== 'chest' || q.isl !== actor.isl) continue;
    const d = Math.hypot(q.obj.position.x - actor.pos.x, q.obj.position.z - actor.pos.z);
    if (d < C.BENCH_REACH + 0.2 && (!best || d < best.d)) best = { kind: 'chest', q, d };
  }
  return best;
}
function nearFire() {
  let best = null;
  for (const q of placed) {
    if (q.id !== 'campfire' || q.isl !== actor.isl) continue;
    const d = Math.hypot(q.obj.position.x - actor.pos.x, q.obj.position.z - actor.pos.z);
    if (d < C.BENCH_REACH + 0.3 && (!best || d < best.d)) best = { kind: 'fire', q, d };
  }
  return best;
}
function nearDock() {
  const I = islands[actor.isl];
  if (boat.at !== actor.isl) return null;
  const d = Math.hypot(I.dockEnd.x - actor.pos.x, I.dockEnd.z - actor.pos.z);
  return d < 1.9 ? { kind: 'boat', d } : null;
}
function pickTarget() {
  if (actor.mode !== 'walk') return null;
  return [nearestHit(), nearStump(), nearDock(), nearBench(), nearChest(), nearFire(), nearBed(), nearUni(), nearBloom(), nearGuide()].filter(Boolean).sort((p, q) => p.d - q.d)[0] || null;
}
const toolFor = k => isFoe(k) ? 'weapon' : L.slotFor(k) || 'axe'; // tree -> axe, rock -> pick, crab or Bogdog -> weapon: picked for you, no switching
function face(h) { actor.yaw = Math.atan2(h.x - actor.pos.x, h.z - actor.pos.z); }
function doAction() {
  if (sleepOn() || koOn()) return;
  if (menuOpen) { closeSheet(); return; }
  if (introAct()) return;
  if (introBusy()) return;
  if (actor.mode === 'ride') { rideAct(); return; }
  if (actor.mode !== 'walk') return;
  if (build.on) { buildAct(); return; }
  if (!swing.on && target && target.kind === 'uni') { mountUni(); return; }
  if (!swing.on && target && target.kind === 'bloom') { pickBloom(target.b); return; }
  if (!swing.on && target && target.kind === 'boat') { board(); return; }
  if (!swing.on && target && target.kind === 'bench') { openCraft(target.b); return; }
  if (!swing.on && target && target.kind === 'chest') { openChest(target.q); return; }
  if (!swing.on && target && target.kind === 'fire') { openCook(target.q); return; }
  if (!swing.on && target && target.kind === 'bed') { goSleep(); return; }
  if (!swing.on && target && target.kind === 'stump') { if (!L.equipped(kit, 'shovel')) noTool('stump'); else startDig(target.t); return; }
  if (!swing.on && target && target.h && !isFoe(target.kind) && !L.equipped(kit, toolFor(target.kind))) { noTool(target.kind); return; }
  const r = L.press(swing);
  if (r === 'start') {
    swingTarget = target && target.h ? target.h : null;
    if (swingTarget) { face(swingTarget); holdTool(toolFor(swingTarget.kind)); }
    Sfx.whoosh();
  }
}
function hitPoint(h) {
  const dx = actor.pos.x - h.x, dz = actor.pos.z - h.z, d = Math.hypot(dx, dz) || 1;
  const aim = h.def && h.def.look.aim, k = h.kind === 'tree' ? 0.32 : aim ? aim[0] : 0.55;
  return new THREE.Vector3(h.x + dx / d * k, (h.kind === 'tree' ? L.HEIGHT.grass + 0.75 : h.root.position.y + (aim ? aim[1] : 0.45)), h.z + dz / d * k);
}
function onImpact() {
  const h = swingTarget;
  if (!h || !canHit(h) || Math.hypot(h.x - actor.pos.x, h.z - actor.pos.z) > C.REACH + 0.6) { L.cancelQueue(swing); return; }
  if (isFoe(h.kind)) return bonkMob(h);
  if (!L.equipped(kit, toolFor(h.kind))) { L.cancelQueue(swing); return; } // took it off mid-swing
  if (h.kind === 'tree') return chopTree(h);
  mineRock(h);
}
function chips(p, dx, dz, col, n) {
  for (let i = 0; i < n; i++) spawn('chip', p.x, p.y, p.z, dx * (1.5 + Math.random() * 2.5) + (Math.random() - 0.5) * 2, 2 + Math.random() * 3, dz * (1.5 + Math.random() * 2.5) + (Math.random() - 0.5) * 2, 0.9, col);
}
function chopTree(t) {
  const res = L.hitTree(t.s, L.axeHits(kit));
  const p = hitPoint(t), dx = actor.pos.x - t.x, dz = actor.pos.z - t.z, d = Math.hypot(dx, dz) || 1;
  const big = L.equipped(kit, 'axe') === 'axe2', need = L.axeHits(kit), prog = L.hitProg(t.s.hits, need);
  Sfx.thunk(big, prog); buzz(big ? [26, 20, 18] : 22);
  showPips(t, t.s.hits, need, res === 'fell');
  t.bump = 1;
  shake = Math.min(1, shake + (big ? 0.5 : 0.4));
  chips(p, dx / d, dz / d, P.wood, 9);
  for (let i = 0; i < 4; i++) spawn('leaf', t.x + (Math.random() - 0.5) * 1.6, L.HEIGHT.grass + t.h + 0.4 + Math.random(), t.z + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5), 0.5, (Math.random() - 0.5), 1.6, t.leafCol);
  // wobble away from the player
  t.axis.set(-dz / d, 0, dx / d);
  t.wobV += res === 'fell' ? 0 : 2.6 + prog * 1.6;
  if (res === 'fell') { L.cancelQueue(swing); told.felled = true; t.fall = 0.02; t.fallV = 0.5; t.landed = 0; Sfx.creak(); quest('tree'); introEvent('tree'); }
}
function dropFrom(rk, item, n) {
  const dx = actor.pos.x - rk.x, dz = actor.pos.z - rk.z, d = Math.hypot(dx, dz) || 1;
  for (let i = 0; i < n; i++) {
    const a = Math.atan2(dz, dx) + (Math.random() - 0.5) * 1.6, v = 1.6 + Math.random();
    spawnDrop(item, rk.x + dx / d * 1.05, rk.root.position.y + 0.6, rk.z + dz / d * 0.7, Math.cos(a) * v, 4 + Math.random() * 1.5, Math.sin(a) * v, rk.isl);
  }
}
function mineRock(rk) {
  const out = L.hitRock(rk.s); if (!out) { L.cancelQueue(swing); return; }
  const p = hitPoint(rk), dx = actor.pos.x - rk.x, dz = actor.pos.z - rk.z, d = Math.hypot(dx, dz) || 1;
  Sfx.clink(L.hitProg(rk.s.max - rk.s.left, rk.s.max)); buzz(16);
  showPips(rk, rk.s.max - rk.s.left, rk.s.max, out.spent);
  shake = Math.min(1, shake + 0.3);
  chips(p, dx / d, dz / d, rk.s.kind === 'crystal' ? P.crystal : P.rock, 8);
  rk.squash = 1;
  dropFrom(rk, out.item, out.n);
  const fr = flintOff ? { flint: false, dry: 0 } : L.flintRoll(flintDry); flintDry = fr.dry; // any rock can knock loose a flint
  if (fr.flint) { dropFrom(rk, 'flint', 1); for (let i = 0; i < 4; i++) spawn('spark', p.x, p.y, p.z, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.5, P.flame2); }
  if (out.spent) {
    L.cancelQueue(swing); Sfx.crumble(); quest('rock');
    for (let i = 0; i < 6; i++) spawn('puff', rk.x + (Math.random() - 0.5) * 1.2, rk.root.position.y + 0.3, rk.z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5), 0.7, (Math.random() - 0.5), 0.7);
    if (rk.isl === 0) tellOnce('refill', 'That rock is used up for today. It refills tomorrow', 4);
    else tellOnce('pebbleSpent', 'Used up! Pebble Rock grows new rocks in new spots each day', 4);
  }
}

/* ---------------- sailing ----------------
   Out: the boat turns and sails away from the dock while the camera stays put, so it leaves the screen.
   Sea: a short shot of open water. In: the camera waits at the far dock and the boat sails in from off screen. */
const VOY = { OUT: 3.2, SEA: 2.4, IN: 3.4, DIST: 48, FADE: 0.4 };
function board() {
  log('boat.board', { isl: actor.isl });
  const from = actor.isl, to = from === 0 ? PEBBLE : 0;
  if (uni.isl === from && from !== 0) uniHome(true);
  actor.mode = 'hop'; hideHint();
  const seat = boat.g.localToWorld(boat.seat.clone());
  hop = { from: actor.pos.clone(), to: seat, t: 0, dur: 0.4, then: () => { actor.mode = 'sail'; Sfx.splash(); voyage = startLeg('out', from, to); } };
  actor.yaw = Math.atan2(seat.x - actor.pos.x, seat.z - actor.pos.z);
}
function dockView(I) { const look = new THREE.Vector3(I.dockEnd.x + I.out.x * 2, 0.5, I.dockEnd.z + I.out.z * 2); return { look, pos: look.clone().add(CAM_DOCK) }; }
function startLeg(phase, from, to) {
  const v = { phase, t: 0, from, to };
  if (phase === 'out') { v.cam = dockView(islands[from]); v.a = { x: boat.g.position.x, z: boat.g.position.z }; v.dir = islands[from].out; }
  if (phase === 'sea') {
    const A = islands[from], B = islands[to];
    v.a = { x: (A.x + B.x) / 2 + 160, z: (A.z + B.z) / 2 + 40 }; v.dir = { x: 0, z: Math.sign(B.z - A.z) || -1 };
    boat.g.position.set(v.a.x, 0, v.a.z); boat.yaw = Math.atan2(v.dir.x, v.dir.z);
    voyEl.textContent = 'Sailing to ' + B.name; voyEl.classList.add('on');
    if (from === PEBBLE && pebbleStale) { pebbleStale = false; layoutPebble(clock.day); }
  }
  if (phase === 'in') {
    const B = islands[to]; v.cam = dockView(B);
    v.a = { x: B.moor.x + B.out.x * VOY.DIST, z: B.moor.z + B.out.z * VOY.DIST }; v.b = B.moor;
    boat.g.position.set(v.a.x, 0, v.a.z); boat.yaw = B.moorYaw; voyEl.classList.remove('on');
    camPos.copy(v.cam.pos); camLook.copy(v.cam.look);
  }
  return v;
}
function stepVoyage(dt) {
  const v = voyage; v.t += dt;
  let x, z, fade = 0;
  if (v.phase === 'out') {
    const k = Math.min(1, v.t / VOY.OUT);
    boat.yaw = L.angTo(boat.yaw, Math.atan2(v.dir.x, v.dir.z), dt * 2.4);
    const s = VOY.DIST * k * k; x = v.a.x + v.dir.x * s; z = v.a.z + v.dir.z * s;
    fade = Math.max(0, 1 - (VOY.OUT - v.t) / VOY.FADE);
    if (k >= 1) voyage = startLeg('sea', v.from, v.to);
  } else if (v.phase === 'sea') {
    const s = v.t * 6; x = v.a.x + v.dir.x * s; z = v.a.z + v.dir.z * s;
    fade = Math.max(0, 1 - v.t / VOY.FADE, 1 - (VOY.SEA - v.t) / VOY.FADE);
    if (v.t >= VOY.SEA) voyage = startLeg('in', v.from, v.to);
  } else {
    const k = Math.min(1, v.t / VOY.IN), e = 1 - (1 - k) * (1 - k);
    x = v.a.x + (v.b.x - v.a.x) * e; z = v.a.z + (v.b.z - v.a.z) * e;
    fade = Math.max(0, 1 - v.t / VOY.FADE);
    if (k >= 1) { fade = 0; arrive(v.to); }
  }
  fadeEl.style.opacity = fade.toFixed(3);
  boat.g.position.x = x; boat.g.position.z = z;
  if (voyage && Math.random() < 0.5) {
    const back = new THREE.Vector3(Math.sin(boat.yaw), 0, Math.cos(boat.yaw)).multiplyScalar(-1.4);
    spawn('wake', x + back.x + (Math.random() - 0.5) * 0.6, 0.08, z + back.z, 0, 0, 0, 1.1);
  }
}
function arrive(dest) {
  const J = islands[dest];
  voyage = null; boat.at = dest; boat.g.position.set(J.moor.x, 0, J.moor.z); boat.yaw = J.moorYaw;
  actor.isl = dest; placeEl.textContent = J.name; actor.mode = 'hop';
  const to = new THREE.Vector3(J.dockEnd.x, L.HEIGHT.dock, J.dockEnd.z);
  hop = { from: actor.pos.clone(), to, t: 0, dur: 0.45, then: () => {
    actor.mode = 'walk'; actor.yaw = Math.atan2(-J.out.x, -J.out.z); Sfx.splash();
    if (dest === PEBBLE) tellOnce('pebble', 'Pebble Rock! Its rocks move every day, and the pink ones hold crystal', 5);
  } };
}

/* ---------------- the day ---------------- */
/* The sky runs on the game clock: 10 minutes of sun, 5 of night, and you can play straight through.
   The camera looks down at the island, so the sun and moon ride across the little sky in the corner;
   the light, its colour and every shadow follow them round. */
let skyNow = L.sky(clock), lightNow = L.lightDir(0.3), nightShown = -1, fadeCol = '';
const skyCol = new THREE.Color(), COL = {
  hemi: new THREE.Color(0xffffff), hemiN: new THREE.Color(0xa3a8ff), gnd: new THREE.Color(0x9ab7a0), gndN: new THREE.Color(0x4f4a80),
  noon: new THREE.Color(0xfff2dd), gold: new THREE.Color(0xffb27a), moon: new THREE.Color(0xbcc8ff),
  sky: new THREE.Color(P.sky), skyN: new THREE.Color(0x3a4478), dusk: new THREE.Color(0xffc4a8), cloud: new THREE.Color(0xffffff), cloudN: new THREE.Color(0x8a8fc4)
};
function applySky() {
  const k = skyNow = L.sky(clock), D = k.day;
  hemi.color.copy(COL.hemiN).lerp(COL.hemi, D); hemi.groundColor.copy(COL.gndN).lerp(COL.gnd, D); hemi.intensity = (0.5 + 0.1 * D) * LI;
  if (!k.night) { sun.color.copy(COL.noon).lerp(COL.gold, k.warm); sun.intensity = 0.85 * k.sun * LI; }
  else { sun.color.copy(COL.moon); sun.intensity = 0.4 * k.moon * LI; }
  lightNow = L.lightDir(k.u);
  skyCol.copy(COL.skyN).lerp(COL.sky, D); if (!k.night) skyCol.lerp(COL.dusk, k.warm * 0.4 * D);
  scene.background.copy(skyCol); scene.fog.color.copy(skyCol);
  cloudMat.color.copy(COL.cloudN).lerp(COL.cloud, D);
  const nk = Math.round((1 - D) * 100) / 100;
  if (nk !== nightShown) {
    nightShown = nk; nightEl.style.opacity = nk.toFixed(2);
    const fc = '#' + skyCol.getHexString(); if (fc !== fadeCol && !sleepOn() && !koOn()) { fadeCol = fc; fadeEl.style.background = fc; }
  }
  if (k.night && sleepT < 0 && actor.mode === 'walk' && !menuOpen)
    tellOnce('night', placed.some(q => q.id === 'bed') ? 'Night time. Sleep in your bed to skip to morning, or keep playing' : 'Night time. Make a bed at the workbench to sleep through it, or keep playing', 5);
}
function showDay() {
  const k = L.sky(clock), a = Math.PI * (1 - k.u);
  dayEl.textContent = 'Day ' + clock.day;
  orbEl.setAttribute('transform', `translate(${(30 + 22 * Math.cos(a)).toFixed(1)} ${(26 - 16 * Math.sin(a)).toFixed(1)})`);
  sunOrb.style.display = k.night ? 'none' : ''; moonOrb.style.display = k.night ? '' : 'none';
  starsEl.setAttribute('opacity', k.night ? 1 : 0); dayPill.classList.toggle('night', k.night);
  dayPill.setAttribute('aria-label', 'Day ' + clock.day + ', ' + (k.night ? 'night' : k.u < 0.3 ? 'morning' : k.u < 0.7 ? 'afternoon' : 'evening'));
}

/* ---------------- a new day: at sunrise, a little is new on the home island ----------------
   Shells wash up on the beach, sometimes a sapling sprouts (a tree by the next sunrise), sometimes a
   glimmer rock with crystal turns up (gone by the next sunrise). All on game days, never the real date. */
let glimmer = null;
const isStart = (g, c, r) => ['@', 'W'].some(m => (g.marks[m] || []).some(k => Math.abs(k.c - c) <= 1 && Math.abs(k.r - r) <= 1));
function addTree(c, r, young) {
  const I = islands[0], t = makeTree(I, 0, { c, r });
  t.extra = true; t.young = !!young; t.sap = young ? 0 : 1;
  if (young) { t.pivot.scale.setScalar(0.01); t.grow = 1; }
  trees.push(t); L.setSolid(I.g, c, r, true);
  return t;
}
function setGlimmer(k, left) {
  const g = islands[0].g;
  if (glimmer && glimmer.cell) { L.setSolid(g, glimmer.cell.c, glimmer.cell.r, false); glimmer.cell = null; glimmer.root.visible = false; }
  if (!k) return;
  if (!glimmer) { glimmer = makeRock(0, 'crystal'); glimmer.rare = true; rocks.push(glimmer); }
  placeRock(glimmer, k);
  if (left !== undefined) glimmer.s.left = Math.max(0, Math.min(glimmer.s.max, left | 0));
}
function islandNews() {
  const news = [];
  return islandFinds(news);
}
// yesterday's saplings are trees now (every sunrise, news or not)
function growSaplings() {
  trees.forEach(t => { if (t.young) { t.young = false; t.grow = 0; t.pivot.scale.setScalar(0.01); if (actor.isl === 0) for (let i = 0; i < 6; i++) spawn('leaf', t.x, L.HEIGHT.grass + 0.5, t.z, (Math.random() - 0.5) * 2, 2.2, (Math.random() - 0.5) * 2, 1, t.leafCol); } });
}
function islandFinds(news) {
  const I = islands[0], g = I.g;
  setGlimmer(null);
  const here = actor.isl === 0 ? L.cellAt(g, actor.pos.x, actor.pos.z) : null;
  const awayFromYou = (c, r) => !here || Math.abs(here.c - c) + Math.abs(here.r - r) > 2;
  const crabOn = (c, r) => crabs.some(cr => cr.isl === 0 && cr.s.hp > 0 && (k => k.c === c && k.r === r)(L.cellAt(g, cr.x, cr.z)));
  const beach = L.beachTiles(g, 1, g.marks.D, 2).filter(k => L.groundOf(g, k.c, k.r) === 'sand' && I.onFoot(k.c, k.r));
  const open = []; for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) if (L.groundOf(g, c, r) === 'grass') open.push({ c, r });
  const start = g.marks['@'][0], before = L.reachCount(g, start.c, start.r);
  const fits = (c, r) => {
    if (L.isSolid(g, c, r) || !awayFromYou(c, r) || crabOn(c, r)) return false;
    if (L.groundOf(g, c, r) === 'sand') return true; // shells lie on the sand; they don't block anything
    if (!L.spaced(g, c, r) || isStart(g, c, r) || placedAt(0, c, r) || inPlaza(c, r)) return false; // nothing grows on the plaza
    // a new tree or rock must never wall anything off or cut the way to the dock
    L.setSolid(g, c, r, true);
    const ok = L.reachCount(g, start.c, start.r) === before - 1 && !!L.path(g, start, I.dockCell);
    L.setSolid(g, c, r, false);
    return ok;
  };
  const finds = drops.filter(d => d.alive && d.find && d.isl === 0).length, extra = trees.filter(t => t.extra).length;
  const m = L.morning(clock.day, beach, open, fits, { finds, trees: extra });
  m.shells.forEach(k => { const p = L.center(g, k.c, k.r), d = spawnDrop(k.id, p.x + (Math.random() - 0.5) * 0.8, L.HEIGHT.sand + 0.25, p.z + (Math.random() - 0.5) * 0.8, 0, 0, 0, 0); d.find = true; });
  if (m.shells.length) news.push(m.shells.length + (m.shells.length === 1 ? ' shell' : ' shells') + ' washed up');
  if (m.sapling) { addTree(m.sapling.c, m.sapling.r, true); news.push('a sapling sprouted'); }
  if (m.rare) { setGlimmer(m.rare); news.push('a glimmer rock turned up'); }
  return news;
}
let newsOff = false; // tests switch the sunrise news off to keep the run predictable
function newDay() {
  log('clock.day', { day: clock.day });
  Sfx.dawn();
  L.questDay(quests, clock.day); // the double pay comes back
  rocks.forEach(rk => { if (rk.isl === 0 && !rk.rare && L.refillRock(rk.s)) { rk.show = 0.2; spawn('star', rk.x, rk.root.position.y + 1, rk.z, 0, 2, 0, 0.6); } });
  if (actor.isl === PEBBLE) pebbleStale = true; else layoutPebble(clock.day);
  growSaplings();
  const news = newsOff ? [] : islandNews();
  if (regrowBlooms() && !newsOff) news.push('the starflowers bloomed again');
  const back = seaGivesBack(); if (back) news.push(back);
  popText('Day ' + clock.day + '!', new THREE.Vector3(actor.pos.x, actor.pos.y + 2.2, actor.pos.z), true);
  if (news.length) { const t = news.join(', '); showHint('New on your island: ' + t.charAt(0) + t.slice(1), 4.5); }
  dayShown = -1;
}

/* ---------------- the bed: sleep through the night ---------------- */
let sleepT = -1, slept = false;
const sleepOn = () => sleepT >= 0;
function nearBed() {
  let best = null;
  for (const q of placed) {
    if (q.id !== 'bed' || q.isl !== actor.isl) continue;
    const d = Math.hypot(q.obj.position.x - actor.pos.x, q.obj.position.z - actor.pos.z);
    if (d < C.BENCH_REACH + 0.3 && (!best || d < best.d)) best = { kind: 'bed', q, d };
  }
  return best;
}
function goSleep() {
  if (sleepOn()) return false;
  if (!L.isNight(clock)) { Sfx.nope(); buzz(10); showHint('You can sleep once it gets dark', 2.4); return false; }
  sleepT = 0; slept = false; L.cancelQueue(swing); hideHint();
  if (joy.id !== null) joyEnd({ pointerId: joy.id });
  fadeEl.style.background = '#2c2858'; Sfx.open(); buzz(12);
  return true;
}
function stepSleep(dt) {
  if (!sleepOn()) return;
  sleepT += dt;
  if (sleepT >= 1.1 && !slept) { slept = true; const skip = C.DAY - clock.t; if (L.sleep(clock)) { burnAll(skip); newDay(); } if (health.hp < health.max) { L.healAll(health); renderHearts(health.hp); } }
  const f = sleepT < 0.8 ? sleepT / 0.8 : sleepT < 1.6 ? 1 : Math.max(0, 1 - (sleepT - 1.6) / 0.9);
  fadeEl.style.opacity = f.toFixed(3);
  if (sleepT >= 2.5) {
    sleepT = -1; fadeEl.style.opacity = '0'; fadeCol = '#' + skyCol.getHexString(); fadeEl.style.background = fadeCol;
    popText('Good morning!', new THREE.Vector3(actor.pos.x, actor.pos.y + 2.8, actor.pos.z), true);
  }
}

/* ---------------- your unicorn ----------------
   It first waits across the river in Starflower Meadow, then comes to say hi and you give it a name.
   After that: walk up and tap to hop on, steer with the same stick (much faster than walking), tap to hop off.
   Ride straight at the river (or tap the rainbow) and it leaps across. The Call button brings it to you from
   anywhere on your home island; it leaps the river by itself if it has to. Riding gives no extra carrying room
   (that's the saddle bag, later), and crabs leave you alone while you ride. */
function makeUnicorn() {
  const root = new THREE.Group(); scene.add(root);
  const body = new THREE.Group(); root.add(body);
  const sph = (r, c, sx = 1, sy = 1, sz = 1, line = 0.05) => { const m = mesh(new THREE.SphereGeometry(r, 16, 12), c, { line }); m.scale.set(sx, sy, sz); return m; };
  const torso = sph(0.5, P.uni, 0.82, 0.74, 1.24); torso.position.y = 1.0; body.add(torso);
  const belly = sph(0.4, P.uniShade, 0.85, 0.5, 1.05, 0); belly.position.set(0, 0.86, 0); body.add(belly);
  // legs: a pivot at the hip, a fluffy cuff and a lilac hoof
  const legG = new THREE.CylinderGeometry(0.1, 0.085, 0.62, 8), hoofG = new THREE.CylinderGeometry(0.105, 0.125, 0.15, 8);
  const legs = [[-0.22, 0.42, true, 0], [0.22, 0.42, true, 0.45], [-0.22, -0.42, false, Math.PI], [0.22, -0.42, false, Math.PI + 0.45]].map(([x, z, front, off]) => {
    const pv = new THREE.Group(); pv.position.set(x, 0.8, z); body.add(pv);
    const lg = mesh(legG, P.uni, { line: 0.08 }); lg.position.y = -0.31; pv.add(lg);
    const cuff = sph(0.12, P.white, 1, 0.6, 1, 0.08); cuff.position.y = -0.56; pv.add(cuff);
    const hf = mesh(hoofG, P.hoof, { flat: true, line: 0.08 }); hf.position.y = -0.7; pv.add(hf);
    return { pv, front, off };
  });
  // neck and head pivot at the withers, so grazing just tips it down
  const neck = new THREE.Group(); neck.position.set(0, 1.2, 0.42); body.add(neck);
  const nk = mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.66, 10), P.uni, { line: 0.06 }); nk.position.set(0, 0.27, 0.08); nk.rotation.x = 0.38; neck.add(nk);
  const head = new THREE.Group(); head.position.set(0, 0.6, 0.27); neck.add(head);
  head.add(sph(0.33, P.uni, 0.86, 0.88, 1.0));
  const snout = sph(0.23, P.snout, 0.88, 0.72, 0.95, 0.07); snout.position.set(0, -0.12, 0.27); head.add(snout);
  [-0.075, 0.075].forEach(x => { const n = mesh(new THREE.SphereGeometry(0.025, 6, 5), P.eye, { cast: false }); n.position.set(x, -0.1, 0.48); head.add(n); });
  const eyes = [-1, 1].map(sd => {
    const e = new THREE.Group(); e.position.set(sd * 0.21, 0.05, 0.22); e.rotation.y = sd * 0.5; head.add(e);
    const ball = mesh(new THREE.SphereGeometry(0.068, 10, 8), P.eye, { cast: false }); ball.scale.set(0.8, 1.15, 0.5); e.add(ball);
    const hi = mesh(new THREE.SphereGeometry(0.022, 6, 5), P.white, { cast: false }); hi.position.set(0.012, 0.035, 0.03); e.add(hi);
    const ck = mesh(new THREE.SphereGeometry(0.06, 8, 6), P.cheeks, { cast: false }); ck.scale.set(1, 0.55, 0.4); ck.position.set(sd * 0.01, -0.12, 0.0); e.add(ck);
    return e;
  });
  const ears = [-1, 1].map(sd => {
    const ear = new THREE.Group(); ear.position.set(sd * 0.16, 0.27, -0.06); ear.rotation.z = -sd * 0.35; head.add(ear);
    const o = mesh(new THREE.ConeGeometry(0.085, 0.22, 6), P.uni, { flat: true, line: 0.08 }); o.position.y = 0.09; ear.add(o);
    const i = mesh(new THREE.ConeGeometry(0.045, 0.14, 6), P.snout, { flat: true, cast: false }); i.position.set(0, 0.07, 0.04); ear.add(i);
    return ear;
  });
  // the horn: gold with a pale spiral, and a soft glow that shows at night
  const horn = new THREE.Group(); horn.position.set(0, 0.29, 0.12); horn.rotation.x = 0.45; head.add(horn);
  const hc = mesh(new THREE.ConeGeometry(0.075, 0.48, 10), P.horn, { flat: true, line: 0.1 }); hc.position.y = 0.24; horn.add(hc);
  [0.08, 0.18, 0.28].forEach((y, i) => { const ring = mesh(new THREE.TorusGeometry(0.062 - i * 0.017, 0.014, 5, 12), P.horn2, { cast: false }); ring.position.y = y; ring.rotation.x = Math.PI / 2 + 0.25; horn.add(ring); });
  const halo = glowBall(0xfff0a8, 1.0); halo.position.y = 0.42; horn.add(halo);
  // rainbow mane down the back of the neck, a forelock, and a rainbow tail
  const mane = [];
  [[0, 0.83, 0.02, 0.14], [0.03, 0.7, -0.08, 0.15], [-0.03, 0.55, -0.12, 0.15], [0.03, 0.4, -0.13, 0.15], [-0.03, 0.25, -0.13, 0.14], [0.02, 0.1, -0.12, 0.13]].forEach(([x, y, z, r], i) => {
    const m = sph(r, RAINBOW[i % 6], 1, 1, 1, 0.07); m.position.set(x, y, z); neck.add(m); mane.push({ m, y });
  });
  [[0, 0.3, 0.02, 0.1, 5], [0.07, 0.25, 0.11, 0.08, 0]].forEach(([x, y, z, r, c]) => { const f = sph(r, RAINBOW[c], 1, 1, 1, 0.08); f.position.set(x, y, z); head.add(f); });
  const tail = new THREE.Group(); tail.position.set(0, 1.12, -0.6); body.add(tail);
  [[0, -0.05, -0.1, 0.14], [0.02, -0.2, -0.22, 0.155], [-0.02, -0.36, -0.28, 0.15], [0, -0.52, -0.29, 0.13], [0.01, -0.66, -0.25, 0.1]].forEach(([x, y, z, r], i) => { const t = sph(r, RAINBOW[(i + 2) % 6], 1, 1, 1, 0.07); t.position.set(x, y, z); tail.add(t); });
  // a pink saddle blanket with a cream seat; `seat` is where you sit
  const blanket = mesh(new THREE.BoxGeometry(0.7, 0.06, 0.62), P.saddle, { flat: true, line: 0.05 }); blanket.position.set(0, 1.35, -0.06); body.add(blanket);
  [-0.31, 0.31].forEach(z => { const tr = mesh(new THREE.BoxGeometry(0.72, 0.07, 0.07), P.saddleTrim, { flat: true, cast: false }); tr.position.set(0, 1.36, -0.06 + z); body.add(tr); });
  const seatM = sph(0.22, P.fence, 1.15, 0.32, 1.2, 0.08); seatM.position.set(0, 1.41, -0.08); body.add(seatM);
  const seat = new THREE.Object3D(); seat.position.set(0, 1.03, -0.1); body.add(seat);
  // the flower crown, hidden until you make it
  const crown = new THREE.Group(); crown.position.set(0, 0.25, 0.02); crown.rotation.x = 0.2; head.add(crown); crown.visible = false;
  const vine = mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 18), P.leaf2, { line: 0.12 }); vine.rotation.x = Math.PI / 2; crown.add(vine);
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2, f = mesh(bloomStarG, i % 2 ? P.bloom : P.starflower, { line: 0.14, cast: false });
    f.scale.setScalar(0.62); f.position.set(Math.sin(a) * 0.25, 0.04, Math.cos(a) * 0.25); f.rotation.y = a; crown.add(f);
  }
  // toy 14: sockets (L.SOCKETS.unicorn), the same idea as yours: head (where the crown sits) and back, behind the
  // seat, where the saddle bag will hang. Nothing goes in them yet.
  const sockets = { head: new THREE.Group(), back: new THREE.Group() };
  sockets.head.position.set(0, 0.25, 0.02); head.add(sockets.head); sockets.back.position.set(0, 1.32, -0.36); body.add(sockets.back);
  return { root, body, legs, neck, head, eyes, ears, horn, halo, mane, tail, seat, crown, sockets };
}
const uni = Object.assign(makeUnicorn(), {
  met: false, name: '', pos: new THREE.Vector3(), yaw: 0, state: 'idle', // 'idle' | 'come' | 'ridden'
  path: null, wp: 1, repath: 0, stuck: 0, leap: null, gait: 0, rv: 0, rdx: 0, rdz: 1, ph: 0, push: 0, footPush: 0,
  graze: 0, grazeT: 4, look: 0, blinkT: 2.5, earT: 3, hop: 0, squash: 0, wander: null, wanderT: 6,
  needName: false, nameT: 0, meetT: 0, beat: 0, trail: 0, leaps: 0, firstCome: false,
  isl: 0 // which island your unicorn is on: home, or Pebble Rock when you call it there (toy 12)
});
const MEET_AFTER = 7; // seconds of play at home before your unicorn first comes to say hi
const callB = $('callb'); $('cico').innerHTML = ICONS.uni; $('nmico').innerHTML = ICONS.uni;
const home = () => islands[0];
const uniI = () => islands[uni.isl]; // the island your unicorn is on
const withUni = () => actor.isl === uni.isl;
const uniName = () => uni.name || L.NAMES[0];
function placeUni(x, z, yaw) {
  uni.pos.set(x, hAt(uniI(), x, z) || L.HEIGHT.grass, z); uni.yaw = yaw || 0;
  uni.state = 'idle'; uni.path = null; uni.leap = null; uni.wander = null; uni.gait = 0; uni.rv = 0;
}
// A spot near (x,z) where your unicorn fits, on the same side of the river as (x,z) if it can be.
function uniSpotNear(x, z, rad) {
  const I = uniI(), g = I.g, k0 = L.cellAt(g, x, z), side = I.onFoot(k0.c, k0.r);
  for (const r of rad || [2.4, 3.2, 4.2, 5.4]) for (let i = 0; i < 12; i++) {
    const a = 0.6 + i / 12 * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, k = L.cellAt(g, px, pz);
    if (L.canStand(g, px, pz, C.UNI_R) && I.onFoot(k.c, k.r) === side) return { x: px, z: pz };
  }
  return null;
}
function showUniWear() { uni.crown.visible = L.wears(kit, 'crown'); }
function hearts(x, y, z, n) { for (let i = 0; i < n; i++) spawn('heart', x + (Math.random() - 0.5) * 0.9, y + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.2, 1.3 + Math.random() * 0.8, (Math.random() - 0.5) * 1.2, 1.3 + Math.random() * 0.4); }
function sparkles(x, y, z, n, up = 3) { for (let i = 0; i < n; i++) spawn('spark', x, y, z, (Math.random() - 0.5) * 3.2, up + Math.random() * 2, (Math.random() - 0.5) * 3.2, 0.8, RAINBOW[i % 6]); }
function happyUni(n = 6) { uni.hop = 0.55; Sfx.neigh(); Sfx.hearts(); hearts(uni.pos.x, uni.pos.y + 2.1, uni.pos.z, n); }

// a target for the action button: your unicorn, when you're walking beside it
function nearUni() {
  if (!uni.met || uni.needName || !withUni() || uni.leap || uni.state === 'ridden') return null;
  const d = Math.hypot(uni.pos.x - actor.pos.x, uni.pos.z - actor.pos.z);
  return d < 2.3 ? { kind: 'uni', d: d - 0.5 } : null;
}
// starflowers you can pick (walking, or leaning down from the saddle)
function nearBloom() {
  let best = null; const reach = actor.mode === 'ride' ? 2.3 : 1.7;
  for (const b of blooms) {
    if (b.picked || b.isl !== actor.isl) continue;
    const d = Math.hypot(b.x - actor.pos.x, b.z - actor.pos.z);
    if (d < reach && (!best || d < best.d)) best = { kind: 'bloom', b, d };
  }
  return best;
}
function pickBloom(b) {
  if (!b || b.picked) return false;
  b.picked = true; b.grow = 1;
  const y = L.HEIGHT.grass;
  spawnDrop('starflower', b.x, y + 0.7, b.z, (actor.pos.x - b.x) * 0.6, 3.2, (actor.pos.z - b.z) * 0.6, b.isl);
  sparkles(b.x, y + 0.6, b.z, 8, 2); Sfx.pluck(); buzz(12);
  tellOnce('bloom', 'A starflower! They grow back each morning. 3 make a flower crown for ' + uniName() + ' at the workbench', 5.5);
  quest('bloom');
  return true;
}
function regrowBlooms() {
  let n = 0;
  blooms.forEach(b => { if (!b.picked) return; b.picked = false; b.grow = 0; n++; });
  return n;
}
function stepBlooms(dt, tt) {
  const night = 1 - skyNow.day;
  for (const b of blooms) {
    if (b.picked) { b.grow = Math.max(0, b.grow - dt * 5); } else if (b.grow < 1) b.grow = Math.min(1, b.grow + dt * 1.6);
    const g = b.grow, s = b.picked ? g : 1 + Math.sin(g * Math.PI) * 0.25 - (1 - g) * (1 - g);
    b.heads.scale.setScalar(Math.max(0.01, s)); b.heads.visible = s > 0.02;
    b.heads.rotation.z = Math.sin(tt * 1.6 + b.ph) * 0.06;
    b.glow.material.opacity = b.picked ? 0 : (0.05 + 0.5 * night) * (0.75 + 0.25 * Math.sin(tt * 2.2 + b.ph));
    b.glow.scale.setScalar(1 + night * 0.4);
  }
}

/* call, come, arrive */
function callUni() {
  Sfx.init();
  if (!uni.met || menuOpen || actor.mode !== 'walk' || voyage) return false;
  Sfx.whistle(); buzz(10); callB.classList.remove('bump'); void callB.offsetWidth; callB.classList.add('bump');
  popText('\u266A', new THREE.Vector3(actor.pos.x + 0.3, actor.pos.y + 2, actor.pos.z), true);
  if (!withUni()) { // across the sea: your unicorn sparkles over to you (unicorns are a little bit magic)
    uni.isl = actor.isl; uni.leap = null; uni.state = 'idle';
    const sp = uniSpotNear(actor.pos.x, actor.pos.z, [2.2, 3, 4, 5.5]); if (!sp) { uni.isl = 0; return false; }
    placeUni(sp.x, sp.z, Math.atan2(actor.pos.x - sp.x, actor.pos.z - sp.z));
    sparkles(sp.x, uni.pos.y + 1, sp.z, 18); Sfx.poof(); Sfx.neigh(0.8, 0.25); uniArrive();
    tellOnce('uniOver', uniName() + ' sparkled across the sea to you! Hop on: Bogdogs can\'t reach you up there, and can\'t keep up', 5.5);
    return true;
  }
  const d = Math.hypot(uni.pos.x - actor.pos.x, uni.pos.z - actor.pos.z);
  if (d < 2.8 && !uni.leap) { uni.state = 'idle'; uni.yaw = Math.atan2(actor.pos.x - uni.pos.x, actor.pos.z - uni.pos.z); happyUni(4); showHint(uniName() + ' is right here!', 2); return true; }
  Sfx.neigh(0.7, 0.35);
  comeToYou();
  return true;
}
// your unicorn goes back home (when you sail off or faint away from home): it waits beside the start tile
function uniHome(show) {
  if (show && withUni()) { for (let i = 0; i < 7; i++) spawn('puff', uni.pos.x + (Math.random() - 0.5), uni.pos.y + 0.8, uni.pos.z + (Math.random() - 0.5), 0, 0.8, 0, 0.7); sparkles(uni.pos.x, uni.pos.y + 1, uni.pos.z, 12); }
  uni.isl = 0;
  const hg = home().g, s = hg.marks['@'][0], p = L.center(hg, s.c, s.r), sp = uniSpotNear(p.x, p.z) || p;
  placeUni(sp.x, sp.z, Math.atan2(p.x - sp.x, p.z - sp.z));
}
function comeToYou() { uni.state = 'come'; uni.path = null; uni.repath = 0; uni.stuck = 0; uni.wander = null; }
function poofToYou() {
  const sp = uniSpotNear(actor.pos.x, actor.pos.z, [2.2, 3, 4, 5.5]); if (!sp) { uni.state = 'idle'; return; }
  for (let i = 0; i < 7; i++) spawn('puff', uni.pos.x + (Math.random() - 0.5), uni.pos.y + 0.8, uni.pos.z + (Math.random() - 0.5), 0, 0.8, 0, 0.7);
  placeUni(sp.x, sp.z, Math.atan2(actor.pos.x - sp.x, actor.pos.z - sp.z));
  sparkles(sp.x, uni.pos.y + 1, sp.z, 12); Sfx.poof();
  uniArrive();
}
function uniArrive() {
  uni.state = 'idle'; uni.path = null; uni.wander = null; uni.wanderT = 6 + Math.random() * 4;
  uni.yaw = Math.atan2(actor.pos.x - uni.pos.x, actor.pos.z - uni.pos.z);
  happyUni(uni.met ? 5 : 9);
  if (!uni.met) { uni.needName = true; uni.nameT = 0.9; }
}
function startMeet() {
  if (uni.met || uni.state === 'come') return;
  uni.firstCome = true; comeToYou(); Sfx.neigh(0.6);
  showHint('Hooves! Someone is coming to say hi', 4);
}

/* naming */
const namerEl = $('namer'), nmIn = $('nmin'), nmChips = $('nmchips');
let nameOpen = false, namePick = '';
function openNamer() {
  if (menuOpen) return;
  nameOpen = true; namePick = L.NAMES[Math.floor(Math.random() * L.NAMES.length)]; nmIn.value = '';
  nmChips.innerHTML = '';
  L.NAMES.forEach(n => {
    const b = document.createElement('button'); b.className = 'chip' + (n === namePick ? ' on' : ''); b.textContent = n;
    b.addEventListener('click', () => { namePick = n; nmIn.value = ''; Sfx.pop(2); buzz(6); [...nmChips.children].forEach(c => c.classList.toggle('on', c === b)); });
    nmChips.appendChild(b);
  });
  openSheet(namerEl);
  if (!touchy) setTimeout(() => { try { nmIn.focus(); } catch (e) { } }, 50);
}
nmIn.addEventListener('input', () => { if (nmIn.value.trim()) [...nmChips.children].forEach(c => c.classList.remove('on')); });
$('nmok').addEventListener('click', () => closeSheet());
// closing the sheet, however it closes, names your unicorn: what you typed, else the name you picked
function finishName() {
  nameOpen = false; namerEl.classList.add('hide');
  try { nmIn.blur(); } catch (e) { }
  if (uni.met) return;
  uni.name = L.cleanName(nmIn.value) || namePick || L.NAMES[0];
  uni.met = true; uni.needName = false;
  popText('Hi, ' + uni.name + '!', new THREE.Vector3(uni.pos.x, uni.pos.y + 2.6, uni.pos.z), true);
  happyUni(8); sparkles(uni.pos.x, uni.pos.y + 1.8, uni.pos.z, 14); buzz([14, 40, 14, 40, 30]);
  callB.classList.remove('bump'); void callB.offsetWidth; callB.classList.add('bump');
  showHint(uni.name + '! Walk up and ' + (touchy ? 'tap the button' : 'press Space') + ' to hop on. The Call button brings ' + uni.name + ' to you', 6.5);
}

/* riding */
function seatPos() { uni.root.updateMatrixWorld(true); return uni.seat.getWorldPosition(new THREE.Vector3()); }
function mountUni() {
  if (actor.mode !== 'walk' || !uni.met || uni.leap) return false;
  L.cancelQueue(swing); if (build.on) setBuild(false);
  uni.state = 'ridden'; uni.path = null; uni.wander = null; uni.graze = 0;
  actor.mode = 'hop'; hideHint(); holdTool('none');
  const to = seatPos();
  actor.yaw = Math.atan2(uni.pos.x - actor.pos.x, uni.pos.z - actor.pos.z);
  hop = { from: actor.pos.clone(), to, t: 0, dur: 0.42, then: () => {
    actor.mode = 'ride'; actor.pos.copy(uni.pos); actor.yaw = uni.yaw; actor.r = C.UNI_R; actor.speed = C.RIDE;
    uni.rv = 0; uni.rdx = Math.sin(uni.yaw); uni.rdz = Math.cos(uni.yaw);
    Sfx.neigh(); buzz(15); hearts(uni.pos.x, uni.pos.y + 2.3, uni.pos.z, 3);
    tellOnce('ride', (touchy ? 'Drag to gallop! ' : 'WASD to gallop! ') + 'Ride straight at the river in the south and ' + uniName() + ' leaps it. ' + (touchy ? 'Tap the button' : 'Space') + ' to hop off', 6.5);
  } };
  return true;
}
function dismountUni() {
  if (actor.mode !== 'ride' || uni.leap) return false;
  const g = uniI().g, sx = Math.sin(uni.yaw), sz = Math.cos(uni.yaw);
  // hop off to the side, else behind, else in front
  const tries = [[-sz * 1.15, sx * 1.15], [sz * 1.15, -sx * 1.15], [-sx * 1.5, -sz * 1.5], [sx * 1.6, sz * 1.6], [-sz * 1.6, sx * 1.6], [sz * 1.6, -sx * 1.6]];
  let spot = null;
  for (const [dx, dz] of tries) { const x = uni.pos.x + dx, z = uni.pos.z + dz; if (L.canStand(g, x, z, C.BODY)) { spot = { x, z }; break; } }
  if (!spot) { Sfx.nope(); showHint('No room to hop off here', 2); return false; }
  const from = seatPos();
  uni.state = 'idle'; uni.rv = 0; uni.gait = 0; uni.wanderT = 8; uni.pos.copy(actor.pos);
  actor.mode = 'hop'; actor.r = C.BODY; actor.speed = C.SPEED;
  actor.pos.copy(from);
  hop = { from, to: new THREE.Vector3(spot.x, hAt(uniI(), spot.x, spot.z) || L.HEIGHT.grass, spot.z), t: 0, dur: 0.38, then: () => { actor.mode = 'walk'; holdTool('axe'); Sfx.place(); } };
  return true;
}
// leap: the same for riding and for your unicorn coming to you on its own
function leapTo(to, ridden) {
  const fy = uni.pos.y, ty = hAt(uniI(), to.x, to.z) || L.HEIGHT.grass, d = Math.hypot(to.x - uni.pos.x, to.z - uni.pos.z);
  if (ridden) told.leapt = true;
  uni.leap = { fx: uni.pos.x, fz: uni.pos.z, fy, tx: to.x, tz: to.z, ty, t: 0, dur: C.LEAP_TIME * (0.85 + d * 0.025), h: 1.2 + d * 0.13, ridden };
  uni.yaw = Math.atan2(to.x - uni.pos.x, to.z - uni.pos.z); if (ridden) actor.yaw = uni.yaw;
  uni.push = 0; Sfx.leap(); if (ridden) { Sfx.neigh(0.8, 0.05); buzz(15); }
  for (let i = 0; i < 5; i++) spawn('puff', uni.pos.x + (Math.random() - 0.5), uni.pos.y + 0.1, uni.pos.z + (Math.random() - 0.5), (Math.random() - 0.5), 0.6, (Math.random() - 0.5), 0.5);
}
function stepLeap(dt) {
  const J = uni.leap; J.t += dt;
  const k = Math.min(1, J.t / J.dur);
  uni.pos.set(J.fx + (J.tx - J.fx) * k, J.fy + (J.ty - J.fy) * k + Math.sin(k * Math.PI) * J.h, J.fz + (J.tz - J.fz) * k);
  // a rainbow trail
  uni.trail += dt;
  while (uni.trail > 0.02) { uni.trail -= 0.02; spawn('spark', uni.pos.x - Math.sin(uni.yaw) * 0.6 + (Math.random() - 0.5) * 0.3, uni.pos.y + 0.9 + (Math.random() - 0.5) * 0.3, uni.pos.z - Math.cos(uni.yaw) * 0.6, (Math.random() - 0.5) * 0.4, 0.4, (Math.random() - 0.5) * 0.4, 0.9, RAINBOW[uni.beat++ % 6]); }
  if (k < 1) return false;
  uni.leap = null; uni.pos.y = J.ty; uni.squash = 1; uni.leaps++;
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; spawn('puff', uni.pos.x + Math.cos(a) * 0.6, uni.pos.y + 0.1, uni.pos.z + Math.sin(a) * 0.6, Math.cos(a) * 1.4, 0.3, Math.sin(a) * 1.4, 0.55); }
  sparkles(uni.pos.x, uni.pos.y + 0.4, uni.pos.z, 10, 2.5); Sfx.land();
  if (J.ridden) {
    quest('jump');
    buzz([20, 30, 25]); shake = Math.min(1, shake + 0.4);
    if (!told.wheee) { told.wheee = true; popText('Wheee!', new THREE.Vector3(uni.pos.x, uni.pos.y + 3, uni.pos.z), true); }
    const k2 = L.cellAt(home().g, uni.pos.x, uni.pos.z);
    if (uni.isl === 0 && !home().onFoot(k2.c, k2.r)) tellOnce('meadow', 'Starflower Meadow! Starflowers only grow here, and they glow at night. Pick 3 for a flower crown for ' + uniName(), 6);
  }
  return true;
}
// can the rider leap from here, facing yaw?
const leapHere = yaw => actor.mode === 'ride' && actor.isl === 0 && !uni.leap ? L.leapAt(home().g, home().isRiver, actor.pos.x, actor.pos.z, yaw, C.UNI_R) : null;
function rideAct() {
  if (uni.leap) return;
  const lp = leapHere(actor.yaw);
  if (lp) { leapTo(lp, true); return; }
  const b = nearBloom(); if (b) { pickBloom(b.b); return; }
  dismountUni();
}
// riding: the same stick, much faster, with a little speed-up and slow-down so it feels like a gallop
function stepRide(dt, inp) {
  const I = uniI();
  if (uni.leap) { stepLeap(dt); actor.pos.copy(uni.pos); }
  else {
    uni.rv += (inp.m - uni.rv) * Math.min(1, dt * (inp.m > uni.rv ? 6 : 5));
    if (inp.m > 0) { const d = Math.hypot(inp.x, inp.y) || 1; uni.rdx = inp.x / d; uni.rdz = inp.y / d; actor.yaw = L.angTo(actor.yaw, Math.atan2(inp.x, inp.y), dt * 9); }
    if (uni.rv > 0.01) { const m = L.move(I.g, actor.pos.x, actor.pos.z, actor.pos.x + uni.rdx * L.rideSpeed(buffs) * uni.rv * dt, actor.pos.z + uni.rdz * L.rideSpeed(buffs) * uni.rv * dt, actor.r); actor.pos.x = m[0]; actor.pos.z = m[1]; }
    const gy = hAt(I, actor.pos.x, actor.pos.z); if (gy !== null) actor.pos.y += (gy - actor.pos.y) * Math.min(1, dt * 12);
    // ride straight at the river and your unicorn leaps by itself
    const lp = inp.m > 0.6 ? leapHere(Math.atan2(inp.x, inp.y)) : null;
    if (lp) { uni.push += dt; if (uni.push >= C.PUSH) leapTo(lp, true); } else uni.push = 0;
  }
  uni.pos.copy(actor.pos); uni.yaw = actor.yaw; uni.gait = uni.leap ? 0.6 : uni.rv;
  // sparkles off the hooves at a full gallop
  if (!uni.leap && uni.rv > 0.7) { uni.trail += dt; if (buffs.gallop > 0 && Math.random() < dt * 14) spawn('star', uni.pos.x - uni.rdx * 0.9 + (Math.random() - 0.5) * 0.6, uni.pos.y + 0.5 + Math.random() * 0.6, uni.pos.z - uni.rdz * 0.9 + (Math.random() - 0.5) * 0.6, -uni.rdx * 1.5, 1.5, -uni.rdz * 1.5, 0.45); if (uni.trail > 0.07) { uni.trail = 0; spawn('spark', uni.pos.x - uni.rdx * 0.8 + (Math.random() - 0.5) * 0.5, uni.pos.y + 0.15, uni.pos.z - uni.rdz * 0.8 + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.6, 1.4 + Math.random(), (Math.random() - 0.5) * 0.6, 0.55, RAINBOW[uni.beat++ % 6]); } }
}

/* your unicorn on its own: coming to you, idling, grazing, wandering a little */
function uniMove(tx, tz, speed, dt) {
  const g = uniI().g, dx = tx - uni.pos.x, dz = tz - uni.pos.z, d = Math.hypot(dx, dz) || 1, s = Math.min(d, speed * dt);
  const m = L.move(g, uni.pos.x, uni.pos.z, uni.pos.x + dx / d * s, uni.pos.z + dz / d * s, C.UNI_R);
  const moved = Math.hypot(m[0] - uni.pos.x, m[1] - uni.pos.z);
  uni.pos.x = m[0]; uni.pos.z = m[1];
  const gy = hAt(uniI(), uni.pos.x, uni.pos.z); if (gy !== null) uni.pos.y += (gy - uni.pos.y) * Math.min(1, dt * 12);
  uni.yaw = L.angTo(uni.yaw, Math.atan2(dx, dz), dt * 8);
  return moved;
}
function stepUni(dt, tt) {
  const I = uniI(), g = I.g;
  // the first meeting: a little while after you start playing at home
  if (!uni.met && !uni.needName && uni.state === 'idle' && actor.isl === 0 && uni.isl === 0 && actor.mode === 'walk' && !menuOpen && !sleepOn() && !koOn() && intro.step === 'done' && !talkOn() && (plazaUp() || !data.plaza.unicornAfter)) { uni.meetT += dt; if (uni.meetT >= MEET_AFTER) startMeet(); }
  if (uni.needName && (uni.nameT -= dt) <= 0 && actor.mode === 'walk' && !menuOpen && !sleepOn() && !koOn()) openNamer();
  if (uni.state !== 'ridden') {
    let gait = 0;
    if (uni.leap) { stepLeap(dt); gait = 0.6; }
    else if (uni.state === 'come') {
      if (!withUni() || (actor.mode !== 'walk' && actor.mode !== 'ride') || koOn() || sleepOn()) { uni.state = 'idle'; uni.meetT = 0; }
      else {
        const d = Math.hypot(actor.pos.x - uni.pos.x, actor.pos.z - uni.pos.z);
        if (d < 2.1) uniArrive();
        else {
          uni.repath -= dt;
          if (uni.repath <= 0 || !uni.path) {
            uni.path = L.uniPath(g, I.isRiver, L.cellAt(g, uni.pos.x, uni.pos.z), L.cellAt(g, actor.pos.x, actor.pos.z)); uni.wp = 1; uni.repath = 0.6;
            if (!uni.path) { poofToYou(); return poseUni(dt, tt); }
          }
          const w = uni.path[uni.wp], prev = uni.path[uni.wp - 1];
          if (w && Math.abs(w.c - prev.c) + Math.abs(w.r - prev.r) > 1) { const p = L.center(g, w.c, w.r); uni.wp++; leapTo(p, false); }
          else {
            const p = w ? L.center(g, w.c, w.r) : actor.pos;
            const moved = uniMove(p.x, p.z, C.RIDE * 0.85, dt); gait = 0.85;
            if (w && Math.hypot(p.x - uni.pos.x, p.z - uni.pos.z) < 0.45) uni.wp++;
            uni.stuck = moved < C.RIDE * 0.85 * dt * 0.2 ? uni.stuck + dt : 0;
            if (uni.stuck > 1.5) poofToYou();
          }
        }
      }
    } else { // idle
      const d = Math.hypot(actor.pos.x - uni.pos.x, actor.pos.z - uni.pos.z), near = withUni() && d < 7;
      uni.grazeT -= dt; if (uni.grazeT <= 0) { uni.grazeT = 3 + Math.random() * 5; uni.grazing = !uni.grazing && !near; }
      if (near && d < 4) uni.grazing = false;
      uni.wanderT -= dt;
      if (uni.wanderT <= 0 && !uni.wander) {
        uni.wanderT = 7 + Math.random() * 6;
        if (!near) { const a = Math.random() * Math.PI * 2, x = uni.pos.x + Math.sin(a) * 1.6, z = uni.pos.z + Math.cos(a) * 1.6, k = L.cellAt(g, x, z), k0 = L.cellAt(g, uni.pos.x, uni.pos.z); if (L.canStand(g, x, z, C.UNI_R) && I.onFoot(k.c, k.r) === I.onFoot(k0.c, k0.r)) { uni.wander = { x, z, t: 3 }; uni.grazing = false; } }
      }
      if (uni.wander) { uni.wander.t -= dt; const moved = uniMove(uni.wander.x, uni.wander.z, 1.5, dt); gait = 0.22; if (moved < 0.002 || uni.wander.t <= 0) uni.wander = null; }
    }
    uni.gait += (gait - uni.gait) * Math.min(1, dt * 6);
  }
  poseUni(dt, tt);
}
function poseUni(dt, tt) {
  const u = uni, G = u.gait;
  u.ph += dt * (3 + 10 * G);
  // hoofbeats: da-da-dum, quieter the further away
  if (!u.leap && G > 0.15 && withUni()) {
    const b = Math.floor(u.ph / 1.6);
    if (b !== u.lastBeat) { u.lastBeat = b; const vol = u.state === 'ridden' ? 1 : Math.max(0, 1 - Math.hypot(u.pos.x - actor.pos.x, u.pos.z - actor.pos.z) / 22); if (vol > 0.05 && b % 4 !== 3) Sfx.clop(vol * (0.4 + 0.6 * G)); }
  }
  let y = u.pos.y, pitch = 0, bob = 0, tuck = 0;
  if (u.leap) { const k = Math.min(1, u.leap.t / u.leap.dur); pitch = -0.32 * Math.cos(k * Math.PI); tuck = Math.sin(Math.min(1, k * 1.4) * Math.PI / 2) * (1 - Math.max(0, k - 0.8) / 0.2); }
  else { bob = Math.abs(Math.sin(u.ph)) * 0.14 * G; pitch = Math.sin(u.ph) * 0.07 * G; }
  if (u.hop > 0) { u.hop = Math.max(0, u.hop - dt); const k = 1 - u.hop / 0.55, s = Math.sin(k * Math.PI); y += s * 0.42; pitch -= s * 0.3; tuck = Math.max(tuck, s * 0.7); }
  u.squash = Math.max(0, u.squash - dt * 3.5);
  const q = Math.sin(u.squash * Math.PI * 2) * 0.12 * u.squash, br = 1 + Math.sin(tt * 2.1) * 0.012;
  u.root.position.set(u.pos.x, y, u.pos.z); u.root.rotation.y = u.yaw;
  u.body.position.y = bob; u.body.rotation.x = pitch; u.body.scale.set((1 + q) * br, (1 - q) / br, 1 + q);
  u.legs.forEach(l => { l.pv.rotation.x = tuck ? (l.front ? -1.15 : 0.95) * tuck : Math.sin(u.ph + l.off) * 0.78 * G; });
  // head: grazing tips it down; otherwise it looks at you when you're close
  u.graze += ((u.grazing && u.state === 'idle' && !u.leap ? 1 : 0) - u.graze) * Math.min(1, dt * 3);
  let look = 0;
  if (u.state === 'idle' && withUni() && !u.grazing) { const dx = actor.pos.x - u.pos.x, dz = actor.pos.z - u.pos.z; if (Math.hypot(dx, dz) < 7) look = Math.max(-0.7, Math.min(0.7, Math.atan2(Math.sin(Math.atan2(dx, dz) - u.yaw), Math.cos(Math.atan2(dx, dz) - u.yaw)))); }
  u.look += (look - u.look) * Math.min(1, dt * 4);
  u.neck.rotation.set(u.graze * 1.05 + Math.sin(u.ph * 2) * 0.06 * G + Math.sin(tt * 2.1) * 0.02 - (u.leap ? 0.25 * tuck : 0), u.look, 0);
  u.head.rotation.x = u.graze * 0.35 + Math.sin(tt * 3.2) * 0.04 * u.graze;
  u.mane.forEach((m, i) => { m.m.position.y = m.y + Math.sin(u.ph * 2 + i * 0.8) * 0.035 * G; });
  u.tail.rotation.x = -0.35 - 0.7 * G - (u.leap ? 0.4 : 0); u.tail.rotation.y = Math.sin(tt * 2.3) * 0.35 * (1 - G) + Math.sin(u.ph) * 0.15 * G;
  // blink, and an ear flick now and then
  u.blinkT -= dt; if (u.blinkT <= 0) { u.blinkT = 2.5 + Math.random() * 3.5; u.blink = 0.13; }
  u.blink = Math.max(0, (u.blink || 0) - dt); u.eyes.forEach(e => { e.scale.y = u.blink > 0 ? 0.15 : 1; });
  u.earT -= dt; if (u.earT <= 0) { u.earT = 2 + Math.random() * 4; u.earF = 0.25; }
  u.earF = Math.max(0, (u.earF || 0) - dt); u.ears.forEach((e, i) => { e.rotation.x = i === 0 ? Math.sin(u.earF * 25) * 0.35 * (u.earF > 0) : 0; });
  u.halo.material.opacity = (1 - skyNow.day) * (0.6 + 0.15 * Math.sin(tt * 3)); u.halo.scale.setScalar(0.8 + (1 - skyNow.day) * 0.4); u.halo.visible = skyNow.day < 0.98;
  // when you're riding, you sit on the saddle, legs either side, holding on
  if (actor.mode === 'ride') {
    u.root.updateMatrixWorld(true);
    u.seat.getWorldPosition(doll.root.position);
    doll.root.rotation.set(pitch * 0.8, u.yaw, 0);
    doll.legs[0].rotation.set(-0.45, 0, -0.95); doll.legs[1].rotation.set(-0.45, 0, 0.95);
    doll.arms[0].rotation.x = doll.arms[1].rotation.x = -1.05 + Math.sin(u.ph * 2) * 0.1 * G;
    doll.body.position.y = 0; doll.body.rotation.set(0.08 + 0.14 * G, 0, 0); doll.head.rotation.x = -0.06 * G;
  }
}
callB.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); callUni(); });
callB.addEventListener('click', e => { if (e.detail === 0) callUni(); });

/* ---------------- the workbench: crafting ---------------- */
const craftEl = $('craft'), cardsEl = $('cards'), footEl = $('craftfoot');
let menuOpen = false, menuBench = null, chestOpen = null, gearOpen = false;
function openSheet(el) {
  menuOpen = true; L.cancelQueue(swing);
  if (joy.id !== null) joyEnd({ pointerId: joy.id });
  if (build.on) setBuild(false);
  hideHint(); Sfx.open(); buzz(8);
  el.classList.remove('hide'); renderBar();
}
function closeSheet() {
  if (!menuOpen) return;
  menuOpen = false; craftEl.classList.add('hide'); chestEl.classList.add('hide'); cookEl.classList.add('hide'); fireOpen = null; gearEl.classList.add('hide'); pauseEl.classList.add('hide'); paused = false; if (dexOpen) showDex(false);
  if (phoneOpen) { phoneEl.classList.add('hide'); phoneOpen = false; showPhoneDot(); }
  if (nameOpen) finishName();
  if (lookOpen) finishLook();
  if (chestOpen) { chestOpen = null; Sfx.shut(); }
  gearOpen = false; endDrag(false);
  renderBar();
  if (hasPlaceable() && !build.on && canBuildHere()) tellOnce('buildTip', touchy ? 'Tap what you made in your bar to place it' : 'Press B, or tap it in your bar, to place what you made', 5);
}
const closeCraft = closeSheet;
const tabsEl = $('tabs');
let craftTab = L.CATS[0].id;
const tabReady = cat => L.recipesIn(cat, L.questRecipes(cast)).some(id => L.craftCheck(bar, kit, id) === 'ok' || L.fixCheck(bar, kit, id) === 'ok');
function openCraft(b) {
  menuBench = b || benches[0];
  // open on the tab you used last if you can make something there, else the first tab where you can
  if (!tabReady(craftTab)) { const t = L.CATS.find(k => tabReady(k.id)); if (t) craftTab = t.id; }
  openSheet(craftEl); renderCraft();
}
function setTab(cat) {
  if (!L.CATS.some(k => k.id === cat)) return;
  if (cat !== craftTab) { craftTab = cat; Sfx.pop(2); buzz(6); cardsEl.scrollTop = 0; }
  renderCraft();
}
function stepTab(d) { const i = L.CATS.findIndex(k => k.id === craftTab), n = L.CATS.length; setTab(L.CATS[(i + d + n) % n].id); }
function renderCraft() {
  tabsEl.innerHTML = '';
  L.CATS.forEach(k => {
    const b = document.createElement('button');
    b.className = 'tab' + (k.id === craftTab ? ' on' : ''); b.dataset.cat = k.id; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k.id === craftTab);
    b.innerHTML = k.name + (tabReady(k.id) && k.id !== craftTab ? '<i title="You can make something here"></i>' : '');
    b.setAttribute('aria-label', k.name + (tabReady(k.id) ? ', something ready to craft' : ''));
    b.addEventListener('click', () => setTab(k.id));
    tabsEl.appendChild(b);
  });
  cardsEl.innerHTML = '';
  const list = L.recipesIn(craftTab, L.questRecipes(cast));
  list.forEach(id => {
    const it = L.CATALOG[id], why = L.craftCheck(bar, kit, id), card = document.createElement('div');
    // toy 14: armor you own that's worn down turns its card into a Fix card, with the fix cost
    const fx = why === 'owned' && it.fix ? L.fixCheck(bar, kit, id) : 'none', fixing = fx === 'ok' || fx === 'short';
    card.className = 'card'; card.dataset.id = id;
    const costOf = c => Object.keys(c).map(k => { const n = L.countOf(bar, k); return `<span class="${n < c[k] ? 'low' : ''}">${itemSvg(k)}${Math.min(n, c[k])}/${c[k]}</span>`; }).join('');
    const cost = costOf(fixing ? it.fix : it.cost);
    const n = L.countOf(bar, id), have = it.kind === 'place' && n ? ` · ${n} in your bar` : '';
    const wear = L.durMax(id) && why === 'owned' ? (L.cracked(kit, id) ? ' · Cracked! Fix it' : ' · ' + L.durOf(kit, id) + ' of ' + L.durMax(id) + ' hits left') : '';
    card.innerHTML = `<div class="ic">${itemSvg(id)}</div><div class="tx"><div class="nm">${it.name}</div><div class="ds">${it.desc}${have}${wear}</div><div class="cost">${why === 'owned' && !fixing ? '' : cost}</div></div>`;
    const btn = document.createElement('button');
    btn.textContent = fixing ? 'Fix' : why === 'owned' ? (it.kind === 'wear' ? 'Wearing' : 'Have it') : why === 'full' ? 'Bar full' : 'Craft'; btn.disabled = fixing ? fx !== 'ok' : why !== 'ok';
    btn.setAttribute('aria-label', fixing ? 'Fix ' + it.name : (why === 'owned' ? 'You already have ' : why === 'full' ? 'No room in your bar for ' : 'Craft ') + it.name);
    btn.addEventListener('click', () => craftItem(id));
    card.appendChild(btn); cardsEl.appendChild(card);
  });
  if (!list.length) cardsEl.innerHTML = '<div class="empty">Nothing here yet</div>';
  footEl.textContent = touchy ? '' : 'Press 1 to ' + Math.max(1, list.length) + ' to craft, left and right arrows for tabs. Esc to close';
}
// toy 14: mend worn armor (the same card and key as crafting it)
function fixItem(id) {
  log('craft.fix', { id });
  const r = L.fix(bar, kit, id);
  if (r !== 'ok') { Sfx.nope(); buzz(10); if (r === 'short') showHint('You need ' + C.SHELL_FIX + ' cracked shells to fix it. Crabs drop them, and they wash up at sunrise', 3); return r; }
  const b = menuBench || benches[0], it = L.CATALOG[id];
  renderBar(); renderArmor(); Sfx.craft(); buzz([14, 40, 14]); b.squash = 1;
  for (let i = 0; i < 6; i++) spawn('star', b.x, L.HEIGHT.grass + 1.1, b.z, (Math.random() - 0.5) * 3, 3 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.7);
  popText('Good as new!', new THREE.Vector3(b.x, L.HEIGHT.grass + 2.2, b.z), true);
  showHint(it.name + ' is fixed: ' + L.durMax(id) + ' hits again', 3);
  if (menuOpen) { renderCraft(); const c = cardsEl.querySelector(`[data-id="${id}"]`); if (c) c.classList.add('bump'); }
  return r;
}
function craftItem(id) {
  log('craft.try', { id });
  if (L.CATALOG[id] && L.CATALOG[id].fix && L.craftCheck(bar, kit, id) === 'owned') return fixItem(id);
  const r = L.craft(bar, kit, id);
  if (r !== 'ok') { Sfx.nope(); buzz(10); if (r === 'full') showHint('No room in your bar for that. Put something in a chest first', 2.6); return r; }
  const it = L.CATALOG[id], b = menuBench || benches[0];
  renderBar(); Sfx.craft(); buzz([14, 40, 14, 40, 30]); told.crafted = true; quest('craft');
  b.squash = 1; shake = Math.min(1, shake + 0.2);
  for (let i = 0; i < 8; i++) spawn('star', b.x, L.HEIGHT.grass + 1.1, b.z, (Math.random() - 0.5) * 3, 3 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.7);
  popText(it.kind === 'tool' ? it.name + '!' : '+1 ' + it.name, new THREE.Vector3(b.x, L.HEIGHT.grass + 2.2, b.z), true);
  if (it.kind === 'wear') {
    showUniWear(); uni.squash = 1;
    if (actor.isl === 0) { sparkles(uni.pos.x, uni.pos.y + 2.2, uni.pos.z, 16); hearts(uni.pos.x, uni.pos.y + 2.2, uni.pos.z, 6); uni.hop = 0.55; Sfx.neigh(0.9, 0.3); }
    showHint(uniName() + ' is wearing it! Go and see', 4);
  } else if (it.kind === 'tool') {
    showTool(); bumpGear();
    if (id === 'gloves') showHint('Claw gloves are on! They come out by themselves when you bonk a crab', 4);
    else if (L.gearOf(id) === 'armor') { renderArmor(); showHint(it.name + ' is on! It takes ' + L.heartsText(L.ITEMS[id].block) + ' off every hit, and wears down. Fix it here with ' + C.SHELL_FIX + ' cracked shells', 5.5); }
    else showHint(it.name + ' is on. It comes out by itself when you walk up to a ' + (L.gearOf(id) === 'pick' ? 'rock' : 'tree'), 3.5);
  } else if (it.kind === 'gift') {
    const who = Object.keys(cast).find(k => cast[k].at === 'quest' && (L.castQuest(k) || {}).give === id);
    showHint('Bring the ' + it.name.toLowerCase() + ' to ' + (who ? L.CASTAWAYS[who].name : 'its owner') + ', then walk up and talk', 4.5);
  } else { sel = bar.findIndex(q => q && q.id === id); bumpBuild = true; }
  if (menuOpen) { renderCraft(); const c = cardsEl.querySelector(`[data-id="${id}"]`); if (c) c.classList.add('bump'); }
  return r;
}
function stepBench(dt, tt) {
  for (const b of benches) {
    b.squash = Math.max(0, b.squash - dt * 3.5);
    const q = Math.sin(b.squash * Math.PI * 2) * 0.12 * b.squash;
    b.body.scale.set(1 + q, 1 - q, 1 + q);
    b.mark.position.y = 1.75 + Math.sin(tt * 2.2) * 0.12; b.mark.rotation.y = tt * 1.5;
    b.mark.visible = !menuOpen;
  }
  if (menuOpen && !craftEl.classList.contains('hide') && menuBench && (actor.isl !== menuBench.isl || Math.hypot(menuBench.x - actor.pos.x, menuBench.z - actor.pos.z) > C.BENCH_REACH + 1)) closeSheet();
}

/* ---------------- the campfire: cook crab meat, brew starflower tea ----------------
   Tap Cook and it goes on the fire; things cook one at a time, a few seconds each, with a sizzle. What's done
   hops off the fire to you (or waits beside it, sparkling, if you walked away). Food is eaten from the bar. */
const cookEl = $('cook'), cookCards = $('cookcards'), onFireEl = $('onfire'), cookFoot = $('cookfoot');
let fireOpen = null, fireShown = '';
function openCook(q) { fireOpen = q; fireShown = ''; openSheet(cookEl); renderCook(); }
const fireTimeLeft = f => { const m = Math.ceil(f.fuel / 60); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min'; };
function fireState(f) { return (f.lit ? 'lit' : f.fuel > 0 ? 'ready' : 'out') + '|' + Math.ceil(f.fuel / 60) + '|' + f.list.join(',') + '|' + L.countOf(bar, 'flint') + '|' + L.countOf(bar, 'wood'); }
function renderCook() {
  if (!fireOpen) return;
  const f = fireOpen.cook; fireShown = fireState(f);
  $('firestat').classList.toggle('lit', f.lit);
  $('firetx').textContent = f.lit ? 'Burning · about ' + fireTimeLeft(f) + ' of logs left' : f.fuel > 0 ? 'Not lit. Logs for ' + fireTimeLeft(f) + ' are in. Light it with a flint' : 'Burned out. Add 3 logs, then light it with a flint';
  const lb = $('lightb'), gb = $('logsb'), nf = L.countOf(bar, 'flint');
  lb.classList.toggle('hide', f.lit); lb.disabled = f.fuel <= 0 || nf < 1;
  lb.innerHTML = 'Light it<small>' + (nf ? '1 flint · ' + nf + ' in your bar' : 'needs 1 flint') + '</small>';
  gb.disabled = L.countOf(bar, 'wood') < C.FUEL_LOGS || f.fuel > C.BURN_MAX - C.BURN;
  gb.innerHTML = 'Add 3 logs<small>' + (f.fuel > C.BURN_MAX - C.BURN ? 'Full of logs' : '+1 day of burning') + '</small>';
  stepFuelBar();
  onFireEl.innerHTML = f.list.length
    ? `<span class="ic">${itemSvg(f.list[0])}</span><span class="tx">Cooking ${L.nameOf(f.list[0]).toLowerCase()}${f.list.length > 1 ? ' · ' + (f.list.length - 1) + ' more waiting' : ''}<u><i id="cookp"></i></u></span>`
    : '<span class="tx">The fire is crackling. Pick something to cook</span>';
  onFireEl.classList.toggle('on', !!f.list.length);
  cookCards.innerHTML = '';
  L.COOKS.forEach(id => {
    const it = L.COOK[id], why = L.cookCheck(bar, f, id), card = document.createElement('div');
    card.className = 'card'; card.dataset.id = id;
    const cost = Object.keys(it.from).map(k => { const n = L.countOf(bar, k); return `<span class="${n < it.from[k] ? 'low' : ''}">${itemSvg(k)}${Math.min(n, it.from[k])}/${it.from[k]}</span>`; }).join('');
    const n = L.countOf(bar, id), have = n ? ` · ${n} in your bar` : '';
    card.innerHTML = `<div class="ic">${itemSvg(id)}</div><div class="tx"><div class="nm">${L.nameOf(id)}</div><div class="ds">${it.desc}${have}</div><div class="cost">${cost}</div></div>`;
    const btn = document.createElement('button');
    btn.textContent = why === 'busy' ? 'Full' : why === 'cold' ? 'Not lit' : 'Cook'; btn.disabled = why !== 'ok';
    btn.setAttribute('aria-label', (why === 'busy' ? 'The fire is full for ' : 'Cook ') + L.nameOf(id));
    btn.addEventListener('click', () => cookItem(id));
    card.appendChild(btn); cookCards.appendChild(card);
  });
  cookFoot.textContent = touchy ? 'Tap Cook more than once to cook a few' : 'L lights it, F adds logs, 1 to ' + L.COOKS.length + ' cooks. Esc to close';
}
function cookItem(id) {
  log('cook.try', { id });
  const q = fireOpen; if (!q) return 'none';
  const r = L.startCook(bar, q.cook, id);
  if (r !== 'ok') { Sfx.nope(); buzz(10); if (r === 'busy') showHint('The fire is full. Let some finish first', 2.4); if (r === 'cold') showHint('Light the fire first', 2.2); return r; }
  renderBar(); Sfx.sizzle(id === 'tea' || id === 'leather'); buzz(12);
  const p = q.obj.position; for (let i = 0; i < 5; i++) spawn('spark', p.x, p.y + 0.6, p.z, (Math.random() - 0.5) * 1.6, 2 + Math.random() * 1.5, (Math.random() - 0.5) * 1.6, 0.6, i % 2 ? P.flame2 : P.ember);
  renderCook(); const c = cookCards.querySelector(`[data-id="${id}"]`); if (c) c.classList.add('bump');
  return r;
}
function stepFuelBar() { const f = fireOpen && fireOpen.cook, el = $('fuelp'); if (f && el) el.style.width = Math.min(100, f.fuel / C.BURN_MAX * 100).toFixed(1) + '%'; }
function lightFireNow() {
  const q = fireOpen; if (!q) return 'none';
  const r = L.lightFire(bar, q.cook);
  if (r !== 'lit') { Sfx.nope(); buzz(10); showHint(r === 'noflint' ? 'You need a flint. Flint turns up when you mine rocks' : r === 'nofuel' ? 'Add 3 logs first' : 'It is already burning', 2.6); return r; }
  renderBar(); Sfx.ignite(); buzz([10, 40, 20]); told.lit = true;
  const p = q.obj.position; for (let i = 0; i < 12; i++) spawn('spark', p.x, p.y + 0.4, p.z, (Math.random() - 0.5) * 2.5, 2.5 + Math.random() * 2, (Math.random() - 0.5) * 2.5, 0.8, i % 2 ? P.flame2 : P.ember);
  popText('Lit!', new THREE.Vector3(p.x, p.y + 2, p.z), true);
  tellOnce('burnTip', '3 logs burn for one day. Toss in 3 more before it goes out and it keeps burning, no flint needed', 5.5);
  renderCook(); return r;
}
function logsNow() {
  const q = fireOpen; if (!q) return 'none';
  const r = L.fuelFire(bar, q.cook);
  if (r !== 'ok') { Sfx.nope(); buzz(10); showHint(r === 'full' ? 'It has logs for 3 days already' : 'You need 3 wood', 2.4); return r; }
  renderBar(); Sfx.place(); buzz(14); q.obj.userData.fire.squash = 1;
  const p = q.obj.position; for (let i = 0; i < 6; i++) spawn(q.cook.lit ? 'spark' : 'puff', p.x, p.y + 0.4, p.z, (Math.random() - 0.5) * 2, 2 + Math.random() * 1.5, (Math.random() - 0.5) * 2, 0.6, P.flame2);
  renderCook(); return r;
}
function fireOut(q) {
  const p = q.obj.position;
  for (let i = 0; i < 6; i++) spawn('puff', p.x + (Math.random() - 0.5) * 0.5, p.y + 0.4, p.z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.4, 0.9, (Math.random() - 0.5) * 0.4, 1.4);
  if (q.isl === actor.isl && Math.hypot(p.x - actor.pos.x, p.z - actor.pos.z) < 14) Sfx.shut();
  if (q.isl === actor.isl) showHint('Your campfire burned out. 3 logs and a flint light it again', 3.5);
  if (fireOpen === q) renderCook();
}
// sleeping skips the night: fires burn through it too (and finish what they were cooking)
function burnAll(skip) {
  for (const q of placed) if (q.cook) { const r = L.burnFire(q.cook, skip); r.done.forEach(id => cookedOut(q, id)); if (r.out) fireOut(q); }
}
function cookedOut(q, id) {
  const p = q.obj.position, dx = actor.pos.x - p.x, dz = actor.pos.z - p.z, d = Math.hypot(dx, dz) || 1;
  const dr = spawnDrop(id, p.x, p.y + 1.1, p.z, dx / d * 1.8, 4.2, dz / d * 1.8, q.isl); dr.lost = true; // waits by the fire if you've gone
  if (q.isl === actor.isl && d < 12) {
    Sfx.ding(); popText('+1 ' + L.nameOf(id), new THREE.Vector3(p.x, p.y + 2, p.z), true);
    for (let i = 0; i < 6; i++) spawn('star', p.x, p.y + 1.2, p.z, (Math.random() - 0.5) * 2.5, 2.5 + Math.random() * 2, (Math.random() - 0.5) * 2.5, 0.6);
  }
  told.cooked = true; quest('cook');
  if (fireOpen === q) renderCook();
}
let crackleT = 1, sizzleT = 0;
const rawCol = new THREE.Color(P.meat), doneCol = new THREE.Color(P.flame2), rawLeg = new THREE.Color(P.rawMeat), roastCol = new THREE.Color(P.roast), hideCol = new THREE.Color(P.hide), leatherCol = new THREE.Color(P.leather);
function stepFires(dt, tt) {
  const nk = 1 - skyNow.day;
  let nearest = 1e9;
  for (const q of placed) {
    const F = q.obj.userData.fire; if (!F || !q.cook) continue;
    const p = q.obj.position, here = q.isl === actor.isl, dist = here ? Math.hypot(p.x - actor.pos.x, p.z - actor.pos.z) : 1e9;
    const lit = q.cook.lit, low = lit ? Math.max(0.45, Math.min(1, q.cook.fuel / (C.BURN * 0.2))) : 0; // flames shrink as the logs run low
    F.fire.visible = lit; F.halo.visible = F.pool.visible = lit; F.logs.visible = q.cook.fuel > 0; F.coals.visible = !F.logs.visible;
    F.squash = Math.max(0, (F.squash || 0) - dt * 4); { const k = Math.sin(F.squash * Math.PI * 2) * 0.1 * F.squash; F.logs.scale.set(1 + k, 1 - k, 1 + k); }
    if (here && dist < 24 && lit) {
      F.fire.scale.setScalar(low);
      F.flames.forEach(f => { const w = Math.sin(tt * 9 + f.userData.ph) * 0.6 + Math.sin(tt * 15.3 + f.userData.ph * 2) * 0.4; f.scale.set(1 + w * 0.07, 1 + w * 0.18, 1 + w * 0.07); f.rotation.y = tt * 0.7 + f.userData.ph; });
      const w = 0.5 + 0.5 * Math.sin(tt * 3.1 + q.c) * Math.sin(tt * 4.7);
      F.halo.material.opacity = 0.12 + w * 0.08 + nk * 0.5; F.halo.scale.setScalar(0.9 + w * 0.12 + nk * 0.4);
      F.pool.material.opacity = 0.05 + w * 0.04 + nk * 0.45; F.pool.scale.setScalar(0.9 + w * 0.05 + nk * 0.9);
      if (Math.random() < dt * (1.5 + nk * 3)) spawn('spark', p.x + (Math.random() - 0.5) * 0.3, p.y + 0.7, p.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.5, 1.4 + Math.random() * 1.2, (Math.random() - 0.5) * 0.5, 0.9, Math.random() < 0.5 ? P.ember : P.flame2);
      nearest = Math.min(nearest, dist);
    }
    const head = q.cook.list[0];
    F.chunk.visible = head === 'crabCooked'; F.kettle.visible = head === 'tea'; F.leg.visible = head === 'bogCooked'; F.rack.visible = head === 'leather';
    if (head && lit) {
      const k = L.cookProg(q.cook);
      if (F.chunk.visible) { F.cm.material.color.copy(rawCol).lerp(doneCol, k); F.chunk.rotation.x += dt * 2.5; }
      else if (F.leg.visible) { F.lm.material.color.copy(rawLeg).lerp(roastCol, k); F.leg.rotation.x += dt * 2.2; }
      else if (F.rack.visible) { F.hm.material.color.copy(hideCol).lerp(leatherCol, k); F.hp.visible = k < 0.6; F.rack.rotation.x = Math.sin(tt * 1.7) * 0.08; }
      else { F.kettle.rotation.z = Math.sin(tt * 22) * 0.05 * k; F.kettle.position.y = 0.95 + Math.abs(Math.sin(tt * 11)) * 0.03 * k; }
      if (here && dist < 24 && Math.random() < dt * 4) spawn('puff', p.x + (Math.random() - 0.5) * 0.3, p.y + 1.25, p.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, 1 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3, 1);
      if (here && dist < 7) { sizzleT -= dt; if (sizzleT <= 0) { Sfx.sizzle(head === 'tea' || head === 'leather'); sizzleT = 0.5 + Math.random() * 0.35; } }
      if (fireOpen === q) { const el = $('cookp'); if (el) el.style.width = Math.round(k * 100) + '%'; }
    }
    const br = L.burnFire(q.cook, dt);
    br.done.forEach(id => cookedOut(q, id));
    if (br.out) fireOut(q);
    if (fireOpen === q) { if (fireState(q.cook) !== fireShown) renderCook(); else stepFuelBar(); }
  }
  if (nearest < 6) { crackleT -= dt; if (crackleT <= 0) { Sfx.crackle(); crackleT = 0.5 + Math.random() * 1.4; } }
  if (fireOpen && (actor.isl !== fireOpen.isl || Math.hypot(fireOpen.obj.position.x - actor.pos.x, fireOpen.obj.position.z - actor.pos.z) > C.BENCH_REACH + 1.3)) closeSheet();
}

/* ---------------- food and the tea boost ----------------
   Tap food in your bar: cooked crab gives hearts back, starflower tea makes your unicorn gallop faster.
   The tea's time only counts down while you ride, so a cup never goes to waste. No hunger, ever. */
const buffs = { gallop: 0 }, buffEl = $('buff'), buffT = $('bufft');
let buffShown = '';
const fmtSecs = s => { s = Math.ceil(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function eatSlot(i) {
  log('food.eat', { id: bar[i] ? bar[i].id : null });
  if (koOn() || sleepOn()) return;
  const id = bar[i] && bar[i].id, r = L.eat(bar, i, { h: health, buffs, uni: uni.met });
  if (r.r === 'full') { Sfx.nope(); buzz(10); bumpSlots([i]); showHint('Your hearts are full. Keep the ' + L.nameOf(id).toLowerCase() + ' for later', 2.6); return r; }
  if (r.r === 'nouni') { Sfx.nope(); buzz(10); showHint('Starflower tea is for a unicorn. Keep it for when you have one', 2.6); return r; }
  if (r.r === 'maxed') { Sfx.nope(); buzz(10); showHint(uniName() + ' is as fast as can be. Keep it for later', 2.6); return r; }
  if (r.r !== 'heal' && r.r !== 'buff') return r;
  renderBar(); bumpSlots([i]);
  const at = new THREE.Vector3(actor.pos.x, actor.pos.y + 2.2, actor.pos.z);
  if (r.r === 'heal') {
    renderHearts(health.hp, health.hp - 1); Sfx.eat(); setTimeout(() => Sfx.heal(), 380); buzz([10, 40, 10]);
    hearts(actor.pos.x, actor.pos.y + 1.6, actor.pos.z, 2 + r.n * 2);
    popText('+' + L.heartsText(r.n).replace('half a heart', '½ heart'), at, true);
  } else {
    Sfx.sip(); buzz([8, 30, 8]); showBuff(true);
    const u = actor.mode === 'ride' ? actor.pos : uni.pos;
    if (actor.isl === 0) { sparkles(u.x, u.y + 2, u.z, 14); uni.hop = 0.55; Sfx.neigh(0.8, 0.5); }
    popText('Zoom!', at, true);
    showHint(uniName() + ' gallops faster for ' + fmtSecs(r.secs) + (actor.mode === 'ride' ? '' : '. The time only runs while you ride'), 3.5);
  }
  return r;
}
function showBuff(bump) {
  const s = buffs.gallop, away = menuOpen || !!voyage || sleepOn() || koOn(), key = s > 0 ? fmtSecs(s) + (actor.mode === 'ride' ? '' : 'p') + (away ? 'a' : '') : '';
  if (key !== buffShown) {
    buffShown = key; buffEl.classList.toggle('hide', !s); buffEl.classList.toggle('gone', away); buffEl.classList.toggle('wait', actor.mode !== 'ride');
    buffT.textContent = s > 0 ? fmtSecs(s) : '';
    buffEl.setAttribute('aria-label', s > 0 ? 'Starflower tea: ' + uniName() + ' gallops faster, ' + fmtSecs(s) + ' left' + (actor.mode === 'ride' ? '' : ', counting while you ride') : '');
  }
  if (bump) bumpEl(buffEl);
}
function stepBuffs(dt) {
  if (actor.mode === 'ride' && !uni.leap) L.tickBuffs(buffs, dt).forEach(k => { if (k === 'gallop') { showHint('The tea wore off. Brew more at your campfire', 2.8); Sfx.whistle(); } });
  showBuff(false);
}

/* ---------------- the shell chest: 10 slots of storage ----------------
   Tap a stack to move it across. Quick stack puts away anything the chest already holds some of. */
const chestEl = $('chest'), cslotsEl = $('cslots'), bslotsEl = $('bslots'), qsEl = $('qs'), cfootEl = $('chestfoot');
function openChest(q) { chestOpen = q; openSheet(chestEl); renderChest(); }
function slotButtons(wrap, n, onTap, list) {
  if (wrap.children.length === n) return;
  wrap.innerHTML = '';
  for (let i = 0; i < n; i++) { const b = document.createElement('button'); b.className = 'slot'; b.dataset.list = list; b.dataset.i = i; b.addEventListener('click', () => onTap(i)); wrap.appendChild(b); }
}
function renderChest() {
  const q = chestOpen; if (!q) return;
  slotButtons(cslotsEl, q.store.length, i => moveStack(chestOpen.store, i, bar, bslotsEl), 'chest');
  slotButtons(bslotsEl, bar.length, i => moveStack(bar, i, chestOpen.store, cslotsEl), 'bar');
  q.store.forEach((x, i) => fillSlot(cslotsEl.children[i], x, 'Empty chest slot'));
  bar.forEach((x, i) => fillSlot(bslotsEl.children[i], x, 'Empty bar slot'));
  qsEl.disabled = !bar.some(x => x && L.countOf(q.store, x.id) > 0);
  cfootEl.textContent = touchy ? 'Hold a stack to drag it' : 'Press Q to quick stack. Hold a stack to drag it. Esc to close';
}
function moveStack(from, i, to, toWrap) {
  Sfx.init(); if (!chestOpen || !from[i]) return 0;
  const id = from[i].id, moved = L.moveSlot(from, i, to);
  if (!moved) { Sfx.nope(); buzz(10); showHint(to === bar ? 'Your bar is full' : 'The chest is full', 2); return 0; }
  Sfx.pop(1); buzz(8);
  renderBar();
  const hit = []; to.forEach((x, k) => { if (x && x.id === id) hit.push(k); }); bumpSlots(hit, toWrap);
  return moved;
}
function quickStackNow() {
  Sfx.init(); if (!chestOpen) return 0;
  const moved = L.quickStack(bar, chestOpen.store);
  if (!moved) { Sfx.nope(); buzz(10); showHint('Nothing in your bar matches what is in this chest', 2.4); return 0; }
  Sfx.craft(); buzz([10, 30, 10]); renderBar();
  showHint('Put away ' + moved + (moved === 1 ? ' thing' : ' things'), 1.8);
  return moved;
}
qsEl.addEventListener('click', () => quickStackNow());
$('chestx').addEventListener('click', () => closeSheet());
function stepChests(dt) {
  for (const q of placed) {
    const lid = q.obj.userData.lid; if (!lid) continue;
    const want = chestOpen === q ? 1 : 0, u = q.obj.userData;
    u.open += (want - u.open) * Math.min(1, dt * (want ? 9 : 12));
    lid.rotation.x = -1.15 * u.open;
  }
  if (chestOpen) {
    const p = chestOpen.obj.position;
    if (actor.isl !== chestOpen.isl || Math.hypot(p.x - actor.pos.x, p.z - actor.pos.z) > C.BENCH_REACH + 1.2) closeSheet();
  }
}

/* ---------------- hearts: a pinch takes one, they come back on their own ----------------
   Five hearts above the bar. Away from cross crabs they come back one at a time; sleeping fills them up.
   At none you faint, wake up at home (beside your bed if you have one), and a little of each stack
   stays where you fell, sparkling, for you to go back for. Gear is never lost. */
const health = L.newHealth();
const heartsEl = $('hearts'), hurtEl = $('hurt');
// a full heart is pink; a lost one is an empty outline (dashed, pale), so the row always reads as 5 even slots.
// toy 14: a half heart is the empty one with its left half filled pink (hearts go in half steps now).
const HEART_D = 'M10 17.2C4.3 13.4 1.6 10 2.4 6.7 3.2 3.5 7.4 2.6 10 5.9 12.6 2.6 16.8 3.5 17.6 6.7 18.4 10 15.7 13.4 10 17.2Z';
const HEART = f => {
  const full = f >= 1, half = !full && f > 0;
  const shine = '<path d="M5.4 7.2C5.8 5.9 6.9 5.3 8 5.5" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round"/>';
  const inner = full ? `<path d="${HEART_D}" fill="#ff4f9a" stroke="#4a2850" stroke-width="2" stroke-linejoin="round"/>${shine}`
    : half ? `<path d="${HEART_D}" fill="#f3ecf7" stroke="none"/><path d="${HEART_D}" fill="#ff4f9a" clip-path="url(#hhalf)"/><path d="M10 5.9V17.2" stroke="#4a2850" stroke-width="1.4"/><path d="${HEART_D}" fill="none" stroke="#4a2850" stroke-width="2" stroke-linejoin="round"/>${shine}`
    : `<path d="${HEART_D}" fill="#f3ecf7" stroke="#4a2850" stroke-width="1.6" stroke-dasharray="2.4 1.8" stroke-linejoin="round"/>`;
  return `<span class="h${full ? '' : half ? ' half' : ' off'}"><svg viewBox="0 0 20 20" aria-hidden="true">${half ? '<defs><clipPath id="hhalf"><rect x="0" y="0" width="10" height="20"/></clipPath></defs>' : ''}${inner}</svg></span>`;
};
heartsEl.addEventListener('animationend', e => { if (e.target.classList) e.target.classList.remove('pop'); });
let heartsShown = '', hurtFlash = 0, koT = -1, koMoved = false, koLost = 0;
const koOn = () => koT >= 0;
function renderHearts(hp, popI) {
  const key = hp + '/' + health.max;
  if (key !== heartsShown) {
    heartsShown = key;
    let h = ''; for (let i = 0; i < health.max; i++) h += HEART(Math.max(0, Math.min(1, hp - i)));
    heartsEl.innerHTML = h; heartsEl.classList.toggle('low', hp <= 2);
    heartsEl.setAttribute('aria-label', 'Hearts: ' + String(hp).replace('.5', ' and a half') + ' of ' + health.max);
  }
  if (popI >= 0) { const el = heartsEl.children[Math.ceil(popI)]; if (el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } }
}
function stepHealth(dt) {
  const threat = actor.mode === 'walk' && mobs.some(m => m.isl === actor.isl && m.on && m.s.hp > 0 && m.root.visible && m.mood !== 'calm');
  if (!koOn() && L.tickHealth(health, dt, threat)) {
    renderHearts(health.hp, health.hp - 1); Sfx.heal();
    if (health.hp === health.max) tellOnce('healed', 'Hearts all back', 2);
  }
  hurtFlash = Math.max(0, hurtFlash - dt * 2.2);
  hurtEl.style.opacity = (hurtFlash * 0.9).toFixed(2);
  // a blink while you can't be hurt again
  doll.root.visible = !(health.safe > 0 && !koOn() && Math.floor(health.safe * 14) % 2 === 1);
}
function faint() {
  log('health.faint', { day: clock.day, isl: actor.isl });
  koT = 0; koMoved = false; koLost = 0;
  swing.on = false; swing.queued = false; swingTarget = null; actor.kb = null;
  if (joy.id !== null) joyEnd({ pointerId: joy.id });
  if (build.on) setBuild(false);
  endDrag(false); hideHint();
  Sfx.faint(); buzz([60, 50, 140]);
  fadeEl.style.background = '#6a3570';
}
// Leave a little of each stack where you fell, then wake up at home with full hearts.
function wakeAtHome() {
  const lost = L.koLoss(bar), x = actor.pos.x, z = actor.pos.z, isl = actor.isl;
  lost.forEach(q => { for (let n = 0; n < q.n; n++) { const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 1.4; spawnDrop(q.id, x, actor.pos.y + 0.6, z, Math.cos(a) * v, 3 + Math.random() * 2, Math.sin(a) * v, isl).lost = true; koLost++; } });
  renderBar();
  const g = islands[0].g, bed = placed.find(q => q.id === 'bed' && q.isl === 0);
  let spot = null;
  if (bed) for (const [dc, dr] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { const c = bed.c + dc, r = bed.r + dr, p = L.center(g, c, r); if (L.walkTile(g, c, r) && L.canStand(g, p.x, p.z)) { spot = p; break; } }
  if (!spot) { const s = g.marks['@'][0]; spot = L.center(g, s.c, s.r); }
  if (isl !== 0) { placeBoat(0); if (pebbleStale) { pebbleStale = false; layoutPebble(clock.day); } }
  if (uni.isl !== 0) uniHome(false);
  standAt(0, spot.x, spot.z); actor.yaw = 0; actor.mode = 'walk';
  camPos.copy(actor.pos).add(CAM_WALK); camLook.copy(actor.pos);
  L.healAll(health); renderHearts(health.hp);
}
function stepKo(dt) {
  if (!koOn()) return;
  koT += dt;
  const f = koT < 0.9 ? koT / 0.9 : koT < 1.8 ? 1 : Math.max(0, 1 - (koT - 1.8) / 0.9);
  fadeEl.style.opacity = f.toFixed(3);
  if (koT >= 1.3 && !koMoved) { koMoved = true; wakeAtHome(); }
  if (koT >= 2.7) {
    koT = -1; fadeEl.style.opacity = '0'; fadeCol = '#' + skyCol.getHexString(); fadeEl.style.background = fadeCol;
    popText('Phew!', new THREE.Vector3(actor.pos.x, actor.pos.y + 2.4, actor.pos.z), true);
    showHint(koLost ? 'You fainted and woke up at home. A few things stayed where you fell, sparkling. Go back for them any time' : 'You fainted and woke up at home. Nothing was lost', 6);
  }
}

/* ---------------- gear: one slot per job, used by itself ----------------
   Axe for trees, pickaxe for rocks, a weapon for crabs. Walk up to something and the right one comes out.
   Tap a tool in your bar to put it on (what was on goes to the bar); tap a gear slot to take it off. */
const gearEl = $('gear'), gslotsEl = $('gslots'), gbarEl = $('gbar'), gfootEl = $('gearfoot'), gearB = $('gearb');
$('gico').innerHTML = ICONS.gear;
const EMPTY_LOOK = { axe: 'axe', pick: 'pick', weapon: 'gloves', armor: 'shellArmor', shovel: 'shovel' };
function openGear() {
  if (menuOpen || actor.mode !== 'walk' || sleepOn() || koOn()) return;
  if (talkOn() && !gearTalkDone()) return;
  gearOpen = true; openSheet(gearEl); renderGear();
}
function renderGear() {
  if (!gearOpen) return;
  if (gslotsEl.children.length !== L.GEAR.length) {
    gslotsEl.innerHTML = '';
    L.GEAR.forEach((g, i) => {
      const w = document.createElement('div'); w.className = 'gs';
      const b = document.createElement('button'); b.className = 'slot'; b.dataset.list = 'gear'; b.dataset.i = i; b.addEventListener('click', () => unequipToBar(i));
      w.appendChild(b); w.insertAdjacentHTML('beforeend', `<div class="nm">${g.name}</div><div class="jb">${g.job}</div>`); gslotsEl.appendChild(w);
    });
  }
  L.GEAR.forEach((g, i) => {
    const q = kit.gear[i], el = gslotsEl.children[i].firstElementChild;
    el.innerHTML = q ? itemSvg(q.id) + durHtml(q.id) : itemSvg(EMPTY_LOOK[g.id]).replace('<svg ', '<svg class="ghost" ');
    el.classList.toggle('empty', !q); el.classList.toggle('cracked', !!q && L.cracked(kit, q.id));
    el.setAttribute('aria-label', g.name + ' slot: ' + (q ? L.nameOf(q.id) + durText(q.id) + ', tap to take it off' : 'empty' + (g.id === 'weapon' ? ', you bonk with your paws' : g.id === 'armor' ? ', nothing takes the hits' : '')));
  });
  slotButtons(gbarEl, bar.length, i => equipFromBar(i), 'bar');
  bar.forEach((x, i) => fillSlot(gbarEl.children[i], x, 'Empty bar slot'));
  const ar = L.armorOn(kit);
  gfootEl.textContent = (!kit.gear[L.gearIndex('weapon')] ? 'No weapon yet, so you bonk with your paws. 2 crab claws make claw gloves. ' : '') +
    (ar && L.cracked(kit, ar) ? 'Your ' + L.nameOf(ar).toLowerCase() + ' is cracked: ' + C.SHELL_FIX + ' cracked shells fix it at the workbench. ' : '') + (touchy ? 'Hold a stack to drag it' : 'Press 1 to 5 to put on a tool. Hold a stack to drag it. Esc to close');
}
// Tapping Gear while the line that points at it is up: that's the answer, so the talk ends and Gear opens.
// Any other time someone's talking, Gear waits until they're done.
function gearTalkDone() {
  const tp = talkPoint();
  if (!tp || tp.step !== 'gearButton' || talk.i !== talk.lines.length - 1) return false;
  talk.shown = talk.lines[talk.i].length; nextTalk();
  return !talkOn();
}
function bumpGear() { gearB.classList.remove('bump'); void gearB.offsetWidth; gearB.classList.add('bump'); }
function bumpWhere(name, i) { document.querySelectorAll(`.slot[data-list="${name}"][data-i="${i}"]`).forEach(el => { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }); }
// a double-tap is a tap that puts it on and a second tap on the same slot: that second one is ignored, so
// it can't put back on what the first tap took off (Brandon, Dec 21: double-tapping should equip too)
let eqTapI = -1, eqTapT = -1e9;
function equipFromBar(i) {
  Sfx.init();
  if (i === eqTapI && performance.now() - eqTapT < C.DOUBLE_TAP * 1000) return 'same';
  const q = bar[i]; if (!q) return 'none';
  const r = L.equip(bar, i, kit);
  if (r !== 'ok') { Sfx.pop(1); showHint(L.nameOf(q.id) + ': ' + q.n + ' of ' + L.capOf(q.id) + '. Only tools go in your gear', 2.2); return r; }
  eqTapI = i; eqTapT = performance.now();
  Sfx.pop(3); buzz(10); showTool(); renderBar();
  const g = L.gearIndex(L.gearOf(q.id)); bumpWhere('gear', g); bumpWhere('bar', i);
  if (!gearOpen) { bumpGear(); showHint(L.nameOf(q.id) + ' is on' + (bar[i] ? '. ' + L.nameOf(bar[i].id) + ' went to your bar' : ''), 2.4); }
  return r;
}
function unequipToBar(g) {
  Sfx.init(); const q = kit.gear[g];
  if (!q) { Sfx.pop(0); showHint(L.GEAR[g].name + ' slot. ' + L.GEAR[g].job + (g === L.gearIndex('weapon') ? '. Empty means paws' : ''), 2.2); return 'none'; }
  const r = L.unequip(bar, g, kit);
  if (r === 'full') { Sfx.nope(); buzz(10); shakeEl(gbarEl); showHint('Your bar is full', 2); return r; }
  Sfx.pop(1); buzz(8); showTool(); renderBar();
  bar.forEach((x, k) => { if (x && x.id === q.id) bumpWhere('bar', k); });
  return r;
}
gearB.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.init(); openGear(); });
gearB.addEventListener('click', e => { if (e.detail === 0) openGear(); });
$('gearx').addEventListener('click', () => closeSheet());
/* ---------------- the pause menu: sound, tips again, start over ----------------
   The world stops while it's open. Start over saves an empty island, then reloads. */
const menuB = $('menub'), pauseEl = $('pause'), pmain = $('pmain'), pconfirm = $('pconfirm');
let paused = false, wiping = false, wipeAt = 0, saveData = () => ({});
function setSound(on) { Sfx.setOn(on); $('ptog').classList.toggle('on', on); $('psound').setAttribute('aria-checked', on); }
function openPause() {
  if (menuOpen || voyage || sleepOn() || koOn()) return;
  openSheet(pauseEl); paused = true; showDex(false); showConfirm(false); setSound(Sfx.on);
}
function showConfirm(on) {
  if (on) { dexOpen = false; pbestEl.classList.add('hide'); }
  pmain.classList.toggle('hide', on); pconfirm.classList.toggle('hide', !on);
  if (on) $('pask').textContent = 'Start a brand new island? Your things, what you built' + (uni.met ? ', and ' + uni.name + "'s name" : '') + ' will all be gone.';
}
function startOver() {
  if (wiping) return; wiping = true; wipeAt = Date.now(); Sfx.dawn(); buzz([20, 40, 20]);
  fadeEl.style.transition = 'opacity .6s'; fadeEl.style.opacity = 1;
  // the fresh start is itself a save (only the sound setting), so the next load is a new island
  log('game.start_over', { day: clock.day });
  saveLocal(true);
  setTimeout(() => { try { location.reload(); } catch (e) { } }, 900);
  setTimeout(() => showHint('Close the game and open it again to see your new island', 8), 3000);
}
menuB.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.init(); openPause(); });
menuB.addEventListener('click', e => { if (e.detail === 0) openPause(); });
$('pausex').addEventListener('click', () => closeSheet());
$('pgo').addEventListener('click', () => closeSheet());
$('psound').addEventListener('click', () => { setSound(!Sfx.on); Sfx.init(); Sfx.pop(4); buzz(8); });
$('ptips').addEventListener('click', () => { for (const k in told) delete told[k]; told.walk = true; Sfx.pop(6); buzz(8); closeSheet(); showHint('Tips are back. Each one shows once more', 3); });
$('pnew').addEventListener('click', () => { Sfx.pop(2); buzz(8); showConfirm(true); });
$('pno').addEventListener('click', () => { Sfx.pop(2); showConfirm(false); });
$('pyes').addEventListener('click', () => startOver());

/* ---------------- toy 13: the bestiary (on the pause Menu) ----------------
   Every creature from L.CREATURES. One you haven't met is a dark shadow with ???; once you've met it you see the
   real model up close, slowly turning, with its name, a funny line, where and when it shows up, what it drops,
   whether it can be tamed, and how many you've met and bonked. A pink dot on Menu (and New on the row) marks
   creatures you've met but not looked at yet. The model is drawn by a second small renderer made the first time
   the bestiary opens (no real shadows, just a soft ground spot in the page), so the game's own view is untouched. */
let dex = L.newDex(), dexOpen = false, dexSel = L.CREATURE_IDS[0];
let dexR = null, dexScene = null, dexCam = null, dexDark = null, dexW = 0, dexH = 0;
const dexShow = {}; // a model per creature, built the first time it's shown
const DEX_TINT = { crab: '#ffd8cc', bog: '#e4ecc8' };
const pbestEl = $('pbest'), mdotEl = $('mdot');
function showMenuDot() {
  const n = L.dexNew(dex);
  mdotEl.textContent = n > 9 ? '9+' : n; mdotEl.classList.toggle('hide', !n);
  menuB.setAttribute('aria-label', 'Menu' + (n ? ', ' + n + ' new in your bestiary' : ''));
  const got = L.dexCount(dex), all = L.CREATURE_IDS.length;
  $('pdexs').textContent = got ? got + ' of ' + all + ' creatures met' : 'Creatures you meet go here';
  $('pdexn').classList.toggle('hide', !n);
}
function dexSetup() {
  if (dexR !== null) return !!dexR;
  try {
    dexR = new THREE.WebGLRenderer({ canvas: $('dexcv'), antialias: true, alpha: true });
    dexR.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    dexScene = new THREE.Scene();
    dexScene.add(new THREE.HemisphereLight(0xffffff, 0x9ab7a0, 0.75));
    const key = new THREE.DirectionalLight(0xfff2dd, 0.8); key.position.set(2, 4, 3); dexScene.add(key);
    dexCam = new THREE.PerspectiveCamera(35, 1.8, 0.1, 50);
    dexDark = new THREE.MeshBasicMaterial({ color: P.ink });
  } catch (e) { dexR = false; }
  return !!dexR;
}
// the model for one creature: the same look builder the island uses, in its calm pose
function dexModel(id) {
  if (dexShow[id]) return dexShow[id];
  const def = L.CREATURES[id], root = new THREE.Group();
  const m = Object.assign({ kind: def.kind, def, root, isl: def.island, x: 0, z: 0, yaw: 0, mood: 'calm', moving: 0, squash: 0, stun: 0, wind: 0,
    grow: 1, out: 0, phase: 'roam', chomp: 0, sniff: 0, speed: 0, raise: 0, clackT: 1, cool: 0 }, MOB_LOOK[lookOf(def)](root));
  dexScene.add(root); dexShow[id] = m; return m;
}
function openDex() { showDex(true); }
function showDex(on) {
  dexOpen = !!on;
  pbestEl.classList.toggle('hide', !on); pmain.classList.toggle('hide', !!on); pconfirm.classList.add('hide');
  $('ptitle').textContent = on ? 'Bestiary' : 'Paused';
  if (!on) { showMenuDot(); return; }
  const fresh = L.CREATURE_IDS.find(id => L.dexKnown(dex, id) && !dex[id].seen);
  if (fresh) dexSel = fresh;
  dexSetup(); renderDex(); Sfx.pop(5); buzz(8);
}
function pickDex(id) { if (!L.CREATURES[id]) return; dexSel = id; renderDex(); Sfx.pop(4); buzz(8); }
function stepDexSel(d) { const ids = L.CREATURE_IDS, i = ids.indexOf(dexSel); pickDex(ids[(i + d + ids.length) % ids.length]); }
function renderDex() {
  const v = L.dexView(dex, dexSel);
  if (v.known && !dex[dexSel].seen) { dex[dexSel].seen = true; showMenuDot(); }
  const pick = $('dexpick'); pick.innerHTML = '';
  L.CREATURE_IDS.forEach(id => {
    const known = L.dexKnown(dex, id), b = document.createElement('button');
    b.className = 'dexchip' + (known ? '' : ' unmet') + (id === dexSel ? ' on' : '') + (known && !dex[id].seen ? ' fresh' : '');
    b.dataset.id = id; b.textContent = known ? L.CREATURES[id].name : '???';
    if (known) b.style.background = DEX_TINT[id] || '#fff';
    b.setAttribute('aria-pressed', id === dexSel);
    b.addEventListener('click', () => pickDex(id));
    pick.appendChild(b);
  });
  const box = $('dexbox'); box.classList.toggle('unmet', !v.known); box.style.setProperty('--dt', DEX_TINT[dexSel] || '#fff');
  if (!box.dataset.jp) jellyPhase(box);
  $('dexq').classList.toggle('hide', v.known);
  $('dexnm').textContent = v.name; $('dexwhat').textContent = v.what; $('dexds').textContent = v.desc;
  const facts = $('dexfacts'); facts.innerHTML = '';
  v.facts.forEach(f => { const r = document.createElement('div'); r.className = 'dexfact'; const k = document.createElement('b'); k.textContent = f.k; const t = document.createElement('span'); t.textContent = f.v; r.append(k, t); facts.appendChild(r); });
  $('dexcounts').classList.toggle('hide', !v.known);
  $('dexmet').textContent = v.met; $('dexbonk').textContent = v.bonked;
  if (dexR) for (const id in dexShow) dexShow[id].root.visible = false;
}
// while it's open (the game is paused): turn the model slowly and wobble the box like jelly
function stepDex(tt, dt) {
  if (!dexOpen || !dexR) return;
  const cv = $('dexcv'), w = cv.clientWidth || 300, h = cv.clientHeight || 170;
  if (w !== dexW || h !== dexH) { dexW = w; dexH = h; dexR.setSize(w, h, false); dexCam.aspect = w / h; dexCam.updateProjectionMatrix(); }
  const def = L.CREATURES[dexSel], m = dexModel(dexSel), known = L.dexKnown(dex, dexSel);
  for (const id in dexShow) dexShow[id].root.visible = id === dexSel;
  m.sniff += dt; m.clackT += dt;
  MOB_POSE[lookOf(def)](m, dt, tt);
  m.root.rotation.y = tt * 0.6; m.root.position.y = Math.sin(tt * 2) * 0.03;
  const V = def.view; dexCam.position.set(0, V.y + V.dist * 0.35, V.dist); dexCam.lookAt(0, V.y, 0);
  dexScene.overrideMaterial = known ? null : dexDark; // not met yet: just its shadow
  dexR.render(dexScene, dexCam);
  if (calmMotion) return;
  [$('dexbox'), pbestEl.querySelector('.dexchip.on')].forEach(el => {
    if (!el) return; if (!el.dataset.jp) jellyPhase(el);
    const ph = +el.dataset.jp || 0, r = JELLY_BASE.map((b, i) => (b + 9 * Math.sin(tt * JELLY_W[i] + ph + i * 1.9)).toFixed(1) + 'px');
    el.style.borderRadius = r.slice(0, 4).join(' ') + ' / ' + r.slice(4).join(' ');
  });
}
$('pdex').addEventListener('click', () => openDex());
$('dexback').addEventListener('click', () => { Sfx.pop(2); showDex(false); });

/* ---------------- toy 9: the phone, daily tasks and goals ----------------
   Horseshoes are the money. Tasks come 5 at a time and refill forever: finish one in the world, then tap it on the
   phone to collect. The first 5 finished each game day pay double. Goals are long counts with 4 stamps each. */
let quests = L.newQuests(), phoneOpen = false, phoneView = 'home';
const phoneB = $('phoneb'), phoneEl = $('phone'), pdotEl = $('pdot'), hspEl = $('hsp'), hsnEl = $('hsn');
const HS_SVG = '<svg viewBox="0 0 54 54" aria-hidden="true"><path d="M14 10 V26 A13 13 0 0 0 40 26 V10" fill="none" stroke="#4a2850" stroke-width="14" stroke-linecap="round"/><path d="M14 10 V26 A13 13 0 0 0 40 26 V10" fill="none" stroke="#ffc93d" stroke-width="7.5" stroke-linecap="round"/><circle cx="14" cy="17" r="1.7" fill="#4a2850"/><circle cx="15.5" cy="28" r="1.7" fill="#4a2850"/><circle cx="40" cy="17" r="1.7" fill="#4a2850"/><circle cx="38.5" cy="28" r="1.7" fill="#4a2850"/></svg>';
const svg54 = inner => '<svg viewBox="0 0 54 54" aria-hidden="true">' + inner + '</svg>';
const TASK_ICON = { tree: () => svg54(ICONS.axe), rock: () => svg54(ICONS.pick), crab: () => itemSvg('claw'), craft: () => svg54(ICONS.hammer), bloom: () => svg54(ICONS.bloom), jump: () => svg54(ICONS.jump), ride: () => svg54(ICONS.uni), cook: () => svg54(ICONS.cook) };
const GOAL_LOOK = { lumber: ['tree', '#d7f4e3'], rocks: ['rock', '#e9ddff'], crabs: ['crab', '#ffd9ea'], maker: ['craft', '#fff0b3'], leaper: ['jump', '#cfe9ff'], picker: ['bloom', '#ffe9a0'], cook: ['cook', '#ffd8c2'] };
const hsTag = n => '<span class="hs">' + HS_SVG + n + '</span>';
// how much of each kind of task the world can give right now (so a new task is never one you can't start)
function questAvail() {
  return { tree: 99, crab: 99, craft: 99, rock: rocks.filter(rk => rk.cell && rk.s.left > 0).length,
    bloom: uni.met ? blooms.filter(b => !b.picked).length : 0, jump: uni.met ? 99 : 0, ride: uni.met ? 9999 : 0,
    cook: placed.some(q => q.id === 'campfire') ? 99 : 0 };
}
function quest(ev, amt) {
  if (ev !== 'ride') log('action.' + ev, {});
  const out = L.questEvent(quests, ev, amt);
  if (!out.length) return out;
  out.forEach((o, i) => setTimeout(() => {
    const at = new THREE.Vector3(actor.pos.x, actor.pos.y + 2.6 + i * 0.5, actor.pos.z);
    popText(o.type === 'task' ? 'Task done!' : o.g.name + ' stamp!', at, true);
  }, 350 + i * 420));
  Sfx.ping(); buzz([10, 50, 10]); bumpEl(phoneB);
  if (phoneOpen) renderPhone(); else showPhoneDot();
  return out;
}
function bumpEl(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function showPhoneDot() {
  const n = L.readyCount(quests);
  pdotEl.textContent = n > 9 ? '9+' : n; pdotEl.classList.toggle('hide', !n);
  phoneB.setAttribute('aria-label', 'Phone' + (n ? ', ' + n + ' ready to collect' : ''));
  hsnEl.textContent = quests.hs;
}
function openPhone(view) {
  if (menuOpen || voyage || sleepOn() || koOn() || !hasPhone() || talkOn()) return;
  L.questDay(quests, clock.day); L.fillTasks(quests, questAvail(), Math.random);
  openSheet(phoneEl); phoneOpen = true; Sfx.phone(); buzz(8);
  phoneView = view || 'home'; renderPhone();
}
function showView(v) { phoneView = v; Sfx.pop(4); buzz(6); renderPhone(); const l = phoneEl.querySelector('.pview:not(.hide) .plist'); if (l) l.scrollTop = 0; }
function renderPhone() {
  showPhoneDot();
  $('phday').textContent = 'Day ' + clock.day + (L.isNight(clock) ? ' \u263E' : '');
  $('phhs').textContent = quests.hs;
  ['home', 'tasks', 'goals'].forEach(v => $('pv' + v).classList.toggle('hide', v !== phoneView));
  const tdone = quests.tasks.filter(t => t.done).length, gready = L.readyCount(quests) - tdone;
  [['appt', tdone], ['appg', gready]].forEach(([id, n]) => { const i = $(id).querySelector('i'); i.textContent = n; i.classList.toggle('hide', !n); });
  if (phoneView === 'tasks') renderTasks(); else if (phoneView === 'goals') renderGoals();
}
function renderTasks(fresh) {
  const left = L.bonusLeft(quests);
  $('pbonus').innerHTML = left ? 'Double Horseshoes: ' + left + ' left today <span class="dots">' + '<b></b>'.repeat(L.Q.DOUBLE) + '</span>' : 'Today\'s doubles are used up. They come back at sunrise';
  const dots = $('pbonus').querySelectorAll('.dots b'); dots.forEach((b, i) => b.classList.toggle('on', i < left));
  const list = $('ptasks'); list.innerHTML = '';
  quests.tasks.forEach((t, i) => {
    const el = document.createElement('div'); el.className = 'task' + (t.done ? ' done' : '') + (i === fresh ? ' new' : ''); el.dataset.i = i; jellyPhase(el);
    const have = Math.floor(t.have), unit = t.k === 'ride' ? ' m' : '';
    const x2 = t.done ? (t.x2 ? '<span class="x2">x2</span>' : '') : (left ? '<span class="x2">x2</span>' : '');
    el.innerHTML = '<div class="ic">' + TASK_ICON[t.k]() + '</div><div class="tx">' + L.taskText(t, uni.met ? uniName() : '') +
      (t.done ? '<div class="tapme">Done! Tap to collect</div>' : '<div class="bar2"><u style="width:' + Math.round(100 * t.have / t.need) + '%"></u></div><div class="meta"><span>' + have + unit + ' of ' + t.need + unit + '</span></div>') +
      '</div><div class="pay">' + hsTag(t.pay * (t.done && t.x2 ? 2 : 1)) + x2 + '</div>';
    if (t.done) { el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Collect ' + t.pay * (t.x2 ? 2 : 1) + ' Horseshoes: ' + L.taskText(t)); el.addEventListener('click', () => collect(i)); }
    list.appendChild(el);
  });
}
function collect(i) {
  const el = $('ptasks').children[i], r = L.collectTask(quests, i, questAvail(), Math.random);
  if (!r) return null;
  log('reward.task', { pay: r.pay, hs: quests.hs });
  Sfx.coin(); buzz([12, 30, 12]);
  if (el) flyCoins(el, r.pay);
  renderPhone(); renderTasks(i);
  return r;
}
function flyCoins(from, pay) {
  const a = from.getBoundingClientRect(), b = $('phhs').getBoundingClientRect();
  const x0 = a.left + a.width * 0.82, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  const p = document.createElement('div'); p.className = 'plus'; p.textContent = '+' + pay; p.style.left = (x0 - 30) + 'px'; p.style.top = (y0 - 20) + 'px';
  document.body.appendChild(p); setTimeout(() => p.remove(), 950);
  for (let k = 0; k < 5; k++) {
    const c = document.createElement('div'); c.className = 'coin'; c.innerHTML = HS_SVG;
    c.style.transform = `translate(${x0 + (Math.random() - 0.5) * 30}px,${y0 + (Math.random() - 0.5) * 20}px)`;
    document.body.appendChild(c);
    setTimeout(() => { c.style.transform = `translate(${x1}px,${y1}px) scale(.7)`; c.style.opacity = 0.4; }, 30 + k * 60);
    setTimeout(() => c.remove(), 700 + k * 60);
  }
  setTimeout(() => bumpEl($('phhs').parentElement), 600);
}
// each jelly card wobbles on its own clock, so no two move in step
function jellyPhase(el) { el.dataset.jp = (Math.random() * 100).toFixed(2); }
/* Jelly wobble, driven from here rather than a CSS animation: the CSS version (px corners + the `scale` property)
   sat still in the Android viewer. Each of the 8 corner radii (4 corners, across and down) drifts on its own
   speed and phase, 18px give or take 9 (about half again of their size), so corners and sides bulge unevenly like jelly and never become a pill. */
const JELLY_BASE = [18, 21, 17, 22, 21, 17, 22, 18], JELLY_W = [4.8, 6.4, 5.5, 7.1, 6.0, 4.6, 6.8, 5.3]; // about once a second each (Brandon: "wiggle faster")
const calmMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function stepJelly(tt) {
  if (!phoneOpen || calmMotion) return;
  phoneEl.querySelectorAll('.task.done, .goal.ready').forEach(el => {
    const ph = +el.dataset.jp || 0, r = JELLY_BASE.map((b, i) => (b + 9 * Math.sin(tt * JELLY_W[i] + ph + i * 1.9)).toFixed(1) + 'px');
    el.style.borderRadius = r.slice(0, 4).join(' ') + ' / ' + r.slice(4).join(' ');
  });
}
function renderGoals(got) {
  const list = $('pgoalsl'); list.innerHTML = '';
  L.GOALS.forEach(g => {
    const tier = L.goalTier(quests, g), st = quests.stamps[g.id], c = Math.floor(quests.counts[g.ev] || 0), next = g.at[Math.min(st, 3)];
    const ready = st < tier, full = st >= 4, [ic, col] = GOAL_LOOK[g.id];
    const el = document.createElement('div'); el.className = 'goal' + (ready ? ' ready' : ''); el.dataset.id = g.id; jellyPhase(el); el.style.setProperty('--gc', col);
    const prev = st ? g.at[st - 1] : 0, pct = full ? 100 : Math.min(100, Math.round(100 * (c - prev) / (next - prev)));
    el.innerHTML = '<div class="ic">' + TASK_ICON[ic]() + '</div><div class="tx">' + g.name +
      '<div class="bar2"><u style="width:' + Math.max(0, pct) + '%"></u></div><div class="meta"><span>' + (full ? 'All 4 stamps! ' + c + ' ' + g.unit : c + ' of ' + next + ' ' + g.unit) + '</span>' +
      (ready ? '<span class="tapme">Tap to stamp!</span>' : full ? '' : '<span>' + hsTag(L.GOAL_PAY[st]) + '</span>') + '</div>' +
      '<div class="stamps">' + g.at.map((a, k) => '<span class="stamp' + (k < st ? ' on' : k < tier ? ' wait' : '') + (got === g.id && k === st - 1 ? ' got' : '') + '">' + a + '</span>').join('') + '</div></div>';
    if (ready) { el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Stamp ' + g.name + ' for ' + L.GOAL_PAY[st] + ' Horseshoes'); el.addEventListener('click', () => stampGoal(g.id)); }
    list.appendChild(el);
  });
}
function stampGoal(id) {
  const el = $('pgoalsl').querySelector('[data-id="' + id + '"]'), pay = L.claimGoal(quests, id);
  if (!pay) return 0;
  log('reward.goal', { id, pay, hs: quests.hs });
  Sfx.stamp(); buzz([25, 40, 15]); shake = Math.min(1, shake + 0.15);
  if (el) flyCoins(el, pay);
  renderPhone(); renderGoals(id);
  return pay;
}
phoneB.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.init(); openPhone(); });
phoneB.addEventListener('click', e => { if (e.detail === 0) openPhone(); });
$('phx').addEventListener('click', () => closeSheet());
$('phomeb').addEventListener('click', () => { if (phoneView === 'home') closeSheet(); else showView('home'); });
phoneEl.querySelectorAll('.back').forEach(b => b.addEventListener('click', () => showView('home')));
phoneEl.querySelectorAll('.app').forEach(a => a.addEventListener('click', () => {
  a.classList.remove('squish'); void a.offsetWidth; a.classList.add('squish');
  if (a.dataset.go) { showView(a.dataset.go); return; }
  Sfx.pop(1); buzz(6); showHint(a.dataset.name + ' is coming soon', 1.8);
}));

/* ---------------- first-time tips ----------------
   Each shows once (saved), waits for a quiet moment, and a tap on the bubble hides it. */
let tipT = 0, rideT = 0;
const TIPS = [
  { k: 'bogMeatTip', when: () => L.countOf(bar, 'bogMeat') > 0 && placed.some(q => q.id === 'campfire') && actor.isl === 0, t: () => 'Bring bog meat to your campfire to roast it. A bog roast gives ' + C.HEAL_BOG + ' hearts back', s: 5 },
  { k: 'meatTip', when: () => !told.cooked && L.countOf(bar, 'meat') > 0 && placed.some(q => q.id === 'campfire'), t: () => 'Bring crab meat to your campfire to cook it. Cooked crab gives hearts back', s: 5 },
  { k: 'phoneTip', when: () => hasPhone() && L.readyCount(quests) > 0, t: () => 'Task done! Open your Phone, top right, and tap the task to collect Horseshoes', s: 6 },
  { k: 'gearTip', when: () => told.felled, t: () => 'Your axe and pickaxe live in Gear, top right. They come out by themselves', s: 5 },
  { k: 'dragTip', when: () => bar.filter(Boolean).length >= 3, t: () => 'Hold a stack in your bar to lift it. Drag it to another slot, onto grass to drop it, or into the sea to toss it', s: 6.5 },
  { k: 'armorIdea', when: () => actor.isl === 0 && !L.armorOn(kit) && L.craftCheck(bar, kit, 'shellArmor') === 'ok', t: () => 'You have the shells for armor! A whole shell and 4 cracked ones make crab shell armor at the workbench (Tools)', s: 5 },
  { k: 'craftTip', when: () => !told.crafted && actor.isl === 0 && L.RECIPES.some(id => L.craftCheck(bar, kit, id) === 'ok'), t: () => 'You have enough to make something! Visit the workbench by your start spot', s: 5 },
  { k: 'callTip', when: () => uni.met && actor.mode === 'walk' && actor.isl === 0 && Math.hypot(uni.pos.x - actor.pos.x, uni.pos.z - actor.pos.z) > 16, t: () => 'Far from ' + uniName() + '? Tap Call, bottom left, and ' + uniName() + ' comes to you', s: 5 },
  { k: 'leapTip0', when: () => uni.met && actor.mode === 'ride' && !told.leapt && (rideT += 1) > 25, t: () => 'The river in the south: ride straight at it and ' + uniName() + ' leaps across', s: 5 }
];
function stepTips(dt) {
  tipT += dt; if (tipT < 1) return; tipT = 0;
  if (menuOpen || voyage || sleepOn() || koOn() || build.on || !hint.classList.contains('off') || introBusy() || intro.step === 'reward' || (intro.step === 'job' && jobFelled)) return;
  for (const tp of TIPS) if (!told[tp.k] && tp.when()) { tellOnce(tp.k, tp.t(), tp.s); return; }
}

/* ---------------- hit pips: how many more hits ---------------- */
const pipsEl = $('pips'); let pip = null;
function showPips(h, done, need, end) {
  if (!pip || pip.h !== h || pipsEl.children.length !== need) { pipsEl.innerHTML = '<i></i>'.repeat(need); }
  pip = { h, t: end ? 0.7 : 1.8 };
  [...pipsEl.children].forEach((el, i) => { el.className = (i < done ? 'f' : '') + (i === done - 1 ? ' n' : ''); });
  pipsEl.classList.toggle('done', !!end); pipsEl.classList.add('on'); pipsEl.style.opacity = 1;
  if (end) Sfx.ding();
}
function stepPips(dt) {
  if (!pip) return;
  pip.t -= dt; const h = pip.h;
  if (pip.t <= 0) { pip = null; pipsEl.classList.remove('on'); return; }
  const y = h.kind === 'tree' ? L.HEIGHT.grass + (h.h || 1.7) + 1.5 : h.root.position.y + (h.def ? h.def.look.pips : 1.5);
  const [x, sy] = screenOf(new THREE.Vector3(h.x, y, h.z));
  pipsEl.style.left = x + 'px'; pipsEl.style.top = sy + 'px'; pipsEl.style.opacity = Math.min(1, pip.t / 0.3);
}

/* ---------------- see-through trees (Brandon's ask) ----------------
   A tree between the camera and you, your unicorn, a castaway, a crab, a starflower or something on the ground
   fades to see-through, and back again once it's clear. Each tree swaps to its own see-through copy of its
   materials only while it's faded, then back to the shared ones. */
const FADE_TO = 0.28, fv = new THREE.Vector3();
function scr(x, y, z) { fv.set(x, y, z).project(camera); return [(fv.x + 1) * innerWidth / 2, (1 - fv.y) * innerHeight / 2]; }
function setTreeAlpha(t, a) {
  if ((t.alpha === undefined ? 1 : t.alpha) === a) return;
  t.alpha = a;
  t.pivot.traverse(m => {
    if (!m.isMesh) return;
    const u = m.userData; if (!u.base) u.base = m.material;
    if (a >= 0.999) { m.material = u.base; return; }
    if (!u.fade) { u.fade = u.base.clone(); u.fade.transparent = true; }
    u.fade.opacity = a; m.material = u.fade;
  });
}
function fadeTargets() {
  const ax = actor.pos.x, az = actor.pos.z, near = (x, z) => Math.abs(x - ax) < 16 && Math.abs(z - az) < 16;
  doll.head.getWorldPosition(fv); // your head, wherever it is (lying on the beach too)
  const out = [{ x: fv.x, y: fv.y - 0.1, z: fv.z, r: 0.6 }];
  for (const d of drops) if (d.alive && d.isl === actor.isl && near(d.x, d.z)) out.push({ x: d.x, y: d.y, z: d.z, r: 0.3 });
  for (const m of mobs) if (m.isl === actor.isl && m.root.visible && near(m.x, m.z)) out.push({ x: m.x, y: m.root.position.y + m.def.look.fade[0], z: m.z, r: m.def.look.fade[1] });
  for (const b of blooms) if (!b.picked && b.isl === actor.isl && near(b.x, b.z)) out.push({ x: b.x, y: L.HEIGHT.grass + 0.3, z: b.z, r: 0.3 });
  if (uni.met && actor.mode !== 'ride' && withUni() && near(uni.pos.x, uni.pos.z)) out.push({ x: uni.pos.x, y: uni.pos.y + 1, z: uni.pos.z, r: 0.7 });
  if (actor.isl === 0) for (const n of npcs) if (n.on && n.look && n.look.root.visible && near(n.pos.x, n.pos.z)) out.push({ x: n.pos.x, y: n.look.root.position.y + n.B.r * 1.4, z: n.pos.z, r: n.B.r * 1.4 }); // Owliver and the castaways (Dec 21)
  return out.map(o => { const [sx, sy] = scr(o.x, o.y, o.z), [ex] = scr(o.x + o.r, o.y, o.z); return { sx, sy, sr: Math.abs(ex - sx), d: camera.position.distanceTo(fv.set(o.x, o.y, o.z)) }; });
}
function stepFade(dt) {
  if (voyage) return;
  const tg = fadeTargets(), k = Math.min(1, dt * 7);
  for (const t of trees) {
    let want = 1;
    if (t.isl === actor.isl && t.pivot.visible && Math.abs(t.x - actor.pos.x) < 18 && Math.abs(t.z - actor.pos.z) < 18) {
      const cs = t.crown.scale.x, gy = L.HEIGHT.grass, cy = gy + t.h + 0.6 * cs, cr = (t.pink ? 1.45 : 1.25) * cs;
      const [cx, cyy] = scr(t.x, cy, t.z), [ex] = scr(t.x + cr, cy, t.z), crs = Math.abs(ex - cx);
      const [tx, ty] = scr(t.x, gy + t.h * 0.5, t.z), [tex] = scr(t.x + 0.35, gy + t.h * 0.5, t.z), trs = Math.abs(tex - tx);
      const td = camera.position.distanceTo(fv.set(t.x, gy + t.h * 0.6, t.z));
      for (const o of tg) {
        if (o.d < td + 0.4) continue; // it's in front of the tree, not behind it
        if (Math.hypot(o.sx - cx, o.sy - cyy) < crs + o.sr * 0.6 || Math.hypot(o.sx - tx, o.sy - ty) < trs + o.sr * 0.6) { want = FADE_TO; break; }
      }
    }
    const a = t.alpha === undefined ? 1 : t.alpha;
    setTreeAlpha(t, Math.abs(want - a) < 0.03 ? want : a + (want - a) * k);
  }
}

let hudKey = '';
function stepHud() {
  const walk = actor.mode === 'walk' && !voyage;
  const tp = talkPoint(), gearLine = !!tp && tp.step === 'gearButton'; // he's telling you to tap Gear: show it
  const showGear = walk && !menuOpen && !sleepOn() && !koOn() && (!introBusy() || gearLine), showHearts = !menuOpen && (walk || koOn() || actor.mode === 'ride');
  const showCall = showGear && uni.met; // on Pebble Rock too: your unicorn sparkles over the sea
  const showMenu = !menuOpen && !voyage && !sleepOn() && !koOn(), showPhone = showMenu && hasPhone();
  const key = showGear + '|' + showHearts + '|' + showCall + '|' + showMenu + '|' + showPhone;
  if (key !== hudKey) { hudKey = key; menuB.classList.toggle('hide', !showMenu); phoneB.classList.toggle('hide', !showPhone); hspEl.classList.toggle('hide', !showPhone); if (showGear && gearB.classList.contains('hide') && gearLine) bumpGear(); gearB.classList.toggle('hide', !showGear); heartsEl.classList.toggle('hide', !showHearts); callB.classList.toggle('hide', !showCall); }
}
function noTool(kind) {
  const slot = toolFor(kind), g = L.GEAR[L.gearIndex(slot)];
  Sfx.nope(); buzz(10); bumpGear();
  showHint('No ' + g.name.toLowerCase() + ' on. Open Gear and put one in the ' + g.name + ' slot', 2.8);
}

/* ---------------- long press to drag a stack ----------------
   Hold any stack about a third of a second (a little buzz says you've got it), then drag it onto another
   slot: in your bar, a chest or your gear. Same thing: it tops up. Empty: it moves. Anything else: they swap.
   Gear slots only take their own kind of tool. Let go anywhere else and nothing changes. A quick tap still taps. */
const dragEl = $('drag');
let drag = null, dragEndT = -1e9;
const listOf = name => name === 'bar' ? bar : name === 'chest' ? (chestOpen ? chestOpen.store : null) : name === 'gear' ? kit.gear : null;
const okFor = (name, j) => name === 'gear' ? id => L.fitsGear(j, id) : null;
function slotUnder(x, y) { const el = document.elementFromPoint ? document.elementFromPoint(x, y) : null; return el && el.closest ? el.closest('.slot[data-list]') : null; }
document.addEventListener('pointerdown', e => {
  const el = e.target && e.target.closest ? e.target.closest('.slot[data-list]') : null;
  if (!el || drag || koOn()) return;
  const list = listOf(el.dataset.list), i = +el.dataset.i;
  if (!list || !list[i]) return;
  drag = { pid: e.pointerId, el, name: el.dataset.list, i, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, on: false, over: null };
  drag.t = setTimeout(liftDrag, C.HOLD * 1000);
}, true);
window.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.on) { if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > 14) endDrag(false); return; }
  e.preventDefault(); moveGhost(); const over = slotUnder(drag.x, drag.y); markOver(over);
  const tk = !over && drag.name === 'bar' ? tossKind(drag.x, drag.y) : null; dragEl.classList.toggle('land', tk === 'land'); dragEl.classList.toggle('sea', tk === 'sea');
}, { passive: false });
window.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pid) endDrag(drag.on); });
window.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pid) endDrag(false); });
// after a drag, the tap that follows it isn't a tap
window.addEventListener('click', e => { if (performance.now() - dragEndT < 450) { e.stopPropagation(); e.preventDefault(); } }, true);
window.addEventListener('contextmenu', e => { if (e.target && e.target.closest && e.target.closest('.slot')) e.preventDefault(); });
function liftDrag() {
  if (!drag) return;
  const list = listOf(drag.name), q = list && list[drag.i];
  if (!q) { drag = null; return; }
  drag.on = true; drag.el.classList.add('lifted');
  dragEl.innerHTML = slotHtml(q); dragEl.classList.add('on'); moveGhost();
  Sfx.lift(); buzz(15);
}
function moveGhost() { dragEl.style.transform = `translate(${drag.x}px,${drag.y}px)`; }
function wouldDrop(fromName, i, toName, j) {
  const A = listOf(fromName), B = listOf(toName); if (!A || !B) return 'none';
  const a = L.cloneSlots(A), b = A === B ? a : L.cloneSlots(B);
  return L.dropOn(a, i, b, j, okFor(toName, j), okFor(fromName, i));
}
function markOver(el) {
  if (drag.over === el) return;
  if (drag.over) drag.over.classList.remove('over', 'bad');
  drag.over = el;
  if (el && el !== drag.el) { const r = wouldDrop(drag.name, drag.i, el.dataset.list, +el.dataset.i); el.classList.add(r === 'no' || r === 'none' ? 'bad' : 'over'); if (r !== 'no') buzz(4); }
}
function endDrag(drop) {
  if (!drag) return;
  clearTimeout(drag.t);
  const d = drag; drag = null;
  if (d.over) d.over.classList.remove('over', 'bad');
  d.el.classList.remove('lifted'); dragEl.classList.remove('on', 'land', 'sea');
  if (!d.on) return;
  dragEndT = performance.now();
  if (!drop) return;
  const el = slotUnder(d.x, d.y);
  if (el) { dropStack(d.name, d.i, el.dataset.list, +el.dataset.i); return; }
  const kind = d.name === 'bar' ? tossKind(d.x, d.y) : null; // out of your bar onto the world: drop it or toss it
  if (kind) tossTo(d.i, groundPoint(d.x, d.y)); else Sfx.pop(0); // let go anywhere else: it stays put
}
function dropStack(fromName, i, toName, j) {
  const A = listOf(fromName), B = listOf(toName); if (!A || !B) return 'none';
  const r = L.dropOn(A, i, B, j, okFor(toName, j), okFor(fromName, i));
  if (r === 'no') {
    Sfx.nope(); buzz(10);
    showHint(toName === 'gear' ? 'Only ' + L.GEAR[j].only + ' goes in that slot' : 'Swap it with another tool, or drop it on an empty slot', 2.4);
    return r;
  }
  if (r === 'same' || r === 'none') return r;
  Sfx.pop(2); buzz(10);
  if (fromName === 'gear' || toName === 'gear') { showTool(); if (!gearOpen) bumpGear(); }
  if (build.on && fromName === 'bar' && toName === 'bar') { if (sel === i) sel = j; else if (sel === j) sel = i; fixSel(); }
  renderBar(); bumpWhere(toName, j);
  return r;
}

/* ---------------- drop it or toss it: drag a stack out of your bar onto the world ----------------
   Let go over land: it flies from your hand and lands there, to pick back up later (it waits until you've
   stepped away, so it doesn't fly straight back). Let go over the water: it's gone with a splash, and you
   say "Return from whence you came...". The sea is kind, though: at the next sunrise it washes each tossed
   stack back up on your home beach, once. */
const seaLost = []; // what the sea owes you: [{ id, n }]
const tosses = [], ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6), hitP = new THREE.Vector3();
// the point on the ground under a screen point (the island top is about 0.6 up)
function groundPoint(x, y) {
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(groundPlane, hitP) ? hitP.clone() : null;
}
const canToss = () => !menuOpen && (actor.mode === 'walk' || actor.mode === 'ride') && !voyage && !sleepOn() && !koOn();
// what letting go here would do: 'land' | 'sea' | null (over a button, or not now)
function tossKind(x, y) {
  if (!canToss()) return null;
  const el = document.elementFromPoint ? document.elementFromPoint(x, y) : null;
  if (el !== canvas) return null; // only over the island itself, never over a button, a sheet or off screen
  const p = groundPoint(x, y); if (!p) return null;
  const g = islands[actor.isl].g;
  return L.canStand(g, p.x, p.z, 0.2) ? 'land' : L.groundAt(g, p.x, p.z) ? null : 'sea';
}
// throw bar slot i at world point p
function tossTo(i, p) {
  const q = bar[i]; if (!q || !p || !canToss()) return null;
  const g = islands[actor.isl].g, sea = !L.groundAt(g, p.x, p.z);
  if (!sea && !L.canStand(g, p.x, p.z, 0.2)) return null;
  bar[i] = null; if (sel === i) sel = -1; fixSel(); renderBar();
  const b = (DROP[q.id] || DROP.stone)(), m = new THREE.Group(); m.add(b.m); scene.add(m);
  const from = new THREE.Vector3(actor.pos.x, actor.pos.y + (actor.mode === 'ride' ? 2.2 : 1.1), actor.pos.z);
  const ty = sea ? 0.05 : (L.heightAt(g, p.x, p.z) || 0.6) + b.half, d = Math.hypot(p.x - from.x, p.z - from.z);
  tosses.push({ m, id: q.id, n: q.n, isl: actor.isl, from, to: new THREE.Vector3(p.x, ty, p.z), t: 0, dur: Math.min(0.85, 0.35 + d * 0.04), h: 1.2 + d * 0.08, sea });
  if (actor.mode === 'walk') actor.yaw = Math.atan2(p.x - actor.pos.x, p.z - actor.pos.z);
  doll.throwT = 0.3; Sfx.whoosh(); buzz(10);
  return sea ? 'sea' : 'land';
}
function stepTosses(dt) {
  for (let k = tosses.length - 1; k >= 0; k--) {
    const T2 = tosses[k]; T2.t += dt;
    const u = Math.min(1, T2.t / T2.dur);
    T2.m.position.lerpVectors(T2.from, T2.to, u); T2.m.position.y += Math.sin(u * Math.PI) * T2.h;
    T2.m.rotation.set(u * 9, u * 5, 0);
    if (u < 1) continue;
    scene.remove(T2.m); tosses.splice(k, 1);
    if (T2.sea) {
      seaLost.push({ id: T2.id, n: T2.n });
      for (let i = 0; i < 7; i++) spawn('puff', T2.to.x + (Math.random() - 0.5) * 0.6, 0.15, T2.to.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.5, 1.6 + Math.random(), (Math.random() - 0.5) * 1.5, 0.6);
      Sfx.splash(); buzz(15);
      say('Return from whence you came...', 2.8);
      if (!told.sea) { told.sea = true; setTimeout(() => showHint('Gone with the tide. The sea might wash it back up one morning', 4), 2900); }
    } else {
      const d = spawnDrop(T2.id, T2.to.x, T2.to.y + 0.05, T2.to.z, 0, 2, 0, T2.isl);
      d.n = T2.n; d.hold = true; d.lost = true; Sfx.pop(0);
      tellOnce('dropped', 'Dropped. It waits there until you come back for it', 3);
    }
  }
}
// sunrise: the sea gives back what you tossed in, once, on the home beach
function seaGivesBack() {
  if (!seaLost.length) return '';
  const I = islands[0], g = I.g;
  const sand = L.beachTiles(g, 1, g.marks.D, 2).filter(k => L.groundOf(g, k.c, k.r) === 'sand' && I.onFoot(k.c, k.r) && !L.isSolid(g, k.c, k.r));
  const names = [];
  seaLost.splice(0).forEach(q => {
    const k = sand[Math.floor(Math.random() * sand.length)]; if (!k) return;
    const p = L.center(g, k.c, k.r), d = spawnDrop(q.id, p.x + (Math.random() - 0.5) * 0.8, L.HEIGHT.sand + 0.25, p.z + (Math.random() - 0.5) * 0.8, 0, 0, 0, 0);
    d.n = q.n; d.lost = true;
    const nm = L.nameOf(q.id).toLowerCase(); if (!names.includes(nm)) names.push(nm);
  });
  return names.length ? 'the sea gave back your ' + (names.length > 2 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names.join(' and ')) : '';
}
// a speech bubble over your head
const sayEl = $('say'); let sayT = 0;
function say(t, secs) { sayEl.textContent = t; sayEl.classList.add('on'); sayT = secs; }
function stepSay(dt) {
  if (sayT <= 0) return;
  sayT -= dt; if (sayT <= 0) { sayEl.classList.remove('on'); return; }
  const [x, y] = screenOf(new THREE.Vector3(doll.root.position.x, doll.root.position.y + 2.1, doll.root.position.z));
  sayEl.style.left = x + 'px'; sayEl.style.top = y + 'px';
}

/* ---------------- building: place what you made on the tile grid, pick it back up ----------------
   Build mode aims at a marker on the grid (tap to place, below); the action button places there, or picks up
   what is already there. Only on your home island for now (visitors' rules come with friends' islands). */
const placed = []; // { id, isl, c, r, obj, pop }
const build = { on: false, sel: null, cell: null, why: '', here: null, cur: null, zoom: 1, focus: new THREE.Vector3() };
const buildEl = $('buildb'), bico = $('bico'), blab = $('blab');
let bumpBuild = false, buildKey = '';
const placedAt = (isl, c, r) => placed.find(q => q.isl === isl && q.c === c && q.r === r);
const fenceAt = isl => (c, r) => { const q = placedAt(isl, c, r); return q && q.id === 'fence'; };
const canBuildHere = () => actor.isl === 0 && actor.mode === 'walk';
// what build mode would place: the selected slot, if it holds something placeable
const selId = () => sel >= 0 && bar[sel] && L.placeable(bar[sel].id) ? bar[sel].id : null;
function fixSel() { if (!selId()) { const i = bar.findIndex(q => q && L.placeable(q.id)); if (i >= 0 || !build.on) sel = i; } }
function setBuild(on) {
  if (on && (!canBuildHere() || menuOpen)) return;
  if (on === build.on) return;
  build.on = on; hideHint();
  bptr.clear(); bgest = null; bpinch = null;
  if (on) {
    L.cancelQueue(swing); fixSel(); joyEnd({ pointerId: joy.id });
    // the marker starts on the tile in front of you (for the plaza sign, the square's middle beyond it)
    const g = home().g, front = L.frontCell(g, actor.pos.x, actor.pos.z, actor.yaw);
    build.cur = selId() === PZ.sign ? plazaCentre(front) : front; build.zoom = 1;
    const p = L.center(g, build.cur.c, build.cur.r); build.focus.set(p.x, 0, p.z);
    tellOnce('build', touchy ? 'Tap a tile to aim, drag to look around, pinch to zoom. Tap Place to put it there' : 'Arrow keys or WASD move the marker (or click a tile). Space places or picks up. B when done', 6);
  } else build.cur = null;
  Sfx.open(); renderBar();
}
function updateBuildButton() {
  if (build.on && !canBuildHere() && actor.mode === 'walk') setBuild(false);
  const show = !menuOpen && canBuildHere() && (build.on || hasPlaceable() || placed.some(q => q.isl === 0));
  const key = show + '|' + build.on;
  if (key !== buildKey) {
    buildKey = key;
    buildEl.classList.toggle('hide', !show); buildEl.classList.toggle('on', build.on);
    bico.innerHTML = build.on ? ICONS.check : ICONS.hammer; blab.textContent = build.on ? 'Done' : 'Build';
    buildEl.setAttribute('aria-label', build.on ? 'Done building' : 'Build');
  }
  if (bumpBuild && show) { bumpBuild = false; buildEl.classList.remove('bump'); void buildEl.offsetWidth; buildEl.classList.add('bump'); }
}
buildEl.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.init(); setBuild(!build.on); });
buildEl.addEventListener('click', e => { if (e.detail === 0) setBuild(!build.on); });
$('craftx').addEventListener('click', () => closeCraft());
$('cookx').addEventListener('click', () => closeSheet());
$('lightb').addEventListener('click', () => lightFireNow());
$('logsb').addEventListener('click', () => logsNow());
buffEl.firstElementChild.innerHTML = ITEM_SVG.tea;

// the aim marker: an ink-edged tile, mint when you can place, butter to pick up, pink when you can't
const aimG = new THREE.Group(); scene.add(aimG); aimG.visible = false;
const aimEdge = new THREE.Mesh(new THREE.PlaneGeometry(T * 0.98, T * 0.98), new THREE.MeshBasicMaterial({ color: P.ink, transparent: true, opacity: 0.55, depthWrite: false }));
const aimFill = new THREE.Mesh(new THREE.PlaneGeometry(T * 0.8, T * 0.8), new THREE.MeshBasicMaterial({ color: 0xd7f4e3, transparent: true, opacity: 0.75, depthWrite: false }));
aimEdge.rotation.x = aimFill.rotation.x = -Math.PI / 2; aimFill.position.y = 0.006; aimG.add(aimEdge, aimFill);
const ghosts = {};
function ghostOf(id) { if (!ghosts[id]) { ghosts[id] = makeLook(id, true); ghosts[id].visible = false; scene.add(ghosts[id]); } return ghosts[id]; }
/* ---- tap to place (Brandon, Dec 21; built Dec 24): building no longer means walking her about. Build mode pulls
   the camera back; a marker (with a ghost of what you're placing) sits on one tile. Tap a tile to move it there,
   drag the ghost to slide it along, drag anywhere else to look around, pinch (or the mouse wheel) to zoom. On a
   keyboard, the arrow keys or WASD step it a tile. The action button (Place / Pick up) acts on the marker's tile,
   and Done leaves build mode. Works the same for everything you put up, the plaza sign included. ---- */
const bptr = new Map(); let bgest = null, bpinch = null;
const BUILD_KEYS = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
// the tile under a screen point, or null off the grid
function cellUnder(x, y) {
  const p = groundPoint(x, y); if (!p) return null;
  const g = home().g, k = L.cellAt(g, p.x, p.z);
  return k.c >= 0 && k.r >= 0 && k.c < g.w && k.r < g.h ? k : null;
}
function aimAt(k, follow) {
  if (!k || !build.on) return;
  if (build.cur && build.cur.c === k.c && build.cur.r === k.r) return;
  build.cur = { c: k.c, r: k.r }; Sfx.pop(1); buzz(4);
  if (follow) { const p = L.center(home().g, k.c, k.r); build.focus.set(p.x, 0, p.z); }
}
function nudgeAim(dc, dr) {
  const g = home().g, k = build.cur || L.frontCell(g, actor.pos.x, actor.pos.z, actor.yaw);
  aimAt({ c: Math.max(0, Math.min(g.w - 1, k.c + dc)), r: Math.max(0, Math.min(g.h - 1, k.r + dr)) }, true);
}
function buildZoom(z) { build.zoom = Math.max(C.BUILD_ZOOM_MIN, Math.min(C.BUILD_ZOOM_MAX, z)); }
function buildDown(e) {
  bptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (bptr.size >= 2) { const [a, b] = [...bptr.values()]; bpinch = { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), z: build.zoom }; bgest = null; return; }
  const k = cellUnder(e.clientX, e.clientY);
  bgest = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false, ghost: !!(k && build.cur && k.c === build.cur.c && k.r === build.cur.r) };
}
function buildMove(e) {
  if (!bptr.has(e.pointerId)) return;
  bptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (bpinch) { if (bptr.size >= 2) { const [a, b] = [...bptr.values()]; buildZoom(bpinch.z * bpinch.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))); } return; }
  const gs = bgest; if (!gs || gs.id !== e.pointerId) return;
  if (!gs.moved && Math.hypot(e.clientX - gs.x0, e.clientY - gs.y0) > 10) gs.moved = true;
  if (gs.moved) {
    if (gs.ghost) aimAt(cellUnder(e.clientX, e.clientY)); // sliding the ghost along the grid
    else { // looking around: the ground under your finger stays under it
      const a = groundPoint(gs.x, gs.y), b = groundPoint(e.clientX, e.clientY);
      if (a && b) { const g = home().g, hw = g.w * T / 2, hh = g.h * T / 2;
        build.focus.x = Math.max(g.cx - hw, Math.min(g.cx + hw, build.focus.x + a.x - b.x)); build.focus.z = Math.max(g.cz - hh, Math.min(g.cz + hh, build.focus.z + a.z - b.z)); }
    }
  }
  gs.x = e.clientX; gs.y = e.clientY;
}
function buildUp(e, done) {
  if (!bptr.has(e.pointerId)) return;
  bptr.delete(e.pointerId);
  if (bpinch) { if (bptr.size < 2) bpinch = null; return; }
  const gs = bgest; if (!gs || gs.id !== e.pointerId) return;
  bgest = null;
  if (done && !gs.moved && build.on) aimAt(cellUnder(e.clientX, e.clientY)); // a tap: the marker goes there
}
const WHY = { plaza: data.plaza.hint.keep, water: "Can't build on water", dock: 'Keep the dock clear', taken: 'Something is already there', you: "That's where you're standing. Pick another tile", trap: 'That would block your way to the dock', empty: 'Pick something to place from your bar', none: 'Nothing to place. Craft something at the workbench', crab: 'A crab is in the way' };
function stepBuild(dt, tt) {
  for (const id in ghosts) ghosts[id].visible = false;
  build.sel = selId(); build.plaza = false;
  for (const q of placed) {
    if (q.pop < 1) { q.pop = Math.min(1, q.pop + dt * 3.5); const k = q.pop; q.obj.scale.setScalar(Math.max(0.01, 1 + Math.sin(k * Math.PI) * 0.22 - (1 - k) * (1 - k))); }
    else q.obj.scale.setScalar(1);
    const gl = q.obj.userData.glow;
    if (gl) { // lamps glow brighter, and light a wider pool, after dark
      const w = 0.5 + 0.5 * Math.sin(tt * 2 + q.c), nk = 1 - skyNow.day;
      gl.halo.material.opacity = 0.08 + w * 0.06 + nk * 0.55; gl.halo.scale.setScalar(0.85 + w * 0.12 + nk * 0.4);
      gl.pool.material.opacity = 0.03 + w * 0.03 + nk * 0.42; gl.pool.scale.setScalar(0.8 + nk * 0.9);
    }
  }
  plazaAim.visible = false;
  if (!build.on || actor.mode !== 'walk' || actor.isl !== 0) { aimG.visible = false; build.cell = null; build.why = ''; build.here = null; return; }
  const I = islands[0], g = I.g;
  if (!build.cur) build.cur = L.frontCell(g, actor.pos.x, actor.pos.z, actor.yaw);
  const k = build.cur, here = placedAt(0, k.c, k.r);
  let why;
  if (here) why = 'pick';
  else if (!build.sel) why = hasPlaceable() ? 'empty' : 'none';
  else if (build.sel === PZ.sign) { aimPlaza(k, tt); return; } // the plaza: its whole square as an outline
  else if (inPlaza(k.c, k.r)) why = 'plaza';
  else if (crabs.some(cr => cr.isl === 0 && cr.s.hp > 0 && L.cellAt(g, cr.x, cr.z).c === k.c && L.cellAt(g, cr.x, cr.z).r === k.r)) why = 'crab';
  else { const mk = L.cellAt(g, actor.pos.x, actor.pos.z); why = L.placeCheck(g, k.c, k.r, (L.CATALOG[build.sel] || {}).block || 1, { x: actor.pos.x, z: actor.pos.z, rr: actor.r }, I.onFoot(mk.c, mk.r) ? I.dockCell : null, g.marks.D); }
  build.cell = k; build.why = why; build.here = here;
  const p = L.center(g, k.c, k.r), gy = L.HEIGHT[L.groundOf(g, k.c, k.r)];
  aimG.visible = true; aimG.position.set(p.x, (gy || 0.08) + 0.02, p.z);
  aimFill.material.color.setHex(why === 'ok' ? 0xd7f4e3 : why === 'pick' ? 0xfff0b3 : 0xffb3cc);
  aimFill.material.opacity = 0.6 + 0.2 * Math.sin(tt * 6);
  if (here) { here.obj.scale.setScalar(1 + 0.05 * Math.sin(tt * 8)); }
  else if (build.sel && gy) {
    const gh = ghostOf(build.sel); gh.visible = true; gh.position.set(p.x, gy, p.z);
    ghostMat.color.setHex(why === 'ok' ? 0xffffff : 0xff6b8a); ghostMat.opacity = 0.45 + 0.12 * Math.sin(tt * 5);
    if (gh.userData.rails) setLinks(gh, L.links(k.c, k.r, fenceAt(0)));
  }
}
function buildAct() {
  if (!build.cell) return;
  if (build.plaza) return actPlaza();
  if (build.why === 'pick') return pickUp(build.here);
  if (build.why === 'ok') return placeItem(build.sel, 0, build.cell.c, build.cell.r, true);
  Sfx.nope(); buzz(10); showHint(WHY[build.why] || "Can't build there", 2.2);
}
function placeItem(id, isl, c, r, juice) {
  const I = islands[isl], it = L.CATALOG[id] || { block: 1 }, p = L.center(I.g, c, r);
  const obj = makeLook(id); obj.position.set(p.x, L.HEIGHT[L.groundOf(I.g, c, r)] || 0.65, p.z); scene.add(obj);
  const q = { id, isl, c, r, obj, pop: juice ? 0 : 1 }; placed.push(q);
  if (id === 'chest') q.store = L.newSlots(C.CHEST_SLOTS);
  if (id === 'campfire') q.cook = L.newFire(C.BURN); // the ring's own 3 logs: ready to light with a flint
  L.setSolid(I.g, c, r, it.block || 1);
  if (juice) {
    L.takeFrom(bar, id, 1); fixSel();
    obj.scale.setScalar(0.01); Sfx.place(); buzz(18); shake = Math.min(1, shake + 0.18);
    for (let i = 0; i < 5; i++) spawn('puff', p.x + (Math.random() - 0.5) * 1.4, L.HEIGHT.grass + 0.15, p.z + (Math.random() - 0.5) * 1.4, (Math.random() - 0.5), 0.5, (Math.random() - 0.5), 0.6);
    if (id === 'lamp') for (let i = 0; i < 6; i++) spawn('star', p.x, L.HEIGHT.grass + 1.7, p.z, (Math.random() - 0.5) * 2.5, 2 + Math.random() * 2, (Math.random() - 0.5) * 2.5, 0.6);
  }
  if (juice && id === 'campfire') tellOnce('ringTip', 'Your fire ring has logs in it. Walk up and light it with 1 flint', 4.5);
  if (juice && id === 'chest') tellOnce('chestTip', touchy ? 'Walk up to your chest and tap the button to open it' : 'Walk up to your chest and press Space to open it', 4.5);
  relink(isl); if (juice) renderBar();
  return q;
}
function pickUp(q) {
  const I = islands[q.isl], p = L.center(I.g, q.c, q.r);
  if (q.store && !L.slotsEmpty(q.store)) { Sfx.nope(); buzz(10); showHint('Empty the chest first, then you can pick it up', 2.4); return false; }
  if (q.cook && q.cook.list.length) { Sfx.nope(); buzz(10); showHint('Something is still cooking. Pick it up once it is done', 2.4); return false; }
  if (L.roomFor(bar, q.id) < 1) { fullT = -1e9; barFull('Your bar is full. Make room to pick that up'); return false; }
  scene.remove(q.obj); placed.splice(placed.indexOf(q), 1); L.setSolid(I.g, q.c, q.r, false);
  if (q.id === PZ.sign && q.isl === 0) unpave(); // the plaza goes with its sign, to put up somewhere else
  gain(q.id, 1); fixSel();
  Sfx.lift(); buzz(12);
  popText('+1 ' + ((L.CATALOG[q.id] || {}).name || q.id), new THREE.Vector3(p.x, L.HEIGHT.grass + 1.6, p.z), false);
  for (let i = 0; i < 4; i++) spawn('puff', p.x + (Math.random() - 0.5), L.HEIGHT.grass + 0.2, p.z + (Math.random() - 0.5), 0, 0.7, 0, 0.5);
  relink(q.isl); renderBar();
  return true;
}
/* ---------------- the plaza (Brandon, Dec 19-20; built Dec 21) ----------------
   A clear square (data.plaza.size) where castaways will gather: nobody builds on it and nothing grows on it.
   After the opening, Owliver comes to you with the plaza sign. In build mode the sign shows the plaza's whole
   square on the grid round the marker, each tile green when it's clear and red when something's in the way
   (a tree, a stump, a rock, something you built, the workbench, water or the dock). Chop the trees, dig the
   stumps up with the Shovelboard he hands you with the sign, mine the rocks out (a mined-out rock counts as
   clear; the paving covers it for good), put the sign up, and the square turns to paving round it. Pick the
   sign up again to move the plaza. */
const PZ = data.plaza, PZ_HALF = Math.floor(PZ.size / 2);
let plaza = { step: 'none', c: -1, r: -1 }, plazaWait = 0, plazaOff = false; // tests switch Owliver's visit off
const plazaSet = new Set(), pavers = [];
const inPlaza = (c, r) => plazaSet.has(c + ',' + r);
const plazaUp = () => plaza.step === 'built' || plazaOff; // tests with the plaza job off play as if it's up
const plazaSquare = (c, r) => { const out = []; for (let dr = -PZ_HALF; dr <= PZ_HALF; dr++) for (let dc = -PZ_HALF; dc <= PZ_HALF; dc++) out.push({ c: c + dc, r: r + dr }); return out; };
const pzLine = l => gline(l).replace('{build}', touchy ? PZ.build.touch : PZ.build.keys);
// why a tile can't be plaza ('' when it can)
function plazaBlock(c, r) {
  const I = home(), g = I.g, t = L.groundOf(g, c, r);
  if (!t || t === 'dock' || !I.onFoot(c, r)) return 'water';
  if ((g.marks.D || []).some(k => Math.abs(k.c - c) <= 1 && Math.abs(k.r - r) <= 1)) return 'dock';
  const tr = trees.find(q => q.isl === 0 && q.cell.c === c && q.cell.r === r);
  if (tr) return tr.s.state === 'down' ? 'stump' : tr.young ? 'sapling' : 'tree'; // stumps and saplings are dug up (the Shovelboard)
  const rk = rocks.find(q => q.isl === 0 && q.cell && q.cell.c === c && q.cell.r === r);
  if (rk) return rk.s.left > 0 ? 'rock' : ''; // mined out counts as clear
  const pq = placedAt(0, c, r); if (pq && pq.id !== PZ.sign) return 'thing';
  if (!tr && !pq && L.isSolid(g, c, r)) return 'thing'; // the workbench, a hut
  return '';
}
// the outline: one tile marker per square tile, mint when clear, pink when something's in the way
const plazaAim = new THREE.Group(); plazaAim.visible = false; scene.add(plazaAim);
const pzTiles = [];
for (let i = 0; i < PZ.size * PZ.size; i++) {
  const e = new THREE.Mesh(new THREE.PlaneGeometry(T * 0.96, T * 0.96), new THREE.MeshBasicMaterial({ color: P.ink, transparent: true, opacity: 0.4, depthWrite: false }));
  const f = new THREE.Mesh(new THREE.PlaneGeometry(T * 0.82, T * 0.82), new THREE.MeshBasicMaterial({ color: 0xd7f4e3, transparent: true, opacity: 0.7, depthWrite: false }));
  e.rotation.x = f.rotation.x = -Math.PI / 2; f.position.y = 0.006;
  const t = new THREE.Group(); t.add(e, f); plazaAim.add(t); pzTiles.push({ t, f });
}
// the square's middle: its near edge is the tile in front of you
function plazaCentre(front) {
  const dx = Math.sin(actor.yaw), dz = Math.cos(actor.yaw), dc = Math.abs(dx) > Math.abs(dz) ? Math.sign(dx) : 0, dr = dc ? 0 : Math.sign(dz) || 1;
  return { c: front.c + dc * PZ_HALF, r: front.r + dr * PZ_HALF };
}
function aimPlaza(front, tt) {
  const g = home().g, k = front, sq = plazaSquare(k.c, k.r), blocks = sq.map(q => plazaBlock(q.c, q.r)); // the marker is its middle
  tellOnce('plazaAim', PZ.hint.move, 4);
  aimG.visible = false; plazaAim.visible = true; build.plaza = true; build.cell = k; build.here = null; build.blocks = blocks;
  build.why = blocks.some(b => b === 'water' || b === 'dock') ? 'plazaWater' : blocks.some(b => b) ? 'plazaClear' : 'ok';
  sq.forEach((q, i) => {
    const p = L.center(g, q.c, q.r), gy = L.HEIGHT[L.groundOf(g, q.c, q.r)] || 0.08, pt = pzTiles[i];
    pt.t.position.set(p.x, gy + 0.03, p.z);
    pt.f.material.color.setHex(blocks[i] ? 0xff6b8a : 0xd7f4e3); pt.f.material.opacity = blocks[i] ? 0.75 : 0.55 + 0.15 * Math.sin(tt * 5);
  });
  const p = L.center(g, k.c, k.r), gy = L.HEIGHT[L.groundOf(g, k.c, k.r)];
  if (gy) { const gh = ghostOf(PZ.sign); gh.visible = true; gh.position.set(p.x, gy, p.z); ghostMat.color.setHex(build.why === 'ok' ? 0xffffff : 0xff6b8a); ghostMat.opacity = 0.45 + 0.12 * Math.sin(tt * 5); }
}
// what's in the way, in words: "2 trees and a rock"
function plazaWhat(blocks) {
  const n = k => blocks.filter(b => b === k).length, out = [];
  [['tree', 'a tree', 'trees'], ['stump', 'a stump', 'stumps'], ['sapling', 'a sapling', 'saplings'], ['rock', 'a rock', 'rocks'], ['thing', 'something you built', 'things you built']].forEach(([k, one, many]) => { const m = n(k); if (m) out.push(m === 1 ? one : m + ' ' + many); });
  return out.length > 1 ? out.slice(0, -1).join(', ') + ' and ' + out[out.length - 1] : out[0] || '';
}
function actPlaza() {
  if (build.why === 'ok') { placePlaza(build.cell.c, build.cell.r, true); return; }
  Sfx.nope(); buzz(10);
  showHint(build.why === 'plazaWater' ? PZ.hint.water : PZ.hint.clear.replace('{what}', plazaWhat(build.blocks)), 2.6);
}
// the paving: a slab on every tile of the square; stumps under it go for good
function pave(c, r) {
  unpave(); const I = home(), g = I.g;
  plazaSquare(c, r).forEach((q, i) => {
    plazaSet.add(q.c + ',' + q.r);
    const t = trees.find(x => x.isl === 0 && x.cell.c === q.c && x.cell.r === q.r && x.s.state !== 'up');
    if (t) { scene.remove(t.root); trees.splice(trees.indexOf(t), 1); L.setSolid(g, q.c, q.r, false); }
    const rk = rocks.find(x => x.isl === 0 && x.cell && x.cell.c === q.c && x.cell.r === q.r && x.s.left <= 0);
    if (rk && rk === glimmer) setGlimmer(null); else if (rk) { rk.cell = null; rk.root.visible = false; rocks.splice(rocks.indexOf(rk), 1); L.setSolid(g, q.c, q.r, false); }
    const p = L.center(g, q.c, q.r), gy = L.HEIGHT[L.groundOf(g, q.c, q.r)] || L.HEIGHT.grass;
    const slab = mesh(new THREE.BoxGeometry(T * 0.94, 0.06, T * 0.94), (q.c + q.r) % 2 ? P.pave : P.pave2, { flat: true, cast: false, recv: true, line: 0.03 });
    slab.position.set(p.x, gy + 0.03, p.z); scene.add(slab); pavers.push(slab);
  });
}
function unpave() { pavers.forEach(m => scene.remove(m)); pavers.length = 0; plazaSet.clear(); if (plaza.step === 'built') { plaza.step = 'asked'; plaza.c = plaza.r = -1; } }
function placePlaza(c, r, juice) {
  const q = placeItem(PZ.sign, 0, c, r, juice);
  pave(c, r); const first = plaza.step !== 'built' && !plaza.once;
  plaza.step = 'built'; plaza.c = c; plaza.r = r; plaza.once = true;
  if (juice) {
    log('plaza.built', { c, r }); Sfx.ding(); buzz([10, 40, 10]); shake = Math.min(1, shake + 0.25);
    const p = L.center(home().g, c, r);
    for (let i = 0; i < 16; i++) spawn('star', p.x + (Math.random() - 0.5) * T * PZ.size * 0.8, L.HEIGHT.grass + 0.4, p.z + (Math.random() - 0.5) * T * PZ.size * 0.8, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.8);
    setBuild(false);
    if (first) plazaTalk(PZ.built);
  }
  return q;
}
// Owliver comes over to say it (the job, a spare sign, or well done), then goes home
function plazaTalk(lines, give) {
  const b = besideYou();
  npcGo(gd, b.x, b.z, () => {
    if (talkOn()) { if (plaza.step === 'coming') plaza.step = 'none'; return; } // busy: he'll come back
    faceEachOther(gd); Sfx.hoot();
    startTalk(lines.map(pzLine), { who: gd, give, end: () => { if (plaza.step === 'coming') plaza.step = 'asked'; if (gd.home) npcGo(gd, gd.home.x, gd.home.z, () => { gd.yaw = 0; }); } });
  });
}
const signOut = () => owned(PZ.sign) || placed.some(q => q.id === PZ.sign);
function stepPlaza(dt) {
  if (plazaOff || intro.step !== 'done' || plaza.step !== 'none' || !castCalm() || castNews || npcBusy(gd) || actor.mode !== 'walk') { plazaWait = 0; return; }
  plazaWait += dt;
  if (plazaWait >= PZ.wait) { plazaWait = 0; plaza.step = 'coming'; plazaTalk(PZ.ask, [{ line: PZ.give, item: PZ.sign, to: 'bar' }, { line: PZ.shovel, item: 'shovel', to: 'gear' }]); }
}
// load: a plaza that was put up comes back with its sign (the sign is with the other things you put down)
function plazaStart(d) {
  const z = d.plaza; if (!z) return;
  plaza.step = z.step === 'built' ? 'built' : 'asked'; plaza.once = z.step === 'built';
  if (plaza.step === 'built') {
    if (!placed.some(q => q.id === PZ.sign && q.isl === 0 && q.c === z.c && q.r === z.r)) { plaza.step = 'asked'; return; }
    plazaSquare(z.c, z.r).forEach(q => clearWild(q.c, q.r)); // an island saved before seeds: the plaza wins
    pave(z.c, z.r); plaza.step = 'built'; plaza.c = z.c; plaza.r = z.r;
  }
}
function relink(isl) { const f = fenceAt(isl); placed.forEach(q => { if (q.isl === isl && q.obj.userData.rails) setLinks(q.obj, L.links(q.c, q.r, f)); }); }

/* ---------------- blob shadows ----------------
   A soft dark blob on the ground under everything, stretched away from the sun (or moon) and sliding
   round with it: long at dawn and dusk, short at noon, faint by moonlight. One instanced draw, so it is
   cheap on phones and doesn't depend on shadow maps. */
const BLOB_MAX = 256;
const blobMat = new THREE.MeshBasicMaterial({ color: 0x3a2350, transparent: true, opacity: 0.26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const blobGeo = new THREE.CircleGeometry(1, 20); blobGeo.rotateX(-Math.PI / 2);
const blobs = new THREE.InstancedMesh(blobGeo, blobMat, BLOB_MAX);
blobs.frustumCulled = false; blobs.renderOrder = 1; blobs.count = 0; scene.add(blobs);
const PLACED_BLOB = { fence: [0.38, 1.1], lamp: [0.4, 1.9], chest: [0.68, 0.8], bed: [0.85, 0.8], campfire: [0.75, 0.6] };
const bq = new THREE.Quaternion(), bs = new THREE.Vector3(), bp = new THREE.Vector3(), yUp = new THREE.Vector3(0, 1, 0);
function stepShadows() {
  const k = skyNow, L0 = lightNow, str = Math.max(k.sun, k.moon);
  const hl = Math.hypot(L0.x, L0.z) || 1, sx = -L0.x / hl, sz = -L0.z / hl, slope = hl / Math.max(0.2, L0.y);
  blobMat.opacity = 0.1 + 0.2 * k.sun + 0.1 * k.moon;
  bq.setFromAxisAngle(yUp, Math.atan2(sx, sz));
  let n = 0;
  const add = (isl, x, z, r, h, y) => {
    if (n >= BLOB_MAX || r <= 0.02) return;
    if (y === undefined) { if (isl !== actor.isl && !voyage) return; y = L.heightAt(islands[isl].g, x, z); if (y === null) return; }
    const len = Math.min(3.5, h * slope) * str;
    bp.set(x + sx * len * 0.5, y + 0.015, z + sz * len * 0.5); bs.set(r, 1, r + len * 0.5);
    tmpM.compose(bp, bq, bs); blobs.setMatrixAt(n++, tmpM);
  };
  for (const t of trees) {
    if (t.s.state === 'up') { const sc = t.pivot.scale.x; add(t.isl, t.x, t.z, 1.05 * sc, (t.h + 1.6) * sc); }
    else if (t.s.state === 'down') add(t.isl, t.x, t.z, 0.38, 0.3);
  }
  for (const rk of rocks) if (rk.cell && rk.root.visible) add(rk.isl, rk.x, rk.z, 0.75 * rk.show, (rk.s.kind === 'crystal' ? 1.4 : 0.9) * rk.show);
  for (const m of mobs) if (m.root.visible) add(m.isl, m.x, m.z, m.def.look.shadow[0] * m.root.scale.x, m.def.look.shadow[1]);
  for (const b of benches) add(b.isl, b.x, b.z, 0.95, 1.0);
  for (const q of placed) { const f = PLACED_BLOB[q.id] || [0.6, 0.9], sc = q.obj.scale.x; add(q.isl, q.obj.position.x, q.obj.position.z, f[0] * sc, f[1] * sc); }
  if (actor.mode === 'walk') add(actor.isl, actor.pos.x, actor.pos.z, 0.42, 1.4);
  if (withUni() && !voyage) { const gy = L.heightAt(uniI().g, uni.pos.x, uni.pos.z); add(uni.isl, uni.pos.x, uni.pos.z, 0.78 * (uni.leap ? 0.7 : 1), uni.leap ? 1.2 : 2.0, gy === null ? 0.06 : gy); }
  for (const n of npcs) if (n.on && n.look && n.look.root.visible) add(0, n.pos.x, n.pos.z, n.B.r * (n.B.kind === 'owl' ? 1.17 : 1.5), n.fly ? 0.6 : 1.1, n.sit ? n.sit.y : guideGround(n.pos.x, n.pos.z));
  for (const h of huts) if (h.root.visible && h.build > 0.3) add(0, h.x, h.z - 0.2, 1.05 * h.root.scale.x, 1.9 * h.root.scale.y);
  if (boat.g.visible !== false) add(boat.at, boat.g.position.x, boat.g.position.z, 1.0, 1.6, 0.06);
  blobs.count = n; blobs.instanceMatrix.needsUpdate = true;
}

/* ---------------- per-frame updates ---------------- */
function stepActor(dt) {
  const inp = moveInput(), I = islands[actor.isl];
  stepDig(dt, inp);
  if (actor.mode === 'walk') {
    // swinging slows you down to a shuffle (in build mode you don't walk at all: moveInput is still)
    const sp = actor.speed * inp.m * (swing.on ? 0.25 : 1);
    if (inp.m > 0) {
      if (!told.walk) { told.walk = true; showHint(touchy ? 'Walk up to a tree and tap the button' : 'Walk up to a tree and press Space'); }
      const m = L.move(I.g, actor.pos.x, actor.pos.z, actor.pos.x + inp.x * sp * dt, actor.pos.z + inp.y * sp * dt, actor.r);
      actor.pos.x = m[0]; actor.pos.z = m[1];
      if (!swing.on) actor.yaw = L.angTo(actor.yaw, Math.atan2(inp.x, inp.y), dt * 14);
    }
    // step in toward the target during the wind-up, so the tool really meets it
    if (swing.on && swingTarget && canHit(swingTarget) && swing.t < C.IMPACT) {
      const dx = swingTarget.x - actor.pos.x, dz = swingTarget.z - actor.pos.z, d = Math.hypot(dx, dz);
      if (d > C.CLOSE) {
        const s = Math.min(d - C.CLOSE, 7 * dt);
        const m = L.move(I.g, actor.pos.x, actor.pos.z, actor.pos.x + dx / d * s, actor.pos.z + dz / d * s, actor.r);
        actor.pos.x = m[0]; actor.pos.z = m[1];
      }
      actor.yaw = Math.atan2(dx, dz);
    }
    if (actor.kb) { // a crab pinch bumps you back a step
      const m = L.move(I.g, actor.pos.x, actor.pos.z, actor.pos.x + actor.kb.vx * dt, actor.pos.z + actor.kb.vz * dt, actor.r);
      actor.pos.x = m[0]; actor.pos.z = m[1]; actor.kb.t -= dt; if (actor.kb.t <= 0) actor.kb = null;
    }
    const gy = hAt(I, actor.pos.x, actor.pos.z); if (gy !== null) actor.pos.y += (gy - actor.pos.y) * Math.min(1, dt * 12);
    doll.walk += ((inp.m > 0 && !swing.on ? 1 : 0) - doll.walk) * Math.min(1, dt * 10);
    doll.stride += dt * 11 * Math.max(0.3, inp.m);
    if (!swing.on && target && target.h) holdTool(toolFor(target.kind));
    else if (!swing.on && !dig && target && target.kind === 'stump' && L.equipped(kit, 'shovel')) holdTool('shovel'); // the Shovelboard comes out by itself too
    // pushing at the river on foot: it's too wide (that's what your unicorn is for)
    if (inp.m > 0.6 && I.isRiver && L.leapAt(I.g, I.isRiver, actor.pos.x, actor.pos.z, Math.atan2(inp.x, inp.y), C.BODY)) {
      uni.footPush += dt;
      if (uni.footPush > 0.5) tellOnce(uni.met ? 'riverUni' : 'riverFoot', uni.met ? 'Too wide to cross on foot. ' + uniName() + ' can leap it!' : 'Too wide to cross on foot. Flowers twinkle on the other side', 4);
    } else uni.footPush = 0;
  } else if (actor.mode === 'hop') {
    hop.t += dt; const k = Math.min(1, hop.t / hop.dur);
    actor.pos.lerpVectors(hop.from, hop.to, k); actor.pos.y += Math.sin(k * Math.PI) * 0.9;
    doll.walk *= 0.8;
    if (k >= 1) { const f = hop.then; hop = null; f(); }
  } else if (actor.mode === 'sail') {
    stepVoyage(dt);
    doll.walk = 0;
  } else if (actor.mode === 'ride') {
    const rx = actor.pos.x, rz = actor.pos.z;
    stepRide(dt, inp);
    const rd = Math.hypot(actor.pos.x - rx, actor.pos.z - rz); if (rd > 0.001 && rd < 2) quest('ride', rd); // metres ridden (1 unit = 1 m)
    doll.walk = 0;
  }
  // boat bob, always
  const tt = performance.now() / 1000;
  boat.g.position.y = Math.sin(tt * 1.6 + boat.at) * 0.06 - 0.05;
  boat.g.rotation.set(Math.sin(tt * 1.3) * 0.03, boat.yaw, Math.sin(tt * 1.1) * 0.05);
  boat.sailPivot.rotation.y = Math.sin(tt * 0.9) * 0.15 + (actor.mode === 'sail' ? 0.35 : 0);
  if (actor.mode === 'sail') { boat.g.updateMatrixWorld(); const s = boat.g.localToWorld(boat.seat.clone()); actor.pos.copy(s); actor.yaw = boat.yaw; }
}

function poseDoll(dt) {
  doll.root.position.copy(actor.pos);
  doll.root.rotation.set(0, actor.yaw, 0);
  const w = doll.walk, s = Math.sin(doll.stride);
  doll.legs[0].rotation.set(s * 0.7 * w, 0, 0); doll.legs[1].rotation.set(-s * 0.7 * w, 0, 0);
  doll.legs.forEach(l => { l.userData.shin.rotation.x = 0; });
  doll.body.position.y = Math.abs(Math.cos(doll.stride)) * 0.06 * w;
  doll.body.rotation.z = s * 0.04 * w;
  if (actor.mode === 'sail') { doll.legs[0].rotation.x = doll.legs[1].rotation.x = -1.3; doll.body.position.y = -0.18; }
  // left arm swings with the walk; right arm holds the tool and swings it
  doll.arms[1].rotation.x = -s * 0.6 * w;
  let ra = s * 0.5 * w, lean = 0;
  if (swing.on) {
    const t = swing.t;
    if (t < C.WIND) { const k = t / C.WIND; ra = -2.7 * (1 - Math.pow(1 - k, 3)); lean = -0.12 * k; }
    else if (t < C.IMPACT) { const k = (t - C.WIND) / (C.IMPACT - C.WIND); ra = -2.7 + 1.55 * k * k; lean = -0.12 + 0.32 * k; }
    else { const k = (t - C.IMPACT) / (C.SWING - C.IMPACT); ra = -1.15 * (1 - k); lean = 0.2 * (1 - k); }
    if (doll.tool === 'pick') ra -= 0.25; // rocks sit lower than a trunk
  }
  if (dig) { const k = (dig.k % 0.9) / 0.9; ra = -0.9 - 0.7 * Math.sin(k * Math.PI * 2); lean = 0.3 + 0.12 * Math.sin(k * Math.PI * 2); } // scooping
  if (koOn() && !koMoved) lean = -Math.min(1, koT / 0.45) * 1.25; // flop over backwards
  const wl = wakePose(); // washed up facedown on the beach, then getting up (data/wake.ts)
  if (wl) {
    lean = wl.lean; ra = wl.arms; doll.arms[1].rotation.x = wl.arms; doll.root.position.y += wl.y;
    doll.legs[0].rotation.x = doll.legs[1].rotation.x = wl.legs; doll.body.rotation.z = wl.tilt;
    doll.legs.forEach(l => { l.userData.shin.rotation.x = wl.knees; }); // kneeling: the shins fold back flat on the sand
  }
  if (doll.throwT > 0) { doll.throwT = Math.max(0, doll.throwT - dt); ra = -2.6 * Math.sin(doll.throwT / 0.3 * Math.PI); }
  doll.arms[0].rotation.x = ra;
  doll.arms[0].rotation.z = wl ? -wl.spread : 0; doll.arms[1].rotation.z = wl ? wl.spread : 0;
  // the tool in your hand: carried tilted up and forward, so its head stays off the ground (Brandon, Dec 21: the
  // axe head dragged in the sand), and tipped down to its swinging angle while you swing or throw
  const gripTo = swing.on || dig || doll.throwT > 0 ? C.TOOL_SWING_TILT : -C.TOOL_CARRY_TILT;
  doll.grip.rotation.x += (gripTo - doll.grip.rotation.x) * (1 - Math.exp(-dt * C.TOOL_TILT_EASE));
  doll.body.rotation.x = lean;
  doll.head.rotation.x = -lean * 0.5 + (wl ? wl.nod : 0);
  doll.head.rotation.y = wl ? wl.turn : 0;
  const wg = doll.head.userData.wiggle || 0; // a shake of the head when you pick a new look
  if (wg > 0) { doll.head.userData.wiggle = Math.max(0, wg - dt * 2.5); doll.head.rotation.z = Math.sin(wg * 22) * 0.12 * wg; } else doll.head.rotation.z = 0;
}

function stepTrees(dt) {
  const yAxis = new THREE.Vector3(0, 1, 0);
  for (const t of trees) {
    if (t.s.state === 'up' || t.s.state === 'falling') {
      // spring wobble
      t.wobV += (-90 * t.wob - 7 * t.wobV) * dt; t.wob += t.wobV * dt;
      let ang = t.wob * 0.12;
      if (t.s.state === 'falling') {
        if (t.landed === 0) {
          t.fallV += (2.2 + 9 * Math.sin(t.fall)) * dt; t.fall += t.fallV * dt;
          if (t.fall >= Math.PI / 2 - 0.08) { t.fall = Math.PI / 2 - 0.08; t.fallV = -t.fallV * 0.18; t.landed = 0.001; treeLanded(t); }
        } else {
          t.landed += dt;
          t.fallV += 9 * dt; t.fall = Math.min(Math.PI / 2 - 0.08, t.fall + t.fallV * dt);
          if (t.landed > 0.4) treeGone(t);
        }
        ang = t.fall;
      }
      // axis is in world space; root has a yaw, so convert
      const local = t.axis.clone().applyAxisAngle(yAxis, -t.root.rotation.y);
      t.pivot.quaternion.setFromAxisAngle(local, ang);
      if (t.young) { if (t.sap < 1) { t.sap = Math.min(1, t.sap + dt * 1.4); t.pivot.scale.setScalar(Math.max(0.01, 0.36 * (1 + Math.sin(t.sap * Math.PI) * 0.25 - (1 - t.sap) * (1 - t.sap)))); } }
      else if (t.grow < 1) { t.grow = Math.min(1, t.grow + dt * 1.6); const g = t.grow; t.pivot.scale.setScalar(1 + Math.sin(g * Math.PI) * 0.15 - (1 - g) * (1 - g)); }
      else if (t.bump > 0) { t.bump = Math.max(0, t.bump - dt * 6); const b = Math.sin(t.bump * Math.PI) * 0.07; t.pivot.scale.set(1 + b, 1 - b * 1.3, 1 + b); }
    } else if (t.s.state === 'down') {
      const blocked = actor.isl === t.isl && Math.hypot(actor.pos.x - t.x, actor.pos.z - t.z) < 1.6;
      if (L.tickTree(t.s, dt, blocked)) regrow(t);
    }
  }
}
function treeLanded(t) {
  Sfx.thud(); buzz([45, 35, 70]); shake = Math.min(1, shake + 0.85);
  const dir = new THREE.Vector3(0, 1, 0).applyAxisAngle(t.axis, Math.PI / 2);
  for (let i = 0; i < 10; i++) {
    const k = 0.4 + i / 10 * (t.h + 0.8);
    spawn('puff', t.x + dir.x * k + (Math.random() - 0.5) * 0.6, L.HEIGHT.grass + 0.2, t.z + dir.z * k + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.5, 0.6, (Math.random() - 0.5) * 1.5, 0.8);
  }
}
function treeGone(t) {
  const dir = new THREE.Vector3(0, 1, 0).applyAxisAngle(t.axis, Math.PI / 2);
  const cx = t.x + dir.x * (t.h + 0.6), cz = t.z + dir.z * (t.h + 0.6);
  for (let i = 0; i < 14; i++) spawn('leaf', cx + (Math.random() - 0.5) * 2, L.HEIGHT.grass + 0.6 + Math.random(), cz + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 1.8, t.leafCol);
  for (let i = 0; i < 5; i++) spawn('puff', cx + (Math.random() - 0.5) * 2, L.HEIGHT.grass + 0.5, cz + (Math.random() - 0.5) * 2, 0, 0.8, 0, 0.7);
  const n = L.logsOf(t.s);
  for (let i = 0; i < n; i++) {
    const k = 0.5 + (i + 0.5) / n * t.h, a = Math.random() * Math.PI * 2, v = 1.2 + Math.random() * 1.6;
    spawnDrop('wood', t.x + dir.x * k, L.HEIGHT.grass + 0.4, t.z + dir.z * k, Math.cos(a) * v, 4.5 + Math.random() * 2.5, Math.sin(a) * v, t.isl);
  }
  t.pivot.visible = false; t.stump.visible = true;
  L.felled(t.s);
}
function regrow(t) {
  t.pivot.visible = true; t.fall = 0; t.fallV = 0; t.landed = 0; t.wob = 0; t.wobV = 0; t.grow = 0;
  t.pivot.quaternion.identity(); t.pivot.scale.setScalar(0.01); t.stump.visible = false;
  if (actor.isl === t.isl && Math.hypot(actor.pos.x - t.x, actor.pos.z - t.z) < 16) Sfx.grow();
  for (let i = 0; i < 8; i++) spawn('leaf', t.x, L.HEIGHT.grass + 0.3, t.z, (Math.random() - 0.5) * 2.5, 2.5, (Math.random() - 0.5) * 2.5, 1.1, t.leafCol);
}
function stepRocks(dt) {
  for (const rk of rocks) {
    if (!rk.cell) continue;
    rk.squash = Math.max(0, rk.squash - dt * 6);
    const full = rk.s.left > 0 ? 0.75 + 0.25 * rk.s.left / rk.s.max : 0.45; // shrinks as you mine it
    rk.show += (full - rk.show) * Math.min(1, dt * 8);
    const sq = Math.sin(rk.squash * Math.PI) * 0.18;
    rk.body.scale.set(rk.show * (1 + sq), rk.show * (1 - sq), rk.show * (1 + sq));
  }
}

function stepDrops(dt) {
  if (comboT > 0) { comboT -= dt; if (comboT <= 0) pickCombo = 0; }
  for (const d of drops) {
    if (!d.alive) continue;
    d.t += dt;
    const g = islands[d.isl].g;
    const dx = actor.pos.x - d.x, dz = actor.pos.z - d.z, dist = Math.hypot(dx, dz);
    if (d.hold && (actor.isl !== d.isl || dist > 3.4)) d.hold = false; // something you dropped waits until you've stepped away
    if (!d.mag && !d.hold && d.t > 0.55 && actor.isl === d.isl && (actor.mode === 'walk' || actor.mode === 'ride') && dist < 2.8) {
      if (L.roomFor(bar, d.item) > 0) d.mag = true;
      else if (dist < 1.4) barFull(); // it waits on the ground until you make room
    }
    if (d.mag) {
      const sp = 6 + d.t * 4;
      d.x += dx / (dist || 1) * Math.min(dist, sp * dt); d.z += dz / (dist || 1) * Math.min(dist, sp * dt);
      d.y += (actor.pos.y + 0.7 - d.y) * Math.min(1, dt * 10);
      d.g.scale.setScalar(Math.max(0.3, Math.min(1, dist / 1.2)));
      if (dist < 0.35) {
        const n0 = d.n || 1, left = gain(d.item, n0);
        if (left) { d.n = left; d.mag = false; d.vy = 3; d.vx = -dx; d.vz = -dz; d.t = 0; if (left < n0) popText('+' + (n0 - left), new THREE.Vector3(actor.pos.x, actor.pos.y + 1.6, actor.pos.z), false); continue; }
        d.alive = false; d.g.visible = false; pickCombo++; comboT = 1.2;
        Sfx.pop(pickCombo); buzz(8);
        popText('+' + n0, new THREE.Vector3(actor.pos.x, actor.pos.y + 1.6, actor.pos.z), false);
        continue;
      }
    } else {
      if ((d.find || d.lost) && Math.random() < dt * 0.7) spawn('star', d.x + (Math.random() - 0.5) * 0.4, d.y + 0.35, d.z + (Math.random() - 0.5) * 0.4, 0, 1.2, 0, 0.5);
      d.vy -= 18 * dt;
      let nx = d.x + d.vx * dt, nz = d.z + d.vz * dt;
      // keep drops on land and out of blocked tiles
      if (!L.canStand(g, nx, d.z, 0.2)) { d.vx *= -0.3; nx = d.x; }
      if (!L.canStand(g, nx, nz, 0.2)) { d.vz *= -0.3; nz = d.z; }
      d.x = nx; d.z = nz; d.y += d.vy * dt;
      const floor = (L.heightAt(g, d.x, d.z) || 0.6) + d.half;
      if (d.y < floor) {
        d.y = floor;
        if (Math.abs(d.vy) > 1.2) { d.vy = -d.vy * 0.42; if (d.t > 0.15 && Math.abs(d.vy) > 1.5) Sfx.pop(0); } else d.vy = 0;
        d.vx *= 0.6; d.vz *= 0.6; d.spin *= 0.6;
      }
      d.yaw += d.spin * dt;
      d.roll += Math.hypot(d.vx, d.vz) * dt * 4;
    }
    d.g.position.set(d.x, d.y, d.z);
    d.g.rotation.set(0, d.yaw, 0);
    if (d.item === 'wood') d.g.children[0].rotation.x = d.roll; else d.g.children[0].rotation.y = d.roll;
  }
}

function updateButton() {
  if (menuOpen) { target = null; setIcon('hammer', 'gone'); return; }
  if (introBusy()) { target = null; if (talkOn()) setIcon('talk', 'ready'); else setIcon('axe', 'gone'); return; }
  if (build.on && actor.mode === 'walk') {
    target = null;
    setIcon(build.why === 'pick' ? 'pickup' : 'place', build.why === 'ok' || build.why === 'pick' ? 'ready' : 'idle');
    return;
  }
  if (actor.mode === 'ride') {
    target = null;
    if (uni.leap) { setIcon('jump', 'idle'); return; }
    const b = nearBloom();
    if (leapHere(actor.yaw)) { setIcon('jump', 'ready'); tellOnce('leapTip', touchy ? 'Tap the rainbow, or keep riding at the water, to leap!' : 'Press Space, or keep riding at the water, to leap!', 4); }
    else if (b) setIcon('bloom', 'ready');
    else { setIcon('off', 'plain'); if (nearDock()) tellOnce(actor.isl === 0 ? 'rideBoat' : 'rideBoat2', 'Hop off ' + uniName() + ' to sail. ' + uniName() + (actor.isl === 0 ? ' waits for you at home' : ' meets you back home'), 3.5); }
    return;
  }
  target = pickTarget();
  if (actor.mode !== 'walk') { setIcon('anchor', 'gone'); return; }
  if (target && target.kind === 'guide' && !swing.on) { setIcon('talk', 'ready'); return; }
  if (target && target.kind === 'uni' && !swing.on) { setIcon('uni', 'ready'); tellOnce('uniTip', (touchy ? 'Tap the button' : 'Press Space') + ' to hop on ' + uniName(), 3); return; }
  if (target && target.kind === 'bloom' && !swing.on) { setIcon('bloom', 'ready'); return; }
  if (target && target.kind === 'bench' && !swing.on) {
    setIcon('hammer', 'ready');
    tellOnce('bench', 'Your workbench! ' + (touchy ? 'Tap the hammer' : 'Press Space') + ' to craft', 3.5);
    return;
  }
  if (target && target.kind === 'chest' && !swing.on) {
    setIcon('chest', 'ready');
    return;
  }
  if (target && target.kind === 'fire' && !swing.on) {
    setIcon(target.q.cook.lit ? 'cook' : 'light', 'ready');
    if (target.q.cook.lit) tellOnce('fireNear', 'Your campfire! ' + (touchy ? 'Tap the button' : 'Press Space') + ' to cook crab meat or brew starflower tea', 4);
    return;
  }
  if (target && target.kind === 'bed' && !swing.on) {
    const dark = L.isNight(clock);
    setIcon('sleep', dark && !sleepOn() ? 'ready' : 'idle');
    if (dark) tellOnce('bedTip', (touchy ? 'Tap the moon' : 'Press Space') + ' to sleep until morning', 3.5);
    return;
  }
  if (dig) { setIcon('shovel', 'busy'); return; }
  if (target && target.kind === 'stump' && !swing.on) {
    const has = !!L.equipped(kit, 'shovel'); setIcon('shovel', has ? 'ready' : 'idle');
    if (has) tellOnce('stumpTip', 'Stumps dig up with your Shovelboard. ' + (touchy ? 'Tap' : 'Press Space') + ' and stay put', 3.5);
    return;
  }
  if (target && target.kind === 'boat' && !swing.on) {
    setIcon('anchor', 'ready');
    tellOnce('boat', (touchy ? 'Tap the anchor' : 'Press Space') + ' to sail to ' + islands[actor.isl === 0 ? PEBBLE : 0].name, 3.5);
  } else {
    const k = swing.on && swingTarget ? swingTarget.kind : target && target.h ? target.kind : 'tree';
    const has = isFoe(k) || !!L.equipped(kit, toolFor(k));
    setIcon(isFoe(k) ? (L.equipped(kit, 'weapon') === 'gloves' ? 'gloves' : 'bonk') : toolFor(k) === 'pick' ? 'pick' : 'axe', (target && target.h || swing.on) && has ? 'ready' : 'idle');
    if (target && target.kind === 'rock' && !swing.on) tellOnce('rock', 'Rocks give stone. Tap to mine', 3);
  }
}

const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let rideK = 0, wakeK = 0; const CAM_WAKE = new THREE.Vector3(0, C.WAKE_CAM_UP, C.WAKE_CAM_BACK), camFocus = new THREE.Vector3(); const camOff = new THREE.Vector3(), CAM_RIDE = new THREE.Vector3(0, 13.4, 13.6); // riding pulls the camera back a little: you see more
let buildK = 0; const CAM_BUILD = new THREE.Vector3(0, C.BUILD_CAM_UP, C.BUILD_CAM_BACK), camBuild = new THREE.Vector3(), fBuild = new THREE.Vector3();
const CAM_WALK = new THREE.Vector3(0, 11.5, 11.5), CAM_DOCK = new THREE.Vector3(0, 13, 14), CAM_SEA = new THREE.Vector3(6, 12, 15);
const camUpTo = new THREE.Vector3(0, 1, 0);
function stepCamera(dt) {
  if (voyage && voyage.cam) {
    camPos.lerp(voyage.cam.pos, Math.min(1, dt * 2.5)); camLook.lerp(voyage.cam.look, Math.min(1, dt * 2.5));
  } else if (voyage) {
    camPos.copy(boat.g.position).add(CAM_SEA); camLook.copy(boat.g.position);
  } else if (lookOpen) { // picking your look: in front of your face, your whole face in the space above the picker
    // lying on the beach: it zooms in along the close-up's own line to your face (cheek on the sand); from the
    // Menu, standing: straight in front of you. It frames your head (LOOK_FACE) to fill LOOK_FILL of the screen
    // above the picker, and looks a little past your face toward the picker, so your face sits centred above it.
    const hp = new THREE.Vector3(), hq = new THREE.Quaternion(); doll.head.getWorldPosition(hp); doll.head.getWorldQuaternion(hq);
    const faceDir = new THREE.Vector3(0, 0, 1).applyQuaternion(hq), headUp = new THREE.Vector3(0, 1, 0).applyQuaternion(hq);
    // lying down, cheek on the sand: the camera comes down beside your face, a little above it, and rolls part of
    // the way with your head so your face reads (camUp); standing: straight in front of you
    const d = (lookFrom === 'wake' ? faceDir.clone().add(new THREE.Vector3(0, C.LOOK_CAM_ABOVE, 0)) : new THREE.Vector3(Math.sin(actor.yaw), C.LOOK_CAM_UP, Math.cos(actor.yaw))).normalize();
    camUpTo.set(0, 1, 0); if (lookFrom === 'wake') camUpTo.lerp(headUp.addScaledVector(d, -headUp.dot(d)).normalize(), C.LOOK_CAM_ROLL).normalize();
    const upPerp = camUpTo.clone().addScaledVector(d, -camUpTo.dot(d)).normalize();
    const vh = window.innerHeight || 1, top = lookEl.getBoundingClientRect().top;
    const cover = top > 0 ? Math.min(0.75, Math.max(0, 1 - top / vh)) : 0; // how much of the screen the picker covers
    const tanH = Math.tan(camera.fov * Math.PI / 360), free = 1 - cover;
    const dist = Math.max(C.LOOK_FACE / (C.LOOK_FILL * free * 2 * tanH), C.LOOK_FACE / (C.LOOK_FILL * 2 * tanH * camera.aspect));
    const face = hp.clone().addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(hq), -0.04); // between the eyes and the mouth
    camPos.lerp(face.clone().addScaledVector(d, dist), Math.min(1, dt * 4));
    camLook.lerp(face.clone().addScaledVector(upPerp, -cover * dist * tanH), Math.min(1, dt * 4));
  } else {
    rideK += ((actor.mode === 'ride' ? 1 : 0) - rideK) * Math.min(1, dt * 2);
    // facedown on the beach: close and low on your head (so the bird pecking it shows), easing back once you're up
    wakeK += ((intro.step === 'wake' && upT < W.camOutAt ? 1 : 0) - wakeK) * Math.min(1, dt * C.WAKE_CAM_EASE);
    // building: pulled back over the marker, as far as you've zoomed it (build.zoom), and wherever you've dragged it
    buildK += ((build.on && actor.mode === 'walk' ? 1 : 0) - buildK) * Math.min(1, dt * 3);
    camOff.copy(CAM_WALK).lerp(CAM_RIDE, rideK).lerp(CAM_WAKE, wakeK).lerp(camBuild.copy(CAM_BUILD).multiplyScalar(build.zoom), buildK);
    camFocus.set(Math.sin(actor.yaw) * C.WAKE_CAM_AHEAD * wakeK, 0, Math.cos(actor.yaw) * C.WAKE_CAM_AHEAD * wakeK).add(actor.pos);
    if (buildK > 0.001) camFocus.lerp(fBuild.set(build.focus.x, actor.pos.y, build.focus.z), buildK);
    camPos.lerp(camFocus.clone().add(camOff), Math.min(1, dt * 5));
    camLook.lerp(camFocus.clone().add(new THREE.Vector3(0, 0.6 - 0.35 * wakeK, 0)), Math.min(1, dt * 6));
  }
  camera.position.copy(camPos);
  if (!lookOpen) camUpTo.set(0, 1, 0);
  camera.up.lerp(camUpTo, Math.min(1, dt * 4)).normalize(); // level again once you're done picking
  const amp = (reduced ? 0.06 : 0.28) * shake * shake;
  camera.position.x += (Math.random() - 0.5) * amp; camera.position.y += (Math.random() - 0.5) * amp; camera.position.z += (Math.random() - 0.5) * amp;
  camera.lookAt(camLook);
  shake = Math.max(0, shake - dt * 2.6);
  sun.position.copy(camLook).addScaledVector(lightNow, 30); sun.target.position.copy(camLook);
  sea.position.set(camLook.x, 0, camLook.z); cloudG.position.set(camLook.x, 0, camLook.z);
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 58 : 45; // phones held upright see a bit more
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

/* ---------------- the castaway opening (toy 11) ----------------
   A new island starts with you facedown on the beach, washed up from the cruise. Tap to wake. Your first
   guide (a random castaway: only John Owliver so far) flutters down and says hello in speech bubbles (tap to
   go on). Their first job: chop down a tree. When it falls they fly over and hand you the phone, then settle
   by the workbench, where you can walk up and tap them to chat. Until then the phone and Horseshoes stay
   hidden, and your unicorn waits to say hi. Saves from before this toy already have the phone. */
function makeOwl(r) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const O = { body: 0xb88866, rim: 0x8f6248, mouth: 0x7a3340, belly: 0xf8e6c8, face: 0xfdf1de, beak: 0xf5a944, glasses: 0x4a3328, tie: 0xe2454f, eye: 0xffffff, pupil: 0x2b2238 };
  const sph = (d = 16) => new THREE.SphereGeometry(1, d, Math.round(d * 0.75));
  // a part: shape, colour, position (in body radii), turn, size (in body radii), ink line
  const part = (to, geo, c, at, rot, sc, line) => {
    const m = mesh(geo, c, line ? { line } : { cast: false });
    m.position.set(at[0] * r, at[1] * r, at[2] * r); if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (sc) m.scale.set(sc[0] * r, sc[1] * r, sc[2] * r); to.add(m); return m;
  };
  const egg = (to, c, at, radii, d, line) => part(to, sph(d), c, at, null, radii, line);
  const front = (e, x, y) => e.at[2] + e.radii[2] * Math.sqrt(Math.max(0, 1 - ((x - e.at[0]) / e.radii[0]) ** 2 - ((y - e.at[1]) / e.radii[1]) ** 2));
  // the body: a short round egg, a cream belly, rows of feather scallops
  const torso = { at: [0, 0.94, 0], radii: [0.96, 0.96, 0.86] }, belly = { at: [0, 0.74, 0.2], radii: [0.7, 0.72, 0.73] };
  egg(body, O.body, torso.at, torso.radii, 22, 0.045); egg(body, O.belly, belly.at, belly.radii, 20);
  [[0.98, [-0.2, 0.2]], [0.76, [-0.34, 0, 0.34]], [0.54, [-0.2, 0.2]]].forEach(([y, xs]) => xs.forEach(x => {
    const m = mesh(new THREE.TorusGeometry(r * 0.085, r * 0.024, 6, 12, Math.PI), O.body, { cast: false });
    m.position.set(x * r, y * r, front(belly, x, y - 0.04) * r); m.rotation.z = Math.PI; body.add(m);
  }));
  // feet: three toes each
  [-1, 1].forEach(side => [-1, 0, 1].forEach(fan => {
    const turn = side * 0.12 + fan * 0.42, reach = fan === 0 ? 0.3 : 0.25, hx = side * 0.34, hz = 0.7;
    part(body, sph(10), O.beak, [hx + Math.sin(turn) * reach * 0.5, 0.06, hz + Math.cos(turn) * reach * 0.5], [0, turn, 0], [0.075, 0.07, reach * 0.62]);
    egg(body, O.beak, [hx + Math.sin(turn) * reach, 0.03, hz + Math.cos(turn) * reach], [0.07, 0.075, 0.07], 8);
  }));
  // his red bow tie under his face
  const tieY = 1.2, tieZ = front(torso, 0, tieY) + 0.1;
  [-1, 1].forEach(side => part(body, new THREE.ConeGeometry(0.19, 0.34, 12), O.tie, [side * 0.2, tieY, tieZ - 0.03], [0, side * 0.3, side * Math.PI / 2], [1, 1, 0.6], 0.08));
  egg(body, O.tie, [0, tieY, tieZ], [0.1, 0.1, 0.08], 10);
  // the head: big and round, nearly all face, on its own so it can nod
  const head = new THREE.Group(); head.position.y = r * 2.02; body.add(head);
  egg(head, O.body, [0, 0, 0], [1.08, 0.98, 1.0], 22, 0.04);
  const eyeX = 0.37, eyeY = 0.04, disc = { at: [0.38, -0.04, 0.72], radii: [0.64, 0.66, 0.36] };
  [-1, 1].forEach(side => {
    const x = side * eyeX;
    egg(head, O.rim, [side * 0.4, -0.04, 0.6], [0.72, 0.76, 0.42], 22);
    const face = { at: [side * disc.at[0], disc.at[1], disc.at[2]], radii: disc.radii };
    egg(head, O.face, face.at, face.radii, 22);
    const ez = front(face, x, eyeY), px = x - side * 0.03;
    egg(head, O.eye, [x, eyeY, ez - 0.03], [0.25, 0.25, 0.08], 14);
    egg(head, O.pupil, [px, eyeY, ez + 0.02], [0.16, 0.16, 0.06], 12);
    egg(head, O.eye, [px + 0.06, eyeY + 0.07, ez + 0.065], [0.05, 0.05, 0.02], 6);
    // round glasses and an arm back to the side of his head
    const gz = ez + 0.09;
    part(head, new THREE.TorusGeometry(0.3, 0.04, 6, 24), O.glasses, [x, eyeY, gz], null, [1, 1, 1]);
    const from = new THREE.Vector3(x + side * 0.3, eyeY, gz), to = new THREE.Vector3(side * 1.07, eyeY + 0.08, -0.05);
    const arm = mesh(new THREE.CylinderGeometry(r * 0.028, r * 0.028, r * from.distanceTo(to), 5), O.glasses, { cast: false });
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    arm.position.copy(from.clone().add(to).multiplyScalar(0.5 * r)); head.add(arm);
    // ear tufts
    part(head, sph(12), O.rim, [side * 0.72, 0.84, 0], [0, 0, -side * 0.6], [0.22, 0.34, 0.16], 0.1);
  });
  const gz0 = front(disc, eyeX, eyeY) + 0.09;
  part(head, new THREE.TorusGeometry(0.07, 0.032, 6, 10, Math.PI), O.glasses, [0, eyeY + 0.02, gz0], null, [1, 1, 1]);
  // the beak: two halves hinged at his face; the bottom one drops as he talks
  const beakY = -0.28, slope = 2.09, hinge = new THREE.Vector3(0, beakY, front(disc, 0, beakY) - 0.04).multiplyScalar(r);
  const along = (m, up = 0) => [0, m * Math.cos(slope) + up * Math.sin(slope), m * Math.sin(slope) - up * Math.cos(slope)];
  const bill = new THREE.Group(), jaw = new THREE.Group(); bill.position.copy(hinge); jaw.position.copy(hinge); jaw.position.y -= r * 0.035; head.add(bill, jaw);
  part(bill, new THREE.ConeGeometry(0.2, 0.5, 12), O.beak, along(0.25), [slope, 0, 0], [1, 1, 1], 0.08);
  part(jaw, new THREE.ConeGeometry(0.155, 0.38, 10), O.beak, along(0.19), [slope, 0, 0], [1, 1, 1]);
  part(jaw, sph(8), O.mouth, along(0.155, 0.035), [slope, 0, 0], [0.105, 0.13, 0.09]);
  // wings folded at his sides, each turning at the shoulder
  const wings = [-1, 1].map(side => {
    const pv = new THREE.Group(); pv.position.set(side * r * 0.8, r * 1.42, 0); body.add(pv);
    part(pv, sph(14), O.rim, [side * 0.14, -0.56, -0.02], [0, 0, side * 0.14], [0.2, 0.66, 0.5], 0.06);
    return { pv, side };
  });
  return { root, body, head, bill, jaw, wings, r };
}
// toy 15: Emperor Payne Gwenn, an emperor penguin, built from toon shapes like the owl: an egg that waddles.
// Storybook royalty (a playing-card king, no real country): a gold crown a size too small, a red velvet cape
// with white spotted fur trim, a scepter he leans on like a walking stick, and his gold neck patch worn as a
// collar. Heavy lids: he can't be bothered. Same parts as the owl (body, head, bill, jaw, wings) so the shared
// brain can nod his head and move his beak; `feet` lets the waddle gait swing them.
const capeMat = new THREE.MeshToonMaterial({ color: 0xc8324a, gradientMap: grad, side: THREE.DoubleSide });
function makePenguin(r) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const O = { back: 0x3b3f5e, belly: 0xfdf6ee, gold: 0xf2b93b, gold2: 0xffd96a, beak: 0x2f2b3e, stripe: 0xff9478, eye: 0xffffff, pupil: 0x2b2238, feet: 0x5b4a6b, fur: 0xfffaf2, spot: 0x2b2238, gem: 0xe2454f, mouth: 0x7a3340 };
  const sph = (d = 16) => new THREE.SphereGeometry(1, d, Math.round(d * 0.75));
  const part = (to, geo, c, at, rot, sc, line, mat) => {
    const m = mesh(geo, c, mat ? { mat, cast: false } : line ? { line } : { cast: false });
    m.position.set(at[0] * r, at[1] * r, at[2] * r); if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (sc) m.scale.set(sc[0] * r, sc[1] * r, sc[2] * r); to.add(m); return m;
  };
  const egg = (to, c, at, radii, d, line) => part(to, sph(d), c, at, null, radii, line);
  const front = (e, x, y) => e.at[2] + e.radii[2] * Math.sqrt(Math.max(0, 1 - ((x - e.at[0]) / e.radii[0]) ** 2 - ((y - e.at[1]) / e.radii[1]) ** 2));
  // the body: a tall egg, dark back, a big white front
  const torso = { at: [0, 1.25, 0], radii: [0.84, 1.22, 0.78] }, belly = { at: [0, 1.1, 0.22], radii: [0.66, 1.02, 0.62] };
  egg(body, O.back, torso.at, torso.radii, 22, 0.045); egg(body, O.belly, belly.at, belly.radii, 20);
  // feet: flat paddles that the waddle swings
  const feet = [-1, 1].map(side => {
    const g = new THREE.Group(); g.position.set(side * 0.3 * r, 0, 0.32 * r); body.add(g);
    part(g, sph(10), O.feet, [0, 0.06, 0.08], null, [0.2, 0.08, 0.3], 0.08);
    return { g, side };
  });
  // the cape: half a cone of red velvet round his back, with white spotted fur at the shoulders and the hem
  const cape = part(body, new THREE.CylinderGeometry(0.74, 1.06, 1.75, 22, 1, true, Math.PI * 0.42, Math.PI * 1.16), 0xc8324a, [0, 1.12, -0.04], null, [1, 1, 1], 0, capeMat);
  const trim = (rad, tube, y, n) => {
    const t = part(body, new THREE.TorusGeometry(rad, tube, 8, 24, Math.PI * 1.16), O.fur, [0, y, -0.04], [-Math.PI / 2, 0, -Math.PI * 0.08], [1, 1, 1], 0.06);
    for (let i = 0; i < n; i++) { // the little black spots on the fur
      const a = Math.PI * (0.92 + 0.95 * i / (n - 1)), ra = rad + tube * 0.75;
      egg(body, O.spot, [Math.cos(a) * ra, y + tube * 0.4, -0.04 + Math.sin(a) * ra], [0.045, 0.06, 0.045], 6);
    }
    return t;
  };
  trim(0.76, 0.12, 2.0, 5); trim(1.06, 0.08, 0.26, 7);
  // the gold collar (his real neck patch) with a red gem at the front
  part(body, new THREE.TorusGeometry(0.52, 0.11, 8, 24), O.gold, [0, 2.06, 0.03], [Math.PI / 2 + 0.12, 0, 0], [1, 1, 1], 0.06);
  egg(body, O.gem, [0, 1.98, front(torso, 0, 1.98) + 0.07], [0.09, 0.09, 0.07], 10);
  // flippers, each turning at the shoulder
  const wings = [-1, 1].map(side => {
    const pv = new THREE.Group(); pv.position.set(side * r * 0.76, r * 1.8, 0.02 * r); body.add(pv);
    part(pv, sph(14), O.back, [side * 0.12, -0.56, 0], [0, 0, side * 0.22], [0.12, 0.62, 0.32], 0.06);
    return { pv, side };
  });
  // his scepter, planted on the ground like a walking stick by his right flipper
  const sc = new THREE.Group(); sc.position.set(-1.0 * r, 0, 0.32 * r); sc.rotation.z = -0.08; body.add(sc);
  part(sc, new THREE.CylinderGeometry(0.045, 0.055, 2.0, 8), O.gold, [0, 1.0, 0], null, [1, 1, 1], 0.08);
  egg(sc, O.gold2, [0, 2.08, 0], [0.16, 0.16, 0.16], 12, 0.08); egg(sc, O.gem, [0, 2.22, 0], [0.07, 0.09, 0.07], 8);
  // the head: round, on its own so it can nod
  const head = new THREE.Group(); head.position.y = r * 2.62; body.add(head);
  const skull = { at: [0, 0, 0], radii: [0.62, 0.58, 0.6] };
  egg(head, O.back, skull.at, skull.radii, 20, 0.045);
  // gold ear patches
  [-1, 1].forEach(side => part(head, sph(12), O.gold, [side * 0.5, -0.16, 0.1], [0, 0, side * 0.5], [0.16, 0.28, 0.16]));
  // eyes under heavy lids: he can't be bothered
  [-1, 1].forEach(side => {
    const x = side * 0.24, y = 0.07, ez = front(skull, x, y);
    egg(head, O.eye, [x, y, ez - 0.04], [0.15, 0.15, 0.07], 12);
    egg(head, O.pupil, [x - side * 0.02, y - 0.03, ez], [0.085, 0.085, 0.05], 10);
    const lid = mesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), O.back, { cast: false });
    lid.position.set(x * r, (y - 0.005) * r, (ez - 0.035) * r); lid.scale.set(0.17 * r, 0.17 * r, 0.09 * r); lid.rotation.x = 0.32; head.add(lid);
    // a flat, unimpressed brow
    part(head, new THREE.BoxGeometry(0.22, 0.04, 0.05), O.pupil, [x, y + 0.17, ez + 0.005], [0, 0, side * -0.12], [1, 1, 1]);
  });
  // the beak: long and thin, the bottom half with a coral stripe; it drops as he talks
  const hinge = new THREE.Vector3(0, -0.13 * r, front(skull, 0, -0.13) * r - 0.04 * r);
  const bill = new THREE.Group(), jaw = new THREE.Group(); bill.position.copy(hinge); jaw.position.copy(hinge); jaw.position.y -= r * 0.04; head.add(bill, jaw);
  part(bill, new THREE.ConeGeometry(0.1, 0.56, 10), O.beak, [0, -0.04, 0.26], [Math.PI / 2 + 0.18, 0, 0], [1, 1, 1], 0.08);
  part(jaw, new THREE.ConeGeometry(0.08, 0.44, 10), O.stripe, [0, -0.06, 0.2], [Math.PI / 2 + 0.3, 0, 0], [1, 1, 1], 0.08);
  part(jaw, sph(8), O.mouth, [0, -0.01, 0.04], null, [0.07, 0.05, 0.07]);
  // the crown: a size too small, perched at a tilt
  const crown = new THREE.Group(); crown.position.set(0.06 * r, 0.5 * r, -0.02 * r); crown.rotation.set(-0.1, 0, -0.22); head.add(crown);
  part(crown, new THREE.CylinderGeometry(0.2, 0.18, 0.13, 14), O.gold, [0, 0, 0], null, [1, 1, 1], 0.08);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.3;
    part(crown, new THREE.ConeGeometry(0.05, 0.14, 6), O.gold, [Math.sin(a) * 0.18, 0.12, Math.cos(a) * 0.18], null, [1, 1, 1]);
    egg(crown, O.gold2, [Math.sin(a) * 0.18, 0.2, Math.cos(a) * 0.18], [0.03, 0.03, 0.03], 6);
  }
  egg(crown, O.gem, [0, 0.01, 0.19], [0.04, 0.04, 0.025], 8);
  return { root, body, head, bill, jaw, wings, feet, cape, crown, r };
}

/* ---------------- toy 15: castaways share one brain ----------------
   Every castaway (your guide John Owliver included) is a data entry in L.CASTAWAYS plus a body builder here
   (BODIES). The brain is shared: placeNpc puts one somewhere, npcGo walks it there along a tile path at its
   body's speed (or flies, if its body flies and the trip is long), npcFly flies it, and stepNpc moves and
   animates every one. The brain only says "moving at this speed"; the body's gait (L.GAITS: hop, waddle, walk,
   fly) decides what that looks like. A new castaway is one data entry, and a builder only if it's a new kind
   of body. */
const BODIES = { owl: makeOwl, penguin: makePenguin };
function makeNpc(id) {
  const def = L.CASTAWAYS[id];
  return { id, def, B: def.body, look: null, on: false, isl: 0, pos: new THREE.Vector3(), yaw: 0, fly: null, walk: null, slide: null, sit: null,
    speaking: false, spoken: 0, t: Math.random() * 6, talkT: 0, flap: 0, squash: 0, idleI: 0, home: null, gait: 0, moving: 0, mark: null, life: null };
}
const npcs = [];
const npcOf = id => npcs.find(n => n.id === id);
function addNpc(id) { let n = npcOf(id); if (!n) { n = makeNpc(id); npcs.push(n); } return n; }
const OWL_R = L.GUIDES.owliver.body.r;
const intro = { step: 'done', guide: 'owliver', phone: true };
const gd = addNpc('owliver'); // your guide in the world
let wakeHinted = false, wakeT = -1, upT = -1, introT = 0, jobFelled = false, wakeSpot = null;
const talkEl = $('talk'), talkN = $('talkn'), talkTx = $('talkt'), jobEl = $('job');
// tap the bubble itself to finish the line, then again for the next (or for what they're handing you)
talkEl.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.init(); nextTalk(); });
let talk = null; // { lines, i, shown, end, gift, give, who }
const talkOn = () => !!talk;
const hasPhone = () => intro.phone || intro.step === 'done';
const introBusy = () => intro.step === 'wake' || intro.step === 'meet' || talkOn(); // you can't walk yet
const guideData = () => L.GUIDES[intro.guide] || L.GUIDES.owliver;
const gline = s => L.castLine(s, { touch: touchy, dir: castDir });
function guideGround(x, z) { const y = L.heightAt(home().g, x, z); return y === null ? L.HEIGHT.grass : y; }
function ensureLook(n) {
  if (n.look) return;
  n.look = BODIES[n.B.kind](n.B.r); scene.add(n.look.root); n.look.root.visible = false;
}
function ensureGuide() { ensureLook(gd); }
// the sand tile nearest your start that isn't by the dock: where you wash up
function findWakeSpot() { const g = home().g, k = L.wakeSpot(g, home().onFoot); return L.center(g, k.c, k.r); } // the island's layout keeps the ground round it open
// where the guide waits once the opening is over: open grass beside the workbench
function findGuideHome() {
  const g = home().g, s = g.marks['@'][0];
  for (const [dc, dr] of [[-2, 0], [-2, 1], [-3, 0], [-2, -1], [-1, 1], [2, 1], [-3, 1], [0, 2]]) {
    const c = s.c + dc, r = s.r + dr;
    if (L.groundOf(g, c, r) === 'grass' && L.walkTile(g, c, r) && !placedAt(0, c, r)) return L.center(g, c, r);
  }
  return L.center(g, s.c - 1, s.r + 1);
}
function placeNpc(n, x, z, yaw) {
  ensureLook(n); n.on = true; n.isl = 0; n.fly = null; n.walk = null; n.slide = null; n.sit = null;
  n.pos.set(x, guideGround(x, z), z); if (yaw !== undefined) n.yaw = yaw;
  n.look.root.visible = actor.isl === 0;
}
function placeGuide(x, z, yaw) { placeNpc(gd, x, z, yaw); }
// fly from wherever they are (or from off screen) to land at (x, z)
function npcFly(n, x, z, cb, fromSky) {
  ensureLook(n);
  const to = new THREE.Vector3(x, guideGround(x, z), z);
  const from = fromSky || !n.on ? new THREE.Vector3(x - 9, to.y + 7, z + 3) : n.pos.clone();
  n.on = true; n.walk = null; n.sit = null; n.look.root.visible = actor.isl === 0;
  const dist = from.distanceTo(to);
  n.fly = { from, to, t: 0, dur: Math.max(0.9, Math.min(2.4, dist / 7)), cb };
  n.pos.copy(from); n.yaw = Math.atan2(to.x - from.x, to.z - from.z);
  Sfx.whoosh();
}
// the tile path from where they stand to (x, z), as points to walk through (null if there's no way on foot)
function groundRoute(g, from, x, z) {
  const a = L.cellAt(g, from.x, from.z), b = L.cellAt(g, x, z);
  if (a.c === b.c && a.r === b.r) return [{ x, z }];
  const p = L.path(g, a, b); if (!p) return null;
  const pts = p.slice(1, -1).map(k => L.center(g, k.c, k.r)); pts.push({ x, z }); return pts;
}
// go to (x, z): walk (hop, waddle...) along the ground, or fly if they can and it's far or there's no way on foot
function npcGo(n, x, z, cb) {
  ensureLook(n); n.walk = null; n.sit = null;
  const d = Math.hypot(x - n.pos.x, z - n.pos.z);
  if (!n.on || (n.B.fly && d > n.B.flyAt)) {
    if (n.B.fly) return npcFly(n, x, z, cb, !n.on);
    placeNpc(n, x, z); if (cb) cb(); return;
  }
  const pts = d < 0.05 ? [] : groundRoute(home().g, n.pos, x, z);
  if (!pts) { if (n.B.fly) return npcFly(n, x, z, cb); placeNpc(n, x, z); if (cb) cb(); return; }
  if (!pts.length) { if (cb) cb(); return; }
  n.walk = { pts, i: 0, cb };
}
function flyGuide(x, z, cb, fromSky) { if (fromSky) npcFly(gd, x, z, cb, true); else npcGo(gd, x, z, cb); }
const npcBusy = n => !!(n.fly || n.walk || n.slide);
// a spot near you where the guide can land with their face to the camera: north of you (up the screen),
// northwest or northeast first, then straight north, then left or right, never in front of you
function besideYou() {
  const g = home().g, k0 = L.cellAt(g, actor.pos.x, actor.pos.z), side = home().onFoot(k0.c, k0.r);
  const dirs = [[-1, -1], [1, -1], [0, -1], [-1, -0.4], [1, -0.4], [-1, 0], [1, 0]]; // x, z (minus z is north)
  for (const rr of [2.4, 3.0, 3.6]) for (const [dx, dz] of dirs) {
    const d = Math.hypot(dx, dz), x = actor.pos.x + dx / d * rr, z = actor.pos.z + dz / d * rr, k = L.cellAt(g, x, z);
    if (L.canStand(g, x, z, 0.3) && home().onFoot(k.c, k.r) === side) return { x, z };
  }
  return { x: actor.pos.x - 1.6, z: actor.pos.z - 1.6 };
}
// you and whoever you're talking to turn to face each other, all the way (toy 16, Brandon: walk up behind someone
// and they turn round to look at you; walking round them without talking still shows their back). Someone sitting
// (the Emperor on his throne) stays put. The opening still lands Owliver north of you, so he faces the camera there.
// Both of you also "cheat to camera" (Brandon, Dec 19), as stage actors do: face each other, but turned part of the way
// toward the camera (yaw 0 faces it) so faces still read when you stand side by side. Only at the start of a talk:
// once you walk, your facing follows the stick again, and castaways go back to their own moves.
const CHEAT = 0.3, CHEAT_MAX = 0.6;
function cheatCam(yaw) { const d = Math.atan2(Math.sin(-yaw), Math.cos(-yaw)); return yaw + Math.sign(d) * Math.min(Math.abs(d) * CHEAT, CHEAT_MAX); }
function faceEachOther(n = gd) {
  const toYou = Math.atan2(actor.pos.x - n.pos.x, actor.pos.z - n.pos.z);
  if (!n.sit) n.yaw = cheatCam(toYou);
  actor.yaw = cheatCam(Math.atan2(n.pos.x - actor.pos.x, n.pos.z - actor.pos.z));
}
// ---- speech bubbles: short lines that type themselves; tap to finish a line, tap again for the next ----
// opts.gift: the line that hands you the phone; opts.give: { line, item, to } a tool handed over on a line.
// A hand-over waits until its line has typed out: the speaker tosses it to you, the New item card shows it,
// and the talk carries on when you close the card.
function startTalk(lines, opts = {}) {
  const who = opts.who || gd;
  const hand = [];
  if (opts.gift !== undefined) hand.push({ line: opts.gift, id: 'phone', to: 'phone' });
  [].concat(opts.give || []).forEach(gv => hand.push({ line: gv.line, id: gv.item, to: gv.to }));
  talk = { lines: lines.map(gline), i: 0, shown: 0, end: opts.end || null, hand, wait: false, blip: 0, who, points: opts.points || null };
  talkN.textContent = who.def.name; talkEl.classList.remove('hide', 'ready'); bumpEl(talkEl);
  talkTx.textContent = ''; joyEnd({ pointerId: joy.id }); hideHint();
  (Sfx[who.B.voice] || Sfx.hoot)();
}
const handHere = () => talk && talk.hand.find(h => h.line === talk.i && !h.done); // one at a time, in order
function nextTalk() {
  if (!talk || talk.wait) return;
  if (talk.full) { Sfx.nope(); shakeEl(barEl); return; } // not until you've made room
  const line = talk.lines[talk.i];
  if (talk.shown < line.length) { talk.shown = line.length; talkTx.textContent = line; return; }
  if (handHere()) { startHandOver(handHere()); return; }
  talk.i++; talk.shown = 0; Sfx.pop(3);
  if (talk.i >= talk.lines.length) { const end = talk.end; talk.who.speaking = false; talk = null; talkEl.classList.add('hide'); if (end) end(); return; }
  talkTx.textContent = ''; talkEl.classList.remove('ready'); bumpEl(talkEl);
}
let talkBox = '';
function stepTalk(dt) {
  npcs.forEach(n => { if (!talk || talk.who !== n) n.speaking = false; });
  if (!talk) return;
  const line = talk.lines[talk.i], who = talk.who;
  if (talk.full) { stepPockets(); who.speaking = false; talkEl.classList.remove('ready'); }
  else if (talk.shown < line.length) {
    const was = Math.floor(talk.shown); talk.shown = Math.min(line.length, talk.shown + dt * 42);
    const n = Math.floor(talk.shown); if (n !== was) { talkTx.textContent = line.slice(0, n); if ((talk.blip += n - was) >= 4) { talk.blip = 0; Sfx.blip(); } }
  }
  who.speaking = talk.shown < line.length;
  talkEl.classList.toggle('ready', !who.speaking && !talk.wait && !talk.full);
  // over their head, kept clear of the buttons at the top and the bar at the bottom
  const head = who.on && who.look.root.visible ? new THREE.Vector3(who.pos.x, who.look.root.position.y + who.B.r * who.B.talkY, who.pos.z) : new THREE.Vector3(actor.pos.x, actor.pos.y + 2.2, actor.pos.z);
  const [hx, hy] = screenOf(head);
  const w = talkEl.offsetWidth || 260, h = talkEl.offsetHeight || 90;
  let top = 12; ['.hud', '#hsp', '#phoneb', '#menub', '#gearb', '#job', '#hint'].forEach(q => { const el = document.querySelector(q); if (!el || el.classList.contains('hide') || el.classList.contains('off')) return; const rc = el.getBoundingClientRect(); if (rc.height > 0) top = Math.max(top, rc.bottom + 22); });
  let bot = innerHeight - 12; ['#bar', '#hearts', '#act'].forEach(q => { const el = document.querySelector(q); if (!el || el.classList.contains('hide')) return; const rc = el.getBoundingClientRect(); if (rc.height > 0) bot = Math.min(bot, rc.top - 18); });
  const left = Math.max(10, Math.min(innerWidth - w - 10, hx - w / 2));
  const y = Math.max(top, Math.min(bot - h, hy - h - 16));
  const tail = Math.max(22, Math.min(w - 22, hx - left));
  const key = Math.round(left) + ',' + Math.round(y) + ',' + Math.round(tail);
  if (key !== talkBox) { talkBox = key; talkEl.style.left = Math.round(left) + 'px'; talkEl.style.top = Math.round(y) + 'px'; talkEl.style.setProperty('--tx', Math.round(tail) + 'px'); }
}
// ---- the steps ----
function givePhone() {
  if (intro.phone) return;
  intro.phone = true; hudKey = ''; stepHud(); bumpEl(phoneB); Sfx.phone(); buzz([10, 40, 10]);
  showPhoneDot();
}
const owned = id => L.countOf(bar, id) > 0 || L.countOf(kit.gear, id) > 0;
// a tool someone hands you: into your quick bar (you put it on yourself), or straight into its gear slot,
// never over a better one. Nothing if you have it already (a reload part way through the opening).
// Will it fit? The phone does, and so does a tool whose gear slot is empty; anything else needs room in your bar.
// Every hand-over asks this first (startHandOver), so nobody ever hands you something that falls on the floor.
function roomFor(id, to) {
  if (to === 'phone' || owned(id)) return true;
  const slot = L.ITEMS[id] && L.ITEMS[id].gear;
  if (to === 'gear' && slot && !L.equipped(kit, slot)) return true;
  return L.addTo(L.cloneSlots(bar), id, 1) === 0;
}
function giveItem(id, to) {
  if (owned(id)) return;
  const slot = L.ITEMS[id] && L.ITEMS[id].gear;
  if (to === 'gear' && slot && !L.equipped(kit, slot)) { L.giveTool(kit, id); showTool(); bumpGear(); }
  else { if (L.addTo(bar, id, 1)) return; renderBar(); bar.forEach((q, k) => { if (q && q.id === id) bumpWhere('bar', k); }); } // a slot already taken: into your bar
  hudKey = ''; log('intro.item', { id, to });
}
// the New item card (src/view/itemCard.ts), reused for anything you're handed or find for the first time
const card = createItemCard(document, data.tutorial.card);
const PHONE_SVG = $('phoneb').querySelector('svg').outerHTML;
function showCard(id, then) {
  const ph = id === 'phone';
  card.show({ icon: ph ? PHONE_SVG : itemSvg(id), name: ph ? data.tutorial.phone.name : L.nameOf(id), about: ph ? data.tutorial.phone.about : (L.ITEMS[id] && L.ITEMS[id].about) }, then);
  Sfx.ding(); buzz([10, 40, 10]); log('card.show', { id });
}
// Your bar's full: the hand-over waits. They say their `full` line (the bubble stays on it, taps don't move it
// on), the pointer shows you how to drop something, and once there's room they carry on with the hand-over.
function pocketsFull(h) {
  if (talk.full === h) return;
  const say = (talk.who.def.full || L.GUIDES.owliver.full || ['Your pockets are full. Make some room first.'])[0];
  talk.full = h; talk.shown = 1e9; talkTx.textContent = say; bumpEl(talkEl); shakeEl(barEl);
  (Sfx[talk.who.B.voice] || Sfx.hoot)(); Sfx.nope(); buzz(10); log('talk.full', { id: h.id });
}
function stepPockets() {
  const h = talk && talk.full; if (!h) return;
  if (!roomFor(h.id, h.to)) return;
  talk.full = null; talk.shown = talk.lines[talk.i].length; talkTx.textContent = talk.lines[talk.i];
  startHandOver(h);
}
// The speaker tosses it to you in a little arc, then it's yours and the card shows it. The talk waits.
const handOvers = [];
function handMesh(id) {
  const g = new THREE.Group();
  if (id === 'pick') { const o = icePick(0.0105); o.position.y = 0.05; g.add(o); } // the very same ice pick, just held up to see
  else if (TOOL_HEADS[id]) { // the same head as its icon and the one in your hand, a bit bigger so it reads in the air
    const h = mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.75, 6), P.trunk, { line: 0.15 }); g.add(h);
    const hd = toolHead(id, 0.0095); hd.position.y = 0.3; g.add(hd);
  } else if (id === 'shovel') { const o = shovelModel(); o.position.z = -0.8; const w = new THREE.Group(); w.add(o); w.rotation.x = Math.PI / 2; g.add(w); }
  else if (LOOKS[id]) { const o = makeLook(id); o.scale.setScalar(0.45); o.position.y = -0.3; g.add(o); } // something to put up, shrunk
  else { const b = mesh(new THREE.BoxGeometry(0.22, 0.36, 0.06), P.phoneCase, { flat: true, line: 0.1 }); g.add(b); }
  return g;
}
function startHandOver(h) {
  if (!talk || talk.wait) return;
  if (!roomFor(h.id, h.to)) { pocketsFull(h); return; }
  talk.full = null;
  talk.wait = true; h.done = true;
  const who = talk.who, from = new THREE.Vector3(who.pos.x, who.pos.y + who.B.r * 2.2, who.pos.z);
  const m = handMesh(h.id); m.position.copy(from); scene.add(m); Sfx.whoosh();
  handOvers.push({ m, from, t: 0, dur: C.HAND_TIME, done: () => {
    scene.remove(m);
    if (h.to === 'phone') givePhone(); else giveItem(h.id, h.to);
    showCard(h.id, () => { if (!talk) return; talk.wait = false; nextTalk(); });
  } });
}
function stepHandOvers(dt) {
  for (let i = handOvers.length - 1; i >= 0; i--) {
    const k = handOvers[i]; k.t += dt; const u = Math.min(1, k.t / k.dur);
    const to = new THREE.Vector3(actor.pos.x, actor.pos.y + 1.1, actor.pos.z);
    k.m.position.lerpVectors(k.from, to, u); k.m.position.y += Math.sin(u * Math.PI) * 1.1; // a little arc
    k.m.rotation.z = u * Math.PI * 2.5; k.m.rotation.y = u * 1.5; k.m.scale.setScalar(1 - 0.4 * u);
    if (u >= 1) { handOvers.splice(i, 1); k.done(); }
  }
}

// ---- the tutorial pointer (src/view/coach.ts). Steps live in src/data/tutorial.ts; this finds their targets ----
const coach = createCoach(document);
let coachStep = null;
const COACH_TARGETS = {
  quickBar: () => barEl,
  gearButton: () => gearB,
  gearBar: id => { if (!gearOpen) return null; const k = bar.findIndex(q => q && q.id === id); return k >= 0 ? gbarEl.children[k] : null; },
  gearSlot: slot => gearOpen ? gslotsEl.children[L.gearIndex(slot)] && gslotsEl.children[L.gearIndex(slot)].firstElementChild : null,
  barItem: id => { const k = bar.findIndex(q => q && q.id === id); return k >= 0 ? barEl.children[k] : null; },
};
function coachEl(target) { const [k, arg] = target.split(':'); return COACH_TARGETS[k] ? COACH_TARGETS[k](arg) : null; }
function coachShow(id) { if (coachStep !== id) { coachStep = id; log('tutorial.step', { id }); } }
function coachOff() { coachStep = null; coach.hide(); }
// the step a talk line points at (a castaway's `points`): the pointer lands on what they're talking about
function talkPoint() { return talk && !talk.wait && talk.points ? talk.points.find(p => p.line === talk.i) : null; }
// every frame: point at the step's target while it's on screen, else hide until it is
function stepCoach() {
  const tp = talkPoint(), id = talk && talk.full ? 'makeRoom' : tp ? tp.step : talkOn() ? null : coachStep;
  const st = id && data.tutorial.steps[id], el = st && coachEl(st.target);
  const shown = el && !el.closest('.hide') && !card.on;
  if (shown) coach.point(el, st.text, st.from); else if (coach.on) coach.hide();
  if (coach.on) coach.follow();
}
// bare: a brand new island (no gear saved), where you wash up with nothing at all and your guide gives you your
// first tool (Brandon, Dec 20). A save that already holds gear keeps it.
function startWake(bare) {
  intro.step = 'wake'; wakeT = 0; upT = -1; introT = 0; wakeHinted = false; wakeLook = !!bare; editHold = false; liftK = 0;
  if (bare) { const k = L.bareKit(); kit.gear.splice(0, kit.gear.length, ...k.gear); kit.wear.length = 0; Object.keys(kit.dur).forEach(id => delete kit.dur[id]); showTool(); }
  makeWakeBirds();
  wakeSpot = wakeSpot || findWakeSpot();
  standAt(0, wakeSpot.x, wakeSpot.z); actor.yaw = Math.PI / 2; placeBoat(0);
  fadeEl.style.background = '#fff6ee'; fadeEl.style.opacity = '1';
  gd.on = false; if (gd.look) gd.look.root.visible = false;
}
function wakeUp() {
  if (intro.step !== 'wake' || upT >= 0) return;
  if (wakeT < C.WAKE_LOCK) return; // still out cold: the first few seconds ignore taps
  log('intro.wake', {});
  upT = 0; hideHint(); Sfx.pop(2); buzz(8); // the birds go once your head starts to turn (data/wake.ts)
  const lids = $('lids'); lids.classList.remove('blink'); void lids.offsetWidth; lids.classList.add('blink'); // your eyes open
}
/* ---- the opening as a little film (Brandon, Dec 24): while you lie there and pick your look there are no
   controls, just letterbox bars, a lens flare off a low sun that drifts as the camera moves, and glints on the
   water. Once you're up (the get-up done), the bars slide away and the controls ease in. ---- */
const flareEl = $('flare'), FLARE = [[0, 260, 'rgba(255,236,190,.55)'], [0.32, 70, 'rgba(255,190,220,.28)'], [0.55, 34, 'rgba(190,230,255,.35)'], [1.05, 110, 'rgba(255,214,170,.16)'], [1.45, 52, 'rgba(210,190,255,.24)']];
[...flareEl.children].forEach((el, i) => { const [, d, c] = FLARE[i]; el.style.width = el.style.height = d + 'px'; el.style.background = 'radial-gradient(circle, ' + c + ' 0%, transparent 70%)'; });
let cineOn = false, cineOutT = 0, glintT = 0;
const flareAt = { x: -1, y: -1 };
const sunAt = new THREE.Vector3();
function stepCinema(dt) {
  const on = intro.step === 'wake';
  if (on !== cineOn) { cineOn = on; document.body.classList.toggle('cine', on); if (!on) { document.body.classList.add('cine-out'); cineOutT = 1.6; } }
  if (cineOutT > 0 && (cineOutT -= dt) <= 0) document.body.classList.remove('cine-out');
  document.body.classList.toggle('picking', on && lookOpen);
  if (!on) return;
  // the flare: from a low sun up and off to the north-east, clamped to the top right of the screen
  sunAt.set(actor.pos.x + 16, 10, actor.pos.z - 34).project(camera);
  const W2 = innerWidth, H2 = innerHeight;
  const sx = Math.max(W2 * 0.6, Math.min(W2 * 0.96, (sunAt.x + 1) / 2 * W2)), sy = Math.max(H2 * 0.07, Math.min(H2 * 0.3, (1 - sunAt.y) / 2 * H2));
  const cx = W2 / 2, cy = H2 * 0.55;
  // moved with transforms only (no layout, no blending), and only when the sun has moved a pixel: cheap on a phone
  if (Math.abs(sx - flareAt.x) > 0.5 || Math.abs(sy - flareAt.y) > 0.5) {
    flareAt.x = sx; flareAt.y = sy;
    [...flareEl.children].forEach((el, i) => { const [k, d] = FLARE[i]; el.style.transform = 'translate3d(' + (sx + (cx - sx) * k - d / 2).toFixed(1) + 'px,' + (sy + (cy - sy) * k - d / 2).toFixed(1) + 'px,0)'; });
  }
  // glints of sun on the water in front of you
  if (actor.isl === 0 && (glintT -= dt) <= 0) {
    glintT = 0.12 + Math.random() * 0.2;
    const x = actor.pos.x + (Math.random() - 0.5) * 18, z = actor.pos.z - 3 - Math.random() * 14;
    if (!L.groundAt(home().g, x, z)) spawn('spark', x, 0.1, z, 0, 0.35, 0, 0.5, 0xffffff);
  }
}
function meetGuide() {
  const p = besideYou(); faceEachOther();
  flyGuide(p.x, p.z, () => { faceEachOther(); Sfx.hoot(); startTalk(guideData().hello, { end: startGear, give: guideData().gives && guideData().gives.hello, points: guideData().points && guideData().points.hello }); }, true);
}
// the gear step: the axe he gave you is in your bar; the pointer shows you Gear, then where to drag it
let gearedT = -1;
function startGear() {
  intro.step = 'gear'; gearedT = -1;
  if (!owned('axe')) giveItem('axe', 'bar');
  if (L.equipped(kit, 'axe')) { gearedT = 0; return; }
  coachShow('gearButton');
}
function stepGear(dt) {
  if (intro.step !== 'gear') return;
  if (gearedT < 0) {
    if (L.equipped(kit, 'axe')) { gearedT = 0; coachOff(); Sfx.ding(); log('tutorial.done', { id: 'equipAxe' }); return; }
    // on the Gear page: the axe in your bar first; once you lift it, the Axe slot it goes in
    const lifting = drag && drag.on && drag.name === 'bar' && bar[drag.i] && bar[drag.i].id === 'axe';
    coachShow(!gearOpen ? 'gearButton' : lifting ? 'dropAxe' : 'pickAxe');
    return;
  }
  // put on: a moment to see it land, then the Gear page closes and your guide tells you how tools work
  gearedT += dt;
  if (gearedT < C.GEARED_WAIT || talkOn() || card.on) return;
  if (gearOpen) { closeSheet(); return; }
  if (menuOpen || actor.mode !== 'walk' || voyage) return;
  gearedT = -1e9; intro.step = 'job'; // the talk below ends in the job
  const go = () => { faceEachOther(); Sfx.hoot(); startTalk(guideData().geared || [], { end: startJob }); };
  const far = !gd.on || Math.hypot(gd.pos.x - actor.pos.x, gd.pos.z - actor.pos.z) > 3.6;
  if (far) { const p = besideYou(); flyGuide(p.x, p.z, go); } else go();
}
function startJob() {
  intro.step = 'job'; jobFelled = false; showJob(true);
  showHint(touchy ? 'Drag on the left side to walk' : 'WASD or arrows to walk', 4);
}
// the quest pill top left: the opening's first job, then whatever a castaway is asking for
let pillKey = '';
function setPill(icon, text, count) {
  const key = icon + '|' + text + '|' + count; if (key === pillKey) return; pillKey = key;
  $('jobi').innerHTML = ICONS[icon] || ITEM_SVG[icon] || ''; jobEl.querySelector('span').textContent = text; $('jobn').textContent = count;
  jobEl.classList.remove('hide'); placeJob(); bumpEl(jobEl);
  if (!hint.classList.contains('off')) placeHint();
}
// the quest pill sits just under the place and day pills, wherever they wrap to
function placeJob() { const hb = document.querySelector('.hud').getBoundingClientRect(); if (hb.height > 0) jobEl.style.top = Math.round(hb.bottom + 8) + 'px'; }
function hidePill() { pillKey = ''; jobEl.classList.add('hide'); }
function showJob(on) { if (on) { setPill('axe', 'Chop down a tree', '0/1'); $('jobn').textContent = '0/1'; } else hidePill(); }
function introEvent(ev) {
  if (intro.step !== 'job' || ev !== 'tree') return;
  jobFelled = true; $('jobn').textContent = '1/1'; bumpEl(jobEl); Sfx.ding();
}
function startReward() {
  intro.step = 'reward'; showJob(false);
  const go = () => { faceEachOther(); Sfx.hoot(); startTalk(guideData().reward, { gift: guideData().gift, give: guideData().gives && guideData().gives.reward, end: finishIntro }); };
  const far = !gd.on || Math.hypot(gd.pos.x - actor.pos.x, gd.pos.z - actor.pos.z) > 3.6;
  if (far) { const p = besideYou(); flyGuide(p.x, p.z, go); } else go();
}
function finishIntro() {
  givePhone(); intro.step = 'done'; hudKey = '';
  const off = () => {
    gd.home = findGuideHome(); flyGuide(gd.home.x, gd.home.z, () => { gd.yaw = 0; });
    uni.meetT = 0; // your unicorn comes to say hi a few seconds later
    showHint('Your Phone is top right. Tasks and Goals pay Horseshoes', 5); told.phoneHello = true;
  };
  // the crabs come up out of the surf, and he has a word about them before he flies home
  const lines = guideData().crabs, n = actor.isl === 0 ? L.CREATURE_IDS.reduce((a, id) => a + (L.CREATURES[id].spawn.afterIntro === 'surf' ? surfIn(L.CREATURES[id].kind) : 0), 0) : 0;
  if (!n || !lines) { off(); return; }
  log('intro.surf', { n });
  surfThen = () => { faceEachOther(); Sfx.hoot(); startTalk(lines, { end: off }); };
}
// walk up to a castaway and tap to chat (target kind 'guide', for any of them)
function nearGuide() {
  if (actor.isl !== 0 || talkOn() || intro.step === 'wake' || intro.step === 'reward') return null;
  let best = null;
  for (const n of npcs) {
    if (!n.on || n.fly || n.slide || (n.walk && n !== gd) || (n !== gd && (intro.step !== 'done' || !cast[n.id])) || (n === gd && n.walk)) continue;
    const d = Math.hypot(n.pos.x - actor.pos.x, n.pos.z - actor.pos.z);
    if (d < C.BENCH_REACH + 0.2 && (!best || d < best.d)) best = { kind: 'guide', d, who: n };
  }
  return best;
}
function chatGuide(n = gd) {
  if (n !== gd) return chatCast(n);
  faceEachOther(gd);
  if (intro.step === 'gear') { const h = guideData().hello; startTalk([h[h.length - 1]]); return; }
  if (intro.step === 'job') { startTalk([guideData().nudge[gd.idleI++ % guideData().nudge.length]]); return; }
  if (plaza.step !== 'none' && plaza.step !== 'coming' && !owned('shovel')) { startTalk(PZ.againShovel.map(pzLine), { give: { line: 0, item: 'shovel', to: 'gear' } }); return; } // a spare Shovelboard
  if (plaza.step === 'asked' && !signOut()) { startTalk(PZ.again.map(pzLine), { give: { line: 0, item: PZ.sign, to: 'bar' } }); return; } // a spare sign
  const idle = L.castLines('owliver', 'idle', L.castHere(cast)); startTalk([idle[gd.idleI++ % idle.length]]);
}
// returns true when the opening (or a chat) used the tap or key
function introAct() {
  if (intro.step === 'wake') { wakeUp(); return true; }
  if (talkOn()) { nextTalk(); return true; }
  if (target && target.kind === 'guide' && !swing.on && actor.mode === 'walk' && !build.on) { chatGuide(target.who); return true; }
  return false;
}
let jobPlaceT = 0;
function stepIntro(dt, tt) {
  // waking up on the beach
  if (intro.step === 'wake') {
    if (wakeT >= 0) {
      wakeT += dt;
      fadeEl.style.opacity = Math.max(0, 1 - wakeT / 2.2).toFixed(3);
      if (wakeT > Math.max(2.2, C.WAKE_LOCK) && upT < 0 && !wakeHinted) { wakeHinted = true; showHint(touchy ? 'Tap to wake up' : 'Press Space to wake up'); }
    }
    liftK = Math.max(0, Math.min(1, liftK + (editHold ? 1 : -1) * dt / W.edit.secs)); // lifting your face to pick your look
    if (upT >= 0 && (editHold || (liftK > 0 && upT <= W.edit.at))) { /* the get-up waits while you pick your look, and while your face goes back down */ }
    else if (upT >= 0) {
      const was = upT; upT += dt;
      // a brand new island: stop on hands and knees, lift your face and pick your look (Brandon, Dec 21)
      if (wakeLook && was < W.edit.at && upT >= W.edit.at) { upT = W.edit.at; wakeLook = false; editHold = true; openLook('wake'); }
      const at = t => was < t && upT >= t;
      if (at(W.birdsAt)) scareBirds();
      W.coughs.forEach(c => { if (at(c)) coughSand(); });
      if (at(W.sayAt)) say('Huh? Where am I...?', 2.2);
      if (at(W.doneAt)) { intro.step = 'meet'; meetGuide(); }
    }
  }
  if (intro.step === 'job' && jobFelled && !talkOn() && actor.isl === 0 && actor.mode === 'walk' && !menuOpen && !voyage && !sleepOn() && !koOn() && !swing.on) startReward();
  // twice a second: the top row can change size (fonts arriving, a pill showing), so the quest pill and any tip follow it
  if ((jobPlaceT -= dt) <= 0) { jobPlaceT = 0.5; if (!jobEl.classList.contains('hide')) placeJob(); if (!hint.classList.contains('off')) placeHint(); }
  npcs.forEach(n => stepNpc(n, dt));
  stepWakeBirds(dt); stepHandOvers(dt); stepGear(dt); stepCoach();
}
// one castaway's frame: move (fly, walk, belly-slide), then pose the body: its gait while moving, a little idle
// sway when not, a nod and a moving beak while talking, a squash on landing
function stepNpc(n, dt) {
  if (!n.look) return;
  const o = n.look; o.root.visible = n.on && actor.isl === n.isl && !voyage;
  if (!n.on) return;
  n.t += dt;
  let flapK = 0, moving = 0, lie = 0, lift = 0;
  if (n.fly) {
    const f = n.fly; f.t += dt; const k = Math.min(1, f.t / f.dur), e = 1 - Math.pow(1 - k, 2);
    n.pos.lerpVectors(f.from, f.to, e); n.pos.y += Math.sin(k * Math.PI) * Math.min(2.2, f.from.distanceTo(f.to) * 0.18);
    flapK = 1;
    if (k >= 1) { n.fly = null; n.squash = 1; n.yaw = 0; Sfx.land(); const cb = f.cb; if (cb) cb(); }
  } else if (n.walk) {
    const w = n.walk, tg = w.pts[w.i], dx = tg.x - n.pos.x, dz = tg.z - n.pos.z, d = Math.hypot(dx, dz), st = n.B.speed * dt;
    moving = 1;
    if (d <= st) { n.pos.x = tg.x; n.pos.z = tg.z; if (++w.i >= w.pts.length) { n.walk = null; const cb = w.cb; if (cb) cb(); } }
    else { n.pos.x += dx / d * st; n.pos.z += dz / d * st; n.yaw = Math.atan2(dx, dz); }
    n.pos.y = guideGround(n.pos.x, n.pos.z);
  } else if (n.slide) { // washing up: a belly slide out of the sea onto the sand, then up onto his feet
    const s = n.slide; s.t += dt;
    if (s.t < s.dur) { const k = s.t / s.dur, e = 1 - Math.pow(1 - k, 2); n.pos.lerpVectors(s.from, s.to, e); lie = 1; if (Math.random() < dt * 18) spawn('puff', n.pos.x, n.pos.y + 0.1, n.pos.z, (Math.random() - 0.5), 0.5, (Math.random() - 0.5), 0.5); }
    else { const k = Math.min(1, (s.t - s.dur) / 0.5); lie = 1 - k; lift = Math.sin(k * Math.PI) * 0.25; if (k >= 1) { n.slide = null; n.squash = 1; Sfx.land(); const cb = s.cb; if (cb) cb(); } }
  }
  n.moving += ((moving ? 1 : 0) - n.moving) * Math.min(1, dt * 10);
  const G = L.GAITS[n.B.walk] || L.GAITS.walk, m = n.moving;
  if (m > 0.01) n.gait += dt * G.rate * Math.PI * 2 * m;
  n.flap = Math.max(n.flap - dt * 3, flapK);
  n.squash = Math.max(0, n.squash - dt * 3.5);
  o.root.position.copy(n.pos);
  if (n.sit) o.root.position.set(n.sit.x, n.sit.y, n.sit.z);
  if (lie > 0) o.root.position.y += n.B.r * 0.85 * lie;
  let dy = n.yaw - o.root.rotation.y; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; o.root.rotation.y += dy * Math.min(1, dt * 8);
  const s = n.squash; o.body.scale.set(1 + 0.12 * s, 1 - 0.16 * s, 1 + 0.12 * s);
  // the gait: the brain only says how fast; the body's gait says what that looks like
  const ph = n.gait, idleBob = n.B.r * 0.035 * (1 + Math.sin(n.t * Math.PI * 1.2));
  let by = n.fly ? 0 : idleBob * (1 - m), rz = 0;
  if (n.B.walk === 'hop') by += m * n.B.r * G.bob * Math.abs(Math.sin(ph));
  else { by += m * n.B.r * G.bob * Math.abs(Math.sin(ph)); rz = m * G.tilt * Math.sin(ph); }
  if (n.B.walk === 'waddle' && !n.fly) rz += (1 - m) * 0.03 * Math.sin(n.t * 0.9); // a slow royal sway, standing still
  o.body.position.y = by + lift;
  o.body.rotation.z = rz;
  o.body.rotation.x = lie * 1.42;
  if (o.feet) o.feet.forEach(({ g, side }) => { const sw = m * Math.sin(ph) * side; g.position.z = (0.32 + 0.12 * sw) * n.B.r; g.position.y = Math.max(0, sw) * 0.08 * n.B.r; });
  o.head.rotation.x = n.speaking ? 0.12 * Math.max(0, Math.sin(n.t * Math.PI * 5.2)) : lie * -0.9;
  o.head.rotation.z = n.fly ? 0 : 0.08 * Math.sin(n.t * 0.7);
  const beat = Math.abs(Math.sin(n.t * Math.PI * 7));
  o.wings.forEach(({ pv, side }) => { pv.rotation.z = side * (n.flap * 1.25 * beat + lie * 1.1 + (n.B.walk === 'waddle' ? m * 0.25 * (0.5 + 0.5 * Math.sin(ph * 2)) : 0)); });
  if (n.speaking) { n.spoken += dt; const open = 0.5 - 0.5 * Math.cos(n.spoken * Math.PI * 2 * 4.2), wide = 1 - 0.55 * (0.5 + 0.5 * Math.sin(n.spoken * Math.PI * 2 * 1.3)); o.jaw.rotation.x = 0.8 * open * wide; }
  else { n.spoken = 0; o.jaw.rotation.x = Math.max(0, o.jaw.rotation.x - dt * 6.5); }
  o.bill.rotation.x = -0.45 * o.jaw.rotation.x * (n.B.kind === 'owl' ? 1 : 0.3);
  if (n.mark) { n.mark.visible = o.root.visible && !n.speaking && !(talk && talk.who === n); n.mark.position.set(o.root.position.x, o.root.position.y + n.B.r * n.B.talkY + 0.15 + Math.sin(n.t * 3) * 0.08, o.root.position.z); n.mark.rotation.y = n.t * 1.5; }
}
/* ---------------- toy 15: castaways washing up and moving in ----------------
   Once a castaway's gate is open (L.castGate; the Emperor's: you have the phone and have bonked a crab) and
   you've had a few calm seconds at home, they belly-slide out of the sea onto a beach. John Owliver flies over
   with the news. Walk up and talk: they say hello and ask for their unlock quest (the Emperor: a throne, which
   shows at the workbench's Home tab while he's asking). Bring it, talk again, and they move in: they walk to a
   free spot, build a hut there, and live on your island from then on (the Emperor sits on his throne in front
   of his hut and gets up for a stroll now and then). One castaway at a time; the quest pill shows the ask. */
const CAST_WAIT = 8; // calm seconds at home before someone washes up
let cast = {}, castWait = 0, castNews = null, castDir = 'east', castOff = false, castRand = Math.random;
const huts = []; // { id, c, r, root, build, x, z, seat }
const homeLand = (() => { let x = 0, z = 0, n = 0; return () => { if (n) return { x: x / n, z: z / n }; const g = home().g; for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) if (L.groundOf(g, c, r) && home().onFoot(c, r)) { const p = L.center(g, c, r); x += p.x; z += p.z; n++; } return { x: x / n, z: z / n }; }; })();
function compassOf(x, z) { const m = homeLand(), dx = x - m.x, dz = z - m.z; return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'east' : 'west') : (dz > 0 ? 'south' : 'north'); }
// where a castaway washes up: open beach sand you can walk to, clear of the dock, not on top of you, not too far
function findArriveSpot() {
  const I = home(), g = I.g, dock = g.marks.D || [], me = L.cellAt(g, actor.pos.x, actor.pos.z);
  const crabOn = (c, r) => crabs.some(cr => cr.isl === 0 && cr.s.hp > 0 && (k => k.c === c && k.r === r)(L.cellAt(g, cr.x, cr.z)));
  const list = L.beachTiles(g, 1, dock, 4).filter(k => L.groundOf(g, k.c, k.r) === 'sand' && I.onFoot(k.c, k.r) && L.walkTile(g, k.c, k.r) && !crabOn(k.c, k.r));
  let best = null, bs = 1e9;
  for (const k of list) {
    const d = Math.hypot(k.c - me.c, k.r - me.r); if (d < 3) continue;
    const sc = Math.abs(d - 5) + castRand() * 1.5; if (sc < bs) { bs = sc; best = k; }
  }
  return best || list[0] || null;
}
// where a hut goes: open grass you can walk to, a few tiles from the start, with an open tile in front (south,
// toward the camera) for the throne's view, never walling anything off or cutting the way to the dock
function findHutSpot() {
  const I = home(), g = I.g, s = g.marks['@'][0], dock = g.marks.D || [], start = s, before = L.reachCount(g, start.c, start.r);
  const me = L.cellAt(g, actor.pos.x, actor.pos.z), gh = gd.home ? L.cellAt(g, gd.home.x, gd.home.z) : null;
  let best = null, bs = 1e9;
  for (let r = 0; r < g.h; r++) for (let c = 0; c < g.w; c++) {
    if (L.groundOf(g, c, r) !== 'grass' || !I.onFoot(c, r) || L.isSolid(g, c, r) || placedAt(0, c, r) || !L.spaced(g, c, r) || isStart(g, c, r) || inPlaza(c, r) || inPlaza(c, r + 1)) continue;
    if (!L.walkTile(g, c, r + 1) || L.groundOf(g, c, r + 1) !== 'grass' || placedAt(0, c, r + 1) || !I.onFoot(c, r + 1)) continue;
    if (dock.some(k => Math.abs(k.c - c) + Math.abs(k.r - r) < 4)) continue;
    if (Math.abs(me.c - c) <= 1 && Math.abs(me.r - r) <= 1) continue;
    if (gh && Math.abs(gh.c - c) <= 1 && Math.abs(gh.r - r) <= 2) continue;
    if (huts.some(h => Math.abs(h.c - c) <= 2 && Math.abs(h.r - r) <= 2)) continue;
    const sc = Math.abs(Math.hypot(c - s.c, r - s.r) - 4.5) + ((c * 7 + r * 13) % 5) * 0.05; if (sc >= bs) continue;
    L.setSolid(g, c, r, true);
    const ok = L.reachCount(g, start.c, start.r) === before - 1 && !!L.path(g, start, I.dockCell) && L.canStand(g, actor.pos.x, actor.pos.z, actor.r);
    L.setSolid(g, c, r, false);
    if (ok) { bs = sc; best = { c, r }; }
  }
  return best;
}
// a castaway's hut: round plank walls, a straw roof with a little royal pennant, a door facing the camera, and
// (for the Emperor) his throne out front: wood, a stone base, a red cushion and a shell on top for sparkle
function makeHut(withThrone) {
  const root = new THREE.Group(), house = new THREE.Group(); root.add(house); house.position.z = -0.35;
  const wall = mesh(new THREE.CylinderGeometry(0.78, 0.84, 0.95, 16), P.plank, { line: 0.04 }); wall.position.y = 0.48; house.add(wall);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, b = mesh(new THREE.BoxGeometry(0.05, 0.9, 0.05), P.post, { cast: false }); b.position.set(Math.sin(a) * 0.82, 0.47, Math.cos(a) * 0.82); house.add(b); }
  const roof = mesh(new THREE.ConeGeometry(1.08, 0.95, 16), 0xf0cf7a, { line: 0.04 }); roof.position.y = 1.36; house.add(roof);
  const rim = mesh(new THREE.TorusGeometry(1.0, 0.07, 6, 18), 0xe2b85e, { cast: false }); rim.rotation.x = Math.PI / 2; rim.position.y = 0.92; house.add(rim);
  const door = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14, 1, false, 0, Math.PI), P.ink, { cast: false }); door.rotation.set(Math.PI / 2, 0, Math.PI / 2); door.position.set(0, 0.36, 0.83); door.scale.set(1, 1, 1.6); house.add(door);
  const pole = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), P.post, { cast: false }); pole.position.y = 2.05; house.add(pole);
  const flag = mesh(new THREE.ConeGeometry(0.13, 0.36, 3), 0xc8324a, { cast: false }); flag.rotation.z = -Math.PI / 2; flag.position.set(0.18, 2.22, 0); house.add(flag);
  const knob = mesh(new THREE.SphereGeometry(0.06, 8, 6), 0xf2b93b, { cast: false }); knob.position.y = 2.34; house.add(knob);
  let throne = null;
  if (withThrone) {
    throne = new THREE.Group(); throne.position.set(0, 0, 0.62); root.add(throne);
    const base = mesh(new THREE.BoxGeometry(0.7, 0.14, 0.56), P.rock, { line: 0.05 }); base.position.y = 0.07; throne.add(base);
    const seat = mesh(new THREE.BoxGeometry(0.6, 0.24, 0.5), P.plank, { line: 0.05 }); seat.position.y = 0.26; throne.add(seat);
    const cush = mesh(new THREE.BoxGeometry(0.5, 0.08, 0.42), 0xc8324a, { cast: false }); cush.position.y = 0.42; throne.add(cush);
    const back = mesh(new THREE.BoxGeometry(0.6, 0.85, 0.1), P.plank, { line: 0.05 }); back.position.set(0, 0.8, -0.22); throne.add(back);
    const top = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 14, 1, false, 0, Math.PI), 0xf2b93b, { line: 0.05 }); top.rotation.set(Math.PI / 2, 0, Math.PI / 2); top.position.set(0, 1.22, -0.22); throne.add(top);
    const shell = mesh(new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xffb8d6, { line: 0.08 }); shell.rotation.x = Math.PI / 2; shell.position.set(0, 1.0, -0.16); throne.add(shell);
    [-1, 1].forEach(sd => { const arm = mesh(new THREE.BoxGeometry(0.08, 0.24, 0.46), 0xf2b93b, { cast: false }); arm.position.set(sd * 0.3, 0.5, 0); throne.add(arm); });
  }
  return { root, house, throne };
}
function addHut(id, k, build) {
  const g = home().g, p = L.center(g, k.c, k.r), y = L.HEIGHT.grass, hut = makeHut(id === 'payne');
  L.setSolid(g, k.c, k.r, true);
  hut.root.position.set(p.x, y, p.z); scene.add(hut.root);
  const h = { id, c: k.c, r: k.r, x: p.x, z: p.z, root: hut.root, house: hut.house, throne: hut.throne, build: build ? 0 : 1, seat: { x: p.x, y: y + 0.42, z: p.z + 0.62 } };
  hut.root.scale.setScalar(build ? 0.01 : 1); hut.root.visible = actor.isl === 0;
  huts.push(h); return h;
}
const hutOf = id => huts.find(h => h.id === id);
function castMark() { // a bouncing "!" over a castaway who wants to talk (just washed up, or you have what they asked for)
  const g = new THREE.Group(), bar = mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.3, 8), 0xffe58a, { line: 0.12 }), dot = mesh(new THREE.SphereGeometry(0.065, 8, 6), 0xffe58a, { line: 0.12 });
  bar.position.y = 0.2; g.add(bar, dot); g.visible = false; scene.add(g); return g;
}
// a castaway arrives: they slide in on their belly from the sea
function castArrive(id, k) {
  k = k || findArriveSpot(); if (!k) return null;
  const g = home().g, p = L.center(g, k.c, k.r), n = addNpc(id), m = homeLand();
  cast[id] = { at: 'beach', fs: 0, spot: { c: k.c, r: k.r } };
  let ox = p.x - m.x, oz = p.z - m.z; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
  placeNpc(n, p.x, p.z); n.yaw = Math.atan2(-ox, -oz);
  const to = n.pos.clone(), from = new THREE.Vector3(p.x + ox * 5, to.y - 0.35, p.z + oz * 5);
  n.pos.copy(from); n.slide = { from, to, t: 0, dur: 1.7, cb: () => { n.yaw = 0; } };
  if (!n.mark) n.mark = castMark();
  if (actor.isl === 0) Sfx.splash();
  castDir = compassOf(p.x, p.z); castNews = { id };
  n.life = { t: 3 + Math.random() * 3 };
  return n;
}
// Owliver flies over to tell you (only once both are here, so his lines can name the newcomer)
function tellNews() {
  const id = castNews.id; castNews = null;
  if (!cast[id] || cast[id].at !== 'beach') return;
  const lines = ((L.GUIDES.owliver.cross || {})[id] || {}).news; if (!lines) return;
  const p = besideYou();
  npcGo(gd, p.x, p.z, () => { if (talkOn() || !cast[id] || cast[id].at !== 'beach') { if (talkOn() && cast[id] && cast[id].at === 'beach') castNews = { id }; return; } faceEachOther(gd); startTalk(lines, { who: gd, end: () => { if (gd.home) npcGo(gd, gd.home.x, gd.home.z, () => { gd.yaw = 0; }); } }); });
}
function chatCast(n) {
  const s = cast[n.id], d = n.def, q = L.castQuest(n.id);
  if (!s) return;
  faceEachOther(n);
  if (s.at === 'beach') {
    startTalk(d.hello.concat(d.ask), { who: n, end: () => {
      s.at = 'quest'; castNews = null; Sfx.ding(); buzz([10, 40, 10]);
      showHint(q && q.recipe ? 'New at the workbench: ' + L.nameOf(q.recipe) + ' (Home tab)' : 'Check the pill top left', 5);
    } });
    return;
  }
  if (s.at === 'quest') {
    if (q && q.give && L.countOf(bar, q.give) > 0) {
      L.takeFrom(bar, q.give, 1); renderBar(); Sfx.stamp(); buzz([14, 40, 14]);
      popText(L.nameOf(q.give) + ' given!', new THREE.Vector3(n.pos.x, n.pos.y + n.B.r * n.B.talkY + 0.4, n.pos.z), true);
      moveIn(n);
      startTalk(d.thanks, { who: n, end: () => walkHome(n) });
      return;
    }
    startTalk([d.nudge[n.idleI++ % d.nudge.length]], { who: n }); return;
  }
  if (s.fresh && d.movedIn) { s.fresh = false; startTalk(d.movedIn, { who: n }); return; }
  const idle = L.castLines(n.id, 'idle', L.castHere(cast)); startTalk([idle[n.idleI++ % idle.length]], { who: n });
}
// the unlock quest is done: they're moving in. Saved straight away; the hut goes up when they get there
function moveIn(n) {
  const s = cast[n.id], k = findHutSpot() || s.spot;
  s.at = 'home'; s.fs = Math.max(1, s.fs); s.hut = { c: k.c, r: k.r }; s.fresh = true;
  if (!hutOf(n.id)) addHut(n.id, k, true);
}
function walkHome(n) {
  const h = hutOf(n.id); if (!h) return;
  const g = home().g, porch = L.center(g, h.c, h.r + 1);
  npcGo(n, porch.x, porch.z + 0.1, () => { n.yaw = Math.PI; buildHut(n, h); });
}
function buildHut(n, h) { h.building = n; h.build = Math.max(h.build, 0.001); }
function sitDown(n) { const h = hutOf(n.id); if (!h || !h.throne) return; ensureLook(n); n.on = true; n.isl = 0; n.fly = n.walk = n.slide = null; n.sit = { x: h.seat.x, y: h.seat.y, z: h.seat.z }; n.pos.set(h.seat.x, h.seat.y, h.seat.z); n.yaw = 0; n.squash = 1; n.life = { t: 12 + Math.random() * 8, mode: 'sit' }; }
function standUp(n) { const h = hutOf(n.id); n.sit = null; if (h) n.pos.set(h.seat.x, guideGround(h.x, h.z + 1.4), h.z + 1.4); }
function stepHuts(dt) {
  for (const h of huts) {
    h.root.visible = actor.isl === 0 && !voyage;
    if (h.build > 0 && h.build < 1) {
      const was = h.build; h.build = Math.min(1, h.build + dt / 2.4); const k = h.build;
      h.root.scale.set(Math.min(1, k * 1.4), Math.max(0.01, k * (1 + Math.sin(k * Math.PI * 3) * 0.15 * (1 - k))), Math.min(1, k * 1.4));
      if (Math.floor(was * 6) !== Math.floor(k * 6) && actor.isl === 0) { Sfx.craft(); for (let i = 0; i < 5; i++) spawn('puff', h.x + (Math.random() - 0.5) * 1.6, L.HEIGHT.grass + 0.2, h.z + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5), 0.8, (Math.random() - 0.5), 0.8); }
      if (k >= 1) {
        h.root.scale.setScalar(1); Sfx.ding(); shake = Math.min(1, shake + 0.15);
        for (let i = 0; i < 10; i++) spawn('star', h.x, L.HEIGHT.grass + 1.5, h.z, (Math.random() - 0.5) * 3, 3 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.8);
        const n = h.building; h.building = null;
        if (n) { sitDown(n); popText(n.def.short ? cap1(n.def.short) + ' moved in!' : 'Moved in!', new THREE.Vector3(h.x, L.HEIGHT.grass + 2.6, h.z), true); showHint(n.def.name + ' moved in! Walk up and chat any time', 5); }
      }
    }
  }
}
const cap1 = t => t.charAt(0).toUpperCase() + t.slice(1);
// what each castaway does by themselves: on the beach they shuffle about; at home they sit on the throne and
// now and then get up for a little stroll round the hut
function stepCastLife(n, dt) {
  const s = cast[n.id]; if (!s || !n.on || npcBusy(n) || (talk && talk.who === n)) return;
  const L0 = n.life || (n.life = { t: 4 }); L0.t -= dt; if (L0.t > 0) return;
  const g = home().g;
  if (s.at === 'home') {
    const h = hutOf(n.id); if (!h || h.build < 1) { L0.t = 1; return; }
    if (n.sit) { standUp(n); const ang = Math.random() * Math.PI - Math.PI, rr = 1.6 + Math.random() * 1.6; const x = h.x + Math.cos(ang) * rr * 0.6, z = h.z + 2 + Math.abs(Math.sin(ang)) * rr;
      if (L.canStand(g, x, z, 0.3)) npcGo(n, x, z, () => { n.yaw = 0; n.life = { t: 3 + Math.random() * 3, mode: 'back' }; }); else n.life = { t: 1, mode: 'back' }; return; }
    npcGo(n, h.seat.x, h.z + 1.45, () => sitDown(n)); return;
  }
  // beach (or asking): a step or two about where they landed
  const k = s.spot, p = L.center(g, k.c, k.r), x = p.x + (Math.random() - 0.5) * 1.4, z = p.z + (Math.random() - 0.5) * 1.4;
  if (L.canStand(g, x, z, 0.25)) npcGo(n, x, z, () => { n.yaw = (Math.random() - 0.5) * 0.8; });
  n.life = { t: 5 + Math.random() * 5 };
}
// the quest pill: what the castaway on your island is asking for (the opening's job comes first)
function castPill() {
  if (intro.step !== 'done') return;
  const id = Object.keys(cast).find(k => cast[k].at !== 'home');
  if (!id && plaza.step === 'asked') { setPill(PZ.sign, PZ.pill, '0/1'); return; } // the plaza job
  if (!id) { if (pillKey) hidePill(); return; }
  const s = cast[id], q = L.castQuest(id);
  if (s.at === 'beach') setPill('talk', 'Meet the new castaway', '');
  else if (q) setPill(q.icon, q.pill, (L.countOf(bar, q.give) > 0 ? 1 : 0) + '/1');
}
function castCalm() { return intro.step === 'done' && actor.isl === 0 && (actor.mode === 'walk' || actor.mode === 'ride') && !menuOpen && !voyage && !sleepOn() && !koOn() && !talkOn() && !build.on && !swing.on; }
function stepCast(dt) {
  const calm = castCalm();
  if (calm && !castNews && !castOff) {
    const id = L.castNext(cast, { phone: hasPhone(), plaza: plazaUp(), counts: quests.counts, here: L.castHere(cast) }, castRand);
    if (id) { castWait += dt; if (castWait >= CAST_WAIT) { castWait = 0; castArrive(id); } } else castWait = 0;
  }
  if (castNews && calm && actor.mode === 'walk' && !npcBusy(gd) && !npcBusy(npcOf(castNews.id) || gd)) tellNews();
  npcs.forEach(n => { if (n !== gd) stepCastLife(n, dt); if (n.mark) { const s = cast[n.id], q = L.castQuest(n.id); n.mark.visible = n.mark.visible && !!s && (s.at === 'beach' || (s.at === 'quest' && !!q && L.countOf(bar, q.give) > 0)); } });
  stepHuts(dt);
  castPill();
}
// load: castaways already here go back where they were (on the beach, or at home on the throne)
function castStart(d) {
  cast = L.castFrom(d.cast);
  const g = home().g;
  for (const id in cast) {
    const s = cast[id], n = addNpc(id);
    if (s.at === 'home') {
      let k = s.hut;
      if (!k || L.groundOf(g, k.c, k.r) !== 'grass' || L.isSolid(g, k.c, k.r)) k = s.hut = findHutSpot();
      if (k) { addHut(id, k, false); sitDown(n); continue; }
      s.at = 'quest'; // nowhere for a hut (shouldn't happen): back to asking
    }
    let k = s.spot;
    if (!k || L.groundOf(g, k.c, k.r) !== 'sand' || !L.walkTile(g, k.c, k.r)) k = s.spot = findArriveSpot() || findGuideHome() && L.cellAt(g, findGuideHome().x, findGuideHome().z);
    const p = L.center(g, k.c, k.r); placeNpc(n, p.x, p.z, 0);
    n.mark = n.mark || castMark(); n.life = { t: 3 };
  }
}

// ---- little birds on the beach while you lie there (Brandon, Dec 20): one pecks at your head, the rest poke
// about in the sand, and they all fly off when you wake. Looks only: they never touch the rules.
let wakeBirds = [];
// the body turns about the hip, where the legs meet it, so a bird bending to peck stays on its legs
const BIRD_HIP = 0.1;
function makeBird() {
  const root = new THREE.Group(), body = new THREE.Group(); body.position.y = BIRD_HIP; root.add(body);
  const b = mesh(new THREE.SphereGeometry(0.11, 10, 8), P.bird, { line: 0.12 }); b.scale.set(0.9, 0.85, 1.25); b.position.y = 0.07; body.add(b);
  const belly = mesh(new THREE.SphereGeometry(0.09, 8, 6), P.birdBelly, { cast: false }); belly.scale.set(0.85, 0.7, 1.1); belly.position.set(0, 0.04, 0.03); body.add(belly);
  const head = new THREE.Group(); head.position.set(0, 0.17, 0.1); body.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.068, 10, 8), P.bird, { line: 0.12 }));
  const beak = mesh(new THREE.ConeGeometry(0.02, 0.09, 5), P.beak, { flat: true }); beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.005, 0.1); head.add(beak);
  [-1, 1].forEach(sd => { const e = mesh(new THREE.SphereGeometry(0.014, 6, 4), P.eye, { cast: false }); e.position.set(sd * 0.04, 0.02, 0.05); head.add(e); });
  const tail = mesh(new THREE.BoxGeometry(0.09, 0.02, 0.1), P.bird, { flat: true }); tail.position.set(0, 0.1, -0.15); tail.rotation.x = -0.35; body.add(tail);
  const legs = [-1, 1].map(sd => { const l = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 4), P.beak, { cast: false }); l.position.set(sd * 0.035, 0.05, 0); root.add(l); return l; });
  const wings = [-1, 1].map(sd => {
    const w = new THREE.Group(); w.position.set(sd * 0.09, 0.1, 0); body.add(w);
    const f = mesh(new THREE.SphereGeometry(0.08, 8, 6), P.bird, { line: 0.1 }); f.scale.set(0.25, 0.55, 1.1); f.position.set(sd * 0.02, -0.02, -0.01); w.add(f);
    w.userData.sd = sd; return w;
  });
  root.scale.setScalar(C.BIRD_SIZE); scene.add(root);
  return { root, body, head, beak, legs, wings, pecker: false, t: 0, flee: null, vel: new THREE.Vector3(), placed: false, gone: false };
}
function makeWakeBirds() {
  clearWakeBirds();
  for (let i = 0; i < C.WAKE_BIRDS; i++) { const b = makeBird(); b.pecker = i === 0; b.t = i * 0.37; b.root.visible = false; wakeBirds.push(b); }
}
function clearWakeBirds() { wakeBirds.forEach(b => scene.remove(b.root)); wakeBirds = []; }
// where they stand once you're lying there: the first perched on the back of your head, the others close by, on
// the camera's side so the close-up camera sees them ([ahead, aside]: minus aside is toward the screen)
const BIRD_SPOTS = [[0.3, -1.0], [1.3, -0.6], [-0.8, -0.9], [1.5, 0.5], [-1.1, 0.4], [0.6, 1.0]];
// the perch: on top of your head, side-on to the camera so each peck shows in profile
// The pecker sits on your back, just behind your shoulders, facing your head, so a small lean reaches the back of
// it (Brandon, Dec 20: from on top of your head it had to bend much too far). It sits: no legs, belly on your back.
// The numbers fit the doll: your back is this far above the back socket while you lie there.
const PERCH_BACK = 0.15, PERCH_UP = 0.19, PERCH_SIT = 0.075;
function perchBird(b) {
  const bk = new THREE.Vector3(); doll.sockets.back.getWorldPosition(bk);
  const fx = Math.sin(actor.yaw), fz = Math.cos(actor.yaw);
  b.root.position.set(bk.x - fx * PERCH_BACK, bk.y + PERCH_UP - PERCH_SIT * C.BIRD_SIZE, bk.z - fz * PERCH_BACK); b.root.rotation.y = actor.yaw;
  b.legs.forEach(l => { l.visible = false; });
}
function placeWakeBirds() {
  const g = home().g, fx = Math.sin(actor.yaw), fz = Math.cos(actor.yaw), sx = fz, sz = -fx;
  let k = 0;
  wakeBirds.forEach(b => {
    let x, z;
    if (b.pecker) { perchBird(b); b.root.visible = actor.isl === 0; b.placed = true; return; }
    {
      for (; k < BIRD_SPOTS.length && x === undefined; k++) {
        const [f, sd] = BIRD_SPOTS[k], cx = actor.pos.x + fx * f + sx * sd, cz = actor.pos.z + fz * f + sz * sd;
        if (L.canStand(g, cx, cz, 0.1)) { x = cx; z = cz; }
      }
      if (x === undefined) { b.placed = true; b.gone = true; scene.remove(b.root); return; }
    }
    const y = L.heightAt(g, x, z); b.root.position.set(x, y === null ? L.HEIGHT.sand : y, z);
    b.root.rotation.y = Math.atan2(actor.pos.x - x, actor.pos.z - z) + 0.9;
    b.root.visible = actor.isl === 0; b.placed = true;
  });
}
function scareBirds() {
  let any = false;
  wakeBirds.forEach((b, i) => {
    if (b.gone || b.flee !== null) return;
    const dx = b.root.position.x - actor.pos.x, dz = b.root.position.z - actor.pos.z, d = Math.hypot(dx, dz) || 1;
    b.flee = -i * 0.08; // the one at your head goes first, the rest a beat later
    b.vel.set(dx / d * 3.2, 2.6, dz / d * 3.2); any = true;
  });
  if (any) Sfx.whoosh();
}
function stepWakeBirds(dt) {
  if (!wakeBirds.length) return;
  if (!wakeBirds[0].placed) placeWakeBirds();
  let left = 0;
  wakeBirds.forEach(b => {
    if (b.gone) return;
    left++; b.t += dt;
    if (b.flee === null || b.flee < 0) {
      if (b.flee !== null) b.flee = Math.min(0, b.flee + dt); // waiting its turn to go
      // on the ground: a quick peck now and then (at your head, or at the sand)
      if (b.pecker && b.flee === null) perchBird(b); // rides along as you breathe and turn your head
      // a peck eases down and back up (no snap): PECK_TIME seconds, then a rest until the next one
      const every = C.BIRD_PECK * (b.pecker ? 1 : 2.3), dur = C.PECK_TIME * (b.pecker ? 1 : 1.6), at = b.t % every;
      const pk = at < dur ? (1 - Math.cos(at / dur * Math.PI * 2)) / 2 : 0;
      b.body.rotation.x = pk * (b.pecker ? C.PECK_TILT_BACK : C.PECK_TILT); b.head.rotation.x = pk * (b.pecker ? 0.35 : 0.5);
      b.body.position.y = BIRD_HIP;
      b.wings.forEach(w => { w.rotation.z = w.userData.sd * 0.08; });
      if (b.flee === 0) { b.flee = 1e-6; b.root.rotation.y = Math.atan2(b.vel.x, b.vel.z); }
      return;
    }
    b.flee += dt;
    b.root.position.addScaledVector(b.vel, dt); b.vel.y += dt * 1.5;
    b.body.rotation.x = -0.35; b.head.rotation.x = 0; b.legs.forEach(l => { l.visible = false; });
    b.wings.forEach(w => { w.rotation.z = w.userData.sd * (0.4 + Math.sin(b.flee * 32) * 0.9); });
    if (b.flee > C.BIRD_FLEE) { b.gone = true; scene.remove(b.root); }
  });
  if (!left) wakeBirds = [];
}

// lying facedown, then pushing up onto your feet
// Lying facedown (breathing), then getting up after the waking tap: the poses in data/wake.ts, eased between
// (smoothstep), plus two coughs (a jerk forward, head down) and a shake once you're up.
const W = data.wake;
const ease = k => k * k * (3 - 2 * k);
function wakePose() {
  if (intro.step !== 'wake') return null;
  const K = W.keys;
  if (upT < 0) { const p = K[0]; return { lean: p.lean, y: 0.02 * Math.sin(introT * 1.6) + 0.02, arms: p.arms, legs: p.legs, knees: p.knees, spread: p.spread, turn: p.turn, nod: 0, tilt: 0 }; }
  let i = 0; while (i < K.length - 2 && upT >= K[i + 1].t) i++;
  const a = K[i], b = K[i + 1], k = ease(Math.max(0, Math.min(1, (upT - a.t) / (b.t - a.t))));
  const mix = f => a[f] + (b[f] - a[f]) * k;
  const out = { lean: mix('lean'), y: mix('y') + 0.02 * (1 - Math.min(1, upT / K[1].t)), arms: mix('arms'), legs: mix('legs'), knees: mix('knees'), spread: mix('spread'), turn: mix('turn'), nod: 0, tilt: 0 };
  { const H = W.headShake, u = (upT - H.at) / H.secs; if (u > 0 && u < 1) out.turn += Math.sin(u * Math.PI * 2 * H.times) * H.amp * Math.sin(u * Math.PI); } // shaking the sand off, side to side
  for (const c of W.coughs) { const u = (upT - c) / W.cough.secs; if (u > 0 && u < 1) { const j = Math.sin(u * Math.PI); out.lean += W.cough.lean * j; out.arms += W.cough.lean * j; out.nod += W.cough.head * j; out.y += 0.02 * j; } }
  if (liftK > 0) out.nod -= W.edit.lift * ease(liftK); // your face up off the sand while you pick your look
  const sh = (upT - W.shake.at) / W.shake.secs; if (sh > 0 && sh < 1) out.tilt = Math.sin(sh * Math.PI * 2 * W.shake.times) * W.shake.tilt * (1 - sh);
  return out;
}
// a little puff of sand from your mouth on each cough
function coughSand() {
  const hp = new THREE.Vector3(); doll.head.getWorldPosition(hp);
  const fx = Math.sin(actor.yaw), fz = Math.cos(actor.yaw);
  for (let i = 0; i < W.cough.sand; i++) spawn('chip', hp.x + fx * 0.25, hp.y - 0.05, hp.z + fz * 0.25, fx * (0.8 + Math.random()) + (Math.random() - 0.5), 0.6 + Math.random() * 0.8, fz * (0.8 + Math.random()) + (Math.random() - 0.5), 0.6, P.sand);
  spawn('puff', hp.x + fx * 0.3, hp.y, hp.z + fz * 0.3, fx * 0.6, 0.3, fz * 0.6, 0.6);
  Sfx.huff(1.2); buzz(6);
}
function introStart(d) {
  const st = L.introFrom(d);
  intro.step = st.step; intro.guide = st.guide; intro.phone = st.phone;
  if (intro.step === 'wake') { startWake(!(d && d.kit)); return true; }
  // part way through: the guide waits beside the start for the job, or comes straight over with the phone
  const s = home().g.marks['@'][0], p = L.center(home().g, s.c, s.r);
  if (intro.step === 'gear') { const h = findGuideHome(); placeGuide(h.x, h.z, Math.atan2(p.x - h.x, p.z - h.z)); startGear(); }
  else if (intro.step === 'job') { const h = findGuideHome(); placeGuide(h.x, h.z, Math.atan2(p.x - h.x, p.z - h.z)); showJob(true); }
  else if (intro.step === 'reward') { intro.step = 'job'; showJob(true); jobFelled = true; $('jobn').textContent = '1/1'; const h = findGuideHome(); placeGuide(h.x, h.z); }
  else { gd.home = findGuideHome(); placeGuide(gd.home.x, gd.home.z, 0); }
  return false;
}

/* ---------------- real night light ----------------
   A fixed pool of 4 point lights, made once and never added or removed (so no shader rebuilds on phones).
   Each frame they go to the nearest lit lamps, lit campfires and your unicorn's horn on your island, fading to
   nothing in daylight. The toon materials band the light, so it reads cel-lit. Spare lights sit dark. */
const PLIGHTS = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xffffff, 0, 7, 2); l.position.set(0, -40, 0); scene.add(l); return l; });
const hornAt = new THREE.Vector3();
let lightSrc = [];
function stepLights(tt) {
  const nk = Math.max(0, Math.min(1, (0.97 - skyNow.day) / 0.6)); // nothing by day, full by dusk
  const src = [];
  if (nk > 0 && !voyage) {
    for (const q of placed) {
      if (q.isl !== actor.isl) continue;
      const o = q.obj.position;
      if (q.id === 'lamp') src.push({ x: o.x, y: o.y + 1.75, z: o.z, c: P.glow, i: 2.2, d: 7.5 });
      else if (q.id === 'campfire' && q.cook && q.cook.lit) { const w = 0.85 + 0.1 * Math.sin(tt * 9.3 + q.c) + 0.06 * Math.sin(tt * 23 + q.r); src.push({ x: o.x, y: o.y + 0.9, z: o.z, c: P.fireGlow, i: 2.8 * w, d: 9 }); }
    }
    if (withUni() && uni.root.visible) { uni.horn.getWorldPosition(hornAt); src.push({ x: hornAt.x, y: hornAt.y + 0.2, z: hornAt.z, c: 0xfff0a8, i: 1.1, d: 5 }); }
    src.forEach(s => { s.k = Math.hypot(s.x - actor.pos.x, s.z - actor.pos.z); }); src.sort((a, b) => a.k - b.k);
  }
  lightSrc = src;
  PLIGHTS.forEach((l, j) => {
    const s = src[j];
    if (!s) { l.intensity = 0; return; }
    l.position.set(s.x, s.y, s.z); l.color.setHex(s.c); l.distance = s.d; l.intensity = s.i * nk * LI;
  });
}

let last = 0, dayShown = -1;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
  stepSaves(now);
  if (document.hidden) return;
  if (paused) { stepHud(); stepDex(now / 1000, dt); stepGallery(now / 1000); renderer.render(scene, camera); return; }
  introT += dt;
  if (L.tickClock(clock, dt)) newDay();
  stepSleep(dt); stepKo(dt); applySky();
  if (Math.floor(clock.t) !== dayShown) { dayShown = Math.floor(clock.t); showDay(); }
  for (const ev of L.step(swing, dt)) {
    if (ev === 'impact') onImpact();
    if (ev === 'restart') {
      if (!swingTarget || !canHit(swingTarget)) { const n = nearestHit(); swingTarget = n ? n.h : null; }
      if (swingTarget) { face(swingTarget); holdTool(toolFor(swingTarget.kind)); }
      Sfx.whoosh();
    }
  }
  stepActor(dt); poseDoll(dt); stepTrees(dt); stepRocks(dt); stepDrops(dt); stepParts(dt); stepMobs(dt, now / 1000); stepMobSay(dt); stepUni(dt, now / 1000); stepBlooms(dt, now / 1000); stepRiver(dt, now / 1000); stepTosses(dt); stepIntro(dt, now / 1000); stepCinema(dt); stepCast(dt); stepPlaza(dt); stepTalk(dt); stepSay(dt); stepTips(dt); stepPips(dt); stepBench(dt, now / 1000); stepFires(dt, now / 1000); stepBuffs(dt); stepChests(dt); stepBuild(dt, now / 1000); updateButton(); updateBuildButton(); stepHealth(dt); stepHud(); stepJelly(now / 1000); stepCamera(dt); stepFade(dt); stepShadows(); stepLights(now / 1000);
  const tt = now / 1000;
  foamMat.opacity = (0.45 + Math.sin(tt * 0.9) * 0.18) * (0.5 + 0.5 * skyNow.day);
  clouds.forEach((c, i) => { c.position.x += dt * (0.4 + i * 0.05); if (c.position.x > 60) c.position.x = -60; });
  renderer.render(scene, camera);
  onFrame(now);
  if (galAtStart) { galAtStart = false; openGallery(); }
}
window.__ui = { get upT() { return upT; }, wakePose, get wakeBirds() { return wakeBirds; }, card, coach, get coachStep() { return coachStep; }, get handOvers() { return handOvers; }, npcs, npcOf, get cast() { return cast; }, huts, castArrive, chatCast, findHutSpot, findArriveSpot, stepCast, npcGo, makePenguin, CAST_WAIT, get castNews() { return castNews; }, set castOff(v) { castOff = v; }, set castRand(f) { castRand = f || Math.random; }, PLIGHTS, get lightSrc() { return lightSrc; }, stepLights, intro, gd, besideYou, get talk() { return talk; }, nextTalk, startTalk, screenOf, build, aimAt, nudgeAim, cellUnder, buildDown, buildMove, buildUp, buildZoom, get buildK() { return buildK; }, wakeUp, introAct, nearGuide, findWakeSpot, get jobFelled() { return jobFelled; }, hasPhone, openCook, cookItem, lightNow: lightFireNow, logsNow, burnAll, eatSlot, buffs, stepFires, get fireOpen() { return fireOpen; }, get flintDry() { return flintDry; }, set flintDry(v) { flintDry = v; }, set flintOff(v) { flintOff = v; }, mineRock, treeGone, chatGuide, get dig() { return dig; }, startDig, nearStump, nearFire,
  actor, trees, rocks, drops, swing, islands, boat, clock, bar, kit, benches, placed, build, doAction, L, doll, crabs, health,
  tossTo, tossKind, groundPoint, seaLost, screenOf, camera, get tosses() { return tosses; }, say,
  uni, blooms, streaks, callUni, mountUni, dismountUni, startMeet, nearBloom, placeUni, leapHere, get nameOpen() { return nameOpen; }, ISLAND_Z, CAM_RIDE,
  openGear, equipFromBar, unequipToBar, dropStack, wouldDrop, liftDrag, endDrag, get drag() { return drag; }, get gearOpen() { return gearOpen; }, get ko() { return koOn(); }, pinch, faint,
  openCraft, closeCraft, closeSheet, craftItem, setBuild, tapSlot, gain, openChest, moveStack, quickStackNow, pickUp, bonkCrab, renderBar, spawnDrop, placeItem,
  clearBar() { bar.fill(null); renderBar(); },
  get sel() { return sel; }, get chestOpen() { return chestOpen; }, get menuOpen() { return menuOpen; }, get voyage() { return voyage; }, get target() { return target; },
  set crabPause(v) { crabPause = v; }, set crabRand(f) { mobRand.crab = f; }, newDay, layoutPebble,
  bogs, get bogSaid() { return document.getElementById('bogsay').textContent; }, set bogOff(v) { mobOff.bog = v; }, set bogRand(f) { mobRand.bog = f; }, bonkBog, biteYou, bogWant, BOG,
  hurtYou, set hitRand(f) { hitRand = f || Math.random; }, get lastHit() { return lastHit; }, dress, PIECES, renderArmor, fixItem, renderHearts,
  mobs, bonkMob, mobOff, holdTool, poseDoll, look, get lookOpen() { return lookOpen; }, get lookPicked() { return lookPicked; }, openLook, finishLook, pickLook, dressLook, makeDoll, get editHold() { return editHold; }, openGallery, closeGallery, get galOpen() { return galOpen; }, itemSvg, ICONS, toolHead, TOOL_HEADS, get dex() { return dex; }, openDex, showDex, get dexOpen() { return dexOpen; }, get dexSel() { return dexSel; }, dexCam: () => dexCam, uniI: () => islands[uni.isl], board, get hop() { return hop; },
  openPause, startOver, setSound, Sfx, TIPS, get quests() { return quests; }, openPhone, showView, collect, stampGoal, quest, questAvail, get phoneOpen() { return phoneOpen; }, get phoneView() { return phoneView; }, get paused() { return paused; }, get wiping() { return wiping; }, get saves() { return saves; }, saveLocal, readLocal, get SAVE_KEY() { return SAVE_KEY; }, homeSeed, clearWild, get plaza() { return plaza; }, set plazaOff(v) { plazaOff = v; }, plazaSet, inPlaza, plazaBlock, plazaCentre, placePlaza, plazaSquare, stepPlaza, get plazaWait() { return plazaWait; }, placeHint, placeJob, setPill, showHint, cheatCam, faceEachOther, told, get pip() { return pip; },
  set newsOff(v) { newsOff = v; }, setTab, get craftTab() { return craftTab; }, goSleep, get sleeping() { return sleepOn(); }, get glimmer() { return glimmer; }, get sky() { return skyNow; }, sun, hemi, addTree, blobs, clouds, cloudMat };

/* ---------------- your look: the editor ----------------
   On a brand new island it opens as you lift your face from the sand (the get-up waits on hands and knees), and
   any time from the pause Menu (Your look). Tap a choice and you see it on your face straight away; That's me!
   carries on. Saved with the island. The options are data (src/data/avatar.ts); the doll wears them (dressLook). */
const lookEl = $('looked'), LOOK_ROWS = [['skin', 'Skin'], ['hair', 'Hair'], ['hairColor', 'Hair color'], ['eyes', 'Eyes'], ['nose', 'Nose'], ['mouth', 'Mouth']];
function setLook(lk) { for (const [k] of LOOK_ROWS) look[k] = lookOpt(k, lk && lk[k]).id; dressLook(doll, look); }
// the picker (src/view/lookPicker.ts): a row of tabs from data.avatar.tabs and the choices for the tab you're
// on, drawn with the face parts' own shapes (hair in your hair colour, parts on your skin)
const lookChoice = (k, o) => (k === 'skin' || k === 'hairColor') ? { id: o.id, name: o.name, swatch: hex(o.color) }
  : { id: o.id, name: o.name, art: k === 'hair' ? hairSvg(o.id, look.hairColor, look.skin) : partSvg(k, o.id, look.skin) };
const picker = createLookPicker(document, $('lookpick'), {
  tabs: () => AV.tabs.map(t => ({ label: t.label, rows: t.parts.map(r => ({ key: r.part, label: r.label, choices: LOOK_LISTS[r.part].map(o => lookChoice(r.part, o)) })) })),
  picked: () => look,
  onPick: (k, id) => pickLook(k, id),
  onDone: () => finishLook(),
  done: { text: "That's me!", id: 'lookok' },
});
function pickLook(k, id) {
  if (!lookOpen || !LOOK_LISTS[k] || !LOOK_LISTS[k].some(o => o.id === id)) return;
  look[k] = id; dressLook(doll, look); picker.draw(); Sfx.pop(4); buzz(6); log('look.pick', { k, id });
  doll.head.userData.wiggle = 1; // a little head shake as the new piece goes on
}
function openLook(from) {
  if (lookOpen) return;
  lookFrom = from; lookOpen = true; picker.start();
  if (from === 'menu') openSheet(lookEl); else { lookEl.classList.remove('hide'); hideHint(); }
  log('look.open', { from });
}
function finishLook() {
  if (!lookOpen) return;
  lookOpen = false; lookPicked = true; editHold = false; lookEl.classList.add('hide');
  log('look.done', Object.assign({}, look)); Sfx.ding(); buzz([10, 30, 10]);
  if (lookFrom === 'menu' && menuOpen) closeSheet();
}
$('plook').addEventListener('click', () => { Sfx.pop(4); closeSheet(); openLook('menu'); });

/* ---------------- the item gallery (item art pass, Dec 21) ----------------
   Every item's icon big, in solid black (the silhouette test: it has to read as its object with no colour) and
   at quick-bar size, every action button, and each tool the way you hold it, turning. One screen, so the art can
   be checked in one go on a phone. Open the game with ?gallery on the address (or #gallery). The world waits. */
const galEl = $('gallery'), GAL_TOOLS = [['axe', 'Fire axe'], ['axe2', 'Sturdy axe'], ['pick', 'Ice pick'], ['gloves', 'Claw gloves']];
let galAtStart = false, galOpen = false, galR = null, galScene = null, galCam = null, galW = 0, galH = 0;
const galModels = [];
function galCell(svg, name, cls) {
  const c = document.createElement('div'); c.className = 'galcell' + (cls ? ' ' + cls : '');
  c.innerHTML = `<div class="galbig">${svg}</div><div class="galside"><div class="galsil">${svg}</div><div class="galsmall">${svg}</div></div>`;
  const n = document.createElement('b'); n.textContent = name; c.appendChild(n); return c;
}
function renderGallery() {
  const grid = $('galgrid'), btns = $('galbtns'), tools = $('galtools');
  if (grid.children.length) return;
  const ids = [...new Set([...Object.keys(L.ITEMS), ...Object.keys(ITEM_SVG).filter(k => k !== 'crate')])];
  ids.forEach(id => grid.appendChild(galCell(itemSvg(id), L.ITEMS[id] ? L.nameOf(id) : id, ITEM_SVG[id] ? '' : 'missing')));
  Object.keys(ICONS).forEach(k => btns.appendChild(galCell('<svg viewBox="0 0 54 54" aria-hidden="true">' + ICONS[k] + '</svg>', LABEL[k] || k)));
  GAL_TOOLS.forEach(([, nm]) => { const b = document.createElement('b'); b.textContent = nm; tools.appendChild(b); });
  const faces = $('galfaces');
  [['eyes', 'eyes'], ['nose', 'nose'], ['mouth', 'mouth']].forEach(([k]) => LOOK_LISTS[k].forEach(o => faces.appendChild(galCell(partSvg(k, o.id, look.skin), o.name + ' (' + k + ')'))));
  AV.hairs.forEach(o => faces.appendChild(galCell(hairSvg(o.id, look.hairColor, look.skin), o.name + ' (hair)')));
}
function galSetup() {
  if (galR !== null) return !!galR;
  try {
    galR = new THREE.WebGLRenderer({ canvas: $('galcv'), antialias: true, alpha: true });
    galR.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    galScene = new THREE.Scene();
    galScene.add(new THREE.HemisphereLight(0xffffff, 0x9ab7a0, 0.75));
    const key = new THREE.DirectionalLight(0xfff2dd, 0.8); key.position.set(2, 4, 3); galScene.add(key);
    galCam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); galCam.position.set(0, 0.15, 2.2); galCam.lookAt(0, 0.12, 0);
    // the same builders as the tools in your hand and the ones handed to you
    GAL_TOOLS.forEach(([id]) => { const g = new THREE.Group(); g.add(id === 'gloves' ? clawMitt(0.009) : handMesh(id)); if (id === 'gloves') g.children[0].position.set(-0.12, -0.18, 0); g.visible = false; galScene.add(g); galModels.push(g); });
  } catch (e) { galR = false; }
  return !!galR;
}
function openGallery() {
  galOpen = true; paused = true; galEl.classList.remove('hide'); renderGallery(); galSetup();
  log('gallery.open', {});
}
function closeGallery() { galOpen = false; galEl.classList.add('hide'); if (pauseEl.classList.contains('hide')) paused = false; }
function stepGallery(tt) {
  if (!galOpen || !galR) return;
  const cv = $('galcv'), w = cv.clientWidth || 320, h = cv.clientHeight || 120;
  if (w !== galW || h !== galH) { galW = w; galH = h; galR.setSize(w, h, false); }
  const n = galModels.length, cw = w / n;
  galCam.aspect = cw / h; galCam.updateProjectionMatrix();
  if (galR.setScissorTest) galR.setScissorTest(true);
  galModels.forEach((g, i) => {
    galModels.forEach((o, k) => { o.visible = k === i; });
    g.rotation.y = tt * 0.8 + i * 0.7;
    if (galR.setViewport) { galR.setViewport(i * cw, 0, cw, h); galR.setScissor(i * cw, 0, cw, h); }
    galR.render(galScene, galCam);
  });
  if (galR.setScissorTest) galR.setScissorTest(false);
}
$('galx').addEventListener('click', () => { Sfx.pop(2); closeGallery(); });

/* ---------------- saves ----------------
   One save, in this phone's localStorage (src/main.ts reads and checks it; a bad one is discarded and logged).
   Written every data.saves.everyS seconds when it changed, and whenever the game is hidden or closed. */
const SAVE_KEY = data.saves.key, LOCAL_EVERY = data.saves.everyS;
const saves = { localKey: '', booted: false, nextLocal: 0 };
function readLocal() { return store.load(); }
function saveLocal(force) {
  if (!saves.booted) return false;
  const text = JSON.stringify(saveData());
  if (!force && text === saves.localKey) return false;
  if (store.write(text)) { saves.localKey = text; return true; }
  return false;
}
function startSaves() { saves.booted = true; saveLocal(true); }
// called every frame with the frame's clock (ms), also while paused or hidden
function stepSaves(now) {
  if (!saves.booted) return;
  if (!saves.nextLocal) { saves.nextLocal = now + LOCAL_EVERY * 1000; return; }
  if (now >= saves.nextLocal) { saves.nextLocal = now + LOCAL_EVERY * 1000; saveLocal(); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveLocal(); });
addEventListener('pagehide', () => { saveLocal(); });
start(saved0 || {});
galAtStart = /[?&#]gallery\b/.test(location.search + location.hash); // opens once the first frame is drawn
}
