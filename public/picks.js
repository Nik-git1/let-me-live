import {actions} from './simulation.js'
export const paths={
 water:'M12 2Q7 10 5 13a7 7 0 1 0 14 0Q17 10 12 2Z',
 drain:'M3 9h18M5 5h14M12 12v9m-4-4 4 4 4-4',
 brighter:'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
 dim:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',
 left:'M4 11a8 8 0 1 1 2 7M4 4v7h7', right:'M20 11A8 8 0 1 0 18 18M20 4v7h-7',
 feed:'M12 22v-8Q12 5 2 6q0 9 10 8Q11 3 22 2q1 10-10 12',
 wait:'M9 5H5v14h4ZM19 5h-4v14h4Z'
}
export function displayName(value){
  const name=cleanComment(value)
  return name.length<=24&&/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._’'-]*$/u.test(name)?name:''
}

// Shared by vote validation, cached public responses and the offline simulator.
export function cleanComment(value){
  const text=String(value??'').normalize('NFKC').replace(/\p{Cf}/gu,'').trim().replace(/\s+/g,' ')
  if(!text||text.length>100||/[<>@]|https?:|www\.|\w+\.\w{2,}\b|\d{7}|(.)\1{5}/i.test(text))return ''
  const folded=text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/(?<=[a-z])!(?=[a-z])/g,'i').replace(/[013457$]/g,ch=>({'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','$':'s'})[ch])
  const words=folded.replace(/[^a-z]+/g,' ').trim()
  const joined=words.replaceAll(' ','').replace(/([a-z])\1+/g,'$1')
  if(/fuck|fukyou|fckyou|shit|ashole|bitch|bastard|motherf|suckmydick|kilyourself|rapeyou|madar(ch|c)od|maderchod|ma(a)?kichut|bh?[ae]h?[ae]?n(ch|c)od|bhos?d[ia]|chut[iy]+[ay]|chutya|gandu|gandmara|marjao|terimaki/.test(joined))return ''
  if(/\b(asshole|cunt|dick|kys|mc|bc|bkl|bsdk|chut|lund|lawda|lauda|randi|harami|kamina|kamine|kutte|go die|kill yourself|mar ja)\b/.test(words))return ''
  const hindi=text.replace(/[^\u0900-\u097f]/g,'').replace(/़/g,'')
  if(/मादरचोद|माँ?कीचूत|बह[िन]?न?चोद|भोस[डड़]ी|च[ूु]तिया|गांड|गाँड|हरामी|कमीना|रंडी|लौड[ेा]|मरजा|खुदकोमार/.test(hindi))return ''
  return text
}

export function selectComments(rows){
  const seen=new Set(),picks=[],candidates=[]
  for(const row of rows){
    const reason=cleanComment(row.reason)
    const key=reason.toLowerCase()
    if(row.choice==='hidden'||reason.length<3||!/\p{L}/u.test(reason)||seen.has(key))continue
    seen.add(key)
    const item={action:row.action,reason,choice:'auto'}
    if(displayName(row.name))item.name=displayName(row.name)
    candidates.push(item)
  }
  for(const item of candidates){
    if(!picks.some(p=>p.action===item.action))picks.push(item)
    if(picks.length===3)break
  }
  return [...picks,...candidates.filter(item=>!picks.includes(item))].slice(0,6)
}

export function rotateOne(shown,pool,pinned,random=Math.random){
  const waiting=pool.filter(item=>!shown.some(row=>row.reason===item.reason))
  if(!waiting.length)return shown
  const offset=pinned?1:0
  const stale=shown.findIndex((row,i)=>i>=offset&&!pool.some(item=>item.reason===row.reason))
  const slot=stale>=0?stale:offset+Math.floor(random()*(shown.length-offset))
  const next=shown.slice()
  next[slot]=waiting[Math.floor(random()*waiting.length)]
  return next
}

let dismissed,scope,pool=[],shown=[],timer,first
export function renderBoard(message,rows,revision=message,context='demo',pinned=false){
  const notice=document.getElementById('announcement')
  notice.hidden=!message||revision===dismissed
  notice.querySelector('span').textContent=message
  notice.querySelector('button').onclick=()=>{
    dismissed=revision
    notice.hidden=true
  }
  const board=document.getElementById('board')
  pool=rows
  if(scope!==context||pool.length<shown.length||!pool.length){
    scope=context
    clearTimeout(timer)
    timer=null
    shown=[]
    board.replaceChildren()
    first=Math.random()<.5?'left':'right'
  }
  function paint(row,i){
    const quote=document.createElement('span')
    quote.textContent='“'+row.reason+'”'
    const author=document.createElement('bdi')
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg')
    icon.setAttribute('viewBox','0 0 24 24')
    icon.setAttribute('role','img')
    icon.setAttribute('aria-label',actions[row.action])
    const path=document.createElementNS(icon.namespaceURI,'path')
    path.setAttribute('d',paths[row.action])
    icon.append(path)
    author.append(icon,row.name||actions[row.action])
    quote.prepend(author)
    quote.title=[row.name,actions[row.action],row.reason].filter(Boolean).join(' · ')
    quote.style[i===1?(first==='left'?'right':'left'):first]=Math.random()*8+'%'
    quote.style.top=(i*35+Math.random()*6)+'%'
    quote.style.animationDelay=-Math.random()*6+'s'
    const previous=board.children[i]
    if(previous)previous.replaceWith(quote)
    else board.append(quote)
  }
  // Fill empty positions immediately. Polling never restarts a visible quote.
  for(const row of pool){
    if(shown.length===3)break
    if(shown.some(item=>item.reason===row.reason))continue
    paint(row,shown.length)
    shown.push(row)
  }
  function schedule(){
    if(timer||shown.length<3||!pool.some(item=>!shown.some(row=>row.reason===item.reason)))return
    timer=setTimeout(()=>{
      timer=null
      const next=rotateOne(shown,pool,pinned)
      next.forEach((row,i)=>{if(row!==shown[i])paint(row,i)})
      shown=next
      schedule()
    },20000+Math.random()*10000)
  }
  schedule()
}
