import * as T from 'three'
import {V,PI,TAU,random,shader,varyings} from './core.js'

// Procedurally draw one conifer bough, including secondary shoots and needles.
// Both crossed cards in each branch use the same texture coordinates.
function spruceTexture(){
  const c=document.createElement('canvas')
  c.width=512
  c.height=384
  const ctx=c.getContext('2d')
  const rand=random(981)
  function line(x,y,u,v,width,value){
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.lineTo(u,v)
    ctx.lineWidth=width
    ctx.strokeStyle='rgb('+value+','+value+','+value+')'
    ctx.stroke()
  }
  function twig(x,y,angle,length,level,light){
    const dx=Math.cos(angle)*length,dy=Math.sin(angle)*length
    line(x,y,x+dx,y+dy,level===0?1.7:level*2.7,light*.65)
    const n=level===2?31:level===1?10:17
    for(let i=0;i<n;i++){
      const side=i%2===0?-1:1
      const t=(i+rand())/n
      const a=angle+side*(.57+.45*rand())
      const l=(.94-.7*t)*length*(.31+.2*rand())
      const v=light*(.74+.48*rand())
      if(level>0)twig(x+t*dx,y+t*dy,a,l,level-1,v)
      else{
        const extent=3+rand()*9
        line(x+t*dx,y+t*dy,x+t*dx+Math.cos(a)*extent,y+t*dy+Math.sin(a)*extent,1.9,v)
      }
    }
  }
  twig(10,192,0,486,2,172)
  const texture=new T.CanvasTexture(c)
  texture.anisotropy=4
  return texture
}

export function spruces(scene,trees,shade,uniforms){
  const pos=[],uv=[],attr=[],ids=[],rand=random(410)
  function card(base,tip,lateral,light){
    const n=pos.length/3
    for(const [t,w] of [[0,-1],[0,1],[.55,-1],[.55,1],[1,-1],[1,1]]){
      const p=base.clone().lerp(tip,t).addScaledVector(lateral,w)
      p.y-=Math.sin(t*PI)*.024
      pos.push(...p.toArray())
      uv.push(t,w*.5+.5)
      attr.push(light)
    }
    for(let i=0;i<4;i+=2)ids.push(n+i,n+i+1,n+i+2,n+i+1,n+i+3,n+i+2)
  }
  for(let level=0;level<25;level++){
    const f=level/25
    const fan=8-Math.floor(f*4)
    for(let j=0;j<fan;j++){
      const a=(j+rand()*.65)/fan*TAU+level*.93
      const length=(1-f*.91)*(.149+rand()*.097)
      const base=V(0,.176+f*.79+rand()*.024,0)
      const tip=V(Math.cos(a)*length,base.y+.038-(.35+rand()*.31)*length,Math.sin(a)*length)
      const side=V(-Math.sin(a),0,Math.cos(a)).multiplyScalar(length*.37)
      const light=.56+rand()*.54+f*.28
      card(base,tip,side,light)
      card(base,tip,V(0,length*.34,0),light*.91)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setIndex(ids)
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('lightness',new T.Float32BufferAttribute(attr,1))
  const map=spruceTexture()
  const mat=shader(shade+`
    varying float luma;
    uniform sampler2D sprig;
    void main(){
      vec4 tex=texture2D(sprig,st);
      if(tex.a<.32)discard;
      vec3 color=mix(vec3(.016,.052,.044),vec3(.23,.365,.122),luma*tex.r);
      float sun=sunlight(world,.016);
      color*=.31+sun*vec3(1.35,1.06,.48);
      color+=vec3(.21,.132,.029)*pow(st.x,3.)*luma*sun;
      gl_FragColor=vec4(haze(color),1.);
    }`,{sprig:{value:map},...uniforms},{
      side:T.DoubleSide,vertexShader:varyings+`
      attribute float lightness;
      varying float luma;
      void main(){
        st=uv;
        luma=lightness*(.53+.47*uv.x);
        world=(instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`
    })
  const batch=new T.InstancedMesh(geo,mat,trees.length)
  const dummy=new T.Object3D()
  trees.forEach(([x,z,h],i)=>{
    dummy.position.set(x,0,z)
    dummy.rotation.y=rand()*TAU
    dummy.scale.set(h*(.84+rand()*.42),h,h)
    dummy.updateMatrix()
    batch.setMatrixAt(i,dummy.matrix)
  })
  scene.add(batch)
  batch.userData.depth=new T.MeshDepthMaterial({map,alphaTest:.32,side:T.DoubleSide})
  return batch
}

// Architecture and foliage are static. A single high-resolution light pass
// can be reused as the visitor zooms, with no jitter or shadow-map crawl.
export function lightRig(view){
  const camera=new T.OrthographicCamera(-16,16,16,-16,.1,85)
  camera.position.set(24,22,12)
  camera.lookAt(0,0,0)
  camera.updateMatrixWorld()
  const matrix=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
  const size=2048
  const target=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size)})
  const opaque=new T.MeshDepthMaterial({side:T.DoubleSide})
  const depthPass=new T.Scene()
  view.prepare=renderer=>{
    for(const obj of view.scene.children){
      if(!obj.isMesh||obj.userData.noDepthPass||obj.material.transparent||obj.renderOrder<0)continue
      const copy=obj.clone()
      copy.material=obj.userData.depth||opaque
      depthPass.add(copy)
    }
    renderer.setRenderTarget(target)
    renderer.render(depthPass,camera)
    depthPass.clear()
    view.prepare=null
  }
  return {sunMatrix:{value:matrix},shadowTex:{value:target.depthTexture}}
}
export const shadowCode=`
uniform mat4 sunMatrix;
uniform sampler2D shadowTex;
float sunlight(vec3 p,float bias){
  vec3 uvw=(sunMatrix*vec4(p,1.)).xyz*.5+.5;
  float border=max(abs(uvw.x-.5),abs(uvw.y-.5));
  if(border>.499)return .64;
  float value=0.;
  vec2 stepper=vec2(1.,0.);
  for(int j=0;j<12;j++){
    stepper=mat2(-.737,.676,-.676,-.737)*stepper;
    float z=texture2D(shadowTex,uvw.xy+stepper*(.00036+.000122*float(j))).x;
    value+=step(uvw.z-bias/85.,z);
  }
  return mix(value/12.,.64,smoothstep(.417,.495,border));
}
`

export function undergrowth(scene,shrubs,shade,uniforms){
  const rand=random(1343)
  const centers=[],params=[]
  // Radial leaf clusters, with different size, pitch, and color for each leaf.
  for(const [x,y,z,r] of shrubs){
    const count=Math.floor(245*r*r+44)
    for(let i=0;i<count;i++){
      const a=i*2.399963, w=rand()*.57+.37
      const elevation=rand()*1.72-.16
      const size=r*(.84+rand()*.26)
      centers.push(x+Math.cos(a)*size*Math.cos(elevation),y+.77*size*Math.sin(elevation),z+Math.sin(a)*size*Math.cos(elevation))
      params.push(a,.064+.104*w,elevation,w)
    }
  }
  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([
    0,0,0, .4,0,-.25, .54,.12,0, .4,0,.25, 1,0,0
  ],3))
  geo.setIndex([0,2,1,0,3,2,1,2,4,2,3,4])
  geo.setAttribute('pivot',new T.InstancedBufferAttribute(new Float32Array(centers),3))
  geo.setAttribute('angles',new T.InstancedBufferAttribute(new Float32Array(params),4))
  geo.instanceCount=params.length/4
  const leaves=new T.Mesh(geo,shader(shade+`
    varying vec2 hue;
    void main(){
      float sun=sunlight(world,.055);
      vec3 base=mix(vec3(.021,.065,.037),vec3(.21,.41,.094),hue.x);
      float vein=1.-smoothstep(.013,.032,abs(local.z));
      vec3 c=base*(.64+.81*sun)*(.71+.31*local.x+.12*vein)*(.35+.61*hue.y);
      c+=vec3(.061,.076,.022)*sun*smoothstep(-.02,.16,local.z);
      gl_FragColor=vec4(haze(c),1.);
    }`,uniforms,{side:T.DoubleSide,vertexShader:varyings+`
      attribute vec3 pivot;
      attribute vec4 angles;
      varying vec2 hue;
      void main(){
        float a=angles.x,t=angles.z;
        local=position;
        vec3 axis=vec3(cos(a),0.,sin(a));
        vec3 up=vec3(0.,1.,0.);
        vec3 p=axis*cos(t)*position.x+up*(position.y+.54*sin(t)*position.x)+vec3(-axis.z,0.,axis.x)*position.z;
        world=pivot+p*angles.y;
        hue=vec2(angles.w,.62+.38*sin(t));
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`}))
  leaves.frustumCulled=false
  leaves.userData.noDepthPass=true
  scene.add(leaves)
}

export function verge(scene,shade,uniforms){
  const rand=random(892)
  const centers=[],params=[]
  for(let i=0;i<76000;i++){
    const patch=i>=50000
    const x=patch?-1.6+5*(rand()-.5):18*rand()-9
    const z=patch?8.65+4*(rand()-.5):rand()*12+3.45
    if(z<4.2&&Math.abs(x)<4.51)continue
    const pathX=z<5.36?.1:1.22*Math.sin((Math.round((z-5.8)/1.067)*1.067+.8)*.51)
    const lane=Math.abs(pathX-x)
    if(lane<.89&&(z<5.36||Math.abs((z-5.8)/1.067-Math.round((z-5.8)/1.067))<.34))continue
    const height=(rand()*.122+.06)*(patch?.68:1)
    centers.push(x,.0,z)
    params.push(height,rand()*TAU,rand(),rand())
  }
  const geo=new T.InstancedBufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([-.054,0,0,.054,0,0,-.041,.53,0,.041,.53,0,0,1,0],3))
  geo.setIndex([0,1,2,1,3,2,2,3,4])
  geo.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(centers),3))
  geo.setAttribute('size',new T.InstancedBufferAttribute(new Float32Array(params),4))
  geo.instanceCount=params.length/4
  const field=new T.Mesh(geo,shader(shade+`
    varying float tone;
    void main(){
      float sun=sunlight(world,.036);
      vec3 c=mix(vec3(.059,.14,.032),vec3(.415,.52,.067),tone);
      c*=.53+.63*local.y;
      c*=mix(vec3(.33,.51,.47),vec3(1.,.98,.61),sun);
      gl_FragColor=vec4(haze(c),1.);
    }`,uniforms,{side:T.DoubleSide,vertexShader:varyings+`
      attribute vec3 root;
      attribute vec4 size;
      varying float tone;
      void main(){
        local=position;
        float a=size.y;
        vec3 p=vec3(position.x,position.y,0.);
        p.x+=position.y*position.y*(.19*sin(time*1.6+root.x+root.z)+.55*cos(a));
        p.z+=position.y*position.y*.57*sin(a);
        world=root+p*size.x;
        tone=.29+.42*size.w+.31*position.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`}))
  field.frustumCulled=false
  field.userData.noDepthPass=true
  scene.add(field)
  return field
}
