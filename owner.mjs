import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createInterface} from 'node:readline/promises'
import {restart,settings} from './server/owner.js'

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
  let notice
  while(true){
    if(!notice)[notice]=execute('SELECT message,voice,threshold FROM notice WHERE id=1')
    console.log('\n'+(target==='--remote'?'LIVE garden':'Local garden'))
    console.log('1  Plant message       ',notice.voice||'Automatic')
    console.log('2  Owner announcement  ',notice.message||'None')
    console.log('3  Reset both plants')
    let input=(await menu.question('Choose 1–3, help or quit > ')).trim()
    if(input==='quit')break
    if(input==='help'){console.log(guide);continue}
    if(input==='status'){notice=null;continue}
    if(input==='1'||input==='2'){
      const plant=input==='1'
      const text=(await menu.question(plant?'Message (80 max), auto to restore, Enter to cancel > ':
        'Announcement (160 max), clear to remove, Enter to cancel > ')).trim()
      if(!text)continue
      input=plant?'plant '+text:text==='clear'?'unannounce':'announce '+text
    }
    if(input==='reset'||input==='3'){
      const confirm=await menu.question('Archive BOTH plants and all votes? Type RESET BOTH to confirm > ')
      if(confirm!=='RESET BOTH'){console.log('Cancelled.');continue}
      const stamp=Date.now()
      execute(restart(stamp))
      console.log('Archived under',-stamp-1,-stamp-2)
    }else{
      let sql
      try{sql=settings(input)}catch(e){console.log(e.message);continue}
      execute(sql)
      console.log('Saved. Reload the game to see the change.')
    }
    notice=null
  }
}finally{menu.close()}
