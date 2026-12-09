import * as THREE from 'three';
import {FBXLoader} from 'three/examples/jsm/loaders/FBXLoader.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
let soldierGLB=null;const ANIMS={Idle:'idle',Run:'run',Fire:'fire',Die:'die'};

// ---------- helpers ----------
const rnd=(a,b)=>a+Math.random()*(b-a);
function tex(w,h,draw,rep){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(rep,rep);t.anisotropy=4;return t;}
function noise(g,w,h,base,vari,n){g.fillStyle=base;g.fillRect(0,0,w,h);for(let i=0;i<n;i++){const v=Math.floor(rnd(-vari,vari));g.fillStyle=`rgba(${v>0?255:0},${v>0?255:0},${v>0?255:0},${Math.abs(v)/255})`;g.fillRect(rnd(0,w),rnd(0,h),rnd(1,4),rnd(1,4));}}
const T={
 grass:tex(256,256,(g,w,h)=>{noise(g,w,h,'#4d8f3a',60,5000);},60),
 sand:tex(128,128,(g,w,h)=>noise(g,w,h,'#d8c27a',40,2000),30),
 bark:tex(64,128,(g,w,h)=>{noise(g,w,h,'#5b3a1e',40,800);g.fillStyle='#0004';for(let x=0;x<w;x+=8)g.fillRect(x,0,2,h);},1),
 leaf:tex(128,128,(g,w,h)=>noise(g,w,h,'#1f6b2a',50,2000),1),
 wall:tex(128,128,(g,w,h)=>{noise(g,w,h,'#9a8f80',30,1500);g.strokeStyle='#0005';for(let y=0;y<h;y+=16){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();for(let x=(y/16%2)*16;x<w;x+=32){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+16);g.stroke();}}},2),
 roof:tex(128,128,(g,w,h)=>{noise(g,w,h,'#8a2e22',30,1500);g.fillStyle='#0004';for(let y=0;y<h;y+=12)g.fillRect(0,y,w,2);},3),
 crate:tex(128,128,(g,w,h)=>{noise(g,w,h,'#b07a3a',30,1200);g.strokeStyle='#5a3a14';g.lineWidth=8;g.strokeRect(4,4,w-8,h-8);g.beginPath();g.moveTo(4,4);g.lineTo(w-4,h-4);g.moveTo(w-4,4);g.lineTo(4,h-4);g.stroke();},1),
 camo:tex(64,64,(g,w,h)=>{g.fillStyle='#4a5a3a';g.fillRect(0,0,w,h);for(let i=0;i<20;i++){g.fillStyle=['#2f3b25','#6b6a45','#3a4a2c'][i%3];g.beginPath();g.arc(rnd(0,w),rnd(0,h),rnd(4,12),0,7);g.fill();}},1),
 skin:tex(32,32,(g,w,h)=>noise(g,w,h,'#e0a77c',15,100),1),
};
const M=(map,o={})=>new THREE.MeshStandardMaterial({map,roughness:.9,...o});

// ---------- scene ----------
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;document.body.prepend(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color('#8ec9ff');scene.fog=new THREE.Fog('#8ec9ff',40,200);
const cam=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,.1,400);scene.add(cam);
scene.add(new THREE.HemisphereLight('#cfe8ff','#4a6a3a',1.1));
const sun=new THREE.DirectionalLight('#fff3d0',2.2);sun.position.set(60,100,40);sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-45,right:45,top:45,bottom:-45,near:1,far:300});scene.add(sun);scene.add(sun.target);
addEventListener('resize',()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});

const MAP=150; // half-size of island
const ground=new THREE.Mesh(new THREE.PlaneGeometry(MAP*2,MAP*2),M(T.grass));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
const sea=new THREE.Mesh(new THREE.PlaneGeometry(1500,1500),new THREE.MeshStandardMaterial({color:'#2a7fc4',roughness:.3}));sea.rotation.x=-Math.PI/2;sea.position.y=-.3;scene.add(sea);
const beach=new THREE.Mesh(new THREE.RingGeometry(MAP-1,MAP+6,4,1,Math.PI/4),M(T.sand));// decorative
beach.visible=false;

const loot=[];
const lootGeo=new THREE.BoxGeometry(.5,.3,.5);
const colliders=[]; // {x,z,hw,hd} AABBs
function addBox(x,z,w,h,d,mat,y=0){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y+h/2,z);m.castShadow=m.receiveShadow=true;scene.add(m);return m;}
function solid(x,z,w,h,d,mat){addBox(x,z,w,h,d,mat);colliders.push({x,z,hw:w/2,hd:d/2,h});}
const treeList=[];
function tree(x,z){const s=rnd(.8,1.4);treeList.push([x,z,s]);colliders.push({x,z,hw:.4*s,hd:.4*s,h:99});}
function buildTrees(){const n=treeList.length,d=new THREE.Object3D();
  const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(.25,.35,4,6),M(T.bark),n);
  const cones=[0,1,2].map(i=>new THREE.InstancedMesh(new THREE.ConeGeometry(2.2-i*.5,2.6,7),M(T.leaf),n));
  treeList.forEach(([x,z,s],k)=>{d.rotation.set(0,0,0);d.scale.setScalar(s);d.position.set(x,2*s,z);d.updateMatrix();trunk.setMatrixAt(k,d.matrix);
    cones.forEach((c,i)=>{d.position.set(x,(4+i*1.5)*s,z);d.updateMatrix();c.setMatrixAt(k,d.matrix);});});
  [trunk,...cones].forEach(o=>{o.castShadow=true;scene.add(o);});}
function house(x,z){const W=10,D=8,H=3.5,t=.4,wm=M(T.wall);
  solid(x,z-D/2,W,H,t,wm);solid(x-W/2,z,t,H,D,wm);solid(x+W/2,z,t,H,D,wm);
  solid(x-3.2,z+D/2,3.6,H,t,wm);solid(x+3.2,z+D/2,3.6,H,t,wm);
  const lintel=addBox(x,z+D/2,2.8,1,t,wm,2.5);
  const roof=new THREE.Mesh(new THREE.ConeGeometry(8.2,3,4),M(T.roof));roof.position.set(x,H+1.5,z);roof.rotation.y=Math.PI/4;roof.scale.z=.85;roof.castShadow=true;scene.add(roof);
  const fl=addBox(x,z,W-.5,.1,D-.5,M(T.sand));fl.position.y=.05;
  lootAt(x,z-1);lootAt(x+2,z+1);}
const crateMat=M(T.crate);
function crate(x,z){const s=rnd(1.2,2);solid(x,z,s,s,s,crateMat);}

// world gen
const spots=[[0,0],[-60,-40],[55,-55],[-50,60],[70,50],[-100,-100],[100,-90],[0,90],[-110,20]];
spots.forEach(([x,z])=>house(x,z));
for(let i=0;i<170;i++){const x=rnd(-MAP+5,MAP-5),z=rnd(-MAP+5,MAP-5);if(spots.some(([a,b])=>Math.hypot(a-x,b-z)<10))continue;tree(x,z);}
for(let i=0;i<45;i++){const x=rnd(-MAP+8,MAP-8),z=rnd(-MAP+8,MAP-8);if(spots.some(([a,b])=>Math.hypot(a-x,b-z)<10))continue;crate(x,z);}
buildTrees();
// rocks/walls
const rockM=new THREE.MeshStandardMaterial({color:'#777',roughness:1,flatShading:true});
for(let i=0;i<30;i++){const x=rnd(-MAP+8,MAP-8),z=rnd(-MAP+8,MAP-8),s=rnd(1,2.5);const r=new THREE.Mesh(new THREE.DodecahedronGeometry(s),rockM);r.position.set(x,s*.6,z);r.castShadow=true;scene.add(r);colliders.push({x,z,hw:s*.8,hd:s*.8,h:99});}

function blocked(x,z,r,y=0){for(const c of colliders){if(y>c.h)continue;if(Math.abs(x-c.x)<c.hw+r&&Math.abs(z-c.z)<c.hd+r)return c;}return null;}
function move(o,dx,dz,r,y){ if(!blocked(o.x+dx,o.z,r,y))o.x+=dx; if(!blocked(o.x,o.z+dz,r,y))o.z+=dz;
  o.x=Math.max(-MAP,Math.min(MAP,o.x));o.z=Math.max(-MAP,Math.min(MAP,o.z));}

// ---------- loot ----------
function lootAt(x,z){const type=Math.random()<.5?'ammo':'med';const m=new THREE.Mesh(lootGeo,new THREE.MeshStandardMaterial({color:type==='ammo'?'#ffcc00':'#33dd55',emissive:type==='ammo'?'#664400':'#115522'}));
  m.position.set(x,.6,z);scene.add(m);loot.push({m,type});}
for(let i=0;i<40;i++)lootAt(rnd(-MAP+8,MAP-8),rnd(-MAP+8,MAP-8));

// ---------- characters ----------
function makeSoldier(shirt){
  const g=new THREE.Group();const model=SkeletonUtils.clone(soldierGLB.model);model.scale.setScalar(.01);
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;}});
  g.add(model);const mixer=new THREE.AnimationMixer(model);const acts={};
  for(const k in soldierGLB.clips){acts[k]=mixer.clipAction(soldierGLB.clips[k]);}
  acts.Die.setLoop(THREE.LoopOnce,1);acts.Die.clampWhenFinished=true;
  acts.Idle.play();g.userData={mixer,acts,cur:'Idle'};return g;}
function setAnim(g,name){const u=g.userData;if(u.cur===name)return;const n=u.acts[name],o=u.acts[u.cur];n.reset().play();o.crossFadeTo(n,.2,false);u.cur=name;}
function killEnemy(e){e.dead=true;setAnim(e.mesh,'Die');}

// ---------- state ----------
const P={x:0,z:20,y:0,vy:0,yaw:0,pitch:0,hp:100,ammo:30,reserve:90,reload:0,fire:0,kills:0,dead:false,won:false};
const enemies=[];const N=19;
function spawnEnemies(){enemies.forEach(e=>scene.remove(e.mesh));enemies.length=0;
  for(let i=0;i<N;i++){let x,z;do{x=rnd(-MAP+10,MAP-10);z=rnd(-MAP+10,MAP-10);}while(Math.hypot(x-P.x,z-P.z)<40||blocked(x,z,.5));
    const mesh=makeSoldier(new THREE.Color().setHSL(Math.random(),.4,.55));mesh.position.set(x,0,z);scene.add(mesh);
    enemies.push({mesh,x,z,hp:60,yaw:0,state:'wander',tx:x,tz:z,cool:rnd(0,1),t:rnd(0,5),dead:false});}}
const zone={r:MAP*1.5,target:MAP*1.5,cx:0,cz:0,t:0,phase:0};
const zoneMesh=new THREE.Mesh(new THREE.CylinderGeometry(1,1,120,48,1,true),new THREE.MeshBasicMaterial({color:'#3a7bff',transparent:true,opacity:.25,side:THREE.DoubleSide,depthWrite:false}));zoneMesh.position.y=60;scene.add(zoneMesh);
const phases=[[90,50],[60,40],[35,30],[15,30],[4,40]];

// weapon viewmodel
const gunG=new THREE.Group();
const gb=new THREE.Mesh(new THREE.BoxGeometry(.08,.12,.6),new THREE.MeshStandardMaterial({color:'#222',metalness:.6,roughness:.4}));
const gs=new THREE.Mesh(new THREE.BoxGeometry(.07,.2,.1),new THREE.MeshStandardMaterial({color:'#5a3a1e'}));gs.position.set(0,-.12,.15);
const gbar=new THREE.Mesh(new THREE.CylinderGeometry(.02,.02,.4),new THREE.MeshStandardMaterial({color:'#111'}));gbar.rotation.x=Math.PI/2;gbar.position.z=-.45;
gunG.add(gb,gs,gbar);gunG.scale.setScalar(.6);gunG.position.set(.28,-.25,-.55);cam.add(gunG);
const flash=new THREE.PointLight('#ffaa33',0,8);flash.position.set(0,0,-.9);gunG.add(flash);

// tracers
const tracers=[];
function tracer(a,b){const g=new THREE.BufferGeometry().setFromPoints([a,b]);const l=new THREE.Line(g,new THREE.LineBasicMaterial({color:'#ffe080'}));scene.add(l);tracers.push({l,t:.06});}

// ---------- input ----------
const keys={};const $=id=>document.getElementById(id);
addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyR')reload();});addEventListener('keyup',e=>keys[e.code]=false);
let mouseDown=false,locked=false;const isTouch='ontouchstart' in window;
addEventListener('mousedown',e=>{if(locked&&e.button===0)mouseDown=true;});addEventListener('mouseup',()=>mouseDown=false);
addEventListener('mousemove',e=>{if(!locked)return;P.yaw-=e.movementX*.0022;P.pitch=Math.max(-1.4,Math.min(1.4,P.pitch-e.movementY*.0022));});
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===renderer.domElement;if(!locked&&!P.dead&&!P.won&&running&&state==='game'){menuMode='pause';$('menu').querySelector('h1').textContent='PAUSED';$('mtext').textContent='';$('play').textContent='RESUME';$('menu').style.display='flex';}});
const joy={x:0,z:0};let fireTouch=false,jumpTouch=false;
if(isTouch){document.body.classList.add('touch');
  const j=$('joy');const upd=(t)=>{const r=j.getBoundingClientRect();let dx=(t.clientX-r.left-65)/50,dy=(t.clientY-r.top-65)/50;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l;}joy.x=dx;joy.z=dy;};
  j.addEventListener('touchstart',e=>{upd(e.changedTouches[0]);e.preventDefault();});j.addEventListener('touchmove',e=>{upd(e.changedTouches[0]);e.preventDefault();});j.addEventListener('touchend',()=>{joy.x=joy.z=0;});
  $('fire').addEventListener('touchstart',e=>{fireTouch=true;e.preventDefault();});$('fire').addEventListener('touchend',()=>fireTouch=false);
  $('rel').addEventListener('touchstart',e=>{reload();e.preventDefault();});$('jmp').addEventListener('touchstart',e=>{jumpTouch=true;e.preventDefault();});
  let lx=null,ly,id=null;
  addEventListener('touchstart',e=>{for(const t of e.changedTouches){if(t.clientX>innerWidth/2&&id===null&&!t.target.classList.contains('tb')){id=t.identifier;lx=t.clientX;ly=t.clientY;}}});
  addEventListener('touchmove',e=>{for(const t of e.changedTouches)if(t.identifier===id){P.yaw-=(t.clientX-lx)*.005;P.pitch=Math.max(-1.4,Math.min(1.4,P.pitch-(t.clientY-ly)*.005));lx=t.clientX;ly=t.clientY;}});
  addEventListener('touchend',e=>{for(const t of e.changedTouches)if(t.identifier===id)id=null;});}

const demo=location.hash.startsWith('#demo');let running=false;
function reload(){if(P.reload>0||P.ammo>=30||P.reserve<=0)return;P.reload=1.6;}
function msg(t,ms=2000){$('msg').textContent=t;clearTimeout(msg.t);msg.t=setTimeout(()=>{if(!P.dead&&!P.won)$('msg').textContent='';},ms);}
function hurt(d){sfx.hurt();P.hp-=d;$('hit').style.opacity=1;setTimeout(()=>$('hit').style.opacity=0,150);if(P.hp<=0&&!P.dead){P.dead=true;tps=true;$('msg').textContent='ELIMINATED';end('ELIMINATED','Kills: '+P.kills);}}
function end(t,s){document.exitPointerLock?.();record();if(P.won)sfx.win();menuMode='end';$('menu').querySelector('h1').textContent=t;$('mtext').textContent=s;$('play').textContent='PLAY AGAIN';setTimeout(()=>{if(state==='game')$('menu').style.display='flex';},1500);}

// ---------- shooting ----------
const ray=new THREE.Raycaster();
function shoot(){ if(P.fire>0||P.reload>0)return; if(P.ammo<=0){reload();return;}
  P.ammo--;P.fire=.11;flash.intensity=40;gunG.position.z=-.42;
  const spread=.012;ray.setFromCamera(new THREE.Vector2(rnd(-spread,spread),rnd(-spread,spread)),cam);
  let origin=ray.ray.origin.clone(),dir=ray.ray.direction.clone();sfx.shot();danceOn=false;
  if(tps){const tgt=origin.clone().add(dir.clone().multiplyScalar(60));origin=new THREE.Vector3(P.x,1.5+P.y,P.z);dir=tgt.sub(origin).normalize();}let best=150,hit=null,head=false;
  for(const e of enemies){if(e.dead)continue;
    for(const [yy,r,h] of [[1.85,.3,true],[1.1,.45,false],[.4,.4,false]]){
      const c=new THREE.Vector3(e.x,yy,e.z),oc=c.clone().sub(origin),t=oc.dot(dir);if(t<0||t>best)continue;
      if(oc.sub(dir.clone().multiplyScalar(t)).length()<r){best=t;hit=e;head=h;}}}
  // walls
  for(const c of colliders){const t=boxHit(origin,dir,c);if(t!==null&&t<best){best=t;hit=null;}}
  const end=origin.clone().add(dir.multiplyScalar(best));
  tracer(tps?new THREE.Vector3(P.x-Math.sin(P.yaw)*.9,1.4+P.y,P.z-Math.cos(P.yaw)*.9):cam.localToWorld(new THREE.Vector3(.25,-.2,-1.2)),end);
  if(hit){sfx.hit();const dmg=head?60:25;hit.hp-=dmg;hit.state='chase';hit.alert=4;
    if(hit.hp<=0){killEnemy(hit);sfx.kill();P.kills++;msg(head?'HEADSHOT!':'ELIMINATED',1200);
      lootAt(hit.x,hit.z);lootAt(hit.x+.6,hit.z);if(enemies.every(x=>x.dead)){P.won=true;end('BOOYAH!','You are the last one standing!');}}}
}
function boxHit(o,d,c){let tmin=0,tmax=1e9;const H=Math.min(c.h,6);
  for(const [oo,dd,lo,hi] of [[o.x,d.x,c.x-c.hw,c.x+c.hw],[o.y,d.y,0,H],[o.z,d.z,c.z-c.hd,c.z+c.hd]]){
    if(Math.abs(dd)<1e-6){if(oo<lo||oo>hi)return null;}else{let a=(lo-oo)/dd,b=(hi-oo)/dd;if(a>b)[a,b]=[b,a];tmin=Math.max(tmin,a);tmax=Math.min(tmax,b);if(tmin>tmax)return null;}}
  return tmin;}
function los(ax,az,bx,bz){const o=new THREE.Vector3(ax,1.2,az),d=new THREE.Vector3(bx-ax,0,bz-az),L=d.length();d.normalize();
  for(const c of colliders){const t=boxHit(o,d,c);if(t!==null&&t<L)return false;}return true;}

// ---------- loop ----------
const clock=new THREE.Clock();let bob=0;
function tick(){requestAnimationFrame(tick);const dt=Math.min(clock.getDelta(),.05);
  if(state!=='game'||!assetsReady){if(state==='lobby')lobbyUpdate(dt);renderer.render(LS,LCam);return;}
  if(running&&!P.dead&&!P.won&&(locked||isTouch||demo)){update(dt);}
  else if(playerChar){updatePlayerView(dt,0,false);for(const e of enemies)if(e.dead)e.mesh.userData.mixer.update(dt);}
  renderer.render(scene,cam);}
function update(dt){
  // player move
  let f=(keys.KeyW?1:0)-(keys.KeyS?1:0)-joy.z,s=(keys.KeyD?1:0)-(keys.KeyA?1:0)+joy.x;
  const l=Math.hypot(f,s);if(l>1){f/=l;s/=l;}
  const sp=(keys.ShiftLeft?9:5.5)*(P.spd||1);const sy=Math.sin(P.yaw),cy=Math.cos(P.yaw);
  const dx=(-sy*f+cy*s)*sp*dt,dz=(-cy*f-sy*s)*sp*dt;move(P,dx,dz,.4,P.y);
  if((keys.Space||jumpTouch)&&P.y===0){P.vy=7;}jumpTouch=false;P.vy-=20*dt;P.y=Math.max(0,P.y+P.vy*dt);if(P.y===0&&P.vy<0)P.vy=0;
  updatePlayerView(dt,l,keys.ShiftLeft||l>.65);
  P.fire-=dt;gunG.position.z+=(-.5-gunG.position.z)*Math.min(1,dt*20);flash.intensity*=.5;
  if(P.reload>0){P.reload-=dt;gunG.rotation.x=.5;if(P.reload<=0){const n=Math.min(30-P.ammo,P.reserve);P.ammo+=n;P.reserve-=n;gunG.rotation.x=0;}}
  if(mouseDown||keys.Mouse||fireTouch)shoot();
  // loot
  for(let i=loot.length-1;i>=0;i--){const L=loot[i];L.m.rotation.y+=dt*2;if(Math.hypot(L.m.position.x-P.x,L.m.position.z-P.z)<1.5){
    if(L.type==='ammo'){P.reserve+=30;msg('+30 ammo',800);sfx.pick();}else{P.hp=Math.min(P.max||100,P.hp+30);msg('+30 health',800);}scene.remove(L.m);loot.splice(i,1);}}
  // zone
  zone.t+=dt;const ph=phases[Math.min(zone.phase,phases.length-1)];
  if(zone.phase===0&&zone.t<1)zone.target=MAP*1.5;
  if(zone.t>ph[1]){zone.t=0;zone.phase++;zone.target=phases[Math.min(zone.phase,phases.length-1)][0];if(zone.phase<phases.length)msg('Zone shrinking!',2500);}
  if(zone.r>zone.target)zone.r=Math.max(zone.target,zone.r-dt*2.5);
  zoneMesh.scale.set(zone.r,1,zone.r);
  const inZone=Math.hypot(P.x-zone.cx,P.z-zone.cz)<zone.r;
  if(!inZone){P.zt=(P.zt||0)+dt;if(P.zt>1){P.zt=0;hurt(3+zone.phase*2);}}
  // enemies
  for(const e of enemies){if(e.dead){e.mesh.userData.mixer.update(dt);continue;}
    const dxp=P.x-e.x,dzp=P.z-e.z,dist=Math.hypot(dxp,dzp);
    const sees=dist<45&&los(e.x,e.z,P.x,P.z);
    if(sees||(e.alert-=dt)>0&&dist<60)e.state='chase';else if(e.state==='chase'&&dist>70)e.state='wander';
    let vx=0,vz=0;
    if(e.state==='chase'){e.yaw=Math.atan2(dxp,dzp);if(dist>12){vx=dxp/dist;vz=dzp/dist;}else if(dist<7){vx=-dxp/dist*.6;vz=-dzp/dist*.6;}
      e.cool-=dt;if(sees&&e.cool<=0&&dist<40){e.cool=rnd(.5,1.1);const acc=Math.max(.15,.6-dist/80);
        tracer(new THREE.Vector3(e.x,1.3,e.z),new THREE.Vector3(P.x+rnd(-1,1),1.3,P.z+rnd(-1,1)));if(Math.random()<acc)hurt(rnd(5,9));}}
    else{e.t-=dt;if(e.t<=0||Math.hypot(e.tx-e.x,e.tz-e.z)<2){e.t=rnd(3,8);e.tx=zone.cx+rnd(-1,1)*Math.min(zone.r*.8,MAP-5);e.tz=zone.cz+rnd(-1,1)*Math.min(zone.r*.8,MAP-5);}
      const ddx=e.tx-e.x,ddz=e.tz-e.z,dd=Math.hypot(ddx,ddz)||1;vx=ddx/dd*.6;vz=ddz/dd*.6;e.yaw=Math.atan2(ddx,ddz);}
    const spd=4*dt;const ox=e.x,oz=e.z;move(e,vx*spd,vz*spd,.5,0);
    if(Math.hypot(e.x-ox,e.z-oz)<spd*.2&&(vx||vz)){e.tx=e.x+rnd(-15,15);e.tz=e.z+rnd(-15,15);move(e,-vz*spd*2,vx*spd*2,.5,0);}
    e.mesh.position.set(e.x,0,e.z);e.mesh.rotation.y=e.yaw;
    const mv=Math.hypot(vx,vz);setAnim(e.mesh,e.state==='chase'&&sees&&dist<40&&mv<.7?'Fire':mv>.3?'Run':'Idle');e.mesh.userData.mixer.update(dt);
    if(!(zone.r>Math.hypot(e.x-zone.cx,e.z-zone.cz))){e.zt=(e.zt||0)+dt;if(e.zt>1){e.zt=0;e.hp-=5;if(e.hp<=0){killEnemy(e);}}}
  }
  for(let i=tracers.length-1;i>=0;i--){tracers[i].t-=dt;if(tracers[i].t<=0){scene.remove(tracers[i].l);tracers.splice(i,1);}}
  sun.position.set(P.x+60,100,P.z+40);sun.target.position.set(P.x,0,P.z);
  // hud
  const alive=enemies.filter(e=>!e.dead).length;
  const hpp=Math.max(0,P.hp)/(P.max||100)*100;$('hp').style.width=hpp+'%';$('hp').style.background=hpp>50?'#3d3':hpp>25?'#dd3':'#d33';
  $('ammo').textContent=P.reload>0?'Reloading...':`${P.ammo} / ${P.reserve}`;
  $('alive').textContent='Alive: '+(alive+1);$('kills').textContent='Kills: '+P.kills;
  $('zone').textContent=inZone?`Zone: ${Math.round(zone.r)}m`:'OUTSIDE ZONE! Move in!';
  if(!enemies.length&&!P.won){}
}
document.addEventListener('mousedown',()=>{});

// ================= v2: audio, assets, characters, lobby =================
let state='splash',assetsReady=false,playerChar=null,tps=true,danceOn=false,selChar=localStorage.fsChar||'soldier',selDance=0,menuMode='pause';
const AUD={ctx:null,master:null,muted:localStorage.fsMuted==='1',track:null,timer:null,step:0,nb:null};
function audInit(){if(AUD.ctx)return;try{const C=window.AudioContext||window.webkitAudioContext;AUD.ctx=new C();AUD.master=AUD.ctx.createGain();AUD.master.gain.value=AUD.muted?0:.6;AUD.master.connect(AUD.ctx.destination);
  const b=AUD.ctx.createBuffer(1,AUD.ctx.sampleRate,AUD.ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;AUD.nb=b;}catch(e){}}
function setMuted(m){AUD.muted=m;localStorage.fsMuted=m?'1':'0';if(AUD.master)AUD.master.gain.value=m?0:.6;document.querySelectorAll('.mutebtn').forEach(b=>b.classList.toggle('off',m));}
function tone(f,when,d,type='sine',v=.15,f2){const c=AUD.ctx;if(!c)return;const o=c.createOscillator(),g=c.createGain();o.type=type;const s=c.currentTime+when;o.frequency.setValueAtTime(f,s);if(f2)o.frequency.exponentialRampToValueAtTime(f2,s+d);
  g.gain.setValueAtTime(0,s);g.gain.linearRampToValueAtTime(v,s+.01);g.gain.exponentialRampToValueAtTime(.0001,s+d);o.connect(g);g.connect(AUD.master);o.start(s);o.stop(s+d+.05);}
function nz(d,v,hp=800){const c=AUD.ctx;if(!c)return;const s=c.createBufferSource();s.buffer=AUD.nb;const f=c.createBiquadFilter();f.type='highpass';f.frequency.value=hp;const g=c.createGain();g.gain.setValueAtTime(v,c.currentTime);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+d);s.connect(f);f.connect(g);g.connect(AUD.master);s.start();s.stop(c.currentTime+d+.02);}
const midi=n=>440*2**((n-69)/12);
const LCH=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]],BR=[40,36,43,38];
function seq(){const t=AUD.track;if(!t||!AUD.ctx)return;const s=AUD.step++,bar=Math.floor(s/8)%4,i=s%8;
  if(t==='lobby'){const ch=LCH[bar];tone(midi(ch[i%3]+12),0,.35,'triangle',.09);if(i===0)ch.forEach(n=>tone(midi(n),0,1.8,'sine',.06));if(i%4===0)tone(midi(ch[0]-12),0,.5,'sine',.14);if(i===6)tone(midi(ch[2]+24),0,.5,'sine',.05);}
  else{const r=BR[bar];tone(midi(r),0,.18,'sawtooth',.06);if(i%2===1)nz(.04,.08,6000);if(i%4===0)tone(120,0,.15,'sine',.25,40);if(i===0)[0,3,7].forEach(x=>tone(midi(r+24+x),0,1.2,'triangle',.035));if(i%4===2)tone(midi(r+12+[0,7,12,10][(s>>2)%4]),0,.2,'square',.035);}}
function setTrack(t){AUD.track=t;if(!AUD.ctx)return;clearInterval(AUD.timer);if(t){AUD.step=0;AUD.timer=setInterval(seq,60000/(t==='lobby'?100:128)/2);}}
const sfx={shot(){nz(.09,.35,500);tone(160,0,.1,'square',.12,60);},hit(){tone(900,0,.06,'square',.08);},kill(){tone(500,0,.12,'triangle',.15);tone(800,.1,.2,'triangle',.15);},pick(){tone(700,0,.1,'sine',.15);tone(1050,.08,.15,'sine',.15);},hurt(){tone(140,0,.2,'sawtooth',.2,70);},click(){tone(600,0,.05,'square',.08);},win(){[523,659,784,1046].forEach((f,k)=>tone(f,k*.14,.4,'triangle',.18));},reload(){nz(.05,.15,2000);tone(300,.5,.06,'square',.1);}};
document.querySelectorAll('.mutebtn').forEach(b=>b.addEventListener('click',()=>setMuted(!AUD.muted)));setMuted(AUD.muted);

// ----- fullscreen / landscape -----
function enterFull(){try{const el=document.documentElement;const p=(el.requestFullscreen||el.webkitRequestFullscreen)?.call(el);Promise.resolve(p).then(()=>screen.orientation?.lock?.('landscape')).catch(()=>{});}catch(e){}}
function toggleFull(){if(document.fullscreenElement||document.webkitFullscreenElement)(document.exitFullscreen||document.webkitExitFullscreen).call(document);else enterFull();}
$('lfull').onclick=$('hfull').onclick=()=>{sfx.click();toggleFull();};

// ----- asset download with progress -----
const BUF={};const GL={};const CL={};
async function downloadAll(onp){const man=await (await fetch('manifest.json')).json();const total=man.reduce((a,m)=>a+m.size,0);let done=0;
  for(const m of man){const r=await fetch(m.url);const rd=r.body.getReader();const ch=[];let got=0;
    for(;;){const {done:dn,value}=await rd.read();if(dn)break;ch.push(value);got+=value.length;done+=value.length;onp(Math.min(1,done/total),m.url,done,total);}
    const b=new Uint8Array(got);let o=0;for(const c of ch){b.set(c,o);o+=c.length;}BUF[m.url]=b.buffer;}
  onp(1,'',total,total);}
const noPos=c=>{const n=c.clone();n.tracks=n.tracks.filter(t=>!t.name.endsWith('.position'));return n;};
const CHARS=[
 {id:'soldier',name:'VANGUARD',file:'models/Soldier.glb',icon:'icon_soldier',h:1.8,rig:'mx',hp:125,spd:.97,desc:'Heavy armor. +25 HP'},
 {id:'xbot',name:'X-BOT',file:'models/Xbot.glb',icon:'icon_xbot',h:1.8,rig:'mx',hp:100,spd:1.04,desc:'Balanced. Quick feet'},
 {id:'michelle',name:'MICHELLE',file:'models/Michelle.glb',icon:'icon_michelle',h:1.75,rig:'mx',hp:90,spd:1.1,desc:'Fast runner. -10 HP'},
 {id:'robot',name:'ROBO',file:'models/RobotExpressive.glb',icon:'icon_robot',h:1.5,rig:'robot',hp:140,spd:.92,desc:'Tank. +40 HP, slower'}];
const DANCES=['Samba','Floss','Disco','Pump','Twist','Wave'];
const ROBOT_MAP={Samba:'Dance',Floss:'Wave',Disco:'ThumbsUp',Pump:'Punch',Twist:'Yes',Wave:'No'};
const gltfL=new GLTFLoader(),fbxL=new FBXLoader();
const parseGLB=b=>new Promise((r,j)=>gltfL.parse(b,'',r,j));
async function buildAssets(){
  const model=fbxL.parse(BUF['mixamo/vanguard.fbx'],'');const clips={};
  for(const k in ANIMS){const f=fbxL.parse(BUF['mixamo/'+ANIMS[k]+'.fbx'],'');clips[k]=f.animations[0];clips[k].name=k;}
  soldierGLB={model,clips};
  for(const c of CHARS)GL[c.id]=await parseGLB(BUF[c.file]);
  const rest=(root,n)=>{const o=root.getObjectByName(n);return o?o.quaternion.clone():null;};
  const rt=(tid,sid,clip)=>{const T=GL[tid].scene,S=GL[sid].scene,tr=[],q=new THREE.Quaternion();
    for(const t of clip.tracks){if(!t.name.endsWith('.quaternion'))continue;const bn=t.name.slice(0,-11),a1=rest(T,bn),a2=rest(S,bn);if(!a1||!a2)continue;
      const k=a1.multiply(a2.invert()),v=new Float32Array(t.values.length);for(let i=0;i<v.length;i+=4){q.fromArray(t.values,i).premultiply(k).toArray(v,i);}
      tr.push(new THREE.QuaternionKeyframeTrack(t.name,t.times,v));}
    return new THREE.AnimationClip(clip.name,clip.duration,tr);};
  const own=(id,n)=>noPos(GL[id].animations.find(x=>x.name===n));
  const samba=GL.michelle.animations.find(x=>x.name==='SambaDance');
  CL.soldier={Idle:own('soldier','Idle'),Walk:own('soldier','Walk'),Run:own('soldier','Run'),Samba:rt('soldier','michelle',samba)};
  CL.xbot={Idle:own('xbot','idle'),Walk:own('xbot','walk'),Run:own('xbot','run'),Samba:rt('xbot','michelle',samba)};
  const xc=n=>GL.xbot.animations.find(x=>x.name===n);
  CL.michelle={Idle:rt('michelle','xbot',xc('idle')),Walk:rt('michelle','xbot',xc('walk')),Run:rt('michelle','xbot',xc('run')),Samba:noPos(samba)};
  assetsReady=true;}
const BN={Hips:'Hips',Spine:'Spine',Spine1:'Spine1',Head:'Head',LArm:'LeftArm',RArm:'RightArm',LFore:'LeftForeArm',RFore:'RightForeArm',LUpLeg:'LeftUpLeg',RUpLeg:'RightUpLeg',LLeg:'LeftLeg',RLeg:'RightLeg',RHand:'RightHand'};
function makeChar(id){const def=CHARS.find(c=>c.id===id),src=GL[id];const model=SkeletonUtils.clone(src.scene);const g=new THREE.Group();g.add(model);
  model.updateMatrixWorld(true);let box=new THREE.Box3().setFromObject(model);const k=def.h/Math.max(.1,box.max.y-box.min.y);model.scale.multiplyScalar(k);model.updateMatrixWorld(true);box=new THREE.Box3().setFromObject(model);model.position.y-=box.min.y;
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;}});
  const mixer=new THREE.AnimationMixer(model),acts={};
  if(def.rig==='robot'){const A={};src.animations.forEach(a=>A[a.name]=mixer.clipAction(a));Object.assign(acts,A,{Idle:A.Idle,Walk:A.Walking,Run:A.Running});
    ['Jump','Death','Dance','Wave','ThumbsUp','Punch','Yes','No'].forEach(n=>{A[n].setLoop(n==='Dance'||n==='Wave'||n==='ThumbsUp'||n==='Punch'||n==='Yes'||n==='No'?THREE.LoopRepeat:THREE.LoopOnce,Infinity);if(n==='Jump'||n==='Death'){A[n].setLoop(THREE.LoopOnce,1);A[n].clampWhenFinished=true;}});}
  else for(const n in CL[id])acts[n]=mixer.clipAction(CL[id][n]);
  const B={};for(const k2 in BN)B[k2]=model.getObjectByName('mixamorig'+BN[k2])||null;
  const c={def,g,model,mixer,acts,B,cur:null,act:null,t:0,proc:null,dead:false,tt:0};
  if(def.rig==='mx'&&B.RHand){const gun=new THREE.Group();const m1=new THREE.Mesh(new THREE.BoxGeometry(.07,.12,.7),new THREE.MeshStandardMaterial({color:'#222',metalness:.6,roughness:.4}));const m2=new THREE.Mesh(new THREE.CylinderGeometry(.02,.02,.4),new THREE.MeshStandardMaterial({color:'#111'}));m2.rotation.x=Math.PI/2;m2.position.z=.5;gun.add(m1,m2);
    const ws=new THREE.Vector3();B.RHand.getWorldScale(ws);gun.scale.setScalar(.8/ws.x);gun.position.set(0,.12/ws.x,0);gun.rotation.set(-Math.PI/2,0,0);B.RHand.add(gun);}
  charPlay(c,'Idle');return c;}
function charPlay(c,name){if(c.cur===name)return;const was=c.cur;c.cur=name;c.proc=null;let act;const rb=c.def.rig==='robot';
  if(name.startsWith('Dance:')){const d=name.slice(6);if(rb)act=c.acts[ROBOT_MAP[d]];else if(d==='Samba')act=c.acts.Samba;else{act=c.acts.Idle;c.proc=d;}}
  else if(name==='Jump'){act=rb?c.acts.Jump:c.acts.Idle;c.proc=rb?null:'Jump';}
  else if(name==='Death'){act=rb?c.acts.Death:c.acts.Idle;c.proc=rb?null:'Death';c.dead=true;}
  else act=c.acts[name];
  if(!act)return;const prev=c.act;act.reset().play();if(prev&&prev!==act)prev.crossFadeTo(act,.2,false);c.act=act;c.tt=0;}
const _Q=new THREE.Quaternion(),_E=new THREE.Euler();
const rot=(b,x,y,z)=>{if(!b)return;_E.set(x,y,z);_Q.setFromEuler(_E);b.quaternion.multiply(_Q);};
function applyProc(c){const B=c.B,t=c.tt,s=Math.sin;
  switch(c.proc){
   case 'Jump':rot(B.LUpLeg,-.9,0,0);rot(B.RUpLeg,-.9,0,0);rot(B.LLeg,1.3,0,0);rot(B.RLeg,1.3,0,0);rot(B.LArm,0,0,-1);rot(B.RArm,0,0,1);break;
   case 'Floss':{const a=s(t*9);rot(B.Hips,0,0,-a*.2);rot(B.LArm,0,0,-.5+a*.8);rot(B.RArm,0,0,.5+a*.8);rot(B.LFore,0,0,-.3);rot(B.RFore,0,0,.3);rot(B.LLeg,.2+Math.abs(a)*.2,0,0);rot(B.RLeg,.2+Math.abs(a)*.2,0,0);break;}
   case 'Disco':{const a=s(t*6);rot(B.Hips,0,a*.25,a*.12);rot(B.RArm,0,0,1.9+a*.15);rot(B.RFore,0,0,.2);rot(B.LArm,0,0,-.5);rot(B.LFore,0,0,-1.2);rot(B.Spine,0,-a*.2,0);break;}
   case 'Pump':{const a=s(t*8);rot(B.Hips,0,0,0);rot(B.LArm,0,0,-1.5-a*.4);rot(B.RArm,0,0,1.5+a*.4);rot(B.LFore,0,0,-.6);rot(B.RFore,0,0,.6);rot(B.LUpLeg,-Math.abs(a)*.3,0,0);rot(B.RUpLeg,-Math.abs(a)*.3,0,0);rot(B.LLeg,Math.abs(a)*.6,0,0);rot(B.RLeg,Math.abs(a)*.6,0,0);break;}
   case 'Twist':{const a=s(t*7);rot(B.Hips,0,a*.7,0);rot(B.Spine,0,-a*.5,0);rot(B.LArm,0,0,-.9);rot(B.RArm,0,0,.9);rot(B.LFore,0,0,-.8);rot(B.RFore,0,0,.8);rot(B.LLeg,.4,0,0);rot(B.RLeg,.4,0,0);break;}
   case 'Wave':{const a=s(t*6);rot(B.RArm,0,0,2.3);rot(B.RFore,0,0,a*.6);rot(B.Head,0,0,a*.1);rot(B.Hips,0,0,a*.05);break;}
  }}
function charUpdate(c,dt){c.mixer.update(dt);c.tt+=dt;if(c.proc)applyProc(c);
  if(c.proc==='Death'||(c.def.rig==='mx'&&c.dead)){const k=Math.min(1,c.tt/.6);c.model.rotation.x=-1.5*k*k;}else if(c.model.rotation.x!==0)c.model.rotation.x=0;}

// ----- lobby scene -----
const LS=new THREE.Scene();LS.background=new THREE.Color('#0d1226');LS.fog=new THREE.Fog('#0d1226',8,22);
const LCam=new THREE.PerspectiveCamera(32,innerWidth/innerHeight,.1,60);LCam.position.set(0,1.3,4.6);LCam.lookAt(0,.95,0);
addEventListener('resize',()=>{LCam.aspect=innerWidth/innerHeight;LCam.updateProjectionMatrix();});
LS.add(new THREE.HemisphereLight('#aab8ff','#201830',1.2));
const lk=new THREE.DirectionalLight('#fff0d8',2.4);lk.position.set(3,5,4);LS.add(lk);const rim=new THREE.DirectionalLight('#ff6a00',2.5);rim.position.set(-4,3,-3);LS.add(rim);
const plat=new THREE.Mesh(new THREE.CylinderGeometry(1.5,1.7,.15,48),new THREE.MeshStandardMaterial({color:'#1c2442',metalness:.6,roughness:.4}));plat.position.y=-.08;LS.add(plat);
const ring=new THREE.Mesh(new THREE.TorusGeometry(1.5,.04,8,64),new THREE.MeshBasicMaterial({color:'#ff7a1a'}));ring.rotation.x=Math.PI/2;LS.add(ring);
const sp=new THREE.BufferGeometry();{const a=[];for(let i=0;i<260;i++)a.push(rnd(-9,9),rnd(-1,8),rnd(-14,2));sp.setAttribute('position',new THREE.Float32BufferAttribute(a,3));}
LS.add(new THREE.Points(sp,new THREE.PointsMaterial({color:'#ffd9a0',size:.05})));
let prev=null,prevTimer=0,prevDance=null;
function showPreview(id){if(prev){LS.remove(prev.g);}prev=makeChar(id);prev.g.rotation.y=0;LS.add(prev.g);prevDance=null;document.querySelectorAll('.dc').forEach(d=>d.classList.remove('sel'));
  const d=CHARS.find(c=>c.id===id);$('cname').textContent=d.name+'  -  '+d.desc;}
function lobbyUpdate(dt){if(prev){charUpdate(prev,dt);}ring.rotation.z+=dt;if(prev&&!dragging)prev.g.rotation.y+=dt*.25;}
let dragging=false,dx0=0;
renderer.domElement.addEventListener('pointerdown',e=>{if(state==='lobby'){dragging=true;dx0=e.clientX;}});addEventListener('pointerup',()=>dragging=false);
addEventListener('pointermove',e=>{if(dragging&&prev){prev.g.rotation.y+=(e.clientX-dx0)*.012;dx0=e.clientX;}});
const prof=JSON.parse(localStorage.fsProf||'{"name":"Player'+Math.floor(rnd(100,999))+'","kills":0,"matches":0,"wins":0}');
const saveProf=()=>localStorage.fsProf=JSON.stringify(prof);
function refreshProf(){const xp=prof.kills*10+prof.wins*50+prof.matches*5;$('plv').textContent=1+Math.floor(xp/100);$('pcoin').textContent=xp*2;$('pkills').textContent=prof.kills;$('pname').value=prof.name;}
$('pname').addEventListener('input',e=>{prof.name=e.target.value||'Player';saveProf();});
function initLobby(){const cw=$('chars');CHARS.forEach(c=>{const b=document.createElement('button');b.className='card'+(c.id===selChar?' sel':'');b.innerHTML=`<img src="icons/${c.icon}.webp"><span><b>${c.name}</b><small>${c.desc}</small></span>`;
    b.onclick=()=>{sfx.click();selChar=c.id;localStorage.fsChar=c.id;cw.querySelectorAll('.card').forEach(x=>x.classList.remove('sel'));b.classList.add('sel');showPreview(c.id);};cw.appendChild(b);});
  const dw=$('dances');DANCES.forEach((d,i)=>{const b=document.createElement('button');b.className='card dc';b.innerHTML=`<img src="icons/icon_dance.webp"><span><b>${d}</b></span>`;
    b.onclick=()=>{sfx.click();selDance=i;if(prevDance===i){prevDance=null;charPlay(prev,'Idle');b.classList.remove('sel');return;}dw.querySelectorAll('.dc').forEach(x=>x.classList.remove('sel'));b.classList.add('sel');prevDance=i;charPlay(prev,'Dance:'+d);};dw.appendChild(b);});
  if(!CHARS.find(c=>c.id===selChar))selChar='soldier';showPreview(selChar);refreshProf();}
function setScreen(s){state=s==='game'?'game':s;document.body.classList.remove('splash','loading','lobby','game');document.body.classList.add(s);}
$('splashPlay').onclick=async()=>{audInit();AUD.ctx?.resume();enterFull();sfx.click();setScreen('loading');
  try{await downloadAll((p,f,d,t)=>{$('bar').style.width=(p*100).toFixed(1)+'%';$('pct').textContent=Math.floor(p*100)+'%  ('+(d/1048576).toFixed(1)+' / '+(t/1048576).toFixed(1)+' MB)';$('file').textContent=f?'Downloading '+f:'Ready';});
    $('file').textContent='Preparing characters...';await new Promise(r=>setTimeout(r,30));await buildAssets();initLobby();setScreen('lobby');setTrack('lobby');}
  catch(e){console.error(e);$('file').textContent='Download failed: '+e.message+'. Tap to retry.';$('loading').onclick=()=>{$('loading').onclick=null;$('splashPlay').onclick();};}};
$('start').onclick=()=>{sfx.click();startMatch();};
$('tolobby').onclick=()=>{sfx.click();toLobby();};
function toLobby(){document.exitPointerLock?.();$('menu').style.display='none';running=false;if(playerChar){scene.remove(playerChar.g);playerChar=null;}setScreen('lobby');setTrack('lobby');refreshProf();showPreview(selChar);}
function startMatch(){const d=CHARS.find(c=>c.id===selChar);P.max=d.hp;P.spd=d.spd;
  Object.assign(P,{x:0,z:20,y:0,vy:0,hp:d.hp,ammo:30,reserve:90,kills:0,dead:false,won:false,reload:0});
  zone.r=MAP*1.5;zone.phase=0;zone.t=0;zone.target=zone.r;spawnEnemies();$('msg').textContent='';
  if(playerChar)scene.remove(playerChar.g);playerChar=makeChar(selChar);scene.add(playerChar.g);danceOn=false;tps=true;
  setScreen('game');setTrack('battle');$('menu').style.display='none';running=true;recorded=false;if(!isTouch&&!demo)renderer.domElement.requestPointerLock();}
let recorded=false;
function record(){if(recorded)return;recorded=true;prof.kills+=P.kills;prof.matches++;if(P.won)prof.wins++;saveProf();}
function updatePlayerView(dt,l,run){const pc=playerChar;const eyeY=1.6+P.y;
  if(tps){const fx=-Math.sin(P.yaw)*Math.cos(P.pitch),fy=Math.sin(P.pitch),fz=-Math.cos(P.yaw)*Math.cos(P.pitch),rx=Math.cos(P.yaw),rz=-Math.sin(P.yaw);
    let d=3.6,cx,cy,cz;for(;d>.5;d-=.4){cx=P.x-fx*d+rx*.7;cy=Math.max(.3,eyeY+.3-fy*d);cz=P.z-fz*d+rz*.7;if(!blocked(cx,cz,.25,cy))break;}
    cam.position.set(cx,cy,cz);cam.rotation.set(P.pitch,P.yaw,0,'YXZ');}
  else{bob+=l*dt*10;cam.position.set(P.x,1.65+P.y+Math.sin(bob)*.04*l,P.z);cam.rotation.set(P.pitch,P.yaw,0,'YXZ');}
  pc.g.visible=tps;gunG.visible=!tps;pc.g.position.set(P.x,P.y,P.z);pc.g.rotation.y=P.yaw+Math.PI;
  const st=P.dead?'Death':P.y>.05?'Jump':(danceOn&&l<.05)?'Dance:'+DANCES[selDance]:l>.05?(run?'Run':'Walk'):'Idle';if(l>.05||P.y>.05)danceOn=false;
  charPlay(pc,st);charUpdate(pc,dt);}
function toggleDance(){if(state!=='game'||P.dead)return;danceOn=!danceOn;}
$('hcam').onclick=()=>{tps=!tps;};$('hdance').onclick=toggleDance;$('dnc').addEventListener('touchstart',e=>{toggleDance();e.preventDefault();});
addEventListener('keydown',e=>{if(e.code==='KeyV')tps=!tps;if(e.code==='KeyG')toggleDance();});
$('play').onclick=()=>{sfx.click();if(menuMode==='end')startMatch();else{$('menu').style.display='none';if(!isTouch)renderer.domElement.requestPointerLock();}};
tick();
if(demo){(async()=>{await downloadAll(()=>{});await buildAssets();initLobby();selChar=location.hash.includes('c=')?location.hash.split('c=')[1]:selChar;startMatch();})();}
window.__game={P,enemies,zone,cam,update,get state(){return state},set tps(v){tps=v},get pc(){return playerChar},get prev(){return prev},showPreview,charPlay,startMatch,DANCES};
