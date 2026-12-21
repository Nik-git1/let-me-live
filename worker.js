import {cleanComment,displayName} from './public/picks.js'
import {board} from './server/comments.js'
import {actions,ROUND,simulate} from './public/simulation.js'
import {validEndpoint,sendReminders} from './push.js'
import {advance,history,latest,query,start,displayCounts} from './server/garden.js'

const localHost = host=>['localhost','127.0.0.1','[::1]'].includes(host)
async function verify(env,token,host) {
  if (localHost(host) && !env.TURNSTILE_SECRET) return true
  if (!token || !env.TURNSTILE_SECRET) return false
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
    method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token})
  })
  const check = await r.json()
  return check.success && check.hostname===host
}

export default {
  async scheduled(event,env) {
    const now = Date.now()
    for (const id of [1,2]) await advance(env.DB,id,now)
    await sendReminders(env,now)
  },
  async fetch(req,env) {
    const {pathname,searchParams,hostname,origin} = new URL(req.url)
    const db = env.DB, id = searchParams.get('plant')==='2'?2:1
    const cookie = req.headers.get('Cookie')?.match(/(?:^|; *)garden=([a-f0-9-]{36})(?:;|$)/)?.[1]
    const voter = cookie || crypto.randomUUID()
    const headers = {'Cache-Control':'private,no-store'}
    if (!cookie) headers['Set-Cookie']='garden='+voter+'; Max-Age=31536000; HttpOnly; SameSite=Strict; Path=/'+(localHost(hostname)?'':'; Secure')
    const reply = (data,status=200)=>Response.json(data,{headers,status})
    const error = (message,status=400)=>reply({error:message},status)
    const post = req.method==='POST'
    if (post && (!cookie || req.headers.get('Origin')!==origin ||
      req.headers.get('Content-Type')!=='application/json')) return error('Refresh before voting.',403)
    if (pathname==='/api/plant' && !post && id===1 && !await latest(db,1)) await start(db,1,Date.now())
    if (pathname==='/api/plant2' && post) {
      const first = await advance(db,1,Date.now())
      if (!first?.result) return error('Unlocks after day seven.',403)
      await start(db,2,Date.now())
      return reply({ok:true})
    }
    const row = await advance(db,id,Date.now())
    if (!row) return error('Plant unavailable.',404)
    const {round,state}=row
    const end = row.start+ROUND
    if(req.method==='GET' && pathname==='/api/previous'){
      if(!round || searchParams.get('round')!==String(round))return error('Round changed. Refresh the garden.',409)
      const before=Number(searchParams.get('before') || Number.MAX_SAFE_INTEGER)
      if(!Number.isSafeInteger(before)||before<1)return error('Invalid page')
      const {results}=await query(db,`SELECT v.rowid cursor,v.action,v.display_name name,v.reason
        FROM votes v LEFT JOIN comment_choices USING(plant,round,voter)
        WHERE v.plant=? AND v.round=? AND v.rowid<? AND v.reason<>'' AND (choice IS NULL OR choice!='hidden')
        ORDER BY v.rowid DESC LIMIT 21`,id,round-1,before).all()
      const comments=results.slice(0,20).map(v=>({
        name:displayName(v.name),action:v.action,reason:cleanComment(v.reason)
      })).filter(v=>v.reason)
      return reply({comments,next:results.length>20?results[19].cursor:null})
    }
    const mine = await query(db,`SELECT v.rowid vote_id,action,display_name AS name,
      CASE WHEN choice='hidden' THEN '' ELSE reason END reason
      FROM votes v LEFT JOIN comment_choices USING(plant,round,voter)
      WHERE v.plant=? AND v.round=? AND v.voter=?`,id,round,voter).first()
    const push = env.VAPID_PRIVATE && env.VAPID_PUBLIC
    if (!post && (pathname==='/api/plant'||pathname==='/api/comments')) {
      const known=pathname==='/api/comments' && searchParams.get('round')===String(round)
        ? searchParams.get('version')||'' : ''
      const {threshold,...notes}=await board(db,id,round,known)
      const counts=await displayCounts(db,id,round,threshold,mine)
      const summary={round,start:row.start,counts,...notes,mine:mine?.action,myReason:cleanComment(mine?.reason),myIdentity:mine?{name:mine.name}:null}
      if(pathname==='/api/comments')return reply(summary)
      const {votesCast}=await query(db,'SELECT count(*) votesCast FROM votes WHERE plant=? AND voter=?',id,voter).first()
      const second = id===2 || !!await latest(db,2)
      const previous=round ? await query(db,'SELECT live FROM round_counts WHERE plant=? AND round=?',id,round-1).first() : null
      return reply({...row,previousCounts:JSON.parse(previous?.live||'{}'),now:Date.now(),end,...summary,votesCast,second,
        siteKey:env.TURNSTILE_SITE_KEY,publicKey:push})
    }
    if (pathname==='/api/history' && !post) return reply(await history(db,id))
    if (!post || !['/api/vote','/api/remind'].includes(pathname)) return error('Not found',404)
    if (Number(req.headers.get('Content-Length'))>5000) return error('Too long')
    const body = await req.json().catch(()=>null)
    if (body?.round!==round || simulate(state,Date.now()-row.start).dead) return error('Round closed. Refresh the garden.',409)
    if (pathname==='/api/remind') {
      if (!push || !mine || !validEndpoint(body.endpoint)) return error('Push unavailable for this browser.')
      await query(db,'INSERT OR IGNORE INTO reminders (endpoint,due) VALUES(?,?)',body.endpoint,end).run()
      return reply({ok:true})
    }
    if (mine) return error('Already voted.',409)
    if (!Object.hasOwn(actions,body.action) || typeof body.action!=='string') return error('Unknown action')
    const name=displayName(body.name)
    if(String(body.name??'').trim()&&!name)return error('Use a friendly name up to 24 characters, or leave it blank.')
    const raw=String(body.reason??'').trim()
    const reason=cleanComment(raw)
    if(raw&&!reason)
      return error('Please keep it friendly, under 100 characters and link-free.')
    if (!await verify(env,body.token,hostname)) return error('Verification failed. Try again.',403)
    const saved = await query(db,`INSERT OR IGNORE INTO votes (plant,round,voter,action,reason,display_name)
      SELECT ?,?,?,?,?,? WHERE unixepoch() < ?`,id,round,voter,body.action,reason,name,end/1000).run()
    return saved.meta.changes ? reply({ok:true,reason,myIdentity:{name}}) : error('Round closed or already voted.',409)
  }
}
