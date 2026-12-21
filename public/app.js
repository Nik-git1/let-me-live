import {gardenMinutes,paintSky} from './sky.js'
import {remark} from './messages.js'
import {replayGrowth} from './replay.js'
import {renderBoard,paths} from './picks.js'
import {exposure,actions,simulate,ROUND} from './simulation.js'
import {draw,showLight} from './scene.js'
const $=s=>document.querySelector(s)
const el=(tag,txt)=>{const e=document.createElement(tag);e.textContent=txt;return e}
const msg=t=>$('#message').textContent=t
let id=1,data,offset=0,choice,loading=false,widget,lastFrame=0,updateAfter=0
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
  const rows=data.reasons.filter(row=>row.reason!==data.myReason)
  if(data.myReason)rows.unshift({reason:data.myReason,action:data.mine,...data.myIdentity})
  renderBoard(data.message,rows,data.revision,[id,data.round,data.start,data.myReason].join(':'),!!data.myReason)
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
    Object.assign(data,summary,{refreshAt:Date.now()+(summary.pollMs||5000)})
    ballot()
  }catch{current.refreshAt=Date.now()+15000}
  finally{refreshing=false}
}
setInterval(refreshSummary,1000)
document.addEventListener('visibilitychange',refreshSummary)
$('#panel').addEventListener('toggle',e=>{
  if(e.newState==='open')refreshSummary()
})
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
    if(!data||data.plant!==id||fresh.round!==data.round||fresh.start!==data.start){
      $('#nickname').value=''
      choice=null; $('#reason').value='';msg('')
      $('#remind').disabled=false;$('#remind').textContent='Remind me next round'
    }
    data={...fresh,refreshAt:Date.now()+(fresh.pollMs||5000)};offset=data.now-Date.now()
    $('#one').classList.toggle('active',id===1)
    $('#two').classList.toggle('active',id===2)
    $('#two').hidden=!data.second&&!data.result
    $('#two').textContent=data.second?'Bud':'Plant a second seed'
    $('#round').textContent='ROUND '+(data.round+1)
    renderRecap();ballot();challenge();tick()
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
    const {reason,myIdentity}=await api('vote',{round:data.round,action,name:$('#nickname').value,reason:$('#reason').value,token:widget!=null?turnstile.getResponse(widget):''})
    data={...data,mine:action,myIdentity,myReason:reason,votesCast:data.votesCast+1,
      counts:{...data.counts,[action]:(data.counts[action]||0)+1},refreshAt:Date.now()+(data.pollMs||5000)}
    ballot()
    tick()
    msg('Vote recorded. Come back when the round ends.')
  }catch(err){
    if(widget!=null)turnstile.reset(widget)
    $('#vote').disabled=false;msg(err.message)
  }finally{voting=false}
}
function tick(){
  paintSky(gardenMinutes(Date.now()+offset))
  if(!data)return
  const left=data.end-Date.now()-offset
  if(left<=0 && !loading && Date.now()>updateAfter && !(data.state.dead && data.result)){
    updateAfter=Date.now()+3000;load()
  }
  $('#clock').textContent=data.state.dead?'Closed':new Date(Math.max(0,left)).toISOString().slice(11,19)
  const p=simulate(data.state,Math.min(ROUND,ROUND-left))
  data.live=p
  showLight(p)
  $('#day').textContent='Day '+(1+Math.floor(data.round/4))
  $('#quip').textContent=remark(p,data.round,data.voice)
  $('#health').textContent=data.votesCast>=3?'Health · '+Math.round(p.health)+'%':'Health locked · '+data.votesCast+'/3 votes'
  $('#meters').innerHTML=['Water','Light','Fertilizer'].map((name,i)=>{
    const value=Math.round([p.water,exposure(p),p.food][i])
    return '<div><span>'+name+'<b>'+value+'%</b></span><meter aria-label="'+name+'" max="100" value="'+value+'" style="--c:'+['#80caff','#ffcb74','#a9e389'][i]+'"></meter></div>'
  }).join('')

  if(p.dead){$('h1').textContent='Rest in peat';$('form').hidden=true;$('#after').hidden=true;for(const b of Object.values(buttons))b.disabled=true}
}
function frame(t){
  if(data?.live && t-lastFrame>65){
    lastFrame=t
    draw(data.live,matchMedia('(prefers-reduced-motion: reduce)').matches?0:t/1000,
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
    const current=data
    if(!current)return
    const list=await api('history')
    if(data!==current||dialog.open)return
    $('h2').textContent=(id===1?'Poplu':'Bud')+'’s journal'
    const replay=el('button','Replay growth')
    const elapsed=Math.max(0,Date.now()+offset-data.start)
    if(!list.length||list.length===1&&elapsed<1000){
      replay.disabled=true
      replay.textContent='Growth starts after planting'
    }
    replay.onclick=()=>{
      dialog.close()
      replayGrowth(list,elapsed)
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
const welcome=$('#welcome')
const rulesKey='poplu.rules.v1'
let firstVisit=true
try{firstVisit=!localStorage.getItem(rulesKey)}catch{}
if(firstVisit){
  welcome.querySelector('button').onclick=()=>welcome.close()
  welcome.addEventListener('close',()=>{
    try{localStorage.setItem(rulesKey,'seen')}catch{}
  },{once:true})
  welcome.showModal()
}
const recap=$('#past'), more=$('#morePast')
let recapRequest=0
function renderRecap(){
  const footer=$('#result'), tab=$('#pastTab')
  footer.hidden=tab.hidden=!data.round
  if(!data.round)return
  const votes=Object.entries(data.previousCounts||{}).sort((a,b)=>b[1]-a[1])
  const total=votes.reduce((sum,[,n])=>sum+n,0)
  const label='Round '+data.round
  const count=total+' vote'+(total===1?'':'s')
  tab.textContent='💬 '+label+' comments'
  $('#pastTitle').textContent=label
  $('#pastSummary').textContent=count+' · Comments'
  footer.replaceChildren(el('b',(data.result?'Day 7 · '+data.result+' / ':'')+label+' · '+count))
  $('#allVotes').replaceChildren()
  for(const [rank,[key,n]] of votes.entries()){
    const share=actions[key]+' '+Math.round(n*100/total)+'%'
    if(rank<3)footer.append(el('span',share))
    $('#allVotes').append(el('span',share))
  }
  if(recap.matches(':popover-open'))loadPrevious()
}
recap.addEventListener('toggle',e=>{
  if(e.newState==='open')loadPrevious()
  else recapRequest++
})
async function loadPrevious(before){
  const request=++recapRequest, list=$('#pastList'), status=$('#pastStatus')
  if(!before)list.replaceChildren()
  more.hidden=true
  status.textContent='Loading comments…'
  try{
    const page=await api('previous',null,id,'&round='+data.round+(before?'&before='+before:''))
    if(request!==recapRequest)return
    for(const {name,action,reason} of page.comments){
      const item=el('article',''), badge=el('span','')
      badge.innerHTML='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="'+paths[action]+'"/></svg>'
      badge.append(actions[action])
      item.append(badge,el('b',name||'Anonymous'),el('p',reason))
      list.append(item)
    }
    status.textContent=list.childElementCount||page.next?'':'No comments this round.'
    more.hidden=!page.next
    more.textContent='Show more'
    more.onclick=()=>loadPrevious(page.next)
  }catch{
    if(request!==recapRequest)return
    status.textContent='Couldn’t load comments.'
    more.hidden=false
    more.textContent='Retry'
    more.onclick=()=>loadPrevious(before)
  }
}

tick();load();setInterval(tick,1000);requestAnimationFrame(frame)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()})
