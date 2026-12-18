// Owner-confirmed fixes (2026-12-17). Do not remove these behaviours; if you refactor, keep the outcome and update this check.
import {readFileSync} from 'node:fs'
const g=readFileSync(new URL('../src/gallery.js',import.meta.url),'utf8')
const fail=[]
// 1. Opened photo must not be greyed by the transparent shadow drawn over it.
if(!/shadow\.visible\s*=\s*false/.test(g))fail.push('shadow must be hidden (or otherwise never drawn over the art) while a photo is open')
// 2. Crop must come from coverCrop, same as the album preview.
if(!/coverCrop\(card\.adjustment,card\.sourceAspect,card\.aspect\)/.test(g))fail.push('3D card crop must use coverCrop like the album preview')
// 3. Photo and mat must be unlit and not tone-mapped, so white stays white.
const art=g.match(/const art=new T\.Mesh\([^\n]*/)?.[0]||'',mat=g.match(/const mat=new T\.Mesh\([^\n]*/)?.[0]||''
if(!/MeshBasicMaterial/.test(art)||!/toneMapped:false/.test(art))fail.push('art must be MeshBasicMaterial with toneMapped:false')
if(/MeshStandardMaterial/.test(mat)&&!/emissive/.test(mat))fail.push('mat must not be darkened by scene lights')
// 4. Closing must not update the stored home target from a current position.
if(/\.\s*home\s*\.\s*(?:copy|set)\s*\(\s*[^)]*\.\s*group\s*\.\s*position\b/.test(g)||/\.\s*home\s*=\s*[^;\n]*\.\s*group\s*\.\s*position\b/.test(g))fail.push('closing must preserve the stored home transform instead of copying the opened group position')
// 5. Broaden the picking ray, never the card's render membership.
function functionSource(name){const start=g.indexOf(`  function ${name}(`);if(start<0)return '';const end=g.indexOf('\n  function ',start+1);return g.slice(start,end<0?g.length:end)}
const visibleHit=functionSource('visibleHit'),homeHit=functionSource('hitTest'),cardLayer=functionSource('setCardLayer')
if(!/\bray\s*\.\s*layers\s*\.\s*set\s*\(\s*1\s*\)/.test(visibleHit)||!/\bray\s*\.\s*layers\s*\.\s*enable\s*\(\s*2\s*\)/.test(visibleHit))fail.push('visible hit testing must explicitly enable picking layers 1 and 2 on the raycaster')
if(!/\bray\s*\.\s*layers\s*\.\s*set\s*\(\s*1\s*\)/.test(homeHit)||/\blayers\s*\.\s*enable\s*\(/.test(homeHit))fail.push('home hit testing must reset the raycaster to layer 1 only')
if(!/\.\s*layers\s*\.\s*set\s*\(\s*layer\s*\)/.test(cardLayer)||/\.\s*layers\s*\.\s*enable\s*\(/.test(cardLayer))fail.push('promoted cards must belong to exactly one render layer, not both photo passes')
if(fail.length){console.error('OWNER FIX REGRESSION:\n- '+fail.join('\n- '));process.exit(1)}
console.log('owner-confirmed fixes intact')
