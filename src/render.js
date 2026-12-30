import * as T from 'three'
import {common,quad,mesh,shader,varyings} from './core.js'

const screenVertex=varyings+`
void main(){ st=uv;gl_Position=vec4(position,1.); }`
const composite=`
uniform sampler2D a,b,za,zb;
uniform vec4 focusA, focusB;
uniform float blend, speed, mode;
uniform vec2 texel;
vec3 lens(sampler2D image, sampler2D depthTex, vec4 focus, vec2 p){
  vec3 c=texture2D(image,p).rgb;
  float d=texture2D(depthTex,p).x;
  float z=focus.x*focus.y/(focus.y-d*(focus.y-focus.x));
  float coc=clamp(abs(z-focus.z)/max(z,.001)-.075,0.,1.)*focus.w;
  float blur=min(coc*.013,.025);
  vec2 trail=(p-.5)*speed*.046;
  if(blur>.00065||dot(trail,trail)>.000001){
    float total=1.;
    vec2 spiral=vec2(.0,1.);
    for(int i=0;i<15;i++) {
      spiral=mat2(-.737,.676,-.676,-.737)*spiral;
      float t=(float(i)+.5)/15.;
      vec2 offset=spiral*sqrt(t)*blur/vec2(aspect,1.)+trail*(t-.5);
      vec3 v=texture2D(image,p+offset).rgb;
      float weight=1.+max(0.,dot(v,vec3(.33))-.6)*2.1;
      float sampleDepth=texture2D(depthTex,p+offset).x;
      float diff=(d-sampleDepth)*focus.z/focus.x;
      weight*=1.-smoothstep(.09,.29,diff)*smoothstep(.0006,.003,blur);
      c+=v*weight;
      total+=weight;
    }
    c/=total;
  }
  // Depth differences at three radii reveal contact shadows under eaves,
  // furniture legs and the edges of overlapping facade panels.
  if(progress>1.3 && progress<3.42 && d<.99999){
    vec2 sampleRay=vec2(1.,0.);
    float occlusion=0.;
    float separation=focus.x/max(z,.0001);
    for(int k=0;k<12;k++){
      sampleRay=mat2(-.737,.676,-.676,-.737)*sampleRay;
      float width=(2.+float(k)*1.24)*pixelScale/1000.;
      float back=texture2D(depthTex,p+texel*sampleRay*width).x;
      float delta=(d-back)/max(.000001,separation);
      occlusion+=smoothstep(.004,.023,delta)*(1.-smoothstep(.04,.18,delta));
    }
    c*=1.-occlusion*.045*smoothstep(1.3,1.6,progress)*(1.-smoothstep(3.,3.42,progress));
  }
  return c;
}
void main(){
  vec2 xy=(st-.5)*vec2(aspect,1.);
  float d=length(xy);
  float intensity=4.*blend*(1.-blend);
  vec3 c=lens(a,za,focusA,st);
  if(blend>0.){
    vec3 next=lens(b,zb,focusB,st);
    float w=blend+intensity*(d-.38)*.98;
    if(mode==2.){
      // Project the whole cosmic web into the curved pupil of the ant.
      float radius=.0432/(focusB.z+.002);
      float pupil=1.-smoothstep(.77,1.04,d/radius);
      float end=smoothstep(.72,1.,blend);
      c=mix(next,c+next*end,pupil*(1.-end));
    }else if(mode==3.){
      c=mix(c,next,smoothstep(.01,.99,w));
      c+=min(c,next)*.49*intensity;
    }else if(mode==1.){
      float cloud=fbm(xy*(2.+blend*4.)+vec2(time*.02,3.));
      w+=intensity*(cloud-.5);
      c=mix(c,next,smoothstep(.08,.92,w));
      c=mix(c,vec3(.83,.88,.96),intensity*smoothstep(.22,.73,cloud)*.83);
    }else{
      c=mix(c,next,smoothstep(.07,.93,w));
    }
  }
  float corner=dot(st-.5,st-.5);
  c*=1.-corner*.72;
  c+=.022*(hash12(gl_FragCoord.xy)-.5);
  gl_FragColor=vec4(c,1.);
}`
function target(){
  const rt=new T.WebGLRenderTarget(2,2,{depthTexture:new T.DepthTexture(2,2)})
  return rt
}
export function renderer(canvas) {
  const gl=new T.WebGLRenderer({canvas,alpha:false,antialias:false,powerPreference:'high-performance'})
  gl.autoClear=true
  const rtA=target(),rtB=target()
  const post=new T.Scene(),ortho=new T.Camera()
  const u={
    a:{value:rtA.texture},b:{value:rtB.texture},za:{value:rtA.depthTexture},zb:{value:rtB.depthTexture},
    focusA:{value:new T.Vector4()},focusB:{value:new T.Vector4()},
    blend:{value:0},speed:{value:0},mode:{value:0},texel:{value:new T.Vector2()}
  }
  mesh(post,quad,shader(composite,u,{vertexShader:screenVertex,depthTest:false,depthWrite:false})).frustumCulled=false
  let moving=false,quality=1
  const touch=matchMedia('(pointer:coarse)').matches
  function resize() {
    const w=innerWidth,h=innerHeight
    const pixelBudget=touch?1370000:2500000
    const scale=Math.min(devicePixelRatio*1.24,2.35,Math.sqrt(pixelBudget/Math.max(1,w*h)))*quality
    const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
    gl.setSize(width,height,false)
    common.aspect.value=width/height
    common.pixelScale.value=height
    rtA.setSize(width,height)
    rtB.setSize(width,height)
    u.texel.value.set(1/width,1/height)
  }
  resize()
  addEventListener('resize',resize)
  function draw(view,rt,params) {
    const {camera,scene,focus,aperture}=view
    view.prepare?.(gl)
    params.set(camera.near,camera.far,focus,aperture)
    gl.setRenderTarget(rt)
    gl.render(scene,camera)
  }
  return (first,second,blend=0,speed=0,mode=0)=>{
    if(!moving&&speed>.18){ moving=true;quality=.71;resize() }
    else if(moving&&speed<.025){ moving=false;quality=1;resize() }
    draw(first,rtA,u.focusA.value)
    if(second)draw(second,rtB,u.focusB.value)
    u.blend.value=blend
    u.speed.value=speed
    u.mode.value=mode
    gl.setRenderTarget(null)
    gl.render(post,ortho)
  }
}
