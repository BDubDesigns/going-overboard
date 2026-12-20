// Toy 13: one creature list for every creature, one shared runtime, and a bestiary on the pause Menu.
// Clacker and Bogdog now come from L.CREATURES and play as before (the toy 4 and toy 12 tests still pass);
// here: the list itself, the bestiary rules, meeting and bonking counts, the bestiary sheet, saves, and adding
// a brand new creature with nothing but a list entry.
// Ported from the toy's toy13.test.js (Unicorn Island): the same play-through, now under Vitest.
import assert from 'node:assert';
import { test } from 'vitest';
import { createRules } from '../../src/core/rules';
import { boot as boot0, data, INTRO_DONE, stats } from './boot.js';

const boot = (save, pre) => boot0(save, { pre });
const log = () => {};

test('Toy 13: one creature list for every creature, one shared runtime, and a bestiary on the pause Menu.', () => {
const J=o=>JSON.parse(JSON.stringify(o));
const L=createRules(data),C=L.C;
// ---- the creature list ----
assert.deepStrictEqual(L.CREATURE_IDS,['crab','bog']);
L.CREATURE_IDS.forEach(id=>{const d=L.CREATURES[id];
  ['name','what','desc','where','brain','zone','count','mood','hp','back','hurts','bonk','move','spawn','drops','look','view'].forEach(k=>assert(d[k]!==undefined,id+' has '+k));
  assert.strictEqual(d.kind,id,'its kind is its id');assert.strictEqual(d.tame,false,id+' cannot be tamed yet');
  ['bait','variants','attacks'].forEach(k=>assert(Array.isArray(d[k]),id+' has room for '+k));assert('night' in d,id+' has room for a night variant');
  d.drops.forEach(r=>assert(L.ITEMS[r.id]&&(!r.or||L.ITEMS[r.or]),'drops are real items'));});
assert.strictEqual(L.CREATURES.crab.name,'Clacker');assert.strictEqual(L.CREATURES.bog.name,'Bogdog');
// the same numbers as before toy 13
assert(L.CREATURES.crab.hp===3&&L.CREATURES.bog.hp===7&&L.CREATURES.crab.back===45&&L.CREATURES.bog.back===60);
assert.deepStrictEqual(L.CREATURES.crab.move,{WALK:1.3,CHASE:3,CLOSE:1.15,PINCH:1.7,WIND:0.45,COOL:1.4,R:0.35},'crab moves as before');
assert.deepStrictEqual(L.CREATURES.bog.move,{WALK:1.1,CHASE:5.8,DASH:3,PANT:1.7,REV:0.55,CLOSE:1.05,BITE:1.55,WIND:0.38,COOL:1.1,R:0.42},'Bogdog moves as before');
// Bogdog counts: the same picks per game day as toy 12's own formula
const old=day=>{const r=L.rng(day*4111+7);r();r();return 1+(r()<0.5?1:0);};
for(let d=1;d<200;d++)assert.strictEqual(L.mobCount(L.CREATURES.bog,d,false),old(d),'day '+d);
for(let d=1;d<20;d++){assert.strictEqual(L.mobCount(L.CREATURES.crab,d,false),C.CRABS);assert.strictEqual(L.mobCount(L.CREATURES.crab,d,true),C.CRABS);}
// drops draw the dice in the same order as before
const seq=a=>{let i=0;return()=>a[i++%a.length];};
assert.deepStrictEqual(L.mobDrops(L.CREATURES.crab,seq([0.1,0.9])).map(d=>d.id),['meat','shellIntact']);
assert.deepStrictEqual(L.mobDrops(L.CREATURES.crab,seq([0.9,0.1])).map(d=>d.id),['meat','shellCracked','claw']);
assert.deepStrictEqual(L.mobDrops(L.CREATURES.bog,seq([0.1])).map(d=>d.id),['hide','bogMeat','fang']);
// moods
assert.strictEqual(L.mobMood(L.CREATURES.crab,2),'angry');assert.strictEqual(L.mobMood(L.CREATURES.crab,3),'warn');
assert.strictEqual(L.mobMood(L.CREATURES.bog,6,'charge'),'charge');assert.strictEqual(L.mobMood(L.CREATURES.bog,6,'calm'),'calm');
// ---- bestiary rules ----
let dx=L.newDex();
assert.strictEqual(L.dexView(dx,'bog').name,'???','unmet: ???');assert.strictEqual(L.dexView(dx,'bog').known,false);assert.deepStrictEqual(L.dexView(dx,'bog').facts,[],'nothing given away');
assert.strictEqual(L.dexMeet(dx,'crab'),true,'first meeting');assert.strictEqual(L.dexMeet(dx,'crab'),false);assert.strictEqual(dx.crab.met,2);
assert.strictEqual(L.dexNew(dx),1,'one new to look at');L.dexBonk(dx,'crab');assert.strictEqual(dx.crab.bonked,1);
L.dexBonk(dx,'bog');assert(dx.bog.met===1&&dx.bog.bonked===1,'bonking one counts as meeting it');
const vc=L.dexView(dx,'crab');assert(vc.known&&vc.name==='Clacker'&&vc.desc.length>10&&vc.met===2&&vc.bonked===1);
const fact=(v,k)=>v.facts.find(f=>f.k===k).v;
assert(/beach/.test(fact(vc,'Lives'))&&fact(vc,'How many')==='3, day and night','where and when: '+JSON.stringify(vc.facts));
assert.strictEqual(fact(vc,'Drops'),'Crab meat (always), Intact shell (about 1 in 4) or Cracked shell, Crab claw (about 1 in 3)');
assert.strictEqual(fact(vc,'Tame'),'Not yet');
const vb=L.dexView(dx,'bog');assert(/Pebble Rock/.test(fact(vb,'Lives'))&&fact(vb,'How many')==='1 or 2 by day, 4 at night'&&/Bogdog fang \(about 1 in 5\)/.test(fact(vb,'Drops')),JSON.stringify(vb.facts));
// saves: kept as they are (a badly shaped one never gets here: src/core/save.ts discards it)
assert.deepStrictEqual(L.dexFrom(L.dexSave(dx)),dx);
assert.deepStrictEqual(L.dexFrom({}),{},'a save is taken as it is');
assert.deepStrictEqual(L.dexFrom({crab:{met:2,bonked:1,seen:true},nope:{met:9,bonked:0,seen:false}}),{crab:{met:2,bonked:1,seen:true}},'unknown creatures are dropped');

// ---- in the game ----
const g=boot({intro:INTRO_DONE,kit:{gear:[{id:'axe',n:1},{id:'pick',n:1},{id:'gloves',n:1}]}});
const {ui,doc,frame}=g;ui.newsOff=true;ui.flintOff=true;ui.bogOff=true;ui.crabPause=true;
const A=ui.actor,H=ui.islands[0].g,$=id=>doc.getElementById(id);
assert.strictEqual(ui.mobs.length,C.CRABS+C.BOG_NIGHT,'every creature in one list');
assert(ui.crabs.every(c=>ui.mobs.includes(c)&&c.def===ui.L.CREATURES.crab)&&ui.bogs.every(b=>ui.mobs.includes(b)&&b.def===ui.L.CREATURES.bog));
assert(ui.crabs.every(c=>c.on&&c.root.visible),'crabs out from the start');
assert($('mdot').classList.contains('hide'),'nothing new yet');
// walk up to a crab: met, a dot on Menu
const cr=ui.crabs[0];ui.crabs.slice(1).forEach(c=>{c.s.hp=0;c.s.back=1e9;c.root.visible=false;});
A.pos.set(cr.x+(C.MEET_TILES-1)*C.TILE*0.7,A.pos.y,cr.z);
const near=L.cellAt(H,A.pos.x,A.pos.z);if(!L.canStand(H,A.pos.x,A.pos.z,0.3)){A.pos.set(cr.x+1.2,A.pos.y,cr.z);}
frame(3);
assert.strictEqual(ui.dex.crab&&ui.dex.crab.met,1,'met a crab: '+JSON.stringify(ui.dex));
assert(!$('mdot').classList.contains('hide')&&$('mdot').textContent==='1','a pink dot on Menu');assert(/new in your bestiary/.test($('menub').getAttribute('aria-label')));
frame(30);assert.strictEqual(ui.dex.crab.met,1,'the same crab counts once');
// bonk it: counted
ui.mobRand=null;cr.grow=1;let n=0;while(cr.s.hp>0&&n<10){cr.stun=0;ui.bonkMob(cr);n++;}
assert.strictEqual(n,2,'claw gloves: 2 bonks');assert.strictEqual(ui.dex.crab.bonked,1,'bonked 1');assert.strictEqual(ui.quests.counts.crab,1);
// the bestiary
ui.openPause();assert(ui.paused);
assert(!$('pdexn').classList.contains('hide')&&/1 of 2/.test($('pdexs').textContent),'the row says New, 1 of 2 met: '+$('pdexs').textContent);
$('pdex').click();assert(ui.dexOpen&&!$('pbest').classList.contains('hide')&&$('pmain').classList.contains('hide'),'bestiary open');
assert.strictEqual($('ptitle').textContent,'Bestiary');assert.strictEqual(ui.dexSel,'crab','opens on the new one');
assert.strictEqual($('dexnm').textContent,'Clacker');assert(/sideways/.test($('dexds').textContent));
assert.strictEqual($('dexmet').textContent,'1');assert.strictEqual($('dexbonk').textContent,'1');
assert(doc.querySelectorAll('.dexfact').length===5&&/Not yet/.test($('dexfacts').textContent),'facts: '+$('dexfacts').textContent);
assert(ui.dex.crab.seen&&$('mdot').classList.contains('hide'),'looked at: the dot goes');
const chips=[...doc.querySelectorAll('.dexchip')];assert.deepStrictEqual(chips.map(c=>c.textContent),['Clacker','???'],'Bogdog not met yet');
const r0=stats.renders;frame(10);assert(stats.renders-r0>=20,'the model is drawn while it is open (as well as the island)');
// the Bogdog: a shadow
chips[1].click();assert.strictEqual(ui.dexSel,'bog');assert.strictEqual($('dexnm').textContent,'???');assert(!$('dexq').classList.contains('hide'),'a big ?');
assert($('dexcounts').classList.contains('hide'),'no counts for one you have not met');assert.strictEqual(doc.querySelectorAll('.dexfact').length,0);
frame(3);
// keys: arrows switch, Backspace goes back
g.key('ArrowRight',true);g.key('ArrowRight',false);assert.strictEqual(ui.dexSel,'crab');
g.key('Backspace',true);g.key('Backspace',false);assert(!ui.dexOpen&&!$('pmain').classList.contains('hide')&&$('ptitle').textContent==='Paused','back to the menu');
$('pdex').click();$('dexback').click();assert(!ui.dexOpen);$('pdex').click();
// the box wobbles like jelly, each corner on its own
frame(2);const br1=$('dexbox').style.borderRadius;frame(20);const br2=$('dexbox').style.borderRadius;
assert(br1&&br2&&br1!==br2,'jelly corners move');const parts=br2.split('/').map(x=>x.trim().split(' '));assert(new Set(parts[0]).size>1,'never all the same: '+br2);
$('pgo').click();assert(!ui.paused&&!ui.dexOpen,'Keep playing closes it all');
// saved
const sv=g.snap();assert.deepStrictEqual(sv.dex,{crab:{met:1,bonked:1,seen:true}});
const g2=boot(sv);assert.deepStrictEqual(J(g2.ui.dex),{crab:{met:1,bonked:1,seen:true}},'comes back after a reload');assert(g2.doc.getElementById('mdot').classList.contains('hide'));
// meeting a Bogdog on Pebble Rock
{ const g4=boot({intro:INTRO_DONE,isl:1,day:1,t:100,uni:{met:true,name:'Clover'}});g4.ui.newsOff=true;g4.ui.crabPause=true;g4.frame(10);
  const b=g4.ui.bogs.find(q=>q.on&&q.root.visible);assert(b,'a Bogdog out');const A4=g4.ui.actor;A4.pos.x=b.x+1;A4.pos.z=b.z;g4.frame(2);
  assert.strictEqual(g4.ui.dex.bog&&g4.ui.dex.bog.met,1,'met a Bogdog');assert.deepStrictEqual(g4.errs,[]); }
// a brand new creature is one list entry (it borrows the crab's look and brain here)
{ const g5=boot({intro:INTRO_DONE},L5=>{
    L5.CREATURES.sandcrab=Object.assign({},L5.CREATURES.crab,{kind:'sandcrab',model:'crab',name:'Sandy',what:'Test crab',ev:'crab',count:{day:2,night:2},
      drops:[{id:'meat',n:2}],downTip:['sandDown','Sandy!',2]});
    L5.CREATURE_IDS.push('sandcrab');});
  const u=g5.ui;u.newsOff=true;u.bogOff=true;u.crabPause=true;g5.frame(5);
  const sc=u.mobs.filter(m=>m.kind==='sandcrab');assert.strictEqual(sc.length,2,'two out, as its entry says');
  assert(sc.every(m=>m.on&&m.root.visible&&u.islands[0].sandcrabSet.has(L.cellAt(u.islands[0].g,m.x,m.z).c+','+L.cellAt(u.islands[0].g,m.x,m.z).r)),'on its patch');
  const m=sc[0];m.grow=1;u.kit.gear[2]={id:'gloves',n:1};let k=0;while(m.s.hp>0&&k<9){m.stun=0;u.bonkMob(m);k++;}
  assert.strictEqual(u.dex.sandcrab.bonked,1,'in the bestiary');g5.frame(60);
  assert.strictEqual(u.drops.filter(d=>d.alive&&d.item==='meat').length,2,'drops as its entry says');
  u.openPause();g5.doc.getElementById('pdex').click();assert.strictEqual(g5.doc.querySelectorAll('.dexchip').length,3,'a chip of its own');
  assert.strictEqual(g5.doc.getElementById('dexnm').textContent,'Sandy');g5.frame(5);assert.deepStrictEqual(g5.errs,[]); }
assert.deepStrictEqual(g.errs,[],'no errors');assert.deepStrictEqual(g2.errs,[]);
}, 180_000);
