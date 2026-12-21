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
  return ['round_comments','round_counts','comment_choices','votes','checkpoints'].map(table=>
    `UPDATE ${table} SET plant=-${stamp}-plant WHERE plant IN (1,2);`).join('\n')
}

export function settings(command){
  if(command==='refresh')return 'UPDATE notice SET moderation=moderation+1 WHERE id=1'
  if(/^threshold ([1-9]\d{0,3}|10000)$/.test(command))
    return 'UPDATE notice SET threshold='+Number(command.split(' ')[1])+' WHERE id=1'
  if(command.startsWith('threshold'))throw Error('Use threshold 1–10000.')
  if(command==='auto on'||command==='auto off')
    return 'UPDATE notice SET automatic='+(command==='auto on'?1:0)+' WHERE id=1'
  if(command==='unannounce')return "UPDATE notice SET revision=revision+1,message='' WHERE id=1"
  const text=command.slice(9).trim()
  if(!command.startsWith('announce ')||!text||text.length>160||/[\x00-\x1f]/.test(text))
    throw Error('Use announce followed by 1–160 characters.')
  // Hex keeps punctuation and SQL delimiters out of Wrangler command parsing.
  return "UPDATE notice SET revision=revision+1,message=CAST(X'"+Buffer.from(text).toString('hex')+"' AS TEXT) WHERE id=1"
}
