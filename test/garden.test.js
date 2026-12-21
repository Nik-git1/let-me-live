import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import worker from '../worker.js'
import {advance,history} from '../server/garden.js'
import {seed,ROUND,WEEK_ROUNDS} from '../public/simulation.js'

const migrations=readdirSync('migrations').filter(name=>name.endsWith('.sql')).sort()
  .map(name=>readFileSync('migrations/'+name,'utf8'))

// Use real SQLite constraints and SQL, adapting only D1's response shapes.
function database(t) {
  const sql=new DatabaseSync(':memory:')
  t.after(()=>sql.close())
  const DB={prepare(text){
    const statement=sql.prepare(text)
    return {bind:(...args)=>({
      first:()=>statement.get(...args),
      all:()=>({results:statement.all(...args)}),
      run:()=>({meta:statement.run(...args)})
    })}
  }}
  return {sql,DB}
}

test('upgrade a populated garden and settle a round only once',async t=>{
  const {sql,DB}=database(t)
  sql.exec(migrations[0])
  const old=JSON.stringify({water:51,health:83})
  sql.prepare("INSERT INTO checkpoints VALUES(1,0,0,?,'Original seed',NULL)").run(old)
  sql.exec("INSERT INTO votes(plant,round,voter,action,reason) VALUES(1,0,'a','water','dry'),(1,0,'b','feed','hungry')")
  sql.exec("INSERT INTO reminders VALUES('example',123)")
  for(const migration of migrations)sql.exec(migration)
  assert.equal(sql.prepare('SELECT state FROM checkpoints').get().state,old)
  assert.equal(sql.prepare('SELECT due FROM reminders').get().due,123)
  assert.equal(sql.prepare("SELECT reason FROM votes WHERE voter='a'").get().reason,'dry')
  const [a,b]=await Promise.all([advance(DB,1,ROUND),advance(DB,1,ROUND)])
  assert.deepEqual(a,b)
  assert.match(a.outcome,/Water 9.0 pts · Fertilize 6.0 pts · 2 votes/)
  const rows=await history(DB,1)
  assert.equal(rows.length,2)
  assert.deepEqual(rows[1].state,{...seed,water:51,health:83})
  assert.equal((await advance(DB,1,ROUND*WEEK_ROUNDS)).result,'Lost before bloom')
})

test('fresh garden keeps the vote on reload and rejects duplicates',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  const origin='http://localhost:8787'
  const read=await worker.fetch(new Request(origin+'/api/plant'),{DB})
  const cookie=read.headers.get('set-cookie').split(';')[0]
  const vote=()=>worker.fetch(new Request(origin+'/api/vote',{
    method:'POST',headers:{cookie,origin,'Content-Type':'application/json'},
    body:JSON.stringify({round:0,action:'left'})
  }),{DB})
  assert.equal((await vote()).status,200)
  assert.equal((await vote()).status,409)
  const fresh=await worker.fetch(new Request(origin+'/api/plant',{headers:{cookie}}),{DB})
  const data=await fresh.json()
  assert.equal(data.mine,'left')
  assert.equal(data.votesCast,1)
  assert.deepEqual(data.counts,{left:1})
})

import {restart} from '../server/owner.js'
import {comments} from '../server/comments.js'

test('automatic picks stay per pot, hide only text and reset wipes all garden data',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  sql.exec(`INSERT INTO votes(plant,round,voter,action,reason) VALUES(1,0,'a','water','dry'),(1,0,'b','feed','hungry'),
    (2,0,'c','wait','wait'),(1,0,'d','feed',''),(1,0,'e','wait','quiet')`)
  // Retain moderation from the previous version without promoting old pins.
  sql.exec("INSERT INTO comment_choices VALUES(1,0,'e','hidden'),(1,0,'a','featured')")
  assert.deepEqual((await comments(DB,1,0)).map(r=>r.reason),['hungry','dry'])
  assert.equal((await comments(DB,2,0))[0].choice,'auto')
  assert.equal((await comments(DB,1,1)).length,0)
  sql.exec(settings('threshold 4'))
  const request=()=>worker.fetch(new Request('https://example.org/api/plant'),{DB}).then(r=>r.json())
  assert.equal((await request()).counts.wait,1)
  sql.exec("INSERT INTO reminders VALUES('old',42); INSERT INTO votes(plant,round,voter,action,reason) VALUES(-101,0,'old','wait','archive')")
  sql.exec("INSERT INTO checkpoints SELECT -101,round,start,state,outcome,result FROM checkpoints WHERE plant=1")
  sql.exec(settings('announce Old message'))
  sql.exec(settings('plant Old voice'))
  sql.exec(restart())
  for(const table of ['votes','checkpoints','comment_choices','round_counts','round_comments','reminders'])
    assert.equal(sql.prepare('SELECT COUNT(*) n FROM '+table).get().n,0,table)
  assert.equal(sql.prepare('SELECT threshold FROM notice').get().threshold,1)
  const fresh=await request()
  assert.deepEqual(fresh.counts,{})
  assert.equal(fresh.round,0)
  assert.equal(fresh.votesCast,0)
  assert.equal(fresh.end-fresh.start,ROUND)
  assert.ok(fresh.now-fresh.start<1000)
  assert.equal(fresh.result,null)
  assert.equal(fresh.second,false)
  assert.deepEqual(fresh.reasons,[])
  assert.equal(fresh.message,'')
  assert.equal(fresh.voice,'')
  assert.deepEqual(fresh.state,seed)
})

import {settings} from '../server/owner.js'
test('announcement and filtered automatic picks respect owner controls',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  const get=()=>worker.fetch(new Request('https://example.org/api/plant'),{DB}).then(r=>r.json())
  const note="Poplu's day! 🌱; keep growing"
  sql.exec(settings('announce '+note))
  for(const [i,text] of ['Water please','water please','Visit spam.example','Time to rest','Feed the plant','spammmmmmmm'].entries())
    sql.prepare("INSERT INTO votes(plant,round,voter,action,reason) VALUES(1,0,?,'wait',?)").run(String(i),text)
  const data=await get()
  assert.equal(data.message,note)
  assert.deepEqual(data.reasons.map(r=>r.reason),['Feed the plant','Time to rest','water please'])
  assert.ok(data.reasons.every(r=>r.choice==='auto'))
  sql.exec(settings('plant Let me grow!'))
  sql.exec(settings('unannounce'))
  const manual=await get()
  assert.equal(manual.message,'')
  assert.equal(manual.voice,'Let me grow!')
  assert.deepEqual(manual.reasons,data.reasons)
  sql.exec(settings('plant auto'))
  assert.equal((await get()).voice,'')
  assert.throws(()=>settings('plant '+'x'.repeat(81)))
  assert.throws(()=>settings('announce '+'x'.repeat(161)))
})

test('shared counts lag, include my vote once, and publish on threshold or timeout',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  sql.exec(settings('speed slow'))
  const origin='http://localhost:8787'
  const get=async (cookie='',path='plant')=>(await worker.fetch(
    new Request(origin+'/api/'+path,{headers:{cookie}}),{DB})).json()
  const cookie='garden='+crypto.randomUUID()
  const initial=await get()
  const result=await worker.fetch(new Request(origin+'/api/vote',{
    method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},
    body:JSON.stringify({round:0,action:'water',reason:'  One drink please  '})
  }),{DB})
  assert.deepEqual(await result.json(),{ok:true,reason:'One drink please',myIdentity:{name:''}})
  assert.deepEqual((await get()).counts,{})
  const own=await get(cookie,'comments?round=0&version='+initial.version)
  assert.equal(own.myReason,'One drink please')
  assert.equal('reasons' in own,false)
  assert.deepEqual(own.counts,{water:1})
  sql.exec("INSERT OR IGNORE INTO votes(plant,round,voter,action,reason) VALUES(1,0,'b','feed',''),(1,0,'b','feed','')")
  sql.exec(settings('threshold 2'))
  assert.deepEqual((await get()).counts,{water:1,feed:1})
  assert.deepEqual((await get(cookie)).counts,{water:1,feed:1})
  sql.exec("INSERT INTO votes(plant,round,voter,action,reason) VALUES(1,0,'c','water','')")
  assert.deepEqual((await get()).counts,{water:1,feed:1})
  sql.exec("UPDATE round_counts SET updated=unixepoch()-301")
  assert.deepEqual((await get()).counts,{water:2,feed:1})
  assert.throws(()=>settings('threshold 0'))
  assert.throws(()=>settings('threshold 3; DELETE FROM votes'))
})

test('cached picks expire, recent list stays short and moderation invalidates it',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  sql.exec(settings('speed slow'))
  assert.deepEqual(await comments(DB,1,0),[])
  const insert=sql.prepare("INSERT INTO votes(plant,round,voter,action,reason) VALUES(1,0,?,'wait',?)")
  for(let i=1;i<=30;i++)insert.run(String(i),'Garden note '+i)
  assert.deepEqual(await comments(DB,1,0),[])
  sql.exec('UPDATE round_comments SET expires=0')
  const list=await comments(DB,1,0)
  assert.equal(list.length,6)
  assert.equal(list[0].reason,'Garden note 30')
  assert.equal(list.at(-1).reason,'Garden note 25')
  sql.exec("INSERT INTO comment_choices VALUES(1,0,'30','hidden')")
  assert.ok(!(await comments(DB,1,0)).some(r=>r.reason==='Garden note 30'))
  assert.equal((await comments(DB,1,0))[0].reason,'Garden note 29')
  assert.deepEqual(await comments(DB,1,1),[])
  assert.deepEqual(await comments(DB,2,0),[])
})

test('short garden notes can be picked and an owner refresh replaces an empty snapshot',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  sql.exec(settings('speed slow'))
  assert.deepEqual(await comments(DB,1,0),[])
  sql.exec("INSERT INTO votes(plant,round,voter,action,reason) VALUES(1,0,'a','water','aise hi'),(1,0,'b','wait','ok'),(1,0,'c','wait','12345')")
  assert.deepEqual(await comments(DB,1,0),[])
  sql.exec(settings('refresh'))
  const picks=(await comments(DB,1,0)).filter(r=>r.choice)
  assert.deepEqual(picks,[{action:'water',reason:'aise hi',choice:'auto'}])
  assert.equal(sql.prepare('SELECT count(*) n FROM votes').get().n,3)
})

import {cleanComment,selectComments} from '../public/picks.js'
import {remark,messages} from '../public/messages.js'

test('filters abusive English, Hindi and Hinglish including disguised text',()=>{
  for(const text of ['f u c k','sh!t','b1tch','kill yourself','chutiya','bhenchod','madarchod',
    'b h o s d i','गांड','मादरचोद','चूति​या','मर जा','www.example.com']){
    assert.equal(cleanComment(text),'',text)
    assert.deepEqual(selectComments([{action:'feed',reason:text}]),[])
  }
  for(const text of ['aise hi','पानी दो','थोड़ी धूप चाहिए','A little water!','Let it grow 🌱'])
    assert.equal(cleanComment(text),text)
})

test('plant message follows condition until overridden',()=>{
  assert.equal(remark(seed,0),messages.happy[0])
  assert.equal(remark({...seed,water:5},1),messages.thirsty[1])
  assert.equal(remark({...seed,dead:true},0),messages.dead[0])
  assert.equal(remark(seed,0,'Hey there'),'Hey there')
})

test('display name is optional, filtered and does not change voter identity',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  const origin='http://localhost:8787'
  const request=new Request(origin+'/api/plant')
  const first=await worker.fetch(request,{DB})
  const cookie=first.headers.get('set-cookie').split(';')[0]
  const vote=(name)=>worker.fetch(new Request(origin+'/api/vote',{
    method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},
    body:JSON.stringify({round:0,action:'water',reason:'Poplu is thirsty',name})
  }),{DB})
  assert.equal((await vote('bhenchod')).status,400)
  assert.equal((await vote('निक')).status,200)
  assert.equal((await vote('Other')).status,409)
  sql.exec(settings('refresh'))
  const [row]=await comments(DB,1,0)
  assert.deepEqual(row,{name:'निक',reason:'Poplu is thirsty',action:'water',choice:'auto'})
})

test('fast mode refreshes the cached list and shared count on the very next read',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  const get=async path=>(await worker.fetch(new Request('https://example.org/api/'+path),{DB})).json()
  const first=await get('plant')
  assert.equal(first.pollMs,5000)
  sql.exec("INSERT INTO votes(plant,round,voter,action,reason) VALUES(1,0,'a','feed','Time to eat')")
  const next=await get('comments?round=0&version='+first.version)
  assert.deepEqual(next.counts,{feed:1})
  assert.equal(next.reasons[0].action,'feed')
  assert.notEqual(first.version,next.version)
  sql.exec(settings('speed slow'))
  assert.equal((await get('plant')).pollMs,300000)
  sql.exec(settings('speed fast'))
  assert.equal((await get('plant')).pollMs,5000)
})

import {rotateOne} from '../public/picks.js'
test('rotation keeps the voter pinned and changes only one bubble',()=>{
  const pool=['mine','first','second','third','fourth'].map(reason=>({reason}))
  const shown=pool.slice(0,3)
  assert.equal(rotateOne(shown,shown,true),shown)
  assert.deepEqual(rotateOne(shown,pool,true,()=>0),[pool[0],pool[3],pool[2]])
  assert.deepEqual(rotateOne(shown,pool,true,()=>0.99),[pool[0],pool[1],pool[4]])
})

test('previous round lists moderated comments separately from the complete vote tally',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  sql.prepare("INSERT INTO checkpoints VALUES(1,1,?,?,'Round one',NULL)").run(Date.now(),JSON.stringify(seed))
  sql.exec(`INSERT INTO votes(plant,round,voter,action,reason,display_name) VALUES
    (1,0,'a','water','Nice leaves','Mira'),(1,0,'b','feed','hidden note','Jay'),
    (1,0,'c','water','https://spam.example',''),(1,1,'d','dim','current',''),
    (2,0,'e','wait','another plant','');
    INSERT INTO comment_choices VALUES(1,0,'b','hidden')`)
  const get=path=>worker.fetch(new Request('https://localhost/api/'+path),{DB})
  assert.deepEqual((await (await get('plant')).json()).previousCounts,{water:2,feed:1})
  assert.deepEqual(await (await get('previous?round=1')).json(),{
    comments:[{name:'Mira',action:'water',reason:'Nice leaves'}],next:null})
  assert.equal((await get('previous?round=0')).status,409)
  const add=sql.prepare("INSERT INTO votes(plant,round,voter,action,reason) VALUES(1,0,?,'wait','hello')")
  for(let i=0;i<20;i++)add.run('extra'+i)
  const first=await (await get('previous?round=1')).json()
  assert.equal(first.comments.length,20)
  const last=await (await get('previous?round=1&before='+first.next)).json()
  assert.equal(last.comments[0].name,'Mira')
  assert.equal(last.next,null)
})

test('one-time reminder requires a vote and sends once after round close',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  const {sendReminders}=await import('../push.js')
  const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
  const env={DB,VAPID_PRIVATE:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)),
    VAPID_PUBLIC:Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('base64url'),CONTACT:'https://localhost/'}
  const voter=crypto.randomUUID(),start=Date.now(),endpoint='https://fcm.googleapis.com/fcm/send/test'
  sql.prepare("INSERT INTO checkpoints VALUES(1,0,?,?,'Start',NULL)").run(start,JSON.stringify(seed))
  const remind=()=>worker.fetch(new Request('https://localhost/api/remind',{method:'POST',
    headers:{Cookie:'garden='+voter,Origin:'https://localhost','Content-Type':'application/json'},
    body:JSON.stringify({round:0,endpoint})}),env)
  assert.equal((await remind()).status,400)
  sql.prepare("INSERT INTO votes(plant,round,voter,action,reason) VALUES(1,0,?,'water','')").run(voter)
  assert.equal((await remind()).status,200)
  assert.equal((await remind()).status,200)
  const mock=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:201}))
  await sendReminders(env,start)
  assert.equal(mock.mock.callCount(),0)
  await sendReminders(env,start+ROUND)
  await sendReminders(env,start+ROUND+300000)
  assert.equal(mock.mock.callCount(),1)
  assert.equal(mock.mock.calls[0].arguments[0],endpoint)
  assert.equal(sql.prepare('SELECT count(*) n FROM reminders').get().n,0)
})
