import {spruces,lightRig,shadowCode,undergrowth,verge} from './forest.js'
import * as T from 'three'
import {V,PI,TAU,setup,aim,common,mesh,shader,sky,points,random,smooth,mix,varyings} from './core.js'

// Bake static architecture into one mesh while retaining local UVs per facade.
const cube=new T.BoxGeometry()
const pine=new T.ConeGeometry(1,1,9,1,true)
const crown=new T.IcosahedronGeometry(1,0)
function builder(scene,material){
  const vertices=[],normals=[],colors=[],locals=[],indices=[]
  const v=V(),n=V(),q=new T.Quaternion(),e=new T.Euler()
  function shape(geo,x,y,z,w,h,d,color,rz=0,ry=0){
    const attrs=geo.attributes, offset=vertices.length/3
    q.setFromEuler(e.set(0,ry,rz,'YXZ'))
    for(let i=0;i<attrs.position.count;i++){
      v.fromBufferAttribute(attrs.position,i)
      v.set(v.x*w,v.y*h,v.z*d)
      locals.push(v.x,v.y+h*.5,v.z)
      v.applyQuaternion(q)
      vertices.push(x+v.x,y+v.y,z+v.z)
      n.fromBufferAttribute(attrs.normal,i)
      n.set(n.x/w,n.y/h,n.z/d).normalize().applyQuaternion(q)
      normals.push(n.x,n.y,n.z)
      colors.push(...color)
      if(!geo.index)indices.push(offset+i)
    }
    if(geo.index)for(const i of geo.index.array)indices.push(offset+i)
  }
  const box=(...args)=>shape(cube,...args)
  function finish(){
    const geo=new T.BufferGeometry()
    geo.setIndex(indices)
    for(const [name,data] of Object.entries({position:vertices,normal:normals,tone:colors,coord:locals}))
      geo.setAttribute(name,new T.Float32BufferAttribute(data,3))
    return mesh(scene,geo,material)
  }
  return {shape,box,finish}
}
const bakedVertex=varyings+`
  attribute vec3 tone,coord;
  varying vec3 base;
  void main(){
    norm=normal; world=position; base=tone;local=coord;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`
const skyLight=`
void main(){
  vec2 p=(st-.5)*vec2(aspect,1.);
  float n=fbm(vec2(p.x*3.,p.y*11.));
  vec3 c=mix(vec3(.91,.55,.31),vec3(.14,.28,.46),smoothstep(.15,.55,p.y+n*.08));
  c+=vec3(.88,.52,.2)*exp(-length(p-vec2(.34,.32))*6.);
  gl_FragColor=vec4(c,1.);
}`
const shade=shadowCode+`
  vec3 haze(vec3 col){
    float dist=length(world-cameraPosition);
    float mist=1.-exp(-.023*max(0.,dist-19.)/(1.+.014*max(0.,dist-26.)));
    vec3 fog=mix(vec3(.4,.55,.55),vec3(1.,.72,.38),smoothstep(-.7,.85,world.x/max(1.,dist)));
    return mix(col,fog,mist*.93);
  }`
const woodShader=shade+`
  varying vec3 base;
  void main(){
    vec3 N=normalize(norm);
    vec3 light=normalize(vec3(24.,22.,12.));
    float exposure=sunlight(world+N*.016,.026);
    float diff=max(0.,dot(N,light))*exposure;
    float sky=(.44+N.y*.21)*(.75+.25*exposure);
    float shade=smoothstep(.03,1.3,world.y);
    vec3 col=base*(vec3(.88,.96,1.08)*sky+vec3(1.23,.84,.42)*diff);
    float grain=noise2(vec2((world.x+world.z)*27.,world.y*2.7));
    float interior=(1.-step(2.94,abs(world.z)))*(1.-step(3.69,abs(world.x)))*step(.64,world.y)*step(world.y,5.84-.828*abs(world.x));
    float lamp=length((world-vec3(-1.5,2.4,1.36))*vec3(.84,1.,.93));
    float lamp2=length(world-vec3(2.35,1.95,1.5));
    float loft=length(world-vec3(-.2,4.23,1.4));
    float localLight=exp(-lamp*1.25)+exp(-lamp2*1.57)+exp(-loft*1.48);
    if(base.r>1.) {
      col=base-vec3(1.,0.,0.);
    }else if(base.g>base.r*1.1){
      float glow=power(dot(normalize(world-cameraPosition),light),4.);
      col+=base*glow*vec3(1.15,.72,.3);
      col*=.52+.56*smoothstep(0.,1.4,local.y);
      col*=.7+.51*noise3(world*5.);
    }else{
      if(base.r>base.g*1.23){
        // Wavy growth rings and separated grains follow the plank axis.
        vec2 uv=vec2(world.z+world.x,world.y);
        if(abs(N.y)>.7)uv=world.zx;
        if(abs(N.x)>.7)uv=world.zy;
        if(abs(N.z)>.7)uv=world.yx;
        float knots=noise2(uv*vec2(4.,.97));
        float lines=sin(uv.x*187.+11.*knots+2.3*sin(uv.y*4.+uv.x*31.))*(1.-smoothstep(.013,.034,fwidth(uv.x)));
        col*=.79+.18*knots+.125*lines+.21*grain;
      }else if(base.r>.31&&base.g>.3){
        vec2 brick=vec2(world.x+world.z,world.y)*vec2(2.7,6.6);
        brick.x+=.5*mod(floor(brick.y),2.);
        vec2 seam=abs(fract(brick)-.5);
        col*=.76+.4*hash12(floor(brick))-.48*smoothstep(.424,.5,max(seam.x,seam.y));
        if(world.y<.16)col=base*(.38+.44*exposure)*(.75+.43*noise2(world.xz*36.));
      }else if(base.b>base.r*1.33&&abs(N.y)>.57) {
        vec2 roof=vec2(world.z,abs(world.x)*1.3);
        float highlight=sin(roof.x*18.+1.9);
        float shingle=fract(roof.y*2.33);
        col*=.78+.31*noise2(roof*37.)+.19*highlight;
        col+=vec3(.142,.179,.221)*(.83+.32*highlight)*smoothstep(.15,.83,world.x);
        col+=vec3(.073,.092,.13)*smoothstep(.89,.97,shingle);
        col*=.76+.24*smoothstep(.0,.11,shingle);
      }
      col*=.54+.46*shade;
      col+=vec3(.3,.129,.026)*exp(-abs(world.z-2.95)*1.72-abs(world.y-1.6)*.81-abs(world.x)*.35);
      col+=vec3(.56,.23,.041)*exp(-abs(world.x-3.8)*1.4-abs(world.y-2.)*1.1-abs(world.z)*.58);
    }
    if(interior>.5&&base.r<=1.) {
      col=base*(.55+.33*N.y+.18*N.z)*vec3(1.24,.79,.51)+vec3(1.,.5,.13)*localLight*(.83+base.r);
      col*=.92+.19*grain;
    }
    gl_FragColor=vec4(haze(col),1.);
  }`
export function house(){
  const view=setup(38,.02,640),{scene}=view,rand=random(603)
  sky(scene,skyLight)
  const lightUniforms=lightRig(view)
  const {box,shape,finish}=builder(scene,shader(woodShader,lightUniforms,{vertexShader:bakedVertex}))
  const wood=[.46,.232,.115], beam=[.142,.092,.068],slate=[.095,.137,.161],light=[1.97,.59,.19]
  const stone=[.38,.36,.33], black=[.04,.056,.069]
  // Deep eaves, clerestory glazing and a wrap-around timber deck.
  box(0,.27,0,8.6,.54,8.4,stone)
  const cream=[.83,.68,.44],fabric=[.38,.165,.075], brass=[.66,.35,.095]
  const glass=shader(`
    void main(){
      vec3 v=normalize(cameraPosition-world);
      vec3 r=reflect(-v,normalize(norm));
      float forest=fbm(vec2(atan(r.x,r.z)*8.,r.y*2.));
      float pane=noise2(vec2(world.x+world.z,world.y)*32.);
      float stripe=sin(world.x*3.1+world.y*2.);
      float reflection=smoothstep(.59,.87,forest+.061*stripe);
      vec3 col=mix(vec3(.045,.127,.144),vec3(.55,.74,.84),forest);
      float layer=smoothstep(.14,.66,forest+.2*r.y);
      gl_FragColor=vec4(col,.054+.12*layer+.018*pane+.031*sin(17.*world.x)+reflection*.16);
    }`,{},{transparent:true,depthWrite:false,side:T.DoubleSide})
  function windowPane(x,y,z,w,h,angle=0){
    const pane=mesh(scene,new T.PlaneGeometry(w,h),glass,x,y,z)
    pane.rotation.y=angle
  }
  // Back wall, two open storeys, rafters and exposed floor plates.
  box(0,1.87,-2.86,7.44,2.52,.16,wood)
  for(let i=-16;i<=16;i++){
    const h=2.86-Math.abs(i)*.171
    box(i*.204,3.09+h*.5,-2.86,.206,h,.16,wood)
  }
  box(0,1.86,-.24,.104,2.42,3.8,wood)
  box(0,3.11,0,7.43,.17,6.05,wood)
  box(0,3.75,-1.7,3.52,1.29,.17,wood)
  for(let i=0;i<46;i++){
    box(0,.61,-4.05+i*.18,8.9,.12,.179,wood)
  }
  const pitch=.69
  for(const s of [-1,1]){
    box(s*2.23,4.35,0,5.91,.24,7.47,slate,-pitch*s)
    for(let i=0;i<22;i++)box(s*2.31,4.46,-3.69+i*.35,5.88,.048,.045,black,-pitch*s)
    box(s*2.22,4.22,3.69,5.85,.22,.21,beam,-pitch*s)
    box(s*2.24,4.33,3.805,5.87,.07,.07,wood,-pitch*s)
    box(s*3.59,1.98,3.42,.19,2.83,.21,beam)
    for(let i=0;i<10;i++)box(s*1.96,4.28,-2.93+i*.65,5.13,.19,.15,wood,-pitch*s)
    box(s*4.50,2.46,0,.139,.17,7.57,black)
    // Flashing, metal curb and a lightly reflective pair of roof lights.
    if(s===1)for(const z of [-1.34,.04]){
      const x=s*2.15
      const y=4.35+(2.23-2.15)*Math.tan(pitch)
      const roofElement=(offset,w,h,d,color)=>{
        box(x+s*Math.sin(pitch)*offset,y+Math.cos(pitch)*offset,z,w,h,d,color,-pitch*s)
      }
      roofElement(.175,1.66,.102,1.144,black)
      roofElement(.231,1.53,.031,1.023,[.17,.296,.414])
      roofElement(.254,.039,.028,1.066,black)
    }
    box(s*3.87,1.48,-2.58,.116,2.92,.116,black)
    box(s*4.15,2.31,-2.58,.71,.12,.12,black,.33*s)
    for(let i=0;i<6;i++)box(s*3.87,.19+i*.411,-2.58,.137,.045,.137,slate)
    for(let j=0;j<39;j++){
      const z=j*.152-2.883
      const plank=[.465+rand()*.16,.275+rand()*.066,.131+rand()*.046]
      box(s*3.746,.98,z,.114,.74,.147,plank)
      box(s*3.746,2.875,z,.114,.59,.147,plank)
      if(Math.abs(z)>2.49 || Math.abs(z)<.28)box(s*3.746,1.94,z,.114,1.28,.147,plank)
    }
    for(const z of [-1.4,1.4]){
      windowPane(s*3.786,1.96,z,2.21,1.26,s*PI/2)
      box(s*3.839,1.318,z,.22,.088,2.32,beam)
      box(s*3.839,2.573,z,.22,.084,2.32,beam)
      for(let j=-2;j<=2;j++)box(s*3.82,1.94,z+j*.56,.109,1.32,.054,beam)
      for(let j=0;j<5;j++)box(s*3.81,2.52-j*.064,z,.057,.032,2.21,wood)
    }
    for(let i=0;i<4;i++){
      const x=(i+.5)*.88*s
      windowPane(x,1.88,3.025,.88,2.46)
      box(x+.44*s,1.87,3.089,.066,2.45,.094,beam)
      const h=2.96-(i+1)*.719
      windowPane(x,3.1+h*.5,3.002,.88,h)
      box(x+.44*s,3.12+h*.5,3.071,.074,h,.095,beam)
    }
    for(let j=0;j<6;j++){
      box(s*(3.46-.092*j),1.87,2.835+Math.sin(j*2.5)*.045,.098,2.35,.068,
        [.54+Math.cos(j*2.5)*.12,.33,.13])
    }
    box(s*.105,1.74,3.156,.03,.43,.045,brass)
    // Articulated supports for the canopy.
    box(s*3.11,3.44,3.42,.14,1.32,.18,beam,.69*s)
  }
  box(0,6.263,0,.196,.13,7.65,black)
  for(const y of [.72,2.67,3.1,3.9])box(0,y,3.058,y>3.6?5.39:7.6,.11,.14,beam)
  box(0,3.37,3.07,.154,5.61,.154,beam)
  box(-2.2,4.45,-1.2,.74,4.27,.91,stone)
  box(-2.2,6.65,-1.2,.87,.19,1.03,beam)
  for(const x of [-2.46,-1.94])box(x,6.83,-1.2,.22,.32,.29,black)
  for(let i=0;i<3;i++)box(.1,.5-i*.17,4.36+i*.32,3.8,.18,.38,wood)

  // Recessed bookcases, individual spines, warm pendant lights and furniture.
  function shelves(x,y,z,w,rows){
    box(x,y+rows*.175,z-.135,w,rows*.35,.055,wood)
    for(let j=0;j<=rows;j++){
      box(x,y+j*.35,z,w,.049,.336,beam)
      if(j===rows)continue
      for(let k=0;k<Math.floor(w*11);k++){
        if(rand()<.24)continue
        const height=.15+rand()*.15
        box(x-w*.5+.09+k*.088,y+j*.35+height*.5+.026,z,.074,height,.195,
          [rand()*.5+.12,.14+rand()*.24,.062+rand()*.22])
      }
    }
    for(const s of [-1,1])box(x+s*w*.5,y+rows*.175,z,.046,rows*.35,.34,beam)
  }
  shelves(-1.82,.712,.14,2.69,6)
  shelves(-1.39,3.19,.33,1.87,3)
  shelves(2.22,1.36,-.42,2.37,3)
  for(const [x,y,z,ceiling] of [[-1.5,2.4,1.36,3.1],[2.35,1.95,1.5,3.1],[-.2,4.23,1.4,5.84]]){
    box(x,(ceiling+y)*.5,z,.016,ceiling-y,.016,black)
    shape(new T.CylinderGeometry(.098,.267,.218,18),x,y,z,1,1,1,light)
    shape(crown,x,y-.123,z,.086,.093,.086,[2.,.95,.58])
  }
  box(-1.79,1.032,1.63,2.09,.36,.78,fabric)
  box(-1.79,1.27,1.29,2.09,.68,.178,fabric)
  for(let i=0;i<3;i++)box(-2.47+.687*i,1.19,1.71,.66,.146,.66,cream)
  for(const s of [-1,1]){
    box(-1.79+s*.94,1.24,1.61,.19,.45,.81,fabric)
    box(-1.79+s*.6,1.435,1.516,.37,.38,.16,s<0?wood:cream,.174*s)
  }
  function table(x,y,z,w,d,height){
    box(x,y+height,z,w,.09,d,wood)
    for(const s of [-1,1])for(const a of [-1,1])box(x+s*(w/2-.08),y+height/2,z+a*(d/2-.08),.048,height,.048,beam)
  }
  table(-1.71,.69,2.32,1.25,.45,.36)
  table(2.16,.69,1.52,1.79,.93,.71)
  table(.49,3.198,1.44,1.71,.63,.66)
  for(const x of [1.73,2.39]){
    table(x,.695,2.19,.438,.45,.415)
    box(x,1.335,2.36,.41,.42,.056,wood)
    box(x,1.48,1.57,.31,.03,.31,cream)
  }
  for(const [x,y,z,r] of [[-3.59,.671,3.86,.31],[3.58,.67,3.851,.33],[.72,3.9,1.44,.15],[-1.69,1.09,2.3,.096],[2.5,1.451,1.23,.12]]){
    shape(new T.CylinderGeometry(1,.74,1,12),x,y+r*.57,z,r,r*1.14,r,wood)
    for(let j=0;j<18;j++){
      const a=TAU*j/18
      shape(crown,x+r*.66*Math.cos(a),y+r*(1.34+.5*rand()),z+r*.66*Math.sin(a),r*.25,r*(.5+rand()*.56),r*.26,[.125,.36+rand()*.22,.043],-.94,a)
    }
  }
  for(const x of [-3.61,3.61]){
    box(x,2.11,3.56,.15,.292,.142,light)
    for(const y of [1.94,2.28])box(x,y,3.56,.187,.055,.18,black)
  }
  for(let i=0;i<11;i++){
    const z=5.8+i*1.067
    box(1.22*Math.sin((z-5)*.51),.052,z,1.72,.084,.73,stone,0,rand()*.21-.1)
  }
  // Timber rails and warm garden lanterns.
  for(const side of [-1,1]){
    for(let j=0;j<9;j++){
      box(6*side,.59,2*j-4,.14,1.18,.14,wood)
      if(j%3===0)box(6*side,1.22,2*j-4,.155,.18,.155,light)
    }
    for(const y of [.43,.91])box(6*side,y,4,.09,.11,16,wood)
  }
  const ground=mesh(scene,new T.PlaneGeometry(460,460),shader(shade+`
    void main(){
      vec2 p=world.xz;
      float sun=smoothstep(.18,.78,fbm(p*.24));
      float fine=noise2(p*117.)*.39+noise2(p*33.)*.49;
      float dark=smoothstep(3.,6.,length(p*vec2(.93,1.)));
      float shadow=smoothstep(2.,6.,max(abs(p.x+p.y*.46),abs(p.y-1.)));
      vec3 c=mix(vec3(.058,.136,.065),vec3(.52,.61,.143),sun*shadow);
      c*=.64+fine*.7;
      float sunMask=sunlight(world,.048);
      c*=mix(vec3(.32,.43,.49),vec3(1.13,.97,.72),sunMask);
      c+=vec3(.11,.091,.022)*sunMask*smoothstep(.42,.86,fine);
      c*=.5+.54*dark;
      c+=vec3(.64,.36,.075)*exp(-length(p-vec2(.1,3.8))*.87);
      float grove=smoothstep(7.,24.,length(p));
      c*=1.-grove*.5;
      gl_FragColor=vec4(haze(c),1.);
    }`,lightUniforms))
  ground.rotation.x=-PI/2
  const trees=[]
  for(let i=0;i<480;i++){
    const a=rand()*TAU,r=8+Math.pow(rand(),1.53)*60
    const x=Math.cos(a)*r,z=Math.sin(a)*r
    if(z>0&&Math.abs(x-.48*z)<7.8&&z<31)continue
    const h=(3.8+rand()*9.3)*(r<12?.67:r>35?.56:1)
    box(x,h*.32,z,.24,h*.65,.24,beam)
    if(r<35){trees.push([x,z,h]);continue}
    const hue=rand(), leaves=[.048+.195*hue,.16+.222*hue,.108+.028*hue]
    for(let k=0;k<5;k++){
      const w=h*(.22-.027*k)
      const y=h*(.39+k*.12)
      shape(pine,x,y,z,w,h*.4,w,leaves,0,rand())
    }
  }
  spruces(scene,trees,shade,lightUniforms)
  const shrubs=[]
  for(let i=0;i<164;i++){
    const x=(rand()>.5?1:-1)*(2.6+rand()*6.2),z=rand()*8-3.1
    if(Math.abs(x)<4.6&&z<4.2)continue
    const r=.17+rand()*.65
    shrubs.push([x,.23,z,r])
    shape(crown,x,.23,z,r*.95,r*.74,r*.95,[.036,.108,.042],rand(),rand())
  }
  // Miniature counterparts to the daisies seen from ant height.
  const wild=random(840)
  for(let i=0;i<95;i++){
    const a=wild()*TAU,r=.19+1.68*wild()
    const x=-1.6+r*Math.cos(a),z=8.65+r*Math.sin(a)
    if(Math.abs(x-1.22*Math.sin((z-5)*.51))<.96)continue
    const height=.108+.065*wild()
    const diameter=.019+.016*wild()
    box(x,height*.5,z,.003,height,.003,[.2,.36,.076])
    for(let k=0;k<14;k++){
      const angle=k*TAU/14
      const dx=Math.cos(angle)*diameter*.57,dz=Math.sin(angle)*diameter*.57
      shape(crown,x+dx,height,z+dz,diameter*.56,.0027,diameter*.158,[1.94,.907,.803],.115,-angle)
    }
    shape(crown,x,height+.001,z,diameter*.315,.004,diameter*.315,[1.96,.625,.071])
  }
  finish()
  undergrowth(scene,shrubs,shade,lightUniforms)
  const grass=verge(scene,shade,lightUniforms)
  // Fireflies among the trees.
  const lights=[]
  for(let j=0;j<134;j++)lights.push(rand()*24-12,rand()*3,rand()*18-5)
  points(scene,lights,{},`
    varying float pulse;
    void main(){
      vec3 p=position;
      pulse=pow(.5+.5*sin(p.z*10.+time*1.4),5.);
      p+=.22*sin(time*.8+p.zxy);
      vec4 v=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(pixelScale*.22/max(1.,-v.z),1.,21.);
    }`,`
      varying float pulse;
      void main(){
        gl_FragColor=vec4(1.,.85,.29,pulse*exp(-16.*length(gl_PointCoord-.5)));
      }`)
  view.update=(p,t,mx,my)=>{
    grass.visible=p<2.32
    const u=p-2, approach=smooth(-.655,0,u),rise=smooth(.03,.81,u)
    const framing=Math.max(1,1.27/common.aspect.value)
    const radius=18.3*Math.pow(framing,approach)*Math.exp(u*(u<0?4.25:3.72))
    const angle=.416*approach+.17*mx+.72*rise
    const pitch=mix(.995,.249,approach)+rise*.92+my*.064
    const pan=smooth(-.606,-.063,u)
    const center=V(-1.6*(1.-pan),2.56*approach,8.65*(1.-pan))
    view.camera.near=Math.max(.02,radius*.012)
    const dir=V(Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),Math.cos(angle)*Math.cos(pitch))
    aim(view,center.clone().addScaledVector(dir,radius),center,.71)
  }
  return view
}

const cityHaze=`
vec3 air(vec3 col){
  float dist=length(world-cameraPosition);
  float q=smoothstep(3.,48.,dist);
  float sunset=power(sat(.47+world.x/max(1.,dist)),2.);
  vec3 fog=mix(vec3(.23,.33,.51),vec3(.99,.53,.27),sunset);
  float mist=1.-exp(-.029*max(0.,dist-10.));
  vec3 direction=normalize(world-cameraPosition);
  float glare=power(dot(direction,normalize(vec3(.29,.039,-1.))),33.);
  fog+=vec3(.39,.164,.063)*glare;
  fog+=vec3(.18,.059,.053)*smoothstep(28.,94.,dist);
  return mix(col,fog,mist)+.02*q;
}`
const facade=cityHaze+`
varying vec3 base;
void main(){
  vec3 c=base;
  if(base.r>1.) {
    c.r-=1.;
  }else if(abs(norm.y)<.8){
    float facing=step(.5,abs(norm.x));
    vec2 p=vec2(mix(local.x,local.z,facing),local.y);
    float id=hash12(floor(base.rg*1000.));
    float size=12.+floor(id*4.);
    vec2 uv=p*vec2(size,10.);
    vec2 window=fract(uv);
    float tower=step(.51,id);
    float fade=smoothstep(0.,.9,local.y);
    float row=hash12(vec2(floor(uv.y),id));
    float cell=hash12(floor(uv)+id);
    float activeWindow=smoothstep(.57,.71,cell*.76+row*.48);
    vec3 view=normalize(cameraPosition-world);
    vec3 mirrored=reflect(-view,norm);
    float skyline=fbm(vec2(atan(mirrored.x,mirrored.z)*9.,mirrored.y+id));
    vec3 glass=vec3(.139,.26,.417)*(.14+.82*facing+.53*skyline+.19*sin(world.y*.8));
    glass+=vec3(.56,.25,.13)*pow(1.-facing,3.)*smoothstep(.3,5.,world.y)*id;
    vec3 light=mix(vec3(.36,.67,1.),vec3(1.,.67,.29),step(.27,id));
    light=mix(light,vec3(1.,.94,.76),step(.875,cell)*.65);
    vec2 f=max(fwidth(uv),vec2(.02));
    vec2 cut=smoothstep(vec2(.26,.185)-f*.54,vec2(.26,.185)+f*.54,abs(window-.5));
    float frame=mix((1.-cut.x)*(1.-cut.y),.24,sat(f.x+f.y-.28));
    if(id>.7)frame=max(frame,.48*step(.91,window.x));
    float pane=.72+.28*sin(3.14159*window.y);
    float louver=step(.83,row)*smoothstep(.72,.76,window.y);
    float strip=1.-smoothstep(.03,.07,abs(window.x-.5));
    float ledge=smoothstep(.86,.95,window.y);
    frame*=mix(.79,1.,pane)*(1.-.75*louver);
    frame*=1.-strip*.42*step(f.x,.47);
    c=base*(.51+.49*facing)*(.55+.45*fade);
    c+=glass*.137;
    c+=ledge*vec3(.071,.096,.117)*tower;
    c+=.074*vec3(.53,.73,.96)*power(.5+.5*cos(p.x*53.),12.)*step(.49,id);
    c+=vec3(.064,.037,.021)*pow(1.-window.y,6.)*activeWindow;
    c+=frame*(glass+light*activeWindow*1.12);
    c+=vec3(.21,.12,.07)*exp(-local.y*4.);
  }else c*=1.33;
  gl_FragColor=vec4(air(c),1.);
}`
const street=cityHaze+`
  void main(){
    vec2 p=world.xz;
    float river=abs(p.x-3.-sin(p.y*.25)*2.1);
    vec2 grid=abs(fract(p*.5)-.5);
    float d=max(grid.x,grid.y);
    float path=exp(-abs(d-.467)*87.);
    vec3 col=vec3(.055,.078,.136)+vec3(1.,.54,.12)*path*(.57+.43*noise2(p*32.));
    if(max(abs(p.x+1.),abs(p.y-5.))<.887){
      col=mix(vec3(.043,.123,.082),vec3(.12,.286,.091),noise2(p*58.));
    }
    if(d>.469){
      float dash=step(.49,fract(min(grid.x,grid.y)*14.));
      col+=vec3(.58,.47,.33)*dash*smoothstep(.494,.5,d);
    }
    if(river<1.53){
      float wave=fbm(vec2(p.x*11.+time*.27,p.y*53.));
      float ripple=noise2(vec2(p.x*7.+wave,p.y*.5));
      col=vec3(.061,.155,.238)+vec3(.12,.22,.35)*wave;
      col+=vec3(1.,.53,.22)*pow(ripple,4.)*wave*2.7;
      col+=vec3(.81,.48,.12)*smoothstep(1.47,1.53,river);
    }
    gl_FragColor=vec4(air(col),1.);
  }`
export function city(){
  const view=setup(43,.008,520),{scene}=view,rand=random(179)
  sky(scene,`
    void main(){
      vec2 p=(st-.5)*vec2(aspect,1.);
      float stripe=fbm(p*vec2(4.,24.));
      float twilight=smoothstep(.32,.54,p.y+.043*stripe);
      vec3 horizon=mix(vec3(.33,.384,.517),vec3(.93,.49,.35),smoothstep(.05,.69,p.x));
      vec3 sky=mix(horizon,vec3(.068,.135,.303),twilight*.72);
      gl_FragColor=vec4(sky,1.);
    }`)
  const {box,finish,shape}=builder(scene,shader(facade,{},{vertexShader:bakedVertex}))
  const ground=mesh(scene,new T.PlaneGeometry(500,500),shader(street))
  ground.rotation.x=-PI/2
  const roundTower=new T.CylinderGeometry(.5,.53,24,1)
  const windows=[1.99,.73,.38],azure=[1.36,.79,1.],night=[.055,.084,.144]
  const detailRand=random(5431)
  const roofRand=random(7814)
  for(let i=-21;i<=21;i++)for(let j=-22;j<=18;j++){
    const x=2*i+1,z=2*j+1
    const dist=Math.hypot(x+1,z+2)
    if(i===-1&&j===2)continue
    if(Math.abs(x-3-Math.sin(z*.25)*2.1)<2.06)continue
    const parts=dist<16||rand()<.14?2:1
    for(let b=0;b<parts;b++)for(let a=0;a<parts;a++){
      const u=x+(a-(parts-1)*.5)*.823
      const v=z+(b-(parts-1)*.5)*.831
      const scale=parts===1?1.46:1
      const w=(.4+.36*rand())*scale,d=(.48+rand()*.28)*scale
      let h=.12+rand()*.44+rand()**3*(1.3+4.1*Math.exp(-dist*.18))
      if(v>1&&Math.abs(u-.3*v)<3.4)h*=.29
      if(i===-1&&j===-2&&a===1&&b===1)h=5.39
      const shade=.034+rand()*.11
      const color=[shade,.037+shade*.94,.068+shade*1.27]
      const style=detailRand()
      const rounded=h>1.24&&style>.865&&dist<14
      if(rounded){
        shape(roundTower,u,h*.5,v,w,h,d,color)
        shape(roundTower,u,h+.046,v,w*.83,.092,d*.84,night)
        shape(roundTower,u,h+.094,v,w*.76,.009,d*.78,azure)
      }else{
        box(u,h*.5,v,w,h,d,color)
        box(u,h+.025,v,w*.71,.05,d*.74,night)
      }
      if(dist<12&&!rounded){
        if(h>1.3){
          for(let side of [-1,1]){
            for(let k=0;k<4;k++){
              const off=(k/3-.5)*.996
              box(u+w*off,h*.5,v+side*d*.501,.014,h,.018,night)
              box(u+side*w*.501,h*.5,v+d*off,.018,h,.014,night)
            }
          }
          if(style<.34){
            for(let k=.24;k<h;k+=.37)box(u,k,v,w+.02,.034,d+.02,night)
          }
        }
        const equipment=Math.floor(roofRand()*4)
        const offset=(roofRand()-.5)*d*.51
        for(let l=0;l<equipment;l++){
          const ox=u+(l-(equipment-1)/2)*w*.195
          box(ox,h+.075,v+offset,.08,.063,.14,[.175,.213,.244])
          box(ox,h+.108,v+offset,.052,.006,.094,night)
        }
        if(equipment===0)box(u+.017,h+.081,v,w*.38,.065,d*.55,night)
        if(h>1.6&&style<.69)box(u,h+.12,v-.11,w*.48,.176,d*.31,color)
      }
      if(h>1.8&&!rounded){
        const c=rand()<.6?windows:azure
        const levels=style<.33?1:style<.58?3:5
        for(let l=0;l<levels;l++){
          const k=1.-.142*l
          box(u,h+.081+l*.113,v,w*k,.136,d*k,color)
          if(l===levels-1||style<.43){
            box(u,h+.149+l*.113,v,w*k+.002,.011,d*k+.002,c)
            box(u,h+.157+l*.113,v,w*k*.962,.012,d*k*.961,night)
          }
        }
        if(rand()<.43||h>5){
          box(u,h+.485+levels*.113,v,.019,.695,.019,night)
          box(u,h+.83+levels*.113,v,.029,.028,.029,[2.,.09,.05])
        }
      }
    }
  }
  // The cabin remains visible inside a tree-lined city block during pullback.
  const park=random(2384)
  for(let i=0;i<205;i++){
    const x=park()*1.72-.86,z=park()*1.72-.86
    if(Math.abs(x)<.19&&Math.abs(z)<.19)continue
    const h=.058+park()*.171
    shape(pine,x-1,h*.5,z+5,h*.31,h,h*.31,[1.039,.098+.12*park(),.046])
  }
  box(-1,.035,5,.162,.062,.157,[1.53,.32,.107])
  for(const s of [-1,1])box(-1+.046*s,.095,5,.122,.011,.183,night,-.69*s)
  for(let j=0;j<485;j++){
    const z=park()*35-19
    const sign=park()>.5?-1:1
    const x=3+Math.sin(z*.25)*2.1+sign*(1.63+.29*park())
    const h=.046+park()*.147
    shape(crown,x,h*.4,z,h*.44,h*.48,h*.44,[1.026,.108+.083*park(),.092])
    if(j%4===0)box(x,.125,z,.018,.02,.018,windows)
  }
  for(const z of [-18,-5.7,3.8,14]){
    const x=3+Math.sin(z*.25)*2.1
    box(x,.183,z,5.6,.105,.36,night)
    for(const s of [-1,1]){
      box(x,.234,z+.16*s,5.6,.022,.021,windows)
      box(x+1.24*s,.47,z,.087,.94,.18,night)
      box(x+1.24*s,.94,z,.086,.055,.18,windows)
      for(let j=0;j<12;j++){
        const end=(j/11-.5)*2.15
        box(x+1.24*s+end*.5,.57,z,.014,Math.hypot(end,.68),.018,azure,Math.atan2(end,.68))
      }
    }
  }
  finish()
  const traffic=[]
  for(let i=0;i<1950;i++){
    const x=Math.floor(rand()*19-9)*2
    traffic.push(x,rand()*34-17,rand())
  }
  points(scene,traffic,{},`
    varying vec3 hue;
    void main(){
      float dir=sign(position.z-.5);
      float y=mod(position.y+time*(.21+position.z*.17)*dir,34.)-17.;
      vec3 p=vec3(position.x+.052*dir,.039,y);
      float hide=step(abs(p.x-3.-sin(p.z*.25)*2.1),1.68);
      hue=mix(vec3(.99,.1,.041),vec3(1.,.87,.58),step(0.,dir))*(1.-hide);
      vec4 v=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(pixelScale*.092/max(1.,-v.z),1.,12.);
    }`,`
    varying vec3 hue;
    void main(){gl_FragColor=vec4(hue,exp(-7.*length(gl_PointCoord-.5)));}
  `)
  view.update=(p,t,mx,my)=>{
    const u=p-3,rise=smooth(-.04,.87,u),enter=smooth(-.49,0,u)
    const radius=15.7*Math.pow(Math.max(1,1.14/common.aspect.value),.62)*Math.exp(u*(u<0?2.54:2.55))
    const angle=.29+.21*mx-.71*rise+.34*(1.-enter)
    const pitch=.405+.052*my+rise*1.12+.89*(1.-enter)
    view.camera.near=Math.max(.011,radius*.008)
    const center=V(-(1.-enter),2.09*enter,5*(1.-enter)-2.4*enter)
    const dir=V(Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),Math.cos(angle)*Math.cos(pitch))
    aim(view,center.clone().addScaledVector(dir,radius),center,.22)
  }
  return view
}
