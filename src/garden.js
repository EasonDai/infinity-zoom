import * as T from 'three'
import {V,TAU,PI,common,mix,clamp,smooth,random,mesh,oval,group,setup,aim,sky,points,shader,varyings,smallSphere} from './core.js'
import {ant} from './ant.js'

const background=`
uniform vec2 drift;
uniform float farView;
void main(){
  vec2 p=(st-.5)*vec2(aspect,1.)+drift;
  vec2 s=p+vec2(.18,.05);
  float n=fbm(s*3.+vec2(.1,sin(time*.09)*.015));
  vec3 base=mix(vec3(.008,.049,.063),vec3(.125,.295,.154),smoothstep(.15,.78,n+p.y*.56));
  float pool=exp(-dot(s*vec2(.98,1.85)-vec2(.44,.29),s*vec2(.98,1.85)-vec2(.44,.29))*1.68);
  base+=pool*mix(vec3(.18,.26,.085),vec3(.42,.42,.20),n);
  float sun=length(p-vec2(.41,.42));
  base+=vec3(.76,.57,.26)*exp(-sun*4.3);
  base+=vec3(.207,.237,.075)*power(sat(.62+.48*p.y-.05*p.x),2.)*n;
  base+=vec3(.86,.61,.27)*exp(-sun*12.7);
  float shafts=noise2(vec2((p.x-.43)*11./max(.3,.99-p.y),.1));
  base+=vec3(.12,.096,.042)*shafts*exp(-sun*2.);
  base=mix(base,vec3(.84,.86,.69)+vec3(.18,.044,-.02)*p.x,farView);
  gl_FragColor=vec4(base,1.-smoothstep(.15,.64,progress));
}`
function bokeh(parent,rand) {
  const a=[],b=[]
  for(let i=0;i<105;i++){
    const x=(rand()-.5)*2.6,y=rand()*1.15-.53
    a.push(x,y,0)
    b.push(rand(),rand(),rand())
  }
  return points(parent,a,{seed:[b,3]},`
    attribute vec3 seed;
    varying vec3 data;
    void main(){
      data=seed;
      vec2 p=position.xy+vec2(.01*sin(time*.24+seed.z*11.),.012*cos(time*.26+seed.x*30.));
      p-=cameraPosition.xy*.012*seed.x;
      gl_Position=vec4(2.*p/vec2(aspect,1.),.99999,1.);
      gl_PointSize=pixelScale*(.045+.25*seed.x*seed.x);
    }`,`
    varying vec3 data;
    void main(){
      float d=length(gl_PointCoord-.5)*2.;
      float m=1.-smoothstep(.26+data.z*.6,1.,d);
      float lum=(.063+.325*data.y*data.y)*smoothstep(-.5,.42,gl_FragCoord.y/pixelScale-.4);
      gl_FragColor=vec4(vec3(1.,.94,.53),m*lum*(1.-smoothstep(.15,.96,progress)));
    }`)
}
function pollen(parent,rand){
  const pos=[],seed=[]
  for(let i=0;i<265;i++){
    pos.push((rand()-.5)*17,rand()*6-.85,(rand()-.6)*10)
    seed.push(rand(),rand(),rand())
  }
  points(parent,pos,{seed:[seed,3]},`
    attribute vec3 seed;
    varying float strength;
    void main() {
      vec3 p=position;
      p.x+=sin(time*.33+seed.x*16.)*.37;
      p.y+=.28*cos(time*.4+seed.y*20.);
      vec4 v=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(pixelScale*(.009+.056*pow(seed.z,7.))/max(1.,-v.z),1.5,26.);
      strength=.13+.72*seed.y*(.55+.45*sin(time+seed.x*110.));
    }`,`
    varying float strength;
    void main(){
      float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(1.,.85,.49,(1.-smoothstep(.04,.92,r))*strength);
    }`)
}

const leafShader=`
uniform vec2 feet[6];
uniform vec3 drops[12];
void main(){
  vec2 p=local.xz;
  float strip=p.y-.01*pow(abs(p.x),1.8)+.02*noise2(p*3.);
  float striation=noise2(vec2(p.x*.7,strip*75.));
  float fibers=noise2(vec2(p.x*3.,strip*240.));
  float cell=noise2(p*158.);
  float grain=fbm(p*vec2(3.,17.));
  float band=.5+.5*sin(32.*strip+grain*1.8);
  float vein=pow(band,9.);
  float light=clamp(.34+.17*striation+.13*fibers+.13*vein+.59*grain+.15*cell-.19*strip,0.,1.2);
  float shadow=0.;
  for(int i=0;i<6;i++){
    vec2 a=(p-feet[i])*vec2(.65,1.);
    shadow+=.56*exp(-length(a)*17.);
  }
  for(int i=0;i<12;i++){
    vec3 d=drops[i];
    vec2 a=(p-d.xy)/d.z;
    shadow+=.57*exp(-1.3*dot(a+vec2(.3,-.18),a+vec2(.3,-.18)));
    light+=.37*exp(-6.*dot(a+vec2(.7,-.7),a+vec2(.7,-.7)));
  }
  shadow+=.55*exp(-dot(p*vec2(.7,1.38)+vec2(.4,-.1),p*vec2(.7,1.38)+vec2(.4,-.1)));
  vec3 col=mix(vec3(.026,.118,.051),vec3(.53,.73,.135),light*.92);
  col+=vec3(.15,.135,.02)*vein*grain;
  col+=vec3(.14,.2,.044)*smoothstep(.88,1.,abs(st.y*2.-1.));
  col*=1.-min(.84,shadow);
  col*=.65+.4*smoothstep(-3.,3.,p.x);
  col+=vec3(.48,.41,.14)*power(sat(-strip*.73),8.);
  if(!gl_FrontFacing)col*=.48;
  gl_FragColor=vec4(col,1.);
}`
const water=`
void main() {
  vec3 V=normalize(cameraPosition-world),N=normalize(norm),R=reflect(-V,N);
  float rim=power(1.-abs(dot(N,V)),2.);
  vec3 light=normalize(vec3(.65,.74,.19));
  float t=local.y+.07*sin(local.x*6.);
  vec3 col=mix(vec3(.77,.88,.29),vec3(.042,.19,.08),smoothstep(-.69,.2,t));
  col+=vec3(.42,.48,.25)*smoothstep(.2,.82,t);
  col+=vec3(.73,.63,.24)*power(dot(N,normalize(vec3(-.52,-.6,.56))),17.);
  col+=vec3(1.,.94,.74)*power(dot(R,light),38.)*1.6;
  col+=vec3(.82,.98,.98)*power(dot(R,normalize(vec3(-.64,.6,.21))),26.)*.75;
  col+=vec3(.78,.89,.65)*rim;
  col+=vec3(.31,.38,.19)*pow(max(0.,R.y),8.);
  float inset=dot(N,V);
  vec2 refractUV=vec2(R.x,R.y)*vec2(4.,2.);
  float reflected=fbm(refractUV*2.7+vec2(.082*time,0.));
  col*=.83+.34*reflected;
  col+=vec3(.39,.48,.23)*pow(sat(1.-abs(inset-.79)*14.),4.)*reflected;
  col+=vec3(.096,.14,.08)*sin(67.*R.y+reflected*4.)*smoothstep(.31,.86,-t);
  gl_FragColor=vec4(col,1.);
}`
function blade(parent,feet,rand){
  const drops=[[-2.37,.32,.194],[2.18,.24,.255],[2.64,.37,.086],[2.86,.20,.037],
    [-2.78,.57,.066],[1.08,1.4,.048],[-1.29,1.47,.065],[-3.27,.03,.135],
    [.07,-1.25,.057],[.84,-1.22,.083],[-2.16,.96,.057],[3.6,.18,.22]].map(a=>V(...a))
  const geo=new T.PlaneGeometry(1,1,170,22)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)*39-4
    const width=1.77*Math.sqrt(Math.max(0,1-Math.pow((x+4)/19.5,2)))
    const z=-2*pos.getY(i)*width
    pos.setXYZ(i,x,-.036*z*z-.0012*x*x*x,z)
  }
  geo.computeVertexNormals()
  mesh(parent,geo,shader(leafShader,{feet:{value:feet},drops:{value:drops}},{side:T.DoubleSide}))
  const glass=shader(water)
  for(const {x,y:z,z:r} of drops)
    oval(parent,glass,[x,r*.66-.036*z*z-.0012*x*x*x,z],[r,r*.94,r])
  for(let i=0;i<155;i++){
    const x=rand()*10-5,z=(rand()-.5)*3.22
    if(Math.abs(x)<1.9&&Math.abs(z)<1.05)continue
    const r=.005+.027*rand()**4
    oval(parent,glass,[x,r*.73-.036*z*z-.0012*x*x*x,z],[r,r,r],smallSphere)
  }
}
export function garden(){
  const view=setup(33,.003,11000), {scene}=view,rand=random(34)
  const drift={value:new T.Vector2()},farView={value:0}
  const backdrop=sky(scene,background,{drift,farView})
  const veil=backdrop.clone()
  veil.material=backdrop.material.clone()
  veil.material.uniforms=backdrop.material.uniforms
  veil.material.transparent=true
  veil.material.depthTest=true
  veil.material.vertexShader=veil.material.vertexShader.replace("position.xy,1.","position.xy,.985")
  veil.renderOrder=-5
  scene.add(veil)
  bokeh(scene,rand)
  const plant=group(scene)
  plant.rotation.z=.124
  const bug=ant(plant)
  blade(plant,bug.feet,rand)
  pollen(scene,rand)
  const meadow=makeMeadow(scene,rand)

  view.update=(p,t,mx,my)=>{
    const aspect=common.aspect.value
    const framing=Math.max(1,1.225/aspect)**(1.-smooth(.18,1.,p)*.78)
    const pull=Math.max(0,-p)
    const z=smooth(.07,.85,pull)
    const wide=smooth(.42,1.07,p)
    bug.animate(t,z)
    drift.value.set(mx*.022,my*.021)
    farView.value=wide
    meadow.visible=p>.14
    veil.visible=p>.14 && p<.65
    plant.rotation.z=.115+Math.sin(t*.52)*.005
    plant.position.y=Math.sin(t*.71)*.018
    const target=V(.14,.63,0)
    const gardenScale=Math.pow(12.8,clamp(p)**1.63)
    const distance=9.15*framing*gardenScale*Math.exp(3.14*Math.max(0,p-1))
    const pitch=.185+.048*my+.31*wide+.47*wide*wide
    const yaw=-.086+.097*mx+.17*wide
    const dir=V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
    target.y+=wide*.3+plant.position.y
    target.y+=Math.max(0,.96-aspect)*.51
    if(pull>0){
      const center=bug.portal.localToWorld(V(0,0,1))
      const normal=bug.portal.localToWorld(V(0,0,2)).sub(center).normalize()
      target.lerp(center,smooth(0,.44,pull))
      dir.lerp(normal,z).normalize()
    }
    const d=distance*Math.pow((.49*Math.max(1,.78/aspect))/distance,Math.pow(Math.min(1,pull),1.52))*Math.exp(-4.42*Math.max(0,pull-1))
    view.camera.near=Math.max(.001,d*.016)
    aim(view,target.clone().addScaledVector(dir,d),target,mix(1.8,.98,wide)*(1.-z*.87))
  }
  return view
}
function makeMeadow(scene,rand){
  const field=group(scene)
  const floor=mesh(field,new T.PlaneGeometry(28000,28000),shader(`
    void main(){
      gl_FragColor=vec4(mix(vec3(.015,.062,.025),vec3(.21,.30,.043),fbm(world.xz*.16)),1.);
    }`),0,-32,0)
  floor.rotation.x=-PI/2
  const stems=[],seeds=[]
  const bladeGeo=new T.PlaneGeometry(1,1,2,7)
  const geometry=new T.InstancedBufferGeometry().copy(bladeGeo)
  for(let i=0;i<9500;i++){
    const radius=6+Math.pow(rand(),.76)*145
    const a=rand()*TAU
    let x=Math.cos(a)*radius,z=Math.sin(a)*radius
    const height=(19+rand()*28)*Math.min(1,.43+radius*.025)
    stems.push(x,-34-rand()*4,z,height)
    seeds.push(rand()*TAU,.76+rand()*1.5,rand(),rand())
  }
  geometry.instanceCount=stems.length/4
  geometry.setAttribute('root',new T.InstancedBufferAttribute(new Float32Array(stems),4))
  geometry.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(seeds),4))
  const mat=shader(`
    varying vec3 rgb;
    void main(){
      float ridge=1.-smoothstep(.01,.08,abs(st.x-.5));
      float thin=.5+.5*sin(st.x*68.);
      vec3 col=rgb*(.88+.08*thin+.16*ridge);
      col+=vec3(.09,.091,.01)*smoothstep(.446,.5,abs(st.x-.5))*st.y;
      gl_FragColor=vec4(col,1.);
    }`,{},{side:T.DoubleSide,vertexShader:varyings+`
    attribute vec4 root,seed;
    varying vec3 rgb;
    void main(){
      st=uv;
      float h=uv.y;
      vec3 axis=vec3(cos(seed.x),0.,sin(seed.x));
      vec3 wind=vec3(.09+.08*sin(root.z*.11+time*1.2)+.04*cos(root.x*.19+time),0.,.03);
      vec3 tip=vec3(axis.z,0.,-axis.x);
      vec3 p=root.xyz+vec3(0.,root.w*h,0.);
      p+=h*h*root.w*(wind+tip*(seed.z-.52)*1.28);
      p.y-=pow(h,3.)*root.w*(.08+.5*abs(seed.z-.4));
      p+=axis*position.x*seed.y*(1.-h*h);
      p+=tip*abs(position.x)*seed.y*.26*(1.-h);
      vec3 hue=mix(vec3(.068,.255,.105),vec3(.68,.78,.19),seed.w);
      float sun=.59+.37*sin(root.x*.14+root.z*.13)+.21*sin(root.z*.38-root.x*.031);
      rgb=hue*(.25+.75*h)*(.54+.76*sun)*(.75+.26*abs(axis.x));
      rgb+=vec3(.24,.21,.06)*pow(h,5.)*seed.z;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`})
  mesh(field,geometry,mat).frustumCulled=false
  const flowers=[]
  for(let i=0;i<21;i++){
    const a=rand()*TAU,r=14+rand()*69
    const x=r*Math.cos(a),z=r*Math.sin(a)
    if(Math.abs(x)<11&&z>0)continue
    flowers.push([x,rand()*13+3,z,1.5+rand()*2.25])
  }
  flowers.push([-17,4,-7,3.6],[13,1,8,2.7],[19,4,13,2.24])
  const daisy=shader(`
    void main(){
      vec3 n=normalize(norm);
      float lit=dot(n,normalize(vec3(.6,.9,-.28)))*.28+.77;
      float line=.91+.09*sin(local.z*21.);
      vec3 col=mix(vec3(.96,.64,.12),vec3(1.,.985,.88),smoothstep(-1.,-.39,local.x));
      gl_FragColor=vec4(col*lit*line,1.);
    }`)
  const heart=shader(`void main(){
    float n=noise3(local*17.);
    gl_FragColor=vec4(vec3(1.,.63,.084)*(.7+.42*n+.24*normalize(norm).y),1.);
  }`)
  const stalk=shader(`void main(){gl_FragColor=vec4(vec3(.22,.43,.06)*(.7+.34*norm.x),1.);}`)
  for(const [x,y,z,r] of flowers) {
    const bloom=group(field,x,y,z)
    branchStem(bloom,y,stalk)
    bloom.rotation.z=rand()*.6-.3
    bloom.rotation.x=.1+rand()*.66
    oval(bloom,heart,[0,.15,0],[r*.38,r*.19,r*.38],smallSphere)
    for(let i=0;i<17;i++){
      const a=i/17*TAU
      const petal=oval(bloom,daisy,[Math.cos(a)*r*.64,rand()*.4,Math.sin(a)*r*.64],
        [r*(.33+rand()*.13),r*.055,r*.13],smallSphere)
      petal.rotation.order='YXZ'
      petal.rotation.y=-a
      petal.rotation.z=rand()*.38-.2
    }
  }
  return field
}
function branchStem(bloom,y,material){
  const stem=new T.CylinderGeometry(.16,.25,y+38,6)
  mesh(bloom,stem,material,0,-(y+38)/2,0)
}
