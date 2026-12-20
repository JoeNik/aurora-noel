import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const scene=readFileSync(new URL('../src/scene.js',import.meta.url),'utf8')
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8')
const failures=[]
function requireMatch(source,pattern,message){if(!pattern.test(source))failures.push(message)}
function rejectMatch(source,pattern,message){if(pattern.test(source))failures.push(message)}

requireMatch(scene,/filmTimeline\(directorClock,\{\.\.\.director,photoCount:gallery\.count\(\)\}\)/,'scene must derive the ordered single-photo loop from the shared director clock and real album size')
requireMatch(scene,/entranceSeed:timeline\.entranceSeed/,'the current cycle seed must reach Gallery')
requireMatch(scene,/entranceVariant:timeline\.entranceVariant/,'Gallery must receive the stable entrance variant')
requireMatch(scene,/photoCycle:timeline\.photoCycle/,'Gallery must receive the album cycle')
requireMatch(scene,/seekFilmClock\(directorClock,direction,director\)/,'manual scene navigation must use the shared timeline seek function')
requireMatch(main,/filmTimeline\(directorClock,directorOptions\)/,'title must derive its chapter from the shared timeline state')
requireMatch(main,/key=\{directorTimeline\.sceneIndex\}/,'title remount key must use the timeline scene index')
requireMatch(main,/seekDirector\(-1\)/,'previous-scene button must seek through the world timeline')
requireMatch(main,/seekDirector\(1\)/,'next-scene button must seek through the world timeline')
rejectMatch(main,/setInterval\([^\n]*(director|film|title)/i,'film title must not run on a separate interval clock')
rejectMatch(scene,/trailPositions\[i\*3\]=Math\.cos\(turn\)/,'tree ribbon must not overwrite the transient photo trail geometry')
requireMatch(scene,/filmRibbon\.material\.opacity/,'tree-anchored ribbon must have its own film opacity lifecycle')
if(failures.length){console.error('FILM TIMELINE WIRING REGRESSION:\n- '+failures.join('\n- '));process.exit(1)}
console.log('shared film timeline wiring intact')
