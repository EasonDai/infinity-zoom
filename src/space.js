import * as T from 'three'
import land from 'world-atlas/land-50m.json'
import {feature} from 'topojson-client'
import {V,PI,TAU,mix,clamp,smooth,shader,sky,mesh,oval,group,aim,setup,points,random,common,sphere,quad,varyings} from './core.js'

// Rasterize geographic polygons locally. Red = land, green = proximity to cities.
function geography(){
  const map=document.createElement('canvas')
  const w=map.width=4096,h=map.height=2048
  const ctx=map.getContext('2d')
  ctx.fillStyle='#000'
  ctx.fillRect(0,0,w,h)
  ctx.fillStyle='#f00'
  for(const item of feature(land,land.objects.land).features){
    const polygons=item.geometry.type==='MultiPolygon'?item.geometry.coordinates:[item.geometry.coordinates]
    for(const polygon of polygons){
      ctx.beginPath()
      for(const path of polygon){
        for(const [lon,lat] of path)ctx.lineTo(w*(.5+lon/360),h*(.5-lat/180))
        ctx.closePath()
      }
      ctx.fill('evenodd')
    }
  }
  ctx.globalCompositeOperation='lighter'
  const centers=[[121,31],[114,23],[116,40],[104,30],[118,32],[114,30],[139,36],[136,35],[127,37],[100,14],[106,11],[103,1],[106,-6],[121,15],[90,24],[77,28],[73,19],[80,13],[68,25],[51,36],[55,25],[37,55],[30,31],[32,30],[30,50],[29,41],[15,38],[10,51],[10,45],[2,49],[0,52],[-4,40],[20,52],[3,7],[28,-26],[-74,40],[-85,41],[-80,34],[-95,30],[-118,34],[-122,38],[-99,19],[-47,-23],[-58,-35],[-70,-34],[151,-34],[145,-38]]
  for(const [lon,lat] of centers){
    const x=(.5+lon/360)*w,y=(.5-lat/180)*h
    const light=ctx.createRadialGradient(x,y,0,x,y,97)
    light.addColorStop(0,'#0f0')
    light.addColorStop(.21,'#008400')
    light.addColorStop(1,'#000')
    ctx.fillStyle=light
    ctx.fillRect(x-97,y-97,194,194)
  }
  const tex=new T.CanvasTexture(map)
  tex.wrapS=T.RepeatWrapping
  return tex
}

const earthShader=`
uniform sampler2D atlas;
uniform vec3 sunDirection;
void main(){
  vec3 p=normalize(local),N=normalize(norm);
  vec3 V=normalize(cameraPosition-world);
  vec2 uv=vec2(atan(p.x,p.z)*.15915494+.5,asin(p.y)*.31830989+.5);
  vec2 data=texture2D(atlas,uv).rg;
  float day=dot(N,sunDirection),facing=sat(dot(N,V));
  float rim=1.-facing;
  float light=smoothstep(-.18,.24,day);
  float relief=fb3(p*33.)*.74+fb3(p*174.)*.26;
  float desert=smoothstep(.04,.31,p.y)*(1.-smoothstep(.42,.71,p.y))*smoothstep(-.33,.12,p.x+.26*p.z);
  desert*=smoothstep(.06,.68,fb3(p*7.)+.32*p.z);
  float ice=smoothstep(.86,.99,abs(p.y)+relief*.085);
  vec3 landColor=mix(vec3(.092,.205,.135),vec3(.69,.54,.339),desert);
  landColor=mix(landColor,vec3(.59,.51,.4),smoothstep(.53,.87,relief));
  landColor*=.26+1.25*relief;
  vec3 sea=mix(vec3(.012,.065,.158),vec3(.018,.19,.38),relief);
  float shelf=texture2D(atlas,uv,3.).r;
  sea+=vec3(.014,.238,.275)*shelf;
  float spec=power(dot(reflect(-V,N),sunDirection),42.);
  sea+=vec3(.69,.69,.66)*spec;
  vec3 surface=mix(sea,landColor,data.r);
  surface=mix(surface,vec3(.85,.89,.93),ice);
  vec3 night=vec3(.004,.012,.033)+.058*surface;
  float dots=noise3(p*660.)*.61+noise3(p*199.)*.39;
  float cities=smoothstep(.54,.82,dots)*smoothstep(.11,.64,data.g+relief*.23)*data.r;
  night+=vec3(1.,.49,.14)*(cities*1.72+data.g*.127);
  float rotation=time*.002;
  vec3 q=p;
  q.xz=mat2(cos(rotation),sin(rotation),-sin(rotation),cos(rotation))*p.xz;
  float flow=fb3(q*5.);
  q+=.14*vec3(flow,flow*.57,flow*.74);
  q.y*=1.7;
  float storm=fb3(q*17.)*.52+fb3(q*70.)*.32+fb3(q*261.)*.16;
  float clouds=smoothstep(.47,.67,storm+flow*.092-.037);
  vec3 cloudColor=mix(vec3(.018,.035,.071),vec3(.96,.975,1.),light)*(.49+.55*sat(day));
  vec3 col=mix(night,surface*(.41+.76*sat(day)),light);
  col=mix(col,cloudColor,clouds*.94);
  col+=vec3(.034,.12,.246)*(.23+.82*rim)*light;
  col+=vec3(.16,.42,.76)*power(rim,2.4)*(.13+.9*light);
  col+=vec3(.75,.82,1.)*power(rim,9.)*light;
  col+=vec3(.82,.33,.06)*exp(-abs(day+.052)*12.)*power(rim,2.);
  gl_FragColor=vec4(col,1.);
}`

// Camera-facing radiance field. Depth testing lets planets eclipse the corona.
export function halo(parent,radius,tint,falloff=3,opacity=1){
  const u={tint:{value:V(...tint)},falloff:{value:falloff},strength:{value:opacity},span:{value:radius}}
  const obj=mesh(parent,quad,shader(`
    uniform vec3 tint;
    uniform float strength,falloff;
    void main(){
      vec2 p=st*2.-1.;
      float r=length(p);
      float profile=exp(-falloff*r)*(1.-smoothstep(.74,1.,r));
      gl_FragColor=vec4(tint,profile*strength);
    }`,u,{transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:varyings+`
      uniform float span;
      void main(){
        st=uv;
        vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);
        gl_Position=projectionMatrix*(c+vec4(position.xy*span,0.,0.));
      }`}))
  obj.frustumCulled=false
  return obj
}
export function stardust(scene,count,seed,radius,depth=0){
  const rand=random(seed),pos=[],values=[]
  for(let i=0;i<count;i++){
    const a=rand()*TAU,r=radius*(1.-depth*rand()),y=rand()*2-1,k=Math.sqrt(1-y*y)
    pos.push(r*k*Math.cos(a),r*y,r*k*Math.sin(a))
    values.push(rand(),rand(),rand())
  }
  const exposure={value:1}
  const stars=points(scene,pos,{data:[values,3]},`
    attribute vec3 data;
    varying vec3 tint;
    uniform float gain;
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*v;
      float bright=pow(data.x,12.);
      float pulse=.91+.09*sin(time*1.41+data.y*238.);
      tint=mix(vec3(.58,.78,1.),vec3(1.,.78,.53),smoothstep(.56,.96,data.y))*(.21+bright*1.95)*pulse*gain;
      gl_PointSize=clamp(pixelScale*.0017+bright*pixelScale*.004,1.,11.);
    }`,`
    varying vec3 tint;
    void main(){
      float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(tint,exp(-r*r*6.)+.11*exp(-r*3.));
    }`,{gain:exposure})
  stars.gain=exposure
  return stars
}
const nebula=`
uniform float phase;
void main(){
  vec2 p=(st-.5)*vec2(aspect,1.);
  p.y+=p.x*.37+.26+.14*phase;
  float n=fbm(p*3.+phase*.22);
  float m=fbm(p*6.+n*2.);
  float dust=fbm(p*29.+vec2(4.*m,1.3*n));
  float line=exp(-abs(p.y+.53*(n-.5))*6.);
  vec3 c=vec3(.006,.011,.029);
  c+=mix(vec3(.083,.136,.26),vec3(.3,.15,.14),m)*line*(m*.39+dust*.42)*n;
  c+=vec3(.036,.054,.084)*pow(m,2.);
  gl_FragColor=vec4(c,1.);
}`
const plasma=`
void main(){
  vec3 n=normalize(norm);
  vec3 v=normalize(cameraPosition-world);
  float limb=power(1.-dot(n,v),2.);
  float gas=fb3(local*13.+time*.22);
  float flame=fb3(local*48.+gas*3.+time*.18);
  vec3 color=mix(vec3(1.,.35,.025),vec3(1.35,1.14,.65),flame+.4*gas);
  color+=vec3(.11,.23,.09)*limb;
  gl_FragColor=vec4(color,1.);
}`
const planetShader=`
uniform vec3 hue;
uniform float style;
void main(){
  vec3 N=normalize(norm),V=normalize(cameraPosition-world);
  vec3 L=normalize(-world);
  float day=dot(N,L),rim=1.-sat(dot(N,V));
  vec3 p=local;
  float turbulent=fb3(p*6.);
  float detail=fb3(p*47.);
  float bands=noise2(vec2(p.y*27.+turbulent*1.57,2.))*.65+noise2(vec2(p.y*80.+detail*2.,1.))*.35;
  vec3 col=hue*(.46+.76*detail+.32*turbulent);
  if(style>0.){
    col=mix(hue*.67,hue*1.26,bands);
    col=mix(col,vec3(.97,.89,.79),smoothstep(.51,.81,bands)*.77);
    col*=.9+.20*detail;
    if(style==2.){
      float spot=length((p.xy-vec2(.24,-.24))*vec2(3.9,9.));
      col=mix(col,vec3(.76,.318,.158),.72*(1.-smoothstep(.55,1.,spot+.39*turbulent)));
    }
  }
  col*=.045+1.05*power(day,.64);
  col+=hue*.38*power(rim,2.)*sat(day+.5);
  col+=vec3(.038,.061,.10)*(.19+rim);
  gl_FragColor=vec4(col,1.);
}`
function body(parent,radius,color,style=0){
  return oval(parent,shader(planetShader,{hue:{value:V(...color)},style:{value:style}}),[0,0,0],[radius,radius,radius])
}
function saturnRing(parent){
  const mat=shader(`
    void main(){
      float r=length(local.xy);
      float f=noise2(vec2(r*156.,1.))*.34+noise2(vec2(r*38.,3.))*.48+.26;
      float shade=1.-.91*smoothstep(.82,.84,r)* (1.-smoothstep(.867,.88,r));
      float shadow=smoothstep(.38,.47,length(cross(local,normalize(vec3(-1.,.36,-.35)))));
      shade*=mix(1.,.22+.78*shadow,smoothstep(.1,.4,local.x));
      vec3 col=vec3(.87,.75,.56)*(.49+.63*f)*shade;
      gl_FragColor=vec4(col,f*.93);
    }`,{},{transparent:true,side:T.DoubleSide,depthWrite:false})
  const ring=mesh(parent,new T.RingGeometry(.58,1.07,192),mat)
  ring.rotation.x=-PI/2
}
function orbit(scene,radius){
  const geo=new T.BufferGeometry().setFromPoints(Array.from({length:384},(_,i)=>{
    const a=TAU*i/384
    return V(radius*Math.cos(a),0,radius*Math.sin(a))
  }))
  const mat=new T.LineBasicMaterial({color:0x9cbbe1,transparent:true,opacity:.31,depthWrite:false,blending:T.AdditiveBlending})
  const path=new T.LineLoop(geo,mat)
  scene.add(path)
  return path
}
export function solar(){
  const view=setup(38,.002,1400),{scene}=view
  const phase={value:0}
  sky(scene,nebula,{phase})
  const stars=stardust(scene,47000,47,670,.78)
  const sun=group(scene)
  oval(sun,shader(plasma),[0,0,0],[.95,.95,.95])
  halo(sun,8,[1.,.36,.063],6,1.31)
  halo(sun,3.8,[1.,.54,.15],5.3,1.88)
  const shafts=mesh(sun,quad,shader(`
    void main(){
      vec2 p=(st-.5)*2.;
      float r=length(p),a=atan(p.y,p.x);
      float ray=fbm(vec2(a*17.,r*3.-time*.56));
      float hot=exp(-max(0.,r-.396)*(13.+15.*ray));
      gl_FragColor=vec4(1.,.53,.125,hot*(ray+.24));
    }`,{},{transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  shafts.scale.setScalar(2.4)
  const earth=group(scene)
  const sunDirection={value:V(.81,.43,.27).normalize()}
  const globe=oval(earth,shader(earthShader,{atlas:{value:geography()},sunDirection}),[0,0,0],[.119,.119,.119],new T.SphereGeometry(1,128,96))
  const atmosphere=oval(earth,shader(`
    uniform vec3 sunDirection;
    void main(){
      vec3 N=normalize(norm),V=normalize(cameraPosition-world);
      float day=smoothstep(-.37,.54,dot(sunDirection,N));
      float d=length(cross(V,N))*1.13;
      float glow=exp(-max(0.,d-1.)*39.)*smoothstep(1.13,1.,d);
      gl_FragColor=vec4(.19,.54,1.,glow*(.066+.66*day));
    }`,{sunDirection},{side:T.BackSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false}),[0,0,0],[.13447,.13447,.13447])
  const moon=body(earth,.029,[.59,.582,.557])
  const planets=[
    [1.73,.06,[.67,.61,.52],0,2.85],
    [2.67,.10,[.98,.68,.26],1,5.52],
    [3.98,.119,null,0,3.62],
    [5.06,.1,[.93,.36,.19],0,.55],
    [7.03,.62,[.86,.655,.46],2,2.62],
    [9.18,.455,[.95,.794,.49],1,.79],
    [11.36,.25,[.28,.8,.91],1,4.0],
    [13.05,.247,[.125,.32,.92],1,5.52]
  ].map(([distance,radius,hue,style,offset],i)=>{
    const node=hue?group(scene):earth
    if(hue)body(node,radius,hue,style)
    if(i===5){saturnRing(node);node.rotation.z=.38}
    return {node,distance,offset,path:orbit(scene,distance)}
  })
  const dust=[],rand=random(374)
  for(let i=0;i<9800;i++){
    const r=5.56+rand()*.83,a=rand()*TAU
    dust.push(r*Math.cos(a),rand()*.28-.14,r*Math.sin(a))
  }
  const belt=points(scene,dust,{},`
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(pixelScale*.029/max(1.,-v.z),.66,4.);
    }`,`void main(){gl_FragColor=vec4(.72,.613,.50,.32*smoothstep(4.44,4.84,progress)*(1.-smoothstep(.1,.5,length(gl_PointCoord-.5))));}`)
  view.update=(p,t,mx,my)=>{
    const u=p-4,solarView=smooth(.3,1,u)
    const framing=Math.max(1,.93/common.aspect.value)
    const phaseTime=7.6*Math.max(0,u)+t*.027
    for(const object of planets){
      const {node,distance,offset,path}=object
      if(node!==earth) node.scale.setScalar(Math.max(.0001,smooth(.36,.79,u)))
      const angle=offset+(phaseTime-7.6)*Math.pow(distance,-1.5)
      node.position.set(Math.cos(angle)*distance,0,Math.sin(angle)*distance)
      path.material.opacity=.29*smooth(.28,.91,u)*(1.-smooth(1.05,1.5,u))
    }
    belt.rotation.y=-phaseTime*.07
    moon.position.set(-.244*Math.cos(.037*t+.12),.086,-.27*Math.sin(.037*t+.12))
    globe.rotation.order='ZXY'
    globe.rotation.set(.47+.06*my,-1.75+t*.011+u*.36,-.255)
    const direction=V(.87,.47,.23).normalize()
    sunDirection.value.copy(direction).lerp(earth.position.clone().negate().normalize(),solarView).normalize()
    const wide=Math.max(1,1.51/common.aspect.value)
    const start=.119+(.508*framing-.119)*Math.exp(6.7*Math.min(0,u))
    const end=21.25*wide
    const radius=start*Math.pow(end/start,Math.max(0,u))
    const center=earth.position.clone().multiplyScalar(1.-solarView)
    const pitch=.057+.28*solarView+.12*my+.24*smooth(1,1.8,u)
    const yaw=.32*mx+.22*Math.sin(PI*clamp(u))-.24*smooth(1.,1.67,u)
    const eye=V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(radius).add(center)
    sun.visible=u>.23
    phase.value=u
    stars.gain.value=(.85+solarView*.25)*(1.-smooth(1.09,1.56,u))
    stars.rotation.y=.001*t+u*.009
    view.camera.near=Math.max(.0003,radius*.001)
    view.camera.far=Math.max(1100,radius*3)
    aim(view,eye,center)
    shafts.quaternion.copy(view.camera.quaternion)
  }
  return view
}
