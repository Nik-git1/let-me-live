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
  sql.exec("INSERT INTO votes VALUES(1,0,'a','water','dry'),(1,0,'b','feed','hungry')")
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

import {moderate,restart} from '../server/owner.js'
import {comments} from '../server/comments.js'

test('owner picks stay per pot, hide only text and archive on reset',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  sql.exec(`INSERT INTO votes VALUES(1,0,'a','water','dry'),(1,0,'b','feed','hungry'),
    (2,0,'c','wait','wait'),(1,0,'d','feed',''),(1,0,'e','wait','quiet')`)
  sql.exec(moderate(1,'featured'))
  sql.exec(moderate(2,'featured'))
  sql.exec(moderate(3,'featured'))
  sql.exec(moderate(1,'top'))
  sql.exec(moderate(5,'hidden'))
  assert.deepEqual((await comments(DB,1,0)).map(r=>r.reason),['hungry','dry'])
  assert.equal((await comments(DB,2,0))[0].choice,'featured')
  sql.exec(moderate(1,'clear'))
  assert.equal((await comments(DB,1,1)).length,0)
  sql.exec(settings('threshold 4'))
  const request=()=>worker.fetch(new Request('https://example.org/api/plant'),{DB}).then(r=>r.json())
  assert.equal((await request()).counts.wait,1)
  sql.exec(restart(100))
  const fresh=await request()
  assert.deepEqual(fresh.counts,{})
  assert.equal(fresh.round,0)
  assert.equal(fresh.second,false)
  assert.deepEqual(fresh.reasons,[])
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM votes WHERE plant<0').get().n,5)
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM checkpoints WHERE plant=-101').get().n,1)
})

import {settings} from '../server/owner.js'
test('announcement and filtered automatic picks respect owner controls',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  const get=()=>worker.fetch(new Request('https://example.org/api/plant'),{DB}).then(r=>r.json())
  const note="Pip's day! 🌱; keep growing"
  sql.exec(settings('announce '+note))
  for(const [i,text] of ['Water please','water please','Visit spam.example','Time to rest','Feed the plant','spammmmmmmm'].entries())
    sql.prepare("INSERT INTO votes VALUES(1,0,?,'wait',?)").run(String(i),text)
  const data=await get()
  assert.equal(data.message,note)
  assert.deepEqual(data.reasons.map(r=>r.reason),['Feed the plant','Time to rest','water please'])
  assert.ok(data.reasons.every(r=>r.choice==='auto'))
  sql.exec(settings('auto off'))
  sql.exec(settings('unannounce'))
  sql.exec(moderate(4,'featured'))
  const manual=await get()
  assert.equal(manual.message,'')
  assert.deepEqual(manual.reasons.filter(r=>r.choice).map(r=>r.reason),['Time to rest'])
  assert.throws(()=>settings('announce '+'x'.repeat(161)))
})

test('shared counts lag, include my vote once, and publish on threshold or timeout',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  const origin='http://localhost:8787'
  const get=async (cookie='',path='plant')=>(await worker.fetch(
    new Request(origin+'/api/'+path,{headers:{cookie}}),{DB})).json()
  const cookie='garden='+crypto.randomUUID()
  const initial=await get()
  const result=await worker.fetch(new Request(origin+'/api/vote',{
    method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},
    body:JSON.stringify({round:0,action:'water',reason:'  One drink please  '})
  }),{DB})
  assert.deepEqual(await result.json(),{ok:true,reason:'One drink please'})
  assert.deepEqual((await get()).counts,{})
  const own=await get(cookie,'comments?round=0&version='+initial.version)
  assert.equal(own.myReason,'One drink please')
  assert.equal('reasons' in own,false)
  assert.deepEqual(own.counts,{water:1})
  sql.exec("INSERT OR IGNORE INTO votes VALUES(1,0,'b','feed',''),(1,0,'b','feed','')")
  sql.exec(settings('threshold 2'))
  assert.deepEqual((await get()).counts,{water:1,feed:1})
  assert.deepEqual((await get(cookie)).counts,{water:1,feed:1})
  sql.exec("INSERT INTO votes VALUES(1,0,'c','water','')")
  assert.deepEqual((await get()).counts,{water:1,feed:1})
  sql.exec("UPDATE round_counts SET updated=unixepoch()-301")
  assert.deepEqual((await get()).counts,{water:2,feed:1})
  assert.throws(()=>settings('threshold 0'))
  assert.throws(()=>settings('threshold 3; DELETE FROM votes'))
})

test('cached picks expire, recent list stays short and moderation invalidates it',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  assert.deepEqual(await comments(DB,1,0),[])
  const insert=sql.prepare("INSERT INTO votes VALUES(1,0,?,'wait',?)")
  for(let i=1;i<=30;i++)insert.run(String(i),'Garden note '+i)
  assert.deepEqual(await comments(DB,1,0),[])
  sql.exec('UPDATE round_comments SET expires=0')
  const list=await comments(DB,1,0)
  assert.equal(list.length,8)
  assert.equal(list[0].reason,'Garden note 30')
  assert.equal(list.at(-1).reason,'Garden note 23')
  sql.exec(moderate(30,'hidden'))
  assert.ok(!(await comments(DB,1,0)).some(r=>r.reason==='Garden note 30'))
  sql.exec(moderate(2,'featured'))
  assert.equal((await comments(DB,1,0))[0].reason,'Garden note 2')
  assert.deepEqual(await comments(DB,1,1),[])
  assert.deepEqual(await comments(DB,2,0),[])
})

test('short garden notes can be picked and an owner refresh replaces an empty snapshot',async t=>{
  const {sql,DB}=database(t)
  for(const migration of migrations)sql.exec(migration)
  assert.deepEqual(await comments(DB,1,0),[])
  sql.exec("INSERT INTO votes VALUES(1,0,'a','water','aise hi'),(1,0,'b','wait','ok'),(1,0,'c','wait','12345')")
  assert.deepEqual(await comments(DB,1,0),[])
  sql.exec(settings('refresh'))
  const picks=(await comments(DB,1,0)).filter(r=>r.choice)
  assert.deepEqual(picks,[{action:'water',reason:'aise hi',choice:'auto'}])
  assert.equal(sql.prepare('SELECT count(*) n FROM votes').get().n,3)
})
