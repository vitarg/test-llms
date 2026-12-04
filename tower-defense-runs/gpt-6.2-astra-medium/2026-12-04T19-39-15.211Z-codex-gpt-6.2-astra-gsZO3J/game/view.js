import * as THREE from 'three';
import { createTerrain } from './terrain.js';
import { towerModel, enemyModel, animateEnemy } from './models.js';
import { TOWERS } from './battle.js';
import { createRenderer } from './software-renderer.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const overlayCSS = `
.field-canvas{display:block;width:100%;height:100%;touch-action:none}
.field-overlay{position:absolute;inset:0;pointer-events:none;overflow:hidden;font-family:inherit}
.map-pin,.build-pin{position:absolute;left:0;top:0;will-change:transform}
.map-pin{display:flex;align-items:center;gap:6px;white-space:nowrap;color:#f4f4e9;font-size:11px;line-height:1.1;font-weight:650;letter-spacing:.015em;background:#23312ced;border:1px solid #ffffff3b;border-radius:4px;padding:5px 8px;box-shadow:0 2px 6px #16171044}
.map-pin::after{content:"";position:absolute;top:100%;left:50%;border:4px solid transparent;border-top-color:#312d27eb}
.map-pin svg{width:12px;height:13px;flex-shrink:0}
.build-pin{width:36px;height:29px;display:grid;place-items:center;pointer-events:auto;background:none;border:0;padding:0;outline-offset:3px;cursor:pointer;color:#fff8df;text-shadow:0 1px 3px #4c432c;font:500 19px/1 system-ui}
.build-pin:hover,.build-pin:focus-visible{color:#fff}
.build-pin:focus-visible{outline:2px solid #fff4bc;border-radius:50%}
.build-pin[data-built="true"] span{visibility:hidden}
.unit-hp{position:absolute;top:0;left:0;box-sizing:border-box;width:24px;height:5px;padding:1px;background:#1f2726;border-radius:2px;box-shadow:0 1px 2px #151c1c66;pointer-events:none}
.unit-hp i{display:block;height:100%;width:100%;background:#df735d;transform-origin:left center}
@media(max-width:600px){.map-pin{font-size:9px;padding:4px 5px}.build-pin{width:28px;height:24px;font-size:15px}}
`;

function installStyles() {
  if (document.getElementById('field-view-styles')) return;
  const style = document.createElement('style');
  style.id = 'field-view-styles';
  style.textContent = overlayCSS;
  document.head.append(style);
}

function illuminate(scene, shadows = true) {
  const hemi = new THREE.HemisphereLight(0xd9ecff, 0x798864, 1.48);
  const sun = new THREE.DirectionalLight(0xffe5b7, 2.62);
  sun.position.set(-32, 52, 22);
  sun.castShadow = shadows;
  Object.assign(sun.shadow.camera, {left:-64,right:64,top:58,bottom:-58,far:170});
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.normalBias = .12;
  sun.shadow.bias = -.00035;
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(hemi, sun);
}

function release(object) {
  object.removeFromParent();
  object.traverse(node => {
    node.geometry?.dispose();
    if (node.material) {
      for (const mat of [].concat(node.material)) mat.dispose();
    }
  });
}

function strip(points, color, width, opacity) {
  const vertices = [];
  for (let i=1;i<points.length;i++) {
    const a=points[i-1], b=points[i], dx=b.x-a.x, dz=b.z-a.z;
    const scale=.5*width/(Math.hypot(dx,dz)||1), nx=-dz*scale, nz=dx*scale;
    const a1=[a.x+nx,a.y,a.z+nz], a2=[a.x-nx,a.y,a.z-nz];
    const b1=[b.x+nx,b.y,b.z+nz], b2=[b.x-nx,b.y,b.z-nz];
    vertices.push(...a1,...a2,...b1,...b1,...a2,...b2);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  const material=new THREE.MeshBasicMaterial({color,opacity,transparent:true,side:THREE.DoubleSide,depthWrite:false});
  return new THREE.Mesh(geometry,material);
}

export function towerPortraits() {
  const renderer=createRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  const aspect=165/210;
  renderer.setSize(165,210);
  renderer.setClearColor(0,0);
  const scene=new THREE.Scene();
  illuminate(scene,false);
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,100);
  const portraits=[];
  for (let type=0;type<3;type++) {
    const model=towerModel(type,1);
    scene.add(model);
    const bounds=new THREE.Box3().setFromObject(model), center=bounds.getCenter(new THREE.Vector3());
    camera.position.copy(center).add(v3(9,6.6,13));
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const corners=[];
    for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z])
      corners.push(v3(x,y,z).applyMatrix4(camera.matrixWorldInverse));
    const h=Math.max(...corners.map(p=>Math.max(Math.abs(p.y),Math.abs(p.x)/aspect)))*1.01;
    Object.assign(camera,{left:-h*aspect,right:h*aspect,top:h,bottom:-h});
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    portraits.push(renderer.domElement.toDataURL('image/png'));
    model.removeFromParent();
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return portraits;
}

export class View {
  constructor(container,level,onPad,onZoom) {
    installStyles();
    this.container=container;
    this.onZoom=onZoom;
    this.renderer=createRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    this.nativeRatio=Math.min(window.devicePixelRatio || 1,1.75);
    this.renderer.setPixelRatio(this.nativeRatio);
    this.slowFrames=0;
    this.reducedResolution=false;
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.canvas=this.renderer.domElement;
    this.canvas.className='field-canvas';
    this.overlay=document.createElement('div');
    this.overlay.className='field-overlay';
    container.append(this.canvas,this.overlay);
    this.scene=new THREE.Scene();
    this.scene.background=new THREE.Color('#c7e0e6');
    this.scene.fog=new THREE.FogExp2('#d3e2e5',.0028);
    illuminate(this.scene);
    this.map=createTerrain(this.scene,level);
    this.renderer.cacheTerrain?.(this.scene,this.map.height);
    this.camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,260);
    this.offset=v3(16,45,65);
    this.target=v3(-2,5,-4);
    this.scale=1;
    this.keys=new Set();
    this.towers=new Map();
    this.enemies=new Map();
    this.effects=[];
    this.markers=[];
    this.pads=[];
    this.type=-1;
    this.selected=-1;
    this.hover=-1;
    this.aborter=new AbortController();
    this.range=new THREE.Group();
    this.scene.add(this.range);
    this.vanguard=new THREE.Group();
    this.scene.add(this.vanguard);
    const svg=(path,color)=>'<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="'+color+'" d="'+path+'"/></svg>';
    for (const [index,path] of this.map.paths.entries()) {
      const markerIndex=Math.max(2,path.findIndex(([px])=>px>=-30));
      const [x,z]=path[markerIndex];
      const next=path[markerIndex+1];
      const heading=Math.atan2(next[0]-x,next[1]-z);
      for(let file=0;file<4;file++){
        const [px,pz]=path[markerIndex-2+Math.floor(file/2)*2];
        const offset=file%2===0?-.48:.48;
        const scout=enemyModel(level===1&&file===3?'cavalry':'infantry');
        scout.scale.setScalar(1.55);
        scout.position.copy(this.at(px+Math.cos(heading)*offset,pz-Math.sin(heading)*offset,.14));
        scout.rotation.y=heading;this.vanguard.add(scout);
      }
      const name=this.map.paths.length>1?'Подход врага '+(index+1):'Подход врага';
      this.label(name,x,z,3.0,svg('M2 1h2v1h9l-2.5 3L13 8H4v7H2z','#ed9488'));
    }
    const [vx,vz]=this.map.village;
    this.label('Поселение',vx+1.5,vz-2.5,9.3,svg('M8 1l6 2v4c0 3.4-2.5 6-6 8-3.5-2-6-4.6-6-8V3z','#a8d89e'));
    this.map.pads.forEach(([x,z],i)=>{
      const el=document.createElement('button');
      el.type='button';
      el.className='build-pin';
      el.innerHTML='<span aria-hidden="true">+</span>';
      el.ariaLabel='Площадка '+(i+1);
      this.overlay.append(el);
      this.markers.push({el,pos:this.at(x,z,.24),label:false});
      el.addEventListener('click',()=>onPad(i));
      const enter=()=>{this.hover=i;this.refreshRange();};
      const leave=()=>{if(this.hover===i){this.hover=-1;this.refreshRange();}};
      el.addEventListener('mouseenter',enter);el.addEventListener('mouseleave',leave);
      el.addEventListener('focus',enter);el.addEventListener('blur',leave);
      const ring=new THREE.Group();
      const circle=new THREE.Mesh(new THREE.CircleGeometry(1.65,32),new THREE.MeshBasicMaterial({color:0x273b25,transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide}));
      circle.rotation.x=-Math.PI*.5;circle.position.copy(this.at(x,z,.27));ring.add(circle);
      const points=[];
      for(let j=0;j<20;j++){
        for(let k=0;k<2;k++){
          const a=(j+k*.72)*Math.PI*2/20;
          points.push(this.at(x+Math.cos(a)*1.62,z+Math.sin(a)*1.62,.35));
        }
      }
      const dashes=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0xfff8dd,transparent:true,opacity:.96}));
      ring.add(dashes);
      this.pads.push({ring,el});
      this.scene.add(ring);
    });
    const signal=this.aborter.signal;
    const listen=(target,name,fn,opts={})=>target.addEventListener(name,fn,{...opts,signal});
    listen(container,'wheel',e=>{e.preventDefault();this.zoom(Math.exp(-e.deltaY*.0012));},{passive:false});
    listen(container,'contextmenu',e=>e.preventDefault());
    listen(this.canvas,'pointerdown',e=>{
      if(e.button!==2 && e.button!==1 && e.pointerType!=='touch')return;
      this.drag=[e.clientX,e.clientY];this.canvas.setPointerCapture(e.pointerId);
    });
    listen(this.canvas,'pointermove',e=>{
      if(!this.drag)return;
      this.pan(this.drag[0]-e.clientX,this.drag[1]-e.clientY);
      this.drag=[e.clientX,e.clientY];
    });
    listen(this.canvas,'lostpointercapture',()=>{this.drag=null;});
    const movement=['KeyA','KeyS','KeyD','KeyW','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
    listen(window,'keydown',e=>{
      if(!movement.includes(e.code)||e.ctrlKey||e.metaKey||e.altKey||e.target.matches?.('input,select,textarea'))return;
      e.preventDefault();this.keys.add(e.code);
    });
    listen(window,'keyup',e=>this.keys.delete(e.code));
    listen(window,'blur',()=>this.keys.clear());
    this.resizeObserver=new ResizeObserver(()=>this.resize());
    this.resizeObserver.observe(container);
    this.resize();
  }
  at(x,z,offset=0){return v3(x,this.map.height(x,z)+offset,z);}
  label(name,x,z,h,icon){
    const el=document.createElement('div');el.className='map-pin';
    el.innerHTML=icon;el.append(document.createTextNode(name));this.overlay.append(el);
    this.markers.push({el,pos:this.at(x,z,h),label:true});
  }
  resize(){
    const w=Math.max(1,this.container.clientWidth),h=Math.max(1,this.container.clientHeight);
    this.w=w;this.h=h;
    this.renderer.setSize(w,h,false);
    const half=Math.max(40,20*w/h);
    Object.assign(this.camera,{left:-half,right:half,top:half*h/w,bottom:-half*h/w});
    this.camera.zoom=this.scale;this.camera.updateProjectionMatrix();this.project();
  }
  project(){
    this.renderPending=true;
    this.camera.position.copy(this.target).add(this.offset);
    this.camera.lookAt(this.target);this.camera.updateMatrixWorld();
    const screen=new THREE.Vector3();
    for(const {el,pos,label} of this.markers){
      screen.copy(pos).project(this.camera);
      const x=(screen.x*.5+.5)*this.w,y=(-screen.y*.5+.5)*this.h;
      el.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,'+(label?'-100%':'-50%')+')';
    }
  }
  zoom(factor){
    this.scale=clamp(this.scale*factor,.75,6);
    this.camera.zoom=this.scale;this.camera.updateProjectionMatrix();this.project();this.onZoom?.(this.scale);
  }
  home(){
    this.target.set(-2,5,-4);this.scale=1;this.zoom(1);
  }
  pan(dx,dy){
    const ux=this.offset.z/Math.hypot(this.offset.x,this.offset.z),uz=-this.offset.x/Math.hypot(this.offset.x,this.offset.z);
    const unit=(this.camera.right-this.camera.left)/(this.w*this.scale);
    const vert=dy*unit*this.offset.length()/this.offset.y;
    this.target.x=clamp(this.target.x+ux*dx*unit-uz*vert,-30,29);
    this.target.z=clamp(this.target.z+uz*dx*unit+ux*vert,-20,22);this.project();
  }
  select(type,selectedPad=-1){
    this.type=type;this.selected=selectedPad;this.refreshRange();
  }
  refreshRange(){
    this.renderPending=true;
    for(const child of [...this.range.children]) release(child);
    if(this.ghost){this.ghost.removeFromParent();this.ghost.material?.dispose();this.ghost=null;}
    const pad=this.hover>=0?this.hover:this.selected;
    if(pad<0 || !this.map.pads[pad])return;
    const built=this.battle?.towers.find(t=>t.pad===pad);
    const type=built?.type??this.type;
    if(!TOWERS[type])return;
    const [x,z]=this.map.pads[pad];
    const r=TOWERS[type].range+(built?.level===2 && type===1?2:0);
    const positions=[];
    for(let i=0;i<=120;i++){
      const a=i/120*Math.PI*2;positions.push(this.at(x+Math.cos(a)*r,z+Math.sin(a)*r,.47));
    }
    this.range.add(strip(positions,0xc0fff3,.13,.95));
    for(const path of this.map.paths){
      let section=[];
      for(const [a,b] of path){
        if(Math.hypot(a-x,b-z)<=r) section.push(this.at(a,b,.42));
        else if(section.length){if(section.length>1)this.range.add(strip(section,0xb7ffdf,1.48,.57));section=[];}
      }
      if(section.length>1)this.range.add(strip(section,0xb7ffdf,1.48,.57));
    }
    if(!built && this.hover>=0){
      this.ghost=towerModel(type,1);
      const mat=new THREE.MeshBasicMaterial({color:this.battle?.money<TOWERS[type].cost?0xf09984:0xb5ffeb,transparent:true,opacity:.4,depthWrite:false});
      this.ghost.material=mat;
      this.ghost.traverse(n=>{if(n.isMesh){n.material=mat;n.castShadow=false;}});
      this.ghost.position.copy(this.at(x,z));this.scene.add(this.ghost);
    }
  }
  frame(battle,dt){
    this.battle=battle;
    this.vanguard.visible=battle.wave===0;
    let updated=false;
    for(const tower of battle.towers){
      const prev=this.towers.get(tower.pad);
      if(prev?.level===tower.level)continue;
      prev?.model.removeFromParent();
      const model=towerModel(tower.type,tower.level),[x,z]=this.map.pads[tower.pad];
      model.position.copy(this.at(x,z));this.scene.add(model);
      this.towers.set(tower.pad,{model,level:tower.level,weapon:model.getObjectByName('weapon'),recoil:0});
      const {el,ring}=this.pads[tower.pad];ring.visible=false;el.dataset.built='true';el.ariaLabel=TOWERS[tower.type].name+', уровень '+tower.level;
      this.markers.find(m=>m.el===el).pos.copy(this.at(x,z,2.5));
      updated=true;
    }
    if(updated){this.refreshRange();this.project();}
    for(const entry of this.towers.values()){
      if(!entry.weapon || entry.recoil<=0)continue;
      if(!battle.paused)entry.recoil=Math.max(0,entry.recoil-dt);
      const kick=entry.recoil;
      entry.weapon.position.set(-Math.sin(entry.weapon.rotation.y)*kick,0,-Math.cos(entry.weapon.rotation.y)*kick);
    }
    const live=new Set();
    for(const enemy of battle.enemies){
      live.add(enemy.id);
      let entry=this.enemies.get(enemy.id);
      if(!entry){
        const model=enemyModel(enemy.kind);
        model.scale.setScalar(1.55);entry={model,hp:enemy.maxHp,flash:0};this.enemies.set(enemy.id,entry);this.scene.add(model);
      }
      const {model}=entry;
      model.position.set(enemy.x,this.map.height(enemy.x,enemy.z)+.21,enemy.z);model.rotation.y=enemy.angle;animateEnemy(model,enemy.phase);
      if(enemy.hp<entry.hp){entry.flash=.18;entry.hp=enemy.hp;}
      if(!battle.paused)entry.flash=Math.max(0,entry.flash-dt);
      model.rotation.z=entry.flash*.95;
      if(enemy.hp<enemy.maxHp){
        if(!entry.bar){
          entry.bar=document.createElement('span');entry.bar.className='unit-hp';
          entry.bar.append(document.createElement('i'));this.overlay.append(entry.bar);
        }
        const pos=model.position.clone();pos.y+=enemy.kind==='cavalry'?3.15:2.26;pos.project(this.camera);
        entry.bar.style.transform='translate('+((pos.x*.5+.5)*this.w-12).toFixed(1)+'px,'+((-pos.y*.5+.5)*this.h-5).toFixed(1)+'px)';
        const fill=entry.bar.firstChild;
        fill.style.transform='scaleX('+clamp(enemy.hp/enemy.maxHp,0,1)+')';
        fill.style.backgroundColor=entry.flash>0?'#fff2cb':'';
      }
    }
    for(const [id,entry] of this.enemies)if(!live.has(id)){
      entry.model.removeFromParent();entry.bar?.remove();this.enemies.delete(id);
    }
    for(let i=this.effects.length-1;i>=0;i--){
      const e=this.effects[i];
      if(!battle.paused)e.age+=dt;
      if(e.age>=e.duration){release(e.object);this.effects.splice(i,1);}
      else e.update(e.age/e.duration);
    }
    const down=(a,b)=>this.keys.has(a)||this.keys.has(b);
    const dx=Number(down('KeyD','ArrowRight'))-Number(down('KeyA','ArrowLeft'));
    const dy=Number(down('KeyS','ArrowDown'))-Number(down('KeyW','ArrowUp'));
    if(dx||dy)this.pan(dx*dt*this.w*.38,dy*dt*this.w*.38);
    const moving=!battle.paused&&(battle.active||this.effects.length>0);
    if(battle.active&&!battle.paused&&dt>.09)this.slowFrames++;
    else this.slowFrames=0;
    if(this.renderer.isWebGLRenderer&&!this.reducedResolution&&this.slowFrames>=6){
      this.renderer.setPixelRatio(Math.min(.75,this.nativeRatio));
      this.reducedResolution=true;
    }else if(this.reducedResolution&&(!battle.active||battle.paused)){
      this.renderer.setPixelRatio(this.nativeRatio);
      this.reducedResolution=false;
      this.renderPending=true;
    }
    if(this.renderPending||moving||this.wasMoving){
      this.renderer.render(this.scene,this.camera);
      this.renderPending=false;
    }
    this.wasMoving=moving;
  }
  burst(pos,color,size,duration){
    const mat=new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false});
    const object=new THREE.Mesh(new THREE.IcosahedronGeometry(1,0),mat);
    object.position.copy(pos);this.scene.add(object);
    this.effects.push({object,age:0,duration,update:t=>{
      object.scale.setScalar(size*(.32+t));object.position.y=pos.y+t*.8;mat.opacity=1-t;
    }});
  }
  fire({from,to,type,tower}){
    const entry=this.towers.get(tower.pad), dx=to[0]-from[0],dz=to[1]-from[1];
    const muzzle=entry?.model.userData.muzzle??[[.3,4.99,1.16],[.3,6.34,1.03],[0,4.55,1.48]][type];
    const yaw=Math.atan2(dx,dz)-Math.atan2(muzzle[0],muzzle[2]);
    if(entry?.weapon){entry.weapon.rotation.y=yaw;entry.recoil=.23;}
    const start=v3(...muzzle).applyAxisAngle(v3(0,1,0),yaw).add(this.at(...from)),end=this.at(...to,1.1);
    const dir=end.clone().sub(start),len=dir.length();
    const mat=new THREE.MeshBasicMaterial({color:type===2?0xffaa4c:0xffe6a3,transparent:true,depthWrite:false});
    const object=new THREE.Mesh(new THREE.CylinderGeometry(.078,.12,len,5),mat);
    object.quaternion.setFromUnitVectors(v3(0,1,0),dir.normalize());object.position.copy(start).lerp(end,.5);this.scene.add(object);
    this.effects.push({object,age:0,duration:.19,update:t=>{mat.opacity=1-t;}});
    this.burst(start,0xffcf75,.61,.19);
    this.burst(end,type===2?0xff9a41:0xf8d19b,type===2?1.8:.5,type===2?.37:.2);
  }
  kill({x,z}){this.burst(this.at(x,z,.5),0xa49b7b,.74,.36);}
  leak({x,z}){this.burst(this.at(x,z,1.2),0xff7762,1.4,.48);}
  dispose(){
    this.aborter.abort();this.resizeObserver.disconnect();
    if(this.ghost){this.ghost.removeFromParent();this.ghost.material.dispose();}
    const shared=[];
    this.scene.traverse(node=>{if(node.userData.sharedModel)shared.push(node);});
    for (const model of shared)model.removeFromParent();
    release(this.scene);
    this.renderer.dispose();this.renderer.forceContextLoss();this.canvas.remove();this.overlay.remove();
  }
}
