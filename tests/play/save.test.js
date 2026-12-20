// Saves load back exactly: bar stacks, gear, placed things and a chest's contents, night time, a bed, a sapling,
// a glimmer rock, a beach shell, hearts, things left behind, your unicorn, and what the sea owes you. The toy's
// version loaded toy 3 to 7 save formats; old formats are now discarded (no migrations before launch).
// Ported from the toy's save.test.js (Unicorn Island): the same play-through, now under Vitest.
import assert from 'node:assert';
import { test } from 'vitest';
import { createRules } from '../../src/core/rules';
import { boot as boot0, data, INTRO_DONE, stats } from './boot.js';

const boot = (save, pre) => boot0(save, { pre });
const log = () => {};

test('saves load back exactly, and old or bad saves are discarded', () => {
const L0=boot({}).ui.L,H=L0.makeGrid(L0.MAPS.home,0,0);
// a free grass tile for a chest
let spot=null;for(let r=3;r<H.h-3&&!spot;r++)for(let c=3;c<H.w-3&&!spot;c++)if(L0.groundOf(H,c,r)==='grass'&&!'TRWB@D'.includes(L0.MAPS.home[r][c]))spot={c,r};
// stacks in the bar (62 wood is two stacks: cap 50), gear on, a lamp placed
let a=boot({bar:[{id:'wood',n:50},{id:'wood',n:12},{id:'stone',n:3},{id:'fence',n:4},{id:'lamp',n:1}],kit:{gear:[{id:'axe2',n:1},{id:'pick',n:1},null,null]},placed:[{id:'lamp',isl:0,c:spot.c,r:spot.r}],day:3,t:10});
const has=(ui,id)=>ui.L.countOf(ui.bar,id);
assert.deepStrictEqual(a.errs,[]);
assert.strictEqual(has(a.ui,'wood'),62,'wood comes back');assert.strictEqual(a.ui.bar.filter(q=>q&&q.id==='wood').length,2,'62 wood is two stacks (cap 50)');
assert(has(a.ui,'stone')===3&&has(a.ui,'fence')===4&&has(a.ui,'lamp')===1,'stone, fences and lamp come back in the bar');
assert(a.ui.L.equipped(a.ui.kit,'axe')==='axe2'&&a.ui.L.equipped(a.ui.kit,'pick')==='pick'&&!a.ui.kit.bag&&!a.ui.kit.tools,'the sturdy axe stays on');
assert.strictEqual(a.ui.health.hp,a.ui.L.C.HEARTS,'a save with no hearts starts with full hearts');
assert(a.ui.placed.some(q=>q.id==='lamp'&&q.c===spot.c),'placed lamp restored');assert.strictEqual(a.ui.clock.day,3);
const s=a.snap();assert(Array.isArray(s.bar)&&s.bar.length===5&&!s.inv,'new snapshot shape');
// a chest and its contents
const b=boot({bar:[{id:'meat',n:2},null,{id:'shellCracked',n:1},null,null],kit:{gear:[{id:'axe',n:1},{id:'pick',n:1},null,null]},placed:[{id:'chest',isl:0,c:spot.c,r:spot.r,store:[{id:'wood',n:30},null,{id:'claw',n:2}]}]});
assert.deepStrictEqual(b.errs,[]);
const ch=b.ui.placed.find(q=>q.id==='chest');assert(ch&&ch.store.length===10,'chest restored with 10 slots');
assert(b.ui.L.countOf(ch.store,'wood')===30&&b.ui.L.countOf(ch.store,'claw')===2,'chest contents restored');
assert(has(b.ui,'meat')===2&&has(b.ui,'shellCracked')===1,'bar restored');
assert.deepStrictEqual(b.snap().placed[0].store.filter(Boolean),[{id:'wood',n:30},{id:'claw',n:2}],'chest contents saved');
assert.strictEqual(b.ui.crabs.length,b.ui.L.C.CRABS,'crabs set up after loading');
// night time, a bed, a sapling, a glimmer rock and a shell on the beach (tiles and positions from the island the game builds)
const G0=boot({}).ui.islands[0].g;
const free=[];for(let r=3;r<G0.h-3;r++)for(let c=3;c<G0.w-3;c++)if(L0.groundOf(G0,c,r)==='grass'&&!L0.isSolid(G0,c,r)&&L0.spaced(G0,c,r)&&!'TRWB@DU'.includes(L0.MAPS.home[r][c]))free.push({c,r});
const far=(a,b)=>Math.max(Math.abs(a.c-b.c),Math.abs(a.r-b.r))>2;
const sands=[];for(let r=0;r<G0.h;r++)for(let c=0;c<G0.w;c++)if(L0.groundOf(G0,c,r)==='sand'&&!L0.isSolid(G0,c,r))sands.push(L0.center(G0,c,r));
const sap=free.find(k=>far(k,spot)),gl=free.find(k=>far(k,spot)&&far(k,sap)),sand=sands[0];
const c5=boot({bar:[{id:'wood',n:3},null,null,null,null],kit:{gear:[{id:'axe',n:1},{id:'pick',n:1},null,null]},placed:[{id:'bed',isl:0,c:spot.c,r:spot.r}],day:6,t:700,
  grown:[{c:sap.c,r:sap.r,young:true}],glimmer:{c:gl.c,r:gl.r,left:1},finds:[{id:'shellCracked',isl:0,x:sand.x,z:sand.z}]});
assert.deepStrictEqual(c5.errs,[]);
assert(c5.ui.clock.day===6&&c5.ui.clock.t>=700&&c5.ui.sky.night,'night time comes back');
assert(c5.ui.placed.some(q=>q.id==='bed'),'bed restored');
const yt=c5.ui.trees.find(t=>t.extra);assert(yt&&yt.young&&yt.cell.c===sap.c,'sapling restored, still young');
assert(c5.ui.glimmer&&c5.ui.glimmer.cell.c===gl.c&&c5.ui.glimmer.s.left===1,'glimmer rock restored, part mined');
assert(c5.ui.drops.some(d=>d.alive&&d.find&&d.item==='shellCracked'),'beach shell restored');
assert(c5.ui.drops.filter(d=>d.alive&&d.find).every(d=>c5.ui.L.groundAt(c5.ui.islands[0].g,d.x,d.z)==='sand'),'shells land back on the beach');
const s5=c5.snap();assert(s5.grown.length===1&&s5.glimmer.left===1&&s5.finds.length===1&&s5.placed[0].id==='bed','all of it saved again');
const fresh=boot({}).ui;assert(fresh.clock.day===1&&fresh.clock.t>=fresh.L.C.START_T&&fresh.sky.day===1&&fresh.sky.sun>0.9,'a brand new game starts in morning light, not at dark dawn');
// gear (gloves on, pickaxe off in the bar), 3 hearts, things left where you fainted
const sand2=sands[1];
const c6=boot({bar:[{id:'pick',n:1},{id:'wood',n:9},null,null,null],kit:{gear:[{id:'axe2',n:1},null,{id:'gloves',n:1}]},hp:3,lost:[{id:'wood',isl:0,x:sand2.x,z:sand2.z},{id:'stone',isl:0,x:sand2.x,z:sand2.z}]});
assert.deepStrictEqual(c6.errs,[]);
assert(c6.ui.L.equipped(c6.ui.kit,'axe')==='axe2'&&!c6.ui.L.equipped(c6.ui.kit,'pick')&&c6.ui.L.equipped(c6.ui.kit,'weapon')==='gloves'&&has(c6.ui,'pick')===1,'gear comes back exactly');
assert.strictEqual(c6.ui.health.hp,3,'hearts come back');
assert.strictEqual(c6.ui.drops.filter(d=>d.alive&&d.lost).length,2,'things you left behind are still there');
const s6=c6.snap();assert(s6.kit.gear[2].id==='gloves'&&s6.kit.gear[1]===null&&s6.hp===3&&s6.lost.length===2,'and all of it is saved again');
assert.strictEqual(boot({hp:0}).ui.health.hp,1,'a save made mid-faint wakes with a heart');
assert(!c6.ui.uni.met&&!c6.ui.islands[0].onFoot(...(k=>[k.c,k.r])(c6.ui.L.cellAt(c6.ui.islands[0].g,c6.ui.uni.pos.x,c6.ui.uni.pos.z))),'not met yet: your unicorn waits across the river');
// met and named, wearing the crown, two starflowers picked today
const c7=boot({bar:[{id:'starflower',n:2},null,null,null,null],kit:{gear:[{id:'axe',n:1},{id:'pick',n:1},null],wear:['crown']},uni:{met:true,name:'Pudding<script>'},blooms:[0,3]});
assert.deepStrictEqual(c7.errs,[]);
assert(c7.ui.uni.met&&c7.ui.uni.name==='Puddingscript','your unicorn and its (cleaned) name come back');
assert(c7.ui.uni.crown.visible&&c7.ui.L.wears(c7.ui.kit,'crown'),'still wearing the flower crown');
assert(c7.ui.blooms[0].picked&&c7.ui.blooms[3].picked&&!c7.ui.blooms[1].picked,'picked starflowers stay picked until sunrise');
const st7=c7.ui.islands[0].g.marks['@'][0],sp7=c7.ui.L.center(c7.ui.islands[0].g,st7.c,st7.r),du=Math.hypot(c7.ui.uni.pos.x-sp7.x,c7.ui.uni.pos.z-sp7.z);
assert(du>1.5&&du<6&&c7.ui.L.canStand(c7.ui.islands[0].g,c7.ui.uni.pos.x,c7.ui.uni.pos.z,c7.ui.L.C.UNI_R),'your unicorn waits beside the start ('+du.toFixed(1)+')');
assert(!c7.ui.nameOpen&&c7.ui.uni.state==='idle','no naming again');
const s7=c7.snap();assert(s7.uni.met&&s7.uni.name==='Puddingscript'&&s7.kit.wear.join()==='crown'&&s7.blooms.join()==='0,3','and saved again');
// a stack you dropped on the grass, and what the sea owes you
const sp8=c7.ui.L.center(c7.ui.islands[0].g,10,12);
const c8=boot({lost:[{id:'wood',n:12,isl:0,x:sp8.x,z:sp8.z}],sea:[{id:'crystal',n:3}]});
assert.deepStrictEqual(c8.errs,[]);
assert(c8.ui.drops.some(d=>d.alive&&d.item==='wood'&&d.n===12),'a dropped stack comes back whole');
assert(c8.ui.seaLost.length===1&&c8.ui.seaLost[0].n===3,'and the sea still owes you');
const s8=c8.snap();assert(s8.lost[0].n===12&&s8.sea[0].id==='crystal','saved again');
// old formats and bad saves are discarded (a new island) and logged; nothing breaks
for(const bad of [{inv:{wood:62}},{kit:{tools:{axe:2}}},{bar:[{id:'nope',n:1}]},{day:'x'},'not json']){
  const g=boot0(bad,{discard:true});
  assert.deepStrictEqual(g.errs,[]);assert.strictEqual(g.ui.clock.day,1,'a new island');assert.strictEqual(L0.countOf(g.ui.bar,'wood'),0);
  assert(g.logs.some(l=>l.name==='save.discarded'),'logged: '+JSON.stringify(bad)+' '+JSON.stringify(g.logs.slice(0,2)));
}
}, 180_000);
