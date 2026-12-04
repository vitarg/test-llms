import * as THREE from 'three';

export function createRenderer(options) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: !!options.alpha, depth: true, ...options });
  if (context) return new THREE.WebGLRenderer({ ...options, canvas, context });
  return new SoftwareRenderer(canvas);
}

const gamma = Array.from({length:4097}, (_,i) => Math.round(255*THREE.ColorManagement.fromWorkingColorSpace(new THREE.Color(i/4096,0,0),THREE.SRGBColorSpace).r));
const byte = v => gamma[Math.max(0,Math.min(4096,Math.round(v*4096)))];
const pack = (r,g,b) => (255<<24)|(byte(b)<<16)|(byte(g)<<8)|byte(r);
const sun = new THREE.Vector3(-32,52,22).normalize();

export class SoftwareRenderer {
  constructor(canvas) {
    this.domElement=canvas;
    this.context=canvas.getContext('2d');
    this.shadowMap={};
    this.staticRoots=new Set();
    this.instance=new THREE.Matrix4();
    this.model=new THREE.Matrix4();
    this.projection=new THREE.Matrix4();
    this.tint=new THREE.Color();
  }
  setPixelRatio() {}
  setClearColor() {}
  forceContextLoss() {}
  dispose() {
    this.staticRoots.clear();
    this.image=this.baseColor=this.baseDepth=this.depth=this.pixels=null;
  }
  setSize(width,height) {
    const canvas=this.domElement;
    canvas.width=this.width=width;
    canvas.height=this.height=height;
    this.image=this.context.createImageData(width,height);
    this.pixels=new Uint32Array(this.image.data.buffer);
    this.depth=new Float32Array(width*height);
    this.viewKey='';
  }
  cacheTerrain(scene,height) {
    this.staticRoots=new Set(scene.children);
    this.ground=height;
  }
  render(scene,camera) {
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const key=this.projection.elements.join(',');
    this.fog=scene.fog;
    if (!this.baseColor || this.viewKey!==key) {
      this.viewKey=key;
      this.depth.fill(Infinity);
      const bg=scene.background;
      this.pixels.fill(bg?.isColor ? pack(bg.r,bg.g,bg.b) : 0);
      for (const root of this.staticRoots) this.drawRoot(root,false);
      if (this.staticRoots.size) {
        this.shadowMask=new Uint8Array(this.pixels.length);
        for (const root of this.staticRoots) this.drawRoot(root,true);
        this.shadowMask=null;
      }
      this.baseColor=this.pixels.slice();
      this.baseDepth=this.depth.slice();
      this.frameKey=null;
    }
    const dynamic=scene.children.filter(n=>!this.staticRoots.has(n));
    const signature=[];
    for (const root of dynamic) root.traverseVisible(n=>{
      if (n.geometry) signature.push(n.id,n.material.opacity,...n.matrixWorld.elements);
    });
    const frameKey=signature.join(',');
    if (frameKey===this.frameKey) return;
    this.frameKey=frameKey;
    this.pixels.set(this.baseColor);this.depth.set(this.baseDepth);
    for (const root of dynamic) this.drawRoot(root,false);
    this.context.putImageData(this.image,0,0);
  }
  drawRoot(root,shadow) {
    root.traverseVisible(node=>{
      if ((!node.isMesh && !node.isLineSegments) || (shadow && !node.castShadow)) return;
      for(let j=0;j<(node.isInstancedMesh?node.count:1);j++){
        this.model.copy(node.matrixWorld);
        this.tint.copy(node.material.color);
        if(node.isInstancedMesh){
          node.getMatrixAt(j,this.instance);this.model.multiply(this.instance);
          if(node.instanceColor) this.tint.multiply(new THREE.Color().fromBufferAttribute(node.instanceColor,j));
        }
        this.drawGeometry(node,shadow);
      }
    });
  }
  drawGeometry(node,shadow) {
    const g=node.geometry, p=g.attributes.position, vc=g.attributes.color;
    const mat=node.material, e=this.model.elements, v=this.projection.elements;
    // Keep world positions alongside screen coordinates for geometric face normals.
    if(!this.vertices || this.vertices.length<p.count*6) this.vertices=new Float64Array(p.count*6);
    const pts=this.vertices, w=this.width, h=this.height;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=i*6;
      let a=e[0]*x+e[4]*y+e[8]*z+e[12], b=e[1]*x+e[5]*y+e[9]*z+e[13], c=e[2]*x+e[6]*y+e[10]*z+e[14];
      if(shadow){
        const height=Math.max(0,b-this.ground(a,c));
        a-=sun.x/sun.y*height;c-=sun.z/sun.y*height;b=this.ground(a,c)+.09;
      }
      pts[k]=a;pts[k+1]=b;pts[k+2]=c;
      pts[k+3]=(1+v[0]*a+v[4]*b+v[8]*c+v[12])*w/2;
      pts[k+4]=(1-v[1]*a-v[5]*b-v[9]*c-v[13])*h/2;
      pts[k+5]=v[2]*a+v[6]*b+v[10]*c+v[14];
    }
    const indices=g.index?.array, count=indices?.length??p.count;
    if(node.isLineSegments){
      for(let i=0;i<count;i+=2){
        const a=(indices?.[i]??i)*6,b=(indices?.[i+1]??i+1)*6;
        const dx=pts[b+3]-pts[a+3],dy=pts[b+4]-pts[a+4],steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)));
        for(let j=0;j<=steps;j++){
          const t=j/steps,x=Math.floor(pts[a+3]+dx*t),y=Math.floor(pts[a+4]+dy*t),k=y*w+x;
          if(x>=0&&x<w&&y>=0&&y<h&&pts[a+5]+(pts[b+5]-pts[a+5])*t<=this.depth[k]+.002)
            this.pixels[k]=pack(this.tint.r,this.tint.g,this.tint.b);
        }
      }
      return;
    }
    for(let i=0;i<count;i+=3){
      const n=indices?.[i]??i, a=n*6,b=(indices?.[i+1]??i+1)*6,c=(indices?.[i+2]??i+2)*6;
      const x=pts[a+3],y=pts[a+4],bx=pts[b+3]-x,by=pts[b+4]-y,cx=pts[c+3]-x,cy=pts[c+4]-y;
      const area=bx*cy-cx*by;
      if(Math.abs(area)<.002 || (!shadow&&area>=0&&mat.side===THREE.FrontSide)) continue;
      const left=Math.max(0,Math.ceil(x+Math.min(0,bx,cx)-.5)), right=Math.min(w-1,Math.floor(x+Math.max(0,bx,cx)-.5));
      const top=Math.max(0,Math.ceil(y+Math.min(0,by,cy)-.5)), bottom=Math.min(h-1,Math.floor(y+Math.max(0,by,cy)-.5));
      if(left>right || top>bottom) continue;
      let color=0;
      if(!shadow){
        const abx=pts[b]-pts[a],aby=pts[b+1]-pts[a+1],abz=pts[b+2]-pts[a+2],acx=pts[c]-pts[a],acy=pts[c+1]-pts[a+1],acz=pts[c+2]-pts[a+2];
        const nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx;
        const length=(Math.hypot(nx,ny,nz)||1)*(area>0?-1:1);
        const lambert=Math.max(0,(nx*sun.x+ny*sun.y+nz*sun.z)/length);
        const light=mat.isMeshBasicMaterial?1:.42+.16*(1+ny/length)+.68*lambert;
        const scale=mat.vertexColors&&vc;
        let r=this.tint.r*(scale?vc.getX(n):1)*light,gc=this.tint.g*(scale?vc.getY(n):1)*light,bv=this.tint.b*(scale?vc.getZ(n):1)*light;
        if(this.fog){
          const distance=(pts[a+5]+1)*130,t=1-Math.exp(-Math.pow(distance*this.fog.density,2));
          r+=(this.fog.color.r-r)*t;gc+=(this.fog.color.g-gc)*t;bv+=(this.fog.color.b-bv)*t;
        }
        color=pack(r,gc,bv);
      }
      const z=pts[a+5],bz=pts[b+5]-z,cz=pts[c+5]-z;
      for(let py=top;py<=bottom;py++){
        const dy=py+.5-y;
        let u=((left+.5-x)*cy-dy*cx)/area,t=(bx*dy-by*(left+.5-x))/area;
        for(let px=left,k=py*w+left;px<=right;px++,k++,u+=cy/area,t-=by/area){
          if(u<-.00001||t<-.00001||u+t>1.00001) continue;
          const depth=z+u*bz+t*cz;
          if(depth>this.depth[k]+(shadow?.003:.000001)) continue;
          if(shadow){
            if(this.shadowMask[k])continue;
            this.shadowMask[k]=1;
            const prev=this.pixels[k];
            this.pixels[k]=(255<<24)|(((prev>>>16&255)*.83)<<16)|(((prev>>>8&255)*.80)<<8)|((prev&255)*.77);
          }else if(mat.opacity<1){
            const alpha=mat.opacity,old=this.pixels[k],inv=1-alpha;
            this.pixels[k]=(255<<24)|(((color>>>16&255)*alpha+(old>>>16&255)*inv)<<16)|(((color>>>8&255)*alpha+(old>>>8&255)*inv)<<8)|((color&255)*alpha+(old&255)*inv);
          }else{
            this.pixels[k]=color;this.depth[k]=depth;
          }
        }
      }
    }
  }
}
