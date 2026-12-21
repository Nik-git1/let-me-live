import {query} from './garden.js'
import {selectComments} from '../public/picks.js'

export async function board(db,id,round){
  const {message,automatic,revision}=await query(db,'SELECT message,automatic,revision FROM notice WHERE id=1').first()
  const {results}=await query(db,`SELECT action,reason,choice FROM (
    SELECT action,reason,choice,c.rowid AS priority
    FROM comment_choices c JOIN votes v USING(plant,round,voter)
    WHERE c.plant=? AND choice IN ('featured','top') AND reason<>''
    ORDER BY choice,priority DESC LIMIT 20
  ) UNION ALL SELECT action,reason,NULL FROM (
    SELECT action,reason FROM votes v LEFT JOIN comment_choices c USING(plant,round,voter)
    WHERE v.plant=? AND v.round=? AND reason<>'' AND choice IS NULL
    ORDER BY v.rowid DESC LIMIT 60
  )`,id,id,round).all()
  return {message,revision,reasons:selectComments(results,automatic)}
}
export async function comments(db,id,round){
  return (await board(db,id,round)).reasons
}
