import {clamp,smooth} from './core.js'

// Wind, grass rustle and low space rumble are filtered, looped noise.
// Their gain and cutoff follow camera speed, including in reverse.
export function ambience(button){
  let context,bus,air,deep,wind,enabled=false
  function layer(frequency,type,q){
    const filter=context.createBiquadFilter(),level=context.createGain()
    filter.type=type
    filter.frequency.value=frequency
    filter.Q.value=q
    level.gain.value=0
    const noise=context.createBuffer(2,context.sampleRate*5,context.sampleRate)
    for(let i=0;i<2;i++){
      const channel=noise.getChannelData(i)
      for(let j=0;j<channel.length;j++)channel[j]=Math.random()*2-1
    }
    const source=context.createBufferSource()
    source.buffer=noise
    source.loop=true
    source.connect(filter).connect(level).connect(bus)
    source.start()
    return {gain:level.gain,cutoff:filter.frequency}
  }
  async function toggle(){
    if(!context){
      context=new AudioContext()
      bus=context.createGain()
      bus.gain.value=0
      bus.connect(context.destination)
      air=layer(3400,'bandpass',1.8)
      deep=layer(81,'lowpass',1.2)
      wind=layer(500,'bandpass',.67)
    }
    await context.resume()
    enabled=!enabled
    bus.gain.setTargetAtTime(enabled?.65:0,context.currentTime,.11)
    button.setAttribute('aria-pressed',String(enabled))
    button.title=enabled?'关闭环境音':'开启环境音'
    button.setAttribute('aria-label',button.title)
  }
  button.addEventListener('click',toggle)
  document.addEventListener('visibilitychange',()=>{
    if(!context)return
    if(document.hidden)context.suspend()
    else if(enabled)context.resume()
  })
  return (p,speed,t)=>{
    if(!enabled)return
    const vacuum=smooth(2,4.1,p)*(1-smooth(7.7,8.95,p))
    const now=context.currentTime, rush=clamp(Math.abs(speed)*.48)
    air.gain.setTargetAtTime((1-vacuum)*(.043+.012*Math.sin(t*.85)),now,.21)
    deep.gain.setTargetAtTime(.23+.53*vacuum+.49*rush,now,.14)
    deep.cutoff.setTargetAtTime(116-vacuum*61+18*Math.sin(t*.46),now,.18)
    wind.gain.setTargetAtTime(.029+.24*rush,now,.08)
    wind.cutoff.setTargetAtTime(241+rush*1054,now,.09)
  }
}
