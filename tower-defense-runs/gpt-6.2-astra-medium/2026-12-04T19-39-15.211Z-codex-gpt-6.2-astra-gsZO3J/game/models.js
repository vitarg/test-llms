import * as THREE from 'three';

// Batch the tower shell separately from its rotating weapon and crew.
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, flatShading: true });
const cube = new THREE.BoxGeometry(1, 1, 1);
const sphere = new THREE.IcosahedronGeometry(1, 0);
const cylinders = new Map();
const up = new THREE.Vector3(0, 1, 0);
const matrix = new THREE.Matrix4();
const point = new THREE.Vector3();
const quat = new THREE.Quaternion();
const tone = new THREE.Color();
const v = (a) => new THREE.Vector3(...a);

function batch() {
  const positions = [], colors = [];
  function add(shape, color, center, size, rotation = [0, 0, 0]) {
    const orientation = rotation.isQuaternion ? rotation : quat.setFromEuler(new THREE.Euler(...rotation));
    matrix.compose(v(center), orientation, v(size));
    tone.set(color);
    const vertices = shape.attributes.position;
    for (let i = 0, n = shape.index?.count ?? vertices.count; i < n; i++) {
      point.fromBufferAttribute(vertices, shape.index ? shape.index.getX(i) : i).applyMatrix4(matrix);
      positions.push(point.x, point.y, point.z);
      colors.push(tone.r, tone.g, tone.b);
    }
  }
  function taper(color, center, size, top = 1, sides = 8, rotation = [0, 0, 0]) {
    const key = top + '/' + sides;
    if (!cylinders.has(key)) cylinders.set(key, new THREE.CylinderGeometry(top, 1, 1, sides, 1, false, sides === 4 ? Math.PI / 4 : 0));
    add(cylinders.get(key), color, center, size, rotation);
  }
  function rod(color, a, b, radius, sides = 6) {
    const start = v(a), end = v(b), d = end.clone().sub(start);
    const orientation = new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize());
    taper(color, start.lerp(end, 0.5).toArray(), [radius, d.length(), radius], 1, sides, orientation);
  }
  function mesh() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const result = new THREE.Mesh(geo, material);
    result.castShadow = true;
    result.receiveShadow = true;
    return result;
  }
  return { box: (c,p,s,r) => add(cube,c,p,s,r), oval: (c,p,s,r) => add(sphere,c,p,s,r), taper, rod, mesh };
}

function noise(seed) {
  let state = seed + 100;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

const cache = new Map();
const stone = ['#b2a38a','#bcaf96','#968975','#aa9b84','#c2b49a','#9f927e','#b7a990'];
const slate = ['#536066','#404e53','#657073','#4a5558'];
const timber = '#654a33', woodEdge = '#926a41', shadow = '#242925', iron = '#404343';

function buildTower(type, level) {
  const m = batch(), crew = batch(), rand = noise(420 + type);
  const h = [4.5, 5.85, 3.6][type], base = [1.04, 0.94, 1.18][type], crown = [0.83,0.70,0.99][type];
  const radius = y => base + (crown-base) * Math.max(0, Math.min(1, y/h));
  function square(c,y,r,height,upper=r) { m.taper(c,[0,y,0],[r*Math.SQRT2,height,r*Math.SQRT2],upper/r,4); }
  function face(side, x,y,z) {
    return [[x,y,z],[z,y,-x],[-x,y,-z],[-z,y,x]][side];
  }
  function block(side,c,x,y,z,w,ht,depth,tilt=0) {
    m.box(c,face(side,x,y,z),[w,ht,depth],[0,side*Math.PI/2,tilt,'YXZ']);
  }
  square('#837864',h/2,base,h,crown);
  square('#897b65',0.10,base+0.15,0.20);
  const courses=Math.round(h/0.28);
  for(let row=0; row<courses; row++) {
    const ht=(h-0.18)/courses, y=0.18+(row+0.5)*ht, r=radius(y);
    for(let side=0;side<4;side++) {
      let start=-r;
      while(start < r-0.001) {
        let w=Math.min(r-start, (start === -r && row%2 ? 0.18 : 0.35)+rand()*0.32);
        if(r-start-w < 0.16) w=r-start;
        block(side,stone[Math.floor(rand()*stone.length)],start+w/2,y,r-0.012+rand()*0.009,w-0.014,ht-0.016,0.06);
        start+=w;
      }
    }
  }
  // Recessed slits and stone lintels on each side.
  for(let side=0;side<4;side++) {
    for(let i=0;i<(type===1?3:2);i++){
      const y=h*(0.39+i*(type===1?0.215:0.36)), x=(i%2?0.13:-0.16), r=radius(y)+0.04;
      block(side,shadow,x,y,r,0.13,0.42,0.04);
      block(side,'#c7b9a1',x,y+0.235,r+0.015,0.34,0.085,0.115);
      block(side,'#9b8e77',x,y-0.24,r,0.26,0.07,0.10);
    }
    for(const x of [-0.68,0,0.68]) {
      block(side,'#a29479',x*crown,h-0.12,crown+0.04,0.15,0.25,0.20);
    }
  }
  const doorR=radius(0.65)+0.04;
  block(0,shadow,0,0.60,doorR,0.61,0.98,0.09);
  for(let i=0;i<5;i++) block(0,i%2?timber:'#70543c',(i-2)*0.092,0.57,doorR+0.055,0.083,0.88,0.04);
  for(const yy of [0.33,0.77]) block(0,iron,0,yy,doorR+0.085,0.43,0.045,0.045);
  for(const s of [-1,1]) block(0,'#baab90',s*0.32,0.62,doorR+0.02,0.10,1.0,0.15);
  block(0,'#ccbea3',0,1.14,doorR,0.83,0.17,0.20);
  square('#9f927a',h,crown+0.14,0.16);
  if(type<2) {
    const roofBase=h+0.8;
    // Open upper gallery beneath the slate cap.
    for(const x of [-1,1]) for(const z of [-1,1]) {
      m.box('#a89a81',[x*(crown-0.14),h+0.4,z*(crown-0.14)],[0.25,0.78,0.25]);
    }
    square('#817764',h+0.16,crown+0.035,0.23);
    for(let side=0;side<4;side++) {
      block(side,'#afa28b',0,h+0.66,crown-0.06,crown*2,0.13,0.20);
    }
    const count=type===1?6:5;
    for(let i=0;i<count;i++) {
      const r=(crown+0.20)*(1-i/count), step=0.235;
      square(slate[i%4],roofBase+i*step,r,step+0.05,Math.max(0.12,r-0.10));
      square(i%2?'#596467':'#485456',roofBase+i*step-0.085,r+0.045,0.075);
    }
    square('#a4967e',roofBase+count*0.235-0.09,0.135,0.20,0.45*0.135);
    if(type===1 || level>1) {
      const y=roofBase+count*0.235;
      m.rod(timber,[0,y-0.14,0],[0,y+0.91,0],0.032);
      m.box(type===1?'#a9432f':'#6e803c',[0.27,y+0.69,0],[0.55,0.30,0.035],[0,-0.17,-0.09]);
      m.box(type===1?'#983824':'#627535',[0.62,y+0.63,0.080],[0.25,0.22,0.03],[0,-0.37,-0.16]);
    }
    crew.oval('#534938',[0,h+0.28,0.16],[0.18,0.3,0.15]);
    crew.oval('#c49970',[0,h+0.53,0.2],[0.115,0.135,0.11]);
    crew.taper('#423c31',[0,h+0.62,0.2],[0.13,0.16,0.13]);
    crew.rod(iron,[0.02,h+0.42,0.25],[0.30,h+0.49,crown+0.33],0.035);
  } else {
    square(timber,h+0.12,crown+0.26,0.2);
    for(let j=0;j<10;j++) m.box(j%2?woodEdge:'#a07b50',[(j-4.5)*0.24,h+0.25,0],[0.232,0.11,2.4]);
    for(let side=0;side<4;side++){
      for(const x of [-0.96,0,0.96]) {
        m.rod(timber,face(side,x,h-0.58,crown-0.03),face(side,x,h+0.06,crown+0.23),0.075);
        if(side!==0) block(side,timber,x,h+0.54,1.12,0.11,0.59,0.11);
      }
      if(side!==0) block(side,woodEdge,0,h+0.76,1.12,2.32,0.12,0.10);
    }
    crew.box(timber,[0,h+0.45,0],[0.49,0.20,1.26]);
    for(const x of [-0.33,0.33]) {
      crew.taper(iron,[x,h+0.56,0.33],[0.265,0.11,0.265],1,10,[0,0,Math.PI/2]);
      crew.taper(woodEdge,[x*1.17,h+0.56,0.33],[0.205,0.026,0.205],1,8,[0,0,Math.PI/2]);
    }
    const breech=[0,h+0.69,-0.4], muzzle=[0,h+0.95,1.46];
    crew.rod('#464946',breech,muzzle,0.18,10);
    crew.rod('#545853',[0,h+0.92,1.28],muzzle,0.216,10);
    crew.rod('#222623',muzzle,[0,h+0.954,1.48],0.145,10);
    crew.oval('#584a38',[-0.65,h+0.53,-0.15],[0.18,0.32,0.17]);
    crew.oval('#be956d',[-0.65,h+0.82,-0.14],[0.13,0.14,0.13]);
    crew.taper('#433d32',[-0.65,h+0.93,-0.14],[0.14,0.14,0.14]);
  }
  if(level>1) {
    for(const y of [h*0.55,h*0.86]) square('#6c5941',y,radius(y)+0.08,0.18);
    for(let s=0;s<4;s++) block(s,'#993e2a',0,h*0.51,radius(h*0.51)+0.08,0.35,0.69,0.05);
  }
  if(level>2) {
    for(let side=0;side<4;side++) {
      block(side,'#baa475',0,h*0.51,radius(h*0.51)+0.12,0.075,0.69,0.04);
      for(const x of [-0.74,0.74]) block(side,'#968569',x*base,0.75,base,0.28,1.46,0.27);
    }
  }
  const tower=new THREE.Group(), weapon=crew.mesh();
  weapon.name='weapon';
  tower.add(m.mesh(),weapon);
  tower.userData.sharedModel=true;
  tower.userData.muzzle=type===2 ? [0,h+0.95,1.48] : [0.30,h+0.49,crown+0.33];
  return tower;
}

export function towerModel(type=0,level=1) {
  const key=type+'/'+level;
  if(!cache.has(key)) cache.set(key,buildTower(type,level));
  return cache.get(key).clone(true);
}

const enemyCache = new Map();
function soldier(m,y,guard,mounted) {
  const coat=guard?'#394f56':'#606c4d', black='#373a34';
  m.taper(coat,[0,y+0.63,0],[0.17,0.37,0.13],0.88,6);
  m.taper('#8a7960',[0,y+0.54,0],[0.168,0.054,0.13],1,6);
  m.rod('#b4a180',[-0.125,y+0.78,0.068],[0.096,y+0.55,0.102],0.027);
  m.oval('#c59b73',[0,y+0.89,0.022],[0.116,0.141,0.108]);
  m.taper(black,[0,y+1.02,0],[0.129,0.13,0.129],1.04,8);
  m.box(black,[0,y+0.966,0.078],[0.214,0.03,0.15]);
  m.box('#a98248',[0,y+1.012,0.12],[0.032,0.043,0.015]);
  for(const s of [-1,1]){
    const hand=[s*0.12,y+0.59,0.17];
    m.rod(coat,[s*0.14,y+0.77,0],[s*0.2,y+0.62,0.045],0.07);
    m.rod(coat,[s*0.2,y+0.62,0.045],hand,0.058);
    m.oval('#be936f',hand,[0.06,0.05,0.045]);
    if(mounted) m.rod(black,[s*0.11,y+0.49,0],[s*0.23,y+0.14,0.08],0.079);
  }
  m.rod(timber,[0.16,y+0.4,0.10],[-0.11,y+0.80,0.23],0.043);
  m.rod(iron,[-0.11,y+0.80,0.23],[-0.34,y+1.13,0.34],0.022);
}
function buildEnemy(kind) {
  const root=new THREE.Group(), m=batch(), horse=kind==='cavalry';
  if(horse) {
    m.oval('#76503a',[0,0.72,0],[0.29,0.355,0.67]);
    m.rod('#77503a',[0,0.74,0.32],[0,1.08,0.53],0.17);
    m.oval('#855d42',[0,1.09,0.64],[0.13,0.18,0.235]);
    for(const x of [-0.08,0.08]) m.taper('#553e2d',[x,1.26,0.57],[0.055,0.17,0.06],0.15,5);
    m.rod('#453b30',[0,0.80,-0.4],[0,0.40,-0.66],0.095);
    m.oval('#5e4534',[0,0.94,-0.045],[0.26,0.17,0.29]);
  }
  soldier(m,horse?0.61:0.035,kind==='guard',horse);
  root.add(m.mesh());
  for(let i=0;i<(horse?4:2);i++) {
    const leg=batch();
    leg.rod(horse?'#73513b':'#5b5e52',[0,0,0],[0,-0.24,0.019],horse?0.079:0.08);
    leg.rod(horse?'#584334':'#363b35',[0,-0.21,0.019],[0,horse?-0.55:-0.43,0],0.061);
    leg.box('#39382f',[0,horse?-0.55:-0.44,0.035],[0.114,0.081,0.16]);
    const mesh=leg.mesh();
    mesh.position.set((i%2?1:-1)*(horse?0.17:0.084),horse?0.61:0.50,horse?(i<2?0.32:-0.34):0);
    root.add(mesh);
  }
  root.userData.horse=horse;
  root.userData.sharedModel=true;
  return root;
}
export function enemyModel(kind='infantry') {
  if(!enemyCache.has(kind)) enemyCache.set(kind,buildEnemy(kind));
  return enemyCache.get(kind).clone(true);
}
export function animateEnemy(model,phase) {
  const horse=model.userData.horse;
  for(let i=1;i<model.children.length;i++) {
    const offset=horse?[0,1.1,3.0,4.1][i-1]:(i-1)*Math.PI;
    model.children[i].rotation.x=Math.sin(phase+offset)*(horse?0.58:0.42);
  }
  model.children[0].position.y=Math.abs(Math.sin(phase))*(horse?0.055:0.023);
}
