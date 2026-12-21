import {makeDraw} from './scene.js'
import {simulate,ROUND} from './simulation.js'

// Each checkpoint is the start of a round. Simulate between recorded decisions,
// then switch to the next real snapshot, including the effects of the vote.
export function replayState(entries,elapsed,fraction){
  const span=entries.length-1+Math.min(1,Math.max(0,elapsed/ROUND))
  const position=span*fraction
  const index=Math.min(Math.floor(position),entries.length-1)
  const entry=entries[index]
  return {round:entry.round,state:simulate(entry.state,(position-index)*ROUND)}
}

export function replayGrowth(newest,elapsed){
  const entries=newest.slice().reverse()
  const modal=document.createElement('dialog')
  modal.id='replay'
  modal.innerHTML='<button class="dismiss" aria-label="Close replay">×</button><h2>Growth replay</h2><canvas width="840" height="960" aria-label="Plant history"></canvas><p></p><progress max="1"></progress><button class="primary">Play again</button>'
  document.body.append(modal)
  const paint=makeDraw(modal.querySelector('canvas'))
  const caption=modal.querySelector('p')
  const again=modal.querySelector('.primary')
  let timer
  modal.querySelector('.dismiss').onclick=()=>modal.close()
  modal.onclose=()=>{cancelAnimationFrame(timer);modal.remove()}
  modal.showModal()
  const duration=Math.min(15000,Math.max(4500,entries.length*320))
  function play(){
    again.disabled=true
    const start=performance.now()
    function frame(now){
      if(!modal.open)return
      const fraction=Math.min(1,Math.max(0,(now-start)/duration))
      const {state,round}=replayState(entries,elapsed,fraction)
      paint(state,0)
      caption.textContent='Day '+(1+Math.floor(round/4))+' · Round '+(round+1)+' · Growth '+state.growth.toFixed(1)+'%'
      modal.querySelector('progress').value=fraction
      if(fraction<1)timer=requestAnimationFrame(frame)
      else again.disabled=false
    }
    frame(start)
  }
  again.onclick=play
  play()
}
