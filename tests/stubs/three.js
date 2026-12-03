// Minimal stand-in for three.js, only for the smoke test (real three is used in the actual build).
class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;} clone(){return new V3(this.x,this.y,this.z);}
  sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this;} lerp(v,a){this.x+=(v.x-this.x)*a;this.y+=(v.y-this.y)*a;this.z+=(v.z-this.z)*a;return this;}
  project(){return this;} unproject(){this.y=-1;return this;} setScalar(s){this.x=this.y=this.z=s;return this;} }
class Col { constructor(){this.r=this.g=this.b=0;} set(){return this;} copy(){return this;} lerp(){return this;} offsetHSL(){return this;} setHex(){return this;} }
class Obj { constructor(){ this.position=new V3(); this.rotation={x:0,y:0,z:0}; this.scale=new V3(1,1,1); this.children=[]; this.visible=true; this.material=null; this.count=0;
  this.instanceMatrix={needsUpdate:false}; this.instanceColor={needsUpdate:false}; this.intensity=1; this.fov=50; this.aspect=1; }
  add(...c){this.children.push(...c);} setMatrixAt(){} setColorAt(){} lookAt(){} clone(){return new Obj();} updateProjectionMatrix(){} }
const noop = class { constructor(){} rotateX(){} dispose(){} };
export const Vector3 = V3, Color = Col, Group = Obj, Mesh = Obj, Sprite = Obj, InstancedMesh = Obj, HemisphereLight = Obj, DirectionalLight = Obj, PerspectiveCamera = Obj;
export class Scene extends Obj { constructor(){super(); this.background=new Col(); this.fog={near:1,far:2,color:new Col()};} }
export class Matrix4 { compose(){return this;} } export class Quaternion { setFromAxisAngle(){return this;} }
export class Shape { moveTo(){} lineTo(){} constructor(){this.holes=[];} } export class Path { moveTo(){} lineTo(){} }
export class MeshArr {}
export const BoxGeometry = noop, PlaneGeometry = noop, CylinderGeometry = noop, ConeGeometry = noop, SphereGeometry = noop, RingGeometry = noop, ShapeGeometry = noop, IcosahedronGeometry = noop;
export class MeshLambertMaterial { constructor(o){this.color=o?.color;} } export class MeshBasicMaterial { constructor(o){Object.assign(this,o); this.color=new Col();} }
export class SpriteMaterial { constructor(o){Object.assign(this,o);} } export class CanvasTexture { dispose(){} }
export const DoubleSide = 2;
export class Fog { constructor(){this.near=1;this.far=2;this.color=new Col();} }
export class WebGLRenderer { constructor(){ this.domElement=document.createElement('canvas'); } setPixelRatio(){} setSize(){} render(){ window.__frames=(window.__frames||0)+1; } }
