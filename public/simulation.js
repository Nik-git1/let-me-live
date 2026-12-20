export const HOUR = 3600000, ROUND = 6*HOUR, DAY = 4*ROUND
export const WEEK_ROUNDS = 7*DAY/ROUND
export const actions = {
  water:'Water', drain:'Drain', brighter:'Brighten', dim:'Dim',
  left:'Tilt left', right:'Tilt right', feed:'Fertilize', wait:'Leave it be'
}
export const seed = {water:60, light:55, food:35, angle:0, lean:0,
  health:100, growth:0, burn:0, age:0, dead:false}
const clamp = n => Math.max(0, Math.min(100,n))

// The window is on the left. Exposure follows the stem, not the target angle.
export function exposure(p) {
  return clamp(p.light*(1-p.lean/200))
}

// Always integrate from the same checkpoint, in five-minute slices.
export function simulate(base, ms) {
  const p = {...base}
  for (let left = Math.max(0,ms); left > 0 && !p.dead; left -= 300000) {
    const dt = Math.min(left,300000)/HOUR
    const dry = Math.max(0,35-p.water)/35
    const wet = Math.max(0,p.water-76)/24
    const light=exposure(p)
    const glare = Math.max(0,light-78)/22
    const shade = Math.max(0,35-light)/35
    const excess = Math.max(0,p.food-65)/35
    const stress = dry+wet+glare+shade*0.5+excess
    p.water = clamp(p.water-dt*(.42+.006*light))
    p.food = clamp(p.food-dt*.12)
    p.health = clamp(p.health+dt*(stress < .1 ? .65 : -2*stress))
    p.growth = clamp(p.growth + dt*.7 * Math.max(0,1-stress) *
      (p.food<10 ? .7 : 1) * p.health/100)
    p.lean += (p.angle-p.lean)*dt/8
    p.burn = clamp(p.burn + dt*(glare*4+excess*2-.15))
    p.age += dt
    p.dead = p.health <= 0
  }
  return p
}

export function weekResult(p) {
  return p.dead ? 'Lost before bloom' :
    p.growth>=90 && p.health>=60 ? 'Flowered' : 'Still growing'
}

export function resolve(base, counts) {
  const p = simulate(base,ROUND)
  const total = Object.values(counts).reduce((sum,n)=>sum+n,0)
  if (p.dead || !total) return {p,total,outcome:p.dead?'Plant lost':'No votes · rested'}

  const {water=0,drain=0,brighter=0,dim=0,left=0,right=0,feed=0}=counts
  const changes=[]
  for (const [field,delta,positive,negative] of [
    ['water',18*(water-drain),'water','drain'],
    ['food',12*feed,'feed'],
    ['light',15*(brighter-dim),'brighter','dim'],
    ['angle',20*(right-left),'right','left']
  ]) {
    const before=p[field]
    const value=before+delta/total
    p[field]=field==='angle'?Math.max(-40,Math.min(40,value)):clamp(value)
    if (p[field]===before) continue
    const amount=Math.abs(p[field]-before).toFixed(1)
    changes.push(actions[delta>0?positive:negative]+' '+amount+(field==='angle'?'°':' pts'))
  }
  return {p,total,outcome:changes.join(' · ') || 'No change · rested'}
}

export function remark(p,round) {
  return p.dead?'Cause of death? Democracy.':p.water>76?'Do I look like a fish?':p.water<35?'I could drink a cloud.':exposure(p)>78?'Am I being interrogated?':p.food>65?'Easy on the protein shakes.':exposure(p)<35?'Who turned off the sky?':p.growth>=90?'I made you a flower!':['I’m rooting for us.','No pressure. Just my life.','Please vote responsibly.','Look, new leaves!'][round%4]
}

// Stored checkpoints are immutable. New optional fields inherit seed defaults.
export function nextRound(row,counts) {
  const {p,outcome,total}=resolve(row.state,counts)
  const round=row.round+1
  return {
    round, start:row.start+ROUND, state:p,
    outcome:outcome+' · '+total+' votes',
    result:round===WEEK_ROUNDS ? weekResult(p) : row.result
  }
}
