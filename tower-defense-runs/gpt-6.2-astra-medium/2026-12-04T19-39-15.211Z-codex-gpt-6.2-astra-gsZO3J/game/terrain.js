import * as THREE from 'three';
import { towerModel } from './models.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a,b,x) => { const t = clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };

function randomSource(seed) {
  return () => { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}

function faces(scene) {
  const positions=[], colors=[];
  return {
    tri(a,b,c,color,shade=1) {
      const tint=new THREE.Color(color).multiplyScalar(shade);
      positions.push(...a,...b,...c);
      for(let i=0;i<3;i++) colors.push(tint.r,tint.g,tint.b);
    },
    quad(a,b,c,d,color,shade=1) { this.tri(a,b,c,color,shade); this.tri(a,c,d,color,shade); },
    finish() {
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      g.computeVertexNormals();
      const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide,roughness:1}));
      mesh.receiveShadow=true;
      scene.add(mesh);
    }
  };
}

function sampleRoute(points) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal');
  return curve.getSpacedPoints(Math.ceil(curve.getLength()/0.85)).map(p=>[p.x,p.z]);
}

export function createTerrain(scene, level=0) {
  const rand=randomSource(8821+level*261);
  const range=(a,b)=>mix(a,b,rand());
  const pick=a=>a[Math.floor(rand()*a.length)];
  const village=level===1?[20,10]:[20,-9];
  const main=level===1
    ? [[-46,-8],[-35,-7],[-28,-5],[-29,3],[-24,9],[-18,6],[-17,5],[-5,5],[1,1],[8,-1],[13,1],[15,7],village]
    : [[-48,18],[-33,15],[-26,13],[-22,8],[-17,5],[-5,5],[0,8],[6,9],[10,6],[9,1],[9,-3],[14,-6],village];
  if(level===2) {main[7]=[4,12];main[8]=[10,9];}
  const paths=[sampleRoute(main)];
  if(level===2) paths.push(sampleRoute([[-44,-18],[-32,-14],[-25,-9],[-18,-9],[-11,-9],[-5,-8],[0,-4],[6,-4],[12,-5],[15,-6],village]));
  const pads=level===1
    ? [[-33,-1],[-24,2],[-20,12],[-3,0],[4,5],[10,-5],[11,4],[19,4]]
    : [[-23,4],[-18,10],[-3,0],[2,level===2?16:13],[5,4],[14,2],level===2?[4,-9]:[5,-5],[15,-11]];
  const riverX=z=>level===1 ? -11-(z-5)*.22+2.9*Math.sin((z-5)*.15) : -11 + (z-5)*0.27 + 2.2*(Math.sin(z*0.115)-Math.sin(0.575));
  const riverHalf=z=>(level===2?1.7:level===1?3.7:2.45) + 0.45*Math.sin(z*0.21);
  const plains=(x,z)=>0.62 + 0.70*Math.sin(x*0.096+z*0.061)+0.48*Math.sin(z*0.169-x*0.045)+0.23*Math.cos(x*0.229+z*0.131);
  const water=z=>-0.48-z*0.011;
  const land=(x,z)=>{
    const bank=Math.abs(x-riverX(z))-riverHalf(z);
    const base=plains(x,z)+3.3*smooth(22,39,x)*smooth(-1,-18,z)+1.2*smooth(14,32,z);
    const floor=level===2 ? mix(water(z)-.58,water(z)+.46,1-smooth(.9,2.1,Math.abs(z+9))) : water(z)-.58;
    return mix(floor,base,smooth(-0.2,2.4,bank));
  };
  const bridgeY=1.19;
  const height=(x,z)=>Math.abs(z-5)<1.9&&Math.abs(x+11)<6.4 ? Math.max(land(x,z),bridgeY) : land(x,z);
  const batch=faces(scene);
  const palette=level===1?['#799b65','#98b274','#749569','#86a575']:level===2?['#989a7e','#b4b493','#898f7c','#a8aa8a']:['#94ac69','#b0bc7b','#81a16b','#a1b76f'];
  const grassAt=(x,z)=> {
    const n=Math.sin(x*.126+z*.073)+0.8*Math.sin(z*.25-x*.053);
    return palette[n<-.83?2:n<0?0:n<.94?3:1];
  };
  // An irregular triangular mesh keeps both the riverbanks and hill silhouettes angular.
  const rows=[];
  for(let j=0;j<=54;j++){
    const row=[]; rows.push(row);
    for(let i=0;i<=70;i++) {
      const x=-84+i*2.35+range(-.63,.63),z=-76+j*2.35+range(-.63,.63);
      row.push([x,land(x,z),z]);
      if(i&&j){
        const a=rows[j-1][i-1],b=rows[j-1][i],c=row[i],d=row[i-1];
        for(const [p,q,r] of [[a,d,c],[a,c,b]]){
          const xx=(p[0]+q[0]+r[0])/3,zz=(p[2]+q[2]+r[2])/3;
          const bank=Math.abs(xx-riverX(zz))-riverHalf(zz);
          batch.tri(p,q,r,bank<.7?'#8a987e':grassAt(xx,zz),range(.968,1.035));
        }
      }
    }
  }
  const river=[];
  for(let z=-67;z<54;z+=1.35) {
    const cx=riverX(z),w=riverHalf(z),y=water(z);
    const row=[-1.10,-.82,-.24,.43,.84,1.10].map((k,i)=>[cx+w*k+(i>0&&i<5?range(-.24,.24):0),y,z]);
    if(river.length){
      for(let i=0;i<5;i++){
        const shade=['#8cccb0','#4bb6ae','#318f99','#4cb4ae','#91cbb3'][i];
        batch.tri(river[i],row[i],row[i+1],shade,range(.96,1.04));
        batch.tri(river[i],row[i+1],river[i+1],shade,range(.96,1.04));
      }
    }
    river.splice(0,river.length,...row);
  }
  for(let n=0;n<230;n++){
    const z=range(-44,40),x=riverX(z)+range(-.97,.97)*riverHalf(z),y=water(z)+.014,len=range(.18,1.15);
    batch.tri([x,y,z],[x+.07,y,z+.08],[x+.26*len,y-.011*len,z+len],'#cdf2d9',range(.85,1));
  }
  for(const path of paths){
    let prev=null;
    for(let i=0;i<path.length;i++){
      const [x,z]=path[i],a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),w=range(1.37,1.57);
      const row=[-1,-.77,0,.76,1].map(k=>{
        const px=x-dz/l*w*k,pz=z+dx/l*w*k;
        return [px,land(px,pz)+.145,pz];
      });
      if(prev && !(Math.abs(x+11)<4.4 && Math.abs(z-5)<1.4)) {
        for(let k=0;k<4;k++) batch.quad(prev[k],row[k],row[k+1],prev[k+1],k===0||k===3?'#b9a67c':'#d6bf91',range(.975,1.02));
      }
      prev=row;
    }
  }
  // Repeated props are rendered in a small set of instanced draws.
  const groups=new Map();
  const tpl={
    box:new THREE.BoxGeometry(1,1,1), log:new THREE.CylinderGeometry(.50,.6,1,7),
    pine:new THREE.ConeGeometry(1,1,7), stone:new THREE.DodecahedronGeometry(1,0),
    bush:new THREE.IcosahedronGeometry(1,0)
  };
  function prop(kind,x,y,z,sx,sy,sz,color,rx=0,ry=0,rz=0){
    const group=groups.get(kind)||[]; groups.set(kind,group);
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz));
    group.push([new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(sx,sy,sz)),new THREE.Color(color)]);
  }
  const deckHalf=6.4;
  for(let x=-11-deckHalf;x<-11+deckHalf;x+=.49) {
    prop('box',x,bridgeY-.115,5,.46,.24,2.75, pick(['#987346','#ab895d','#a27c50','#c09a67']),0,range(-.018,.018));
  }
  for(const z of [3.7,6.30]){
    prop('box',-11,bridgeY-.36,z,deckHalf*2+.2,.43,.26,'#68533c');
    prop('box',-11,bridgeY+.62,z,deckHalf*2+.25,.13,.14,'#977449');
    for(let x=-11-deckHalf;x<=-11+deckHalf+.01;x+=deckHalf/2)
      prop('box',x,bridgeY-.27,z,.27,2.02,.27,'#775b40',0,range(-.05,.05));
  }
  function massif(x,z,r,d,h,base,snow=false){
    const count=Math.floor(range(8,12)),phase=range(0,6.28);
    const outline=Array.from({length:count},(_,i)=>[phase+(i+range(-.23,.23))*6.283/count,range(.78,1.16)]);
    const tilt=range(-.26,.26),forward=range(-.16,.16);
    const rings=[[-.04,1],[.21,.86],[.53,.61],[.76,.36],[.89,.18]].map(([up,radius])=>outline.map(([a,rad])=>{
      return [x+r*(Math.cos(a)*rad*radius+tilt*up),base+h*(up+range(-.06,.06)),z+d*(Math.sin(a)*rad*radius+forward*up)];
    }));
    const rocky=snow?['#6d828d','#8b9b9d','#94a1a1','#647b88','#a3a7a0']:['#75827e','#84908a','#969c8d','#a1a28e','#687b79'];
    for(let j=0;j<rings.length-1;j++){
      for(let i=0;i<count;i++){
        const k=(i+1)%count,a=rings[j][i],b=rings[j][k],c=rings[j+1][k],d=rings[j+1][i];
        const cap=snow&&j>=3,green=!snow&&j===3;
        batch.tri(a,d,b,cap?pick(['#cbd7d2','#dde3da','#bbc9c6']):green?pick(['#92a17d','#929e79']):pick(rocky));
        batch.tri(b,d,c,cap?'#e4e9e2':green?'#a1aa87':pick(rocky));
      }
    }
    const peak=[x+r*tilt,base+h,z+d*forward];
    for(let i=0;i<count;i++) batch.tri(rings[4][i],peak,rings[4][(i+1)%count],snow?'#edf0e7':'#9ba482',range(.95,1));
  }
  for(let i=-5;i<6;i++) massif(i*19,-54+range(-5,5),range(15,24),range(11,19),range(22,33),-3,true);
  for(let i=-5;i<6;i++) massif(i*15+5,-36+range(-4,3),range(9,17),range(8,14),range(11,18),-2, i%3===0);
  const leftCliffs=level===0?[[-43,-6,12,10,12],[-37,-15,11,8,11],[-48,1,11,8,9]]
    : level===1?[[-46,9,9,7,9],[-35,-22,10,7,9]]:[[-37,0,9,8,12],[-29,-25,8,5,8]];
  [...leftCliffs,[34,-21,10,8,10],[45,-15,11,10,12],[48,4,11,9,10],[-42,30,10,8,8],[41,27,11,9,7]].forEach(([x,z,r,d,h])=>massif(x,z,r,d,h,-1));
  if(level===0) {
    // Broken limestone faces, projecting shelves and an uneven snowline.
    function crag(x,z,rx,rz,h,snowy=true) {
      const facets=11, phases=[], shape=[], snow=[];
      for(let i=0;i<facets;i++){
        phases.push((i+range(-.17,.17))*Math.PI*2/facets);
        shape.push(range(.69,1.22));snow.push(range(-.21,.17));
      }
      const drift=range(-.47,.47), y=land(x,z)-1.0;
      const shelves=[[0,1.03],[.15,.89],[.28,.82],[.32,.72],[.53,.61],[.57,.54],[.74,.35],[.89,.16]];
      const rings=shelves.map(([t,r],j)=>phases.map((angle,i)=>{
        const a=angle+.13*Math.sin(j*.83+i*.5), k=r*shape[i]*(1+.045*Math.sin(j+i*2));
        return [x+rx*(Math.cos(a)*k+drift*t), y+h*(t+snow[i]*(.25+t*.36)+.047*Math.sin(i*1.65+j*.37)), z+rz*(Math.sin(a)*k-.23*t)];
      }));
      const slate=['#657a83','#8d9b9b','#788a92','#a2a99f','#73828b'];
      const dark=['#586d77','#657681','#73828a'];
      const caps=['#d9e3df','#eceee6','#c9d8d8','#e3e9e3'];
      const ledges=['#9ba87c','#a9af87','#a0a58b'];
      for(let j=0;j<rings.length-1;j++)for(let i=0;i<facets;i++){
        const next=(i+1)%facets, a=rings[j][i],b=rings[j][next],c=rings[j+1][next],d=rings[j+1][i];
        const recess=(j===1||j===4)&&Math.sin(i+j*.3)>.12, shelf=(j===2||j===5)&&Math.cos(i*.83-j*.91)>-.12;
        const snowAbove=snowy && (j>=6 && snow[i]<.13 || j===5 && snow[i]<-.10);
        const colors=snowAbove?caps:shelf?(j===5?slate:ledges):recess?dark:slate;
        batch.tri(a,d,b,pick(colors));batch.tri(b,d,c,pick(snowy&&j===6&&snow[next]<.10?caps:colors));
        if(j===3||j===6){
          const point=(u,v)=>[a[0]+u*(d[0]-a[0])+v*(b[0]-a[0]),a[1]+u*(d[1]-a[1])+v*(b[1]-a[1])+.025,a[2]+u*(d[2]-a[2])+v*(b[2]-a[2])];
          batch.tri(point(.19,.21),point(.57,.11),point(.67,.14),pick(j===6?slate:dark));
        }
      }
      const peak=[x+rx*drift,y+h,z-rz*.23];
      for(let i=0;i<facets;i++)batch.tri(rings.at(-1)[i],peak,rings.at(-1)[(i+1)%facets],pick(snowy?caps:slate));
    }
    for(const peak of [[-37,-5,14,9,16],[-28,-12,10,8,10,false],[-22,-19,10,6,12],[-4,-23,11,7,8,false],[6,-26,15,9,17],[29,-24,12,7,16],[38,-14,10,10,13,false],[44,-4,11,9,8,false]])crag(...peak);
  }
  if(level===2){
    for(const [x,z,r,d,h] of [[-25,20,7,4,4],[-22,-1,5,4,3.8],[-4,-17,9,5,6.2],[15,19,7,4,5.5],[30,-1,6,9,8],[4,-21,7,6,9.3]])massif(x,z,r,d,h,land(x,z)-.9);
  }
  function house(x,z,rotation,s){
    const y=land(x,z),w=2.1*s,d=2.9*s,h=1.85*s;
    prop('box',x,y+h*.45,z,w,h,d,pick(['#d0c3a2','#c0bba0','#d3c6aa']),0,rotation);
    const p=(u,v,t)=>[x+Math.cos(rotation)*u+Math.sin(rotation)*t,y+v,z-Math.sin(rotation)*u+Math.cos(rotation)*t];
    const a=w*.59,b=d*.59,top=h+1.00*s,eave=h*.93;
    for(const side of [-1,1])batch.quad(p(side*a,eave,-b),p(side*a,eave,b),p(0,top,b),p(0,top,-b),pick(['#6e746d','#626b68','#747c74']));
    for(const end of [-1,1]) batch.tri(p(-a,eave,end*b),p(0,top,end*b),p(a,eave,end*b),'#b2ae98');
    const door=p(.13*s,.54*s,d*.505);
    prop('box',...door,.59*s,1.08*s,.07,'#554c3c',0,rotation);
    for(const side of [-1,1]){
      const window=p(w*.503,h*.57,side*d*.24);
      prop('box',...window,.055,.46*s,.38*s,'#5d5849',0,rotation);
    }
    const chimney=p(.51*s,h+.58*s,-.68*s);
    prop('box',...chimney,.38*s,.91*s,.4*s,'#a49e8c',0,rotation);
  }
  const villageOffset=village[1]+9;
  for(const [x,z,r,s] of [[17,-12,.2,.9],[20,-14,-.38,1.05],[23.6,-14,.4,.85],[23,-7.3,-.25,1.05],[26,-10.6,.6,.83],[17.7,-6.8,-.25,.78]])house(x,z+villageOffset,r,s);
  for(const [x,z,type,scale] of [[21.1,-10.4,0,1.28],[25.4,-13.1,1,1.05]]){
    const tower=towerModel(type,1);
    tower.scale.multiplyScalar(scale);tower.position.set(x,land(x,z+villageOffset),z+villageOffset);scene.add(tower);
  }
  if(level===0){
    function rail(x1,z1,x2,z2) {
      const length=Math.hypot(x2-x1,z2-z1),count=Math.ceil(length/1.30),yaw=Math.atan2(x2-x1,z2-z1);
      for(let i=0;i<=count;i++) {
        const t=i/count,x=mix(x1,x2,t),z=mix(z1,z2,t);
        prop('box',x,land(x,z)+.35,z,.12,.78,.12,'#79654a',0,yaw,range(-.06,.06));
        if(i===count)continue;
        const mx=mix(x1,x2,t+.5/count),mz=mix(z1,z2,t+.5/count);
        for(const y of [.24,.52])prop('box',mx,land(mx,mz)+y,mz,.075,.09,length/count+.03,'#a48a61',0,yaw);
      }
    }
    // Leave the village lane open through the front wall.
    const walls=[[[16.5,-13.2],[16.4,-16.3]],[[16.4,-16.3],[27.5,-16]],[[27.5,-16],[28.7,-8]],[[28.7,-8],[25,-4.7]],[[25,-4.7],[19.3,-4.7]]];
    for(const [[a,b],[c,d]] of walls){
      const n=Math.ceil(Math.hypot(c-a,d-b)/.45),yaw=Math.atan2(c-a,d-b);
      for(let row=0;row<3;row++)for(let i=0;i<n;i++){
        const t=(i+.28+.35*(row%2))/n,x=mix(a,c,t),z=mix(b,d,t);
        prop('box',x,land(x,z)+.15+row*.25,z,range(.39,.48),range(.23,.29),Math.hypot(c-a,d-b)/n*.97,pick(['#9a967d','#aba68e','#b7ae93','#8c8a78']),0,yaw,range(-.05,.05));
      }
    }
    for(const [cx,cz,w,d] of [[20,-18.3,4.0,2.4],[25,-18.3,3.8,2.4],[28.2,-4.6,2.4,3.4]]){
      for(let i=0;i<9;i++){
        const x=cx-w*.5+(i+.5)*w/9;
        for(let j=0;j<6;j++){
          const z=cz-d*.5+(j+.5)*d/6;
          prop('box',x,land(x,z)+.09,z,w/9+.025,.14,d/6+.04,i%2?'#8f7955':'#ad9864');
          if(i%2===0)prop('bush',x,land(x,z)+.17,z,.18,.13,.24,pick(['#96a159','#aeb466','#a9ad62']));
        }
      }
      rail(cx-w*.5,cz-d*.5,cx+w*.5,cz-d*.5);rail(cx-w*.5,cz-d*.5,cx-w*.5,cz+d*.5);
    }
    for(const [x,z] of [[23.4,-12],[19.1,-7.3],[26.5,-9.4]]){
      for(let row=0;row<3;row++)for(let i=0;i<4-row;i++){
        const px=x+(i+row*.5)*.24;
        prop('log',px,land(px,z)+.17+row*.19,z,.26,1.14,.26,pick(['#8b6945','#705840','#95784d']),Math.PI*.5,0,.13);
      }
    }
  }
  const protectedSite=(x,z,padding)=>{
    if(level===0 && ((x>15.9 && x<28.9 && z<-4.3 && z>-19.9)||(x>26.5 && x<30.1 && z>-6.7 && z<-2.5)))return true;
    if(Math.hypot((x-21.5)*.8,z+10.5-villageOffset)<5.3+padding || pads.some(([a,b])=>Math.hypot(x-a,z-b)<2.05+padding))return true;
    if(Math.abs(x-riverX(z))<riverHalf(z)+.7+padding)return true;
    return paths.some(path=>path.some(([a,b])=>(x-a)**2+(z-b)**2<(1.9+padding)**2));
  };
  function pine(x,z,s){
    const y=land(x,z),yaw=range(0,6.2),light=range(.87,1.09);
    prop('log',x,y+s*.23,z,s*.095,s*.55,s*.095,'#695a3b');
    if(level===1&&rand()<.52) {
      const hue=pick(['#91aa58','#80994c','#a1b165','#7d9e59']);
      prop('bush',x,y+s*.62,z,s*.31,s*.41,s*.29,hue,0,yaw);
      prop('bush',x+s*.2,y+s*.52,z+.1*s,s*.22,s*.27,s*.2,hue,0,yaw+.4);
      return;
    }
    const variety=rand(),width=range(.72,1.16);
    const colors=variety<.22?['#436742','#638751','#779355']:variety>.76?['#2b5147','#39685b','#487563']:['#335d47','#416d4d','#52805a'];
    for(let tier=0;tier<3;tier++){
      const col=new THREE.Color(colors[tier]).multiplyScalar(light);
      const h=s*[.51,.49,.42][tier],r=width*s*[.248,.200,.137][tier];
      prop('pine',x+tier*.018*s,y+s*[.39,.58,.79][tier],z,r,h,r,col,0,yaw+tier*.35);
    }
  }
  const groves=[[-33,0,8,5],[-29,24,10,7],[-18,-9,6,9],[-6,-15,8,6],[13,-20,8,6],[32,-9,7,9],[29,10,8,7],[20,20,7,5],[-2,27,8,5],[-43,-20,10,9],[-43,11,5,9],[47,20,7,7],[0,-25,9,6]];
  if(level===1)groves.push([-27,14,9,6],[1,-10,8,6],[15,-10,7,6],[4,16,6,7],[-34,-14,8,5]);
  for(const [cx,cz,rx,rz] of groves) {
    const density=level===2?28:level===0?range(38,84):68;
    for(let i=0;i<density;i++){
      const a=range(0,6.283),r=Math.sqrt(rand()),x=cx+Math.cos(a)*r*rx+1.4*Math.sin(a*2),z=cz+Math.sin(a)*r*rz;
      if(!protectedSite(x,z,1.05)) pine(x,z,range(1.7,5.65)*(1.12-.25*r));
    }
  }
  if(level===0){
    for(const [cx,cz,r,count] of [[-31,-2,7,53],[-22,-16,6,40],[-2,-16,6,35],[35,-11,6,54],[18,18,4,17],[-31,18,4,19],[38,6,5,39]]){
      for(let i=0;i<count;i++){
        const a=range(0,6.28),d=r*Math.sqrt(rand()),x=cx+d*Math.cos(a),z=cz+d*Math.sin(a)*.70;
        if(protectedSite(x,z,.65))continue;
        const size=range(.24,1.30)*(1.25-d/r*.5);
        prop('stone',x,land(x,z)+size*.15,z,size*1.35,size*range(.47,.91),size*.87,pick(['#6e8080','#8c9990','#929b8c','#adad98']),range(-.3,.3),a,range(-.3,.3));
      }
    }
    for(let i=0;i<400;i++){
      const x=range(-41,38),z=range(-21,28);
      if(protectedSite(x,z,.25))continue;
      const hue=pick(['#b2b771','#c7c78b','#8caa63']);
      for(let j=0;j<4;j++){
        const px=x+range(-.30,.30),pz=z+range(-.30,.30),y=land(px,pz)+.11;
        batch.tri([px-.04,y,pz],[px+.045,y,pz+.014],[px+.058,y+range(.15,.32),pz],hue);
      }
    }
  }
  for(let n=0;n<350;n++){
    const x=range(-49,49),z=range(-27,35),s=range(.18,.67);
    if(protectedSite(x,z,.1))continue;
    const y=land(x,z);
    if(rand()<.60)prop('bush',x,y+s*.20,z,s*1.1,s*.69,s,pick(['#6e9453','#739b5e','#81a15b']),0,range(0,6));
    else prop('stone',x,y+s*.22,z,s*1.3,s*.77,s,pick(['#858e7f','#a3a596','#939a86']),range(-.4,.4),range(0,6));
  }
  for(let n=0;n<98;n++){
    const z=range(-42,37),side=rand()<.5?-1:1,x=riverX(z)+side*(riverHalf(z)+range(-.4,1.3)),s=range(.28,1.1);
    if(Math.abs(z-5)<2)continue;
    prop('stone',x,Math.max(water(z),land(x,z))+s*.13,z,s*1.3,s*.66,s,pick(['#86928a','#acb4a1','#7e9288']),range(-.2,.2),range(0,6));
  }
  batch.finish();
  for(const [kind,instances] of groups){
    const mesh=new THREE.InstancedMesh(tpl[kind],new THREE.MeshStandardMaterial({flatShading:true,roughness:1}),instances.length);
    instances.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
  }
  return {height,paths,pads,village};
}
