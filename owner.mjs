import {readFileSync} from 'node:fs'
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
const guide=readFileSync(new URL('./OWNER.md',import.meta.url),'utf8')
if(process.argv.includes('--help')){
  console.log(guide)
  process.exit(0)
}
const menu=createInterface({input:process.stdin,output:process.stdout})
try{
  let page=0
  while(true){
    console.log(target==='--remote'?'LIVE garden':'Local garden')
    const pots=execute(`WITH current AS (
      SELECT plant,max(round) AS round FROM checkpoints WHERE plant IN (1,2) GROUP BY plant
    ) SELECT message,automatic,threshold,p.plant,p.round,c.payload,c.expires-unixepoch() seconds
      FROM notice n LEFT JOIN current p ON 1
      LEFT JOIN round_comments c ON c.plant=p.plant AND c.round=p.round
        AND c.moderation=n.moderation AND c.expires>unixepoch()
      WHERE n.id=1 ORDER BY p.plant`)
    const [notice]=pots
    console.log('Announcement:',JSON.stringify(notice.message||'(none)'))
    console.log('Auto picks:',notice.automatic?'on':'off','· Shared totals every',notice.threshold,'new votes or 5 minutes')
    for(const pot of pots){
      if(!pot.plant){console.log('No active plants yet.');continue}
      console.log(pot.plant===1?'Pip':'Bud','· Round',pot.round+1)
      if(!pot.payload){console.log('  Waiting for the next game visit. Reload the game, then type status.');continue}
      const picks=JSON.parse(pot.payload).filter(r=>r.choice)
      for(const r of picks)console.log('  ['+r.choice+']',r.action,JSON.stringify(r.reason))
      if(!picks.length)console.log(notice.automatic?'  No eligible picks in this snapshot. Type help for filters.':'  No manual picks. Use auto on or feature a comment.')
      console.log('  Cache expires in',Math.ceil(pot.seconds/60),'min. Type refresh to rebuild on the next visit.')
    }
    console.log('\nComments · page',page+1,'· use the number after #')
    const rows=execute(`SELECT v.rowid AS id,v.plant,v.round+1 AS round,action,reason,choice
      FROM votes v LEFT JOIN comment_choices USING(plant,round,voter)
      WHERE v.plant IN (1,2) AND reason<>'' ORDER BY v.rowid DESC LIMIT 20 OFFSET ${page*20}`)
    for(const row of rows){
      const active=pots.some(p=>p.plant===row.plant&&p.round+1===row.round)
      console.log('#'+row.id,row.plant===1?'Pip':'Bud','round',row.round,
        row.action,JSON.stringify(row.reason),row.choice||'',active?'':'(past round)')
    }
    if(!rows.length)console.log('No comments on this page.')
    console.log('featured 3 · top 3 · hidden 3 · clear 3 · next · back')
    console.log('announce Your message · unannounce · auto on/off · threshold 10')
    let input
    do{
      input=(await menu.question('help / status / refresh / quit or enter a command > ')).trim()
      if(input==='help')console.log(guide)
    }while(input==='help')
    if(input==='status'||!input)continue
    if(input==='refresh'){
      execute(settings(input))
      console.log('Cache cleared. Reload the game to collect new picks, then type status.')
      continue
    }
    if(/^(announce|unannounce|auto|threshold)\b/.test(input)){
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
    const [choice,n,extra]=input.split(/\s+/)
    if(!extra&&rows.some(r=>r.id===Number(n))&&['featured','top','hidden','clear'].includes(choice))
      execute(moderate(Number(n),choice))
    else console.log('Use a number from this page, for example featured 3. Type help for all commands.')
  }
}finally{menu.close()}
