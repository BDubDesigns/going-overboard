// Toy 10: fire and food. Flint from any rock, a campfire to craft and place, cooking crab meat and brewing
// starflower tea on it, eating from the bar (no hunger: food heals, tea makes your unicorn gallop faster).
// Ported from the toy's toy10.test.js (Unicorn Island): the same play-through, now under Vitest.
import assert from 'node:assert';
import { test } from 'vitest';
import { createRules } from '../../src/core/rules';
import { boot as boot0, data, INTRO_DONE, stats } from './boot.js';

const boot = (save, pre) => boot0(save, { pre });
const log = () => {};

test('Toy 10: fire and food. Flint from any rock, a campfire to craft and place, cooking crab meat and brewing', () => {
const L=createRules(data),C=L.C;
const seq=a=>{let i=0;return()=>a[i++%a.length];};
// ---- rules ----
// flint: a small chance each hit, sure by FLINT_SURE hits without one
let r=L.flintRoll(0,()=>0.99);assert(!r.flint&&r.dry===1);
r=L.flintRoll(0,()=>0.01);assert(r.flint&&r.dry===0,'a lucky hit');
r=L.flintRoll(C.FLINT_SURE-1,()=>0.99);assert(r.flint&&r.dry===0,'sure by the '+C.FLINT_SURE+'th dry hit');
let got=0;for(let i=0,d=0;i<1000;i++){const x=L.flintRoll(d);d=x.dry;if(x.flint)got++;}assert(got>100&&got<300,'about one flint in 4 to 7 hits: '+got);
// the campfire recipe
assert.deepStrictEqual(L.CATALOG.campfire.cost,{wood:3,stone:5},'a fire ring: 3 wood, 5 stone');assert.strictEqual(L.CATALOG.campfire.cat,'outdoor');assert(L.placeable('campfire'));
assert.strictEqual(L.capOf('crabCooked'),5,'cooked food stacks to 5');assert.strictEqual(L.capOf('tea'),5);assert.strictEqual(L.capOf('flint'),20);
// cooking: one thing at a time, in order
// the fire ring: comes with logs, a flint lights it (used up), 3 logs burn a day, more logs before it dies need no flint
let sl=L.newSlots(5),f=L.newFire(C.BURN);L.addTo(sl,'meat',2);
assert.strictEqual(L.cookCheck(sl,f,'crabCooked'),'cold','no cooking on an unlit ring');
assert.strictEqual(L.lightFire(sl,f),'noflint');L.addTo(sl,'flint',2);
assert.strictEqual(L.lightFire(sl,f),'lit');assert.strictEqual(L.countOf(sl,'flint'),1,'lighting uses up 1 flint');assert.strictEqual(L.lightFire(sl,f),'already');
let fb=L.burnFire(f,C.BURN-10);assert(!fb.out&&f.lit&&Math.abs(f.fuel-10)<1e-6,'burns for a day');
L.addTo(sl,'wood',7);assert.strictEqual(L.fuelFire(sl,f),'ok');assert(f.lit&&Math.abs(f.fuel-(C.BURN+10))<1e-6&&L.countOf(sl,'wood')===4,'3 logs: a day more, still lit, no flint');
assert.strictEqual(L.fuelFire(sl,f),'ok');assert.strictEqual(L.fuelFire(sl,f),'full','logs for 3 days at most');
fb=L.burnFire(f,C.BURN_MAX);assert(fb.out&&!f.lit&&f.fuel===0,'it goes out when the logs are gone');
assert.strictEqual(L.lightFire(sl,f),'nofuel','burned out: logs first');assert.strictEqual(L.countOf(sl,'flint'),1);
assert.strictEqual(L.burnFire(f,100).done.length,0,'an unlit fire cooks nothing');
L.addTo(sl,'wood',3);L.fuelFire(sl,f);assert.strictEqual(L.lightFire(sl,f),'lit','cold start: logs and a flint');
sl=L.newSlots(5);f=L.newFire(C.BURN);f.lit=true;L.addTo(sl,'meat',2);L.addTo(sl,'starflower',3);
assert.strictEqual(L.startCook(sl,f,'crabCooked'),'ok');assert.strictEqual(L.startCook(sl,f,'tea'),'ok');assert.strictEqual(L.startCook(sl,f,'tea'),'short','1 starflower left: not enough for tea');
assert(L.countOf(sl,'meat')===1&&L.countOf(sl,'starflower')===1,'what goes on the fire leaves the bar');
assert.deepStrictEqual(L.tickFire(f,2.9),[]);assert(L.cookProg(f)>0.9);
assert.deepStrictEqual(L.tickFire(f,0.2),['crabCooked'],'crab done after 3 seconds');
assert.deepStrictEqual(L.tickFire(f,10),['tea'],'then the tea');assert(f.list.length===0&&f.t===0);
f=L.newFire(C.BURN);f.lit=true;L.addTo(sl,'meat',9);for(let i=0;i<C.COOK_MAX;i++)L.startCook(sl,f,'crabCooked');assert.strictEqual(L.cookCheck(sl,f,'crabCooked'),'busy','the fire holds '+C.COOK_MAX);
assert.deepStrictEqual(L.tickFire(f,C.COOK_MAX*3).length,C.COOK_MAX,'a long step cooks the whole line');
let ff=L.fireFrom({list:['tea','junk','crabCooked'],fuel:0,lit:false,t:0});assert.deepStrictEqual(ff.list,['tea','crabCooked'],'saves keep only real cooking');
ff=L.fireFrom({list:['tea'],fuel:99999,lit:true,t:2});assert(ff.lit&&ff.fuel===C.BURN_MAX&&ff.t===2);
ff=L.fireFrom({list:[],t:0,fuel:0,lit:true});assert(!ff.lit,'no logs, not lit');assert.deepStrictEqual(L.fireFrom(L.fireSave(ff)),ff);
assert.strictEqual(L.cookCheck(sl,f,'nope'),'unknown');
// eating: cooked crab heals, never past full; tea is for your unicorn and its time adds up to a cap
const h=L.newHealth(),b={gallop:0};sl=L.newSlots(5);L.addTo(sl,'crabCooked',2);L.addTo(sl,'tea',4);L.addTo(sl,'wood',3);
assert.strictEqual(L.eat(sl,0,{h,buffs:b,uni:true}).r,'full','full hearts: nothing eaten');assert.strictEqual(L.countOf(sl,'crabCooked'),2);
h.hp=2;r=L.eat(sl,0,{h,buffs:b,uni:true});assert(r.r==='heal'&&r.n===2&&h.hp===4,'2 hearts back');
r=L.eat(sl,0,{h,buffs:b,uni:true});assert(r.r==='heal'&&r.n===1&&h.hp===5&&!sl[0],'only up to full; the stack is gone');
assert.strictEqual(L.eat(sl,1,{h,buffs:b,uni:false}).r,'nouni');
r=L.eat(sl,1,{h,buffs:b,uni:true});assert(r.r==='buff'&&b.gallop===C.TEA_TIME);L.eat(sl,1,{h,buffs:b,uni:true});L.eat(sl,1,{h,buffs:b,uni:true});
assert.strictEqual(b.gallop,C.TEA_MAX);assert.strictEqual(L.eat(sl,1,{h,buffs:b,uni:true}).r,'maxed');assert.strictEqual(L.countOf(sl,'tea'),1);
assert.strictEqual(L.eat(sl,2,{h,buffs:b,uni:true}).r,'not-food');
assert(L.rideSpeed(b)>C.RIDE&&L.rideSpeed({gallop:0})===C.RIDE,'tea makes the gallop faster');
b.gallop=1;assert.deepStrictEqual(L.tickBuffs(b,0.5),[]);assert.deepStrictEqual(L.tickBuffs(b,0.6),['gallop']);assert.strictEqual(b.gallop,0);
// a daily task and a goal for cooking
assert(L.TASK.cook&&/Cook 2 things on your campfire/.test(L.taskText({k:'cook',need:2})));
assert(!Array.from({length:60},()=>L.newTask(L.newQuests(),{tree:99,crab:99,craft:99,rock:5,cook:0},Math.random)).some(t=>t.k==='cook'),'no cooking task before you have a campfire');
assert(Array.from({length:200},()=>L.newTask(L.newQuests(),{tree:99,cook:99},Math.random)).some(t=>t.k==='cook'));
let q=L.newQuests();let out=L.questEvent(q,'cook');assert(out.some(o=>o.type==='goal'&&o.g.id==='cook'),'first thing cooked: Camp Cook stamp');

// ---- in the game ----
const g=boot({intro:INTRO_DONE}); // the castaway opening has its own test (toy11)
const {ui,doc,frame}=g;ui.crabPause=true;ui.newsOff=true;ui.uni.meetT=-1e9;
const A=ui.actor,H=ui.islands[0].g;
const hint=()=>doc.getElementById('hint').textContent;
// flint from a rock: force a sure one
const rk=ui.rocks.find(x=>x.isl===0&&x.cell&&x.s.left>0);ui.flintDry=C.FLINT_SURE-1;
A.pos.x=rk.x+1.5;A.pos.z=rk.z;ui.mineRock(rk);
assert(ui.drops.some(d=>d.alive&&d.item==='flint'),'a flint pops out of the rock');assert.strictEqual(ui.flintDry,0);
ui.flintOff=true;
// craft a campfire
ui.clearBar();ui.gain('wood',3);ui.gain('stone',5);ui.gain('flint',2);
assert(/Flint!/.test(hint()),'first flint says what it is for ('+hint()+')');
ui.openCraft(ui.benches[0]);assert.strictEqual(ui.craftTab,'outdoor','the workbench opens on Outdoor, where the campfire is ready');
assert(doc.querySelector('#cards [data-id="campfire"] button:not([disabled])'),'Craft button on for the campfire');
assert.strictEqual(ui.craftItem('campfire'),'ok');ui.closeSheet();
assert(ui.bar.some(x=>x&&x.id==='campfire')&&!ui.bar.some(x=>x&&(x.id==='wood'||x.id==='stone'))&&L.countOf(ui.bar,'flint')===2,'3 wood and 5 stone became a fire ring; the flint stays');
// place it on the tile south of the start spot
const s0=H.marks['@'][0],sp=L.center(H,s0.c,s0.r);A.pos.x=sp.x;A.pos.z=sp.z;A.yaw=0;frame(2);
ui.setBuild(true);frame(2);assert.strictEqual(ui.build.why,'ok','can place in front');ui.doAction();frame(30);ui.setBuild(false);frame(2);
const fire=ui.placed.find(x=>x.id==='campfire');assert(fire&&fire.c===s0.c&&fire.r===s0.r+1&&fire.cook,'campfire placed');
assert(L.isSolid(H,fire.c,fire.r),'it blocks its tile');assert(fire.obj.userData.fire.flames.length>=3,'it has flames');
assert(!fire.cook.lit&&fire.cook.fuel===C.BURN&&!fire.obj.userData.fire.fire.visible&&fire.obj.userData.fire.logs.visible,'a new ring: logs in, not lit, no flames');
assert.strictEqual(ui.questAvail().cook,99,'cooking tasks can show up now');
// the action button cooks
frame(3);assert.strictEqual(ui.target&&ui.target.kind,'fire','the button targets the fire');
ui.gain('meat',2);ui.gain('starflower',2);
assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Campfire','unlit: the button shows the flint');
ui.doAction();assert(ui.fireOpen===fire&&ui.menuOpen&&!doc.getElementById('cook').classList.contains('hide'),'campfire sheet open');
assert(/Not lit/.test(doc.getElementById('firetx').textContent)&&doc.querySelector('#cookcards [data-id="crabCooked"] button').disabled,'cold: no cooking yet');
doc.getElementById('lightb').click();assert(fire.cook.lit&&L.countOf(ui.bar,'flint')===1,'lit with one flint');
frame(2);assert(fire.obj.userData.fire.fire.visible&&doc.getElementById('lightb').classList.contains('hide')&&/Burning · about 15 min/.test(doc.getElementById('firetx').textContent),'flames, and the sheet says how long it burns ('+doc.getElementById('firetx').textContent+')');
ui.closeSheet();frame(2);assert.strictEqual(doc.getElementById('act').getAttribute('aria-label'),'Cook');ui.doAction();
const cards=[...doc.querySelectorAll('#cookcards .card')];assert.strictEqual(cards.map(c=>c.dataset.id).join(),'crabCooked,tea,bogCooked,leather');
cards[0].querySelector('button').click();g.key('1',true);g.key('1',false);g.key('2',true);g.key('2',false);
assert.strictEqual(fire.cook.list.join(),'crabCooked,crabCooked,tea','two crabs and a tea on the fire');
assert(!ui.bar.some(x=>x&&(x.id==='meat'||x.id==='starflower')),'the meat and starflowers went on the fire');
assert(/Cooking cooked crab · 2 more waiting/.test(doc.getElementById('onfire').textContent),'the sheet says what is cooking ('+doc.getElementById('onfire').textContent+')');
assert(doc.querySelector('#cookcards [data-id="crabCooked"] button').disabled,'no more meat: Cook is off');
// picking it up waits until the cooking is done
ui.closeSheet();assert.strictEqual(ui.pickUp(fire),false);assert(/still cooking/.test(hint()));
frame(1);assert(fire.obj.userData.fire.chunk.visible&&!fire.obj.userData.fire.kettle.visible,'a crab chunk turns on the spit');
const tasksCook0=ui.quests.counts.cook;
frame(700);
assert.strictEqual(fire.cook.list.length,0,'all cooked');assert.strictEqual(ui.quests.counts.cook,tasksCook0+3,'3 things cooked count for tasks and goals');
frame(120);
const n=id=>L.countOf(ui.bar,id);assert(n('crabCooked')===2&&n('tea')===1,'the food hopped into your bar: '+JSON.stringify(ui.bar));
// eating
const hp=ui.health;hp.hp=hp.max;let i=ui.bar.findIndex(x=>x&&x.id==='crabCooked');ui.tapSlot(i);
assert(n('crabCooked')===2&&/hearts are full/.test(hint()),'full hearts: nothing eaten ('+hint()+')');
hp.hp=2;ui.tapSlot(i);assert(hp.hp===4&&n('crabCooked')===1,'2 hearts back');
assert.strictEqual(doc.querySelectorAll('#hearts .h:not(.off)').length,4,'the heart row shows it');
// tea: you need your unicorn
i=ui.bar.findIndex(x=>x&&x.id==='tea');ui.tapSlot(i);assert(n('tea')===1&&/for a unicorn/.test(hint()),'no unicorn yet');
ui.uni.met=true;ui.uni.name='Clover';ui.tapSlot(i);
assert(n('tea')===0&&ui.buffs.gallop===C.TEA_TIME,'tea drunk: a minute of fast galloping');frame(2);
const bf=doc.getElementById('buff');assert(!bf.classList.contains('hide')&&bf.classList.contains('wait')&&doc.getElementById('bufft').textContent==='1:00','the timer shows, waiting while you walk');
frame(120);assert.strictEqual(ui.buffs.gallop,C.TEA_TIME,'the time only runs while you ride');
// ride: faster with tea, and the time counts down
ui.placeUni(A.pos.x+1.2,A.pos.z,0);frame(2);ui.mountUni();frame(30);assert.strictEqual(A.mode,'ride');
frame(62);assert(ui.buffs.gallop<C.TEA_TIME-0.9&&!bf.classList.contains('wait'),'counts down while riding: '+ui.buffs.gallop);
assert(L.rideSpeed(ui.buffs)>C.RIDE);
// save and load: the cooking line and the tea time come back
ui.dismountUni();frame(40);
fire.cook.list.push('tea');const sv=g.snap();
const fs0=sv.placed.find(x=>x.id==='campfire').cook;assert(fs0.list.join()==='tea'&&fs0.lit&&fs0.fuel>0,'what is on the fire, and its logs, are saved');assert(sv.buffs.gallop>50);
const g2=boot(sv);g2.frame(3);const f2=g2.ui.placed.find(x=>x.id==='campfire');
assert(f2&&f2.cook.list[0]==='tea'&&f2.cook.lit,'the tea is still brewing after a reload');
// it burns out after a day; 3 logs and a flint light it again; sleeping burns the night away too
{ const u=g2.ui;u.crabPause=true;u.newsOff=true;u.flintOff=true;f2.cook.list.length=0;f2.cook.fuel=0.2;g2.frame(30);
  assert(!f2.cook.lit&&f2.cook.fuel===0&&!f2.obj.userData.fire.fire.visible&&!f2.obj.userData.fire.logs.visible,'burned out: no flames, no logs');
  assert(/burned out/.test(g2.doc.getElementById('hint').textContent));
  u.clearBar();u.gain('wood',6);u.gain('flint',1);const p2=f2.obj.position;u.actor.pos.x=p2.x;u.actor.pos.z=p2.z-2;g2.frame(3);u.openCook(f2);
  assert(g2.doc.getElementById('lightb').disabled,'no logs: can\'t light');u.logsNow();assert(!f2.cook.lit&&f2.cook.fuel===C.BURN);
  assert.strictEqual(u.lightNow(),'lit');assert.strictEqual(L.countOf(u.bar,'flint'),0);u.logsNow();assert(f2.cook.fuel>C.BURN*1.9,'tended: 2 days of logs');
  u.closeSheet();const before=f2.cook.fuel;u.burnAll(600);assert(Math.abs(f2.cook.fuel-(before-600))<1e-6,'sleep burns the skipped time'); }assert(Math.abs(g2.ui.buffs.gallop-sv.buffs.gallop)<0.01,'tea time back');
assert(g2.ui.quests.counts.cook===sv.quests.counts.cook);
// the workbench sheet no longer closes the phone when you're far from the bench
g2.ui.openCraft(g2.ui.benches[0]);g2.ui.closeSheet();g2.ui.actor.pos.x+=30;g2.frame(2);g2.ui.openPhone();g2.frame(5);assert(g2.ui.phoneOpen,'phone stays open far from the bench');
// a done task wobbles like jelly: its corner radii keep changing, each on its own
{ const u=g2.ui;u.closeSheet();u.actor.pos.x-=30;g2.frame(3);u.quests.tasks[0]={k:'tree',need:1,have:1,pay:10,done:true,x2:false};u.openPhone('tasks');g2.frame(2);
  const el=g2.doc.querySelector('#ptasks .task.done');assert(el,'a done card');const r1=el.style.borderRadius;g2.frame(20);const r2=el.style.borderRadius;
  assert(r1&&r2&&r1!==r2,'corners move: '+r1+' -> '+r2);const v=r2.replace('/','').trim().split(/\s+/).map(parseFloat);
  assert(v.length===8&&new Set(v.map(Math.round)).size>3&&v.every(x=>x>=7&&x<=32),'8 different small radii, never a pill: '+r2); u.closeSheet(); }
assert.strictEqual(g.errs.length+g2.errs.length,0,'no errors: '+g.errs.concat(g2.errs).join(' | '));
}, 180_000);
