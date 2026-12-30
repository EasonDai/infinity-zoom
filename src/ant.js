import * as T from 'three'
import {V, PI, TAU, group, oval, mesh, shader, branch, lathe, smallSphere, random} from './core.js'

const cuticle=`
uniform vec3 tint;
uniform float rough;
void main(){
  vec3 N=normalize(norm), V=normalize(cameraPosition-world);
  vec3 R=reflect(-V,N);
  vec3 sun=normalize(vec3(.68,.62,-.52));
  float k=power(1.-abs(dot(V,N)),2.7);
  float fleck=noise3(165.*world);
  float grain=.78+.32*fleck;
  vec3 color=tint*(.3+.7*sat(dot(N,vec3(.6,.65,.2))))*grain;
  color+=vec3(.012,.017,.016)*sat(N.y+.6);
  vec3 amber=vec3(1.,.57,.2);
  float edge=sat(dot(N,sun)*1.5+.17);
  color+=tint*edge*edge*1.9;
  // Broad cool canopy reflections and a narrow, warm backlight.
  float stripe=smoothstep(.48,.94,R.y+.23*R.z);
  color+=vec3(.23,.26,.255)*stripe*grain*(.48+.52*noise3(R*6.));
  color+=vec3(.20,.25,.27)*power(dot(R,normalize(vec3(-.8,.38,.25))),12.)*grain;
  color+=amber*power(dot(R,sun),rough)*2.*grain;
  color+=vec3(.9,.76,.54)*power(dot(R,normalize(vec3(.2,.95,.65))),rough*1.7)*grain*.69;
  color+=vec3(.16,.29,.07)*power(-R.y,2.)*.37;
  color+=k*(vec3(.26,.31,.25)+edge*amber*1.5)*(.84+.4*fleck);
  color+=power(edge,6.)*vec3(.14,.05,.015);
  gl_FragColor=vec4(color,1.);
}`
const shell=(r,g,b,s)=>shader(cuticle,{tint:{value:V(r,g,b)},rough:{value:s}})
const compound=`
uniform float reveal;
void main(){
  vec3 N=normalize(norm),V=normalize(cameraPosition-world);
  float nd=abs(dot(N,V));
  vec2 p=local.xy;
  float r=length(p);
  float a=atan(p.y,p.x);
  // Radial iridescent fibers embedded beneath a faceted cornea.
  float q=fbm(vec2(a*34.,r*3.));
  float ray=fbm(vec2(a*170.+q*9.,r*11.));
  float b=fbm(vec2(a*11.+q*3.,r*6.-time*.04));
  float slit=.225+.008*sin(time*.56);
  float edge=slit+.14+.12*q+.04*ray;
  float iris=smoothstep(slit,slit+.014,r)*(1.-smoothstep(.65,.99,r));
  float rim=exp(-35.*abs(r-edge));
  vec3 color=vec3(.012,.02,.027);
  vec3 silk=mix(vec3(.048,.18,.22),vec3(.46,.83,.81),q*b);
  silk=mix(silk,vec3(.9,.5,.16),smoothstep(.7,.23,r)*(.44+.6*b));
  silk*=.14+1.6*ray*ray+.94*q*b;
  silk+=vec3(.6,.36,.14)*rim*ray;
  silk+=vec3(.78,.59,.27)*exp(-28.*abs(r-slit))*(.35+ray);
  float streak=power(noise2(vec2(a*325.,r*2.)),8.);
  silk+=streak*vec3(.55,.57,.45);
  color+=silk*iris*(.19+.97*reveal);
  vec2 sparkle=abs(p);
  float glint=exp(-r*100.)+.51*exp(-min(sparkle.x,sparkle.y)*360.-r*19.);
  color+=vec3(.69,.85,1.)*glint*reveal;
  vec2 h=p*23.;
  vec2 k=vec2(1.,1.732);
  vec2 f=mod(h,k)-k*.5,g=mod(h+k*.5,k)-k*.5;
  vec2 v=dot(f,f)<dot(g,g)?f:g;
  float d=max(abs(v.x),dot(abs(v),vec2(.5,.866)));
  float facet=smoothstep(.43,.50,d);
  color*=1.-facet*(.35-.23*reveal);
  color+=.045*(1.-reveal)*hash12(h-v)*smoothstep(.2,.6,r);
  vec3 reflection=reflect(-V,normalize(N+vec3(.065*v,0.)*(1.-reveal)));
  float spec=power(dot(reflection,normalize(vec3(.28,.94,.42))),42.);
  color+=vec3(1.,.94,.8)*spec*(1.1-.66*reveal);
  color+=vec3(.26,.39,.48)*power(dot(reflection,normalize(vec3(-.78,.6,.02))),9.);
  color+=vec3(.68,.57,.34)*power(1.-nd,3.);
  gl_FragColor=vec4(color,1.);
}`

function addBristles(parent,center,radii,count,rand) {
  const positions=[], colors=[]
  for(let i=0;i<count;i++){
    const t=TAU*rand(), b=Math.acos(2*rand()-1)
    const n=V(Math.sin(b)*Math.cos(t),Math.cos(b),Math.sin(b)*Math.sin(t))
    const base=n.clone().multiply(V(...radii)).multiplyScalar(.98).add(V(...center))
    const tip=base.clone().addScaledVector(n,.022+rand()*.036)
    tip.x-=.017
    positions.push(...base.toArray(),...tip.toArray())
    const light=.15+.66*Math.max(0,n.y+.22*n.x)
    colors.push(.08,.04,.01,light,.8*light,.48*light)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  parent.add(new T.LineSegments(geometry,new T.LineBasicMaterial({
    vertexColors:true,transparent:true,opacity:.48,depthWrite:false
  })))
}
export function ant(parent) {
  const rand=random(442)
  const insect=group(parent)
  const jet=shell(.047,.023,.018,31)
  const brown=shell(.155,.047,.014,27)
  const leg=shell(.115,.036,.012,43)
  const dark=shell(.036,.015,.009,52)
  const joint=shell(.24,.083,.019,36)
  const abdomen=group(insect,-1.02,.82,0)
  abdomen.rotation.z=-.16
  // Overlapping plates of the gaster, waist node and thoracic segments.
  lathe(abdomen,jet,[[-.68,0],[-.62,.13],[-.49,.26],[-.41,.307],[-.4,.293],
    [-.38,.32],[-.18,.394],[-.13,.395],[-.12,.383],[-.106,.402],
    [.07,.413],[.181,.396],[.186,.378],[.2,.395],[.38,.338],[.53,.22],[.594,.09],[.6,0]],[0,0,0])
  addBristles(abdomen,[-.024,0,0],[.658,.415,.413],420,rand)
  oval(insect,dark,[-.36,.69,0],[.23,.087,.082])
  oval(insect,brown,[-.305,.765,0],[.105,.149,.125]).rotation.z=.4
  lathe(insect,brown,[[-.27,0],[-.22,.122],[-.146,.175],[-.05,.174],[.04,.154],
    [.17,.20],[.235,.203],[.246,.19],[.265,.207],[.411,.238],[.54,.214],[.65,.116],[.68,0]],[0,.766,0]).rotation.z=.09
  oval(insect,jet,[.691,.802,0],[.203,.13,.153])
  addBristles(insect,[.4,.8,0],[.24,.244,.24],85,rand)

  const head=group(insect,1.075,.725,0)
  const skull=lathe(head,jet,[[-.391,0],[-.36,.148],[-.31,.25],[-.208,.328],
    [-.04,.354],[.112,.332],[.26,.26],[.35,.162],[.36,0]],[0,0,0])
  skull.scale.z=.93
  addBristles(head,[-.035,0,0],[.37,.357,.331],190,rand)
  const reveal={value:0}
  let portal
  const feelers=[]
  for (const side of [-1,1]) {
    const eye=oval(head,shader(compound,{reveal}),[.034,.074,side*.304],[.114,.121,.066],new T.SphereGeometry(1,96,64))
    eye.rotation.y=side*.125
    if(side===1) portal=eye
    // Serrated mandibles.
    branch(head,brown,[[.234,-.12,side*.105],[.33,-.166,side*.135],
      [.416,-.237,side*.084],[.45,-.239,side*.013]],[.094,.079,.039,.004])
    branch(head,dark,[[.295,-.16,side*.07],[.293,-.252,side*.068],[.343,-.3,side*.032]],[.036,.019,.002])
    const base=group(head,.281,.082,side*.135)
    oval(base,joint,[0,0,0],[.055,.058,.056],smallSphere)
    const end=side===1?[.47,.63,.27]:[.17,.83,-.23]
    branch(base,leg,[[0,0,0],[end[0]*.37,end[1]*.37,end[2]*.4],end],[.02,.018,.026])
    const flag=group(base,...end)
    oval(flag,joint,[0,0,0],[.027,.026,.026],smallSphere)
    const feeler=[]
    for(let j=0;j<=11;j++){
      const t=j/11
      const p=[t*(side===1?.74:.66),.65*t-.69*t*t,side*.31*t]
      feeler.push(p)
      if(j>0)oval(flag,brown,p,[.022,.016,.016],smallSphere)
    }
    branch(flag,leg,feeler,feeler.map((_,j)=>j===11?.01:.015),8)
    feelers.push({base,flag,side})
  }
  // Each leg follows the coxa, trochanter, femur, tibia and articulated tarsus.
  const feet=[]
  for(const side of [-1,1]){
    const far=side<0
    const data=[
      [-.078,far?-.88:-.713,1.00,far?-1.80:-1.49, .82,-1],
      [.21,far?.12:.046,.773,far?-.40:.363,1.23,far?-1:1],
      [.479,far?.89:.78,.562,far?1.75:1.409,.74,1]
    ]
    for(const [root,knee,height,ankle,depth,sign] of data){
      const z=side*depth
      const c=[root,.67,side*.112], hip=[root+.025*sign,.542,.335*side]
      const k=[knee,height,.63*z]
      const toe=[ankle,.04-.036*z*z,z]
      branch(insect,brown,[c,hip],[.082,.048])
      oval(insect,joint,hip,[.062,.056,.054],smallSphere)
      branch(insect,leg,[hip,[mixCoord(hip[0],knee,.36),mixCoord(.542,height,.38),mixCoord(hip[2],k[2],.38)],k],[.041,.071,.037])
      oval(insect,dark,k,[.048,.049,.045],smallSphere)
      branch(insect,leg,[k,[mixCoord(knee,ankle,.48),height*.50+.043,.876*z],toe],[.031,.04,.021])
      oval(insect,joint,toe,[.026,.031,.03],smallSphere)
      const p=[ankle+.153*sign,-.036*z*z+.008,z+.043*side]
      branch(insect,brown,[toe,p,[ankle+.25*sign,p[1]+.007,p[2]],[ankle+.27*sign,p[1]-.013,z]],[.023,.015,.011,.002],8)
      feet.push(new T.Vector2(p[0],p[2]))
    }
  }
  function animate(t,zoom) {
    reveal.value=zoom
    head.rotation.z=-.39+.023*Math.sin(1.58*t)
    abdomen.rotation.z=-.16+.013*Math.sin(2.9*t)
    for(const {base,flag,side} of feelers){
      base.rotation.z=.067*Math.sin(2.3*t+side)+.022*Math.cos(4.1*t)
      base.rotation.y=.105*Math.sin(1.68*t+side)
      flag.rotation.z=.12*Math.cos(t*2.57+side)+.06*Math.cos(t*4.6+side)
    }
  }
  return {insect,portal,feet,animate}
}
function mixCoord(a,b,t){ return a+(b-a)*t }
