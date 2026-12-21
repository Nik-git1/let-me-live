import {query} from './garden.js'

export async function comments(db,id,round){
  const {results}=await query(db,`SELECT action,reason,choice FROM (
    SELECT action,reason,choice,c.rowid AS priority
    FROM comment_choices c JOIN votes v USING(plant,round,voter)
    WHERE c.plant=? AND choice IN ('featured','top') AND reason<>''
    ORDER BY choice,priority DESC LIMIT 3
  ) UNION ALL SELECT action,reason,NULL FROM (
    SELECT action,reason FROM votes v LEFT JOIN comment_choices c USING(plant,round,voter)
    WHERE v.plant=? AND v.round=? AND reason<>'' AND choice IS NULL
    ORDER BY v.rowid DESC LIMIT 8
  )`,id,id,round).all()
  return results
}
