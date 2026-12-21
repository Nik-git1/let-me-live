// Only run locally via the authenticated Wrangler CLI. Never import into the Worker.
export function moderate(id,choice){
  if(!Number.isSafeInteger(id)||id<1||!['featured','top','hidden','clear'].includes(choice))
    throw Error('Choose a listed comment and action.')
  const match=`FROM votes WHERE rowid=${id} AND plant IN (1,2) AND reason<>''`
  // REPLACE also removes the previous featured selection for this plant.
  return choice==='clear'
    ? `DELETE FROM comment_choices WHERE (plant,round,voter) IN (SELECT plant,round,voter ${match})`
    : `INSERT OR REPLACE INTO comment_choices SELECT plant,round,voter,'${choice}' ${match}`
}

// Archive both pots under unused negative IDs. Keep every vote and checkpoint.
export function restart(stamp){
  if(!Number.isSafeInteger(stamp)||stamp<=0)throw Error('Invalid archive ID')
  return ['comment_choices','votes','checkpoints'].map(table=>
    `UPDATE ${table} SET plant=-${stamp}-plant WHERE plant IN (1,2);`).join('\n')
}
