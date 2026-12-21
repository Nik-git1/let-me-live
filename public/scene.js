export const draw=makeDraw(document.querySelector('canvas'))
export function showLight(p){
  document.getElementById('wall').style.setProperty('--beam',p.light/100)
  const degrees=n=>Math.round(n)+'°'
  document.getElementById('tilt').textContent='Lean '+degrees(p.lean)+' → '+degrees(p.angle)
}

export function makeDraw(canvas){
const c=canvas.getContext("2d")
function gradient(x,y,X,Y,...colors){
  const g=c.createLinearGradient(x,y,X,Y)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function oval(x,y,w,h,color,angle=0){
  c.beginPath()
  c.ellipse(x,y,w,h,angle,0,2*Math.PI)
  c.fillStyle=color
  c.fill()
}
function shape(path,color,width){
  const line=new Path2D(path)
  if(width){
    c.lineWidth=width
    c.strokeStyle=color
    c.stroke(line)
  }else{
    c.fillStyle=color
    c.fill(line)
  }
}
function leaf(x,y,side,size,angle,p){
  c.save()
  c.translate(x,y)
  c.scale(side*size,size)
  c.rotate(angle)
  const stressed=p.dead||p.health<55||p.water>76
  const tip=p.dead||p.burn>35?'#99582e':stressed?'#dfbb50':'#b6cf56'
  shape('M0 0 Q18 -38 65 -10 Q37 23 0 0',gradient(0,0,62,-10,stressed?'#775322':'#214b2b',stressed?'#ae842a':'#559536',tip))
  shape('M0 0 Q18 -38 65 -10 Q30 -13 0 0','#fbffbd36')
  shape('M0 0 Q30 -13 64 -10','#eaf5a797',1)
  for(let i=1;i<=5;i++){
    const u=i/7, X=60*u+4*u*u, Y=-26*u+16*u*u
    for(const d of [-1,1])shape(`M${X} ${Y} q8 0 15 ${d*10*Math.sin(Math.PI*u)-2}`,'#ffffd449',.65)
  }
  c.restore()
}
return function draw(p,t,action){
  c.setTransform(2,0,0,2,0,0)
  c.clearRect(0,0,420,480)
  c.save()
  c.translate(210,365)
  c.filter='blur(7px)'
  oval(50,86,109,12,'#59351f37')
  c.filter='none'
  oval(0,85,58,8,'#4f301d55')
  const clay=gradient(-69,0,69,0,'#b25e3d','#eb9970','#d37950','#ac5638','#783a2a')
  shape('M-65 6 L-51 80 Q0 96 51 80 L65 6Z',clay)
  shape('M-64 12 Q0 34 64 12 L62 29 Q0 47 -62 27Z','#52220d44')
  shape('M-71 0 L-69 21 Q0 42 69 21 L71 0Z',clay)
  oval(0,0,71,14,'#f4ab81')
  oval(0,0,65,11,'#8d432e')
  oval(0,3,62,9,p.water>65?'#38241b':'#563825')
  for(let i=0;i<45;i++)oval(Math.sin(i*13)*52,3+Math.cos(i*7)*4,1+i%3,1,i%2?'#ac825d':'#301d15')
  const h=60+p.growth*2.35
  const bend=p.dead?85:p.lean*1.4+Math.sin(t*1.3)*2
  const point=u=>[bend*u*u,-h*u+(p.dead?h*.85*u*u:0)]
  const [x,y]=point(1)
  const stem=`M0 3 Q0 ${-h/2} ${x} ${y}`
  shape(stem,p.dead?'#805339':'#436326',5)
  shape(stem,'#d5e48b80',1.6)
  const pairs=1+Math.floor(p.growth/24)
  for(let i=0;i<pairs;i++){
    for(const side of [-1,1]){
      const u=.93-i*.175+side*.035
      const droop=(100-p.health)*.01+Math.max(0,35-p.water)*.013
      leaf(...point(u),side,(.76+i*.09+side*.07)*(1+p.growth*.003),
        -.45+i*.17+side*.16+droop+.035*Math.sin(t+i),p)
    }
  }
  if(!p.dead && p.growth>70){
    const radius=p.growth>=90&&p.health>=60?18:4
    for(let i=0;i<9;i++){
      const a=i*Math.PI*2/9
      oval(x+radius*Math.cos(a),y+radius*Math.sin(a),radius,8,i%2?'#ec916b':'#ffbb93',a)
    }
    oval(x,y,9,9,'#e6a22b')
  }
  if(action==='water'||action==='fertilize')for(let i=0;i<18;i++)
    oval(Math.sin(i*47)*54,-95+(t*68+i*13)%95,2,3,action==='water'?'#6eaccb':'#bc8545')
  c.restore()
}
}
