import {query} from './garden.js'
import {selectComments} from '../public/picks.js'

export async function board(db,id,round,known=''){
  const now=Math.floor(Date.now()/1000)
  const {message,automatic,revision,moderation,threshold,expires,payload}=await query(db,`
    SELECT message,automatic,revision,n.moderation,threshold,c.expires,
      CASE WHEN ? != n.moderation||':'||c.expires THEN c.payload END payload
    FROM notice n LEFT JOIN round_comments c
      ON c.plant=? AND c.round=? AND c.moderation=n.moderation AND c.expires>?
    WHERE n.id=1`,known,id,round,now).first()
  const info={message,revision,threshold}
  if(expires){
    const version=moderation+':'+expires
    return known===version?{...info,version}:{...info,version,reasons:JSON.parse(payload)}
  }
  const {results}=await query(db,`SELECT action,reason,choice FROM (
    SELECT action,reason,choice,c.rowid AS priority
    FROM comment_choices c JOIN votes v USING(plant,round,voter)
    WHERE c.plant=? AND c.round=? AND choice IN ('featured','top') AND reason<>''
    ORDER BY choice,priority DESC LIMIT 3
  ) UNION ALL SELECT action,reason,NULL FROM (
    SELECT action,reason FROM votes v LEFT JOIN comment_choices c USING(plant,round,voter)
    WHERE v.plant=? AND v.round=? AND reason<>'' AND choice IS NULL
    ORDER BY v.rowid DESC LIMIT 12
  )`,id,round,id,round).all()
  const selected=selectComments(results,automatic)
  const reasons=[...selected.filter(r=>r.choice),...selected.filter(r=>!r.choice).slice(0,5)]
  const until=now+1200
  await query(db,`INSERT INTO round_comments VALUES(?,?,?,?,?)
    ON CONFLICT(plant,round) DO UPDATE SET moderation=excluded.moderation,
    expires=excluded.expires,payload=excluded.payload
    WHERE moderation<excluded.moderation OR (moderation=excluded.moderation AND expires<=?)`,
    id,round,moderation,until,JSON.stringify(reasons),now).run()
  return {...info,version:moderation+':'+until,reasons}
}
export async function comments(db,id,round){
  return (await board(db,id,round)).reasons
}
