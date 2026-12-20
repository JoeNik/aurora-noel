import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const scene=readFileSync(new URL('../src/scene.js',import.meta.url),'utf8')
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8')
const styles=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8')

test('debug preview can freeze an exact director timestamp for repeatable visual inspection',()=>{
  assert.match(scene,/window\.__aurora=\{[\s\S]*?setClock\(value\)[\s\S]*?gallery\.setDirector\(director\)[\s\S]*?gallery\.setFilm\(\{active:false\}\)[\s\S]*?getClock:/)
})

test('the dedicated Aurora scene shares one exact state with its tree and captured code panel',()=>{
  assert.match(scene,/import\s*\{\s*makeFilmCodePanel\s*\}\s*from\s*['"]\.\/film-code-panel['"]/)
  assert.match(scene,/camera\.add\(filmCodePanel\.root\)/)
  assert.match(scene,/filmCodePanel\.frame\(\{[^}]*active:showAuroraCode[^}]*time:directorClock[^}]*state:auroraState/s)
  assert.match(scene,/filmCodePanel\.dispose\(\)/)
  assert.match(scene,/filmCodePanel\.frame\(\{\s*active:false/)
})

test('director opens Aurora by default without starting audio, and hides the chapter card over its build',()=>{
  assert.match(main,/style:'极光造树'/)
  assert.match(main,/music:false/)
  assert.match(main,/!\(directorUi&&directorOptions\.style==='极光造树'\).*film-title/s)
})

test('Aurora code visibility is user-configurable in director setup and layout state is passed to the scene',()=>{
  assert.match(main,/codePanel:true/)
  assert.match(main,/checked=\{options\.codePanel!==false\}[\s\S]*?显示极光代码框/)
  assert.match(main,/directorOptions\.style==='极光造树'&&directorOptions\.codePanel!==false/)
  assert.match(main,/function updateDirectorOptions\(next\)/)
  assert.match(main,/world\.current\?\.setDirector\(\{\.\.\.changed,enabled:true,paused:directorPaused\}\)/)
  assert.match(scene,/const showAuroraCode=auroraFilm&&director\.codePanel!==false/)
  assert.match(scene,/const frameOffset=showAuroraCode\?\.24:0/)
  assert.match(scene,/controls\.target\.set\(Math\.cos\(angle\)\*frameOffset,1\.25,-Math\.sin\(angle\)\*frameOffset\)/)
  assert.match(styles,/film-code-panel/)
})
