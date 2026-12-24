// The rules (src/core/rules.ts), checked one by one. Ported from the toy's logic.test.js (Unicorn Island).
import assert from 'node:assert';
import { test } from 'vitest';
import { createRules } from '../../src/core/rules';
import { data } from './boot.js';

test('rules', () => {
const L=createRules(data),C=L.C;
// a saved kit with its missing parts filled, as src/core/save.ts fills them
const kitFrom=o=>L.kitFrom(o&&{gear:[],wear:[],dur:{},...o});
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
// joystick
let v=L.joyVec(0,0);ok(v.m===0,'zero');v=L.joyVec(200,0);ok(Math.abs(v.m-1)<1e-9&&v.kx===C.JOY_R,'clamp');v=L.joyVec(3,0);ok(v.m===0,'deadzone');

// ---- grid ----
const g=L.makeGrid(['~~~~~','~ggg~','~gTg~','~ggg~','~~D~~'],0,0);
ok(g.w===5&&g.h===5,'size');
let p=L.center(g,2,2);ok(Math.abs(p.x)<1e-9&&Math.abs(p.z)<1e-9,'centre tile at origin');
let k=L.cellAt(g,p.x,p.z);ok(k.c===2&&k.r===2,'cellAt inverts center');
k=L.cellAt(g,p.x+C.TILE*0.49,p.z-C.TILE*0.49);ok(k.c===2&&k.r===2,'cellAt inside tile');
for(let r=0;r<5;r++)for(let c=0;c<5;c++){const q=L.center(g,c,r),kk=L.cellAt(g,q.x,q.z);ok(kk.c===c&&kk.r===r,'roundtrip '+c+','+r);}
ok(L.groundOf(g,0,0)===null&&L.groundOf(g,1,1)==='grass'&&L.groundOf(g,2,4)==='dock','ground types');
ok(L.heightAt(g,p.x,p.z)===L.HEIGHT.grass,'height');
// standing: a walker must keep all of its body on land
const t11=L.center(g,1,1);
ok(L.canStand(g,t11.x,t11.z),'stand on grass');
ok(!L.canStand(g,t11.x-C.TILE/2+C.BODY*0.5,t11.z),'body hangs over water');
// blockers: tree tile marked solid; its inset box blocks, the margin does not
L.g=g;(g.marks.T||[]).forEach(q=>L.setSolid(g,q.c,q.r,true));
ok(L.isSolid(g,2,2),'tree solid');
ok(!L.canStand(g,p.x,p.z),'cannot stand in a tree');
ok(L.canStand(g,p.x+C.TILE/2-C.INSET+C.BODY+0.01,p.z+C.TILE),'can pass beside the tree');
// sliding: walk diagonally into the tree's side and keep moving along it
const sx=p.x-C.TILE,sz=p.z+0.2;let m=L.move(g,sx,sz,sx+1.2,sz-0.3);
ok(m[0]===sx&&m[1]<sz,'blocked on x, slides on z');
m=L.move(g,t11.x,t11.z,t11.x-1.5,t11.z);ok(m[0]===t11.x,'stops at the coast');
// paths go around blockers and end beside a solid goal
let pa=L.path(g,{c:1,r:1},{c:3,r:3});ok(pa&&pa.length===5&&pa.every(q=>!L.isSolid(g,q.c,q.r)),'path around tree');
pa=L.path(g,{c:1,r:2},{c:2,r:2});ok(pa.length===1,'beside a solid goal already');
ok(L.reachCount(g,1,1)===L.openCount(g),'all open tiles reachable');
ok(!L.spaced(g,1,1)&&L.spaced(g,0,4),'spacing check');

// ---- the real maps ----
for(const name of ['home','pebble']){
  const M=L.MAPS[name],G=L.makeGrid(M,0,0);
  ok(M.every(r=>r.length===M[0].length),name+' rows even');
  ['T','R','W','P','Q'].forEach(ch=>(G.marks[ch]||[]).forEach(q=>L.setSolid(G,q.c,q.r,true)));
  for(const ch of ['T','R','W','P','Q'])(G.marks[ch]||[]).forEach(q=>ok(L.spaced(G,q.c,q.r),name+' '+ch+' at '+q.c+','+q.r+' has a one-tile gap'));
  const D=G.marks.D,B=G.marks.B;ok(D&&D.length>=2&&B&&B.length===1,name+' has a dock and a mooring');
  const end=D.find(d=>Math.abs(d.c-B[0].c)+Math.abs(d.r-B[0].r)===1);ok(end,name+' mooring sits beside a dock end');
  if(name==='home'){
    // on foot you reach everything this side of the river; on your unicorn, everything
    const riv=new Set(G.marks.r.map(k=>k.c+','+k.r)),isR=(c,r)=>riv.has(c+','+r),foot=L.landFrom(G,end.c,end.r);
    let meadow=0;for(let r=0;r<G.h;r++)for(let c=0;c<G.w;c++)if(L.walkTile(G,c,r)&&!foot[c+','+r]){meadow++;ok(L.uniPath(G,isR,end,{c,r}),'your unicorn can get to meadow tile '+c+','+r);}
    ok(meadow>=40,'Starflower Meadow is across the river ('+meadow+' open tiles)');
    ok(L.reachCount(G,end.c,end.r)===L.openCount(G)-meadow,'home: every open tile this side of the river reachable from the dock');
    ok(G.marks['*'].length>=5&&G.marks['*'].every(k=>!foot[k.c+','+k.r]),'starflowers grow only across the river');
    ok(G.marks.U.length===1&&!foot[G.marks.U[0].c+','+G.marks.U[0].r],'your unicorn first waits across the river');
    ok(G.marks.r.every(k=>!L.groundOf(G,k.c,k.r)),'the river is water');
  } else ok(L.reachCount(G,end.c,end.r)===L.openCount(G),name+': every open tile reachable from the dock');
  if(name==='home'){ok(G.marks['@'].length===1,'start');ok(G.w*G.h>=22*18,'home is bigger');ok(G.marks.R.length>=3,'home rocks');ok(G.marks.W&&G.marks.W.length===1,'one workbench');
    const s0=G.marks['@'][0],wb=G.marks.W[0];ok(Math.abs(s0.c-wb.c)+Math.abs(s0.r-wb.r)<=3,'workbench is near the start');}
  if(name==='pebble'){
    const seen=new Set();
    for(let day=1;day<=30;day++){
      const G2=L.makeGrid(M,0,0);(G2.marks.T||[]).forEach(q=>L.setSolid(G2,q.c,q.r,true));
      const s=L.rockSpots(G2,day,C.PEBBLE_ROCKS,C.PEBBLE_PINK,D);
      ok(s.length===C.PEBBLE_ROCKS,'day '+day+' has '+C.PEBBLE_ROCKS+' rocks (got '+s.length+')');
      ok(s.filter(q=>q.kind==='crystal').length===C.PEBBLE_PINK,'pink rocks');
      s.forEach(q=>{ok(L.groundOf(G2,q.c,q.r)==='stone','on stone');ok(L.spaced(G2,q.c,q.r),'rock spaced');L.setSolid(G2,q.c,q.r,true);});
      ok(L.reachCount(G2,end.c,end.r)===L.openCount(G2),'day '+day+' nothing walled off');
      ok(s.every(q=>Math.abs(q.c-end.c)>1||Math.abs(q.r-end.r)>2),'dock kept clear');
      seen.add(s.map(q=>q.c+','+q.r).join(' '));
      const again=L.rockSpots(L.makeGrid(M,0,0),day,C.PEBBLE_ROCKS,C.PEBBLE_PINK,D);
    }
    ok(seen.size>=25,'layouts change from day to day ('+seen.size+' different in 30 days)');
    const a=L.rockSpots(L.makeGrid(M,0,0),5,9,2,D),b=L.rockSpots(L.makeGrid(M,0,0),5,9,2,D);ok(JSON.stringify(a)===JSON.stringify(b),'same day, same layout');
  }
}

// ---- mining and the day ----
let rk=L.newRock('stone'),got=0;
for(let i=0;i<C.ROCK_HITS;i++){const h=L.hitRock(rk);got+=h.n;ok(h.item==='stone','stone');ok(h.spent===(i===C.ROCK_HITS-1),'spent on last hit');}
ok(got===C.ROCK_HITS,'one stone per hit');ok(L.hitRock(rk)===null,'spent rock gives nothing');
ok(L.refillRock(rk)&&rk.left===C.ROCK_HITS,'refill');ok(!L.refillRock(rk),'refill on full rock does nothing');
rk=L.newRock('crystal');ok(L.hitRock(rk).item==='crystal'&&rk.left===C.CRYSTAL_HITS-1,'crystal rock');
// day and night on the game clock: 10 minutes of sun, 5 of night, a day starts at sunrise
ok(C.DAY===900&&C.SUN===600,'15 minute day: 10 of sun, 5 of night');
{const k=L.newClock();ok(!L.isNight(k),'starts at sunrise');
 let sk=L.sky(k);ok(!sk.night&&sk.u===0&&Math.abs(sk.day-0.5)<1e-9&&sk.sun===0&&sk.warm>0.9,'sunrise: half light, no sunbeam yet, golden');
 ok(C.START_T>=C.FADE/2&&(k.t=C.START_T,L.sky(k).day===1&&L.sky(k).sun>0.9),'a new game starts in full morning light');k.t=0;
 k.t=300;sk=L.sky(k);ok(!sk.night&&Math.abs(sk.u-0.5)<1e-9&&sk.day===1&&sk.sun===1&&sk.up>0.99&&sk.warm<0.01,'noon: full daylight, high, white');
 k.t=C.FADE/2;ok(L.sky(k).day===1&&L.sky(k).sun>0.3&&L.sky(k).sun<0.7,'dawn: the sunbeam fades in');
 k.t=C.DAY-C.FADE/4;ok(L.sky(k).night&&L.sky(k).day>0.1&&L.sky(k).day<0.5,'just before dawn the sky starts to lighten');
 {let prev=null,jump=0;for(let t=0;t<C.DAY;t+=0.5){k.t=t;const d=L.sky(k).day;if(prev!==null)jump=Math.max(jump,Math.abs(d-prev));prev=d;}k.t=0;jump=Math.max(jump,Math.abs(L.sky(k).day-prev));ok(jump<0.02,'daylight never jumps, round the whole day');}
 k.t=C.SUN-1;sk=L.sky(k);ok(!sk.night&&sk.sun<0.05&&sk.day>0.45&&sk.day<0.6&&sk.warm>0.9,'sunset: the sunbeam is nearly gone, half light, golden');
 k.t=C.SUN+1;sk=L.sky(k);ok(sk.night&&L.isNight(k)&&sk.day<0.5&&sk.sun===0&&sk.moon<0.1,'night begins, the moon comes up slowly');
 k.t=C.SUN+60;ok(L.sky(k).day===0,'full dark a minute after sunset');
 k.t=C.SUN+150;sk=L.sky(k);ok(sk.night&&sk.moon===1&&Math.abs(sk.u-0.5)<1e-9,'midnight: the moon is high');
 // light swings from east to west, always from the camera side, always above the ground
 const e=L.lightDir(0),m=L.lightDir(0.5),w=L.lightDir(1);
 ok(e.x>0.5&&w.x<-0.5&&Math.abs(m.x)<1e-9,'rises in the east, sets in the west');ok([e,m,w].every(d=>d.z>0&&d.y>0.25&&Math.abs(Math.hypot(d.x,d.y,d.z)-1)<1e-9),'south side, never below 18 degrees, unit length');
 ok(m.y>e.y&&m.y>w.y,'highest at noon, so shadows are shortest then');
 let last=null,smooth=true;for(let u=0;u<=1;u+=0.01){const d=L.lightDir(u);if(last&&Math.hypot(d.x-last.x,d.y-last.y,d.z-last.z)>0.06)smooth=false;last=d;}ok(smooth,'shadows move smoothly, no jumps');
 // sleeping: only at night, wakes you at the next sunrise
 const z=L.newClock();z.t=200;ok(!L.sleep(z)&&z.t===200&&z.day===1,'no sleeping in the day');
 z.t=C.SUN+20;ok(L.sleep(z)&&z.t===0&&z.day===2,'sleep through the night: day 2, sunrise');
 z.t=C.DAY-0.5;ok(L.sleep(z)&&z.day===3&&z.t===0,'sleep just before dawn still counts once');}
const ck=L.newClock();ok(L.tickClock(ck,C.DAY-1)===0&&ck.day===1,'same day');ok(L.tickClock(ck,2)===1&&ck.day===2,'next day');ok(L.tickClock(ck,C.DAY*2)===2&&ck.day===4,'two days at once');
// ---- the quick bar: slots, stack caps, no weight ----
ok(C.BAR===5&&C.CHEST_SLOTS===10,'5 bar slots, 10 chest slots');
ok(L.capOf('sand')===50&&L.capOf('wood')===50&&L.capOf('stone')===50,'bulk stacks to 50');ok(L.capOf('crystal')===20,'rare stacks to 20');
ok(L.capOf('meat')===10&&L.capOf('claw')===10&&L.capOf('shellCracked')===10,'creature drops stack to 10');ok(L.capOf('shellIntact')===1&&L.capOf('chest')===1,'whole shells and chests do not stack');
ok(L.TIER.food===5&&L.TIER.one===1,'cooked food 5, tools and gear 1');ok(L.capOf('mystery')===10&&L.nameOf('meat')==='Crab meat'&&L.nameOf('chest')==='Shell chest','unknown items still have a cap; names come from items or the catalog');
for(const id in L.ITEMS)ok(L.ITEMS[id].name&&L.capOf(id)>=1,id+' has a name and a cap');
let bar=L.newSlots(5);ok(bar.length===5&&L.slotsEmpty(bar),'starts empty');
let touched=[];ok(L.addTo(bar,'wood',3,touched)===0&&bar[0].id==='wood'&&bar[0].n===3&&touched.join()==='0','first wood goes in slot 1');
ok(L.addTo(bar,'wood',50)===0&&bar[0].n===50&&bar[1].n===3,'tops up a stack, then spills into the next slot');
ok(L.countOf(bar,'wood')===53&&L.roomFor(bar,'wood')===47+3*50,'counts and room');
L.addTo(bar,'stone',1);L.addTo(bar,'crystal',1);L.addTo(bar,'shellIntact',1);ok(!L.slotsEmpty(bar)&&bar.every(Boolean),'bar can fill up');
ok(L.roomFor(bar,'meat')===0&&L.addTo(bar,'meat',1)===1,'full bar: nothing new fits, the leftover comes back');
ok(L.roomFor(bar,'wood')===47&&L.addTo(bar,'wood',1)===0,'a full bar still tops up stacks it has');
ok(L.addTo(bar,'shellIntact',1)===1,'a second whole shell needs its own slot');
ok(!L.takeFrom(bar,'stone',2)&&bar[2].n===1,'cannot take more than you have, and nothing is taken');
ok(L.takeFrom(bar,'wood',4)&&bar[1]===null&&bar[0].n===50,'takes from the last stack first and frees the slot');
ok(L.takeFrom(bar,'stone',1)&&bar[2]===null,'emptied slot goes back to empty');
const ch=L.newSlots(10);ok(L.moveSlot(bar,0,ch)===50&&bar[0]===null&&ch[0].n===50,'move a whole stack across');
ok(L.moveSlot(bar,0,ch)===0,'moving an empty slot moves nothing');
L.addTo(bar,'wood',20);L.addTo(bar,'stone',5);const cl=L.cloneSlots(bar);cl[0].n=1;ok(bar[0].n===20,'clone is a copy');
ok(L.quickStack(bar,ch)===20&&L.countOf(ch,'wood')===70&&L.countOf(bar,'stone')===5&&L.countOf(bar,'crystal')===1,'quick stack moves only what the chest already holds');
ok(L.quickStack(bar,ch)===0,'quick stack again: nothing left to move');
const tiny=L.newSlots(1);L.addTo(tiny,'wood',45);const src2=L.newSlots(1);L.addTo(src2,'wood',10);ok(L.moveSlot(src2,0,tiny)===5&&src2[0].n===5,'partial move when the other side runs out of room');

// ---- swing: no timing game, pressing during a swing queues the next ----
const run=(s,t)=>{let ev=[];for(let i=0;i<Math.round(t/0.01);i++)ev=ev.concat(L.step(s,0.01));return ev;};
let s=L.newSwing();ok(L.press(s)==='start','start');let ev=run(s,C.IMPACT+0.02);ok(ev.includes('impact')&&ev.length===1,'one plain impact');
ok(L.inWindow===undefined&&!('perfect' in s),'no timing window left');
ok(L.press(s)==='queued','press mid-swing queues');ev=run(s,C.SWING);ok(ev.includes('restart'),'queued restart');
s=L.newSwing();L.press(s);L.press(s);L.press(s);ev=run(s,C.SWING+0.02);ok(ev.filter(e=>e==='impact').length===1&&ev.includes('restart'),'mashing just queues one more');
s=L.newSwing();L.press(s);ev=run(s,C.SWING+0.02);ok(ev.includes('end')&&!ev.includes('restart')&&!s.on,'single swing ends');
// ---- trees and axes ----
let kit=L.newKit();ok(L.axeHits(kit)===5,'starting axe: 5 hits');
const t=L.newTree();ok(L.hitTree(t,L.axeHits(kit))==='hit');ok(L.hitTree(t,3)==='hit');ok(L.hitTree(t,3)==='fell');ok(L.logsOf(t)===C.LOGS,'always 3 logs');
L.felled(t);ok(L.hitTree(t,3)==='none','no hit on stump');ok(!L.tickTree(t,C.REGROW-1,false));ok(!L.tickTree(t,2,true),'blocked');ok(L.tickTree(t,0.1,false)&&t.state==='up'&&t.hits===0,'regrow');
// ---- catalog and crafting ----
ok(L.RECIPES.length===9&&L.RECIPES.every(id=>L.CATALOG[id]),'nine recipes, all in the catalog');
// workbench tabs: every recipe sits under exactly one tab, in recipe order
ok(L.CATS.map(k=>k.id).join()==='tools,outdoor,home,unicorn','four tabs: tools, outdoor, home, unicorn');
ok(L.recipesIn('tools').join()==='axe2,gloves,shellArmor'&&L.recipesIn('outdoor').join()==='fence,lamp,campfire'&&L.recipesIn('home').join()==='chest,bed'&&L.recipesIn('unicorn').join()==='crown','recipes sorted into tabs');
ok(L.CATS.reduce((n,k)=>n+L.recipesIn(k.id).length,0)===L.RECIPES.length,'none missing, none twice');
L.CATALOG.mystery={name:'Mystery',kind:'place',block:1,cost:{wood:1},desc:'?'};L.RECIPES.push('mystery');
ok(L.recipesIn('home').includes('mystery'),'an item with no tab lands in the Home tab');L.RECIPES.pop();delete L.CATALOG.mystery;
ok(L.CATALOG.bed.cost.wood===8&&L.CATALOG.bed.cost.shellCracked===2&&L.placeable('bed')&&L.capOf('bed')===1,'bed: 8 wood and 2 cracked shells, placed, one per slot');
{const bb=L.newSlots(5);L.addTo(bb,'wood',8);L.addTo(bb,'shellCracked',1);ok(L.craftCheck(bb,L.newKit(),'bed')==='short','one cracked shell is not enough');
 L.addTo(bb,'shellCracked',1);ok(L.craft(bb,L.newKit(),'bed')==='ok'&&L.countOf(bb,'bed')===1&&L.slotsEmpty(bb.filter(q=>q&&q.id!=='bed')),'bed made, cost paid');}
for(const id in L.CATALOG){const it=L.CATALOG[id];ok(it.name&&it.desc&&it.cost&&Object.keys(it.cost).every(k=>L.ITEMS[k]&&it.cost[k]>0),id+' row is complete');ok(it.kind==='tool'?!!L.gearOf(id):it.kind==='wear'||it.kind==='gift'?!it.block&&L.capOf(id)===1:it.block===1||it.block===2,id+' kind fields');}
ok(L.CATALOG.chest.cost.shellIntact===1&&L.CATALOG.chest.cost.wood>0&&L.placeable('chest')&&!L.placeable('axe2')&&!L.placeable('wood'),'shell chest: a whole shell plus wood, and you place it');
let inv2=L.newSlots(5);
ok(L.craftCheck(inv2,kit,'axe2')==='short'&&L.craft(inv2,kit,'axe2')==='short'&&L.equipped(kit,'axe')==='axe','cannot craft with nothing');
ok(JSON.stringify(L.shortOf(inv2,L.CATALOG.lamp.cost))===JSON.stringify(L.CATALOG.lamp.cost),'short of the whole cost');
L.addTo(inv2,'wood',20);L.addTo(inv2,'stone',6);L.addTo(inv2,'crystal',1);
ok(L.craft(inv2,kit,'axe2')==='ok'&&L.equipped(kit,'axe')==='axe2'&&L.countOf(inv2,'wood')===20-L.CATALOG.axe2.cost.wood&&L.countOf(inv2,'stone')===6-L.CATALOG.axe2.cost.stone,'sturdy axe made, cost paid');
ok(!inv2.some(q=>q&&q.id==='axe2')&&L.countOf(inv2,'axe')===0,'the new axe goes straight on; the old one is built into it, no clutter');
ok(L.axeHits(kit)===4&&L.axeHits(L.newKit())===5,'starting axe: 5 hits, sturdy axe: 4');ok(L.craftCheck(inv2,kit,'axe2')==='owned'&&L.craft(inv2,kit,'axe2')==='owned','only made once');
const t2=L.newTree();ok([1,2,3].every(()=>L.hitTree(t2,L.axeHits(kit))==='hit')&&L.hitTree(t2,L.axeHits(kit))==='fell','tree falls in 4 with the sturdy axe');
ok(L.craft(inv2,kit,'fence')==='ok'&&L.countOf(inv2,'fence')===1&&L.craft(inv2,kit,'fence')==='ok'&&L.countOf(inv2,'fence')===2,'fences go in the bar and stack');
ok(L.craft(inv2,kit,'lamp')==='ok'&&L.countOf(inv2,'lamp')===1&&L.countOf(inv2,'crystal')===0,'lamp uses crystal');ok(L.craft(inv2,kit,'lamp')==='short','no crystal, no lamp');
ok(L.craftCheck(inv2,kit,'nope')==='unknown','unknown id');
ok(L.craftCheck(inv2,kit,'chest')==='short','no shell, no chest');
// full bar: the chest needs its own slot; paying the cost can free one
const fb=L.newSlots(3);L.addTo(fb,'wood',50);L.addTo(fb,'shellIntact',1);L.addTo(fb,'stone',3);
ok(L.craftCheck(fb,L.newKit(),'chest')==='ok','paying with the shell frees a slot for the chest');
ok(L.craft(fb,L.newKit(),'chest')==='ok'&&L.countOf(fb,'chest')===1&&L.countOf(fb,'shellIntact')===0&&L.countOf(fb,'wood')===50-L.CATALOG.chest.cost.wood,'shell chest made');
const fb2=L.newSlots(2);L.addTo(fb2,'wood',50);L.addTo(fb2,'stone',50);ok(L.craftCheck(fb2,L.newKit(),'fence')==='full'&&L.craft(fb2,L.newKit(),'fence')==='full'&&L.countOf(fb2,'wood')===50,'no room for a fence: refused, nothing spent');
ok(inv2.every(q=>!q||q.n>0),'never goes negative or leaves empty stacks');
// ---- Clacker the beach crab ----
ok(L.crabMood(1)==='angry'&&L.crabMood(2)==='angry'&&L.crabMood(2.5)==='warn'&&L.crabMood(3)==='warn'&&L.crabMood(3.2)==='calm','clacks at 3 tiles, comes at you within 2');
const crb=L.newCrab();ok(crb.hp===C.CRAB_HP&&C.CRAB_HP===3,'three bonks');ok(L.hitCrab(crb)==='hit'&&L.hitCrab(crb)==='hit'&&L.hitCrab(crb)==='down'&&L.hitCrab(crb)==='none','hit, hit, down, then nothing');
ok(!L.tickCrabBack(crb,C.CRAB_BACK-1)&&crb.hp===0&&L.tickCrabBack(crb,2)&&crb.hp===C.CRAB_HP,'comes back later');
const seq=a=>{let i=0;return()=>a[i++%a.length];};
let dr=L.crabDrops(seq([0.1,0.1]));ok(dr.length===3&&dr[0].id==='meat'&&dr[1].id==='shellIntact'&&dr[2].id==='claw','lucky crab: meat, whole shell, claw');
dr=L.crabDrops(seq([0.9,0.9]));ok(dr.length===2&&dr[0].id==='meat'&&dr[1].id==='shellCracked','plain crab: meat and a cracked shell');
let whole=0,claws=0,meat=0;for(let i=0;i<4000;i++){const d=L.crabDrops();meat+=d.filter(x=>x.id==='meat').length;whole+=d.some(x=>x.id==='shellIntact');claws+=d.some(x=>x.id==='claw');}
ok(meat===4000,'always exactly 1 meat');ok(whole/4000>0.21&&whole/4000<0.29,'whole shell about 1 in 4 ('+whole/40+'%)');ok(claws/4000>0.25&&claws/4000<0.45,'claw sometimes ('+claws/40+'%)');
const bg=L.makeGrid(['~~~~~~~~~~~','~ggggggggg~','~ggggggggg~','~ggggggggg~','~ggggggggg~','~ggggggggg~','~ggggggggg~','~ggggggggg~','~~~~~D~~~~~'],0,0);
const zone=L.beachTiles(bg,3,bg.marks.D,2),zk=new Set(zone.map(k=>k.c+','+k.r));
ok(zone.length>0&&zone.every(k=>k.d>=1&&k.d<=3&&L.groundOf(bg,k.c,k.r)&&L.groundOf(bg,k.c,k.r)!=='dock'),'beach tiles are land within 3 of the sea');
ok(!zk.has('5,4'),'the middle is too far from the sea');ok(zk.has('1,1')&&zk.has('3,3'),'edges and 3 in are beach');ok(!zk.has('4,4'),'4 in is not');
ok(!zone.some(k=>Math.abs(k.c-5)+Math.abs(k.r-8)<=2),'no crabs near the dock');
// ---- building ----
const b=L.makeGrid(['~~~~~~~','~ggggg~','~ggggg~','~ggggg~','~ggggg~','~~~D~~~','~~~DB~~'],0,0);
let me=L.center(b,3,3),f=L.frontCell(b,me.x,me.z,0);ok(f.c===3&&f.r===4,'facing +z: tile below');
f=L.frontCell(b,me.x,me.z,Math.PI);ok(f.c===3&&f.r===2,'facing -z: tile above');
f=L.frontCell(b,me.x,me.z,Math.PI/2);ok(f.c===4&&f.r===3,'facing +x');f=L.frontCell(b,me.x,me.z,-Math.PI/2+0.3);ok(f.c===2&&f.r===3,'snaps to the nearest axis');
const who={x:me.x,z:me.z,rr:C.BODY},goal={c:3,r:5};
ok(L.placeCheck(b,3,2,2,who,goal,b.marks.D)==='ok','open grass ok');
ok(L.placeCheck(b,0,0,2,who,goal,b.marks.D)==='water','water');
ok(L.placeCheck(b,3,5,2,who,goal,b.marks.D)==='dock','dock');ok(L.placeCheck(b,2,4,2,who,goal,b.marks.D)==='dock','next to the dock');
L.setSolid(b,1,1,2);ok(L.isSolid(b,1,1)&&b.solid[1*7+1]===2,'full-tile blocker');ok(L.placeCheck(b,1,1,2,who,goal,b.marks.D)==='taken','taken');
ok(L.placeCheck(b,3,3,1,who,goal,b.marks.D)==='you','not on yourself');
// a full fence fills the whole tile: no squeezing between two fences side by side
L.setSolid(b,1,2,2);const mid={x:L.center(b,1,1).x,z:(L.center(b,1,1).z+L.center(b,1,2).z)/2};
ok(!L.canStand(b,mid.x+C.TILE*0.5,mid.z),'cannot stand in the seam beside a fence pair');
const lp=L.center(b,4,1);L.setSolid(b,4,1,1);ok(L.canStand(b,lp.x+C.TILE/2-C.INSET+C.BODY+0.02,lp.z+C.TILE*0.6),'a lamp keeps its margin');
L.setSolid(b,1,1,false);L.setSolid(b,1,2,false);L.setSolid(b,4,1,false);
// walling yourself in is refused
const w2=L.makeGrid(['~~~~~~~','~ggggg~','~ggggg~','~ggggg~','~~~D~~~'],0,0);me=L.center(w2,1,1);
L.setSolid(w2,2,1,2);ok(L.placeCheck(w2,1,2,2,{x:me.x,z:me.z,rr:C.BODY},{c:3,r:4},w2.marks.D)==='trap','cannot fence yourself off from the dock');
ok(L.placeCheck(w2,1,3,2,{x:me.x,z:me.z,rr:C.BODY},{c:3,r:4},w2.marks.D)==='ok','a gap is fine');
const fs2={'2,2':1,'3,2':1,'2,1':1};const lk=L.links(2,2,(c,r)=>fs2[c+','+r]);ok(lk.e&&lk.n&&!lk.s&&!lk.w,'fence links');
// real home map: the start-to-dock path survives the workbench
const H=L.makeGrid(L.MAPS.home,0,0);['T','R','W'].forEach(ch=>H.marks[ch].forEach(q=>L.setSolid(H,q.c,q.r,true)));
ok(L.path(H,H.marks['@'][0],H.marks.D.find(d=>H.marks.B.some(B=>Math.abs(d.c-B.c)+Math.abs(d.r-B.r)===1))),'start still reaches the dock');
// the real home island: the start, the bench and the walk to the dock stay crab-free
const HZ=L.makeGrid(L.MAPS.home,0,0),hz=L.beachTiles(HZ,C.CRAB_NEAR,HZ.marks.D,C.CRAB_CALM),hk=new Set(hz.map(k=>k.c+','+k.r));
ok(hz.length>40,'home has a good stretch of beach ('+hz.length+' tiles)');
const st=HZ.marks['@'][0];ok(!hk.has(st.c+','+st.r),'the start is not on the beach');ok(HZ.marks.B.every(q=>!hk.has(q.c+','+q.r)),'the workbench is not on the beach');
ok(HZ.marks.D.every(d=>hz.every(k=>Math.abs(k.c-d.c)+Math.abs(k.r-d.r)>C.CRAB_CALM)),'the dock is calm');
// ---- each sunrise, a little is new (game days only) ----
{const G=L.makeGrid(L.MAPS.home,0,0);['T','R','W','P','Q'].forEach(ch=>G.marks[ch].forEach(q=>L.setSolid(G,q.c,q.r,true)));
 const ft=L.landFrom(G,G.marks['@'][0].c,G.marks['@'][0].r),onFoot=k=>!!ft[k.c+','+k.r]; // the game keeps sunrise news this side of the river
 const beach=L.beachTiles(G,1,G.marks.D,2).filter(k=>L.groundOf(G,k.c,k.r)==='sand'&&onFoot(k));
 const open=[];for(let r=0;r<G.h;r++)for(let c=0;c<G.w;c++)if(L.groundOf(G,c,r)==='grass'&&!L.isSolid(G,c,r)&&onFoot({c,r}))open.push({c,r});
 ok(beach.length>20&&open.length>60,'home has beach and open grass for new things');
 const fits=(c,r)=>!L.isSolid(G,c,r)&&(L.groundOf(G,c,r)==='sand'||L.spaced(G,c,r));
 const a=L.morning(4,beach,open,fits,{}),b=L.morning(4,beach,open,fits,{});ok(JSON.stringify(a)===JSON.stringify(b),'same day, same morning');
 let shells=0,whole=0,saps=0,rares=0,days=200,spread=new Set();
 for(let d=2;d<2+days;d++){const m=L.morning(d,beach,open,fits,{});
   ok(m.shells.length>=2&&m.shells.length<=3,'2 or 3 shells wash up');shells+=m.shells.length;whole+=m.shells.filter(s=>s.id==='shellIntact').length;
   ok(m.shells.every(s=>L.groundOf(G,s.c,s.r)==='sand'&&(s.id==='shellIntact'||s.id==='shellCracked')),'shells lie on the sand');
   m.shells.forEach(s=>spread.add(s.c+','+s.r));
   const all=m.shells.concat(m.sapling?[m.sapling]:[],m.rare?[m.rare]:[]);
   ok(all.every((p,i)=>all.every((q,j)=>i===j||Math.max(Math.abs(p.c-q.c),Math.abs(p.r-q.r))>1)),'new things never touch each other');
   if(m.sapling){saps++;ok(L.groundOf(G,m.sapling.c,m.sapling.r)==='grass'&&L.spaced(G,m.sapling.c,m.sapling.r),'saplings on open grass with room round them');}
   if(m.rare){rares++;ok(L.groundOf(G,m.rare.c,m.rare.r)==='grass','glimmer rocks on grass');}}
 ok(whole/shells>0.1&&whole/shells<0.27,'about 1 in 6 beach shells is whole ('+(100*whole/shells).toFixed(0)+'%)');
 ok(saps/days>0.45&&saps/days<0.75&&rares/days>0.22&&rares/days<0.48,'saplings most days, glimmer rocks about 1 day in 3 ('+saps+', '+rares+' of '+days+')');
 ok(spread.size>beach.length*0.6,'shells turn up all along the beach');
 ok(L.morning(5,beach,open,fits,{finds:C.FINDS_MAX}).shells.length===0,'no new shells while 6 still lie about');
 ok(L.morning(5,beach,open,fits,{finds:C.FINDS_MAX-1}).shells.length===1,'only enough to make 6');
 let anySap=false;for(let d=2;d<40;d++)if(L.morning(d,beach,open,fits,{trees:C.EXTRA_TREES}).sapling)anySap=true;ok(!anySap,'no more saplings once the island has its extra trees');
 ok(L.morning(7,beach,open,()=>false,{}).shells.length===0,'nothing goes where it does not fit');}
// ---- gear: one slot per job, used by itself ----
{const k=L.newKit();ok(L.GEAR.map(g=>g.id).join()==='axe,pick,weapon,armor,shovel'&&k.gear.length===5,'gear slots: axe, pickaxe, weapon, armor (toy 14), shovel (Dec 21)');
 ok(L.equipped(k,'axe')==='axe'&&L.equipped(k,'pick')==='pick'&&L.equipped(k,'weapon')===null&&L.equipped(k,'armor')===null,'you start with an axe and a pickaxe on, no weapon');
 ok(L.slotFor('tree')==='axe'&&L.slotFor('rock')==='pick'&&L.slotFor('crab')==='weapon','trees get the axe, rocks the pickaxe, crabs the weapon');
 ok(L.weaponDmg(k)===1&&C.CRAB_HP===3,'no weapon: paws bonk for 1, a crab takes 3');
 ok(['axe','axe2','pick','gloves'].every(id=>L.capOf(id)===1),'tools are one to a slot');
 ok(L.fitsGear(0,'axe2')&&!L.fitsGear(0,'pick')&&!L.fitsGear(2,'wood')&&L.fitsGear(2,'gloves'),'gear slots only take their own kind');
 // claw gloves
 const b=L.newSlots(5);L.addTo(b,'claw',1);ok(L.craftCheck(b,k,'gloves')==='short','one claw is not enough');
 L.addTo(b,'claw',2);ok(L.craft(b,k,'gloves')==='ok'&&L.equipped(k,'weapon')==='gloves'&&L.countOf(b,'claw')===1&&!b.some(q=>q&&q.id==='gloves'),'2 claws make claw gloves, worn straight away');
 ok(L.weaponDmg(k)===2,'claw gloves bonk for 2');ok(L.craftCheck(b,k,'gloves')==='owned','one pair is enough');
 const cr=L.newCrab();ok(L.hitCrab(cr,L.weaponDmg(k))==='hit'&&L.hitCrab(cr,L.weaponDmg(k))==='down','with claw gloves a crab takes 2 bonks');
 // take off, put on
 ok(L.unequip(b,1,k)==='ok'&&!L.equipped(k,'pick')&&L.countOf(b,'pick')===1&&L.axeHits(k)===5,'take the pickaxe off: it goes to the bar');
 ok(L.unequip(b,1,k)==='none','nothing to take off');
 const pi=b.findIndex(q=>q&&q.id==='pick');ok(L.equip(b,pi,k)==='ok'&&L.equipped(k,'pick')==='pick'&&!b[pi],'tap it to put it back on');
 const ci=b.findIndex(q=>q&&q.id==='claw');ok(L.equip(b,ci,k)==='not-gear'&&b[ci].id==='claw','a claw is not something you wear');
 L.addTo(b,'axe2',1);const ai=b.findIndex(q=>q&&q.id==='axe2');ok(L.equip(b,ai,k)==='ok'&&L.equipped(k,'axe')==='axe2'&&b[ai].id==='axe','putting on a tool swaps out the old one into the same slot');
 const full=[{id:'wood',n:50}];ok(L.unequip(full,0,k)==='full'&&L.equipped(k,'axe')==='axe2','no room in the bar: it stays on');
 k.gear[0]=null;ok(L.axeHits(k)===0,'no axe on: no chopping');
 // a tool never needs a bar slot: it goes on
 {const k3=L.newKit(),fb5=[{id:'wood',n:50},{id:'stone',n:50}];ok(L.craft(fb5,k3,'axe2')==='ok'&&L.equipped(k3,'axe')==='axe2'&&fb5[0].n===44,'a full bar is no problem for a new tool');}
 // old saves
 ok(L.equipped(L.kitFrom(undefined),'pick')==='pick'&&L.equipped(L.kitFrom(undefined),'axe')==='axe','a new game starts with an axe and a pickaxe');
 const kk=kitFrom({gear:[{id:'axe2',n:1},null,{id:'gloves',n:1}]});ok(L.equipped(kk,'axe')==='axe2'&&!L.equipped(kk,'pick')&&L.equipped(kk,'weapon')==='gloves','new saves keep exactly what was on');
 ok(!L.equipped(kitFrom({gear:[{id:'wood',n:3},{id:'gloves',n:1},null]}),'axe')&&!L.equipped(kitFrom({gear:[{id:'wood',n:3},{id:'gloves',n:1},null]}),'pick'),'junk in a gear slot is dropped');}
// ---- drag and drop ----
{const A=[{id:'wood',n:30},{id:'stone',n:5},null],B=[{id:'wood',n:40},null,{id:'claw',n:2}];
 ok(L.dropOn(A,0,B,0)==='merge'&&A[0].n===20&&B[0].n===50,'same item tops up; the rest stays behind');
 ok(L.dropOn(A,0,B,1)==='move'&&!A[0]&&B[1].id==='wood'&&B[1].n===20,'onto an empty slot: it moves');
 ok(L.dropOn(A,1,B,2)==='swap'&&A[1].id==='claw'&&B[2].id==='stone','onto something else: they swap');
 ok(L.dropOn(A,2,B,0)==='none'&&L.dropOn(A,1,A,1)==='same','empty slot or itself: nothing happens');
 ok(L.dropOn(A,1,A,2)==='move'&&!A[1]&&A[2].id==='claw','reorder within one row');
 const F=[{id:'wood',n:50}],G=[{id:'wood',n:50}];ok(L.dropOn(F,0,G,0)==='swap'&&F[0].n===50,'two full stacks just swap');
 const k=L.newKit(),bar=[{id:'axe2',n:1},{id:'wood',n:3},null];const ok0=id=>L.fitsGear(0,id),ok2=id=>L.fitsGear(2,id);
 ok(L.dropOn(bar,1,k.gear,0,ok0)==='no'&&bar[1].id==='wood','wood does not go in the axe slot');
 ok(L.dropOn(bar,0,k.gear,2,ok2)==='no','an axe does not go in the weapon slot');
 ok(L.dropOn(bar,0,k.gear,0,ok0,null)==='swap'&&L.equipped(k,'axe')==='axe2'&&bar[0].id==='axe','drag the sturdy axe onto the axe slot: it swaps on');
 ok(L.dropOn(k.gear,0,bar,1,null,ok0)==='no'&&L.equipped(k,'axe')==='axe2','an axe dragged off onto wood would swap wood into the axe slot: refused');
 ok(L.dropOn(k.gear,0,bar,2,null,ok0)==='move'&&!L.equipped(k,'axe')&&bar[2].id==='axe2','drag it off onto an empty bar slot');}
// ---- hearts ----
{const h=L.newHealth();ok(h.hp===5&&C.HEARTS===5,'five hearts');
 ok(L.hurt(h,1)==='hurt'&&h.hp===4,'a pinch takes a heart');ok(L.hurt(h,1)==='safe'&&h.hp===4,'a moment of grace after a pinch');
 L.tickHealth(h,C.SAFE+0.01,true);ok(L.hurt(h,1)==='hurt'&&h.hp===3,'then it can happen again');
 let back=false;for(let t=0;t<60;t+=0.1)if(L.tickHealth(h,0.1,true))back=true;ok(!back&&h.hp===3,'no hearts back while a crab is cross');
 let tt=0;while(h.hp<4&&tt<60){L.tickHealth(h,0.1,false);tt+=0.1;}ok(Math.abs(tt-(C.HEAL_WAIT+C.HEAL_EVERY))<0.25,'first heart back after a short wait ('+tt.toFixed(1)+'s)');
 while(h.hp<5&&tt<200){L.tickHealth(h,0.1,false);tt+=0.1;}ok(h.hp===5,'all back in the end');
 for(let t=0;t<100;t++)L.tickHealth(h,0.5,false);ok(h.hp===5,'never more than five');
 h.hp=1;h.safe=0;ok(L.hurt(h,1)==='ko'&&h.hp===0,'the last heart: you faint');L.healAll(h);ok(h.hp===5&&h.safe===0,'waking up fills them');
 const sl=[{id:'wood',n:50},{id:'stone',n:7},{id:'crystal',n:3},{id:'axe2',n:1},{id:'shellIntact',n:1},null,{id:'meat',n:4}];
 const lost=L.koLoss(sl);
 ok(JSON.stringify(lost)===JSON.stringify([{id:'wood',n:10},{id:'stone',n:1},{id:'meat',n:1}]),'fainting leaves a little: a quarter, at most 10 ('+JSON.stringify(lost)+')');
 ok(sl[0].n===40&&sl[1].n===6&&sl[2].n===3&&sl[3].id==='axe2'&&sl[4].id==='shellIntact'&&sl[6].n===3,'small stacks, gear and single things are never lost');}

// ---- toy 7: your unicorn, the river and Starflower Meadow ----
{const R=L.makeGrid(['~~~~~~~','~ggggg~','~ggggg~','~rrrrr~','~rrrrr~','~ggTgg~','~ggggg~','~~~~~~~'],0,0);
 R.marks.T.forEach(q=>L.setSolid(R,q.c,q.r,true));
 const riv=new Set(R.marks.r.map(k=>k.c+','+k.r)),isR=(c,r)=>riv.has(c+','+r);
 ok(R.marks.r.every(k=>!L.groundOf(R,k.c,k.r)),'river tiles are water: you can\'t walk them');
 const foot=L.landFrom(R,2,1);ok(foot['2,2']&&!foot['2,5'],'on foot the river cuts the far side off');
 ok(JSON.stringify(L.leapFrom(R,isR,2,2,0,1))===JSON.stringify({c:2,r:5,k:3}),'a leap goes straight over 2 river tiles');
 ok(L.leapFrom(R,isR,2,1,0,1)===null,'no leap with land in front of you');
 ok(L.leapFrom(R,isR,1,2,-1,0)===null,'the open sea is too wide to leap');
 const p2=L.center(R,2,2);
 ok(L.leapAt(R,isR,p2.x,p2.z-0.6,0,C.UNI_R)===null,'not at the water yet: no leap');
 const lp=L.leapAt(R,isR,p2.x+0.3,p2.z+0.45,0,C.UNI_R);ok(lp&&lp.c===2&&lp.r===5&&L.canStand(R,lp.x,lp.z,C.UNI_R),'at the edge, facing the river: leap to the far bank ('+JSON.stringify(lp)+')');
 ok(Math.abs(lp.x-(p2.x+0.3))<1e-9,'you land straight across from where you jumped');
 ok(L.leapAt(R,isR,p2.x,p2.z+0.45,Math.PI/2,C.UNI_R)===null,'facing along the bank: no leap');
 const p3=L.center(R,1,5),back=L.leapAt(R,isR,p3.x,p3.z-0.45,Math.PI,C.UNI_R);ok(back&&back.r===2,'and back again');
 // landing on a tree's tile: you land on its centre only if you fit; here the tree blocks it
 const p4=L.center(R,3,2);ok(L.leapAt(R,isR,p4.x,p4.z+0.45,0,C.UNI_R)===null,'no leap onto a tree');
 const path=L.uniPath(R,isR,{c:1,r:1},{c:4,r:6});ok(path&&path[path.length-1].c===4&&path[path.length-1].r===6,'your unicorn finds a way across');
 const leaps=path.filter((q,i)=>i&&Math.abs(q.c-path[i-1].c)+Math.abs(q.r-path[i-1].r)>1);ok(leaps.length===1&&path.every(q=>L.groundOf(R,q.c,q.r)),'with one leap, never touching the water');
 ok(L.path(R,{c:1,r:1},{c:4,r:6})===null,'on foot there is no way');
 const wide=L.makeGrid(['~~~~~','~ggg~','~rrr~','~rrr~','~rrr~','~rrr~','~ggg~','~~~~~'],0,0),wr=new Set(wide.marks.r.map(k=>k.c+','+k.r));
 ok(L.leapFrom(wide,(c,r)=>wr.has(c+','+r),2,1,0,1)===null&&L.uniPath(wide,(c,r)=>wr.has(c+','+r),{c:2,r:1},{c:2,r:6})===null,'4 tiles of river is too wide (most is '+C.LEAP_TILES+')');
 ok(C.RIDE>C.SPEED*1.6,'riding is much faster than walking');ok(C.UNI_R*2<C.TILE-0.6,'your unicorn fits through a one-tile gap');
 // names
 ok(L.cleanName('  Princess   Pip ')==='Princess Pip','names: spaces tidied');
 ok(L.cleanName('<b>Moon</b>!')==='bMoonb','names: no markup');ok(L.cleanName('Élodie-Rose')==='Élodie-Rose','names: accents and dashes are fine');
 ok(Array.from(L.cleanName('Supercalifragilistic')).length===C.NAME_MAX,'names: at most '+C.NAME_MAX+' letters');ok(L.cleanName('   ')===''&&L.cleanName(null)==='','names: blank is blank');
 ok(L.NAMES.length>=4&&L.NAMES.every(n=>L.cleanName(n)===n),'name ideas are clean');
 // the flower crown: your unicorn wears it, it takes no slot
 const k=L.newKit(),sl=L.newSlots(5);L.addTo(sl,'starflower',2);
 ok(L.capOf('starflower')===10&&L.capOf('crown')===1,'starflowers stack to 10');
 ok(L.craftCheck(sl,k,'crown')==='short','2 starflowers are not enough');L.addTo(sl,'starflower',2);
 L.addTo(sl,'wood',50);L.addTo(sl,'stone',50);L.addTo(sl,'sand',50);L.addTo(sl,'meat',10);
 ok(L.craftCheck(sl,k,'crown')==='ok','a full bar is fine: the crown takes no slot');
 ok(L.craft(sl,k,'crown')==='ok'&&L.wears(k,'crown')&&L.countOf(sl,'starflower')===1&&L.countOf(sl,'crown')===0,'craft it: your unicorn wears it, 3 starflowers used');
 ok(L.craftCheck(sl,k,'crown')==='owned','only one crown');
 ok(JSON.stringify(kitFrom({gear:k.gear,wear:['crown','crown','bogus','fence']}).wear)===JSON.stringify(['crown']),'saves keep the crown, nothing else');}
});
