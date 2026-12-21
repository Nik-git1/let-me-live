import {query} from './garden.js'
import {selectComments} from '../public/picks.js'

export async function board(db,id,round,known=''){
  const now=Math.floor(Date.now()/1000)
  const {message,voice,revision,fast,moderation,threshold,expires,payload}=await query(db,`
    SELECT message,voice,revision,fast,n.moderation,threshold,c.expires,
      CASE WHEN ? != n.moderation||':'||c.expires THEN c.payload END payload
    FROM notice n LEFT JOIN round_comments c
      ON c.plant=? AND c.round=? AND c.moderation=n.moderation AND c.expires>?
    WHERE n.id=1`,known,id,round,now).first()
  const info={message,voice,revision,pollMs:fast?5000:300000,threshold}
  if(expires){
    const version=moderation+':'+expires
    return known===version?{...info,version}:{...info,version,reasons:selectComments(JSON.parse(payload))}
  }
  const {results}=await query(db,`SELECT action,reason,display_name AS name FROM votes v
    LEFT JOIN comment_choices c USING(plant,round,voter)
    WHERE v.plant=? AND v.round=? AND reason<>'' AND (choice IS NULL OR choice!='hidden')
    ORDER BY v.rowid DESC LIMIT 12`,id,round).all()
  const reasons=selectComments(results)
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
