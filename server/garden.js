import {seed,ROUND,WEEK_ROUNDS,nextRound} from '../public/simulation.js'

export const query = (db,sql,...params)=>db.prepare(sql).bind(...params)
export const latest = (db,id)=>query(db,'SELECT * FROM checkpoints WHERE plant=? ORDER BY round DESC LIMIT 1',id).first()
export const start = (db,id,now)=>query(db,
  "INSERT OR IGNORE INTO checkpoints (plant,round,start,state,outcome,result) VALUES(?,0,?,?,'Seed planted',NULL)",
  id,Math.floor(now/300000)*300000,JSON.stringify(seed)).run()
export const totals = async (db,id,round)=>Object.fromEntries((await query(db,
  'SELECT action,count(*) n FROM votes WHERE plant=? AND round=? GROUP BY action',id,round)
  .all()).results.map(v=>[v.action,v.n]))

// Fill missing fields on read without rewriting historical snapshots.
const decode = row=>({...row,state:{...seed,...JSON.parse(row.state)}})

export async function history(db,id) {
  const {results}=await query(db,
    'SELECT round,state,outcome FROM checkpoints WHERE plant=? ORDER BY round DESC LIMIT 120',id).all()
  return results.map(decode)
}

export async function advance(db,id,now) {
  const latestRow=await latest(db,id)
  if (!latestRow) return null
  let row=decode(latestRow)
  while (now>=row.start+ROUND && (!row.state.dead || row.round<WEEK_ROUNDS)) {
    const next=nextRound(row,await totals(db,id,row.round))
    // A concurrent request may already have settled this round. Read its result if so.
    const saved=await query(db,`INSERT INTO checkpoints (plant,round,start,state,outcome,result)
      VALUES(?,?,?,?,?,?) ON CONFLICT(plant,round) DO NOTHING`,
      id,next.round,next.start,JSON.stringify(next.state),next.outcome,next.result).run()
    row=saved.meta.changes ? {plant:id,...next} : decode(await latest(db,id))
  }
  return row
}

// Only shared display counts can lag. Settlement still uses totals() over saved votes.
export async function displayCounts(db,id,round,threshold,mine){
  const snapshot=await query(db,'SELECT * FROM round_counts WHERE plant=? AND round=?',id,round).first()
  if(!snapshot)return {}
  if(snapshot.pending && (snapshot.pending>=threshold || snapshot.updated+300<=Date.now()/1000)){
    await query(db,`UPDATE round_counts SET published=live,through_id=last_id,pending=0,updated=unixepoch()
      WHERE plant=? AND round=? AND through_id=? AND pending>0`,id,round,snapshot.through_id).run()
    return JSON.parse(snapshot.live)
  }
  const counts=JSON.parse(snapshot.published)
  if(mine && mine.vote_id>snapshot.through_id)counts[mine.action]=(counts[mine.action]||0)+1
  return counts
}
