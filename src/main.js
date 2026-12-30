import {renderer} from './render.js'
import {garden} from './garden.js'
import {house,city} from './land.js'
import {solar} from './space.js'
import {galaxy,universe} from './deep.js'
import {common,smooth,clamp,mix,TAU} from './core.js'
import {ambience} from './audio.js'

const chapters=[
  ['蚂蚁','Ant','一片草叶，便是它的整个世界。',.006],
  ['草坪','Meadow','露水还没落下，风已经穿过森林。',.5],
  ['小屋','Home','一扇窗里，亮着一个黄昏。',12],
  ['城市','City','万千盏灯，万千种生活。',24000],
  ['地球','Earth','从这里望去，我们共用一片海。',12742000],
  ['太阳系','Solar system','此刻的阳光，在八分钟前启程。',9e12],
  ['银河系','Milky Way','亿万颗恒星里，有一颗叫太阳。',9.46e20],
  ['宇宙','Universe','光走了百亿年，才抵达这里。',8.8e26],
  ['凝视','The eye','你望见的宇宙，也在望着你。',null]
]
const N=chapters.length
const wrap=x=>((x%N)+N)%N
const byId=id=>document.getElementById(id)
const canvas=byId('view')
const ruler=byId('ruler')
const measure=byId('measure')
const size=byId('size')
const hint=byId('hint')
const caption=document.querySelector('.caption')
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
const expand=byId('expand')
const audio=ambience(byId('sound'))
const locationValue=Number(location.hash.slice(1))
const start=Number.isFinite(locationValue)?wrap(locationValue):0
let position=start,target=start,stage=-1,t=0,lastInput=-1000
let pointerX=0,pointerY=0,mx=0,my=0,auto=false
const pages=[garden,house,city,solar,galaxy,universe]
const scenes=[]
const scene=i=>scenes[i]??=pages[i]()
// Windows overlap only while the camera crosses between coordinate systems.
const transitions=[
  [1.23,1.52,0],[2.28,2.64,0],[3.32,3.69,1],
  [5.18,5.54,3],[6.21,6.61,3],[7.25,8.19,2]
]
function trace(p){
  let index=transitions.findIndex(([,end])=>p<end)
  if(index<0)index=pages.length
  const [begin,end,mode]=transitions[index]||[9,10,0]
  const blend=smooth(begin,end,p)
  const left=scene(index%pages.length)
  const right=blend>0?scene((index+1)%pages.length):null
  left.update(index===pages.length?p-N:p,t,mx,my)
  if(right)right.update(index===pages.length-1?p-N:p,t,mx,my)
  return [left,right,blend,mode]
}
const units=[
  [9.46e23,'亿光年'],[9.46e19,'万光年'],[9.46e15,'光年'],[1.496e11,'AU'],
  [1e7,'万 km'],[1e3,'km'],[1,'m'],[.01,'cm'],[.001,'mm']
]
function label(p){
  if(p>7.065&&p<8.93)return '∞'
  const value=Math.min(p,7)
  const i=Math.floor(value)
  const scale=p>=8.93?chapters[0][3]:chapters[i][3]*Math.pow((chapters[i+1][3]||chapters[i][3])/chapters[i][3],value-i)
  const [ratio,name]=units.find(([n])=>scale>=n)||units[units.length-1]
  const m=scale/ratio
  const text=m>=100?Math.round(m).toLocaleString('en-US'):String(Math.round(m*10)/10)
  return text+' '+name
}
function updateLabels(p){
  const next=wrap(Math.round(p))
  if(stage!==next){
    stage=next
    const [cn,en,verse]=chapters[stage]
    byId('number').textContent=String(stage+1).padStart(2,'0')
    byId('english').textContent=en.toUpperCase()
    caption.querySelector('h1').textContent=cn
    byId('verse').textContent=verse
    stops.forEach((b,i)=>b.setAttribute('aria-current',String(i===stage)))
  }
  const fade=smooth(.3,.497,Math.abs(p-Math.round(p)))
  caption.style.opacity=String(1-fade)
  caption.style.transform='translateY('+fade*7+'px)'
  measure.style.top=100*(p<8?p/8:1-smooth(8,9,p))+'%'
  measure.style.opacity=String(1-.94*Math.sin(Math.max(0,p-8)*Math.PI))
  size.textContent=label(p)
}
function navigate(value) {
  target=value
  lastInput=performance.now()
  hint.classList.add('used')
  auto=false
}
function step(n){
  navigate(n>0?Math.floor(target+.04)+1:Math.ceil(target-.04)-1)
}
const stops=chapters.map(([name],index)=>{
  const button=document.createElement('button')
  const span=document.createElement('span')
  span.textContent=name
  button.append(span)
  button.style.top=100*index/(N-1)+'%'
  button.setAttribute('aria-label','前往'+name)
  button.addEventListener('click',()=>navigate(target-wrap(target)+index))
  ruler.append(button)
  return button
})
hint.addEventListener('click',()=>step(1))
addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey)return
  e.preventDefault()
  const delta=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?720:1)
  if(!delta)return
  const dir=Math.sign(delta)
  const origin=(target-position)*dir<-.02?position:target
  const increment=dir*Math.min(.29,Math.abs(delta)/828)
  navigate(position+Math.max(-1.35,Math.min(1.35,origin+increment-position)))
},{passive:false})
let drag=null
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0)return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,current:position}
  canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('lostpointercapture',()=>drag=null)
canvas.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'&&!reduced){
    pointerX=e.clientX/innerWidth*2-1
    pointerY=1-e.clientY/innerHeight*2
  }
  if(drag?.id===e.pointerId){
    const shift=(drag.y-e.clientY)/Math.min(innerHeight*.58,460)
    if(Math.abs(shift)>.004)navigate(drag.current+shift)
  }
})
canvas.addEventListener('pointerleave',()=>pointerX=pointerY=0)
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if(e.code==='Space'&&document.activeElement.matches('button:focus-visible'))return
  switch(e.code){
    case 'ArrowDown':case 'ArrowRight':case 'PageDown':step(1);break
    case 'ArrowUp':case 'ArrowLeft':case 'PageUp':step(-1);break
    case 'Home':navigate(Math.round(position/N)*N);break
    case 'Space':auto=!auto;target=position;hint.classList.add('used');break
    default:return
  }
  e.preventDefault()
})
if(!document.fullscreenEnabled)expand.style.display='none'
expand.addEventListener('click',async()=>{
  if(document.fullscreenElement)await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
})
document.addEventListener('fullscreenchange',()=>{
  const active=!!document.fullscreenElement
  expand.setAttribute('aria-pressed',String(active))
  expand.title=active?'退出全屏':'进入全屏'
  expand.setAttribute('aria-label',expand.title)
})

function startExperience(){
  const draw=renderer(canvas)
  let previous=performance.now()
  let idleDeadline=0
  function frame(now){
    if(document.hidden||(now<idleDeadline && Math.abs(target-position)<.0002&&!auto)){
      requestAnimationFrame(frame)
      return
    }
    const dt=Math.max(.001,Math.min(.066,(now-previous)/1000))
    previous=now
    t+=dt*(reduced?0:1)
    if(auto)target+=dt*.168
    else if(!drag&&now-lastInput>350&&Math.abs(target-Math.round(target))<.032)
      target=Math.round(target)
    const gap=target-position
    const speed=Math.sign(gap)*Math.min(Math.abs(gap)*(1-Math.exp(-dt*8))/dt,Math.abs(gap)>1.65?2.16:1.26)
    position+=speed*dt
    if(Math.abs(position-target)<.0002)position=target
    mx=mix(mx,pointerX,1-Math.exp(-dt*4.4))
    my=mix(my,pointerY,1-Math.exp(-dt*4.4))
    const offset=wrap(position)
    const p=offset-.075*Math.sin(TAU*offset)
    common.time.value=t
    common.progress.value=p>8?p-N:p
    const [a,b,blend,mode]=trace(p)
    draw(a,b,blend,reduced?0:Math.min(1,Math.abs(speed)*.72),mode)
    updateLabels(p)
    audio(p,speed,t)
    byId('loading').classList.add('ready')
    const still=Math.abs(speed)<.001 && Math.abs(pointerX-mx)+Math.abs(pointerY-my)<.008
    idleDeadline=still?now+(reduced?320:31):0
    requestAnimationFrame(frame)
  }
  frame(previous)
  // Build just the next model while the visitor is approaching it.
  function prepare(){
    const p=wrap(position)
    if(!document.hidden){
      const i=transitions.findIndex(([begin])=>p<begin&&p>begin-1.08)
      if(i>=0)scene((i+1)%pages.length)
    }
    if(scenes.filter(Boolean).length<pages.length)setTimeout(prepare,480)
  }
  setTimeout(prepare,520)
}
canvas.addEventListener('webglcontextrestored',()=>location.reload())
try {startExperience()} catch(error){
  byId('error').hidden=false
  console.error(error)
}
