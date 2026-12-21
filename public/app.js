import {renderBoard} from './picks.js'
import {exposure,remark,actions,simulate,ROUND} from './simulation.js'
import {draw,showLight} from './scene.js'
const $=s=>document.querySelector(s)
const el=(tag,txt)=>{const e=document.createElement(tag);e.textContent=txt;return e}
const msg=t=>$('#message').textContent=t
let id=1,data,offset=0,choice,loading=false,widget,preview,lastFrame=0,updateAfter=0
const paths={
 water:'M12 2Q7 10 5 13a7 7 0 1 0 14 0Q17 10 12 2Z',
 drain:'M3 9h18M5 5h14M12 12v9m-4-4 4 4 4-4',
 brighter:'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
 dim:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',
 left:'M4 11a8 8 0 1 1 2 7M4 4v7h7', right:'M20 11A8 8 0 1 0 18 18M20 4v7h-7',
 feed:'M12 22v-8Q12 5 2 6q0 9 10 8Q11 3 22 2q1 10-10 12',
 wait:'M9 5H5v14h4ZM19 5h-4v14h4Z'
}
const buttons={}
for(const [key,name] of Object.entries(actions)){
  const b=buttons[key]=el('button','')
  const color=['#88cefd','#88cefd','#ffcd7a','#cbc0ff','#ffbb9a','#ffbb9a','#b9ec90','#cabedd'][Object.keys(buttons).length-1]
  b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="'+color+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>'
  b.append(name,el('small',''))
  b.onclick=()=>{choice=key; ballot()}
  $('#choices').append(b)
}
async function api(path,body,plant=id,extra=""){
  const res=await fetch('/api/'+path+'?plant='+plant+extra,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  const value=await res.json()
  if(!res.ok)throw Error(value.error)
  return value
}
function ballot(){
  const {counts,mine,state}=data
  const total=Object.values(counts).reduce((a,b)=>a+b,0)
  $('#total').textContent=total+' vote'+(total===1?'':'s')
  const done=mine||state.dead
  for(const [key,b] of Object.entries(buttons)){
    const share=Math.round((counts[key]||0)*100/(total||1))+'%'
    b.style.setProperty('--share',share)
    b.lastChild.textContent=total?share:''
    b.classList.toggle('active',(mine||choice)===key)
    b.setAttribute('aria-pressed',(mine||choice)===key)
    b.disabled=!!done
  }
  $('form').hidden=!!done
  $('#after').hidden=!mine||!data.publicKey||state.dead
  $('#vote').disabled=!choice
  $('h1').textContent=state.dead?'Rest in peat':mine?'Your vote is in!':'What should we do?'
  renderComments()
}
function renderComments(){
  renderBoard(data.message,data.reasons,data.revision)
  const box=$('#comments')
  box.replaceChildren()
  if(data.myReason){
    const own=data.myReason.replace(/\s+/g,' ')
    const pick=data.reasons.find(r=>r.action===data.mine&&r.reason===own)?.choice
    const label={auto:'Garden pick',featured:'Featured',top:'Owner pick'}[pick]
    box.append(el('p','You · '+(label?label+' · ':'')+actions[data.mine]+' · '+data.myReason))
  }
  for(const picks of [true,false]){
    const rows=data.reasons.filter(r=>!!r.choice===picks&&!(r.action===data.mine&&r.reason===data.myReason?.replace(/\s+/g,' ')))
    if(!rows.length)continue
    box.append(el('h2',picks?'Top comments':'Recent comments'))
    for(const r of rows)box.append(el('p',(r.choice==='featured'?'★ ':'')+actions[r.action]+' · '+r.reason))
  }
}
let voting=false,refreshing=false
async function refreshSummary(){
  if(!data||document.hidden||voting||refreshing||loading||Date.now()<data.refreshAt)return
  const current=data
  refreshing=true
  try{
    const summary=await api('comments',null,id,'&round='+data.round+'&version='+encodeURIComponent(data.version))
    if(data!==current||voting)return
    if(summary.round!==data.round||summary.start!==data.start||summary.mine!==data.mine)return load()
    Object.assign(data,summary,{refreshAt:Date.now()+300000})
    ballot()
  }catch{ /* Retry later without discarding the last successful snapshot. */ }
  finally{refreshing=false}
}
setInterval(refreshSummary,30000)
document.addEventListener('visibilitychange',refreshSummary)
$('#panel').addEventListener('toggle',e=>{
  if(e.newState==='open')refreshSummary()
})
function showRemark(p){
  const featured=data.reasons.find(r=>r.choice==='featured')||data.reasons.find(r=>r.choice==='auto')
  const show=featured && Math.floor(Date.now()/8000)%2
  const quip=$('#quip')
  quip.classList.toggle('featured',!!show)
  quip.textContent=show?'★ “'+featured.reason+'”':remark(p,data.round)
}
function challenge(){
  if(!data.siteKey || data.mine || data.state.dead)return
  if(!window.turnstile){
    if(!$('#cf')){
      const s=el('script','');s.id='cf';s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.onload=challenge;document.head.append(s)
    }
    return
  }
  if(widget!=null)turnstile.remove(widget)
  widget=turnstile.render('#check',{sitekey:data.siteKey,size:'flexible',appearance:'interaction-only'})
}
async function load(plant=id){
  if(loading||voting)return
  loading=true
  try{
    $('#vote').disabled=true
    const fresh=await api('plant',null,plant)
    id=plant
    if(!data||data.plant!==id||fresh.round!==data.round){
      choice=null; $('#reason').value='';msg('')
      $('#remind').disabled=false;$('#remind').textContent='Remind me next round'
    }
    data={...fresh,refreshAt:Date.now()+300000};offset=data.now-Date.now()
    $('#one').classList.toggle('active',id===1)
    $('#two').classList.toggle('active',id===2)
    $('#two').disabled=!data.second&&!data.result
    $('#two').textContent=data.second?'Bud':data.result?'Plant a second seed':'Plant 2 · Day 7'
    $('#round').textContent='ROUND '+(data.round+1)
    ballot();challenge();tick()
  }catch(err){if(data)ballot();msg(err.message);updateAfter=Date.now()+10000}
  finally{loading=false}
}
$('#one').onclick=()=>load(1)
$('#two').onclick=async()=>{
  try{if(!data.second)await api('plant2',{});await load(2)}catch(e){msg(e.message)}
}
$('form').onsubmit=async e=>{
  e.preventDefault()
  if(voting||loading||!data||data.mine||!choice)return
  voting=true
  const action=choice
  $('#vote').disabled=true
  try{
    const {reason}=await api('vote',{round:data.round,action,reason:$('#reason').value,token:widget!=null?turnstile.getResponse(widget):''})
    data={...data,mine:action,myReason:reason,votesCast:data.votesCast+1,
      counts:{...data.counts,[action]:(data.counts[action]||0)+1},refreshAt:Date.now()+300000}
    ballot()
    tick()
    msg('Vote recorded. Come back when the round ends.')
  }catch(err){
    if(widget!=null)turnstile.reset(widget)
    $('#vote').disabled=false;msg(err.message)
  }finally{voting=false}
}
function tick(){
  if(!data)return
  const left=data.end-Date.now()-offset
  if(left<=0 && !loading && Date.now()>updateAfter && !(data.state.dead && data.result)){
    updateAfter=Date.now()+3000;load()
  }
  $('#clock').textContent=data.state.dead?'Closed':new Date(Math.max(0,left)).toISOString().slice(11,19)
  const p=simulate(data.state,Math.min(ROUND,ROUND-left))
  data.live=p
  showLight(p)
  $('#day').textContent='Day '+(1+Math.floor(data.round/4))+' · '+(p.dead?'Lost':p.health<60?'Struggling':p.water<35?'Thirsty':p.water>76?'Soaked':p.growth>=90?'In bloom':'Growing')
  showRemark(p)
  $('#health').textContent=data.votesCast>=3?'Health · '+Math.round(p.health)+'%':'Health locked · '+data.votesCast+'/3 votes'
  $('#meters').innerHTML=['Water','Light','Fertilizer'].map((name,i)=>{
    const value=Math.round([p.water,exposure(p),p.food][i])
    return '<div><span>'+name+'<b>'+value+'%</b></span><meter aria-label="'+name+'" max="100" value="'+value+'" style="--c:'+['#80caff','#ffcb74','#a9e389'][i]+'"></meter></div>'
  }).join('')
  $('#result').textContent=(data.result?'Day 7 · '+data.result+'    /    ':'')+'Last event · '+data.outcome
  if(p.dead){$('h1').textContent='Rest in peat';$('form').hidden=true;$('#after').hidden=true;for(const b of Object.values(buttons))b.disabled=true}
}
function frame(t){
  if(data?.live && t-lastFrame>65){
    lastFrame=t
    draw(preview||data.live,matchMedia('(prefers-reduced-motion: reduce)').matches?0:t/1000,
      Date.now()+offset-data.start<6000?data.outcome.split(' ')[0].toLowerCase():null)
  }
  requestAnimationFrame(frame)
}
const dialog=$('dialog')
$('#close').onclick=()=>dialog.close()
$('#help').onclick=()=>{
  $('h2').textContent='How to grow together'
  $('#content').textContent='Everyone cares for the same plant. Pick one action per plant every six hours. Watch how the plant responds to the group’s choices. Vote in three rounds to reveal its health. Come back on day seven to see the result and unlock a second pot.'
  dialog.showModal()
}
$('#journal').onclick=async()=>{
  try{
    const list=await api('history')
    $('h2').textContent=(id===1?'Pip':'Bud')+'’s journal'
    const replay=el('button','Replay growth')
    replay.disabled=list.length<2
    replay.onclick=async()=>{
      dialog.close()
      for(const entry of list.slice().reverse()){
        preview=entry.state;await new Promise(r=>setTimeout(r,Math.max(80,4500/list.length)))
      }
      preview=null
    }
    $('#content').replaceChildren(replay,...list.map(r=>el('p',(r.round?'Round '+r.round+' · ':'')+r.outcome+(data.votesCast>=3?' · Health '+Math.round(r.state.health)+'%':''))))
    dialog.showModal()
  }catch(e){msg(e.message)}
}
if('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js')
$('#remind').onclick=async()=>{
  try{
    if(!('PushManager' in window) || !('Notification' in window)){
      msg('On iPhone, use Share → Add to Home Screen, then open the app there. Otherwise use a browser with Web Push.')
      return
    }
    if(await Notification.requestPermission()!=='granted')return msg('Allow notifications in browser settings to get reminders.')
    const reg=await navigator.serviceWorker.ready
    const sub=await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:data.publicKey})
    await api('remind',{endpoint:sub.endpoint,round:data.round})
    $('#remind').disabled=true;$('#remind').textContent='Reminder set';msg('One notification when the next round opens.')
  }catch(e){msg(e.message)}
}
load();setInterval(tick,1000);requestAnimationFrame(frame)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()})
