// Toy 11: the castaway opening. A new island starts facedown on the beach with no phone; a random first
// guide (John Owliver for now) flies down, talks in speech bubbles, gives a first job (chop a tree) and then
// the phone. Old saves keep their phone; the opening is saved part way through.
// Ported from the toy's toy11.test.js (Unicorn Island): the same play-through, now under Vitest.
import assert from 'node:assert';
import { test } from 'vitest';
import { createRules } from '../../src/core/rules';
import { boot as boot0, data, INTRO_DONE, stats } from './boot.js';

const boot = (save, pre) => boot0(save, { pre });
const log = () => {};

test('Toy 11: the castaway opening. A new island starts facedown on the beach with no phone; a random first', () => {
const L=createRules(data);
// ---- rules ----
assert.deepStrictEqual(L.GUIDE_IDS,['owliver']);assert.strictEqual(L.GUIDES.owliver.name,'John Owliver');
assert.strictEqual(L.pickGuide(()=>0.999),'owliver');assert.strictEqual(L.pickGuide(()=>0),'owliver');
for(const k of ['hello','nudge','reward','idle'])assert(L.GUIDES.owliver[k].length&&L.GUIDES.owliver[k].every(t=>typeof t==='string'&&t.length<=150),k+' lines short');
{ const last=L.GUIDES.owliver.geared[L.GUIDES.owliver.geared.length-1];assert(/tap the axe/.test(L.guideLine(last,true))&&/press Space/.test(L.guideLine(last,false)),'the job line, once your axe is on'); }
assert.deepStrictEqual(L.GUIDES.owliver.gives,{hello:{line:3,item:'axe',to:'bar'},reward:{line:2,item:'pick',to:'gear'}},'he hands over the fire axe while saying hello (into your bar), the ice pick with the phone (straight on)');
assert(L.ITEMS.axe.name==='Fire axe'&&L.ITEMS.pick.name==='Ice pick','tools off the cruise ship');
assert(L.bareKit().gear.every(q=>q===null)&&L.giveTool(L.bareKit(),'axe')&&!L.giveTool(L.bareKit(),'wood'),'a bare kit, and only gear can be handed over');
assert.strictEqual(L.introFrom({}).step,'wake','a brand new island starts with the opening');
assert.strictEqual(L.introFrom(undefined).step,'wake');
assert.strictEqual(L.introFrom({opts:{sound:false}}).step,'wake','Start over gets the opening too');
assert.strictEqual(L.introFrom({intro:{step:'job',guide:'owliver',done:false}}).step,'job');
assert.strictEqual(L.introFrom({intro:{step:'job',guide:'nobody',done:false}}).guide,'owliver','an unknown guide becomes a real one');
assert.deepStrictEqual(L.introSave({step:'done',guide:'owliver'}),{step:'done',guide:'owliver',done:true});
// ---- in the game ----
const g=boot({});const {ui,doc,frame}=g;ui.crabPause=true;ui.newsOff=true;ui.flintOff=true;
const A=ui.actor,hg=ui.islands[0].g,pb=doc.getElementById('phoneb');
assert.strictEqual(ui.intro.step,'wake');
const k0=L.cellAt(hg,A.pos.x,A.pos.z);assert.strictEqual(L.groundOf(hg,k0.c,k0.r),'sand','you wash up on the sand');
frame(30);
assert(ui.doll.body.rotation.x>1.2,'lying facedown ('+ui.doll.body.rotation.x.toFixed(2)+')');
assert(pb.classList.contains('hide')&&doc.getElementById('hsp').classList.contains('hide'),'no phone and no Horseshoes yet');
assert(doc.getElementById('gearb').classList.contains('hide'),'no Gear button while you lie there');
// Dec 20 (Brandon): you wash up with nothing at all, and little birds poke about by you, one pecking at your head
assert(ui.kit.gear.every(q=>q===null)&&ui.bar.every(q=>q===null),'no items at all: no gear, empty bar');
assert(!ui.doll.handle.visible&&!ui.doll.axeHead.visible,'empty hands');
const birds=ui.wakeBirds;assert.strictEqual(birds.length,L.C.WAKE_BIRDS,'little birds on the beach');
assert(birds.every(b=>b.placed&&!b.gone&&b.root.visible&&b.flee===null),'standing about');
const pe=(t)=>{const e=new g.w.MouseEvent(t,{clientX:200,clientY:300,bubbles:true});e.pointerId=1;e.pointerType='touch';return e;};
const tapScreen=()=>{doc.getElementById('c').dispatchEvent(pe('pointerdown'));g.w.dispatchEvent(pe('pointerup'));};
// out cold at first: taps (and Space) do nothing for the first WAKE_LOCK seconds
tapScreen();g.key(' ',true);g.key(' ',false);frame(30);
assert(ui.doll.body.rotation.x>1.2&&birds.every(b=>b.flee===null),'too soon: still facedown, the birds stay');
assert(!/wake up/.test(doc.getElementById('hint').textContent),'no wake-up tip yet');
{ const V=()=>new g.w.THREE.Vector3(),hp=V(),bk=V();ui.doll.head.getWorldPosition(hp);ui.doll.sockets.back.getWorldPosition(bk);const pk=birds[0];
  // Dec 20 (his phone test): it sits on your back and pecks the back of your head, a small eased lean
  assert(pk.pecker&&Math.hypot(pk.root.position.x-bk.x,pk.root.position.z-bk.z)<0.3&&pk.root.position.y>bk.y&&pk.legs.every(l=>!l.visible),'one sits on your back');
  assert(Math.abs(Math.sin(pk.root.rotation.y))>0.9&&Math.cos(pk.root.rotation.y-A.yaw)>0.9,'facing your head, side-on to the camera so its pecks show in profile');
  assert(pk.root.scale.x===L.C.BIRD_SIZE,'drawn big enough to see');
  const cd=ui.camera.position.distanceTo(A.pos);assert(cd>5.5&&cd<7.5,'the camera is in close on you, not too close ('+cd.toFixed(1)+')');
  { const v=hp.clone().project(ui.camera);assert(Math.abs(v.x)<0.5&&Math.abs(v.y)<0.5,'your head near the middle of the screen'); }
  let lo=9,hi=-9,near=9,far=0,jump=0,last=null;
  for(let i=0;i<60;i++){frame();const r=pk.body.rotation.x;lo=Math.min(lo,r);hi=Math.max(hi,r);if(last!==null)jump=Math.max(jump,Math.abs(r-last));last=r;
    ui.doll.head.getWorldPosition(hp);const d=pk.beak.localToWorld(V().set(0,0.045,0)).distanceTo(hp);near=Math.min(near,d);far=Math.max(far,d);}
  assert(hi-lo>L.C.PECK_TILT_BACK*0.9,'it pecks ('+lo.toFixed(2)+' to '+hi.toFixed(2)+')');
  assert(near<0.31&&near>0.25&&far>0.4,'its beak reaches the back of your head without sinking into it ('+near.toFixed(3)+' to '+far.toFixed(3)+')');
  assert(jump<L.C.PECK_TILT_BACK*0.3,'eased, no snapping (biggest step '+jump.toFixed(3)+')');
  // the ones on the sand stay on their legs as they bend to peck
  const sb=birds[1];let gap=0,bend=0;
  for(let i=0;i<160;i++){frame();bend=Math.max(bend,sb.body.rotation.x);gap=Math.max(gap,Math.abs(sb.body.localToWorld(V()).y-sb.legs[0].localToWorld(V().set(0,0.05,0)).y));}
  assert(bend>L.C.PECK_TILT*0.9&&gap<0.01,'a bird on the sand bends right down and its body stays on its legs (gap '+gap.toFixed(3)+')');
  assert(birds.slice(1).every(b=>Math.hypot(b.root.position.x-A.pos.x,b.root.position.z-A.pos.z)<3),'the rest a few steps off'); }
ui.openPhone();assert(!ui.phoneOpen,'the phone can\'t open before you have one');
g.key('t',true);g.key('t',false);assert(!ui.phoneOpen);
const at0=A.pos.clone();g.key('d',true);frame(30);g.key('d',false);assert(A.pos.distanceTo(at0)<0.01,'can\'t walk facedown');

frame(Math.max(1,Math.ceil((L.C.WAKE_LOCK+0.1)/0.016)-(5+30+30+60+160)));assert(/wake up/.test(doc.getElementById('hint').textContent),'then it tells you how to wake: '+doc.getElementById('hint').textContent);
// tap anywhere to wake. Dec 20 (Brandon): you get up slowly. The head turns to the camera (the birds startle
// and fly off part way through), you push up onto hands and knees, cough sand twice, stand and shake it off.
const W=data.wake,y0=birds.map(b=>b.root.position.y);tapScreen();assert.strictEqual(ui.intro.step,'wake');
{ const V=()=>new g.w.THREE.Vector3(),F=['lean','y','arms','legs','turn','nod','tilt'],jump={};F.forEach(f=>jump[f]=0);
  let prevTurn=null,shakes=0,shakeDir=0,prev=null,birdsAt=null,kneel=false,coughed=0,turned=0,lowest=9,edited=false;
  for(let i=0;i<Math.ceil(W.doneAt/0.016)+200&&ui.intro.step==='wake';i++){
    frame();const p=ui.wakePose();if(!p)break;
    // Dec 21 (Brandon): still lying face down, head turned to the camera, you pick your look; the get-up waits for you
    if(ui.lookOpen&&!edited){edited=true;
      const ed=doc.getElementById('looked');
      assert(!ed.classList.contains('hide')&&Math.abs(ui.upT-W.edit.at)<1e-9&&ui.editHold,'the look editor opens while you lie in the sand, and the get-up waits');
      assert.deepStrictEqual(JSON.parse(JSON.stringify(ui.look)),data.avatar.start,'you start with the starting look');
      // Dec 21 (Brandon): one row of tabs and the choices for the tab you're on, so the picker stays short
      const tabs=()=>[...ed.querySelectorAll('.lp-tab')],tab=l=>tabs().find(b=>b.textContent===l).click();
      assert.deepStrictEqual(tabs().map(b=>b.textContent),['Skin','Hair','Eyes','Nose','Mouth'],'tabs: skin, hair, eyes, nose, mouth');
      assert(tabs()[0].classList.contains('on')&&ed.querySelectorAll('.lp-row').length===1&&ed.querySelectorAll('.lchip').length===data.avatar.skins.length,'it opens on Skin, with only the skin tones showing');
      tab('Hair');assert.deepStrictEqual([...ed.querySelectorAll('.lp-row')].map(r=>r.getAttribute('aria-label')),['Hair style','Hair color'],'Hair holds style and colour');
      assert.strictEqual(ed.querySelectorAll('.lchip').length,data.avatar.hairs.length+data.avatar.hairColors.length,'a chip for every style and colour');
      for(let k=0;k<40;k++){frame();const q=ui.wakePose();F.forEach(f=>{jump[f]=Math.max(jump[f],Math.abs(q[f]-prev[f]));});prev=q;}
      assert(ui.upT===W.edit.at,'still waiting');
      { const hp=V(),fq=new g.w.THREE.Quaternion();ui.doll.head.getWorldPosition(hp);ui.doll.head.getWorldQuaternion(fq);const fwd=V().set(0,0,1).applyQuaternion(fq);
        const hip=ui.doll.legs[0].localToWorld(V()).y-A.pos.y;assert(hip<0.2&&ui.wakePose().lean>1.2,'still lying face down in the sand ('+hip.toFixed(2)+')');
        const toCam=ui.camera.position.clone().sub(hp).normalize();assert(toCam.dot(fwd)>0.8&&ui.camera.position.distanceTo(hp)<2.6,'the camera is right in front of your face'); }
      { // Dec 21 (Brandon): your whole face, mouth too, sits in the space above the picker (here it covers 40%)
        const vh=g.w.innerHeight,rect=ed.getBoundingClientRect;ed.getBoundingClientRect=()=>({top:vh*0.6,bottom:vh,left:0,right:0,width:0,height:vh*0.4});
        for(let k=0;k<90;k++)frame();ui.camera.updateMatrixWorld();
        const ndc=o=>{const v=V();o.getWorldPosition(v);return v.project(ui.camera).y;},hq=new g.w.THREE.Quaternion(),hp=V();ui.doll.head.getWorldQuaternion(hq);ui.doll.head.getWorldPosition(hp);
        const mouth=ndc(ui.doll.faceG.children[3]),eye=ndc(ui.doll.faceG.children[0]),crown=hp.clone().addScaledVector(V().set(0,1,0).applyQuaternion(hq),0.34).project(ui.camera).y,line=1-2*0.6;
        assert(mouth>line+0.1&&crown<0.98,'your whole face shows above the picker (mouth '+mouth.toFixed(2)+', top of head '+crown.toFixed(2)+', picker '+line.toFixed(2)+')');
        assert(Math.abs((mouth+eye)/2-(line+1)/2)<0.25,'and sits in the middle of that space ('+((mouth+eye)/2).toFixed(2)+')');
        ed.getBoundingClientRect=rect; }
      const chip=(k,id)=>ed.querySelector('.lchip[data-k="'+k+'"][data-id="'+id+'"]');
      chip('hair','pigtails').click();chip('hairColor','pink').click();assert(tabs()[1].classList.contains('on'),'picking keeps you on the tab');
      tab('Skin');chip('skin','tan').click();tab('Eyes');chip('eyes','sparkle').click();tab('Nose');chip('nose','button').click();tab('Mouth');chip('mouth','grin').click();
      assert.deepStrictEqual(JSON.parse(JSON.stringify(ui.look)),{skin:'tan',hair:'pigtails',hairColor:'pink',eyes:'sparkle',nose:'button',mouth:'grin'},'tapping a chip picks it');
      tab('Hair');assert(chip('hair','pigtails').classList.contains('on')&&!chip('hair','bun').classList.contains('on'),'the picked chip shows as picked');
      assert.strictEqual(ui.doll.skull.material.color.getHex(),data.avatar.skins.find(o=>o.id==='tan').color,'your skin changes on the spot');
      assert.strictEqual(ui.doll.faceG.children.length,4,'two eyes, a nose and a mouth on your face');
      for(let k=0;k<20;k++){frame();const q=ui.wakePose();F.forEach(f=>{jump[f]=Math.max(jump[f],Math.abs(q[f]-prev[f]));});prev=q;}
      doc.getElementById('lookok').click();
      assert(!ui.lookOpen&&ed.classList.contains('hide')&&ui.lookPicked&&!ui.editHold,"That's me! closes it and the get-up carries on");
      continue;}
    if(prev)F.forEach(f=>{jump[f]=Math.max(jump[f],Math.abs(p[f]-prev[f]));});prev=p;
    if(birdsAt===null&&birds[0].flee!==null)birdsAt=ui.upT;
    turned=Math.min(turned,p.turn);if(ui.upT>W.headShake.at&&ui.upT<W.headShake.at+W.headShake.secs){const s=Math.sign(p.turn-(prevTurn??p.turn));if(s&&s!==shakeDir){shakes++;shakeDir=s;}}prevTurn=p.turn;if(p.nod>W.cough.head*0.9)coughed++;
    { const hand=ui.doll.arms[0].localToWorld(V().set(0,-0.36,0)).y-A.pos.y,head=V();ui.doll.head.getWorldPosition(head);lowest=Math.min(lowest,hand,head.y-A.pos.y-0.2) }
    if(ui.upT>W.keys[3].t+0.05&&ui.upT<W.coughs[0]){ // on hands and knees: hands and knees down on the sand
      const shin=ui.doll.legs[0].userData.shin,hand=ui.doll.arms[0].localToWorld(V().set(0,-0.3,0)).y-A.pos.y,knee=shin.localToWorld(V()).y-A.pos.y,foot=shin.localToWorld(V().set(0,-0.17,0)).y-A.pos.y,hip=ui.doll.legs[0].localToWorld(V()).y-A.pos.y;
      if(hand<0.2&&knee<0.12&&foot<0.15&&hip>knee+0.1)kneel=true;} // knees and shins down, not up on your feet
  }
  assert(turned<-1,'your head turns to the camera first');assert(shakes>=3,'then shakes side to side in the sand ('+shakes+')');
  assert(birdsAt!==null&&birdsAt>=W.birdsAt-0.02&&birdsAt<W.birdsAt+0.05,'the birds startle part way through the head turn, not on the tap ('+birdsAt+')');
  assert(birds.every((b,i)=>b.flee!==null),'all of them');
  assert(lowest>-0.06,'hands and head never sink into the sand ('+lowest.toFixed(2)+')');
  assert(kneel,'up on hands and knees');assert(coughed>=2,'two coughs');
  const lim={lean:0.12,y:0.03,arms:0.12,legs:0.12,turn:0.1,nod:0.08,tilt:0.1}; // per 16 ms frame; a cough, the head shake in the sand and the shake once up are quick on purpose (but eased, never a snap)
  F.forEach(f=>assert(jump[f]<lim[f],'the '+f+' pose blends without jumping (biggest step '+jump[f].toFixed(3)+')'));
}
assert.strictEqual(ui.intro.step,'meet','control comes back once you are up');
assert.deepStrictEqual(g.snap().look,{skin:'tan',hair:'pigtails',hairColor:'pink',eyes:'sparkle',nose:'button',mouth:'grin'},'your look is saved with the island');
assert(Math.abs(ui.doll.body.rotation.x)<0.01&&Math.abs(ui.doll.body.rotation.z)<0.01&&Math.abs(ui.doll.root.position.y-A.pos.y)<0.01&&ui.doll.legs.every(l=>Math.abs(l.rotation.x)<0.01)&&Math.abs(ui.doll.head.rotation.y)<0.01,'standing upright, right where you lay');
assert(ui.wakeBirds.length===0&&birds.every(b=>!b.root.parent),'the birds are gone');
assert(ui.camera.position.distanceTo(A.pos)>8,'the camera has eased back out');
assert(ui.gd.on&&ui.gd.fly,'your guide flies in');
for(let i=0;i<300&&!ui.talk;i++)frame();
assert(ui.talk&&!ui.gd.fly,'they land and start talking');
const dist=Math.hypot(ui.gd.pos.x-A.pos.x,ui.gd.pos.z-A.pos.z);assert(dist>1.5&&dist<3.8,'they land beside you ('+dist.toFixed(2)+')');
// toy 16: they turn all the way to face you, and since they land beside or north of you, never with their back to the camera
const faceCam=()=>{const y=ui.gd.look.root.rotation.y,want=Math.atan2(A.pos.x-ui.gd.pos.x,A.pos.z-ui.gd.pos.z);return Math.cos(y-want)>0.8&&Math.cos(y)>-0.1;};
assert(ui.gd.pos.z<A.pos.z+0.3,'on the beach (sea to the north) they land beside you, never in front');frame(30);assert(faceCam(),'facing the camera, face showing (yaw '+ui.gd.look.root.rotation.y.toFixed(2)+')');
const talkEl=doc.getElementById('talk');assert(!talkEl.classList.contains('hide')&&doc.getElementById('talkn').textContent==='John Owliver','a bubble with their name');
frame(10);assert(ui.gd.speaking&&ui.gd.look.jaw.rotation.x>=0,'the line types out while the beak goes');
const tx=()=>doc.getElementById('talkt').textContent;
const part=tx().length;assert(part>0&&part<L.GUIDES.owliver.hello[0].length,'typing');
// bubble stays clear of the bar and the top buttons
{ const top=parseFloat(talkEl.style.top);assert(top>=12,'below the top edge');}
// tap: finish the line, tap again: next line
g.key(' ',true);g.key(' ',false);assert.strictEqual(tx(),L.GUIDES.owliver.hello[0],'one tap finishes the line');
frame(2);assert(talkEl.classList.contains('ready'),'ready for the next line');
g.key(' ',true);g.key(' ',false);frame(2);assert.strictEqual(ui.talk.i,1,'next line');
assert(!L.equipped(ui.kit,'axe'),'no axe yet');
g.key('d',true);frame(20);g.key('d',false);const at1=A.pos.clone();frame(5);g.key('d',true);frame(20);g.key('d',false);assert(A.pos.distanceTo(at1)<0.01,'you stay put while they talk');
// tap through to his fourth line: once it has typed out he tosses you the fire axe, and the New item card shows it
for(let i=0;i<20&&ui.talk&&ui.talk.i<3;i++){ui.nextTalk();ui.nextTalk();frame();}
assert.strictEqual(ui.talk.i,3);
// the gift waits for your tap: the line types out and stays up, nothing flies at you on its own (Brandon, Dec 24)
frame(400);assert(ui.handOvers.length===0&&!ui.card.on&&tx()===ui.talk.lines[3]&&talkEl.classList.contains('ready'),'the line stays up, waiting for your tap '+JSON.stringify([ui.handOvers.length,ui.card.on,tx(),ui.talk.lines[3],talkEl.className]));
// pockets full: he won't hand anything over until you make room (Brandon, Dec 21)
{ for(let k=0;k<ui.bar.length;k++)ui.bar[k]={id:'stone',n:L.capOf('stone')};ui.renderBar();
  ui.nextTalk();ui.nextTalk();frame(3);
  assert(ui.talk.full&&ui.handOvers.length===0&&tx()===L.GUIDES.owliver.full[0]&&!L.countOf(ui.bar,'axe'),'a full bar: no hand-over, and he says why');
  assert(ui.coach.on&&ui.coach.target===doc.getElementById('bar')&&doc.querySelector('.coach-tip').textContent===data.tutorial.steps.makeRoom.text,'the pointer shows you how to make room');
  ui.nextTalk();ui.nextTalk();frame(3);assert(ui.talk.i===3&&ui.talk.full&&tx()===L.GUIDES.owliver.full[0],'taps don\'t move him on');
  ui.bar[2]=null;ui.renderBar();frame(2);
  assert(!ui.talk.full&&ui.handOvers.length===1&&ui.talk.wait,'room made: he tosses it over');
  for(let k=0;k<ui.bar.length;k++)ui.bar[k]=null;ui.renderBar(); }
assert(ui.handOvers.length===1&&ui.talk.wait,'he tosses it over, and the talk waits');
ui.nextTalk();ui.nextTalk();assert.strictEqual(ui.talk.i,3,'taps can\'t skip the hand-over');
frame(Math.ceil(L.C.HAND_TIME/0.016)+2);assert(ui.handOvers.length===0&&ui.card.on,'it lands, and the card shows');
{ const cw=doc.querySelector('.icard-wrap');assert(!cw.classList.contains('hide')&&/New item/.test(cw.textContent)&&/Fire axe/.test(cw.textContent)&&/emergency/.test(cw.textContent)&&cw.querySelector('.icard-pic svg'),'New item: the fire axe, its picture and a line about it');
  assert.strictEqual(L.countOf(ui.bar,'axe'),1,'it went into your quick bar');assert(!L.equipped(ui.kit,'axe'),'not on yet');
  g.key(' ',true);g.key(' ',false);frame(2);assert(!ui.card.on&&cw.classList.contains('hide')&&ui.talk.i===4,'closing the card carries the talk on'); }
// the quick bar, then Gear: the pointer lands on each one while he's talking about it (Brandon, Dec 21)
const coachEl=()=>doc.querySelector('.coach'),ring=()=>doc.querySelector('.coach-ring'),tipBox=()=>doc.querySelector('.coach-tip');
frame(3);
assert(ui.talk&&ui.talk.i===4&&/row of boxes/.test(ui.talk.lines[4]),'his quick bar line');
assert(ui.coach.on&&ui.coach.target===doc.getElementById('bar')&&!coachEl().classList.contains('hide'),'the pointer is on the whole quick bar while he says it');
assert.strictEqual(tipBox().textContent,data.tutorial.steps.quickBar.text,'with its tip');
assert(doc.querySelector('.coach-arrow .line').getAttribute('d').startsWith('M'),'and an arrow');
assert(!talkEl.classList.contains('hide'),'his bubble stays up');
// Gear waits while he's on another line
doc.getElementById('gearb').dispatchEvent(new g.w.MouseEvent('pointerdown',{bubbles:true}));frame(2);
assert(!ui.gearOpen&&ui.talk&&ui.talk.i===4,'tapping Gear on the quick bar line does nothing yet');
ui.nextTalk();ui.nextTalk();frame(3);
assert(ui.talk&&ui.talk.i===5&&/Tap Gear/.test(ui.talk.lines[5]),'his Gear line');
assert(ui.coach.on&&ui.coach.target===doc.getElementById('gearb'),'the pointer moves to Gear as soon as he mentions it');
assert.strictEqual(tipBox().textContent,data.tutorial.steps.gearButton.text);
// tap Gear while he says it: that's the answer, so the talk ends and Gear opens on the axe in your bar
doc.getElementById('gearb').dispatchEvent(new g.w.MouseEvent('pointerdown',{bubbles:true}));frame(3);
assert(!ui.talk&&ui.intro.step==='gear'&&ui.gearOpen,'the talk ends and Gear opens');
const homeCrabs=()=>ui.crabs.filter(c=>c.isl===0);
assert(homeCrabs().length&&homeCrabs().every(c=>!c.on&&!c.root.visible),'no crabs out yet: they wait in the surf until the opening is done');
const axeK=ui.bar.findIndex(q=>q&&q.id==='axe'),gbarSlot=()=>doc.querySelectorAll('#gbar .slot')[axeK];
assert(ui.coachStep==='pickAxe'&&ui.coach.target===gbarSlot(),'on the Gear page it points at the axe in your bar first');
assert.strictEqual(tipBox().textContent,data.tutorial.steps.pickAxe.text);
assert(/tap a tool to put it on, or hold it and drag it up/.test(doc.querySelector('#gear .lab').textContent),'the page says the same as the tip');
// lift it: the pointer moves to the Axe slot; let go somewhere else and it's back on the axe
const pev=(el,type,x,y)=>{const e=new g.w.Event(type,{bubbles:true,cancelable:true});Object.assign(e,{clientX:x,clientY:y,pointerId:21,pointerType:'touch'});el.dispatchEvent(e);};
{ pev(gbarSlot(),'pointerdown',100,700);ui.liftDrag();frame(2);
  assert(ui.drag&&ui.drag.on&&ui.coachStep==='dropAxe'&&ui.coach.target===doc.querySelectorAll('#gslots .slot')[L.gearIndex('axe')],'once you lift it, it points at the Axe slot');
  assert.strictEqual(tipBox().textContent,data.tutorial.steps.dropAxe.text);
  pev(g.w,'pointerup',100,700);frame(2);
  assert(!L.equipped(ui.kit,'axe')&&ui.coachStep==='pickAxe'&&ui.coach.target===gbarSlot(),'dropped nowhere: back to the axe'); }
// double-tap it: the first tap puts it on, the second can't take it back off (wait out the after-drag guard first)
{ const until=Date.now()+500;while(Date.now()<until){/* the tap after a drag isn't a tap */} }
gbarSlot().click();gbarSlot().click();
frame(3);assert(L.equipped(ui.kit,'axe')==='axe'&&!ui.coach.on&&coachEl().classList.contains('hide'),'a double-tap puts the axe on, and the pointer is gone');
frame(Math.ceil(L.C.GEARED_WAIT/0.016)+4);
for(let i=0;i<300&&!ui.talk;i++)frame();
assert(ui.talk&&ui.talk.lines[1]===L.GUIDES.owliver.geared[1]&&/pops up by itself/.test(ui.talk.lines[1]),'he explains that tools come out on their own');
for(let i=0;i<20&&ui.talk;i++){ui.nextTalk();ui.nextTalk();frame();}
assert(!ui.talk&&ui.intro.step==='job','the job starts');
assert(L.equipped(ui.kit,'axe')==='axe'&&!L.equipped(ui.kit,'pick')&&!L.countOf(ui.bar,'axe'),'the fire axe is on, and only that');
assert(ui.doll.axeHead.visible&&ui.doll.axeHead.userData.paint.material.color.getHex()===data.look.palette.fireAxe&&ui.doll.axeHead.userData.id==='axe','the red fire axe in your hand, its head the icon\'s own outline');
const job=doc.getElementById('job');assert(!job.classList.contains('hide')&&/Chop down a tree/.test(job.textContent)&&/0\/1/.test(job.textContent),'the job shows');
assert(pb.classList.contains('hide'),'still no phone');
// chat while on the job: a nudge
ui.gd.pos.set(A.pos.x+1.2,ui.gd.pos.y,A.pos.z);frame(3);assert(ui.nearGuide(),'you can walk up to your guide');
g.key(' ',true);g.key(' ',false);frame();assert(ui.talk&&L.GUIDES.owliver.nudge.map(s=>L.guideLine(s,false)).includes(ui.talk.lines[0]),'a nudge line');
ui.nextTalk();ui.nextTalk();frame();assert(!ui.talk);
// the unicorn waits for the opening
frame(600);assert(!ui.uni.met&&ui.uni.state==='idle','your unicorn waits until you have your phone');
// chop a tree for real
const tr=ui.trees.filter(t=>t.isl===0&&t.s.state==='up'&&!t.young).sort((a,b)=>Math.hypot(a.x-A.pos.x,a.z-A.pos.z)-Math.hypot(b.x-A.pos.x,b.z-A.pos.z))[0];
const nb=[[1,0],[-1,0],[0,1],[0,-1]].map(([dc,dr])=>({c:tr.cell.c+dc,r:tr.cell.r+dr})).find(k=>L.walkTile(hg,k.c,k.r));
const p=L.center(hg,nb.c,nb.r);A.pos.x=p.x;A.pos.z=p.z;ui.gd.pos.set(p.x+30,ui.gd.pos.y,p.z);frame(3);
// a save part way through the job
const mid=g.snap();assert.deepStrictEqual(mid.intro,{step:'job',guide:'owliver',done:false});
for(let i=0;i<300&&tr.s.state==='up';i++){if(!ui.swing.on){g.key(' ',true);g.key(' ',false);}frame();}
assert(tr.s.state!=='up','tree felled');
for(let i=0;i<200&&!ui.talk;i++)frame();
assert(ui.intro.step==='reward'&&ui.talk,'your guide flies over with the phone');
assert(Math.hypot(ui.gd.pos.x-A.pos.x,ui.gd.pos.z-A.pos.z)<3.8,'right beside you');assert(ui.gd.pos.z<A.pos.z-0.5,'north of you again');frame(30);assert(faceCam(),'face showing again');
assert(job.classList.contains('hide'),'the job is done');
const HF=Math.ceil(L.C.HAND_TIME/0.016)+3;
ui.nextTalk();ui.nextTalk();ui.nextTalk();ui.nextTalk();frame(HF); // line 1 typed out, and a tap: he tosses you the phone
assert(ui.hasPhone()&&!pb.classList.contains('hide')&&!doc.getElementById('hsp').classList.contains('hide'),'the phone, handed over on the gift line');
assert(ui.card.on&&/Phone/.test(doc.querySelector('.icard-wrap').textContent),'with a New item card of its own');
assert(!L.equipped(ui.kit,'pick'),'no ice pick yet');ui.card.close();frame(2);assert.strictEqual(ui.talk.i,2,'closing it moves the talk on');
ui.nextTalk();ui.nextTalk();frame(HF);assert(ui.card.on&&/Ice pick/.test(doc.querySelector('.icard-wrap').textContent),'the ice pick, with its own card');assert.strictEqual(L.equipped(ui.kit,'pick'),'pick','straight on');ui.card.close();frame(2);
for(let i=0;i<20&&ui.talk;i++){ui.nextTalk();ui.nextTalk();frame();}
assert.strictEqual(ui.intro.step,'done');
// the crabs come up out of the surf, one after another, then he has a word about them
{ const surf=homeCrabs().filter(c=>c.surf);assert(surf.length>=1,'crabs come out of the surf ('+surf.length+')');
  const c0=surf[0];frame(2);assert(c0.root.visible&&!L.groundAt(hg,c0.surf.fx,c0.surf.fz),'the first starts out in the sea');
  assert(c0.root.position.y<(L.heightAt(hg,c0.surf.tx,c0.surf.tz)||0.5),'still coming up out of the water');
  for(let i=0;i<400&&!ui.talk;i++)frame();
  assert(homeCrabs().every(c=>!c.surf)&&surf.every(c=>c.on&&c.root.visible&&L.groundAt(hg,c.x,c.z)),'all up the beach');
  assert(ui.talk&&ui.talk.lines[0]===L.GUIDES.owliver.crabs[0],'he says a word about the Clackers');
  for(let i=0;i<20&&ui.talk;i++){ui.nextTalk();ui.nextTalk();frame();} }
frame(3);assert(/Phone/.test(doc.getElementById('hint').textContent),'a word about the phone');
for(let i=0;i<300&&ui.gd.fly;i++)frame();
const s=hg.marks['@'][0],sp=L.center(hg,s.c,s.r);assert(Math.hypot(ui.gd.pos.x-sp.x,ui.gd.pos.z-sp.z)<7,'they settle by the workbench');
ui.openPhone();assert(ui.phoneOpen,'the phone opens now');ui.closeSheet();frame(2);
// they chat when you walk up
A.pos.set(ui.gd.pos.x+1.3,A.pos.y,ui.gd.pos.z);frame(3);assert.strictEqual(ui.target&&ui.target.kind,'guide');
g.key(' ',true);g.key(' ',false);frame();assert(ui.talk&&L.GUIDES.owliver.idle.includes(ui.talk.lines[0]),'an idle line');
ui.nextTalk();ui.nextTalk();frame();A.pos.set(ui.gd.pos.x,A.pos.y,ui.gd.pos.z-1.4);frame(3);g.key(' ',true);g.key(' ',false);frame(30);{const y=ui.gd.look.root.rotation.y,want=Math.atan2(A.pos.x-ui.gd.pos.x,A.pos.z-ui.gd.pos.z);assert(ui.talk&&Math.cos(y-want)>0.8&&Math.cos(y)<0,'talked to from behind, they turn round to face you (toy 16), only cheated a little toward the camera');}
ui.nextTalk();ui.nextTalk();frame();
// the unicorn comes now
A.pos.set(sp.x,A.pos.y,sp.z);frame(3);for(let i=0;i<900&&!ui.uni.needName&&ui.uni.state!=='come';i++)frame();assert(ui.uni.state==='come'||ui.uni.needName,'your unicorn comes to say hi after the opening');
const done=g.snap();assert(done.intro.done,'saved as done');
// ---- loading ----
const g2=boot(mid);g2.frame(3);assert(g2.ui.intro.step==='job'&&g2.ui.gd.on&&!g2.doc.getElementById('job').classList.contains('hide')&&g2.doc.getElementById('phoneb').classList.contains('hide'),'a mid-job save comes back on the job, with no phone');
const g3=boot({intro:INTRO_DONE,day:3,t:200,bar:[{id:'wood',n:5},null,null,null,null]});g3.frame(3);
assert(g3.ui.intro.step==='done'&&!g3.doc.getElementById('phoneb').classList.contains('hide')&&g3.ui.gd.on,'a save past the opening keeps its phone, and the guide waits by the workbench');
assert(Math.abs(g3.ui.doll.body.rotation.x)<0.05,'and you\'re standing');
const g4=boot(done);g4.frame(3);assert(g4.ui.intro.step==='done'&&g4.ui.hasPhone());
const g5=boot({intro:{step:'reward',guide:'owliver'}});for(let i=0;i<300&&!g5.ui.talk;i++)g5.frame();assert(g5.ui.talk&&g5.ui.intro.step==='reward','a save during the reward picks the reward back up');
// ---- soft glows and real night light (lamps, campfires, the horn) ----
{ const u=g3.ui,C=u.L.C,hg3=u.islands[0].g,A3=u.actor,k=L.cellAt(hg3,A3.pos.x,A3.pos.z);
  const spot=[[2,0],[0,2],[-2,0],[0,-2],[2,2]].map(([dc,dr])=>({c:k.c+dc,r:k.r+dr})).find(q=>L.walkTile(hg3,q.c,q.r));
  const lamp=u.placeItem('lamp',0,spot.c,spot.r,false);g3.frame(3);
  const gl=lamp.obj.userData.glow;assert(gl.halo.children[0].isSprite&&gl.halo.material.blending===2&&!gl.halo.material.depthWrite,'the lamp halo is a soft additive sprite');
  assert(gl.pool.material.map&&gl.pool.material.map.image.data[3]===0,'the pool texture fades to nothing at its corner');
  const lights=()=>{let n=0;u.uni.root.parent.traverse(o=>{if(o.isPointLight)n++;});return n;};
  assert.strictEqual(lights(),4,'4 point lights in the scene');
  u.clock.t=C.START_T+60;g3.frame(3);assert(u.PLIGHTS.every(l=>l.intensity===0),'no point light by day');const dayHalo=gl.halo.material.opacity;
  u.clock.t=C.SUN+120;g3.frame(10);
  const on=u.PLIGHTS.filter(l=>l.intensity>0);assert(on.length>=1,'lit at night');
  assert(u.lightSrc.some(s=>s.c===0xff7fbf)&&on.some(l=>Math.abs(l.position.y-(lamp.obj.position.y+1.75))<0.01),'one sits in the lamp');
  assert(gl.halo.material.opacity>dayHalo*2,'the halo is much brighter at night ('+dayHalo.toFixed(2)+' -> '+gl.halo.material.opacity.toFixed(2)+')');
  assert.strictEqual(lights(),4,'still 4, none added');
  for(let i=0;i<6;i++){const q=[[3,1],[-3,1],[1,3],[-1,-3],[3,-1],[-3,-1]][i];if(L.walkTile(hg3,k.c+q[0],k.r+q[1])&&!u.placed.some(p=>p.c===k.c+q[0]&&p.r===k.r+q[1]))u.placeItem('lamp',0,k.c+q[0],k.r+q[1],false);}
  g3.frame(3);assert(u.PLIGHTS.filter(l=>l.intensity>0).length<=4&&lights()===4,'more lamps than lights: the nearest get them');
}
// a double-tap on a tool in your bar puts it on once: the second tap can't swap the old one straight back
{ const u=g3.ui;u.kit.gear[L.gearIndex('axe')]={id:'axe',n:1};const k=u.bar.findIndex(q=>!q);u.bar[k]={id:'axe2',n:1};
  assert.strictEqual(u.equipFromBar(k),'ok');assert(L.equipped(u.kit,'axe')==='axe2'&&u.bar[k].id==='axe','the first tap swaps the sturdy axe on');
  assert.strictEqual(u.equipFromBar(k),'same');assert(L.equipped(u.kit,'axe')==='axe2','the second tap of a double-tap leaves it on');
  const until=Date.now()+L.C.DOUBLE_TAP*1000+60;while(Date.now()<until){/* wait out the double-tap */}
  assert.strictEqual(u.equipFromBar(k),'ok');assert(L.equipped(u.kit,'axe')==='axe','a tap a moment later swaps it back'); }
assert.strictEqual(g.errs.length+g2.errs.length+g3.errs.length+g4.errs.length+g5.errs.length,0,'no errors: '+[g,g2,g3,g4,g5].flatMap(x=>x.errs).join(' | '));
}, 180_000);
