// Only run locally via the authenticated Wrangler CLI. Never import into the Worker.
// Clear the entire game, including legacy negative plant IDs. Keep schema and migrations.
export function restart(){
  return `DELETE FROM comment_choices;
    DELETE FROM round_comments;
    DELETE FROM round_counts;
    DELETE FROM reminders;
    DELETE FROM votes;
    DELETE FROM checkpoints;
    INSERT OR REPLACE INTO notice(id,threshold) VALUES(1,1);`
}

export function settings(command){
  if(command==='speed fast'||command==='speed slow'){
    const fast=command==='speed fast'
    return 'UPDATE notice SET moderation=moderation+1,fast='+(fast?1:0)+',threshold='+(fast?1:5)+' WHERE id=1'
  }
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
