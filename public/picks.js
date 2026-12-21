// ISO 3166-1 alpha-2 codes. Unknown network locations never produce a flag.
export const countries='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ')
export function flag(code){
  return countries.includes(code)?String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt(0))):''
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
    if(flag(row.country))item.country=row.country
    candidates.push(item)
  }
  for(const item of candidates){
    if(!picks.some(p=>p.action===item.action))picks.push(item)
    if(picks.length===3)return picks
  }
  return [...picks,...candidates.filter(item=>!picks.includes(item))].slice(0,3)
}

let dismissed
export function renderBoard(message,rows,revision=message){
  const notice=document.getElementById('announcement')
  notice.hidden=!message||revision===dismissed
  notice.querySelector('span').textContent=message
  notice.querySelector('button').onclick=()=>{
    dismissed=revision
    notice.hidden=true
  }
  const board=document.getElementById('board')
  const key=JSON.stringify(rows)
  if(board.dataset.key===key)return
  board.dataset.key=key
  board.replaceChildren()
  // Use different vertical lanes so two quotes cannot occupy the same spot.
  const first=Math.random()<.5?'left':'right'
  rows.slice(0,3).forEach((row,i)=>{
    const quote=document.createElement('span')
    quote.textContent='“'+row.reason+'”'
    const byline=[flag(row.country),row.name].filter(Boolean).join(' ')
    if(byline){
      const author=document.createElement('bdi')
      author.textContent=byline
      quote.prepend(author)
    }
    quote.title=byline+' '+row.reason
    quote.style[i===1?(first==='left'?'right':'left'):first]=Math.random()*8+'%'
    quote.style.top=(i*35+Math.random()*6)+'%'
    quote.style.animationDelay=-Math.random()*6+'s'
    board.append(quote)
  })
}
