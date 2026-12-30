import * as T from 'three'

export const PI=Math.PI, TAU=2*PI
export const V=(...args)=>new T.Vector3(...args)
export const clamp=x=>Math.min(1,Math.max(0,x))
export const mix=(a,b,u)=>a+(b-a)*u
export function smooth(a,b,x) {
  const t=clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}
export function random(seed) {
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
export function mesh(parent,geometry,material,x=0,y=0,z=0){
  const obj=new T.Mesh(geometry,material)
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}
export function group(parent,x=0,y=0,z=0){
  const obj=new T.Group()
  parent.add(obj)
  obj.position.set(x,y,z)
  return obj
}
export const sphere=new T.SphereGeometry(1,48,32)
export const smallSphere=new T.SphereGeometry(1,16,10)
export function oval(parent,mat,coords,scale,geometry=sphere){
  const obj=mesh(parent,geometry,mat,...coords)
  obj.scale.set(...scale)
  return obj
}
export function lathe(parent,mat,profile,coords){
  // Axial silhouettes are sampled as smooth curves through measured radii.
  const curve=new T.CatmullRomCurve3(profile.map(([x,r])=>V(r,x,0)))
  const geo=new T.LatheGeometry(curve.getPoints(80).map(p=>new T.Vector2(Math.max(0,p.x),p.y)),64)
  geo.rotateZ(-PI/2)
  return mesh(parent,geo,mat,...coords)
}
export function branch(parent,mat,points,radii,segments=12) {
  const path=new T.CatmullRomCurve3(points.map(p=>V(...p)))
  const n=(points.length-1)*4
  const geo=new T.TubeGeometry(path,n,1,segments,false)
  const pos=geo.attributes.position
  for(let i=0;i<=n;i++){
    const center=path.getPointAt(i/n)
    const t=path.getUtoTmapping(i/n)*(radii.length-1)
    const k=Math.min(Math.floor(t),radii.length-2)
    const r=mix(radii[k],radii[k+1],t-k)
    for(let j=0;j<=segments;j++){
      const index=i*(segments+1)+j
      const p=V().fromBufferAttribute(pos,index).sub(center).multiplyScalar(r).add(center)
      pos.setXYZ(index,p.x,p.y,p.z)
    }
  }
  geo.computeVertexNormals()
  return mesh(parent,geo,mat)
}

export const noise=`
float hash12(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise2(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),
    mix(hash12(i+vec2(0,1)),hash12(i+1.),f.x),f.y);
}
float fbm(vec2 p) {
  mat2 r=mat2(1.61,1.21,-1.21,1.61);
  float a=0.,w=.52;
  for(int i=0;i<5;i++){
    a+=w*noise2(p);
    p=r*p+17.73;
    w*=.5;
  }
  return a;
}
float hash31(vec3 p){
  p=fract(p*.1031);
  p+=dot(p,p.zyx+31.32);
  return fract((p.x+p.y)*p.z);
}
float noise3(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(mix(hash31(i),hash31(i+vec3(1,0,0)),f.x),
    mix(hash31(i+vec3(0,1,0)),hash31(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash31(i+vec3(0,0,1)),hash31(i+vec3(1,0,1)),f.x),
    mix(hash31(i+vec3(0,1,1)),hash31(i+1.),f.x),f.y),f.z);
}
float fb3(vec3 p) {
  float a=0.,w=.52;
  for(int i=0;i<5;i++){a+=w*noise3(p);p=p*2.06+8.2; w*=.5;}
  return a;
}
float sat(float x){return clamp(x,0.,1.);}
float power(float x,float y){return pow(max(x,0.),y);}
`
export const common={
  time:{value:0}, aspect:{value:1}, pixelScale:{value:1}, progress:{value:0}, motion:{value:1}
}
export const varyings=`
varying vec2 st;
varying vec3 world, norm, local;
uniform float time,aspect,pixelScale,progress,motion;
`
export const vertex=varyings+`
void main(){
  st=uv;local=position;
  world=(modelMatrix*vec4(position,1.)).xyz;
  norm=(vec4(normalMatrix*normal,0.)*viewMatrix).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
export function shader(body,uniforms={},props={}) {
  return new T.ShaderMaterial({
    uniforms:{...common,...uniforms},vertexShader:vertex,fragmentShader:varyings+noise+body,...props
  })
}
export const quad=new T.PlaneGeometry(2,2)
export function sky(scene,source,uniforms={}){
  const m=shader(source,uniforms,{depthTest:false,depthWrite:false,vertexShader:varyings+`
    void main(){ st=uv; gl_Position=vec4(position.xy,1.,1.); }
  `})
  const object=mesh(scene,quad,m)
  object.frustumCulled=false
  object.renderOrder=-100
  return object
}
export function setup(fov=35,near=.01,far=2000) {
  const camera=new T.PerspectiveCamera(fov,1,near,far)
  const scene=new T.Scene()
  const view={scene,camera,focus:0,aperture:0}
  return view
}
export function aim(view,eye,look,aperture=0){
  const {camera}=view
  camera.position.copy(eye)
  camera.lookAt(look)
  camera.aspect=common.aspect.value
  camera.updateProjectionMatrix()
  view.focus=eye.distanceTo(look)
  view.aperture=aperture
}
export function points(parent,positions,attributes,vert,frag,uniforms={},opts={}){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  for(const [name,[array,size]] of Object.entries(attributes))
    geo.setAttribute(name,new T.Float32BufferAttribute(array,size))
  const mat=shader(frag,uniforms,{
    vertexShader:varyings+noise+vert,blending:T.AdditiveBlending,transparent:true,depthWrite:false,...opts
  })
  const obj=new T.Points(geo,mat)
  obj.frustumCulled=false
  parent.add(obj)
  return obj
}
