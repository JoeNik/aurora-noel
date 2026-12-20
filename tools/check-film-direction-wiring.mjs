import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const scene=readFileSync(new URL('../src/scene.js',import.meta.url),'utf8')
const tree=readFileSync(new URL('../src/tree.js',import.meta.url),'utf8')
const fail=[]
const requireMatch=(source,pattern,message)=>{if(!pattern.test(source))fail.push(message)}
const rejectMatch=(source,pattern,message)=>{if(pattern.test(source))fail.push(message)}
requireMatch(scene,/film-direction/, 'scene must import the five-style direction sampler')
requireMatch(scene,/filmDirection\(/, 'scene must sample direction from the shared director clock')
requireMatch(scene,/direction\.camera\./, 'direction camera values must affect the real film camera')
requireMatch(scene,/direction\.particle\./, 'direction particle values must affect the real particle layer')
requireMatch(scene,/rhythm:\s*direction\?\.photos/, 'direction photo rhythm must feed the visible gallery film')
requireMatch(scene,/tree\.film\(\{[\s\S]*filmPulse:/, 'direction pulse/float/turn values must reach the tree')
requireMatch(tree,/filmPulse|filmFloat|filmTurn/, 'tree must consume style-specific film motion')
rejectMatch(scene,/Math\.random\(\)/, 'director direction must not add frame-random visual noise')
if(fail.length){console.error('FILM DIRECTION WIRING REGRESSION:\n- '+fail.join('\n- '));process.exit(1)}
console.log('five-style film direction wiring intact')
