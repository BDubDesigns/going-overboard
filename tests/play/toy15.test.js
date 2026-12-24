// Toy 15: Emperor Payne Gwenn, and the shared castaway system. Every castaway (John Owliver too) is a data
// entry: lines, a body (kind + gait + speed), a gate (when they can turn up) and a friendship track. One shared
// brain moves them; the body's gait (hop, waddle, fly) is the look. The Emperor washes up once you have the
// phone and have bonked a crab, Owliver flies over with the news, he asks for a throne (Home tab, only while
// he's asking), and when you bring it he walks to a free spot, builds a hut and sits on his throne out front.
// Ported from the toy's toy15.test.js (Unicorn Island): the same play-through, now under Vitest.
import assert from 'node:assert';
import { test } from 'vitest';
import { createRules } from '../../src/core/rules';
import { boot as boot0, data, INTRO_DONE, stats } from './boot.js';

const boot = (save, pre) => boot0(save, { pre });
const log = () => {};

test('Toy 15: Emperor Payne Gwenn, and the shared castaway system. Every castaway (John Owliver too) is a data', () => {
const L=createRules(data);

// ---- rules ----
assert.deepStrictEqual(L.CAST_IDS,['owliver','payne']);
assert.strictEqual(L.CASTAWAYS.owliver,L.GUIDES.owliver,'Owliver is a castaway and still the guide');
assert(L.CASTAWAYS.owliver.first,'Owliver is always first');
const P=L.CASTAWAYS.payne;assert.strictEqual(P.name,'Emperor Payne Gwenn');
assert(P.body.kind==='penguin'&&P.body.walk==='waddle'&&!P.body.fly,'a penguin who waddles (and does not fly)');
assert(L.CASTAWAYS.owliver.body.walk==='hop'&&L.CASTAWAYS.owliver.body.fly,'Owliver hops short trips and flies long ones');
for(const k of ['hop','waddle','fly'])assert(L.GAITS[k],'gait '+k);
for(const id of L.CAST_IDS){const c=L.CASTAWAYS[id];
  for(const k of ['hello','idle','ask','nudge','thanks','movedIn','nudge','news'])(c[k]||[]).forEach(t=>assert(typeof t==='string'&&t.length<=150,id+' '+k+' line short: '+t));
  for(const o in c.cross||{}){assert(L.CASTAWAYS[o],'crossover lines name a real castaway');for(const k in c.cross[o])c.cross[o][k].forEach(t=>assert(t.length<=150,'cross line short: '+t));}}
assert(P.friend.tiers.length>=4&&P.friend.tiers[0].quest==='throne'&&P.friend.tiers.some(t=>t.id==='secret'),'friendship track: unlock quest first, room for treats, backstory and a secret');
assert.strictEqual(L.castQuest('payne').give,'throne');
// gate: phone and a bonked crab
assert(!L.castGate('payne',{phone:false,counts:{crab:5}}),'no phone: not yet');
assert(!L.castGate('payne',{phone:true,counts:{}}),'no crab yet: not yet');
assert(!L.castGate('payne',{phone:true,counts:{crab:1}}),'phone and a crab, but no plaza yet: not yet');
assert(L.castGate('payne',{phone:true,plaza:true,counts:{crab:1}}),'phone, a crab and the plaza: he can come');
assert(L.castGate('owliver',{}),'Owliver is always here');
assert.strictEqual(L.castNext({},{phone:true,plaza:true,counts:{crab:1}},()=>0.99),'payne');
assert.strictEqual(L.castNext({},{phone:true,counts:{}}),null);
assert.strictEqual(L.castNext({payne:{at:'home'}},{phone:true,plaza:true,counts:{crab:1}}),null,'nobody left to come (for now)');
// one at a time: a made-up second castaway waits until the Emperor has moved in
L.CASTAWAYS.testo={name:'Testo',body:{kind:'penguin'},gate:{},friend:{tiers:[{id:'unlock',quest:null}]},quests:{}};L.CAST_IDS.push('testo');
assert.strictEqual(L.castNext({payne:{at:'quest'}},{phone:true,plaza:true,counts:{crab:1}}),null,'one castaway at a time');
assert.strictEqual(L.castNext({payne:{at:'home'}},{phone:true,plaza:true,counts:{crab:1}}),'testo','the next one once he has moved in');
const picks=new Set();for(let i=0;i<20;i++)picks.add(L.castNext({},{phone:true,plaza:true,counts:{crab:1}},()=>i/20));assert(picks.size===2,'random order');
L.CAST_IDS.pop();delete L.CASTAWAYS.testo;
// crossover lines only once both are here
const oIdle=L.castLines('owliver','idle',['owliver']),oIdle2=L.castLines('owliver','idle',['owliver','payne']);
assert(oIdle.length===L.GUIDES.owliver.idle.length&&oIdle2.length>oIdle.length,'Owliver talks about the Emperor only once he has arrived');
assert(L.castLines('payne','idle',['owliver','payne']).some(t=>/owl/i.test(t)),'and the Emperor about the owl');
assert(/north beach/.test(L.castLine(L.GUIDES.owliver.cross.payne.news[0],{dir:'north'})));
// saves
assert.deepStrictEqual(L.castFrom({payne:{at:'home',fs:0,hut:{c:3,r:4}},owliver:{at:'beach',fs:0},nobody:{at:'home',fs:0}}),{payne:{at:'home',fs:1,hut:{c:3,r:4}}},'only real castaways; moving in is friendship 1');
assert.deepStrictEqual(L.castFrom({payne:{at:'beach',fs:0,spot:{c:2,r:9}}}),{payne:{at:'beach',fs:0,spot:{c:2,r:9}}});
assert.deepStrictEqual(L.castFrom(undefined),{});
assert.deepStrictEqual(L.castSave(L.castFrom({payne:{at:'quest',fs:0,spot:{c:1,r:2}}})),{payne:{at:'quest',fs:0,spot:{c:1,r:2}}});
// the throne recipe shows only while he's asking for it
assert(!L.recipesIn('home').includes('throne')&&!L.RECIPES.includes('throne'),'not a normal recipe');
assert(L.recipesIn('home',L.questRecipes({payne:{at:'quest'}})).includes('throne'),'Home tab while he asks');
assert(!L.recipesIn('home',L.questRecipes({payne:{at:'home'}})).includes('throne'),'gone once he has moved in');
assert.deepStrictEqual(L.CATALOG.throne.cost,{wood:6,stone:3,shellCracked:2},'early things only: wood, stone, shells');
{const sl=L.newSlots(5);L.addTo(sl,'wood',6);L.addTo(sl,'stone',3);L.addTo(sl,'shellCracked',2);const kit=L.newKit();
 assert.strictEqual(L.craftCheck(sl,kit,'throne'),'ok');assert.strictEqual(L.craft(sl,kit,'throne'),'ok');assert.strictEqual(L.countOf(sl,'throne'),1,'a throne in your bar');
 L.addTo(sl,'wood',6);L.addTo(sl,'stone',3);L.addTo(sl,'shellCracked',2);assert.strictEqual(L.craftCheck(sl,kit,'throne'),'owned','one at a time');}

// ---- in the game ----
const save={intro:INTRO_DONE,bar:[{id:'wood',n:20},{id:'stone',n:10},{id:'shellCracked',n:5},null,null],kit:{gear:[{id:'axe',n:1},{id:'pick',n:1},null]}};
const g=boot(save);const {ui,doc,frame}=g;ui.crabPause=true;ui.newsOff=true;ui.flintOff=true;ui.castRand=()=>0.5;ui.uni.meetT=-1e9;
const A=ui.actor,hg=ui.islands[0].g,pill=doc.getElementById('job'),pillT=()=>pill.querySelector('span').textContent+' '+doc.getElementById('jobn').textContent;
assert(ui.gd.on&&!ui.npcOf('payne'),'just you and Owliver');
frame(Math.ceil(ui.CAST_WAIT/0.016)+30);assert(!ui.npcOf('payne'),'no crab bonked yet: nobody comes');
assert(pill.classList.contains('hide'),'no quest pill');
ui.quest('crab');
for(let i=0;i<Math.ceil(ui.CAST_WAIT/0.016)+20&&!ui.npcOf('payne');i++)frame();
const pg=ui.npcOf('payne');assert(pg&&pg.on&&pg.slide,'the Emperor washes up, sliding in on his belly');
assert.strictEqual(ui.cast.payne.at,'beach');
frame(5);assert(pg.look.body.rotation.x>1,'on his belly');
for(let i=0;i<300&&pg.slide;i++)frame();
const pk=L.cellAt(hg,pg.pos.x,pg.pos.z);assert.strictEqual(L.groundOf(hg,pk.c,pk.r),'sand','he lands on the beach');
assert(Math.abs(pg.look.body.rotation.x)<0.05,'up on his feet');
assert(pg.look.crown&&pg.look.cape&&pg.look.feet.length===2,'crown, cape and feet');
// Owliver brings the news
for(let i=0;i<400&&!ui.talk;i++)frame();
assert(ui.talk&&ui.talk.who===ui.gd&&/beach/.test(ui.talk.lines[0])&&/(north|south|east|west) beach/.test(ui.talk.lines[0]),'Owliver flies over with the news: '+(ui.talk&&ui.talk.lines[0]));
assert.strictEqual(doc.getElementById('talkn').textContent,'John Owliver');
assert(/Meet the new castaway/.test(pillT()),'the pill: '+pillT());
for(let i=0;i<10&&ui.talk;i++){ui.nextTalk();ui.nextTalk();frame();}
// walk up to him and talk
for(let i=0;i<200&&ui.npcOf('payne').walk;i++)frame();
// stand beside him on whichever side he's the nearest thing (a tree or a stump may stand on another)
for(const [dx,dz] of [[0,1.3],[0,-1.3],[1.3,0],[-1.3,0],[0.9,0.9],[-0.9,0.9]]){if(!L.canStand(ui.islands[0].g,pg.pos.x+dx,pg.pos.z+dz))continue;A.pos.set(pg.pos.x+dx,A.pos.y,pg.pos.z+dz);frame(3);if(ui.target&&ui.target.who===pg)break;}
assert(ui.target&&ui.target.kind==='guide'&&ui.target.who===pg,'you can talk to him ('+(ui.target&&ui.target.kind)+')');
g.key(' ',true);g.key(' ',false);frame(10);
assert(ui.talk&&ui.talk.who===pg&&doc.getElementById('talkn').textContent==='Emperor Payne Gwenn','his own speech bubble');
assert(pg.speaking&&pg.look.jaw.rotation.x>=0,'his beak moves as he talks');
assert(!L.recipesIn('home',L.questRecipes(ui.cast)).includes('throne'),'no throne recipe before he asks');
for(let i=0;i<20&&ui.talk;i++){ui.nextTalk();ui.nextTalk();frame();}
assert.strictEqual(ui.cast.payne.at,'quest','he asked for a throne');
assert(/throne for the Emperor 0\/1/i.test(pillT()),'the pill: '+pillT());
ui.openCraft();ui.setTab('home');assert(doc.querySelector('#cards [data-id="throne"]'),'the throne is on the Home tab now');
ui.craftItem('throne');ui.closeSheet();frame(3);
assert(L.countOf(ui.bar,'throne')===1,'a throne in your bar');assert(/0?1\/1/.test(pillT())&&/throne/i.test(pillT()),'the pill shows you have it: '+pillT());
// give it to him
// stand beside him on whichever side he's the nearest thing (a tree or a stump may stand on another)
for(const [dx,dz] of [[0,1.3],[0,-1.3],[1.3,0],[-1.3,0],[0.9,0.9],[-0.9,0.9]]){if(!L.canStand(ui.islands[0].g,pg.pos.x+dx,pg.pos.z+dz))continue;A.pos.set(pg.pos.x+dx,A.pos.y,pg.pos.z+dz);frame(3);if(ui.target&&ui.target.who===pg)break;}
g.key(' ',true);g.key(' ',false);frame(3);
assert(ui.talk&&ui.talk.lines[0]===P.thanks[0],'thank you, sort of');
assert.strictEqual(L.countOf(ui.bar,'throne'),0,'he took the throne');
assert.strictEqual(ui.cast.payne.at,'home','moving in (saved straight away)');
const h=ui.huts[0];assert(h&&h.id==='payne'&&L.isSolid(hg,h.c,h.r),'his hut has a spot, and it blocks its tile');
assert(!!L.path(hg,hg.marks['@'][0],ui.islands[0].dockCell),'the way to the dock is still open');
assert(h.build===0,'not built yet');
for(let i=0;i<20&&ui.talk;i++){ui.nextTalk();ui.nextTalk();frame();}
frame(2);assert(pg.walk,'he waddles over');
let tilt=0,lo=0,hi=0;for(let i=0;i<40&&pg.walk;i++){frame();tilt=Math.max(tilt,Math.abs(pg.look.body.rotation.z));const z=pg.look.feet[0].g.position.z;lo=Math.min(lo||z,z);hi=Math.max(hi,z);}
assert(tilt>0.08,'side to side as he waddles ('+tilt.toFixed(2)+')');assert(hi-lo>0.02,'feet swing');
for(let i=0;i<2000&&!pg.sit;i++)frame();
assert(h.build===1&&pg.sit,'the hut is up and he sits on his throne');
assert(Math.abs(pg.pos.x-h.seat.x)<0.01&&Math.abs(pg.pos.z-h.seat.z)<0.01,'on the throne');
frame(5);assert(pill.classList.contains('hide'),'no quest pill now');
assert(!L.recipesIn('home',L.questRecipes(ui.cast)).includes('throne'),'the throne recipe is gone');
// chat on the throne
const hk=L.center(hg,h.c,h.r+1);A.pos.set(hk.x,A.pos.y,hk.z);frame(3);
assert(ui.target&&ui.target.who===pg,'talk to him on his throne');
g.key(' ',true);g.key(' ',false);frame(2);assert.strictEqual(ui.talk.lines[0],P.movedIn[0],'his palace line first');
for(let i=0;i<5&&ui.talk;i++){ui.nextTalk();ui.nextTalk();frame();}
g.key(' ',true);g.key(' ',false);frame(2);assert(ui.talk&&P.idle.includes(ui.talk.lines[0]),'then idle lines');
for(let i=0;i<5&&ui.talk;i++){ui.nextTalk();ui.nextTalk();frame();}
// Owliver's lines now include the Emperor
assert(L.castLines('owliver','idle',L.castHere(ui.cast)).length>L.GUIDES.owliver.idle.length);
// Owliver: hops a short way, flies a long way (the shared brain)
{ const o=ui.gd,from=o.pos.clone();ui.npcGo(o,o.pos.x+1.5,o.pos.z,null);assert(o.walk&&!o.fly,'a short hop');frame(2);
  let up=0;for(let i=0;i<60&&o.walk;i++){frame();up=Math.max(up,o.look.body.position.y);}assert(up>0.1,'he bounces as he hops ('+up.toFixed(2)+')');
  ui.npcGo(o,from.x+12,from.z,null);assert(o.fly,'a long way: he flies');for(let i=0;i<300&&o.fly;i++)frame(); }
// he strolls now and then, and comes back to sit
{ let strolled=false,back=false;for(let i=0;i<2500&&!(strolled&&back);i++){frame();if(!pg.sit)strolled=true;else if(strolled)back=true;}
  assert(strolled&&back,'gets up for a stroll and sits back down'); }
assert(g.errs.length===0,'no errors: '+g.errs.join('; '));
// ---- saves ----
const sv=g.snap();assert(sv.cast&&sv.cast.payne.at==='home'&&sv.cast.payne.hut.c===h.c,'saved: '+JSON.stringify(sv.cast));
const g2=boot(sv);g2.frame(3);const u2=g2.ui,p2=u2.npcOf('payne');
assert(p2&&p2.on&&p2.sit&&u2.huts.length===1&&L.isSolid(u2.islands[0].g,h.c,h.r),'he is home on his throne after a reload');
g2.frame(Math.ceil(u2.CAST_WAIT/0.016)+30);assert(!u2.castNews&&u2.npcs.length===2,'nobody else washes up (nobody else exists yet)');
// mid-quest save comes back with him on the beach, still asking
const g3=boot(Object.assign({},save,{cast:{payne:{at:'quest',fs:0,spot:{c:pk.c,r:pk.r}}}}));g3.frame(3);
const p3=g3.ui.npcOf('payne');assert(p3&&p3.on&&!p3.sit&&g3.ui.cast.payne.at==='quest','still asking after a reload');
assert(L.recipesIn('home',L.questRecipes(g3.ui.cast)).includes('throne'));
g3.frame(3);assert(/throne/i.test(g3.doc.getElementById('job').textContent),'the pill comes back too');
// a save from before toy 15 loads with no castaways yet
const g4=boot(save);g4.frame(3);assert.strictEqual(Object.keys(g4.ui.cast).length,0,'no castaways in an old save');
assert(g2.errs.length===0&&g3.errs.length===0&&g4.errs.length===0,'no errors');
}, 180_000);
