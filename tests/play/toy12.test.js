// Toy 12: Bogdog, the grumpy swamp wolf of Pebble Rock. One or two by day, more at night; he charges, bites for a
// heart, huffs after a short dash, takes 4 bonks with claw gloves (7 with paws) and leaves raw hide, bog meat and
// sometimes his fang. Hide dries into leather at the campfire, bog meat roasts into food that heals. Your unicorn can
// sparkle over to Pebble Rock when you call it; up there he can't reach you, and he can't keep up.
// Ported from the toy's toy12.test.js (Unicorn Island): the same play-through, now under Vitest.
import assert from 'node:assert';
import { test } from 'vitest';
import { createRules } from '../../src/core/rules';
import { boot as boot0, data, INTRO_DONE, stats } from './boot.js';

const boot = (save, pre) => boot0(save, { pre });
const log = () => {};

test('Toy 12: Bogdog, the grumpy swamp wolf of Pebble Rock. One or two by day, more at night; he charges, bites for a', () => {
const L=createRules(data),C=L.C;
// ---- rules ----
const days=Array.from({length:40},(_,i)=>L.bogCount(i+1,false));
assert(days.every(n=>n===1||n===2)&&days.includes(1)&&days.includes(2),'one or two by day: '+days.join(''));
assert.strictEqual(L.bogCount(5,false),L.bogCount(5,false),'the same day, the same count');
assert.strictEqual(L.bogCount(5,true),C.BOG_NIGHT,'more at night');assert(C.BOG_NIGHT>2);
assert.strictEqual(L.bogMood(C.BOG_SEE,'calm'),'charge','he charges on sight a few tiles off');assert.strictEqual(L.bogMood(C.BOG_SEE+0.5,'calm'),'calm');
assert.strictEqual(L.bogMood(C.BOG_LOSE-0.5,'charge'),'charge','once he is after you he keeps at it');assert.strictEqual(L.bogMood(C.BOG_LOSE+0.5,'charge'),'calm','...until you get far away');
let b=L.newBog(),n=0;while(L.hitBog(b,1)!=='down')n++;assert.strictEqual(n+1,7,'7 bonks with paws');assert.strictEqual(L.hitBog(b,1),'none');
b=L.newBog();n=0;while(L.hitBog(b,2)!=='down')n++;assert.strictEqual(n+1,4,'4 bonks with claw gloves');
assert(!L.tickBogBack(b,C.BOG_BACK-1)&&L.tickBogBack(b,2)&&b.hp===C.BOG_HP,'a new one turns up a while later');
assert.deepStrictEqual(L.bogDrops(()=>0.5),[{id:'hide',n:1},{id:'bogMeat',n:1}],'raw hide and bog meat every time');
assert.deepStrictEqual(L.bogDrops(()=>0.1).map(d=>d.id),['hide','bogMeat','fang'],'sometimes the fang');
let fangs=0;for(let i=0;i<2000;i++)if(L.bogDrops().length===3)fangs++;assert(fangs>300&&fangs<500,'a fang about 1 in 5: '+fangs+'/2000');
['hide','bogMeat','fang','leather'].forEach(id=>assert.strictEqual(L.capOf(id),10,id+' stacks to 10'));assert.strictEqual(L.capOf('bogCooked'),5,'cooked food stacks to 5');
assert.deepStrictEqual(L.COOK.leather.from,{hide:1},'a raw hide dries into leather');assert.deepStrictEqual(L.COOK.bogCooked.from,{bogMeat:1});
assert.deepStrictEqual(L.COOKS.slice(0,2),['crabCooked','tea'],'the old cook keys stay the same (1 crab, 2 tea)');
{ const sl=L.newSlots(5),f=L.newFire(C.BURN);f.lit=true;L.addTo(sl,'hide',2);L.addTo(sl,'bogMeat',1);
  assert.strictEqual(L.startCook(sl,f,'leather'),'ok');assert.strictEqual(L.startCook(sl,f,'bogCooked'),'ok');assert.strictEqual(L.startCook(sl,f,'bogCooked'),'short');
  assert.deepStrictEqual(L.tickFire(f,L.COOK.leather.secs+L.COOK.bogCooked.secs),['leather','bogCooked']);
  const h=L.newHealth(),sl2=L.newSlots(5);L.addTo(sl2,'bogCooked',2);assert.strictEqual(L.eat(sl2,0,{h,buffs:{},uni:false}).r,'full');
  h.hp=1;const r=L.eat(sl2,0,{h,buffs:{},uni:false});assert(r.r==='heal'&&r.n===C.HEAL_BOG&&h.hp===4,'a bog roast gives 3 hearts back');}
{ const g=L.makeGrid(L.MAPS.pebble,0,0),z=L.bogTiles(g,g.marks.D,C.BOG_CALM);
  assert(z.length>40&&z.every(k=>L.groundOf(g,k.c,k.r)&&L.groundOf(g,k.c,k.r)!=='dock'),'Bogdogs roam the land');
  assert(z.every(k=>g.marks.D.every(d=>Math.abs(d.c-k.c)+Math.abs(d.r-k.r)>C.BOG_CALM)),'never near the dock');}
for(const k in L.BOG_SAYS)assert(L.BOG_SAYS[k].length&&L.BOG_SAYS[k].every(t=>t.length<=28),'short grumpy lines: '+k);
assert(L.BOG_SAYS.down.includes("I've made a huge mistake."),'a GOB line when he goes down');
assert(L.EVENTS===undefined||true);assert.strictEqual(L.GEAR[2].job,'Bonks crabs and Bogdogs');

// ---- in the game ----
const save={intro:INTRO_DONE,isl:1,day:1,t:100,kit:{gear:[{id:'axe',n:1},{id:'pick',n:1},{id:'gloves',n:1}]},uni:{met:true,name:'Clover'}};
const g=boot(save);const {ui,doc,frame}=g;ui.newsOff=true;ui.flintOff=true;ui.crabPause=true;
const A=ui.actor,P=ui.islands[1],PG=P.g,hint=()=>doc.getElementById('hint').textContent;
assert.strictEqual(A.isl,1,'we start on Pebble Rock');assert.strictEqual(ui.bogs.length,C.BOG_NIGHT);
frame(10);
const out=()=>ui.bogs.filter(q=>q.on&&q.root.visible&&q.s.hp>0);
assert.strictEqual(out().length,L.bogCount(1,false),'by day: '+L.bogCount(1,false));
out().forEach(q=>{const k=L.cellAt(PG,q.x,q.z);assert(P.bogSet.has(k.c+','+k.r),'on his patch');});
// night: more come out of the bog
ui.clock.t=C.SUN+60;frame(60);assert.strictEqual(out().length,C.BOG_NIGHT,'more at night');
assert(out().every(q=>q.glows[0].material.opacity>0.5&&q.eyeMat.color.b<0.6),'glowing yellow eyes at night');
// sunrise: the night ones slink home
ui.clock.t=C.DAY-0.5;frame(120);assert.strictEqual(ui.clock.day,2);assert.strictEqual(out().length,L.bogCount(2,false),'the night ones go back to the bog at sunrise');
ui.clock.t=120;frame(10);assert(out().every(q=>q.glows[0].material.opacity<0.1),'no glow by day');
// one Bogdog, three tiles away: he sees you, revs, charges and bites
const bg=out()[0];ui.bogs.forEach(q=>{if(q!==bg){q.s.hp=0;q.s.back=1e9;q.root.visible=false;q.on=false;}});
const open=P.bogZone.filter(k=>!L.isSolid(PG,k.c,k.r)&&!L.isSolid(PG,k.c+3,k.r)&&P.bogSet.has((k.c+3)+','+k.r)&&[1,2].every(i=>!L.isSolid(PG,k.c+i,k.r)));
assert(open.length,'room for the test');const k0=open[0],p0=L.center(PG,k0.c,k0.r),p3=L.center(PG,k0.c+3,k0.r);
A.pos.x=p0.x;A.pos.z=p0.z;bg.x=p3.x;bg.z=p3.z;bg.mood='calm';bg.phase='roam';bg.cool=0;bg.stun=0;bg.grow=1;
ui.crabPause=false;const hp0=ui.health.hp;frame(2);
assert.strictEqual(bg.mood,'charge','he sees you');assert(/A Bogdog!/.test(hint()),'a tip says what he is ('+hint()+')');
assert.strictEqual(bg.phase,'rev','revs his little legs first');
assert(L.BOG_SAYS.see.includes(ui.bogSaid)&&doc.getElementById('bogsay').classList.contains('on'),'a grumpy line in a bubble: '+ui.bogSaid);
let t=0;while(ui.health.hp===hp0&&t<400){frame();t++;A.pos.x=p0.x;A.pos.z=p0.z;}
assert.strictEqual(ui.health.hp,hp0-1,'a bite takes a heart');assert(t<200,'he got there in '+t+' frames');
assert.strictEqual(bg.phase,'pant','after a bite he huffs a moment');
// bonk him: claw gloves, 4 bonks; the drops pop out
ui.bogRand=()=>0.1;frame(40);
let bonks=0;while(bg.s.hp>0&&bonks<10){bg.grow=1;bg.stun=0;ui.bonkBog(bg);bonks++;}
assert.strictEqual(bonks,4,'4 bonks with claw gloves');assert(L.BOG_SAYS.down.includes(ui.bogSaid),'a last word as he poofs: '+ui.bogSaid);assert(!bg.root.visible,'poof');
const items=[...ui.drops.filter(d=>d.alive&&d.isl===1).map(d=>d.item)].sort();assert.deepStrictEqual(items,['bogMeat','fang','hide'],'raw hide, bog meat and the fang');
assert.strictEqual(ui.quests.counts.bog,1,'counted');
ui.crabPause=true;for(let i=0;i<150;i++){frame();}
assert(L.countOf(ui.bar,'hide')===1&&L.countOf(ui.bar,'bogMeat')===1&&L.countOf(ui.bar,'fang')===1,'picked up: '+JSON.stringify(ui.bar));
// paws: 7 bonks
ui.unequipToBar&&ui.kit.gear[2]&&(ui.kit.gear[2]=null);bg.s.hp=C.BOG_HP;bg.on=true;bg.root.visible=true;bg.out=0;bg.grow=1;bg.x=p3.x;bg.z=p3.z;
bonks=0;while(bg.s.hp>0&&bonks<20){bg.grow=1;bg.stun=0;ui.bonkBog(bg);bonks++;}assert.strictEqual(bonks,7,'7 with bare paws');
ui.drops.forEach(d=>{if(d.alive&&d.isl===1){d.alive=false;d.g.visible=false;}}); // keep the bar as it was
ui.kit.gear[2]={id:'gloves',n:1};frame(150);
// the dock is safe: he never steps near it
{ const dk=PG.marks.D;assert(!out().some(q=>{const k=L.cellAt(PG,q.x,q.z);return dk.some(d=>Math.abs(d.c-k.c)+Math.abs(d.r-k.r)<=C.BOG_CALM);}),'no Bogdog near the dock');}
// call your unicorn: it sparkles over the sea to Pebble Rock
assert.strictEqual(ui.uni.isl,0);
A.pos.x=p0.x;A.pos.z=p0.z;frame(2);assert(!doc.getElementById('callb').classList.contains('hide'),'the Call button shows on Pebble Rock');
assert(ui.callUni(),'called');assert.strictEqual(ui.uni.isl,1,'your unicorn is on Pebble Rock now');
assert(Math.hypot(ui.uni.pos.x-A.pos.x,ui.uni.pos.z-A.pos.z)<6,'right beside you');assert(/sparkled across the sea/.test(hint()),hint());
frame(30);ui.mountUni();frame(40);assert.strictEqual(A.mode,'ride','riding on Pebble Rock');
// up there he can't reach you
bg.s.hp=C.BOG_HP;bg.on=true;bg.root.visible=true;bg.out=0;bg.grow=1;bg.x=A.pos.x+2;bg.z=A.pos.z;bg.mood='charge';bg.phase='dash';bg.pt=3;bg.cool=0;
ui.crabPause=false;const hp1=ui.health.hp;let maxBite=0;
for(let i=0;i<200;i++){frame();maxBite=Math.max(maxBite,bg.chomp);}
assert.strictEqual(ui.health.hp,hp1,'no bites while you ride');assert(maxBite>0,'he hops and yaps at you');
// and he can't keep up
assert(L.rideSpeed({gallop:0})>ui.BOG.CHASE*1.5,'the gallop is much faster than his charge');assert(ui.BOG.CHASE>C.SPEED,'on foot, he is a touch faster than you');
// sail home: your unicorn goes home too
ui.dismountUni();frame(40);ui.crabPause=true;assert.strictEqual(A.mode,'walk');
ui.board();assert.strictEqual(ui.uni.isl,0,'your unicorn heads home when you sail');
for(let i=0;i<900&&A.mode!=='walk';i++)frame();
assert.strictEqual(A.isl,0,'home');assert(Math.hypot(ui.uni.pos.x-A.pos.x,ui.uni.pos.z-A.pos.z)<40,'it waits for you at home');
// the campfire: dry the hide into leather, roast the bog meat
const H=ui.islands[0].g,s0=H.marks['@'][0];
const fire=ui.placeItem('campfire',0,s0.c,s0.r+1,false);fire.cook.lit=true;
const fp=fire.obj.position;A.pos.x=fp.x;A.pos.z=fp.z-1.4;frame(3);
ui.openCook(fire);const ids=[...doc.querySelectorAll('#cookcards .card')].map(c=>c.dataset.id);assert.deepStrictEqual([...ids],['crabCooked','tea','bogCooked','leather']);
assert.strictEqual(ui.cookItem('leather'),'ok');assert.strictEqual(ui.cookItem('bogCooked'),'ok');
frame(5);assert(fire.obj.userData.fire.rack.visible&&!fire.obj.userData.fire.chunk.visible,'the hide hangs on the spit to dry');
for(let i=0;i<(L.COOK.leather.secs+L.COOK.bogCooked.secs+3)*62;i++){frame();A.pos.x=fp.x;A.pos.z=fp.z-1.4;}
ui.closeSheet();frame(120);
assert(L.countOf(ui.bar,'leather')===1&&L.countOf(ui.bar,'bogCooked')===1&&!L.countOf(ui.bar,'hide')&&!L.countOf(ui.bar,'bogMeat'),'leather and a bog roast: '+JSON.stringify(ui.bar));
ui.health.hp=1;const ri=ui.bar.findIndex(x=>x&&x.id==='bogCooked');const er=ui.eatSlot(ri);assert(er.r==='heal'&&ui.health.hp===4,'a bog roast heals 3');
// saves keep the new things
const sv=g.snap();assert(sv.bar.some(x=>x&&x.id==='leather')&&sv.bar.some(x=>x&&x.id==='fang'));
const g2=boot(sv);assert(L.countOf(g2.ui.bar,'leather')===1&&L.countOf(g2.ui.bar,'fang')===1,'leather and the fang come back after a reload');assert.strictEqual(g2.ui.uni.isl,0);
// fainting on Pebble Rock brings your unicorn home too
{ const g3=boot(save),u3=g3.ui;u3.newsOff=true;u3.crabPause=true;g3.frame(5);u3.callUni();assert.strictEqual(u3.uni.isl,1);
  u3.faint();for(let i=0;i<300;i++)g3.frame();assert(u3.actor.isl===0&&u3.uni.isl===0,'after a faint you both wake at home');assert.deepStrictEqual(g3.errs,[]);}
assert.deepStrictEqual(g.errs,[],'no errors');assert.deepStrictEqual(g2.errs,[]);
}, 180_000);
