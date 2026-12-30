import * as T from 'three'
import {V,PI,TAU,setup,aim,common,mesh,shader,quad,sky,points,random,smooth,clamp,mix,group} from './core.js'
import {halo,stardust} from './space.js'

const spiral=`
void main(){
  vec2 p=local.xy;
  float r=length(p);
  float a=atan(p.y,p.x);
  float twist=4.75*log(1.+r*3.1);
  float n=fbm(p*13.4);
  mat2 m=mat2(cos(twist),-sin(twist),sin(twist),cos(twist));
  vec2 q=m*p;
  float lane=fbm(q*9.+n*.42);
  float vein=fbm(q*61.+n*1.16+lane*2.);
  float grain=fbm(p*235.+lane*5.);
  float swirl=a-twist+(n-.5)*.49+(lane-.5)*.59;
  float arm=.5+.5*cos(4.*swirl);
  float gas=power(arm,2.2)*.71+.28*power(.5+.5*cos(8.*swirl-.87),2.);
  float knots=smoothstep(.22,.85,vein*.73+grain*.36);
  float dust=1.-.84*smoothstep(.51,.81,lane*.75+vein*.32);
  float cloud=(.05+gas*.94)*(.12+1.6*knots*knots)*dust;
  vec3 cool=mix(vec3(.11,.22,.59),vec3(.56,.78,1.),knots);
  cool+=vec3(.71,.096,.27)*power(smoothstep(.39,.73,grain*lane+.18),2.);
  vec3 color=mix(vec3(1.,.51,.19),cool,smoothstep(.04,.46,r))*cloud;
  color+=vec3(.23,.36,.83)*smoothstep(.42,.85,vein)*gas*.43;
  color+=vec3(1.,.59,.23)*exp(-r*9.)*(.46+.76*dust);
  color+=vec3(1.,.89,.67)*exp(-r*27.)*1.6;
  float alpha=1.-smoothstep(.47,1.,r);
  gl_FragColor=vec4(color,alpha);
}`
const starGlow=`
  varying vec3 hue;
  varying float flare;
  void main(){
    vec2 p=abs(gl_PointCoord-.5)*2.;
    float d=length(p);
    float s=exp(-d*d*8.)+.22*exp(-d*3.);
    s+=flare*(exp(-44.*min(p.x,p.y))*.89*exp(-2.*d)+.27*exp(-4.*d));
    gl_FragColor=vec4(hue,s*(1.-smoothstep(.78,1.,d)));
  }`
function spiralPoints(parent,rand){
  const pos=[],data=[]
  const gaussian=()=>rand()+rand()+rand()-1.5
  for(let i=0;i<139000;i++){
    const r=rand()**1.29*.96
    const a=4.75*Math.log(1+3.1*r)+(i%4)*PI/2+gaussian()*(.27+.11*(1-r))
    const offset=i%5===0?.12:.033
    const width=.011+.046*Math.exp(-r*10.)
    const size=rand()
    const x=r*Math.cos(a)+gaussian()*offset,y=r*Math.sin(a)+gaussian()*offset
    pos.push(x,y,gaussian()*width*(i%9===1?4:1))
    data.push(r,rand(),size)
  }
  return points(parent,pos,{seed:[data,3]},`
    attribute vec3 seed;
    varying vec3 hue;
    varying float flare;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*view;
      float d=max(.03,-view.z);
      float shine=pow(seed.z,9.);
      vec3 cold=mix(vec3(.31,.52,1.),vec3(.98,.91,.96),pow(seed.y,3.));
      if(seed.y<.05)cold=vec3(1.,.19,.33);
      vec3 warm=mix(vec3(1.,.47,.15),vec3(1.,.96,.81),seed.y);
      hue=mix(warm,cold,smoothstep(.06,.47,seed.x));
      hue*=.085+shine*.62;
      hue*=1.-smoothstep(.49,1.,seed.x);
      hue*=min(1.2,2.85/d);
      flare=smoothstep(.996,1.,seed.z);
      gl_PointSize=clamp(pixelScale*(.0011+.0018*shine+.01*flare)/pow(d*.51,.75),1.,36.);
    }`,starGlow)
}
function deepBackground(scene){
  sky(scene,`
  void main(){
    vec2 p=(st-.5)*vec2(aspect,1.);
    float n=fbm(p*3.+vec2(.26*progress,.18));
    float m=fbm(p*6.+n*1.77);
    float k=fbm(p*18.+m);
    vec3 col=vec3(.007,.009,.021);
    col+=mix(vec3(.059,.14,.27),vec3(.24,.065,.19),n)*m*m*k*.81;
    gl_FragColor=vec4(col,1.);
  }`)
}
export function galaxy(){
  const view=setup(49,.002,340)
  const {scene}=view,rand=random(9583)
  deepBackground(scene)
  const disk=group(scene)
  const gas=mesh(disk,quad,shader(spiral,{},{side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  const stars=spiralPoints(disk,rand)
  const bulge=halo(disk,.48,[1.,.56,.19],6,.72)
  const core=halo(disk,.126,[1.,.85,.61],4.,1.36)
  const backdrop=stardust(scene,69000,403,90,.98)
  const nearby=stardust(scene,3100,152,1.71,.98)
  const pin=group(disk,-.375,.246,0)
  halo(pin,.006,[1.,.91,.54],5,1.58)
  const home=halo(pin,.032,[1.,.54,.17],6,.71)
  view.update=(p,t,mx,my)=>{
    const u=p-6
    const lift=smooth(-.69,.06,u)
    const framing=Math.max(1,1.48/common.aspect.value)
    const d=1.61*Math.pow(framing,lift)*Math.exp(u*(u<0?5.07:4.46))
    disk.rotation.z=t*.013+.69-u*.42
    const center=pin.getWorldPosition(V()).multiplyScalar(1-lift)
    const angle=mix(1.46,.92,lift)+my*.23-.41*smooth(0,.69,u)
    const eye=V(Math.sin(mx*.3),-Math.sin(angle),Math.cos(angle)).normalize().multiplyScalar(d).add(center)
    aim(view,eye,center)
    view.camera.rotateZ(-.32+.24*u)
    home.material.uniforms.strength.value=1.57*(1-smooth(-.46,0,u))
    gas.material.visible=p>5.09
    backdrop.gain.value=.78*(1.-smooth(.08,.58,u))
    nearby.gain.value=1.-smooth(.05,.42,u)
    nearby.rotation.x=.002*t
  }
  return view
}

// A spatial network: each node connects to its nearest clusters. A curved
// filament is sampled around that edge, with compact knots near the ends.
function cosmicWeb(parent,rand){
  const nodes=[V(0,0,0)],stars=[],seeds=[],clouds=[],values=[]
  for(let j=0;j<390;j++){
    const p=V(rand()*2-1,rand()*2-1,rand()*2-1)
    if(p.length()<1)nodes.push(p)
  }
  for(const [index,start] of nodes.entries()){
    const sorted=nodes.map((p,id)=>({p,id,d:start.distanceTo(p)})).sort((a,b)=>a.d-b.d)
    for(const {p:end,id,d} of sorted.slice(1,6)){
      if(id<index||d>.46)continue
      const color=rand()
      const v=V(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(d*.57)
      const mid=start.clone().lerp(end,.5).add(v)
      const path=new T.QuadraticBezierCurve3(start,mid,end)
      const samples=142+Math.floor(rand()*229)
      for(let j=0;j<samples;j++){
        const fraction=rand()
        const p=path.getPoint(fraction)
        const spread=.005+.044*rand()**3
        p.x+=spread*(rand()+rand()-1)
        p.y+=spread*(rand()+rand()-1)
        p.z+=spread*(rand()+rand()-1)
        const knot=Math.pow(Math.abs(fraction-.5)*2,6.)
        stars.push(p.x,p.y,p.z)
        seeds.push(color,rand(),knot)
        if(j%8===0){
          clouds.push(p.x,p.y,p.z)
          values.push(color,rand(),knot)
        }
      }
    }
  }
  points(parent,clouds,{seed:[values,3]},`
    attribute vec3 seed;
    varying vec3 cloud;
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*v;
      float d=max(.04,-v.z);
      cloud=mix(vec3(.027,.073,.18),vec3(.161,.05,.13),seed.x)*(.077+seed.z*.108);
      cloud+=seed.z*vec3(.022,.021,.017);
      gl_PointSize=clamp(pixelScale*(.049+.103*seed.y)/d,2.,142.);
    }`,`
    varying vec3 cloud;
    void main(){
      float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(cloud,exp(-r*r*5.));
    }`)
  points(parent,stars,{seed:[seeds,3]},`
    attribute vec3 seed;
    varying vec3 hue;
    varying float flare;
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*v;
      float d=max(.02,-v.z);
      float shine=pow(seed.y,12.);
      flare=smoothstep(.994,1.,seed.y);
      hue=mix(vec3(.31,.56,1.),vec3(1.,.45,.19),seed.x);
      hue=mix(hue,vec3(1.,.91,.72),seed.z*.71);
      hue*=(.093+.75*shine+.17*seed.z)*min(1.,2.46/d);
      gl_PointSize=clamp(pixelScale*(.0028+.003*shine+.012*flare)/d,1.,44.);
    }`,starGlow)
}
export function universe(){
  const view=setup(53,.002,250),{scene}=view
  deepBackground(scene)
  const web=group(scene)
  cosmicWeb(web,random(579))
  const backdrop=stardust(scene,32000,77,80,.97)
  // Small disks at different orientations are resolved as the camera passes.
  const rand=random(6355),pos=[],seeds=[]
  for(let i=0;i<2900;i++){
    const v=V(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(1.77)
    if(v.length()>1)continue
    pos.push(...v.toArray())
    seeds.push(rand(),rand(),rand())
  }
  points(web,pos,{seed:[seeds,3]},`
    attribute vec3 seed;
    varying vec3 info;
    void main(){
      info=seed;
      vec4 v=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(pixelScale*(.006+.04*pow(seed.y,5.))/max(.05,-v.z),1.,146.);
    }`,`
    varying vec3 info;
    void main(){
      float a=info.x*6.28;
      vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*(gl_PointCoord-.5)*2.;
      p.y*=1.+info.z*2.;
      float r=length(p),angle=atan(p.y,p.x);
      float arc=.5+.5*cos(angle*2.-log(r+.1)*5.);
      vec3 c=mix(vec3(.32,.54,.97),vec3(.95,.49,.21),info.y);
      c*=exp(-r*3.2)*arc;
      c+=vec3(1.,.85,.66)*exp(-r*9.);
      gl_FragColor=vec4(c,1.-smoothstep(.62,1.,r));
    }`)
  view.update=(p,t,mx,my)=>{
    const u=p-7
    const framing=Math.max(1,1./common.aspect.value)
    const d=2.27*framing*Math.exp(u*(u<0?4.7:2.55))
    web.rotation.set(-.19+.23*my,.24+mx*.27+t*.012+.5*u,.22*u)
    backdrop.gain.value=.78*(1.-smooth(0,.5,u))
    aim(view,V(.042*mx,.056*my,d),V())
  }
  return view
}
