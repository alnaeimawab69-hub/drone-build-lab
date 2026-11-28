/* Drone Build Lab · Flight physics model */
import { DEG, EXP, MODEL, SCALE, TAU, V, YAW_MIX, armPos, clamp, motorsTurning } from './01-config.js';
import { camera, controls } from './02-scene.js';
import { PROP_Y } from './07-catalogue.js';
import { S } from './08-state.js';
import { AIR_DROP, FORCE_LEN, PN, droneRoot, netArrow, pData, pGeo, pPos, particles, setArrow, showSpinRings, thrustArrows, totalArrow, weightArrow } from './09-scene-content.js';
import { renderPanel } from './21-panel.js';
import { toast } from './23-toast.js';
import { LANG, tr } from '../../lang.js';


/* ================= Flight model ================= */
export const G=9.8;
export const FL={armed:false,pos:V(),vel:V(),roll:0,pitch:0,yaw:0,yawRate:0,altT:0,man:null,sign:1,manT:0,thr:[0,0,0,0],T:0,landing:false,tour:null,last:V(),hudT:0,cur:null};
export const MANS={
  takeoff:{t:'Take off and hover',d:'All four motors speed up together. When total thrust is bigger than the weight, the drone rises. When thrust equals the weight, it hovers.',dof:'heave'},
  climb:{t:'Climb',d:'Thrust rises above the weight. The net force points up, so the drone speeds up upward. Then the controller trims back to a hover.',dof:'heave'},
  descend:{t:'Descend',d:'Thrust drops a little below the weight. Gravity wins and the drone sinks. Then thrust rises again to stop it.',dof:'heave'},
  pitchF:{t:'Pitch forward',d:'Rear motors (M1, M3) speed up and front motors (M2, M4) slow down. The nose dips and the thrust tilts forward. Part of the thrust now pushes the drone ahead. To stop, it tilts back the other way.',dof:'pitch'},
  pitchB:{t:'Pitch back',d:'Front motors (M2, M4) speed up and rear motors (M1, M3) slow down. The nose lifts and the tilted thrust pushes the drone backward.',dof:'pitch'},
  rollR:{t:'Roll right',d:'Left motors (M3, M4) speed up and right motors (M1, M2) slow down. The drone banks right and the tilted thrust slides it sideways.',dof:'roll'},
  rollL:{t:'Roll left',d:'Right motors (M1, M2) speed up and left motors (M3, M4) slow down. The drone banks left and slides left.',dof:'roll'},
  yawR:{t:'Yaw right',d:`Each spinning propeller twists the frame the opposite way (watch the spin arrows). The counter-clockwise propellers (${motorsTurning('CCW')}) speed up and the clockwise ones (${motorsTurning('CW')}) slow down. The twists no longer cancel, so the nose turns right. Total lift stays the same.`,dof:'yaw'},
  yawL:{t:'Yaw left',d:`The clockwise propellers (${motorsTurning('CW')}) speed up and the counter-clockwise ones (${motorsTurning('CCW')}) slow down. The frame twists to the left. Total lift stays the same.`,dof:'yaw'},
  land:{t:'Land',d:'Thrust drops slowly below the weight until the drone touches down. Then the motors are disarmed (switched off).',dof:'heave'},
  arm:{t:'Armed',d:'The motors are live and idle at low speed. Thrust is far below the weight, so the drone stays on the mat.',dof:null},
};
/* Bahasa Malaysia: same keys, titles and explanations */
if(LANG==='ms') Object.entries({
  takeoff:['Berlepas dan melayang','Keempat-empat motor dipercepatkan serentak. Apabila jumlah tujahan lebih besar daripada berat, dron naik. Apabila tujahan sama dengan berat, ia melayang.'],
  climb:['Naik','Tujahan meningkat melebihi berat. Daya bersih menghala ke atas, jadi dron memecut ke atas. Kemudian pengawal menyesuaikan semula untuk melayang.'],
  descend:['Turun','Tujahan berkurang sedikit di bawah berat. Graviti menang dan dron turun. Kemudian tujahan meningkat semula untuk menghentikannya.'],
  pitchF:['Pitch ke depan','Motor belakang (M1, M3) dipercepatkan dan motor depan (M2, M4) diperlahankan. Muncung menunduk dan tujahan condong ke depan. Sebahagian tujahan kini menolak dron ke hadapan. Untuk berhenti, ia condong semula ke arah sebaliknya.'],
  pitchB:['Pitch ke belakang','Motor depan (M2, M4) dipercepatkan dan motor belakang (M1, M3) diperlahankan. Muncung terangkat dan tujahan yang condong menolak dron ke belakang.'],
  rollR:['Roll ke kanan','Motor kiri (M3, M4) dipercepatkan dan motor kanan (M1, M2) diperlahankan. Dron condong ke kanan dan tujahan yang condong menggelongsorkannya ke sisi.'],
  rollL:['Roll ke kiri','Motor kanan (M1, M2) dipercepatkan dan motor kiri (M3, M4) diperlahankan. Dron condong ke kiri dan menggelongsor ke kiri.'],
  yawR:['Yaw ke kanan',`Setiap kipas yang berputar memulas rangka ke arah bertentangan (perhatikan anak panah putaran). Kipas lawan arah jam (${motorsTurning('CCW')}) dipercepatkan dan kipas ikut arah jam (${motorsTurning('CW')}) diperlahankan. Pulasan tidak lagi seimbang, jadi muncung berpusing ke kanan. Jumlah daya angkat kekal sama.`],
  yawL:['Yaw ke kiri',`Kipas ikut arah jam (${motorsTurning('CW')}) dipercepatkan dan kipas lawan arah jam (${motorsTurning('CCW')}) diperlahankan. Rangka terpulas ke kiri. Jumlah daya angkat kekal sama.`],
  land:['Mendarat','Tujahan berkurang perlahan-lahan di bawah berat sehingga dron menyentuh tanah. Kemudian motor dinyahaktifkan (dimatikan).'],
  arm:['Diaktifkan','Motor berkuasa dan berputar perlahan. Tujahan jauh di bawah berat, jadi dron kekal di atas alas.'],
}).forEach(([k,[t,d]])=>Object.assign(MANS[k],{t,d}));
export const TOUR=[['takeoff',4.5],['pitchF',6.5],['rollR',6.5],['yawR',3.6],['climb',4],['descend',4],['land',6]];
export function airborne(){ return FL.armed&&FL.altT>0; }
export function doMan(name){
  const f=FL;
  if(name==='arm'){ if(f.altT>0||f.pos.y>.05){ toast(tr('Land before you disarm.','Mendarat dahulu sebelum menyahaktifkan.')); return; } f.armed=!f.armed; f.landing=false; f.cur=f.armed?'arm':null; renderPanel(); return; }
  if(name==='takeoff'){ f.armed=true; f.landing=false; f.altT=5; S.flown.hover=1; }
  else if(name==='climb'||name==='descend'||name==='land'){
    if(!airborne()){ toast(tr('Take off first.','Berlepas dahulu.')); return; }
    if(name==='climb') f.altT=Math.min(11,f.altT+3.5);
    if(name==='descend') f.altT=Math.max(2.5,f.altT-3);
    if(name==='land'){ f.altT=0; f.landing=true; }
  } else {
    if(!airborne()||f.pos.y<1.5){ toast(tr('Take off first.','Berlepas dahulu.')); return; }
    f.man=name.slice(0,-1); f.sign=/[FR]$/.test(name)?1:-1; f.manT=0; S.flown[f.man]=1;
  }
  f.cur=name; renderPanel();
}
export function resetFlight(){
  Object.assign(FL,{armed:false,roll:0,pitch:0,yaw:0,yawRate:0,altT:0,man:null,manT:0,T:0,landing:false,tour:null,cur:null});
  FL.pos.set(0,0,0); FL.vel.set(0,0,0); FL.thr=[0,0,0,0]; FL.last.set(0,0,0);
  droneRoot.position.set(0,0,0); droneRoot.rotation.set(0,0,0);
  [1,2,3,4].forEach(n=>S.spin[n]=0);
}
export function stepFlight(dt){
  const f=FL;
  if(f.tour){ f.tour.t+=dt; const st=TOUR[f.tour.i]; if(f.tour.t>st[1]){ f.tour.i++; f.tour.t=0; if(f.tour.i>=TOUR.length) f.tour=null; else doMan(TOUR[f.tour.i][0]); } }
  let dR=0,dP=0,dY=0; const air=f.armed&&(f.altT>0||f.pos.y>.02);
  if(f.man){ f.manT+=dt;
    /* slow enough to watch the force arrows change */
    if(f.man==='pitch'){ dP=f.manT<2.2?-.3*f.sign:0; if(f.manT>3) f.man=null; }
    else if(f.man==='roll'){ dR=f.manT<2.2?-.3*f.sign:0; if(f.manT>3) f.man=null; }
    else if(f.man==='yaw'){ dY=f.manT<1.96?-.8*f.sign:0; if(f.manT>2.6) f.man=null; }
  }
  /* after a move: brake to a stop where it is (a short, small tilt the other way), then hover.
     Only a very weak pull back to the centre, so it does not swing back across the mat */
  if(air&&f.man!=='pitch'&&f.man!=='roll'){
    const err=V(-f.pos.x,0,-f.pos.z).multiplyScalar(.06); err.clampLength(0,.6);
    const acc=err.sub(V(f.vel.x,0,f.vel.z)).multiplyScalar(1.4); acc.clampLength(0,1.2); acc.applyAxisAngle(V(0,1,0),-f.yaw);
    dP=Math.asin(clamp(acc.z/G,-.45,.45)); dR=-Math.asin(clamp(acc.x/G,-.45,.45));
  }
  const k=Math.min(1,dt*3); const eR=dR-f.roll, eP=dP-f.pitch;
  f.roll+=eR*k; f.pitch+=eP*k; f.yawRate+=(dY-f.yawRate)*Math.min(1,dt*2.5); f.yaw+=f.yawRate*dt;
  const eY=dY*.5+(dY-f.yawRate);
  let T=0;
  /* gentle height control (thrust stays within about 0.7 to 1.3 times the weight); landing aims just below the mat, so it touches down instead of creeping */
  if(f.armed){ if(air){ const aZ=((f.landing?-.8:f.altT)-f.pos.y)*1.0-f.vel.y*1.8; T=(G+clamp(aZ,-3,3))/(Math.cos(f.roll)*Math.cos(f.pitch)); T=clamp(T,0,2.2*G); } else T=G*.12; }
  /* motor mixer: the roll, pitch and yaw terms cancel in the sum, so the four thrusts always add up to T */
  const base=T/4, r=eR*G*.9, p=eP*G*.9, y=eY*G*.12*YAW_MIX;
  f.thr=[base+r-p+y, base+r+p-y, base-r-p-y, base-r+p+y].map(v=>f.armed?Math.max(f.armed?G*.02:0,v):0);
  f.T=T;
  droneRoot.rotation.set(f.pitch,f.yaw,f.roll,'YXZ');
  const up=V(0,1,0).applyQuaternion(droneRoot.quaternion);
  const acc=up.clone().multiplyScalar(T).add(V(0,-G,0)).addScaledVector(f.vel,-.45);
  f.vel.addScaledVector(acc,dt); f.pos.addScaledVector(f.vel,dt);
  const ground=f.pos.y<=0;
  if(f.pos.y<0){ f.pos.y=0; if(f.vel.y<0) f.vel.y=0; f.vel.x*=.85; f.vel.z*=.85; }
  if(f.landing&&f.pos.y<.01&&f.altT===0){ f.armed=false; f.landing=false; f.cur=null; renderPanel(); }
  droneRoot.position.copy(f.pos);
  const d=f.pos.clone().sub(f.last); camera.position.add(d); controls.target.add(d); f.last.copy(f.pos);
  for(let n=1;n<=4;n++){ const fr=f.thr[n-1]/(G/4); S.spin[n]=f.armed?(EXP[n]==='CW'?-1:1)*(20+64*Math.sqrt(Math.max(0,fr))):0; }
  showSpinRings(S.spinArrows&&f.armed);
  /* on the mat the ground pushes back, so the net force is zero there */
  drawForces(f.armed?f.thr:null,T,up,ground?V():acc);
  // airflow
  particles.visible=S.air&&f.armed;
  if(particles.visible) stepAir(f.thr,dt);
  f.hudT+=dt; if(f.hudT>.1){ f.hudT=0; updateHud(); }
}
/* free-body diagram, all to one scale (FORCE_LEN per weight): each motor's thrust at its prop, and at the centre of gravity
   the total thrust (along the drone's up axis), the weight (always straight down) and the net force that accelerates the drone.
   thr null hides everything. Also used by the Movements activity. */
export const FORCE={c:V(),up:V(0,1,0),T:0,net:V()};
export function drawForces(thr,T,up,net){
  const show=S.forces&&!!thr, K=FORCE_LEN/G;
  thrustArrows.forEach((a,i)=>{ if(show) setArrow(a,thr[i]*K); else a.visible=false; });
  totalArrow.visible=weightArrow.visible=netArrow.visible=false;
  if(!show) return;
  const c=droneRoot.localToWorld(V(0,MODEL.cg,0));
  Object.assign(FORCE,{T}); FORCE.c.copy(c); FORCE.up.copy(up); FORCE.net.copy(net);
  totalArrow.position.copy(c); totalArrow.setDirection(up); setArrow(totalArrow,T*K);
  weightArrow.position.copy(c); setArrow(weightArrow,G*K);
  const nl=net.length()*K; netArrow.position.copy(c);
  if(nl>.3){ netArrow.setDirection(net.clone().normalize()); setArrow(netArrow,nl); }
}
/* airflow: particles fall from each prop disc, faster when that motor pushes harder */
export function stepAir(thr,dt){
  const top=PROP_Y-.2/SCALE, R=MODEL.propR*.88;
  for(let i=0;i<PN;i++){ const q=pData[i]; const fr=thr[q.m-1]/(G/4); q.y-=(3+26*fr)/SCALE*dt;
    if(q.y<top-AIR_DROP){ q.y=top+Math.random()*.2/SCALE; q.r=Math.sqrt(Math.random())*R; q.a=Math.random()*TAU; }
    const mp=armPos(q.m), spread=1+(top-q.y)*SCALE*.03;
    pPos[i*3]=mp.x+Math.cos(q.a)*q.r*spread; pPos[i*3+1]=q.y; pPos[i*3+2]=mp.z+Math.sin(q.a)*q.r*spread; }
  pGeo.attributes.position.needsUpdate=true;
}
export function updateHud(){
  const f=FL, el=id=>document.getElementById(id); if(!el('hudTW')) return;
  el('hudTW').textContent=(f.T/G).toFixed(2);
  el('hudR').textContent=Math.round(-f.roll/DEG)+'°';
  el('hudP').textContent=Math.round(-f.pitch/DEG)+'°';
  el('hudY').textContent=Math.round(((-f.yaw/DEG)%360+360)%360)+'°';
  for(let n=1;n<=4;n++){ const pct=clamp(f.thr[n-1]/(G/4)*35,0,100); el('mb'+n).style.width=pct+'%'; el('mv'+n).textContent=Math.round(pct)+'%'; }
}
