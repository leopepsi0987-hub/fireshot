import * as THREE from 'three';
import {FBXLoader} from 'three/examples/jsm/loaders/FBXLoader.js';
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
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===renderer.domElement;if(!locked&&!P.dead&&!P.won&&running)$('menu').style.display='flex';});
const joy={x:0,z:0};let fireTouch=false,jumpTouch=false;
if(isTouch){$('touch').style.display='block';
  const j=$('joy');const upd=(t)=>{const r=j.getBoundingClientRect();let dx=(t.clientX-r.left-65)/50,dy=(t.clientY-r.top-65)/50;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l;}joy.x=dx;joy.z=dy;};
  j.addEventListener('touchstart',e=>{upd(e.changedTouches[0]);e.preventDefault();});j.addEventListener('touchmove',e=>{upd(e.changedTouches[0]);e.preventDefault();});j.addEventListener('touchend',()=>{joy.x=joy.z=0;});
  $('fire').addEventListener('touchstart',e=>{fireTouch=true;e.preventDefault();});$('fire').addEventListener('touchend',()=>fireTouch=false);
  $('rel').addEventListener('touchstart',e=>{reload();e.preventDefault();});$('jmp').addEventListener('touchstart',e=>{jumpTouch=true;e.preventDefault();});
  let lx=null,ly,id=null;
  addEventListener('touchstart',e=>{for(const t of e.changedTouches){if(t.clientX>innerWidth/2&&id===null&&!t.target.classList.contains('tb')){id=t.identifier;lx=t.clientX;ly=t.clientY;}}});
  addEventListener('touchmove',e=>{for(const t of e.changedTouches)if(t.identifier===id){P.yaw-=(t.clientX-lx)*.005;P.pitch=Math.max(-1.4,Math.min(1.4,P.pitch-(t.clientY-ly)*.005));lx=t.clientX;ly=t.clientY;}});
  addEventListener('touchend',e=>{for(const t of e.changedTouches)if(t.identifier===id)id=null;});}

const demo=location.hash==='#demo';let running=false;if(demo){setTimeout(()=>{$('menu').style.display='none';running=true;P.yaw=.6;},100);}
function start(){ $('menu').style.display='none';
  if(!running||P.dead||P.won){Object.assign(P,{x:0,z:20,y:0,vy:0,hp:100,ammo:30,reserve:90,kills:0,dead:false,won:false,reload:0});zone.r=MAP*1.5;zone.phase=0;zone.t=0;zone.target=zone.r;spawnEnemies();$('msg').textContent='';}
  running=true;if(!isTouch)renderer.domElement.requestPointerLock();}
$('play').onclick=start;
function reload(){if(P.reload>0||P.ammo>=30||P.reserve<=0)return;P.reload=1.6;}
function msg(t,ms=2000){$('msg').textContent=t;clearTimeout(msg.t);msg.t=setTimeout(()=>{if(!P.dead&&!P.won)$('msg').textContent='';},ms);}
function hurt(d){P.hp-=d;$('hit').style.opacity=1;setTimeout(()=>$('hit').style.opacity=0,150);if(P.hp<=0&&!P.dead){P.dead=true;$('msg').textContent='ELIMINATED';end('ELIMINATED','Kills: '+P.kills);}}
function end(t,s){document.exitPointerLock?.();$('menu').querySelector('h1').textContent=t;$('menu').querySelector('p').textContent=s;$('play').textContent='PLAY AGAIN';setTimeout(()=>$('menu').style.display='flex',900);}

// ---------- shooting ----------
const ray=new THREE.Raycaster();
function shoot(){ if(P.fire>0||P.reload>0)return; if(P.ammo<=0){reload();return;}
  P.ammo--;P.fire=.11;flash.intensity=40;gunG.position.z=-.42;
  const spread=.012;ray.setFromCamera(new THREE.Vector2(rnd(-spread,spread),rnd(-spread,spread)),cam);
  const origin=ray.ray.origin.clone(),dir=ray.ray.direction.clone();let best=150,hit=null,head=false;
  for(const e of enemies){if(e.dead){e.mesh.userData.mixer.update(dt);continue;}
    for(const [yy,r,h] of [[1.85,.3,true],[1.1,.45,false],[.4,.4,false]]){
      const c=new THREE.Vector3(e.x,yy,e.z),oc=c.clone().sub(origin),t=oc.dot(dir);if(t<0||t>best)continue;
      if(oc.sub(dir.clone().multiplyScalar(t)).length()<r){best=t;hit=e;head=h;}}}
  // walls
  for(const c of colliders){const t=boxHit(origin,dir,c);if(t!==null&&t<best){best=t;hit=null;}}
  const end=origin.clone().add(dir.multiplyScalar(best));
  tracer(cam.localToWorld(new THREE.Vector3(.25,-.2,-1.2)),end);
  if(hit){const dmg=head?60:25;hit.hp-=dmg;hit.state='chase';hit.alert=4;
    if(hit.hp<=0){killEnemy(hit);P.kills++;msg(head?'HEADSHOT!':'ELIMINATED',1200);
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
  if(running&&!P.dead&&!P.won&&(locked||isTouch||demo)){update(dt);}
  renderer.render(scene,cam);}
function update(dt){
  // player move
  let f=(keys.KeyW?1:0)-(keys.KeyS?1:0)-joy.z,s=(keys.KeyD?1:0)-(keys.KeyA?1:0)+joy.x;
  const l=Math.hypot(f,s);if(l>1){f/=l;s/=l;}
  const sp=(keys.ShiftLeft?9:5.5);const sy=Math.sin(P.yaw),cy=Math.cos(P.yaw);
  const dx=(-sy*f+cy*s)*sp*dt,dz=(-cy*f-sy*s)*sp*dt;move(P,dx,dz,.4,P.y);
  if((keys.Space||jumpTouch)&&P.y===0){P.vy=7;}jumpTouch=false;P.vy-=20*dt;P.y=Math.max(0,P.y+P.vy*dt);if(P.y===0&&P.vy<0)P.vy=0;
  bob+=l*dt*10;cam.position.set(P.x,1.65+P.y+Math.sin(bob)*.04*l,P.z);cam.rotation.set(P.pitch,P.yaw,0,'YXZ');
  P.fire-=dt;gunG.position.z+=(-.5-gunG.position.z)*Math.min(1,dt*20);flash.intensity*=.5;
  if(P.reload>0){P.reload-=dt;gunG.rotation.x=.5;if(P.reload<=0){const n=Math.min(30-P.ammo,P.reserve);P.ammo+=n;P.reserve-=n;gunG.rotation.x=0;}}
  if(mouseDown||keys.Mouse||fireTouch)shoot();
  // loot
  for(let i=loot.length-1;i>=0;i--){const L=loot[i];L.m.rotation.y+=dt*2;if(Math.hypot(L.m.position.x-P.x,L.m.position.z-P.z)<1.5){
    if(L.type==='ammo'){P.reserve+=30;msg('+30 ammo',800);}else{P.hp=Math.min(100,P.hp+30);msg('+30 health',800);}scene.remove(L.m);loot.splice(i,1);}}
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
  $('hp').style.width=Math.max(0,P.hp)+'%';$('hp').style.background=P.hp>50?'#3d3':P.hp>25?'#dd3':'#d33';
  $('ammo').textContent=P.reload>0?'Reloading...':`${P.ammo} / ${P.reserve}`;
  $('alive').textContent='Alive: '+(alive+1);$('kills').textContent='Kills: '+P.kills;
  $('zone').textContent=inZone?`Zone: ${Math.round(zone.r)}m`:'OUTSIDE ZONE! Move in!';
  if(!enemies.length&&!P.won){}
}
document.addEventListener('mousedown',()=>{});
(async()=>{const L=new FBXLoader();const load=u=>new Promise((r,j)=>L.load(u,r,undefined,j));
  const model=await load('mixamo/vanguard.fbx');const clips={};
  for(const k in ANIMS){const f=await load('mixamo/'+ANIMS[k]+'.fbx');clips[k]=f.animations[0];clips[k].name=k;}
  soldierGLB={model,clips};spawnEnemies();tick();})();
window.__game={P,enemies,zone,start,cam,update};
