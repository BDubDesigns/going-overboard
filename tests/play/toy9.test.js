// Toy 9: the phone. Daily tasks (5, endless, first 5 each game day pay double), long goals with 4 stamps,
// Horseshoes, saved with the island.
// Ported from the toy's toy9.test.js (Unicorn Island): the same play-through, now under Vitest.
import assert from 'node:assert';
import { test } from 'vitest';
import { createRules } from '../../src/core/rules';
import { boot as boot0, data, INTRO_DONE, stats } from './boot.js';

const boot = (save, pre) => boot0(save, { pre });
const log = () => {};

test('Toy 9: the phone. Daily tasks (5, endless, first 5 each game day pay double), long goals with 4 stamps,', () => {
const L=createRules(data);
const seq=a=>{let i=0;return()=>a[i++%a.length];};
// ---- rules ----
const noUni={tree:99,crab:99,craft:99,rock:5,bloom:0,jump:0,ride:0},withUni={tree:99,crab:99,craft:99,rock:5,bloom:5,jump:99,ride:9999};
let q=L.newQuests();L.fillTasks(q,noUni,Math.random);
assert.strictEqual(q.tasks.length,5,'always 5 tasks');
assert(q.tasks.every(t=>['tree','rock','crab','craft'].includes(t.k)),'no unicorn yet: no riding, leaping or starflower tasks');
assert.strictEqual(new Set(q.tasks.map(t=>t.k)).size,4,'all four kinds you can do show up before any repeats');
for(let n=0;n<200;n++){const t=L.newTask(L.newQuests(),withUni,Math.random);const T=L.TASK[t.k];assert(t.need>=T.lo&&t.need<=T.hi&&t.pay>=5&&t.pay%5===0,'task sizes and pay in range '+JSON.stringify(t));}
assert(!Array.from({length:100},()=>L.newTask(L.newQuests(),{tree:99,crab:99,craft:99,rock:0},Math.random)).some(t=>t.k==='rock'),'no rock task when every rock is mined out');
assert(Array.from({length:100},()=>L.newTask(L.newQuests(),{tree:99,crab:99,craft:99,rock:0,bloom:2},Math.random)).filter(t=>t.k==='bloom').every(t=>t.need<=2),'never asks for more starflowers than are growing');
// double pay: the first 5 finished each game day
q=L.newQuests();q.tasks=Array.from({length:5},()=>({k:'tree',need:1,have:0,pay:10,done:false,x2:false}));
let out=L.questEvent(q,'tree');assert.strictEqual(out.filter(o=>o.type==='task').length,5,'one tree finishes all five tree tasks');
assert(q.tasks.every(t=>t.done&&t.x2)&&L.bonusLeft(q)===0,'first five pay double');
assert(out.some(o=>o.type==='goal')===false,'1 tree is not a Lumberjack stamp yet');
let r=L.collectTask(q,0,noUni,seq([0.1,0.5]));assert(r.pay===20&&r.x2&&q.hs===20,'collect pays double: '+JSON.stringify(r));
assert(!q.tasks[0].done&&q.tasks[0].k!=='tree'&&q.tasks.length===5,'a new task takes its place, a different kind');
assert.strictEqual(L.collectTask(q,0,noUni),null,'an unfinished task pays nothing');
q.tasks[0]={k:'crab',need:1,have:0,pay:20,done:false,x2:false};L.questEvent(q,'crab');assert(q.tasks[0].done&&!q.tasks[0].x2,'the sixth of the day pays normal');
assert.strictEqual(L.collectTask(q,0,noUni).pay,20);
assert(L.questDay(q,2)&&L.bonusLeft(q)===5&&!L.questDay(q,2),'a new game day brings the doubles back (once)');
// goals: four tiers, a stamp each, claimed one at a time
q=L.newQuests();out=L.questEvent(q,'craft');assert(out.some(o=>o.type==='goal'&&o.g.id==='maker'&&o.tier===1),'first craft reaches Maker tier 1');
assert.strictEqual(L.readyCount(q),1);assert.strictEqual(L.claimGoal(q,'maker'),30);assert.strictEqual(L.claimGoal(q,'maker'),0,'no double stamping');
L.questEvent(q,'craft',99);assert.strictEqual(L.goalTier(q,L.GOALS.find(g=>g.id==='maker')),4,'100 crafts: all 4 tiers');
assert.deepStrictEqual([L.claimGoal(q,'maker'),L.claimGoal(q,'maker'),L.claimGoal(q,'maker'),L.claimGoal(q,'maker')],[100,300,1000,0],'one stamp per tap, top tier pays extra');
assert.deepStrictEqual(L.GOALS.map(g=>g.name+' '+g.at.join('/')),['Lumberjack 5/25/100/500','Rock Hound 5/25/100/500','Crab Wrangler 3/10/50/200','Maker 1/5/25/100','Rainbow Leaper 1/10/50/200','Starflower Picker 5/20/100/300','Camp Cook 1/10/50/200']);
// riding counts metres
q=L.newQuests();q.tasks=[{k:'ride',need:200,have:0,pay:20,done:false,x2:false}];L.questEvent(q,'ride',150.4);assert(!q.tasks[0].done);L.questEvent(q,'ride',60);assert(q.tasks[0].done&&q.tasks[0].have===200);
assert(/Ride 200 m on Clover/.test(L.taskText(q.tasks[0],'Clover'))&&/Chop down a tree/.test(L.taskText({k:'tree',need:1}))&&/Leap the river on X 3 times/.test(L.taskText({k:'jump',need:3},'X')));
// saves: unknown tasks and counts are dropped, stamps can't run ahead of the counts (a badly shaped save
// never gets here: src/core/save.ts discards it)
q=L.questsFrom({hs:55,day:3,dayDone:2,counts:{tree:7,bad:9},stamps:{lumber:4,maker:2},tasks:[{k:'tree',need:3,have:5,x2:true},{k:'nope',need:1},{k:'crab',need:0}]});
assert(q.hs===55&&q.day===3&&q.dayDone===2&&q.counts.tree===7&&q.counts.rock===0&&!('bad' in q.counts),'numbers come back');
assert(q.stamps.lumber===1&&q.stamps.maker===0,'stamps clamped to what the counts reached');
assert(q.tasks.length===1&&q.tasks[0].done&&q.tasks[0].have===3&&q.tasks[0].x2&&q.tasks[0].pay===30,'only good tasks kept');
assert.strictEqual(L.questsFrom(undefined).hs,0);
// ---- in the game ----
const g=boot({intro:INTRO_DONE}); // the castaway opening has its own test (toy11)
const {ui,doc,frame}=g;ui.crabPause=true;ui.newsOff=true;ui.flintOff=true;ui.uni.meetT=-1e9;
const pb=doc.getElementById('phoneb');
assert(!pb.classList.contains('hide')&&!doc.getElementById('hsp').classList.contains('hide'),'phone button and Horseshoes show');
assert.strictEqual(doc.getElementById('hsn').textContent,'0');assert.strictEqual(ui.quests.tasks.length,5,'a new island starts with 5 tasks');
// make the first task a single tree, then chop one for real
ui.quests.tasks[0]={k:'tree',need:1,have:0,pay:10,done:false,x2:false};
const A=ui.actor,gg=ui.islands[0].g,tr=ui.trees.filter(t=>t.isl===0&&t.s.state==='up'&&!t.young).sort((a,b)=>Math.hypot(a.x-A.pos.x,a.z-A.pos.z)-Math.hypot(b.x-A.pos.x,b.z-A.pos.z))[0];
const nb=[[1,0],[-1,0],[0,1],[0,-1]].map(([dc,dr])=>({c:tr.cell.c+dc,r:tr.cell.r+dr})).find(k=>L.walkTile(gg,k.c,k.r));
const p=L.center(gg,nb.c,nb.r);A.pos.x=p.x;A.pos.z=p.z;frame(3);
const tap=()=>{g.key(' ',true);g.key(' ',false);};
for(let i=0;i<300&&tr.s.state==='up';i++){if(!ui.swing.on)tap();frame();}
assert(tr.s.state!=='up','tree felled');
assert(ui.quests.tasks[0].done&&ui.quests.tasks[0].x2&&ui.quests.counts.tree===1,'the task finished, paying double');
frame(5);assert(!doc.getElementById('pdot').classList.contains('hide')&&doc.getElementById('pdot').textContent==='1','a dot on the phone button says 1 is ready');
// the phone tip once it's quiet
doc.getElementById('hint').classList.add('off');frame(80);
assert(ui.told.phoneTip&&/Phone/.test(doc.getElementById('hint').textContent),'phone tip ('+doc.getElementById('hint').textContent+')');
doc.getElementById('hint').classList.add('off');
// open it: home screen with 4 apps, 2 of them coming soon
pb.dispatchEvent(new g.w.Event('pointerdown',{bubbles:true}));
assert(ui.phoneOpen&&ui.menuOpen&&!doc.getElementById('phone').classList.contains('hide')&&ui.phoneView==='home','phone open on its home screen');
frame(2);assert(pb.classList.contains('hide'),'the button hides while the phone is open');
const apps=[...doc.querySelectorAll('#phone .app')];assert.deepStrictEqual(apps.map(a=>a.textContent.replace('Coming soon','').replace(/\d/g,'').trim()),['Tasks','Goals','Map','Tickets']);
assert.strictEqual(doc.querySelectorAll('#phone .app.soon').length,2,'Map and Tickets wait for later');
assert.strictEqual(doc.querySelector('#appt i').textContent,'1','Tasks app shows 1 ready');
apps[2].click();assert(/Map is coming soon/.test(doc.getElementById('hint').textContent)&&ui.phoneView==='home');
const t0=ui.clock.t;frame(30);assert(ui.clock.t>t0,'the world keeps going while you look at your phone');
apps[0].click();assert.strictEqual(ui.phoneView,'tasks');
const cards=doc.querySelectorAll('#ptasks .task');assert.strictEqual(cards.length,5,'5 task cards');
assert(cards[0].classList.contains('done')&&/collect/.test(cards[0].textContent)&&/x2/.test(cards[0].textContent),'the done one says tap to collect, x2');
assert(/4 left today/.test(doc.getElementById('pbonus').textContent)&&doc.querySelectorAll('#pbonus .dots b.on').length===4,'4 doubles left today');
cards[0].click();
assert.strictEqual(ui.quests.hs,20,'collected 20 Horseshoes');assert.strictEqual(doc.getElementById('phhs').textContent,'20','phone shows 20');
assert(!ui.quests.tasks[0].done&&doc.querySelectorAll('#ptasks .task').length===5&&doc.querySelector('#ptasks .task.new'),'a new task slid in');
assert(doc.getElementById('pdot').classList.contains('hide'),'nothing left to collect');
// keys: 1 doesn't craft while the phone is open, Backspace goes home, T closes
const wood=L.countOf(ui.bar,'wood');g.key('1',true);g.key('1',false);assert.strictEqual(L.countOf(ui.bar,'wood'),wood,'number keys do nothing on the phone');
g.key('Backspace',true);g.key('Backspace',false);assert.strictEqual(ui.phoneView,'home');
g.key('t',true);g.key('t',false);assert(!ui.phoneOpen&&!ui.menuOpen,'T closes');frame(2);
assert.strictEqual(doc.getElementById('hsn').textContent,'20','HUD shows 20');
// a craft: Maker's first stamp
ui.gain?ui.gain('wood',6):null;ui.openCraft(ui.benches[0]);ui.setTab('outdoor');frame(2);
const fb=doc.querySelector('#cards .card[data-id="fence"] button');assert(fb&&!fb.disabled,'can make a fence');fb.click();ui.closeSheet();frame(2);
assert.strictEqual(ui.quests.counts.craft,1);assert(L.readyCount(ui.quests)>=1,'Maker stamp waiting');
g.key('t',true);g.key('t',false);doc.getElementById('appg').click();
assert.strictEqual(doc.querySelectorAll('#pgoalsl .goal').length,7,'7 goals');
const mk=doc.querySelector('#pgoalsl .goal[data-id="maker"]');assert(mk.classList.contains('ready')&&mk.querySelector('.stamp.wait'),'Maker ready to stamp');
const before=ui.quests.hs;mk.click();assert.strictEqual(ui.quests.hs,before+30,'stamp pays 30');
const mk2=doc.querySelector('#pgoalsl .goal[data-id="maker"]');assert(mk2.querySelectorAll('.stamp.on').length===1&&mk2.querySelector('.stamp.got')&&!mk2.classList.contains('ready'),'one stamp, inked');
assert(/1 of 5 crafts/.test(mk2.textContent),'next: 5 crafts ('+mk2.textContent+')');
doc.getElementById('phx').click();assert(!ui.phoneOpen);
// sunrise: doubles come back
ui.quests.dayDone=5;ui.clock.t=L.C.DAY-0.01;frame(3);assert.strictEqual(L.bonusLeft(ui.quests),5,'doubles back after sunrise');
// saved and loaded
const s=g.snap();assert(s.quests&&s.quests.hs===ui.quests.hs&&s.quests.stamps.maker===1&&s.quests.tasks.length===5,'quests saved');
const g2=boot(s);assert(g2.ui.quests.hs===ui.quests.hs&&g2.ui.quests.stamps.maker===1&&g2.ui.quests.counts.tree===1&&g2.doc.getElementById('hsn').textContent===String(ui.quests.hs),'and come back');
assert.strictEqual(JSON.stringify(g2.ui.quests.tasks.map(t=>t.k+t.need)),JSON.stringify(ui.quests.tasks.map(t=>t.k+t.need)),'same tasks after a reload');
// a save from toy 8 (no phone yet) gets a fresh phone
const g3=boot({day:4,t:100,bar:[{id:'wood',n:3},null,null,null,null],tips:['bench']});
assert(g3.ui.quests.tasks.length===5&&g3.ui.quests.hs===0&&g3.ui.quests.day===4,'old save: 5 fresh tasks');
// start over drops it
g3.key('p',true);g3.key('p',false);g3.doc.getElementById('pnew').click();g3.doc.getElementById('pyes').click();assert(!g3.snap().quests,'start over clears the phone');
// see-through trees: stand behind one (north of it, the camera looks from the south) and it fades
{const ui4=g2.ui,A4=ui4.actor,H=ui4.islands[0].g,fr=g2.frame;
 const t=ui4.trees.find(t=>t.isl===0&&t.s.state==='up'&&!t.young&&L.walkTile(H,t.cell.c,t.cell.r-1)&&L.walkTile(H,t.cell.c,t.cell.r-2));
 assert(t,'a tree with room behind it');
 const b=L.center(H,t.cell.c,t.cell.r-1);A4.pos.x=b.x;A4.pos.z=b.z-0.3;fr(60);
 assert(t.alpha<0.4,'tree in front of you fades ('+t.alpha+')');
 let seeThru=0;t.pivot.traverse(m=>{if(m.isMesh&&m.material.transparent&&m.material.opacity<0.4)seeThru++;});assert(seeThru>3,'its trunk, leaves and outlines are see-through');
 const shared=ui4.trees.find(x=>x!==t&&x.alpha===undefined);
 // walk to its south side: in front of it now, so it comes back solid, on its shared materials
 const f=L.center(H,t.cell.c,t.cell.r+1);if(L.walkTile(H,t.cell.c,t.cell.r+1)){A4.pos.x=f.x;A4.pos.z=f.z+0.5;}else{A4.pos.x=b.x+20;}fr(90);
 assert.strictEqual(t.alpha,1,'solid again when you step out ('+t.alpha+' '+A4.pos.x.toFixed(1)+','+A4.pos.z.toFixed(1)+' tree '+t.x.toFixed(1)+','+t.z.toFixed(1)+')');let back=true;t.pivot.traverse(m=>{if(m.isMesh&&m.material.transparent)back=false;});assert(back,'back on its normal materials');
 // a drop behind a tree fades it too
 A4.pos.x=b.x+5;A4.pos.z=t.z+4;fr(5);const d=ui4.spawnDrop('wood',b.x,0.9,b.z-0.3,0,0,0,0);d.hold=true;fr(60);
 assert(t.alpha<0.4,'a log behind it shows through ('+t.alpha+')');}
// tips sit below the whole top row, never over the day pill, Horseshoes or the buttons
{const d=g2.doc,R=(b)=>()=>({top:b-40,bottom:b,left:0,right:50,width:50,height:40});
 d.querySelector('.hud').getBoundingClientRect=R(104);d.getElementById('hsp').getBoundingClientRect=R(96);d.getElementById('gearb').getBoundingClientRect=R(62);
 g2.ui.closeSheet();g2.frame(2);d.getElementById('hint').classList.add('off');g2.ui.Sfx.init();
 g2.w.dispatchEvent(new g2.w.KeyboardEvent('keydown',{key:'t'}));g2.w.dispatchEvent(new g2.w.KeyboardEvent('keyup',{key:'t'}));d.querySelector('#phone .app.soon').click();
 assert.strictEqual(d.getElementById('hint').style.top,'116px','tip sits under the lowest top element ('+d.getElementById('hint').style.top+')');}
[g,g2,g3].forEach(x=>assert.deepStrictEqual(x.errs,[]));
}, 180_000);
