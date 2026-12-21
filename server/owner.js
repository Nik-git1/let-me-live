// Only run locally via the authenticated Wrangler CLI. Never import into the Worker.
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
  if(command==='plant auto')return "UPDATE notice SET voice='' WHERE id=1"
  if(command==='unannounce')return "UPDATE notice SET revision=revision+1,message='' WHERE id=1"
  const voice=command.startsWith('plant ')
  const max=voice?80:160
  const text=command.slice(voice?6:9).trim()
  if((!voice&&!command.startsWith('announce '))||!text||text.length>max||/[\x00-\x1f]/.test(text))
    throw Error('Enter '+(voice?'a plant message':'an announcement')+' of 1–'+max+' characters.')
  const field=voice?'voice':'revision=revision+1,message'
  return "UPDATE notice SET "+field+"=CAST(X'"+Buffer.from(text).toString('hex')+"' AS TEXT) WHERE id=1"
}
