import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const scene = readFileSync(new URL('../src/scene.js', import.meta.url), 'utf8')

test('scene owns one reusable generic film atmosphere root and binds it to the shared direction clock', () => {
  assert.match(scene, /import\s*\{\s*makeFilmAtmosphere\s*\}\s*from\s*['"]\.\/film-atmosphere['"]/, 'scene must own the reusable atmosphere module')
  assert.match(scene, /const\s+filmAtmosphere\s*=\s*makeFilmAtmosphere\(\{\s*lite\s*\}\)/, 'build the particle/geometry pool once with the scene')
  assert.match(scene, /scene\.add\(filmAtmosphere\.root\)/, 'attach the module root to the same Three scene')
  assert.match(scene, /filmAtmosphere\.frame\(direction\?\.scene,\s*\{\s*active:\s*director\.enabled\s*&&\s*!auroraFilm,\s*reduce\s*\}\)/, 'sample from the shared absolute-clock descriptor and suppress generic decor during Aurora')
  assert.match(scene, /filmAtmosphere\.dispose\(\)/, 'dispose the root before generic scene traversal')
  const sample = scene.indexOf('filmAtmosphere.frame(direction?.scene')
  const direction = scene.indexOf('const direction=director.enabled&&!auroraFilm?filmDirection')
  assert(direction >= 0 && sample > direction, 'the descriptor must be generated before atmosphere consumes it')
  assert(scene.indexOf('filmAtmosphere.dispose()') < scene.indexOf('scene.traverse(object=>'), 'avoid disposing owned atmosphere resources twice')
})
