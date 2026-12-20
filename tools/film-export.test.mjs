import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { filmTimeline, filmPaces } from '../src/film-timeline.js'
import { auroraFilmState } from '../src/film-aurora.js'
const exporter = await import('../src/film-export.js').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND') return {}
  throw error
})

const planFor = (...args) => {
  assert.equal(typeof exporter.planFilmExport, 'function', 'export needs a duration-aware film plan')
  return exporter.planFilmExport(...args)
}

test('default ten-second aurora reproduces the missing-photo bug without an export plan', () => {
  const options = { style: '极光造树', pace: 'normal', photoSeconds: 4.5 }
  assert.equal(filmTimeline(9.99, options).photosVisible, false)
})

test('every short film fits complete readable photo cycles inside the exact requested recording duration', () => {
  for (const style of ['极光造树', '温柔慢镜', '经典环绕', '产品橱窗', '动感快切', '星河梦境']) {
    for (const duration of [5, 10, 15, 30, 60]) for (const pace of Object.keys(filmPaces)) {
      const original = { style, pace, photoSeconds: 4.5, sceneSeconds: 12, photos: true }
      const plan = planFor(duration, original, 6)
      const endClock = duration * filmPaces[pace]
      assert.equal(plan.duration, duration, 'never silently extend the selected recording')
      assert.deepEqual(original, { style, pace, photoSeconds: 4.5, sceneSeconds: 12, photos: true }, 'do not mutate preview options')
      assert.equal(plan.options.pace, pace)
      const state = filmTimeline(endClock - 1e-6, plan.options)
      assert(state.photosVisible, `${style} ${duration}s ${pace}: photo appears before the recording ends`)
      assert(state.photoPhase > .99, 'record through the return path instead of truncating a card')
      assert(plan.photoCycles >= 1 && plan.photoCycles <= 6)
      assert(Math.abs(state.photoIndex + 1 - plan.photoCycles) < 1e-8)
      assert(plan.options.photoSeconds / filmPaces[pace] >= 1.99, 'each photo gets at least two wall-clock seconds')
      assert(filmTimeline(endClock * .4, plan.options).photosVisible, 'do not spend the whole short clip on the opening')
    }
  }
})

test('export aurora growth, orbit and photo phase all honor the same shortened timeline', () => {
  const { options } = planFor(10, { style: '极光造树', photoSeconds: 4.5 }, 3)
  const buildSeconds=options.openingSeconds
  const build = auroraFilmState(buildSeconds * .5, options)
  assert(Math.abs(build.buildProgress - .5) < 1e-8)
  const orbit = auroraFilmState(buildSeconds + options.orbitSeconds * .5, options)
  assert.equal(orbit.codeStage, 'orbit')
  const photoClock = buildSeconds + options.orbitSeconds + options.photoSeconds * .5
  assert.equal(auroraFilmState(photoClock, options).codeStage, 'gallery')
  assert.equal(filmTimeline(photoClock, options).photosVisible, true)
  assert(Math.abs(auroraFilmState(photoClock, options).photoPhase - .5) < 1e-8)
})

test('disabled photos and empty albums never manufacture a photo cycle or mutate the preview', () => {
  for (const [photos, count] of [[false, 6], [true, 0]]) {
    const plan = planFor(10, { style: '极光造树', photos }, count)
    assert.equal(plan.photoCycles, 0)
    assert.equal(plan.options.photos, photos)
  }
})

test('invalid duration uses a bounded finite recording plan', () => {
  for (const duration of [NaN, undefined, -4, Infinity]) {
    const plan = planFor(duration, { style: '极光造树' }, 2)
    assert(Number.isFinite(plan.duration) && plan.duration >= 1 && plan.duration <= 600)
    assert(Number.isFinite(plan.options.photoSeconds))
  }
})

const mainSource = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')
const sceneSource = readFileSync(new URL('../src/scene.js', import.meta.url), 'utf8')
const startExportStart = mainSource.indexOf('  async function startExport()')
const startExportEnd = mainSource.indexOf('  function cancelExport()', startExportStart)
assert.ok(startExportStart >= 0 && startExportEnd > startExportStart)
const startExportSource = mainSource.slice(startExportStart, startExportEnd)

test('film startExport applies a photo-count plan without replacing saved user options', () => {
  assert.match(mainSource, /import\s*\{[^}]*planFilmExport[^}]*\}\s*from\s*['"]\.\/film-export['"]/, 'startExport must use the shared film export planner')
  assert.match(startExportSource, /planFilmExport\([\s\S]*?photos\.length/, 'film export planning must use the current photo count')
  assert.match(startExportSource, /setDirector\(\{\.\.\.plan\.options,/, 'the planned options must drive the export director')
  assert.match(startExportSource, /const duration\s*=\s*plan\?\.duration/, 'recording duration must remain the planner duration')
  assert.match(startExportSource, /directorOptionsRef\.current=previousUiOptions/, 'cleanup must restore the saved UI options rather than planned options')
  assert.doesNotMatch(startExportSource, /typeof planFilmExport/, 'test harness dependencies must not add a production fallback')
})

test('export panel exposes a persistent opt-in switch for recording background music',()=>{
  const panelStart=mainSource.indexOf('function ExportPanel(')
  const panelEnd=mainSource.indexOf('function DirectorSetup(',panelStart)
  const panelSource=mainSource.slice(panelStart,panelEnd)
  assert.match(panelSource,/checked=\{options\.music\}/,'the displayed music preference must control exportOptions.music')
  assert.match(panelSource,/onChange=\{event=>set\('music',event\.target\.checked\)\}/,'the preference must remain editable')
  assert.match(panelSource,/导出背景音乐/)
  assert.doesNotMatch(panelSource,/checked=\{false\} disabled[^>]*音乐/)
  assert.match(mainSource,/aurora-noel:export/,'export music shares the already persisted export settings object')
})

test('export panel synchronizes its director updater and displays planned photo coverage', () => {
  const panelStart = mainSource.indexOf('function ExportPanel(')
  const panelEnd = mainSource.indexOf('function DirectorSetup(', panelStart)
  const panelSource = mainSource.slice(panelStart, panelEnd)
  assert.match(mainSource, /<ExportPanel\b[^>]*setDirectorOptions=\{updateDirectorOptions\}/, 'the export panel updater must synchronously update directorOptionsRef')
  assert.match(mainSource, /<ExportPanel\b[^>]*photoCount=\{photos\.length\}/, 'coverage must use the current album')
  assert.match(panelSource, /planFilmExport\(options\.duration,directorOptions,photoCount\)/, 'coverage must use the same plan as recording')
  assert.match(panelSource, /本片[\s\S]*?\{plan\.photoCycles\}[\s\S]*?张/, 'the panel must display the planned number of photos')
})

test('scene gates photo visibility with the shared timeline photoStart', () => {
  assert.match(sceneSource, /const showPhoto=timeline\.photosVisible&&\(!auroraFilm\|\|directorClock>=timeline\.photoStart\)/)
  assert.doesNotMatch(sceneSource, /directorClock>=10\.8/)
})
