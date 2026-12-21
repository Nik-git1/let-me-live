import {readFileSync,writeFileSync} from 'node:fs'
const read=file=>readFileSync(file,'utf8')
const engine=['simulation','scene','sky','picks','messages','replay'].map(name=>read('public/'+name+'.js').replace(/^import .*$/gm,'').replace(/^export /gm,'')).join('\n')
writeFileSync('simulator.html',read('simulator.template.html')
  .replace('/* garden styles */',()=>read('public/style.css')+'\n'+read('public/comments.css'))
  .replace('// garden engine',()=>engine))
