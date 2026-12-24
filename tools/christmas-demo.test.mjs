import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const size = path => statSync(new URL(path, root)).size

test('local dev mode ships a batch of local Christmas character photos (Santa, Elsa, Labrador)', () => {
  assert.match(read('.env.development'), /^VITE_CHRISTMAS_DEMO=1$/m, 'development mode turns on the Christmas demo')
  const demo = read('src/christmas-demo.js')
  assert.match(demo, /export const christmasDemo=/)
  assert.match(demo, /VITE_CHRISTMAS_DEMO==='1'/)
  const ids = [...demo.matchAll(/id:'christmas-(\d+)'/g)].map(match => Number(match[1]))
  assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], 'sixteen default photos are declared')
  const names = [...demo.matchAll(/name:'([^']+)'/g)].map(match => match[1])
  for (const subject of ['圣诞老人', '爱莎公主', '拉布拉多警长']) {
    assert.ok(names.some(name => name.includes(subject)), `the default set includes ${subject} photos`)
  }
  for (let index = 1; index <= 16; index += 1) {
    const match = demo.match(new RegExp(`id:'christmas-${index}'[^}]*url:asset\\('([^']+)'\\)`))
    assert.ok(match, `photo ${index} has a local asset path`)
    assert.ok(!/^https?:/.test(match[1]), `photo ${index} is served locally, not from a remote CDN`)
    assert.ok(existsSync(new URL(`public/${match[1]}`, root)), `public/${match[1]} exists`)
    assert.ok(size(`public/${match[1]}`) > 30_000, `public/${match[1]} is a real photo`)
  }
  assert.ok(existsSync(new URL('public/christmas/CREDITS.md', root)), 'photo source and license credits are kept next to the images')
})

test('the local demo defaults the main scene to the Christmas photos without touching uploads', () => {
  const main = read('src/main.jsx')
  assert.ok(main.includes("import { christmasPhotos } from './christmas-demo'"))
  assert.ok(main.includes('const [defaults]=useState(christmasPhotos)'))
  assert.ok(main.includes('const photos=[...defaults.filter(item=>!activeRemoved.includes(item.id)),...(giftActive?gift.photos:uploads)]'))
  assert.ok(main.includes('useEffect(()=>{world.current?.photos(photos)},[uploads,gift,removed])'), 'removing a default photo updates the scene')
})

test('the local demo defaults the music to the bundled Christmas track and keeps the static/online tracks intact', () => {
  const sound = read('src/sound.js')
  assert.ok(sound.includes("VITE_STATIC==='1'?fallbackTrack"), 'static mode still falls back to the bundled Silent Night track')
  assert.ok(sound.includes("import { christmasDemo, christmasTrack } from './christmas-demo'"), 'demo mode reads the Christmas track descriptor')
  assert.ok(sound.includes("christmasDemo&&christmasTrack?christmasTrack.src"), 'demo mode points at the bundled Christmas track')
  assert.ok(read('src/christmas-demo.js').includes('christmas-jingle-bells.mp3'))
  assert.ok(sound.includes("'Jingle Bells · Kevin MacLeod'"), 'the player shows the real track title in demo mode')
  assert.ok(existsSync(new URL('public/audio/christmas-jingle-bells.mp3', root)))
  assert.ok(size('public/audio/christmas-jingle-bells.mp3') > 1_000_000, 'the bundled track is a full song')
  assert.ok(size('public/audio/christmas-we-wish-you-merry-christmas.mp3') > 1_000_000, 'the alternate Christmas track is bundled')
  assert.ok(size('public/audio/christmas-silent-night.mp3') > 1_000_000, 'the calm alternate Christmas track is bundled')
  const demo = read('src/christmas-demo.js')
  assert.ok(demo.includes("params?.get('music')"), 'recording can pick an alternate track with ?music=')
  assert.ok(demo.includes("demoTracks[demoMusic]||demoTracks['jingle-bells']"), 'Jingle Bells is the default track')
})
