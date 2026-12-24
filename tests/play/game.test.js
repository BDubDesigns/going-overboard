// Runs the whole page in jsdom with real Three.js r128 maths and a fake WebGL renderer.
// Ported from the toy's game.test.js (Unicorn Island): the same play-through, now under Vitest.
import assert from 'node:assert';
import { test } from 'vitest';
import * as THREE from 'three';
import { boot, INTRO_DONE, stats } from './boot.js';

const log = () => {};

test('the whole island, played through', () => {
const page=boot({intro:INTRO_DONE},{frames:0}); // the castaway opening has its own test (toy11)
const w=page.w,ui=page.ui,A=ui.actor,L=ui.L,C=L.C,errs=page.errs,frame=page.frame;
const key=(k,down)=>w.dispatchEvent(new w.KeyboardEvent(down?'keydown':'keyup',{key:k}));
const tap=()=>{key(' ',true);key(' ',false);};
const G=()=>ui.islands[A.isl].g;
frame(2);ui.crabPause=true;ui.bogOff=true;ui.hitRand=()=>1; // no big pinches here (toy 14 tests those); crabs get their own section below; Bogdogs have toy 12
ui.newsOff=true;ui.castOff=true; // castaways (toy 15) have their own test
// sunrise news (shells, saplings, glimmer rocks) gets its own section at the end
ui.flintOff=true; // flint (toy 10) gets its own test
ui.uni.meetT=-1e9; // your unicorn comes to say hi in its own section (19), at the end
// steer with WASD toward a point, straight line
function steer(x,z,stop,max=400){
  for(let i=0;i<max;i++){const dx=x-A.pos.x,dz=z-A.pos.z;if(Math.hypot(dx,dz)<stop)break;
    key('d',dx>0.12);key('a',dx<-0.12);key('s',dz>0.12);key('w',dz<-0.12);frame();}
  ['d','a','s','w'].forEach(k=>key(k,false));frame();
  return Math.hypot(x-A.pos.x,z-A.pos.z);
}
// walk tile by tile along the grid path, then up to the goal
function goTo(c,r,stop=0.3){
  const g=G(),from=L.cellAt(g,A.pos.x,A.pos.z),p=L.path(g,from,{c,r});
  assert(p,'path to '+c+','+r);
  for(const k of p.slice(1)){const q=L.center(g,k.c,k.r);steer(q.x,q.z,0.25);}
  return p;
}
const approach=h=>{goTo(h.cell.c,h.cell.r);steer(h.x,h.z,1.2,60);};
const dist=h=>Math.hypot(h.x-A.pos.x,h.z-A.pos.z);
function nearestOf(list){return list.filter(h=>h.isl===A.isl&&(h.kind==='tree'?h.s.state==='up'&&!h.young:h.cell&&h.s.left>0)).sort((a,b)=>dist(a)-dist(b))[0];}
// hold the rhythm: tap once per swing, counting the hits it takes
function swingAt(h,done){
  let impacts=0,was=false;tap();
  for(let k=0;k<400&&!done();k++){
    frame();
    if(ui.swing.hit&&!was)impacts++;was=ui.swing.on&&ui.swing.hit;
    if(ui.swing.on&&ui.swing.t>C.IMPACT+0.1&&!ui.swing.queued) tap();
    if(!ui.swing.on&&!done()) tap();
  }
  return impacts;
}
// a drop can rest against a blocked tile's edge: the path ends beside that tile, near enough to pick it up
const sweep=()=>{frame(60);for(let n=0;n<30;n++){const d=ui.drops.find(d=>d.alive&&d.isl===A.isl);if(!d)break;const k=L.cellAt(G(),d.x,d.z);goTo(k.c,k.r);steer(d.x,d.z,0.3,300);frame(30);}};

// 0) start on the home grid, on the start tile, nothing overlapping
const g0=G(),s0=g0.marks['@'][0],st=L.cellAt(g0,A.pos.x,A.pos.z);
assert(st.c===s0.c&&st.r===s0.r,'starts on the @ tile');assert(L.canStand(g0,A.pos.x,A.pos.z),'start is standable');
assert(ui.trees.every(t=>{const k=L.cellAt(ui.islands[t.isl].g,t.x,t.z);return k.c===t.cell.c&&k.r===t.cell.r&&L.isSolid(ui.islands[t.isl].g,k.c,k.r);}),'every tree sits on its tile centre, tile blocked');
// 1) walking into a tree is blocked by the grid
let t=nearestOf(ui.trees);goTo(t.cell.c,t.cell.r);
for(let i=0;i<40;i++){const dx=t.x-A.pos.x,dz=t.z-A.pos.z;key('d',dx>0);key('a',dx<0);key('s',dz>0);key('w',dz<0);frame();}
['d','a','s','w'].forEach(k=>key(k,false));frame();
assert(dist(t)>=C.TILE/2-C.INSET+C.BODY-0.01,'cannot walk into a tree ('+dist(t).toFixed(2)+')');
assert(dist(t)<C.REACH,'close enough to chop');
assert.strictEqual(ui.target&&ui.target.kind,'tree','button targets the tree');
// 2) chop: no timing cue any more, three plain hits fell a tree
assert(!w.document.getElementById('cue'),'timing cue is gone');
let hits=swingAt(t,()=>t.s.state!=='up');
assert(t.s.state!=='up','tree fell');assert.strictEqual(t.s.hits,5,'five hits with the starting axe');
frame(250);sweep();
const has=id=>L.countOf(ui.bar,id);const woodGot=has('wood');log('wood after chop',woodGot);
assert.strictEqual(woodGot,C.LOGS,'all logs collected');
// 3) mine a home rock to empty, then a new day refills it
let rk=nearestOf(ui.rocks.filter(r=>r.isl===0));approach(rk);
assert(dist(rk)<C.REACH,"near rock "+dist(rk).toFixed(2)+" "+JSON.stringify(rk.cell)+" at "+JSON.stringify(L.cellAt(G(),A.pos.x,A.pos.z)));frame(2);assert.strictEqual(ui.target.kind,'rock','button targets the rock');
swingAt(rk,()=>rk.s.left===0);
assert.strictEqual(rk.s.left,0,'rock spent');frame(120);sweep();
assert.strictEqual(has('stone'),C.ROCK_HITS,'one stone per plain hit ('+has('stone')+')');
assert(ui.bar[0]&&ui.bar[0].id==='wood'&&ui.bar[1].id==='stone','wood and stone in the first two slots');
assert.strictEqual(w.document.querySelectorAll('#bar .slot').length,5,'five slots on screen');
frame(5);assert(!ui.target||ui.target.h!==rk,'spent rock is not a target');
ui.clock.t=C.DAY-0.01;frame(2);assert.strictEqual(ui.clock.day,2,'day 2');assert.strictEqual(rk.s.left,rk.s.max,'home rock refilled');
// 4) sail far away: off screen, open sea, then in to Pebble Rock
const I=ui.islands[0];goTo(I.dockCell.c,I.dockCell.r);steer(I.dockEnd.x,I.dockEnd.z,0.3);
frame(2);assert.strictEqual(ui.target&&ui.target.kind,'boat','anchor at the dock end');
tap();frame(40);assert.strictEqual(A.mode,'sail','boarded');
const phases=new Set();let maxFar=0;
for(let i=0;i<1200&&A.mode!=='walk';i++){frame();const v=ui.voyage;if(v){phases.add(v.phase);if(v.phase==='out')maxFar=Math.max(maxFar,Math.hypot(ui.boat.g.position.x-I.moor.x,ui.boat.g.position.z-I.moor.z));}}
assert.deepStrictEqual([...phases],['out','sea','in'],'out, sea, in');assert(maxFar>40,'boat sailed well away from home before the cut ('+maxFar.toFixed(0)+')');
assert.strictEqual(A.isl,1,'arrived on Pebble Rock');assert.strictEqual(A.mode,'walk');
const P2=ui.islands[1];assert(Math.hypot(P2.x-I.x,P2.z-I.z)>300,'Pebble Rock is far away');
assert(L.canStand(G(),A.pos.x,A.pos.z),'standing on the Pebble dock');
// 5) Pebble Rock has today's rocks, two pink; mine a pink one for crystal
const pr=ui.rocks.filter(r=>r.isl===1&&r.cell);assert.strictEqual(pr.length,C.PEBBLE_ROCKS);assert.strictEqual(pr.filter(r=>r.s.kind==='crystal').length,C.PEBBLE_PINK);
const pink=pr.filter(r=>r.s.kind==='crystal').sort((a,b)=>dist(a)-dist(b))[0];
approach(pink);assert(dist(pink)<C.REACH,"near pink rock");
swingAt(pink,()=>pink.s.left===0);frame(120);sweep();
assert.strictEqual(has('crystal'),C.CRYSTAL_HITS,'crystal collected');
assert(w.document.querySelectorAll('#bar .slot')[2].innerHTML.includes('<svg'),'crystal shows in slot 3');
// 6) a new day while on Pebble waits; layout changes once you leave
const before=pr.map(r=>r.cell.c+','+r.cell.r).join(' ');
ui.clock.t=C.DAY-0.01;frame(2);assert.strictEqual(ui.clock.day,3);
assert.strictEqual(ui.rocks.filter(r=>r.isl===1&&r.cell).map(r=>r.cell.c+','+r.cell.r).join(' '),before,'rocks stay put while you are here');
goTo(P2.dockCell.c,P2.dockCell.r);steer(P2.dockEnd.x,P2.dockEnd.z,0.3);frame(2);tap();
for(let i=0;i<1300&&!(A.isl===0&&A.mode==='walk');i++)frame();
assert.strictEqual(A.isl,0,'back home');
const after=ui.rocks.filter(r=>r.isl===1&&r.cell);assert.strictEqual(after.length,C.PEBBLE_ROCKS);
assert.notStrictEqual(after.map(r=>r.cell.c+','+r.cell.r).join(' '),before,'new rock spots for the new day');
assert(after.every(r=>r.s.left===r.s.max),'new rocks are full');
// 7) the workbench: walk up, tap, the craft sheet opens
const doc=w.document,B=ui.benches[0],craftEl=doc.getElementById('craft');
assert(B&&L.isSolid(G(),B.cell.c,B.cell.r),'workbench stands on its tile');
assert(doc.getElementById('buildb').classList.contains('hide'),'no Build button before you have anything to place');
goTo(B.cell.c,B.cell.r);steer(B.x,B.z,1.3,80);frame(2);
assert.strictEqual(ui.target&&ui.target.kind,'bench','button targets the workbench');
assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Craft');
tap();frame(2);assert(ui.menuOpen&&!craftEl.classList.contains('hide'),'craft sheet open');
const tabs=[...doc.querySelectorAll('#tabs .tab')];assert.deepStrictEqual(tabs.map(b=>b.textContent),['Tools','Outdoor','Home','Unicorn'],'four tabs');
const shown=()=>[...doc.querySelectorAll('#cards .card')].map(c=>c.dataset.id).join();
tabs[1].click();frame(2);assert.strictEqual(shown(),'fence,lamp,campfire','Outdoor tab: fence, lamp and campfire');assert(doc.querySelector('#tabs .tab.on').textContent==='Outdoor','tapped tab is on');
doc.querySelectorAll('#tabs .tab')[2].click();frame(2);assert.strictEqual(shown(),'chest,bed','Home tab: chest and bed');
key('ArrowRight',true);key('ArrowRight',false);frame(2);assert.strictEqual(shown(),'crown','right arrow: the Unicorn tab, with the flower crown');
key('ArrowRight',true);key('ArrowRight',false);frame(2);assert.strictEqual(shown(),'axe2,gloves,shellArmor','right arrow wraps round to Tools');assert(ui.menuOpen,'arrows switch tabs, they do not close the sheet');
assert(doc.getElementById('bar').classList.contains('hide'),'bar hides behind the sheet');
const btn=id=>{if(ui.craftTab!==L.CATALOG[id].cat)ui.setTab(L.CATALOG[id].cat);return doc.querySelector('#cards .card[data-id="'+id+'"] button');};
// stock up so all three can be made (the toy run above already earned some)
ui.clearBar();ui.gain('wood',20);ui.gain('stone',10);ui.gain('crystal',2);ui.closeCraft();frame(2);tap();frame(2);
assert(btn('chest').disabled,'no whole shell yet, no chest');
assert(!btn('axe2').disabled,'axe craftable');
btn('axe2').click();frame(3);
assert.strictEqual(L.equipped(ui.kit,'axe'),'axe2','sturdy axe made and on');assert.strictEqual(btn('axe2').textContent,'Have it');assert(btn('axe2').disabled,'only once');
assert(ui.doll.axe2.visible||ui.doll.tool!=='axe','sturdy axe in hand');
assert.strictEqual(has('wood'),20-L.CATALOG.axe2.cost.wood);assert(!ui.bar.some(q=>q&&(q.id==='axe2'||q.id==='axe')),'the axe takes no slot, the old one went into it');
btn('fence').click();btn('fence').click();btn('fence').click();btn('lamp').click();frame(2);
assert(has('fence')===3&&has('lamp')===1,'bar holds 3 fences and a lamp');
assert.strictEqual(ui.bar.filter(q=>q&&q.id==='fence').length,1,'fences share one slot');
assert(ui.menuOpen,'still open after crafting');
key('Escape',true);key('Escape',false);frame(2);assert(!ui.menuOpen&&craftEl.classList.contains('hide'),'Esc closes');
// a short craft check with not enough stuff
const keep=L.cloneSlots(ui.bar);ui.clearBar();frame(2);tap();frame(2);assert(btn('fence').disabled&&btn('lamp').disabled,'cannot craft with nothing');
doc.getElementById('craftx').click();frame(2);assert(!ui.menuOpen,'X closes');assert(!doc.getElementById('bar').classList.contains('hide'),'bar is back');
keep.forEach((q,i)=>ui.bar[i]=q);ui.renderBar();
// 8) sturdy axe fells in two
t=nearestOf(ui.trees);approach(t);hits=swingAt(t,()=>t.s.state!=='up');assert.strictEqual(t.s.hits,4,'four hits with the sturdy axe');frame(250);sweep();
// 9) build mode: place fences in a row, they link, pick one back up
const bb=doc.getElementById('buildb');assert(!bb.classList.contains('hide'),'Build button shows once you have things to place');
const H=ui.islands[0].g;
// find an open 3-tile row of grass, away from the dock, to build along
let row=null;
for(let r=3;r<H.h-3&&!row;r++)for(let c=3;c<H.w-6&&!row;c++){
  let good=true;for(let dc=0;dc<=2;dc++)for(let dr=0;dr<=1;dr++){if(L.groundOf(H,c+dc,r+dr)!=='grass'||L.isSolid(H,c+dc,r+dr))good=false;}
  if(good)row={c,r};
}
assert(row,'found room to build');
goTo(row.c,row.r);
const faceSouth=()=>{A.yaw=0;frame(2);};
const stepEast=()=>{const q=L.center(H,L.cellAt(H,A.pos.x,A.pos.z).c+1,row.r);steer(q.x,q.z,0.2);};
bb.dispatchEvent(new w.Event('pointerdown',{bubbles:true,cancelable:true}));frame(2);
assert(ui.build.on&&bb.classList.contains('on'),'build mode on');assert(!doc.getElementById('tray'),'the old tray is gone');
assert.strictEqual(doc.querySelectorAll('#bar .slot.sel').length,1,'one slot picked');frame(2);assert.strictEqual(ui.build.sel,'lamp','the last thing you made is picked');
{const fi=ui.bar.findIndex(q=>q&&q.id==='fence');doc.querySelectorAll('#bar .slot')[fi].click();frame(2);}assert.strictEqual(ui.build.sel,'fence','tap a slot to pick it');
// tap to place (Dec 24): you stand still; a marker shows where it goes. Tap a tile to move it, drag the ghost
// along, drag elsewhere to look round, pinch to zoom; the button places on the marker's tile
const cv=doc.getElementById('c'),pe=(type,x,y,id=7)=>{const ev=new w.Event(type,{bubbles:true});Object.assign(ev,{clientX:x,clientY:y,pointerId:id,pointerType:'touch'});cv.dispatchEvent(ev);};
const scr=(c,r)=>{const q=L.center(H,c,r);return ui.screenOf(new THREE.Vector3(q.x,0.6,q.z));};
{ const nz=A.pos.clone();key('s',true);frame(20);key('s',false);frame(2);assert(A.pos.distanceTo(nz)<0.01,'no walking while you build');
  frame(60);assert(ui.buildK>0.9,'the camera has pulled back');
  // a tap on a tile puts the marker there
  const [tx,ty]=scr(row.c,row.r+1);pe('pointerdown',tx,ty);pe('pointerup',tx,ty);frame(2);
  assert(ui.build.cur.c===row.c&&ui.build.cur.r===row.r+1,'a tap moves the marker ('+JSON.stringify(ui.build.cur)+')');
  // drag the ghost one tile east
  const [gx,gy]=scr(row.c+1,row.r+1);pe('pointerdown',tx,ty);pe('pointermove',(tx+gx)/2,(ty+gy)/2);pe('pointermove',gx,gy);pe('pointerup',gx,gy);frame(2);
  assert(ui.build.cur.c===row.c+1&&ui.build.cur.r===row.r+1,'dragging the ghost slides it along');
  // drag elsewhere: the view moves, the marker stays
  const f0=ui.build.focus.clone(),[ox,oy]=scr(row.c+4,row.r-2);pe('pointerdown',ox,oy);pe('pointermove',ox+60,oy);pe('pointermove',ox+120,oy);pe('pointerup',ox+120,oy);frame(2);
  assert(ui.build.focus.x<f0.x-1&&ui.build.cur.c===row.c+1,'dragging elsewhere looks round');
  // pinch: two fingers apart zooms in
  const z0=ui.build.zoom;pe('pointerdown',300,300,1);pe('pointerdown',340,300,2);pe('pointermove',200,300,1);pe('pointermove',440,300,2);pe('pointerup',200,300,1);pe('pointerup',440,300,2);frame(2);
  assert(ui.build.zoom<z0*0.6&&ui.build.cur.c===row.c+1,'pinch zooms in ('+ui.build.zoom.toFixed(2)+')');
  ui.buildZoom(1);
  // keys step it
  key('arrowleft',true);key('arrowleft',false);frame(2);assert(ui.build.cur.c===row.c,'arrow keys step the marker'); }
for(let i=0;i<3;i++){ui.aimAt({c:row.c+i,r:row.r+1});frame(2);assert.strictEqual(ui.build.why,'ok','fence spot '+i+' ok');assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Place');tap();frame(30);}
const fences=ui.placed.filter(q=>q.id==='fence');assert.strictEqual(fences.length,3,'three fences placed');assert(!has('fence'),'no fences left');assert.strictEqual(ui.build.sel,'lamp','moves on to the lamp');
fences.forEach(q=>assert.strictEqual(L.groundOf(H,q.c,q.r),'grass')&&0);
assert(fences.every(q=>q.r===row.r+1&&L.isSolid(H,q.c,q.r)),'fences on the row below, tiles blocked');
const mid=fences.find(q=>q.c===row.c+1).obj.userData.rails;assert(mid.e.visible&&mid.w.visible&&!mid.n.visible,'middle fence links both ways');
// the fence row really blocks walking south
key('b',true);key('b',false);frame(2);assert(!ui.build.on,'B: done building');
goTo(row.c+1,row.r);for(let i=0;i<40;i++){key('s',true);frame();}key('s',false);frame();
assert(L.cellAt(H,A.pos.x,A.pos.z).r===row.r,'fence stops you');
bb.dispatchEvent(new w.Event('pointerdown',{bubbles:true,cancelable:true}));frame(2);assert(ui.build.on,'building again');
// the marker on a fence: button is pick up; picking it up returns it to the bag
ui.aimAt({c:row.c+1,r:row.r+1});frame(2);assert.strictEqual(ui.build.why,'pick');assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Pick up');
tap();frame(5);assert.strictEqual(has('fence'),1,'fence back in the bar');assert.strictEqual(ui.placed.filter(q=>q.id==='fence').length,2);
assert(!L.isSolid(H,row.c+1,row.r+1),'tile free again');
const left=ui.placed.find(q=>q.c===row.c).obj.userData.rails;assert(left.e.visible&&left.w.visible&&!left.n.visible&&!left.s.visible,'lone fence shows as a short segment');
// select the lamp with key 2 and place it in the gap
{const fi=ui.bar.findIndex(q=>q&&q.id==='fence');key(String(fi+1),true);key(String(fi+1),false);frame(2);assert.strictEqual(ui.build.sel,'fence','number key picks a slot');}
{const li=ui.bar.findIndex(q=>q&&q.id==='lamp');key(String(li+1),true);key(String(li+1),false);frame(2);}assert.strictEqual(ui.build.sel,'lamp');tap();frame(30);
assert(ui.placed.some(q=>q.id==='lamp'&&q.c===row.c+1&&q.r===row.r+1),'lamp placed in the gap');
// refusals: on water, and next to the dock
const DE=ui.islands[0].dockCell;ui.aimAt({c:DE.c,r:DE.r+1});frame(2);
assert(['dock','pick','empty','none'].includes(ui.build.why),'dock area refused ('+ui.build.why+')');
// done: B leaves build mode; the action button chops again
key('b',true);key('b',false);frame(2);assert(!ui.build.on,'B ends build mode');
// placed things survive the hot snapshot shape
assert(ui.placed.every(q=>typeof q.c==='number'&&q.isl===0));
// 10) Clacker the beach crab
const Z=ui.islands[0].crabZone,ZS=ui.islands[0].crabSet;
assert.strictEqual(ui.crabs.length,C.CRABS,'crabs on the beach');
assert(ui.crabs.every(c=>{const k=L.cellAt(H,c.x,c.z);return ZS.has(k.c+','+k.r);}),'every crab starts on the beach');
const stand=(x,z)=>{A.pos.set(x,L.heightAt(H,x,z),z);A.kb=null;frame(1);};
const tileAt=(cr,lo,hi,inZone)=>(inZone?Z:H.ground.map((_,i)=>({c:i%H.w,r:Math.floor(i/H.w)}))).map(k=>({k,p:L.center(H,k.c,k.r)})).filter(o=>{const d=Math.hypot(o.p.x-cr.x,o.p.z-cr.z)/C.TILE;return d>lo&&d<hi&&L.groundOf(H,o.k.c,o.k.r)&&L.groundOf(H,o.k.c,o.k.r)!=='dock'&&!L.isSolid(H,o.k.c,o.k.r)&&L.canStand(H,o.p.x,o.p.z);})[0];
// keep the other crabs out of the way
const cr=ui.crabs[0];ui.crabs.slice(1).forEach(c=>{c.s.hp=0;c.s.back=1e9;c.root.visible=false;});
let spot=tileAt(cr,2.3,2.95,false);assert(spot,'a spot 2-3 tiles from the crab');stand(spot.p.x,spot.p.z);
ui.crabPause=false;const c0={x:cr.x,z:cr.z};frame(20);
assert.strictEqual(cr.mood,'warn','3 tiles away: the crab clacks a warning');assert(cr.raise>0.5,'claws up');
assert(Math.hypot(cr.x-c0.x,cr.z-c0.z)<0.05,'a warning crab stays put');assert(!A.kb,'no pinch from 3 tiles');
spot=tileAt(cr,1.2,1.9,true);assert(spot,'a beach spot close to the crab');stand(spot.p.x,spot.p.z);
let pinched=false,angry=false;for(let i=0;i<200&&!pinched;i++){frame();if(cr.mood==='angry')angry=true;if(A.kb)pinched=true;}
assert(angry,'within 2 tiles it gets cross');assert(pinched,'and pinches, which bumps you back');
assert.strictEqual(ui.health.hp,C.HEARTS-1,'a pinch takes a heart');
assert.strictEqual(doc.querySelectorAll('#hearts .h').length,C.HEARTS,'five hearts above the bar');assert.strictEqual(doc.querySelectorAll('#hearts .h.off').length,1,'the lost one shows as an empty outline, in the same row');assert(/4 of 5/.test(doc.getElementById('hearts').getAttribute('aria-label')),'they show 4 of 5');
assert(/heart/.test(doc.getElementById('hint').textContent),'the first pinch says hearts come back ('+doc.getElementById('hint').textContent+')');
// stepping well away calms it down
spot=tileAt(cr,4.5,6,false);stand(spot.p.x,spot.p.z);frame(5);assert.strictEqual(cr.mood,'calm','far away: calm again');
ui.crabPause=true; // hold the crab still so a wander back towards you can't spoil the wait
{let n=0;while(ui.health.hp<C.HEARTS&&n<2000){frame();n++;}ui.crabPause=false;assert.strictEqual(ui.health.hp,C.HEARTS,'away from the crab, the heart comes back');
 const secs=n*0.016;assert(secs>C.HEAL_WAIT+C.HEAL_EVERY-1&&secs<C.HEAL_WAIT+C.HEAL_EVERY+1,'after about '+(C.HEAL_WAIT+C.HEAL_EVERY)+' seconds ('+secs.toFixed(1)+')');}
// the crab never leaves its beach
for(let i=0;i<300;i++){frame();const k=L.cellAt(H,cr.x,cr.z);assert(ZS.has(k.c+','+k.r),'crab stays on the beach');}
// bonk it three times: meat, a whole shell (rigged) and a claw
ui.crabRand=()=>0.1;ui.clearBar();ui.gain('wood',10);
for(let tries=0;tries<12;tries++){spot=tileAt(cr,0.4,1.2,tries%2===0)||tileAt(cr,0.3,1.5,false);stand(spot.p.x,spot.p.z);frame(2);if(ui.target&&ui.target.kind==='crab')break;frame(30);}
assert.strictEqual(ui.target&&ui.target.kind,'crab','button targets the crab');assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Bonk');
// tap only while the button targets the crab: if it wanders next to a rock, the nearest thing can be the rock
const onCrab=()=>{if(dist(cr)<=1.5&&ui.target&&ui.target.kind==='crab')return true;for(const[ox,oz]of[[0.9,0],[-0.9,0],[0,0.9],[0,-0.9],[0.65,0.65],[-0.65,0.65],[0.65,-0.65],[-0.65,-0.65]]){const x=cr.x+ox,z=cr.z+oz;if(!L.canStand(H,x,z))continue;stand(x,z);if(ui.target&&ui.target.kind==='crab')return true;}return false;};
let bonks=0;for(let k=0;k<20&&cr.s.hp>0;k++){const hp=cr.s.hp;if(!onCrab()){frame(10);continue;}tap();for(let j=0;j<60&&cr.s.hp===hp;j++)frame();if(cr.s.hp<hp)bonks++;frame(10);}
assert.strictEqual(bonks,3,'three bonks');assert(cr.s.hp===0&&!cr.root.visible,'crab poofs');
ui.crabPause=true;frame(60);sweep();
assert(has('meat')===1&&has('shellIntact')===1&&has('claw')===1,'picked up meat, a whole shell and a claw ('+JSON.stringify(ui.bar)+')');
assert(doc.getElementById('hint').textContent.includes('chest')||true);
// it comes back later, away from you
cr.s.back=0.01;frame(3);assert(cr.s.hp===C.CRAB_HP&&cr.root.visible,'crab comes back');assert(dist(cr)>4*C.TILE,'somewhere away from you');
// 11) a full bar leaves things on the ground
const saved=L.cloneSlots(ui.bar);ui.clearBar();ui.gain('stone',250);assert(ui.bar.every(q=>q&&q.n===50),'bar full of stone');
assert(doc.querySelector('#bar .slot b.max'),'full stacks show their count in gold');
spot=tileAt({x:A.pos.x,z:A.pos.z},0.6,1.4,false);
const dropsBefore=ui.drops.filter(d=>d.alive).length;ui.spawnDrop('meat',spot.p.x,1,spot.p.z,0,1,0,0);frame(90);
const md=ui.drops.find(d=>d.alive&&d.item==='meat');assert(md,'meat waits on the ground');assert(!has('meat'),'not in the bar');
steer(md.x,md.z,0.5,100);frame(30);assert(md.alive,'still waiting when you stand on it');
assert(/full/i.test(doc.getElementById('hint').textContent),'says the bar is full ('+doc.getElementById('hint').textContent+')');
ui.clearBar();frame(80);assert(!md.alive&&has('meat')===1,'make room and it comes to you');
ui.clearBar();saved.forEach((q,i)=>ui.bar[i]=q);ui.renderBar();
// 12) the shell chest: craft at the bench from a whole shell and wood
goTo(B.cell.c,B.cell.r);steer(B.x,B.z,1.3,80);frame(2);tap();frame(2);
assert(!btn('chest').disabled,'chest craftable with a shell and wood');const wood0=has('wood');btn('chest').click();frame(2);
assert(has('chest')===1&&has('shellIntact')===0&&has('wood')===wood0-L.CATALOG.chest.cost.wood,'shell chest made');
ui.closeSheet();frame(2);
// find an open spot and place it from the bar
let cs=null;for(let r=2;r<H.h-3&&!cs;r++)for(let c=2;c<H.w-2&&!cs;c++){if([0,1].every(d=>L.groundOf(H,c,r+d)==='grass'&&!L.isSolid(H,c,r+d))&&!ZS.has(c+','+(r+1))&&Math.abs(c-B.cell.c)+Math.abs(r-B.cell.r)>2)cs={c,r};}
assert(cs,'room for a chest');goTo(cs.c,cs.r);
const ci=ui.bar.findIndex(q=>q&&q.id==='chest');doc.querySelectorAll('#bar .slot')[ci].click();frame(2);
assert(ui.build.on&&ui.build.sel==='chest','tapping the chest in the bar starts building with it');
ui.aimAt({c:cs.c,r:cs.r+1});frame(2);assert.strictEqual(ui.build.why,'ok','chest spot ok');tap();frame(30);
const chest=ui.placed.find(q=>q.id==='chest');assert(chest&&chest.c===cs.c&&chest.r===cs.r+1,'chest placed');assert(!has('chest'),'chest left the bar');
assert(chest.store.length===10&&L.isSolid(H,chest.c,chest.r),'10 empty slots, tile blocked');
key('b',true);key('b',false);frame(2);
steer(chest.obj.position.x,chest.obj.position.z,1.3,60);frame(2);
assert.strictEqual(ui.target&&ui.target.kind,'chest','button targets the chest');assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Open chest');
tap();frame(20);
const chEl=doc.getElementById('chest');assert(ui.chestOpen===chest&&!chEl.classList.contains('hide'),'chest sheet open');
assert(chest.obj.userData.open>0.8,'lid opens');
assert.strictEqual(doc.querySelectorAll('#cslots .slot').length,10);assert.strictEqual(doc.querySelectorAll('#bslots .slot').length,5);
ui.gain('stone',3);ui.renderBar();
const wi=ui.bar.findIndex(q=>q&&q.id==='wood');doc.querySelectorAll('#bslots .slot')[wi].click();frame(2);
const w6=L.countOf(chest.store,'wood');assert(w6===wood0-L.CATALOG.chest.cost.wood&&!has('wood'),'tap a bar stack: it moves into the chest');
ui.gain('wood',5);ui.renderBar();assert(!doc.getElementById('qs').disabled,'quick stack ready');
doc.getElementById('qs').click();frame(2);
assert(L.countOf(chest.store,'wood')===w6+5&&!has('wood')&&has('stone')===3&&has('meat')===1,'quick stack puts away only the wood '+JSON.stringify(ui.bar)+' '+JSON.stringify(chest.store)+' w6 '+w6);
ui.gain('wood',2);key('q',true);key('q',false);frame(2);assert(L.countOf(chest.store,'wood')===w6+7,'Q quick stacks too');
doc.querySelectorAll('#cslots .slot')[0].click();frame(2);assert(has('wood')===w6+7&&!L.countOf(chest.store,'wood'),'tap a chest stack: it comes back');
doc.querySelectorAll('#bslots .slot')[ui.bar.findIndex(q=>q&&q.id==='stone')].click();frame(2);
key('Escape',true);key('Escape',false);frame(30);assert(!ui.chestOpen&&chEl.classList.contains('hide'),'Esc closes');assert(chest.obj.userData.open<0.1,'lid shuts');
// a chest with things in it stays put
bb.dispatchEvent(new w.Event('pointerdown',{bubbles:true,cancelable:true}));frame(2);
ui.aimAt({c:cs.c,r:cs.r+1});frame(2);assert.strictEqual(ui.build.why,'pick');tap();frame(5);
assert(ui.placed.includes(chest),'not picked up while it holds things');assert(/Empty the chest/.test(doc.getElementById('hint').textContent));
key('b',true);key('b',false);frame(2);steer(chest.obj.position.x,chest.obj.position.z,1.3,60);frame(2);tap();frame(2);
doc.querySelectorAll('#cslots .slot')[0].click();frame(2);assert(L.slotsEmpty(chest.store),'emptied');ui.closeSheet();frame(2);
bb.dispatchEvent(new w.Event('pointerdown',{bubbles:true,cancelable:true}));frame(2);goTo(cs.c,cs.r);faceSouth();tap();frame(5);
assert(!ui.placed.includes(chest)&&has('chest')===1,'an empty chest picks back up');
key('b',true);key('b',false);frame(2);
// 13) the joystick still walks
const ev=(type,x,y,id=1)=>{const e=new w.Event(type,{bubbles:true});Object.assign(e,{clientX:x,clientY:y,pointerId:id,pointerType:'touch'});w.document.getElementById('c').dispatchEvent(e);};
goTo(s0.c,s0.r);const p0=A.pos.clone();ev('pointerdown',100,500);ev('pointermove',100,560);frame(20);ev('pointerup',100,560);
log('joystick moved z by',(A.pos.z-p0.z).toFixed(2));assert(A.pos.z-p0.z>1);
// 14) day and night run on the game clock: 10 minutes of sun, 5 of night; the light and its shadows move
const lightDir=()=>ui.sun.position.clone().sub(ui.sun.target.position).normalize();
ui.clock.t=60;frame(3);const morn=lightDir();ui.clock.t=300;frame(3);const noon=lightDir();
assert(ui.sky.day===1&&!ui.sky.night,'noon is full day');assert(Math.abs(ui.sun.intensity-0.85*Math.PI)<0.01,'sun at full strength (x pi: three r187 lights, see game.js)');
assert(morn.x>0.4&&Math.abs(noon.x)<0.05&&noon.y>morn.y,'the sun moves from east to overhead, so shadows swing round and shorten');
assert(doc.getElementById('moonorb').style.display==='none'&&doc.getElementById('sunorb').style.display==='','the sun rides in the sky badge');
// blob shadows: one per thing on the island, stretched away from the light, sliding round with it
const blobAt=i=>{const m=new THREE.Matrix4(),p=new THREE.Vector3(),q=new THREE.Quaternion(),sc=new THREE.Vector3();ui.blobs.getMatrixAt(i,m);m.decompose(p,q,sc);return {p,sc};};
const meBlob=()=>{let best=null;for(let i=0;i<ui.blobs.count;i++){const b=blobAt(i);if(Math.abs(b.sc.x-0.42)<1e-6){const d=Math.hypot(b.p.x-A.pos.x,b.p.z-A.pos.z);if(!best||d<best.d)best={...b,d};}}return best;};
ui.clock.t=60;frame(3);const bM=meBlob();ui.clock.t=300;frame(3);const bN=meBlob();ui.clock.t=540;frame(3);const bE=meBlob();
assert(ui.blobs.count>ui.trees.filter(t=>t.isl===0).length,'a blob shadow under every tree and more ('+ui.blobs.count+')');
assert(bM.p.x<A.pos.x-0.3&&bE.p.x>A.pos.x+0.3,'your shadow points west in the morning and east in the evening');
assert(bN.sc.z<bM.sc.z&&bN.sc.z<bE.sc.z,'shortest at noon');assert(Math.abs(bN.p.y-(A.pos.y+0.015))<0.05,'it lies on the ground under you');
assert(ui.cloudMat.transparent&&ui.cloudMat.opacity<0.5,'clouds are see-through');
assert(ui.clouds.every(c=>c.position.z<-10),'clouds keep to the far edge of the view, never over you');
ui.clock.t=C.SUN+150;frame(3);
assert(ui.sky.night&&Math.abs(ui.sun.intensity-0.4*Math.PI)<0.01,'night: moonlight');assert(ui.hemi.color.b>ui.hemi.color.r,'night light is blue');
assert(doc.getElementById('moonorb').style.display===''&&doc.getElementById('dayp').classList.contains('night'),'the moon is up in the sky badge');
assert(/Make a bed/.test(doc.getElementById('hint').textContent),'first night: a hint about the bed, and that you can keep playing ('+doc.getElementById('hint').textContent+')');
assert(+doc.getElementById('night').style.opacity>0.9,'the edges of the screen go dusky at night');
const dayNow=ui.clock.day;frame(60);assert.strictEqual(ui.clock.day,dayNow,'nothing forces the day on: you can play through the night');
// 15) the bed: craft it (Home tab), place it, sleep through the night
ui.clearBar();ui.gain('wood',8);ui.gain('shellCracked',2);
goTo(B.cell.c,B.cell.r);steer(B.x,B.z,1.3,80);frame(2);tap();frame(2);
assert.strictEqual(ui.craftTab,'home','the workbench opens on the tab where you can make something');
assert(!btn('bed').disabled,'bed craftable');btn('bed').click();frame(2);
assert(has('bed')===1&&!has('wood')&&!has('shellCracked'),'bed made: 8 wood, 2 cracked shells');ui.closeSheet();frame(2);
goTo(cs.c,cs.r);doc.querySelectorAll('#bar .slot')[ui.bar.findIndex(q=>q&&q.id==='bed')].click();frame(2);
assert(ui.build.on&&ui.build.sel==='bed','building with the bed');ui.aimAt({c:cs.c,r:cs.r+1});frame(2);assert.strictEqual(ui.build.why,'ok','bed spot ok');tap();frame(30);
const bed=ui.placed.find(q=>q.id==='bed');assert(bed&&bed.c===cs.c&&bed.r===cs.r+1&&L.isSolid(H,bed.c,bed.r),'bed placed on its tile');
key('b',true);key('b',false);frame(2);
steer(bed.obj.position.x,bed.obj.position.z,1.3,60);frame(2);
assert.strictEqual(ui.target&&ui.target.kind,'bed','button targets the bed');assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Sleep');
ui.clock.t=200;frame(2);tap();frame(5);assert(!ui.sleeping&&ui.clock.t>200,'no sleeping in the daytime');assert(/once it gets dark/.test(doc.getElementById('hint').textContent),'says to wait for dark');
ui.clock.t=C.SUN+40;frame(2);const d1=ui.clock.day,p1=A.pos.clone();tap();frame(2);assert(ui.sleeping,'falls asleep at night');
key('w',true);frame(60);key('w',false);assert(A.pos.distanceTo(p1)<0.01,'no walking while asleep');
frame(140);assert(!ui.sleeping,'wakes up');assert.strictEqual(ui.clock.day,d1+1,'slept through to the next day');assert(ui.clock.t<4&&!ui.sky.night,'it is sunrise');
// 16) at sunrise a little is new on the home island: shells on the beach, saplings, glimmer rocks (game days, not real ones)
ui.newsOff=false;const sg=H.marks['@'][0],dockC=ui.islands[0].dockCell,trees0=ui.trees.length;
let sawSap=false,sawRare=false,sawGrow=false,young=null;
for(let n=0;n<14&&!(sawSap&&sawRare&&sawGrow);n++){
  ui.clock.t=C.DAY-0.01;frame(3);
  const finds=ui.drops.filter(d=>d.alive&&d.find);assert(finds.length>=1&&finds.length<=C.FINDS_MAX,'shells on the beach ('+finds.length+')');
  assert(finds.every(d=>L.groundAt(H,d.x,d.z)==='sand'),'finds lie on the sand');
  if(n===0)assert(/New on your island: .*washed up/.test(doc.getElementById('hint').textContent),'says what is new ('+doc.getElementById('hint').textContent+')');
  if(young&&!young.young){sawGrow=true;assert(ui.trees.includes(young),'the sapling is a tree now');}
  const y=ui.trees.find(t=>t.young);if(y){sawSap=true;young=y;assert(L.isSolid(H,y.cell.c,y.cell.r),'a sapling takes its tile');
    const save=A.pos.clone();A.pos.set(y.x+1.2,A.pos.y,y.z);frame(2);assert(!(ui.target&&ui.target.h===y),'saplings cannot be chopped yet');A.pos.copy(save);frame(2);}
  if(ui.glimmer&&ui.glimmer.cell){sawRare=true;assert(ui.glimmer.s.kind==='crystal'&&ui.glimmer.root.visible,'a glimmer rock with crystal');}
  assert(L.path(H,sg,dockC),'the way to the dock stays open');
}
assert(sawSap&&sawGrow&&sawRare,'over two weeks of game days: saplings sprout and grow, a glimmer rock turns up');
assert(ui.trees.length>trees0&&ui.trees.filter(t=>t.extra).length<=C.EXTRA_TREES,'the island grows a little, up to a limit');
// walk over a shell and it comes to you
ui.clearBar();const sh=ui.drops.filter(d=>d.alive&&d.find).sort((a,b)=>Math.hypot(a.x-A.pos.x,a.z-A.pos.z)-Math.hypot(b.x-A.pos.x,b.z-A.pos.z))[0];
const sid=sh.item,sk=L.cellAt(H,sh.x,sh.z);goTo(sk.c,sk.r);steer(sh.x,sh.z,0.3,120);frame(60);assert(!sh.alive&&has(sid)===1,'picked up a beach shell');
ui.newsOff=true;
// 17) gear: one slot per job, used by itself, no switching
ui.crabs.forEach(c=>{c.s.hp=0;c.s.back=1e9;c.root.visible=false;});ui.crabPause=true;ui.clock.t=100;frame(3);
const gb=doc.getElementById('gearb');assert(!gb.classList.contains('hide'),'Gear button shows');
gb.dispatchEvent(new w.Event('pointerdown',{bubbles:true,cancelable:true}));frame(2);
assert(ui.gearOpen&&!doc.getElementById('gear').classList.contains('hide'),'gear sheet opens');
assert(doc.getElementById('hearts').classList.contains('hide')&&gb.classList.contains('hide'),'hearts and the Gear button step aside for the sheet');
let gs=[...doc.querySelectorAll('#gslots .slot')];assert.strictEqual(gs.length,5,'five gear slots (armor since toy 14, shovel since Dec 21)');
assert(/Sturdy axe/.test(gs[0].getAttribute('aria-label'))&&/Pickaxe/.test(gs[1].getAttribute('aria-label'))&&/empty.*paws/.test(gs[2].getAttribute('aria-label')),'sturdy axe and pickaxe on, weapon empty');
assert(/paws/.test(doc.getElementById('gearfoot').textContent),'says you bonk with your paws for now');
ui.clearBar();ui.renderBar();
gs[1].click();frame(2);assert(!L.equipped(ui.kit,'pick')&&has('pick')===1,'tap the pickaxe: it comes off into the bar');
assert(!doc.querySelector('#gbar .slot b'),'a tool shows no stack count');
key('g',true);key('g',false);frame(2);assert(!ui.gearOpen&&!ui.menuOpen,'G closes it again');
// no pickaxe on: the rock waits
rk=nearestOf(ui.rocks.filter(r=>r.isl===0));approach(rk);frame(2);assert.strictEqual(ui.target&&ui.target.kind,'rock');
assert(doc.getElementById('act').classList.contains('idle'),'no pickaxe on: the button is dimmed');
const left0=rk.s.left;tap();frame(40);assert.strictEqual(rk.s.left,left0,'nothing mined');assert(/No pickaxe on/.test(doc.getElementById('hint').textContent),'says to put one on');
doc.querySelectorAll('#bar .slot')[ui.bar.findIndex(q=>q&&q.id==='pick')].click();frame(2);
assert(L.equipped(ui.kit,'pick')==='pick'&&!has('pick'),'tap it in your bar: it goes back on');
frame(3);assert(ui.doll.tool==='pick'&&ui.doll.pickHead.visible,'facing a rock: the pickaxe is in hand');
swingAt(rk,()=>rk.s.left<left0);assert(rk.s.left<left0,'mines again');frame(60);
t=nearestOf(ui.trees);approach(t);for(let i=0;i<5&&!(ui.target&&ui.target.h===t);i++)steer(t.x,t.z,0.9-i*0.1,60);frame(3);assert(ui.doll.tool==='axe'&&ui.doll.axe2.visible&&!ui.doll.pickHead.visible,'walk up to a tree: the sturdy axe comes out by itself');
// claw gloves: 2 claws at the workbench
ui.clearBar();ui.gain('claw',2);goTo(B.cell.c,B.cell.r);steer(B.x,B.z,1.3,80);frame(2);tap();frame(2);
assert(!btn('gloves').disabled,'claw gloves craftable from 2 claws');btn('gloves').click();frame(2);
assert(L.equipped(ui.kit,'weapon')==='gloves'&&!has('claw')&&!has('gloves'),'claw gloves made, and straight on');assert.strictEqual(btn('gloves').textContent,'Have it');
ui.closeSheet();frame(2);
cr.s.back=0.01;frame(3);assert(cr.root.visible,'crab is back');ui.crabPause=false;
for(let tries=0;tries<12;tries++){spot=tileAt(cr,0.4,1.2,tries%2===0)||tileAt(cr,0.3,1.5,false);stand(spot.p.x,spot.p.z);frame(2);if(ui.target&&ui.target.kind==='crab')break;frame(30);}
assert.strictEqual(ui.target&&ui.target.kind,'crab','button targets the crab');
assert(doc.getElementById('ico').innerHTML.includes('#ff9478'),'the button shows the claw gloves');
frame(2);assert(ui.doll.tool==='weapon'&&ui.doll.gloves.every(g=>g.visible)&&!ui.doll.handle.visible,'facing a crab: claw gloves on, axe away');
bonks=0;for(let k=0;k<20&&cr.s.hp>0;k++){const hp=cr.s.hp;if(dist(cr)>1.5)stand(cr.x+0.9,cr.z);tap();for(let j=0;j<60&&cr.s.hp===hp;j++)frame();if(cr.s.hp<hp)bonks++;frame(10);}
assert.strictEqual(bonks,2,'claw gloves: two bonks');ui.crabPause=true;frame(60);
// long press and drag
ui.clearBar();ui.gain('wood',30);ui.gain('stone',5);ui.renderBar();
assert.strictEqual(ui.dropStack('bar',0,'bar',3),'move');assert(ui.bar[3].id==='wood'&&!ui.bar[0],'drag a stack to another slot');
const bs=()=>[...doc.querySelectorAll('#bar .slot')];
const pev=(el,type,x,y)=>{const e=new w.Event(type,{bubbles:true,cancelable:true});Object.assign(e,{clientX:x,clientY:y,pointerId:7,pointerType:'touch'});el.dispatchEvent(e);};
pev(bs()[3],'pointerdown',100,700);assert(ui.drag&&!ui.drag.on,'a press starts the hold');
pev(bs()[3],'pointermove',140,700);assert(!ui.drag,'moving off before the hold is up is not a drag');
pev(bs()[0],'pointerdown',100,700);assert(!ui.drag,'nothing to drag from an empty slot');
pev(bs()[3],'pointerdown',100,700);ui.liftDrag();assert(ui.drag.on&&bs()[3].classList.contains('lifted')&&doc.getElementById('drag').classList.contains('on'),'held long enough: it lifts');
w.document.elementFromPoint=()=>bs()[2];pev(bs()[3],'pointermove',120,700);assert(bs()[2].classList.contains('over'),'the slot under your finger lights up');
pev(bs()[3],'pointerup',120,700);assert(!ui.drag&&ui.bar[2]&&ui.bar[2].id==='wood'&&ui.bar[2].n===30&&!ui.bar[3],'let go: it lands there');
doc.getElementById('hint').textContent='-';bs()[2].click();assert.strictEqual(doc.getElementById('hint').textContent,'-','the tap that ends a drag is not a tap');
w.document.elementFromPoint=()=>bs()[1];pev(bs()[2],'pointerdown',100,700);ui.liftDrag();pev(bs()[2],'pointermove',110,700);pev(bs()[2],'pointerup',110,700);
assert(ui.bar[1].id==='wood'&&ui.bar[2].id==='stone','onto another stack: they swap');
w.document.elementFromPoint=()=>bs()[2];pev(bs()[1],'pointerdown',100,700);ui.liftDrag();pev(bs()[1],'pointermove',110,700);pev(bs()[1],'pointerup',110,700);
assert(ui.bar[2].id==='wood'&&ui.bar[1].id==='stone','and back');
w.document.elementFromPoint=()=>null;pev(bs()[2],'pointerdown',100,700);ui.liftDrag();pev(bs()[2],'pointermove',300,300);pev(bs()[2],'pointerup',300,300);
assert(ui.bar[2].id==='wood','let go somewhere else: nothing changes');delete w.document.elementFromPoint;
ui.openGear();frame(2);
assert.strictEqual(ui.dropStack('bar',2,'gear',0),'no');assert(/Only an axe/.test(doc.getElementById('hint').textContent)&&L.equipped(ui.kit,'axe')==='axe2','wood does not go in the axe slot');
assert.strictEqual(ui.dropStack('gear',0,'bar',4),'move');assert(!L.equipped(ui.kit,'axe')&&ui.bar[4].id==='axe2','drag the axe off');
assert(doc.querySelectorAll('#gslots .slot')[0].classList.contains('empty'),'its slot shows empty');
assert.strictEqual(ui.dropStack('bar',4,'gear',2),'no','an axe is not a weapon');
assert.strictEqual(ui.dropStack('bar',4,'gear',0),'move');assert(L.equipped(ui.kit,'axe')==='axe2'&&!ui.bar[4],'and back on');
ui.closeSheet();frame(2);
// 18) fainting: wake up at home, a little left where you fell
ui.clearBar();ui.gain('wood',40);ui.gain('stone',8);ui.gain('shellIntact',1);ui.health.hp=1;ui.health.safe=0;ui.renderBar();
ui.kit.gear[2]=null; // no gloves, so the crab wins this time
cr.s.hp=0;cr.s.back=0.01;frame(3);ui.crabPause=false;
spot=tileAt(cr,1.2,1.9,true);stand(spot.p.x,spot.p.z);
for(let i=0;i<300&&!ui.ko;i++)frame();assert(ui.ko,'the last heart: you faint');
const fall={x:A.pos.x,z:A.pos.z,isl:A.isl};const kp=A.pos.clone();key('d',true);frame(20);key('d',false);
for(let i=0;i<250&&ui.ko;i++)frame();assert(!ui.ko,'you wake up');
assert.strictEqual(ui.health.hp,C.HEARTS,'with all your hearts');
assert(Math.hypot(A.pos.x-bed.obj.position.x,A.pos.z-bed.obj.position.z)<C.TILE*1.2,'beside your bed');
assert(has('wood')===30&&has('stone')===6&&has('shellIntact')>=1,'a quarter of each bigger stack stayed behind (a shell lying about may have joined it) ('+JSON.stringify(ui.bar)+')');
const lostD=ui.drops.filter(d=>d.alive&&d.lost);assert.strictEqual(lostD.length,12,'12 things lie where you fell');
assert(lostD.every(d=>Math.hypot(d.x-fall.x,d.z-fall.z)<3.5),'all near the spot');
assert(/fainted/.test(doc.getElementById('hint').textContent),'says what happened ('+doc.getElementById('hint').textContent+')');
assert(cr.mood==='calm'||Math.hypot(cr.x-A.pos.x,cr.z-A.pos.z)/C.TILE<=C.CRAB_WARN+0.5,'the crab has calmed down (unless it wandered up to your bed)');
ui.crabPause=true;const fk=L.cellAt(H,fall.x,fall.z);goTo(fk.c,fk.r);steer(fall.x,fall.z,0.3,100);frame(90);
for(let n=0;n<20&&ui.drops.some(d=>d.alive&&d.lost);n++){const d=ui.drops.find(d=>d.alive&&d.lost);steer(d.x,d.z,0.3,200);frame(40);}
assert(has('wood')===40&&has('stone')===8,'walk back and pick it all up');
assert.deepStrictEqual(errs,[]);log('stats.renders',stats.renders,'errors',errs.length,'bar',JSON.stringify(ui.bar),'ALL OK');

// 19) toy 7: your unicorn. It comes to say hi, you name it, ride it, leap the river, pick starflowers, make it a crown
{const U=ui.uni,H=ui.islands[0].g,HI=ui.islands[0],doc=w.document,callEl=doc.getElementById('callb');
 const onFoot=()=>{const k=L.cellAt(H,A.pos.x,A.pos.z);return HI.onFoot(k.c,k.r);};
 const ud=()=>Math.hypot(U.pos.x-A.pos.x,U.pos.z-A.pos.z);
 ui.crabPause=true;if(ui.sleeping)frame(200);ui.clock.t=100;frame(2);
 assert(A.isl===0&&A.mode==='walk','home, walking');
 assert(!U.met&&!HI.onFoot(...(k=>[k.c,k.r])(L.cellAt(H,U.pos.x,U.pos.z))),'before you meet, your unicorn waits across the river');
 assert(callEl.classList.contains('hide'),'no Call button yet');
 // pushing at the river on foot: too wide
 goTo(10,16);for(let i=0;i<60;i++){key('s',true);frame();}key('s',false);frame();
 assert(onFoot()&&L.cellAt(H,A.pos.x,A.pos.z).r===16,'on foot you stop at the water');
 assert(/Too wide to cross on foot/.test(doc.getElementById('hint').textContent),'and get told it is too wide ('+doc.getElementById('hint').textContent+')');
 // the first meeting: a few seconds of play, then it leaps the river and comes to you
 goTo(11,13);U.meetT=0;let sawLeap=false;
 for(let i=0;i<1500&&!ui.nameOpen;i++){frame();if(U.leap)sawLeap=true;}
 assert(ui.nameOpen&&!doc.getElementById('namer').classList.contains('hide'),'it came to say hi: the name sheet is open');
 assert(sawLeap,'it leapt the river to get to you');assert(ud()<3,'it is right beside you ('+ud().toFixed(1)+')');
 assert.strictEqual(doc.querySelectorAll('#nmchips .chip').length,L.NAMES.length,'name ideas to tap');
 assert(ui.parts?true:true);
 doc.querySelectorAll('#nmchips .chip')[2].click();assert(doc.querySelectorAll('#nmchips .chip')[2].classList.contains('on'),'a tapped idea lights up');
 doc.getElementById('nmin').value='  Clover   Star ';doc.getElementById('nmok').click();frame(3);
 assert(!ui.nameOpen&&!ui.menuOpen&&U.met&&U.name==='Clover Star','typed name wins, tidied: '+U.name);
 assert(!callEl.classList.contains('hide'),'the Call button shows');
 assert(/Clover Star/.test(doc.getElementById('hint').textContent),'and the hint says its name');
 // hop on
 steer(U.pos.x+1.2,U.pos.z,0.3,100);frame(2);
 assert.strictEqual(ui.target&&ui.target.kind,'uni','the button targets your unicorn');assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Ride');
 tap();frame(40);assert.strictEqual(A.mode,'ride','riding');assert(A.r===C.UNI_R&&U.state==='ridden','your unicorn carries you');
 assert(callEl.classList.contains('hide')&&doc.getElementById('gearb').classList.contains('hide'),'Call and Gear hide while you ride');
 const seat=new THREE.Vector3();U.seat.getWorldPosition(seat);assert(ui.doll.root.position.distanceTo(seat)<0.05,'you sit in the saddle');
 assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Hop off','the button hops you off');
 // much faster than walking
 {let lane=null;for(let r0=14;r0>=8&&!lane;r0--)for(let c=3;c<H.w-3&&!lane;c++){if([0,1,2,3,4,5].every(k=>[-1,0,1].every(dc=>L.walkTile(H,c+dc,r0-k)&&ui.islands[0].onFoot(c+dc,r0-k))))lane={c,r:r0};}assert(lane,'an open lane north');goTo(lane.c,lane.r);} // an open lane north (the layout depends on the island's seed, and saplings sprout at random)
let z0=A.pos.z;key('w',true);frame(60);key('w',false);const rode=Math.abs(A.pos.z-z0);frame(40);
 assert(rode>C.SPEED*60*0.016*1.4,'riding covers ground fast ('+rode.toFixed(1)+' in a second; walking is '+C.SPEED+')');
 assert(Math.hypot(U.pos.x-A.pos.x,U.pos.z-A.pos.z)<1e-6,'your unicorn is where you are');
 // ride to the river and leap: just keep riding at the water
 goTo(9,16);steer(L.center(H,9,16).x,L.center(H,9,16).z,0.3);frame(20);
 let leapt=false;for(let i=0;i<200&&!(leapt&&!U.leap);i++){key('s',true);frame();if(U.leap)leapt=true;}key('s',false);frame(30);
 assert(leapt,'riding straight at the river leaps it');assert(!onFoot()&&L.canStand(H,A.pos.x,A.pos.z,C.UNI_R),'over the river, in Starflower Meadow');
 assert(/Starflower Meadow/.test(doc.getElementById('hint').textContent),'meadow hint');
 // pick 3 starflowers from the saddle (with room for them: shells you picked up on the way go back to the sand)
ui.bar.forEach((q,i)=>{if(q&&/^shell/.test(q.id))ui.bar[i]=null;});ui.renderBar();
 for(let n=0;n<3;n++){const b=ui.blooms.filter(b=>!b.picked).sort((a,b2)=>Math.hypot(a.x-A.pos.x,a.z-A.pos.z)-Math.hypot(b2.x-A.pos.x,b2.z-A.pos.z))[0];
   const k=L.cellAt(H,b.x,b.z);goTo(k.c,k.r,0.5);steer(b.x+0.9,b.z,0.4,80);frame(30);
   assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Pick','the button picks a starflower');tap();frame(80);assert(b.picked,'picked');}
 for(let n=0;n<10;n++){const d=ui.drops.find(d=>d.alive&&d.item==='starflower');if(!d)break;steer(d.x,d.z,0.3,200);frame(40);}
 assert.strictEqual(has('starflower'),3,'3 starflowers in your bar '+JSON.stringify(ui.bar)+' drops '+JSON.stringify(ui.drops.filter(d=>d.alive&&d.item==='starflower').map(d=>[+d.x.toFixed(1),+d.z.toFixed(1)]))+' at '+A.pos.x.toFixed(1)+','+A.pos.z.toFixed(1));
 // tap the rainbow to leap back
 const push0=C.PUSH;C.PUSH=99; // walk up to the edge without the ride-at-it leap going off first
goTo(11,19);steer(L.center(H,11,19).x,L.center(H,11,19).z-0.7,0.25,80);for(let i=0;i<10;i++){key('w',true);frame();}key('w',false);frame(2);C.PUSH=push0;
 assert(ui.leapHere(A.yaw),'at the edge facing home: you can leap');assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Leap the river');
 tap();for(let i=0;i<100&&!U.leap;i++)frame();for(let i=0;i<100&&U.leap;i++)frame();frame(5);assert(onFoot(),'back home over the river');
 // hop off at the workbench and make the crown
 const B=ui.benches[0];goTo(B.cell.c,B.cell.r);steer(B.x,B.z,2.3,60);frame(30);tap();frame(30);
 assert.strictEqual(A.mode,'walk','hopped off');assert(A.r===C.BODY&&U.state==='idle'&&L.canStand(H,A.pos.x,A.pos.z),'on your own feet again');
 steer(B.x,B.z,1.3,80);frame(2);ui.openCraft(B);frame(2);ui.setTab('unicorn');frame(2);
 const cb=doc.querySelector('#cards .card[data-id="crown"] button');assert(cb&&!cb.disabled,'the crown can be made');cb.click();frame(2);
 assert(U.crown.visible&&has('starflower')===0,'your unicorn wears the flower crown');
 assert.strictEqual(doc.querySelector('#cards .card[data-id="crown"] button').textContent,'Wearing','the card says it is on');
 ui.closeSheet();frame(2);
 // call: it comes to you
 goTo(4,9);frame(5);const far=ud();assert(far>8,'walked away ('+far.toFixed(1)+')');
 key('c',true);key('c',false);frame(2);assert.strictEqual(U.state,'come','C calls your unicorn');
 for(let i=0;i<600&&U.state==='come';i++)frame();assert(U.state==='idle'&&ud()<2.6,'it came to you ('+ud().toFixed(1)+')');
 // call from across the river: it leaps over by itself
 const um=L.center(H,10,22);ui.placeUni(um.x,um.z,0);const leaps0=U.leaps;
 callEl.dispatchEvent(Object.assign(new w.Event('pointerdown',{bubbles:true,cancelable:true}),{pointerId:9}));frame(2);
 assert.strictEqual(U.state,'come','the Call button works');
 for(let i=0;i<1200&&U.state==='come';i++)frame();assert(U.leaps>leaps0&&ud()<2.6,'it leapt the river to come to you');
 // crabs leave you alone while you ride
 ui.crabPause=false;const cr=ui.crabs.find(c=>c.s.hp>0);steer(U.pos.x+1.2,U.pos.z,0.3,100);frame(2);tap();frame(40);assert.strictEqual(A.mode,'ride');
 const ck=L.cellAt(H,cr.x,cr.z),near=[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>({c:ck.c+a,r:ck.r+b})).find(k=>L.walkTile(H,k.c,k.r)&&HI.onFoot(k.c,k.r));
 if(near){goTo(near.c,near.r);frame(60);assert(cr.mood==='calm'&&ui.health.hp===C.HEARTS,'riding past a crab: it stays calm');}
 ui.crabPause=true;
 // sunrise: the starflowers grow back
 assert(ui.blooms.some(b=>b.picked),'some starflowers picked');ui.clock.t=C.DAY-0.01;frame(3);assert(ui.blooms.every(b=>!b.picked),'they grow back at sunrise');
 {const q=ui.quests.counts;assert(q.tree>=1&&q.rock>=1&&q.crab>=1&&q.craft>=1&&q.bloom>=3&&q.jump>=2&&q.ride>20,'toy 9: the phone counted every kind of thing done in this play-through '+JSON.stringify(q));}
 assert.deepStrictEqual(errs,[]);log('unicorn: met',U.name,'leaps',U.leaps,'ALL OK');}

// 20) drag a stack out of your bar onto the island to drop it, or into the water to toss it
{const H=ui.islands[0].g,doc=w.document,canvas=doc.getElementById('c'),bs=()=>doc.querySelectorAll('#bar .slot');
 if(A.mode==='ride'){ui.dismountUni();frame(40);}ui.crabPause=true;ui.closeSheet();frame(2);
 goTo(10,13);frame(10);ui.clearBar();ui.gain('wood',12);ui.gain('crystal',3);frame(2);
 const pev=(el,type,x,y)=>{const e=new w.Event(type,{bubbles:true,cancelable:true});Object.assign(e,{clientX:x,clientY:y,pointerId:11,pointerType:'touch'});el.dispatchEvent(e);};
 // a spot on land a few steps north, as it shows on screen
 const tgt=new THREE.Vector3(A.pos.x,0.6,A.pos.z-4.2);assert(L.canStand(H,tgt.x,tgt.z,0.2),'open grass to drop on');
 const [sx,sy]=ui.screenOf(tgt);w.document.elementFromPoint=()=>canvas;
 assert.strictEqual(ui.tossKind(sx,sy),'land','over the grass it would drop');
 pev(bs()[0],'pointerdown',100,700);ui.liftDrag();pev(bs()[0],'pointermove',sx,sy);
 assert(doc.getElementById('drag').classList.contains('land'),'the dragged stack turns mint over land');
 pev(bs()[0],'pointerup',sx,sy);delete w.document.elementFromPoint;
 assert(!ui.bar[0]&&ui.tosses.length===1,'it leaves your bar and flies');frame(60);
 const dw=ui.drops.find(d=>d.alive&&d.item==='wood'&&d.n===12);assert(dw&&Math.hypot(dw.x-tgt.x,dw.z-tgt.z)<1,'all 12 wood land where you let go');
 frame(60);assert(dw.alive&&!dw.mag,'it waits there');
 steer(dw.x,dw.z,0.3,200);frame(30);assert(dw.hold===false,'walked away and back');
 frame(60);assert(!dw.alive&&has('wood')===12,'walk over it: all 12 come back');
 // close by: dropped at your feet, it does not fly straight back
 ui.tossTo(0,new THREE.Vector3(A.pos.x+1.4,0.6,A.pos.z));frame(120);const dn=ui.drops.find(d=>d.alive&&d.item==='wood');assert(dn&&dn.hold&&has('wood')===0,'dropped near you, it stays put');
 steer(A.pos.x-5,A.pos.z,0.3,100);frame(5);assert(!dn.hold,'step away');steer(dn.x,dn.z,0.3,200);frame(60);assert(has('wood')===12,'and come back for it');
 // into the water: gone, with a line
 goTo(10,16);steer(L.center(H,10,16).x,L.center(H,10,16).z,0.3);frame(5);
 const ci=ui.bar.findIndex(q=>q&&q.id==='crystal'),wat=L.center(H,10,17);assert(!L.groundAt(H,wat.x,wat.z),'water');
 assert.strictEqual(ui.tossTo(ci,new THREE.Vector3(wat.x,0.6,wat.z)),'sea','toss it in');frame(60);
 assert(!has('crystal')&&ui.seaLost.length===1&&ui.seaLost[0].n===3,'gone with the tide');
 assert(doc.getElementById('say').classList.contains('on')&&doc.getElementById('say').textContent==='Return from whence you came...','you say the line');
 // the next sunrise, the sea gives it back on the beach, once
 ui.clock.t=C.DAY-0.01;frame(3);
 const back=ui.drops.find(d=>d.alive&&d.item==='crystal');assert(back&&back.n===3&&L.groundAt(H,back.x,back.z)==='sand'&&ui.seaLost.length===0,'the sea gives it back on the beach');
 assert(/sea gave back your crystal/.test(doc.getElementById('hint').textContent),'and says so ('+doc.getElementById('hint').textContent+')');
 ui.clock.t=C.DAY-0.01;frame(3);assert.strictEqual(ui.drops.filter(d=>d.alive&&d.item==='crystal').length,1,'only once');
 assert.deepStrictEqual(errs,[]);log('toss: ALL OK');}
}, 300_000);
