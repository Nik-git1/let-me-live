import {execFileSync} from 'node:child_process'
import {createInterface} from 'node:readline/promises'
import {moderate,restart,settings} from './server/owner.js'

const target=process.argv.includes('--remote')?'--remote':'--local'
function execute(sql){
  const output=execFileSync('node_modules/.bin/wrangler',
    ['d1','execute','garden',target,'--json','--command',sql],{encoding:'utf8'})
  const rows=JSON.parse(output)
  if(!rows.length||rows.some(r=>!r.success))throw Error('Check Wrangler output before retrying.')
  return rows[0].results
}
const menu=createInterface({input:process.stdin,output:process.stdout})
try{
  let page=0
  while(true){
    console.log(target==='--remote'?'LIVE garden':'Local garden')
    const [notice]=execute('SELECT message,automatic FROM notice WHERE id=1')
    console.log('Announcement:',notice.message||'(none)','· Auto picks:',notice.automatic?'on':'off')
    console.log('announce Your message | unannounce | auto on | auto off')
    const rows=execute(`SELECT v.rowid AS id,v.plant,v.round+1 AS round,action,reason,choice
      FROM votes v LEFT JOIN comment_choices USING(plant,round,voter)
      WHERE v.plant IN (1,2) AND reason<>'' ORDER BY v.rowid DESC LIMIT 20 OFFSET ${page*20}`)
    for(const row of rows)console.log('#'+row.id,row.plant===1?'Pip':'Bud','round',row.round,
      row.action,JSON.stringify(row.reason),row.choice||'')
    const input=(await menu.question('featured/top/hidden/clear + ID (e.g. top 3), next, back, reset or quit > ')).trim()
    if(/^(announce|unannounce|auto)\b/.test(input)){
      let sql
      try{sql=settings(input)}catch(e){console.log(e.message);continue}
      execute(sql)
      continue
    }
    if(input==='quit')break
    if(input==='next'){if(rows.length===20)page++;continue}
    if(input==='back'){page=Math.max(0,page-1);continue}
    if(input==='reset'){
      if(await menu.question('Archive BOTH plants and votes and restart on the next visit? Type RESET BOTH > ')==='RESET BOTH'){
        const stamp=Date.now()
        execute(restart(stamp))
        console.log('Archived under',-stamp-1,-stamp-2)
        page=0
      }
      continue
    }
    const [choice,n]=input.split(/\s+/)
    if(rows.some(r=>r.id===Number(n))&&['featured','top','hidden','clear'].includes(choice))
      execute(moderate(Number(n),choice))
  }
}finally{menu.close()}
