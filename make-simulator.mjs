import {readFileSync,writeFileSync} from 'node:fs'
const read=file=>readFileSync(file,'utf8')
const engine=['simulation','scene'].map(name=>read('public/'+name+'.js').replace(/^export /gm,'')).join('\n')
writeFileSync('simulator.html',read('simulator.template.html')
  .replace('/* garden styles */',()=>read('public/style.css'))
  .replace('// garden engine',()=>engine))
