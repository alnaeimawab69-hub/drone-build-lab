/* Drone Build Lab · Drone movements activity: fly with a remote (on-screen sticks, the keyboard, a PS4 / PS5 controller, or a USB radio or gamepad) */
import * as THREE from 'three';
import { $, DEG, EXP, MODEL, SCALE, V, YAW_MIX, clamp, esc, motorsTurning } from './01-config.js';
import { camera, controls } from './02-scene.js';
import { S } from './08-state.js';
import { droneRoot, showSpinRings } from './09-scene-content.js';
import { screenOf } from './14-markers-picking.js';
import { FL, G, airborne, doMan, drawForces } from './19-flight.js';
import { stageKey } from './20-stages.js';
import { forceKey, renderPanel } from './21-panel.js';
import { toast } from './23-toast.js';
import { LANG, tr } from '../../lang.js';

/* ================= Movements =================
   Mode 2 transmitter (the most common): left stick = throttle (up/down) and yaw (left/right),
   right stick = pitch (up/down) and roll (left/right). A positive value means up / right / forward.
   This module sits in an import cycle, so its 3D objects are made on first use, not at load time. */
const AXES=['thr','yaw','pitch','roll'];
const COL={thr:0xe3b54b,yaw:0x5bc489,pitch:0xec6a5e,roll:0x3d9be0};
const CW=motorsTurning('CW'), CCW=motorsTurning('CCW');
export const MOVES={
  thr:{name:'Throttle',stick:'Left stick, up and down',short:'Left stick ↕',keys:'W / S',
    what:'Changes the speed of all four motors together, so the drone goes up or down.',
    pos:{t:'Throttle up',d:'All four motors speed up together. Total thrust is now bigger than the weight, so the net force points up and the drone climbs.'},
    neg:{t:'Throttle down',d:'All four motors slow down together. Total thrust is now smaller than the weight, so the drone sinks.'}},
  yaw:{name:'Yaw',stick:'Left stick, left and right',short:'Left stick ↔',keys:'A / D',
    what:'Turns the nose left or right while the drone stays level, like shaking your head “no”.',
    pos:{t:'Yaw right',d:`The counter-clockwise motors (${CCW}) speed up and the clockwise motors (${CW}) slow down. Each propeller twists the frame the opposite way to its spin (watch the spin arrows). The twists no longer cancel, so the frame turns clockwise and the nose swings right. Total thrust stays the same, so the height does not change.`},
    neg:{t:'Yaw left',d:`The clockwise motors (${CW}) speed up and the counter-clockwise motors (${CCW}) slow down, so the frame turns counter-clockwise and the nose swings left.`}},
  pitch:{name:'Pitch',stick:'Right stick, up and down',short:'Right stick ↕',keys:'↑ / ↓',
    what:'Tilts the nose down or up, like nodding “yes”. Tilting forward makes the drone fly forward.',
    pos:{t:'Pitch forward',d:'The rear motors (M1, M3) speed up and the front motors (M2, M4) slow down until the nose has dipped. Then all four even out again. The tilted thrust now has a forward part that pushes the drone ahead. The total grows a little, so the height stays the same.'},
    neg:{t:'Pitch back',d:'The front motors (M2, M4) speed up and the rear motors (M1, M3) slow down until the nose has lifted. The tilted thrust then pushes the drone backward.'}},
  roll:{name:'Roll',stick:'Right stick, left and right',short:'Right stick ↔',keys:'← / →',
    what:'Tilts the drone to one side, like tilting your head towards your shoulder. The drone slides sideways that way.',
    pos:{t:'Roll right',d:'The left motors (M3, M4) speed up and the right motors (M1, M2) slow down until the drone has banked right. Then they even out. The tilted thrust slides the drone to the right.'},
    neg:{t:'Roll left',d:'The right motors (M1, M2) speed up and the left motors (M3, M4) slow down until the drone has banked left. It then slides to the left.'}},
};
/* Bahasa Malaysia: the stick names stay as the pilot's terms (Throttle, Yaw, Pitch, Roll); everything else is translated */
if(LANG==='ms'){
  const T=(k,o)=>{ const m=MOVES[k]; Object.assign(m,{stick:o.stick,short:o.short,what:o.what}); Object.assign(m.pos,o.pos); Object.assign(m.neg,o.neg); };
  T('thr',{stick:'Kayu kiri, atas dan bawah',short:'Kayu kiri ↕',what:'Mengubah kelajuan keempat-empat motor serentak, jadi dron naik atau turun.',
    pos:{t:'Throttle naik',d:'Keempat-empat motor dipercepatkan serentak. Jumlah tujahan kini lebih besar daripada berat, jadi daya bersih menghala ke atas dan dron naik.'},
    neg:{t:'Throttle turun',d:'Keempat-empat motor diperlahankan serentak. Jumlah tujahan kini lebih kecil daripada berat, jadi dron turun.'}});
  T('yaw',{stick:'Kayu kiri, kiri dan kanan',short:'Kayu kiri ↔',what:'Memusingkan muncung ke kiri atau kanan sementara dron kekal rata, seperti menggeleng kepala “tidak”.',
    pos:{t:'Yaw ke kanan',d:`Motor lawan arah jam (${CCW}) dipercepatkan dan motor ikut arah jam (${CW}) diperlahankan. Setiap kipas memulas rangka ke arah bertentangan dengan putarannya (perhatikan anak panah putaran). Pulasan tidak lagi seimbang, jadi rangka berpusing ikut arah jam dan muncung berayun ke kanan. Jumlah tujahan kekal sama, jadi ketinggian tidak berubah.`},
    neg:{t:'Yaw ke kiri',d:`Motor ikut arah jam (${CW}) dipercepatkan dan motor lawan arah jam (${CCW}) diperlahankan, jadi rangka berpusing lawan arah jam dan muncung berayun ke kiri.`}});
  T('pitch',{stick:'Kayu kanan, atas dan bawah',short:'Kayu kanan ↕',what:'Mencondongkan muncung ke bawah atau ke atas, seperti mengangguk “ya”. Condong ke depan membuat dron terbang ke depan.',
    pos:{t:'Pitch ke depan',d:'Motor belakang (M1, M3) dipercepatkan dan motor depan (M2, M4) diperlahankan sehingga muncung menunduk. Kemudian keempat-empatnya seimbang semula. Tujahan yang condong kini mempunyai komponen ke hadapan yang menolak dron ke depan. Jumlahnya bertambah sedikit, jadi ketinggian kekal sama.'},
    neg:{t:'Pitch ke belakang',d:'Motor depan (M2, M4) dipercepatkan dan motor belakang (M1, M3) diperlahankan sehingga muncung terangkat. Tujahan yang condong kemudian menolak dron ke belakang.'}});
  T('roll',{stick:'Kayu kanan, kiri dan kanan',short:'Kayu kanan ↔',what:'Mencondongkan dron ke satu sisi, seperti menyengetkan kepala ke arah bahu. Dron menggelongsor ke sisi itu.',
    pos:{t:'Roll ke kanan',d:'Motor kiri (M3, M4) dipercepatkan dan motor kanan (M1, M2) diperlahankan sehingga dron condong ke kanan. Kemudian ia seimbang semula. Tujahan yang condong menggelongsorkan dron ke kanan.'},
    neg:{t:'Roll ke kiri',d:'Motor kanan (M1, M2) dipercepatkan dan motor kiri (M3, M4) diperlahankan sehingga dron condong ke kiri. Ia kemudian menggelongsor ke kiri.'}});
}
const STICK_OF={thr:['L','y'],yaw:['L','x'],pitch:['R','y'],roll:['R','x']};
const HOVER=6, MAX_TILT=16*DEG, MAX_YAW=40*DEG, MAX_CLIMB=3;   // gentle enough to watch the motor speeds and force arrows
const PLAY_SEQ=[[1,2.8],[0,1.8],[-1,2.8],[0,1.8]];   // slow enough to watch the force arrows

export const MV={in:{thr:0,yaw:0,pitch:0,roll:0},drag:null,dragV:{L:{x:0,y:0},R:{x:0,y:0}},keys:{},anim:null,queue:[],quiz:null,
  pos:V(),vel:V(),last:V(),alt:0,vy:0,vyNow:0,ay:0,roll:0,pitch:0,yaw:0,yawRate:0,lv:[1,1,1,1],active:null,hudT:0,vis:null,pad:null,padPrev:null};

/* ---------- USB radio or gamepad ----------
   A radio transmitter plugged in by USB appears to the browser as a joystick, like a gamepad.
   Each stick function reads one axis (-1 to 1), optionally inverted. The setup is remembered in this browser. */
const PAD_PRESETS={
  gamepad:{name:'Gamepad, Mode 2',map:{thr:[1,true],yaw:[0,false],pitch:[3,true],roll:[2,false]}},
  radio:{name:'RC transmitter (AETR)',map:{roll:[0,false],pitch:[1,false],thr:[2,false],yaw:[3,false]}},
  /* a PS4 or PS5 pad the browser does not map (raw axes): the right stick's up/down is axis 5, axes 3 and 4 are the triggers */
  ps:{name:'PS4 / PS5 controller, raw axes',map:{thr:[1,true],yaw:[0,false],pitch:[5,true],roll:[2,false]}},
};
/* PS4 (DualShock 4) and PS5 (DualSense) controllers, over Bluetooth or USB. 054c is Sony's USB vendor id */
const isPS=id=>/054c|dualsense|dualshock|wireless controller|playstation/i.test(id);
export function padName(id){
  if(/dualsense|0ce6|0df2/i.test(id)) return 'PS5 controller';
  if(isPS(id)) return 'PS4 controller';
  return id.replace(/\s*\(.*$/,'').slice(0,40)||'Controller';
}
const presetCfg=k=>({preset:k,map:JSON.parse(JSON.stringify(PAD_PRESETS[k].map))});
let padSaved=false;
MV.padCfg=(()=>{ try{ const p=JSON.parse(localStorage.getItem('dbl-pad')); if(p&&p.map&&AXES.every(a=>Array.isArray(p.map[a]))){ padSaved=true; return p; } }catch(e){} return presetCfg('gamepad'); })();
function savePad(){ padSaved=true; try{ localStorage.setItem('dbl-pad',JSON.stringify(MV.padCfg)); }catch(e){} }
function readPad(){
  let gp=null; try{ gp=[...(navigator.getGamepads?navigator.getGamepads():[])].find(g=>g&&g.connected&&g.axes.length>=2); }catch(e){}
  if(!gp){ MV.pad=null; return; }
  const val={};
  for(const a of AXES){ const [i,inv]=MV.padCfg.map[a]; let v=gp.axes[i]||0; if(inv) v=-v; if(Math.abs(v)<.06) v=0; val[a]=clamp(v,-1,1); }
  MV.pad={id:gp.id,axes:gp.axes.length,val,std:gp.mapping==='standard',btn:gp.buttons.map(b=>b.pressed)};
}
/* Fly it stage: the controller's buttons and sticks start the same movements as the panel buttons.
   Standard layout: 0 Cross, 1 Circle, 2 Square, 3 Triangle, 9 Options. A raw PlayStation pad: 0 Square, 1 Cross, 2 Circle, 3 Triangle */
const FLY_BTN={std:{0:'takeoff',1:'land',3:'climb',2:'descend',9:'tour'},raw:{1:'takeoff',2:'land',3:'climb',0:'descend',9:'tour'}};
let flyPrev=null;
export function padFly(){
  readPad(); const p=MV.pad; if(!p){ flyPrev=null; return; }
  const v=p.val, now={pitchF:v.pitch>.7,pitchB:v.pitch<-.7,rollR:v.roll>.7,rollL:v.roll<-.7,yawR:v.yaw>.7,yawL:v.yaw<-.7};
  const map=p.std||!isPS(p.id)?FLY_BTN.std:FLY_BTN.raw;
  for(const i in map) now[map[i]]=!!p.btn[i];
  if(flyPrev) for(const m in now) if(now[m]&&!flyPrev[m]){   // act once per press, not every frame
    if(m==='tour'){ if(!airborne()) doMan('takeoff'); FL.tour={i:0,t:0}; }
    else { FL.tour=null; doMan(m); }
  }
  flyPrev=now;
}
window.addEventListener('gamepadconnected',e=>{
  if(!padSaved){ MV.padCfg=presetCfg(e.gamepad.mapping==='standard'?'gamepad':isPS(e.gamepad.id)?'ps':'radio'); }
  const k=stageKey(); if(k==='moves'||k==='fly'){ toast(`${padName(e.gamepad.id)} ${tr('connected','disambungkan')}`,'ok'); readPad(); renderPanel(); }
});
window.addEventListener('gamepaddisconnected',()=>{ const k=stageKey(); if(k==='moves'||k==='fly'){ toast(tr('Controller disconnected. The keyboard and on-screen sticks still work.','Alat kawalan terputus. Papan kekunci dan kayu kawalan pada skrin masih berfungsi.')); MV.pad=null; renderPanel(); } });
document.addEventListener('change',e=>{
  const t=e.target; if(!t.closest||!t.closest('.padset')) return;
  if(t.id==='padPreset'){ MV.padCfg=presetCfg(t.value); savePad(); renderPanel(); return; }
  if(t.dataset.ax){ MV.padCfg.map[t.dataset.ax][0]=+t.value; MV.padCfg.preset='custom'; savePad(); }
  if(t.dataset.inv){ MV.padCfg.map[t.dataset.inv][1]=t.checked; MV.padCfg.preset='custom'; savePad(); }
});

/* ---------- 3D helpers: axis lines, rotation arrows, throttle arrow ---------- */
function ringArrow(col,R){
  const mat=new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.95,depthTest:false});
  const arc=Math.PI*1.5, inner=new THREE.Group(), g=new THREE.Group(); g.add(inner);
  const t=new THREE.Mesh(new THREE.TorusGeometry(R,.11,8,56,arc),mat); inner.add(t);
  const head=new THREE.Mesh(new THREE.ConeGeometry(.36,.9,16),mat);
  head.position.set(R*Math.cos(arc),R*Math.sin(arc),0); head.quaternion.setFromUnitVectors(V(0,1,0),V(-Math.sin(arc),Math.cos(arc),0));
  inner.add(head); t.renderOrder=head.renderOrder=12; g.userData.inner=inner; g.visible=false;
  return g;
}
function axisLine(a,b,col){
  const m=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,a.distanceTo(b),6),new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:.35,depthWrite:false}));
  m.position.copy(a).lerp(b,.5); m.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize()); return m;
}
/* the axis lines and rings sit at the centre of gravity. The group is scaled by 1/SCALE, so inside it lengths are bench units on every model */
function buildVis(){
  if(MV.vis) return MV.vis;
  const L=MODEL.arm*SCALE+4.5, g=new THREE.Group(); g.position.set(0,MODEL.cg,0); g.scale.setScalar(1/SCALE);
  const lines={roll:axisLine(V(0,0,-L),V(0,0,L),COL.roll),pitch:axisLine(V(-L,0,0),V(L,0,0),COL.pitch),yaw:axisLine(V(0,-3.5,0),V(0,9.5,0),COL.yaw)};
  Object.values(lines).forEach(l=>g.add(l));
  const rings={roll:ringArrow(COL.roll,2.4),pitch:ringArrow(COL.pitch,2.4),yaw:ringArrow(COL.yaw,2.6)};
  rings.roll.position.set(0,0,-L);                              // around the nose-to-tail axis, out in front
  rings.pitch.position.set(L,0,0); rings.pitch.rotation.y=Math.PI/2;  // around the side-to-side axis, out to the right
  rings.yaw.position.set(0,8.2,0); rings.yaw.rotation.x=-Math.PI/2;   // around the vertical axis, above
  Object.values(rings).forEach(r=>g.add(r));
  const thr=new THREE.ArrowHelper(V(0,1,0),V(0,0,0),6,COL.thr,1.4,.9); thr.traverse(o=>{ if(o.material){ o.material.depthTest=false; o.material.transparent=true; } }); thr.renderOrder=12; thr.visible=false; g.add(thr);
  g.traverse(o=>o.userData.noStyle=true);
  const tags={roll:[V(0,0,-L-3.2),tr('Roll axis','Paksi roll')],pitch:[V(L+3.2,0,0),tr('Pitch axis','Paksi pitch')],yaw:[V(0,10.6,0),tr('Yaw axis','Paksi yaw')]};
  MV.vis={g,lines,rings,thr,tags,tagEls:{},cap:null,L};
  return MV.vis;
}

/* ---------- view lifecycle (called from 20-stages.js) ---------- */
export function enterMoves(){
  const v=buildVis(); if(!v.g.parent) droneRoot.add(v.g); v.g.visible=true;
  Object.assign(MV,{anim:null,queue:[],quiz:null,climbed:false,recentre:null,alt:0,vy:0,vyNow:0,ay:0,roll:0,pitch:0,yaw:0,yawRate:0,active:null,drag:null});
  AXES.forEach(a=>MV.in[a]=0); MV.dragV.L={x:0,y:0}; MV.dragV.R={x:0,y:0}; MV.keys={};
  MV.pos.set(0,0,0); MV.vel.set(0,0,0); MV.last.set(0,0,0);
  droneRoot.position.set(0,0,0); droneRoot.rotation.set(0,0,0);
  const box=$('#labels');
  for(const a in v.tags){ const d=document.createElement('div'); d.className='plabel axis'; d.style.color='#'+COL[a].toString(16).padStart(6,'0'); d.textContent=v.tags[a][1]; box.appendChild(d); v.tagEls[a]=d; }
  v.cap=document.createElement('div'); v.cap.className='mvcap'; $('#viewport').appendChild(v.cap);
  readPad();
}
export function exitMoves(){
  const v=MV.vis; if(!v) return;
  v.g.visible=false; Object.values(v.tagEls).forEach(d=>d.remove()); v.tagEls={}; if(v.cap){ v.cap.remove(); v.cap=null; }
  MV.anim=null; MV.queue=[]; MV.quiz=null; MV.drag=null;
  droneRoot.position.set(0,0,0); droneRoot.rotation.set(0,0,0);
  drawForces(null); [1,2,3,4].forEach(n=>S.spin[n]=0); showSpinRings(false);
}

/* ---------- actions (wired up in 20-stages.js) ---------- */
export function playMove(a){ MV.quiz=null; MV.queue=[]; startAnim(a); renderPanel(); }
export function playAll(){ MV.quiz=null; MV.queue=AXES.slice(1); startAnim(AXES[0]); renderPanel(); }
function startAnim(a){ MV.anim={a,i:0,t:0}; }
export function stopMoves(){ MV.anim=null; MV.queue=[]; renderPanel(); }
export function startQuiz(){
  const list=AXES.flatMap(a=>[[a,1],[a,-1]]);
  for(let i=list.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [list[i],list[j]]=[list[j],list[i]]; }
  MV.anim=null; MV.queue=[]; MV.quiz={list,i:0,first:0,wrong:false,center:true,msg:null,ok:null};
  renderPanel();
}
export function endQuiz(){ MV.quiz=null; renderPanel(); }
export function recentre(){ MV.vel.set(0,0,0); const p0=MV.pos.clone(); MV.recentre={p0,t:0}; }

/* ---------- input ---------- */
const KEYMAP={w:['thr',1],s:['thr',-1],a:['yaw',-1],d:['yaw',1],arrowup:['pitch',1],i:['pitch',1],arrowdown:['pitch',-1],k:['pitch',-1],arrowleft:['roll',-1],j:['roll',-1],arrowright:['roll',1],l:['roll',1]};
function typing(e){ const t=e.target; return t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable); }
window.addEventListener('keydown',e=>{
  if(stageKey()!=='moves'||typing(e)||e.ctrlKey||e.metaKey||e.altKey) return;
  const k=KEYMAP[e.key.toLowerCase()]; if(!k) return;
  e.preventDefault(); if(MV.anim){ MV.anim=null; MV.queue=[]; S.dirty=true; } MV.keys[e.key.toLowerCase()]=true;
});
window.addEventListener('keyup',e=>{ delete MV.keys[e.key.toLowerCase()]; });
window.addEventListener('blur',()=>{ MV.keys={}; MV.drag=null; });
function stickFromEvent(e){
  const d=MV.drag; if(!d) return;
  const r=d.rect, half=r.width/2*.78;
  MV.dragV[d.s]={x:clamp((e.clientX-(r.left+r.width/2))/half,-1,1),y:clamp(-(e.clientY-(r.top+r.height/2))/half,-1,1)};
}
document.addEventListener('pointerdown',e=>{
  const st=e.target.closest&&e.target.closest('.stick'); if(!st||stageKey()!=='moves') return;
  e.preventDefault(); if(MV.anim){ MV.anim=null; MV.queue=[]; S.dirty=true; }
  MV.drag={s:st.dataset.s,id:e.pointerId,rect:st.getBoundingClientRect()}; stickFromEvent(e);
});
window.addEventListener('pointermove',e=>{ if(MV.drag&&e.pointerId===MV.drag.id) stickFromEvent(e); });
const dragEnd=e=>{ if(MV.drag&&e.pointerId===MV.drag.id){ MV.dragV[MV.drag.s]={x:0,y:0}; MV.drag=null; } };
window.addEventListener('pointerup',dragEnd); window.addEventListener('pointercancel',dragEnd);

/* the value each axis is steered towards this frame: a playing animation, a dragged stick, the keys, or a USB controller */
function inputTarget(a){
  if(MV.anim&&MV.anim.a===a) return PLAY_SEQ[MV.anim.i][0];
  if(MV.anim) return 0;
  const [s,c]=STICK_OF[a];
  if(MV.drag&&MV.drag.s===s) return MV.dragV[s][c];
  let v=0, key=false; for(const k in MV.keys){ const m=KEYMAP[k]; if(m&&m[0]===a){ v+=m[1]; key=true; } }
  if(key) return clamp(v,-1,1);
  return MV.pad?MV.pad.val[a]:0;
}

/* ---------- quiz ---------- */
function dominant(){ let best=null,bv=0; for(const a of AXES){ const v=Math.abs(MV.in[a]); if(v>bv){ bv=v; best=a; } } return bv>.7?[best,Math.sign(MV.in[best])]:null; }
function stepQuiz(){
  const q=MV.quiz; if(!q||q.i>=q.list.length||MV.anim) return;
  if(q.center){ if(AXES.every(a=>Math.abs(MV.in[a])<.25)) q.center=false; return; }
  const d=dominant(); if(!d) return;
  const [a,s]=q.list[q.i], hit=d[0]===a&&d[1]===s;
  q.center=true;
  if(hit){
    if(!q.wrong) q.first++;
    q.ok=true; q.msg=`${tr('Correct','Betul')}: ${MOVES[a][s>0?'pos':'neg'].t}. ${MOVES[a][s>0?'pos':'neg'].d}`;
    q.i++; q.wrong=false;
    toast(q.i>=q.list.length?tr(`Quiz finished: ${q.first} of ${q.list.length} right first time.`,`Kuiz selesai: ${q.first} daripada ${q.list.length} betul pada cubaan pertama.`):tr('Correct!','Betul!'),'ok');
  } else {
    q.wrong=true; q.ok=false;
    q.msg=tr(`That was ${MOVES[d[0]][d[1]>0?'pos':'neg'].t.toLowerCase()}. ${MOVES[a].name} is the ${MOVES[a].stick.toLowerCase()}.`,`Itu ialah ${MOVES[d[0]][d[1]>0?'pos':'neg'].t.toLowerCase()}. ${MOVES[a].name} ialah ${MOVES[a].stick.toLowerCase()}.`);
  }
  renderPanel();
}

/* ---------- simulation, every frame ---------- */
export function stepMoves(dt){
  const v=MV.vis; if(!v) return;
  readPad();
  /* moving a controller stick stops a playing animation, like dragging a stick does */
  if(MV.anim&&MV.pad&&MV.padPrev&&AXES.some(a=>Math.abs(MV.pad.val[a]-MV.padPrev[a])>.25)){ MV.anim=null; MV.queue=[]; S.dirty=true; }
  MV.padPrev=MV.pad?{...MV.pad.val}:null;
  /* animation timeline */
  if(MV.anim){ const an=MV.anim; an.t+=dt; if(an.t>PLAY_SEQ[an.i][1]){ an.t=0; an.i++; if(an.i>=PLAY_SEQ.length){ MV.anim=MV.queue.length?{a:MV.queue.shift(),i:0,t:0}:null; S.dirty=true; } } }
  for(const a of AXES){ const t=inputTarget(a); MV.in[a]+=(t-MV.in[a])*Math.min(1,dt*(MV.drag?14:MV.anim?2.2:5)); if(Math.abs(MV.in[a])<.002) MV.in[a]=0; }
  stepQuiz();
  const I=MV.in;
  /* attitude: angle mode, so the stick sets the tilt; the yaw stick sets the turn rate */
  const eR=-I.roll*MAX_TILT-MV.roll, eP=-I.pitch*MAX_TILT-MV.pitch, eY=-I.yaw*MAX_YAW-MV.yawRate, k=Math.min(1,dt*(MV.anim?2.5:5));
  MV.roll+=eR*k; MV.pitch+=eP*k;
  MV.yawRate+=eY*Math.min(1,dt*3); MV.yaw+=MV.yawRate*dt;
  /* height: take off to a hover first, then the throttle stick sets the climb rate */
  const alt0=MV.alt;
  if(MV.alt<HOVER-.05&&!I.thr&&!MV.climbed){ MV.alt+=(HOVER-MV.alt)*Math.min(1,dt*1.6); MV.vy=0; }
  else { MV.climbed=true; MV.vy+=(I.thr*MAX_CLIMB-MV.vy)*Math.min(1,dt*1.8); MV.alt+=MV.vy*dt; if(MV.alt<2.5||MV.alt>15){ MV.alt=clamp(MV.alt,2.5,15); MV.vy=0; } }
  const dtt=Math.max(dt,1e-3), vyNow=(MV.alt-alt0)/dtt;
  MV.ay+=(clamp((vyNow-MV.vyNow)/dtt,-8,8)-MV.ay)*Math.min(1,dt*6); MV.vyNow=vyNow;
  droneRoot.rotation.set(MV.pitch,MV.yaw,MV.roll,'YXZ');
  /* total thrust: its vertical part must carry the weight, give the vertical acceleration and push through the air,
     so a tilted drone needs more total thrust to hold its height */
  const up=V(0,1,0).applyQuaternion(droneRoot.quaternion);
  const T=clamp((G+MV.ay+vyNow*.3)/Math.max(.5,up.y),G*.25,G*2);
  /* across the ground: the horizontal part of the tilted thrust pushes, air drag slows */
  const acc=up.clone().multiplyScalar(T); acc.y=0; acc.addScaledVector(V(MV.vel.x,0,MV.vel.z),-.7);
  const dist=Math.hypot(MV.pos.x,MV.pos.z); if(dist>14) acc.addScaledVector(V(MV.pos.x,0,MV.pos.z).normalize(),-(dist-14)*3);
  MV.vel.addScaledVector(acc,dt); MV.pos.addScaledVector(MV.vel,dt);
  if(MV.recentre){ const r=MV.recentre; r.t=Math.min(1,r.t+dt/1.2); MV.pos.copy(r.p0).multiplyScalar(1-r.t*r.t*(3-2*r.t)); MV.vel.set(0,0,0); if(r.t>=1) MV.recentre=null; }
  droneRoot.position.set(MV.pos.x,MV.alt,MV.pos.z);
  const d=droneRoot.position.clone().sub(MV.last); camera.position.add(d); controls.target.add(d); MV.last.copy(droneRoot.position);
  /* motor mixer (props in: M1 RR CW · M2 FR CCW · M3 RL CCW · M4 FL CW). Roll and pitch need a speed difference only while
     the tilt is changing; yaw keeps a small one to push against air drag. The differences cancel, so the four always add up to T */
  const b=T/G, R=clamp(-eR*1.4,-.45,.45), P=clamp(-eP*1.4,-.45,.45), Y=clamp(-eY*.05+I.yaw*.12,-.45,.45)*YAW_MIX;
  MV.lv=[b-R+P-Y, b-R-P+Y, b+R+P+Y, b+R-P-Y].map(x=>Math.max(.15,x));
  for(let n=1;n<=4;n++) S.spin[n]=(EXP[n]==='CW'?-1:1)*(24+52*MV.lv[n-1]);
  showSpinRings(S.spinArrows);
  drawForces(MV.lv.map(x=>x*G/4),T,up,V(acc.x,MV.ay,acc.z));
  /* what is moving now: highlight that axis */
  let act=MV.anim?MV.anim.a:null;
  if(!act){ let bv=.12; for(const a of AXES){ if(Math.abs(I[a])>bv){ bv=Math.abs(I[a]); act=a; } } }
  MV.active=act;
  for(const a of ['roll','pitch','yaw']){
    const on=act===a&&Math.abs(I[a])>.05, r=v.rings[a];
    r.visible=on; v.lines[a].material.opacity=act===a?.9:.3;
    if(on){ const dir=-Math.sign(I[a]); r.userData.inner.scale.x=dir; r.userData.inner.rotation.z+=dir*dt*2.2; }
  }
  const thrOn=act==='thr'&&Math.abs(I.thr)>.05; v.thr.visible=thrOn;
  if(thrOn){ v.thr.setDirection(V(0,Math.sign(I.thr),0)); v.thr.position.set(0,I.thr>0?3.5:-1,0); }
  /* screen overlays */
  const vr=$('#viewport').getBoundingClientRect();
  for(const a in v.tagEls){ const el=v.tagEls[a], w=v.g.localToWorld(v.tags[a][0].clone()), s=screenOf(w);
    el.style.display=s.z>1?'none':''; el.style.opacity=act===a||!act?1:.45; el.style.transform=`translate(${s.x-vr.left}px,${s.y-vr.top}px) translate(-50%,-50%)`; }
  if(v.cap){ const sgn=act?Math.sign(I[act])||1:1, m=act?MOVES[act][sgn>0?'pos':'neg']:null;
    const html=m?`<b style="color:#${COL[act].toString(16).padStart(6,'0')}">${m.t}</b><span>${MOVES[act].stick}</span>`:tr('<b>Hover</b><span>Sticks centred: the drone holds its height and stays level</span>','<b>Melayang</b><span>Kayu kawalan di tengah: dron mengekalkan ketinggian dan kekal rata</span>');
    if(v.cap.dataset.h!==html){ v.cap.innerHTML=html; v.cap.dataset.h=html; } }
  updateSticksUI();
}
/* the screen of the remote shows the four channels the way a radio sends them: 1000 to 2000 µs, 1500 in the centre */
const CH=[['roll','CH1 ROLL'],['pitch','CH2 PITCH'],['thr','CH3 THR'],['yaw','CH4 YAW']];
function updateSticksUI(){
  const I=MV.in, put=(id,x,y)=>{ const el=document.getElementById(id); if(el) el.style.transform=`translate(${x*39}px,${-y*39}px)`; };
  put('mvKL',I.yaw,I.thr); put('mvKR',I.roll,I.pitch);
  document.querySelectorAll('.mvcard').forEach(c=>c.classList.toggle('on',c.dataset.a===MV.active));
  MV.hudT+=1; if(MV.hudT%6) return;
  for(const [a] of CH){ const m=document.getElementById('mvC_'+a), t=document.getElementById('mvU_'+a); if(!m) break; m.style.left=(50+I[a]*50)+'%'; t.textContent=Math.round(1500+I[a]*500); }
  for(let n=1;n<=4;n++){ const b=document.getElementById('mvb'+n), t=document.getElementById('mvv'+n); if(!b) return; const pct=clamp(MV.lv[n-1]*50,0,100); b.style.width=pct+'%'; t.textContent=Math.round(pct)+'%'; }
  const set=(id,txt)=>{ const el=document.getElementById(id); if(el) el.textContent=txt; };
  set('mvR',Math.round(-MV.roll/DEG)+'°'); set('mvP',Math.round(-MV.pitch/DEG)+'°');
  set('mvY',Math.round(((-MV.yaw/DEG)%360+360)%360)+'°'); set('mvH',(MV.alt/SCALE*10).toFixed(0)+' mm');
}

/* ---------- side panel ---------- */
function padSetup(){
  const p=MV.pad, cfg=MV.padCfg, n=Math.max(4,p?p.axes:4);
  const rows=AXES.map(a=>`<label><span>${MOVES[a].name}</span><select data-ax="${a}">${Array.from({length:n},(_,i)=>`<option value="${i}" ${cfg.map[a][0]===i?'selected':''}>${tr('Axis','Paksi')} ${i}</option>`).join('')}</select><span class="inv"><input type="checkbox" data-inv="${a}" ${cfg.map[a][1]?'checked':''}> ${tr('invert','songsang')}</span></label>`).join('');
  return `<details class="padset" ${p&&!padSaved?'open':''}><summary>${tr('Controller setup','Tetapan alat kawalan')}</summary>
    <p>${tr('<b>PS4 or PS5 controller by Bluetooth:</b> hold <b>Share + PS</b> (PS4) or <b>Create + PS</b> (PS5) until the light flashes. Pair it in your computer’s Bluetooth settings (it shows as <i>Wireless Controller</i> or <i>DualSense</i>). Then press any button on it with this page open. Chrome or Edge work best.','<b>Alat kawalan PS4 atau PS5 melalui Bluetooth:</b> tekan dan tahan <b>Share + PS</b> (PS4) atau <b>Create + PS</b> (PS5) sehingga lampu berkelip. Pasangkannya dalam tetapan Bluetooth komputer anda (ia dipaparkan sebagai <i>Wireless Controller</i> atau <i>DualSense</i>). Kemudian tekan mana-mana butang padanya semasa halaman ini dibuka. Chrome atau Edge paling sesuai.')}</p>
    <p>${tr('Or plug a radio transmitter in by USB (set the radio to <b>Joystick</b> or <b>USB HID</b>), or connect another gamepad. Move each stick. Check that its channel on the remote’s screen moves the same way. If not, change the axis or tick invert.','Atau palamkan pemancar radio melalui USB (tetapkan radio kepada <b>Joystick</b> atau <b>USB HID</b>), atau sambungkan gamepad lain. Gerakkan setiap kayu. Semak bahawa salurannya pada skrin alat kawalan bergerak ke arah yang sama. Jika tidak, tukar paksi atau tandakan songsang.')}</p>
    <label><span>${tr('Layout','Susun atur')}</span><select id="padPreset">${Object.entries(PAD_PRESETS).map(([k,v])=>`<option value="${k}" ${cfg.preset===k?'selected':''}>${v.name}</option>`).join('')}${cfg.preset==='custom'?`<option selected>${tr('Custom','Tersuai')}</option>`:''}</select></label>
    ${rows}</details>`;
}
export function renderMoves(){
  const q=MV.quiz, playing=MV.anim||MV.queue.length;
  const stick=(s,v,h)=>`<div class="stickwrap"><div class="stick" data-s="${s}" role="img" aria-label="${tr(`${s==='L'?'Left':'Right'} stick: up and down is ${v}, left and right is ${h}`,`Kayu ${s==='L'?'kiri':'kanan'}: atas dan bawah ialah ${v}, kiri dan kanan ialah ${h}`)}">
      <span class="st-l t">▲</span><span class="st-l b">▼</span><span class="st-l l">◀</span><span class="st-l r">▶</span><div class="knob" id="mvK${s}"></div></div>
      <small><b>${v} · ${h}</b>${s==='L'?'<kbd>W</kbd><kbd>S</kbd> <kbd>A</kbd><kbd>D</kbd>':'<kbd>↑</kbd><kbd>↓</kbd> <kbd>←</kbd><kbd>→</kbd>'}</small></div>`;
  const lcd=CH.map(([a,l])=>`<div class="ch"><span>${l}</span><div class="chb"><i id="mvC_${a}"></i></div><b id="mvU_${a}">1500</b></div>`).join('');
  const src=MV.pad?`<span class="rm-dot on"></span>${esc(padName(MV.pad.id))}`:`<span class="rm-dot"></span>${tr('On-screen sticks and keyboard','Kayu kawalan pada skrin dan papan kekunci')}`;
  let quiz='';
  if(q){
    const done=q.i>=q.list.length, cur=done?null:q.list[q.i];
    quiz=`<div class="mvquiz"><div class="eyebrow">${tr('Quiz','Kuiz')} · ${Math.min(q.i+1,q.list.length)} ${tr('of','daripada')} ${q.list.length}</div>
      ${done?`<b>${tr(`${q.first} of ${q.list.length} right first time`,`${q.first} daripada ${q.list.length} betul pada cubaan pertama`)}</b><p>${q.first===q.list.length?tr('Perfect. You know every stick movement.','Sempurna. Anda tahu setiap pergerakan kayu kawalan.'):tr('Play the movements you missed, then try again.','Mainkan pergerakan yang anda terlepas, kemudian cuba lagi.')}</p><div class="row"><button class="btn sm primary" data-act="mvQuiz">${tr('Try again','Cuba lagi')}</button><button class="btn sm ghost" data-act="mvQuizEnd">${tr('Close','Tutup')}</button></div>`
      :`<b>${tr('Make the drone','Buat dron')}: ${MOVES[cur[0]][cur[1]>0?'pos':'neg'].t}</b><p>${tr('Move one stick, then let it go back to the centre.','Gerakkan satu kayu, kemudian lepaskan supaya ia kembali ke tengah.')}</p>`}
      ${q.msg&&!done?`<p class="${q.ok?'okc':'badc'}">${esc(q.msg)}</p>`:''}</div>`;
  }
  const cards=AXES.map(a=>{ const m=MOVES[a];
    return `<div class="mvcard" data-a="${a}" style="--c:#${COL[a].toString(16).padStart(6,'0')}"><header><b>${m.name}</b><span>${m.short} · ${m.keys}</span></header><p>${m.what}</p>
      <details><summary>${tr('What the motors do','Apa yang motor lakukan')}</summary><p><b>${m.pos.t}:</b> ${m.pos.d}</p><p><b>${m.neg.t}:</b> ${m.neg.d}</p></details>
      <button class="btn sm" data-act="mvPlay" data-a="${a}" ${q?'disabled':''}>▶ ${tr('Play','Main')} ${m.name.toLowerCase()}</button></div>`; }).join('');
  return {
    head:tr(`<div class="eyebrow">Activity · ${esc(MODEL.name)}</div><h2>Drone movements</h2><p>Fly with the remote: throttle, yaw, pitch and roll. See which stick does each one and how the motors make it happen.</p>`,`<div class="eyebrow">Aktiviti · ${esc(MODEL.name)}</div><h2>Pergerakan dron</h2><p>Terbang dengan alat kawalan jauh: throttle, yaw, pitch dan roll. Lihat kayu mana yang melakukan setiap satu dan bagaimana motor menghasilkannya.</p>`),
    body:`<div class="remote" aria-label="${tr('Radio transmitter','Pemancar radio')}">
        <div class="rm-ant" aria-hidden="true"></div>
        <div class="rm-top"><span class="rm-sw" aria-hidden="true"></span><div class="rm-lcd">${lcd}</div><span class="rm-sw" aria-hidden="true"></span></div>
        <div class="sticks">${stick('L','Throttle','Yaw')}${stick('R','Pitch','Roll')}</div>
        <div class="rm-src">${src}</div>
      </div>
      <p class="note">${tr('Mode 2 transmitter, the most common layout. <b>Drag a stick</b>, use the keys, or connect a <b>PS4 / PS5 controller by Bluetooth</b>, a gamepad or a USB radio. The sticks spring back to the centre. In this trainer, a centred throttle stick holds a hover.','Pemancar Mod 2, susun atur yang paling biasa. <b>Seret kayu kawalan</b>, gunakan kekunci, atau sambungkan <b>alat kawalan PS4 / PS5 melalui Bluetooth</b>, gamepad atau radio USB. Kayu kawalan kembali ke tengah dengan sendiri. Dalam latihan ini, kayu throttle di tengah mengekalkan dron melayang.')}</p>
      ${padSetup()}
      ${quiz}
      <div class="hud"><div><small>Roll</small><span id="mvR">0°</span></div><div><small>Pitch</small><span id="mvP">0°</span></div><div><small>${tr('Heading','Arah haluan')}</small><span id="mvY">0°</span></div><div><small>${tr('Height','Ketinggian')}</small><span id="mvH">0 mm</span></div></div>
      <div class="row"><button class="btn sm ghost" data-act="mvCentre">${tr('Fly back to the centre','Terbang kembali ke tengah')}</button>${playing?`<button class="btn sm" data-act="mvStop">${tr('Stop animation','Hentikan animasi')}</button>`:''}</div>
      <div class="bars">${[1,2,3,4].map(n=>`<div class="bar"><span>M${n} ${(LANG==='ms'?{1:'BKn',2:'DKn',3:'BKr',4:'DKr'}:{1:'RR',2:'FR',3:'RL',4:'FL'})[n]} · ${EXP[n]}</span><div class="tr"><div class="fl ${EXP[n]==='CCW'?'ccw':''}" id="mvb${n}"></div></div><span class="v" id="mvv${n}">0%</span></div>`).join('')}</div>
      <div class="toggles"><label><input type="checkbox" id="chkForces" ${S.forces?'checked':''}> ${tr('Force arrows','Anak panah daya')}</label><label><input type="checkbox" id="chkSpin" ${S.spinArrows?'checked':''}> ${tr('Spin arrows','Anak panah putaran')}</label></div>
      ${forceKey()}
      <div><h3 class="sec">${tr('The four movements','Empat pergerakan')}</h3><div class="mvcards">${cards}</div></div>`,
    foot:`<button class="btn ghost" data-act="exploreBack">← ${tr('Parts','Bahagian')}</button><button class="btn" data-act="mvQuiz">${q?tr('Restart quiz','Mula semula kuiz'):tr('Quiz me','Uji saya')}</button><button class="btn primary" data-act="mvAll" ${q?'disabled':''}>▶ ${tr('Play all','Main semua')}</button>`,
  };
}

/* ---------- Controller settings window (header button): connect a PS4 / PS5 controller by Bluetooth ---------- */
const PS_GLYPH={std:[[0,'✕'],[1,'○'],[2,'□'],[3,'△']],raw:[[1,'✕'],[2,'○'],[0,'□'],[3,'△']]};
function firstPad(){ try{ return [...(navigator.getGamepads?navigator.getGamepads():[])].find(g=>g&&g.connected)||null; }catch(e){ return null; } }
function markPadBtn(){ const b=$('#btnPad'); if(b) b.classList.toggle('on',!!firstPad()); }
window.addEventListener('gamepadconnected',markPadBtn); window.addEventListener('gamepaddisconnected',markPadBtn);
const padSince={};   // when each controller slot connected, for the details table
window.addEventListener('gamepadconnected',e=>{ padSince[e.gamepad.index]=Date.now(); });
/* the browser's id holds the USB vendor and product ids: "… Vendor: 054c Product: 0ce6)" (Chrome) or "054c-0ce6-…" (Firefox) */
function padIds(id){ const m=id.match(/Vendor:\s*(\w{4})\s*Product:\s*(\w{4})/i)||id.match(/^(\w{4})-(\w{4})-/); return m?[m[1].toLowerCase(),m[2].toLowerCase()]:null; }
function padModel(id){
  const p=(padIds(id)||[])[1];
  if(p==='0df2') return 'PS5 DualSense Edge';
  if(/dualsense/i.test(id)||p==='0ce6') return 'PS5 DualSense';
  if(/dualshock/i.test(id)||p==='05c4'||p==='09cc') return 'PS4 DualShock 4';
  return isPS(id)?'PlayStation controller':'Other gamepad';
}
const ago=t=>{ const s=Math.floor((Date.now()-t)/1000); return s<60?tr(`${s} s ago`,`${s} s yang lalu`):tr(`${Math.floor(s/60)} min ${s%60} s ago`,`${Math.floor(s/60)} min ${s%60} s yang lalu`); };
function padInfoHTML(gp){
  if(!gp) return `<tr><td>${tr('Controller','Alat kawalan')}</td><td>${tr('None connected','Tiada yang disambungkan')}</td></tr>`;
  const ids=padIds(gp.id), all=[...(navigator.getGamepads?navigator.getGamepads():[])].filter(g=>g&&g.connected).length, vib=!!gp.vibrationActuator;
  const row=(k,v)=>`<tr><td>${k}</td><td>${v}</td></tr>`;
  return row(tr('Controller','Alat kawalan'),`<b>${esc(padName(gp.id))}</b>`)+row('Model',padModel(gp.id))
    +row(tr('Maker','Pembuat'),ids&&ids[0]==='054c'?'Sony (vendor 054c)':ids?`Vendor ${ids[0]}`:tr('Not reported','Tidak dilaporkan'))
    +row(tr('Product id','ID produk'),ids?ids[1]:tr('Not reported','Tidak dilaporkan'))
    +row(tr('Browser name','Nama dalam pelayar'),`<span style="font-family:var(--font-mono);font-size:var(--text-xs)">${esc(gp.id)}</span>`)
    +row(tr('Button layout','Susun atur butang'),gp.mapping==='standard'?tr('Standard (the browser maps the buttons)','Standard (pelayar memetakan butang)'):tr('Raw (this lab maps the buttons)','Mentah (makmal ini memetakan butang)'))
    +row(tr('Sticks and buttons','Kayu dan butang'),tr(`${gp.axes.length} axes · ${gp.buttons.length} buttons`,`${gp.axes.length} paksi · ${gp.buttons.length} butang`))
    +row(tr('Vibration','Getaran'),vib?tr('Supported <button class="btn sm ghost" data-rumble>Test vibration</button>','Disokong <button class="btn sm ghost" data-rumble>Uji getaran</button>'):tr('Not available in this browser','Tidak tersedia dalam pelayar ini'))
    +row(tr('Slot','Slot'),`${gp.index+1}${all>1?tr(` (${all} controllers connected, using the first)`,` (${all} alat kawalan disambungkan, menggunakan yang pertama)`):''}`)
    +row(tr('Connected','Disambungkan'),padSince[gp.index]?ago(padSince[gp.index]):tr('Before this page opened','Sebelum halaman ini dibuka'));
}
let padInfoLast='';
function openPadDlg(){
  const d=$('#padDlg'); if(!d) return;
  d.innerHTML=LANG==='ms'?`<h2 id="padDlgT">Alat kawalan</h2><button class="x" aria-label="Tutup" data-close>×</button>
    <div class="pd-stat" id="pdStat" role="status"><i></i><span></span></div>
    <div class="pd-live" aria-hidden="true"><div class="pd-stick"><i id="pdL"></i></div><div class="pd-stick"><i id="pdR"></i></div><div class="pd-btns" id="pdB"></div></div>
    <h3>Alat kawalan yang disambungkan</h3>
    <table><tbody id="pdInfo"></tbody></table>
    <p class="note">Pelayar tidak melaporkan sama ada alat kawalan menggunakan Bluetooth atau kabel USB, atau tahap baterinya.</p>
    <h3>Sambungkan alat kawalan PS4 atau PS5 melalui Bluetooth</h3>
    <ol>
      <li>Letakkan alat kawalan dalam mod berpasangan: tekan dan tahan <b>Share + PS</b> (PS4) atau <b>Create + PS</b> (PS5) selama 3 saat, sehingga lampu berkelip laju.</li>
      <li>Buka tetapan Bluetooth komputer. Windows: <b>Settings › Bluetooth &amp; devices › Add device › Bluetooth</b>. Mac: <b>System Settings › Bluetooth</b>.</li>
      <li>Pilih <b>Wireless Controller</b> (PS4) atau <b>DualSense Wireless Controller</b> (PS5). Lampu kekal menyala apabila sudah berpasangan.</li>
      <li>Kembali ke halaman ini dan <b>tekan mana-mana butang</b> pada alat kawalan. Kotak di atas bertukar hijau.</li>
    </ol>
    <p class="note">Gunakan Chrome atau Edge. Kabel USB juga boleh digunakan. Pelayar hanya memaparkan alat kawalan selepas anda menekan satu butang padanya.</p>
    <h3>Susun atur kayu kawalan</h3>
    <label>Susun atur <select id="pdPreset">${Object.entries(PAD_PRESETS).map(([k,v])=>`<option value="${k}" ${MV.padCfg.preset===k?'selected':''}>${v.name}</option>`).join('')}${MV.padCfg.preset==='custom'?'<option value="custom" selected>Tersuai</option>':''}</select></label>
    <p class="note">Jika kayu kawalan bergerak ke arah yang salah, laraskan setiap paksi di bawah <b>Tetapan alat kawalan</b> dalam aktiviti Pergerakan.</p>
    <h3>Butang</h3>
    <table><tbody>
      <tr><td>Kayu kiri</td><td>Throttle (atas/bawah) dan yaw (kiri/kanan)</td></tr>
      <tr><td>Kayu kanan</td><td>Pitch (atas/bawah) dan roll (kiri/kanan)</td></tr>
      <tr><td>✕ · ○</td><td>Terbangkan: berlepas · mendarat</td></tr>
      <tr><td>△ · □</td><td>Terbangkan: naik · turun</td></tr>
      <tr><td>Options</td><td>Terbangkan: penerbangan demo</td></tr>
    </tbody></table>`:`<h2 id="padDlgT">Controller</h2><button class="x" aria-label="Close" data-close>×</button>
    <div class="pd-stat" id="pdStat" role="status"><i></i><span></span></div>
    <div class="pd-live" aria-hidden="true"><div class="pd-stick"><i id="pdL"></i></div><div class="pd-stick"><i id="pdR"></i></div><div class="pd-btns" id="pdB"></div></div>
    <h3>Connected controller</h3>
    <table><tbody id="pdInfo"></tbody></table>
    <p class="note">The browser does not report whether the controller uses Bluetooth or a USB cable, or its battery level.</p>
    <h3>Connect a PS4 or PS5 controller by Bluetooth</h3>
    <ol>
      <li>Put the controller in pairing mode: hold <b>Share + PS</b> (PS4) or <b>Create + PS</b> (PS5) for 3 seconds, until the light flashes fast.</li>
      <li>Open the computer’s Bluetooth settings. Windows: <b>Settings › Bluetooth &amp; devices › Add device › Bluetooth</b>. Mac: <b>System Settings › Bluetooth</b>.</li>
      <li>Choose <b>Wireless Controller</b> (PS4) or <b>DualSense Wireless Controller</b> (PS5). The light stays on when it is paired.</li>
      <li>Come back to this page and <b>press any button</b> on the controller. The box above turns green.</li>
    </ol>
    <p class="note">Use Chrome or Edge. A USB cable works too. The browser only shows a controller after you press a button on it.</p>
    <h3>Stick layout</h3>
    <label>Layout <select id="pdPreset">${Object.entries(PAD_PRESETS).map(([k,v])=>`<option value="${k}" ${MV.padCfg.preset===k?'selected':''}>${v.name}</option>`).join('')}${MV.padCfg.preset==='custom'?'<option value="custom" selected>Custom</option>':''}</select></label>
    <p class="note">If a stick moves the wrong way, fine-tune each axis under <b>Controller setup</b> in the Movements activity.</p>
    <h3>Buttons</h3>
    <table><tbody>
      <tr><td>Left stick</td><td>Throttle (up/down) and yaw (left/right)</td></tr>
      <tr><td>Right stick</td><td>Pitch (up/down) and roll (left/right)</td></tr>
      <tr><td>✕ · ○</td><td>Fly it: take off · land</td></tr>
      <tr><td>△ · □</td><td>Fly it: climb · descend</td></tr>
      <tr><td>Options</td><td>Fly it: demo flight</td></tr>
    </tbody></table>`;
  padInfoLast=''; d.showModal(); padLive();
}
function padLive(){
  const d=$('#padDlg'); if(!d||!d.open) return;
  const gp=firstPad(), st=$('#pdStat');
  st.classList.toggle('on',!!gp);
  st.querySelector('span').textContent=gp?tr(`${padName(gp.id)} connected. Move the sticks to test it.`,`${padName(gp.id)} disambungkan. Gerakkan kayu kawalan untuk mengujinya.`):tr('No controller found. Pair it (steps below), then press a button on it.','Tiada alat kawalan ditemui. Pasangkannya (langkah di bawah), kemudian tekan satu butang padanya.');

  const ax=i=>gp&&gp.axes[i]||0, std=!gp||gp.mapping==='standard', ry=std?3:5;
  $('#pdL').style.transform=`translate(${ax(0)*24}px,${ax(1)*24}px)`;
  $('#pdR').style.transform=`translate(${ax(2)*24}px,${ax(ry)*24}px)`;
  $('#pdB').innerHTML=PS_GLYPH[std?'std':'raw'].map(([i,g])=>`<span class="${gp&&gp.buttons[i]&&gp.buttons[i].pressed?'on':''}">${g}</span>`).join('');
  const info=padInfoHTML(gp); if(info!==padInfoLast){ padInfoLast=info; $('#pdInfo').innerHTML=info; }   // rebuild only when something changed, so the test button stays clickable
  markPadBtn(); requestAnimationFrame(padLive);
}
document.addEventListener('click',e=>{
  if(e.target.closest&&e.target.closest('[data-rumble]')){ const gp=firstPad(); try{ gp&&gp.vibrationActuator&&gp.vibrationActuator.playEffect('dual-rumble',{duration:400,strongMagnitude:.8,weakMagnitude:.5}); }catch(err){} return; }
  if(e.target.closest&&e.target.closest('#btnPad')) openPadDlg();
  else if(e.target.closest&&e.target.closest('#padDlg [data-close]')) $('#padDlg').close();
});
document.addEventListener('change',e=>{ if(e.target.id==='pdPreset'){ MV.padCfg=presetCfg(e.target.value); savePad(); renderPanel(); } });
markPadBtn();
