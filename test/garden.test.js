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
