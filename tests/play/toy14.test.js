// Toy 14: half hearts, crab shell armor, and sockets on the avatar (and the unicorn).
// Damage now counts in half hearts and comes from the creature list (Clacker 1, sometimes 1½; Bogdog 1 until the
// telegraphed attacks in step 3). Armor sits in a fourth gear slot, takes half a heart off each hit, wears down,
// cracks, and is fixed at the workbench with 2 cracked shells. It shows on your avatar through sockets.
// Ported from the toy's toy14.test.js (Unicorn Island): the same play-through, now under Vitest.
import assert from 'node:assert';
import { test } from 'vitest';
import { createRules } from '../../src/core/rules';
import { boot as boot0, data, INTRO_DONE, stats } from './boot.js';

const boot = (save, pre) => boot0(save, { pre });
const log = () => {};

test('Toy 14: half hearts, crab shell armor, and sockets on the avatar (and the unicorn).', () => {
const L=createRules(data),C=L.C;

// ---- damage lives in the creature list ----
const crab=L.CREATURES.crab,bog=L.CREATURES.bog;
assert(crab.hurts.hearts===1&&crab.hurts.big.hearts===1.5,'Clacker: 1 heart, a big pinch 1½ (Brandon: 1 to 1.5)');
assert.strictEqual(bog.hurts.hearts,1,'Bogdog charge bite: 1 heart until the telegraphed attacks');
assert.deepStrictEqual(bog.attacks.map(a=>a.id+':'+a.hearts),['bite:3','spin:2','lunge:3'],'step 3 numbers are in the list, ready');
assert.strictEqual(L.hitHearts(crab,0.99),1);assert.strictEqual(L.hitHearts(crab,0.01),1.5);assert.strictEqual(L.hitHearts(bog,0),1,'no big bite');
let big=0;for(let i=0;i<1000;i++)if(L.hitHearts(crab,i/1000)>1)big++;assert(big>250&&big<450,'about 1 pinch in 3 is a big one: '+big);
assert.deepStrictEqual([0.5,1,1.5,2,2.5].map(L.heartsText),['half a heart','1 heart','1½ hearts','2 hearts','2½ hearts']);
assert.strictEqual(L.hitsText(crab),'1 heart, sometimes 1½');assert.strictEqual(L.hitsText(bog),'1 heart');
{const dx=L.newDex();L.dexMeet(dx,'crab');const v=L.dexView(dx,'crab');assert.strictEqual(v.facts.find(f=>f.k==='Hits').v,'1 heart, sometimes 1½','the bestiary says how hard it hits');}

// ---- half hearts ----
{const h=L.newHealth();assert.strictEqual(L.hurt(h,1.5),'hurt');assert.strictEqual(h.hp,3.5,'1½ off 5');
 h.safe=0;L.hurt(h,0.5);assert.strictEqual(h.hp,3);h.safe=0;L.hurt(h,2.5);assert.strictEqual(h.hp,0.5,'down to half a heart');
 h.safe=0;assert.strictEqual(L.hurt(h,1),'ko','half a heart left, a 1 heart hit: faint');
 const g=L.newHealth();g.hp=4.5;g.calm=99;g.heal=0;for(let t=0;t<C.HEAL_EVERY+1;t+=0.5)L.tickHealth(g,0.5,false);assert.strictEqual(g.hp,5,'healing never goes past full');}

// ---- armor ----
assert.deepStrictEqual(L.GEAR.map(g=>g.id),['axe','pick','weapon','armor','shovel'],'a fourth gear slot (and a shovel since Dec 21)');
assert.strictEqual(L.gearOf('shellArmor'),'armor');assert.strictEqual(L.capOf('shellArmor'),1);
assert.deepStrictEqual(L.CATALOG.shellArmor.cost,{shellIntact:1,shellCracked:4});assert.deepStrictEqual(L.CATALOG.shellArmor.fix,{shellCracked:2},'cheap to fix: 2 cracked shells');
assert(L.recipesIn('tools').includes('shellArmor'),'on the Tools tab');
{const k=L.newKit(),b=L.newSlots(5);L.addTo(b,'shellIntact',1);L.addTo(b,'shellCracked',3);
 assert.strictEqual(L.craftCheck(b,k,'shellArmor'),'short');L.addTo(b,'shellCracked',3);
 assert.strictEqual(L.craft(b,k,'shellArmor'),'ok');assert.strictEqual(L.armorOn(k),'shellArmor','it goes straight on');assert.strictEqual(L.durOf(k,'shellArmor'),C.SHELL_DUR);
 assert(L.countOf(b,'shellCracked')===2&&!L.countOf(b,'shellIntact'),'cost paid');assert.strictEqual(L.craftCheck(b,k,'shellArmor'),'owned','only one');
 assert.strictEqual(L.fixCheck(b,k,'shellArmor'),'fine','nothing to fix yet');
 let r=L.armorHit(k,1);assert(r.n===0.5&&r.blocked===0.5&&r.left===C.SHELL_DUR-1,'1 heart becomes half');
 r=L.armorHit(k,1.5);assert(r.n===1&&r.blocked===0.5,'a big pinch becomes 1');
 r=L.armorHit(k,0.5);assert(r.n===0.5&&r.blocked===0,'never below half a heart');
 assert.strictEqual(L.armorHit(k,3).n,2.5,'a 3 heart bite becomes 2½ (step 3)');
 assert.strictEqual(L.fixCheck(b,k,'shellArmor'),'ok','worn: it can be fixed');
 let low=0,broke=0;while(L.durOf(k,'shellArmor')>0){const q=L.armorHit(k,1);if(q.low)low++;if(q.broke)broke++;}
 assert(low===1&&broke===1,'one warning when it is thin, one when it cracks');assert(L.cracked(k,'shellArmor'));
 r=L.armorHit(k,1.5);assert(r.n===1.5&&r.blocked===0,'cracked: blocks nothing');
 const b2=L.newSlots(5);L.addTo(b2,'shellCracked',1);assert.strictEqual(L.fixCheck(b2,k,'shellArmor'),'short');assert.strictEqual(L.fix(b2,k,'shellArmor'),'short');
 L.addTo(b2,'shellCracked',1);assert.strictEqual(L.fix(b2,k,'shellArmor'),'ok');assert(L.durOf(k,'shellArmor')===C.SHELL_DUR&&!L.countOf(b2,'shellCracked'),'fixed, 2 shells spent');
 assert.strictEqual(L.fixCheck(L.newSlots(5),L.newKit(),'shellArmor'),'none','nothing to fix if you have none');
 const naked=L.newKit();assert.deepStrictEqual(L.armorHit(naked,1.5),{n:1.5,blocked:0,id:null,left:0,broke:false,low:false},'no armor, the whole hit');
 // off and in the bar it keeps its wear
 k.dur.shellArmor=6;assert.strictEqual(L.unequip(b,3,k),'ok');assert(!L.armorOn(k)&&L.countOf(b,'shellArmor')===1&&L.durOf(k,'shellArmor')===6);
 assert.strictEqual(L.armorHit(k,1).n,1,'in the bar it does nothing');
 const i=b.findIndex(q=>q&&q.id==='shellArmor');assert.strictEqual(L.equip(b,i,k),'ok');assert(L.armorOn(k)==='shellArmor'&&L.durOf(k,'shellArmor')===6,'back on, same wear');}
// kits load (missing parts are filled as src/core/save.ts fills them); wear is clamped
const kitFrom=o=>L.kitFrom({gear:[],wear:[],dur:{},...o});
{const k=kitFrom({gear:[{id:'axe2',n:1},{id:'pick',n:1},{id:'gloves',n:1}],wear:['crown']});assert(k.gear.length===L.GEAR.length&&k.gear[3]===null&&k.gear[2].id==='gloves'&&k.wear[0]==='crown','a toy 13 kit: no armor');
 const k2=kitFrom({gear:[null,null,null,{id:'shellArmor',n:1}],dur:{shellArmor:99,nope:3}});assert.deepStrictEqual(k2.dur,{shellArmor:C.SHELL_DUR},'wear is clamped');
 const k3=kitFrom({gear:[null,null,null,{id:'gloves',n:1}]});assert.strictEqual(k3.gear[3],null,'only armor goes in the armor slot');
 assert.strictEqual(L.dropOn([{id:'gloves',n:1}],0,k3.gear,3,id=>L.fitsGear(3,id)),'no');}

// ---- sockets ----
assert.deepStrictEqual(L.SOCKETS.player,['head','chest','back','handR','handL']);assert.deepStrictEqual(L.SOCKETS.unicorn,['head','back']);
assert.deepStrictEqual(L.fitList('player',['shellArmor']).map(f=>f.socket+'='+f.piece),['chest=shellPlate','back=shellBack','head=shellCap']);
assert.deepStrictEqual(L.fitList('unicorn',['shellArmor']).map(f=>f.socket),['back','head'],'a rig only gets the sockets it has');
L.ITEMS.hat={name:'Hat',tier:'one',fit:{head:'hat'}};assert.deepStrictEqual(L.fitList('player',['hat','shellArmor']).map(f=>f.socket+'='+f.piece),['head=hat','chest=shellPlate','back=shellBack'],'first item wins a socket');delete L.ITEMS.hat;
assert.deepStrictEqual(L.fitList('player',['wood',null]),[],'things with no fit wear nothing');

// ---- in the game ----
const g=boot({intro:INTRO_DONE,kit:{gear:[{id:'axe',n:1},{id:'pick',n:1},{id:'gloves',n:1}]}});
const {ui,doc,frame}=g;ui.newsOff=true;ui.flintOff=true;ui.bogOff=true;ui.crabPause=true;
const $=id=>doc.getElementById(id),H=ui.health;
assert(!g.errs.length,g.errs.join());
assert.strictEqual(ui.kit.gear.length,ui.L.GEAR.length,'a toy 13 save loads with an empty armor slot');
const hearts=()=>({full:doc.querySelectorAll('#hearts .h:not(.off):not(.half)').length,half:doc.querySelectorAll('#hearts .h.half').length,off:doc.querySelectorAll('#hearts .h.off').length});
// a big pinch, naked: 1½ hearts, shown as a half heart
const cr=ui.crabs[0];ui.hitRand=()=>0;H.safe=0;ui.hurtYou(cr,1,0,1);
assert.strictEqual(H.hp,3.5,'a big pinch takes 1½');assert(ui.lastHit.big&&ui.lastHit.naked===1.5);
assert.deepStrictEqual(hearts(),{full:3,half:1,off:1},'3 full, a half, an empty one');assert(/3 and a half of 5/.test($('hearts').getAttribute('aria-label')));
assert(doc.querySelector('#hearts .h.half clipPath'),'the half heart is a clipped fill');
assert(/1 heart, sometimes 1½ hearts/.test($('hint').textContent),'the first pinch says how much: '+$('hint').textContent);
// healing a half heart row back up
H.calm=99;for(let i=0;i<2000&&H.hp<H.max;i++)frame();assert.strictEqual(H.hp,5,'hearts come back to full, never past it');
assert.deepStrictEqual(hearts(),{full:5,half:0,off:0});
// craft crab shell armor
ui.clearBar();ui.gain('shellIntact',1);ui.gain('shellCracked',6);
ui.openCraft();ui.setTab('tools');frame();
const card=()=>doc.querySelector('.card[data-id="shellArmor"]');assert(card(),'a card for it on the Tools tab');assert.strictEqual(card().querySelector('button').textContent,'Craft');
assert.strictEqual(ui.craftItem('shellArmor'),'ok');assert.strictEqual(ui.kit.gear[3].id,'shellArmor','it goes on');
assert(/takes half a heart off every hit/.test($('hint').textContent),$('hint').textContent);
assert.strictEqual(card().querySelector('button').textContent,'Have it','fresh armor: nothing to fix');
ui.closeSheet();frame(2);
// it shows on the avatar, through sockets
const S=ui.doll.sockets,shown=s=>S[s].children.filter(c=>c.visible&&c.userData.piece).map(c=>c.userData.piece);
assert.deepStrictEqual(['head','chest','back'].map(shown),[['shellCap'],['shellPlate'],['shellBack']],'helmet, chest plate and back shell');
assert(S.chest.children[0].children.length>=3,'the plate is built from shapes');
assert.deepStrictEqual(shown('handR').concat(shown('handL')),[],'nothing in the hands');
// a pinch with armor on: half a heart, and it wears
ui.hitRand=()=>1;H.safe=0;ui.hurtYou(cr,1,0,1);
assert.strictEqual(H.hp,4.5,'armor takes half a heart off the pinch');assert.strictEqual(ui.kit.dur.shellArmor,C.SHELL_DUR-1,'one hit used');
assert(/took half a heart off that/.test($('hint').textContent),$('hint').textContent);
ui.hitRand=()=>0;H.safe=0;ui.hurtYou(cr,1,0,1);assert.strictEqual(H.hp,3.5,'a big pinch through armor: 1');
// the Gear screen: a slot per job, the armor slot shows its wear
ui.openGear();frame();
const gs=[...doc.querySelectorAll('#gslots .slot')];assert.strictEqual(gs.length,ui.L.GEAR.length);
assert(gs[3].querySelector('.dur s')&&/hits left/.test(gs[3].getAttribute('aria-label')),'wear bar and label: '+gs[3].getAttribute('aria-label'));
assert.strictEqual(gs[3].querySelector('.dur s').style.width,Math.round((C.SHELL_DUR-2)/C.SHELL_DUR*100)+'%');
assert(/Armor/.test(doc.querySelector('#gslots').textContent));
// take it off: the hits come in whole, and the avatar is back to its shirt
ui.unequipToBar(3);frame();assert(!ui.kit.gear[3]&&ui.bar.some(q=>q&&q.id==='shellArmor'),'off, into the bar');
assert.deepStrictEqual(['head','chest','back'].map(shown),[[],[],[]],'no armor showing');
assert(doc.querySelector('#gbar .slot .dur'),'in the bar it still shows its wear');
H.hp=5;H.safe=0;ui.hitRand=()=>1;ui.hurtYou(cr,1,0,1);assert.strictEqual(H.hp,4,'no armor on: a whole heart');
ui.equipFromBar(ui.bar.findIndex(q=>q&&q.id==='shellArmor'));frame();assert.deepStrictEqual(shown('chest'),['shellPlate'],'back on');
ui.closeSheet();
// wear it out: low warning, then cracked
let lowSeen=false;H.hp=5;
while(ui.kit.dur.shellArmor>0){H.safe=0;H.hp=5;ui.hurtYou(cr,1,0,1);if(/wearing thin/.test($('hint').textContent))lowSeen=true;}
assert(lowSeen,'a warning when it wears thin');assert(/cracked! It blocks nothing/.test($('hint').textContent),$('hint').textContent);
assert.deepStrictEqual(shown('chest'),['shellPlate~cracked'],'it looks cracked');
H.safe=0;H.hp=5;ui.hurtYou(cr,1,0,1);assert.strictEqual(H.hp,4,'cracked armor blocks nothing');
// fix it at the workbench: the card turns into Fix
ui.clearBar();ui.gain('shellCracked',1);ui.openCraft();ui.setTab('tools');frame();
assert.strictEqual(card().querySelector('button').textContent,'Fix','a Fix button');assert(card().querySelector('button').disabled,'one shell is not enough');
assert(/Cracked/.test(card().textContent));
ui.gain('shellCracked',1);ui.setTab('tools');frame();assert(!card().querySelector('button').disabled,'2 shells: ready');assert(doc.querySelector('.tab[data-cat="tools"]'));
assert(doc.querySelector('.tab[data-cat="tools"]'),'tools tab');
assert.strictEqual(ui.craftItem('shellArmor'),'ok','fixed');assert.strictEqual(ui.kit.dur.shellArmor,C.SHELL_DUR);assert(!ui.bar.some(q=>q&&q.id==='shellCracked'),'2 shells spent');
assert(/fixed/.test($('hint').textContent));assert.deepStrictEqual(shown('chest'),['shellPlate'],'good as new on the avatar');
ui.closeSheet();
// Bogdog's bite with armor on: half a heart
const bg=ui.bogs[0];H.safe=0;H.hp=5;ui.hurtYou(bg,1,0,1);assert.strictEqual(H.hp,4.5,'a Bogdog bite through armor: half a heart');
// the unicorn has sockets too, and the same dressing works on it
assert(ui.uni.sockets&&ui.uni.sockets.head&&ui.uni.sockets.back,'unicorn sockets: head and back');
ui.dress(ui.uni,'unicorn',['shellArmor']);assert(ui.uni.sockets.back.children.some(c=>c.visible&&c.userData.piece==='shellBack'),'a piece snaps onto the unicorn the same way');
ui.dress(ui.uni,'unicorn',[]);assert(!ui.uni.sockets.back.children.some(c=>c.visible),'and comes off');
assert(!g.errs.length,g.errs.join());
// save: wear and half hearts are kept
H.hp=2.5;H.safe=0;ui.kit.dur.shellArmor=7;ui.renderArmor();
const sv=g.snap();assert(sv.hp===2.5&&sv.kit.dur.shellArmor===7&&sv.kit.gear[3].id==='shellArmor',JSON.stringify(sv.kit)+' '+sv.hp);
const g2=boot(sv);assert(g2.ui.health.hp===2.5&&g2.ui.kit.dur.shellArmor===7&&g2.ui.kit.gear[3].id==='shellArmor','it all comes back');
assert.deepStrictEqual(g2.ui.doll.sockets.chest.children.filter(c=>c.visible).map(c=>c.userData.piece),['shellPlate'],'wearing it after a reload');
assert.strictEqual(g2.doc.querySelectorAll('#hearts .h.half').length,1,'the half heart after a reload');
const g3=boot({intro:INTRO_DONE,hp:2.7,kit:{gear:[null,null,null,{id:'shellArmor',n:1}],dur:{shellArmor:0}}});
assert(g3.ui.health.hp===2.5&&L.cracked(g3.ui.kit,'shellArmor'),'odd hearts round to halves; a cracked one stays cracked');
assert.deepStrictEqual(g3.ui.doll.sockets.head.children.filter(c=>c.visible).map(c=>c.userData.piece),['shellCap~cracked']);
assert(!g2.errs.length&&!g3.errs.length,g2.errs.concat(g3.errs).join());
}, 180_000);
