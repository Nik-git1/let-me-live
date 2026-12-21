export function selectComments(rows,automatic){
  const seen=new Set(), picks=[], recent=[], candidates=[]
  for(const {action,reason,choice} of rows){
    const text=reason.normalize('NFKC').trim().replace(/\s+/g,' ')
    const key=text.toLowerCase()
    if(!text||choice==='hidden'||seen.has(key)||text.length>100||
      /[<>@]|https?:|www\.|\w+\.\w{2,}\b|\d{7}|(.)\1{5}|\b(fuck\w*|shit\w*|asshole|bitch|chutiya|madarchod|bhenchod|bhosdi\w*)\b/i.test(text))continue
    seen.add(key)
    const item={action,reason:text,choice}
    if(choice==='top'||choice==='featured')picks.push(item)
    else{
      recent.push(item)
      if(text.length>=3&&text.length<=100&&/\p{L}/u.test(text))candidates.push(item)
    }
  }
  if(automatic){
    // Prefer different actions, then fill remaining spots in newest-first order.
    for(const diverse of [true,false]){
      for(const item of candidates){
        if(picks.length>=3)break
        if(item.choice||diverse&&picks.some(p=>p.action===item.action))continue
        item.choice='auto'
        picks.push(item)
      }
    }
  }
  return [...picks.slice(0,3),...recent.filter(r=>!r.choice).slice(0,8)]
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
  const picks=rows.filter(r=>r.choice)
  board.hidden=!picks.length
  const list=board.querySelector('.notes')
  list.replaceChildren()
  function add(label,text){
    const node=document.createElement('div')
    const title=document.createElement('b')
    title.textContent=label
    node.append(title,document.createTextNode(text))
    list.append(node)
  }
  for(const row of picks)add(row.choice==='featured'?'★ Featured':row.choice==='auto'?'Garden pick':'Owner pick','“'+row.reason+'”')
}
