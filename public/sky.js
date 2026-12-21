const night=['182441','273859','485377','756552','40394a']
const daylight=['faf5df','e6e7d8','b7c4b3','f7e4bd','c5aa84']
const skies=[
  [0,night,1],[5,night,1],
  [6,['926d8c','9b829f','676f98','d4a477','86615d'],0.35],
  [7,['ffe0a4','f6cebe','b7b6ce','ffe0ac','c59c81'],0],
  [9,daylight,0],[16,daylight,0],
  [18,['ffce87','f9ad89','b68aa2','fac187','af7660'],0],
  [19,['895979','84608a','4c507a','b58161','724e57'],0.4],
  [21,night,1],[24,night,1]
]
for(let i=1;i<=85;i++){
  const star=document.createElement('i')
  const size=i%7===0?2.5:1.4
  star.style.cssText='left:'+i*37.17%100+'%;top:'+i*i*13.47%100+'%;width:'+size+'px;height:'+size+'px;opacity:'+(0.3+i%6/10)
  document.getElementById('stars').append(star)
}
// India Standard Time is UTC + 05:30 throughout the year.
export function gardenMinutes(timestamp=Date.now()){
  return (Math.floor(timestamp/60000)+330)%1440
}

let paintedMinute
export function paintSky(minutes){
  if(minutes===paintedMinute)return
  paintedMinute=minutes
  const hour=minutes/60
  const index=skies.findIndex(([time])=>time>hour)
  const [start,from,stars]=skies[index-1]
  const [end,to,starEnd]=skies[index]
  const fraction=(hour-start)/(end-start)
  const mix=(a,b)=>a+(b-a)*fraction
  const wall=document.getElementById('wall')
  const properties=['sky','middle','horizon','wood','edge']
  properties.forEach((property,i)=>{
    const channels=[0,2,4].map(offset=>{
      const channel=hex=>parseInt(hex.slice(offset,offset+2),16)
      return Math.round(mix(channel(from[i]),channel(to[i])))
    })
    wall.style.setProperty('--'+property,'rgb('+channels.join(',')+')')
  })
  const darkness=mix(stars,starEnd)
  document.getElementById('stars').style.opacity=darkness
  wall.style.setProperty('--ray','rgba(255,247,189,'+(1-0.62*darkness)+')')
  document.body.classList.toggle('twilight',hour<6.25||hour>=18.75)
  const digits=n=>String(n).padStart(2,'0')
  const time=digits(Math.floor(hour))+':'+digits(minutes%60)
  document.getElementById('digital').textContent=time
}
