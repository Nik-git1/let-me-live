import {exposure} from './simulation.js'

// Edit the lines here to change the automatic plant voice.
export const messages={
  dead:['Cause of death? Democracy.','I gave it my last leaf.'],
  thirsty:['I could drink a cloud.','Even my roots are thirsty.'],
  soaked:['Do I look like a fish?','My toes are swimming.'],
  hot:['Am I being interrogated?','That window has no chill.'],
  dark:['Who turned off the sky?','Is it still night out there?'],
  overfed:['Easy on the protein shakes.','I’m full down to my roots.'],
  weak:['Still here. Just a little wobbly.','One leaf at a time.'],
  bloom:['I made you a flower!','Look what we grew together.'],
  happy:['I’m rooting for us.','No pressure. Just my life.','Please vote responsibly.','Look, new leaves!']
}
export function remark(p,round,override=''){
  if(override)return override
  const mood=p.dead?'dead':p.water<35?'thirsty':p.water>76?'soaked':
    exposure(p)>78?'hot':exposure(p)<35?'dark':p.food>65?'overfed':
    p.health<60?'weak':p.growth>=90?'bloom':'happy'
  const lines=messages[mood]
  return lines[round%lines.length]
}
