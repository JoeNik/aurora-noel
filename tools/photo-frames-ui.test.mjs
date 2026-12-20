import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
const choicesBlock = source.match(/const frameChoices=\[([\s\S]*?)\n\]/)?.[1] || ''
const picker = source.match(/<div className="frame-picker"[\s\S]*?<\/div>/)?.[0] || ''
const sampleRules = css.match(/\.frame-sample\{[\s\S]*?(?=@media)/)?.[0] || ''
const expectedChoices = [
  ['细金线','冰透取景框','ice'],
  ['无框悬浮','彩墨泼彩','ink'],
  ['曜石黑','圣诞松针','pine'],
  ['拍立得','奶油拍立得','polaroid'],
  ['雾面银','红金雪夜','night'],
]
const rule = selector => css.split(`${selector}{`)[1]?.split('}')[0] || ''

test('frame choices use the approved five looks without changing saved style ids', () => {
  const choices = [...choicesBlock.matchAll(/\{id:'([^']+)',label:'([^']+)',material:'([^']+)',description:'([^']+)'\}/g)]
  assert.deepEqual(choices.map(([,id,label,material]) => [id,label,material]), expectedChoices)
  for (const [,id,,,description] of choices) assert.ok(description.length > 0, `${id}: description is present`)
  assert.match(picker, /role="group" aria-label="相框样式"/)
  assert.match(picker, /type="button" className="frame-choice" key=\{option\.id\}/)
  assert.match(picker, /aria-pressed=\{frameStyle===option\.id\}/)
  assert.match(picker, /setFrameStyle\(option\.id\)/)
  assert.match(picker, /className=\{'frame-sample '\+option\.material\} aria-hidden="true"/)
  assert.match(picker, /<strong>\{option\.label\}<\/strong><span>\{option\.description\}<\/span>/)
})

test('material swatches use a compact two-column layout and visible keyboard focus', () => {
  assert.match(rule('.frame-picker'), /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
  assert.match(rule('.frame-choice'), /grid-template-rows:66px auto auto/)
  assert.match(css, /\.frame-choice\[aria-pressed=true\]/)
  assert.match(rule('.frame-choice:focus-visible'), /outline:2px solid/)
  assert.match(rule('.frame-choice:focus-visible'), /outline-offset:3px/)
  assert.match(css, /@media\(max-width:360px\)\{\.frame-choice\{padding:8px\}/)
})

test('all picker samples preserve the same 72 by 48 landscape window', () => {
  const sample = rule('.frame-sample')
  assert.match(sample, /box-sizing:content-box/, 'material padding cannot resize or recrop the print')
  assert.match(sample, /width:72px(?:;|$)/)
  assert.match(sample, /aspect-ratio:3\/2(?:;|$)/)
  assert.match(rule('.frame-sample-art'), /width:100%;height:100%/)
  assert.doesNotMatch(sampleRules, /\.frame-sample\.(?:ice|ink|pine|polaroid|night)(?:\s+\.frame-sample-art)?\{[^}]*(?:width|height|aspect-ratio):/, 'variants do not resize the print')
  assert.doesNotMatch(sampleRules, /\.frame-sample\.[\w-]+\s+\.frame-sample-art/, 'variants cannot independently crop or round the photo window')
  assert.equal(picker.match(/className="frame-sample-art" viewBox="0 0 90 60"/g)?.length, 1, 'all five samples share one inline print')
  assert.match(picker, /<Check className="frame-choice-check"/, 'selection has a non-colour cue')
})

test('original sample ornaments remain outside the opaque photo and use no external assets', () => {
  assert.match(rule('.frame-sample'), /isolation:isolate/)
  assert.match(rule('.frame-sample-art'), /position:relative;z-index:1/)
  const ornaments = rule('.frame-sample::before,.frame-sample::after')
  assert.match(ornaments, /position:absolute/)
  assert.match(ornaments, /z-index:0/)
  assert.match(ornaments, /pointer-events:none/)
  assert.doesNotMatch(sampleRules + picker, /url\(|@import|<image\b|<img\b/)
})

test('the five exterior materials show ice edges, scattered ink, pine, cream paper and red-gold stars', () => {
  assert.match(rule('.frame-sample.ice'), /#b8f3ff/)
  assert.match(rule('.frame-sample.ice::after'), /linear-gradient/)
  assert.match(rule('.frame-sample.ink::before'), /#c94f48/)
  assert.match(rule('.frame-sample.ink::before'), /linear-gradient/)
  assert.match(rule('.frame-sample.ink::after'), /radial-gradient/)
  assert.match(rule('.frame-sample.pine'), /#1a4a3c/)
  assert.match(rule('.frame-sample.pine::before'), /repeating-linear-gradient/)
  assert.match(rule('.frame-sample.pine::after'), /#eac370/)
  assert.match(rule('.frame-sample.polaroid'), /padding:2px 2px 8px/)
  assert.match(rule('.frame-sample.polaroid'), /#f5f0e4/)
  assert.match(rule('.frame-sample.night'), /#8b1823/)
  assert.match(rule('.frame-sample.night::after'), /radial-gradient/)
  assert.match(rule('.frame-sample.night::after'), /#f6dca5/)
})

test('ink frame description and marks use warm red, gold and pine green', () => {
  assert.match(choicesBlock, /\{id:'无框悬浮',label:'彩墨泼彩',material:'ink',description:'[^']*暖红、金与松绿[^']*'\}/)
  const ink = rule('.frame-sample.ink::before')
  for (const color of ['#c94f48','#eac370','#386b49']) assert.match(ink, new RegExp(color), `ink marks include ${color}`)
})

test('pine frame description names berry red and its exterior includes a small berry accent', () => {
  assert.match(choicesBlock, /\{id:'曜石黑',label:'圣诞松针',material:'pine',description:'[^']*松针绿、暖金与少量浆果红[^']*'\}/)
  assert.match(rule('.frame-sample.pine::after'), /#b52e45/)
})
