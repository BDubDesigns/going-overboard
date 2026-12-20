// Toy 8: the pause menu (world stops, sound on/off, start over with a confirm), first-time tips that are saved,
// and the hit pips that show how many more hits a tree, rock or crab needs.
// Ported from the toy's toy8.test.js (Unicorn Island): the same play-through, now under Vitest.
import assert from 'node:assert';
import { test } from 'vitest';
import { createRules } from '../../src/core/rules';
import { boot as boot0, data, INTRO_DONE, stats } from './boot.js';

const boot = (save, pre) => boot0(save, { pre });
const log = () => {};

test('Toy 8: the pause menu (world stops, sound on/off, start over with a confirm), first-time tips that are saved,', () => {
const g=boot({intro:INTRO_DONE}); // the castaway opening has its own test (toy11)
const {ui,doc,frame}=g,L=ui.L;
ui.crabPause=true;ui.newsOff=true;ui.flintOff=true;ui.uni.meetT=-1e9;
// hitProg climbs from 0 on the first hit to 1 on the last
assert.strictEqual(L.hitProg(1,5),0);assert.strictEqual(L.hitProg(5,5),1);assert.strictEqual(L.hitProg(3,5),0.5);assert.strictEqual(L.hitProg(1,1),1);
// the menu button opens the pause sheet; the world stops
const menuB=doc.getElementById('menub');assert(!menuB.classList.contains('hide'),'menu button shows');
menuB.dispatchEvent(new g.w.Event('pointerdown',{bubbles:true}));
assert(ui.paused&&ui.menuOpen&&!doc.getElementById('pause').classList.contains('hide'),'pause sheet open');
assert(menuB.classList.contains('hide')||(frame(1),menuB.classList.contains('hide')),'menu button hides while the sheet is open');
const t0=ui.clock.t;frame(60);assert.strictEqual(ui.clock.t,t0,'game clock stops while paused');
// sound toggle
doc.getElementById('psound').click();assert(!ui.Sfx.on&&!doc.getElementById('ptog').classList.contains('on'),'sound off');
assert.strictEqual(g.snap().opts.sound,false,'sound setting is saved');
doc.getElementById('psound').click();assert(ui.Sfx.on,'sound back on');doc.getElementById('psound').click();
// start over asks first; No keeps the island
doc.getElementById('pnew').click();assert(!doc.getElementById('pconfirm').classList.contains('hide')&&doc.getElementById('pmain').classList.contains('hide'),'asks before starting over');
doc.getElementById('pno').click();assert(!ui.wiping&&doc.getElementById('pconfirm').classList.contains('hide'),'No goes back');
doc.getElementById('pgo').click();assert(!ui.paused&&!ui.menuOpen,'Keep playing closes it');
frame(10);assert(ui.clock.t>t0,'clock runs again');
// keyboard: P opens it, Esc closes it
g.key('p',true);g.key('p',false);assert(ui.paused,'P pauses');g.key('Escape',true);g.key('Escape',false);assert(!ui.paused,'Esc closes');
// hit pips: chop a tree and they count up
const A=ui.actor,tr=ui.trees.filter(t=>t.isl===0&&t.s.state==='up').sort((a,b)=>Math.hypot(a.x-A.pos.x,a.z-A.pos.z)-Math.hypot(b.x-A.pos.x,b.z-A.pos.z))[0];
// stand next to it
const gg=ui.islands[0].g,nb=[[1,0],[-1,0],[0,1],[0,-1]].map(([dc,dr])=>({c:tr.cell.c+dc,r:tr.cell.r+dr})).find(k=>L.walkTile(gg,k.c,k.r));
const p=L.center(gg,nb.c,nb.r);A.pos.x=p.x;A.pos.z=p.z;frame(3);
const tap=()=>{g.key(' ',true);g.key(' ',false);};
let seen=0;for(let i=0;i<200&&tr.s.state==='up';i++){if(!ui.swing.on)tap();frame();if(ui.pip&&ui.pip.h===tr){seen=Math.max(seen,doc.querySelectorAll('#pips i.f').length);}}
assert(tr.s.state!=='up','tree felled');
assert.strictEqual(seen,L.axeHits(ui.kit),'pips filled one per hit, all of them by the last');
assert(doc.getElementById('pips').classList.contains('done'),'last hit marks them done');
frame(80);assert(!doc.getElementById('pips').classList.contains('on'),'pips fade away');
// tips: felling a tree leads to the gear tip once it's quiet
doc.getElementById('hint').classList.add('off');frame(80);
assert(ui.told.gearTip&&/Gear/.test(doc.getElementById('hint').textContent),'gear tip after the first tree ('+doc.getElementById('hint').textContent+')');
// a tap on the bubble hides it
doc.getElementById('hint').dispatchEvent(new g.w.Event('pointerdown',{bubbles:true}));assert(doc.getElementById('hint').classList.contains('off'),'tap hides the tip');
const s=g.snap();assert(s.tips.includes('gearTip')&&s.tips.includes('felled'),'tips seen are saved');
// show tips again clears them
g.key('p',true);g.key('p',false);doc.getElementById('ptips').click();assert(!ui.told.gearTip&&!ui.menuOpen,'tips come back');
// a reload with saved tips doesn't show them again
const g2=boot({tips:['gearTip','dragTip','bench'],opts:{sound:false}});
assert(g2.ui.told.gearTip&&g2.ui.told.bench&&!g2.ui.Sfx.on,'tips seen and sound off come back');
// start over: confirm, then the next save is an empty island (sound setting kept)
const g3=boot({bar:[{id:'wood',n:20},null,null,null,null],day:4,tips:['bench']});
g3.key('p',true);g3.key('p',false);g3.doc.getElementById('pnew').click();
assert(/brand new island/.test(g3.doc.getElementById('pask').textContent));
g3.doc.getElementById('pyes').click();assert(g3.ui.wiping,'starting over');
const e=g3.snap();assert(!e.bar&&!e.day&&!e.tips&&e.opts,'the save is now a fresh island ('+JSON.stringify(e)+')');
const g4=boot(e);assert(g4.ui.clock.day===1&&g4.ui.L.countOf(g4.ui.bar,'wood')===0&&!g4.ui.told.bench,'and it loads as a brand new game');
[g,g2,g3,g4].forEach(x=>assert.deepStrictEqual(x.errs,[]));
}, 180_000);
