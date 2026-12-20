const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const { chromium } = require('C:/Users/Administrator/AppData/Local/npm-cache/_npx/f0a362733743bae2/node_modules/playwright-core/index.js')

const origin = 'http://127.0.0.1:5183'
const output = 'output/playwright'
const scope = process.env.QA_SCOPE || 'all'
const styles = ['温柔慢镜', '经典环绕', '产品橱窗', '动感快切', '星河梦境', '极光造树']
const frames = [ ['冰透取景框', 'ice'], ['彩墨泼彩', 'ink'], ['圣诞松针', 'pine'], ['奶油拍立得', 'print'], ['红金雪夜', 'night'] ]
const report = { scope, startedAt: new Date().toISOString(), visuals: [], frames: [], exports: [], networkWrites: [], pageErrors: [], consoleErrors: [], rejectedExternal: [] }
const waitFrames = (page, count = 4) => page.evaluate(count => new Promise(resolve => {
  let remaining = count
  const next = () => --remaining <= 0 ? resolve() : requestAnimationFrame(next)
  requestAnimationFrame(next)
}), count)

async function prepare(page) {
  await page.goto(`${origin}/?debug&lite`)
  await page.getByRole('button', { name: '跳过', exact: true }).click()
  await page.waitForFunction(() => window.__aurora)
  await page.locator('audio').evaluateAll(elements => elements.forEach(audio => { audio.muted = true;audio.pause() }))
}

async function uploadFixtures(page) {
  const pictures = await page.evaluate(async () => {
    const pictures = []
    for (const [index, ratio] of [1.5, .72, 1].entries()) {
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(480 * ratio);canvas.height = 480
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = ['#304e3e', '#594332', '#d4ba84'][index];ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = ['#e4c995', '#eed7a1', '#344a3e'][index]
      ctx.beginPath();ctx.moveTo(canvas.width * .12, 400);ctx.lineTo(canvas.width * .5, 80);ctx.lineTo(canvas.width * .88, 400);ctx.closePath();ctx.fill()
      ctx.fillStyle = '#ba5c53';ctx.beginPath();ctx.arc(canvas.width * .56, 240, 24, 0, Math.PI * 2);ctx.fill()
      ctx.fillStyle = '#fff5db';ctx.font = '22px Georgia';ctx.fillText(`Local fixture ${index + 1}`, 22, 455)
      pictures.push({ name: `local-fixture-${index + 1}.png`, base64: canvas.toDataURL('image/png').split(',')[1] })
    }
    return pictures
  })
  await page.getByRole('button', { name: '回忆相册', exact: true }).click()
  await page.locator('input[type=file][accept="image/jpeg,image/png,image/webp"]').setInputFiles(pictures.map(p => ({ name: p.name, mimeType: 'image/png', buffer: Buffer.from(p.base64, 'base64') })))
  await page.waitForFunction(() => window.__aurora.cards().length === 3)
  await page.getByRole('button', { name: '关闭面板', exact: true }).click()
  await waitFrames(page, 30)
  return page.evaluate(() => window.__aurora.cards().map(card => card.id))
}

async function startFilm(page, style) {
  const setup = page.getByRole('button', { name: '设置', exact: true })
  if (await setup.count()) await setup.click()
  else await page.getByRole('button', { name: '氛围大片', exact: true }).click()
  await page.getByRole('combobox', { name: '影片风格', exact: true }).selectOption(style)
  await page.getByRole('button', { name: '开始播放', exact: true }).click()
  const pause = page.getByRole('button', { name: '暂停', exact: true })
  await pause.click()
  await waitFrames(page)
}

async function inspectFilm(page, style, viewport) {
  await startFilm(page, style)
  const samples = style === '极光造树' ? [13.05, 17.55, 22.05, 26.55] : [6.45, 10.95, 15.45, 19.95]
  const sequence = []
  let screenshot
  for (const [index, clock] of samples.entries()) {
    await page.evaluate(clock => window.__aurora.setClock(clock), clock)
    await waitFrames(page)
    const state = await page.evaluate(() => ({ clock: window.__aurora.getClock(), layout: window.__aurora.layout(), width: innerWidth, height: innerHeight }))
    const visible = state.layout.photos.filter(photo => photo.opacity > .02)
    assert.equal(visible.length, 1, `${style} ${viewport.width}: only one photo may be visible at ${clock}s`)
    const rect = visible[0].rect
    assert(rect[0] >= -.5 && rect[1] >= -.5 && rect[2] <= state.width + .5 && rect[3] <= state.height + .5, `${style} complete frame outside viewport: ${rect}`)
    sequence.push(visible[0].id)
    if (index === 0) {
      screenshot = `${output}/2026-12-20-film-${styles.indexOf(style)}-${viewport.width}.png`
      await page.screenshot({ path: screenshot })
    }
  }
  assert.equal(new Set(sequence.slice(0, 3)).size, 3, `${style}: all three photos must appear in order`)
  assert.equal(sequence[3], sequence[0], `${style}: the sequence must loop after the last photo`)
  const before = await page.evaluate(() => ({ clock: window.__aurora.getClock(), photos: window.__aurora.layout().photos }))
  await waitFrames(page, 12)
  const after = await page.evaluate(() => ({ clock: window.__aurora.getClock(), photos: window.__aurora.layout().photos }))
  assert.deepEqual(after, before, `${style}: paused composition cannot drift`)
  report.visuals.push({ style, viewport, sequence, screenshot, pauseStable: true })
}

async function inspectFrames(page, viewport) {
  for (const [label, slug] of frames) {
    // Reset only transient scene/UI state in this isolated context. The fixture
    // album persists; no director clock or private Gallery method is changed.
    await page.setViewportSize({ width: 1280, height: 720 })
    await prepare(page)
    await page.waitForFunction(() => window.__aurora.cards().length === 3)
    await page.setViewportSize(viewport)
    await waitFrames(page, 3)
    await page.getByRole('button', { name: '圣诞布置', exact: true }).click()
    const choices = page.getByRole('group', { name: '相框样式', exact: true })
    const choice = choices.getByRole('button', { name: new RegExp(label) })
    await choice.click()
    assert.equal(await choice.getAttribute('aria-pressed'), 'true')
    if (slug === 'ice') {
      const picker = await choices.boundingBox()
      assert(picker && picker.x >= 0 && picker.x + picker.width <= viewport.width, 'frame picker must fit the viewport')
      await page.screenshot({ path: `${output}/2026-12-20-frame-picker-${viewport.width}.png` })
    }
    await page.getByRole('button', { name: '关闭面板', exact: true }).click()
    await page.locator('dialog.panel').waitFor({ state: 'detached' })
    // The second hanging photo faces the initial camera. Sample ID and bounds
    // together; re-looking up an animated rectangle in a later frame is invalid.
    const target = await page.evaluate(() => window.__aurora.layout().photos[1])
    assert(target?.id, `${label}: renderer target has a gallery ID`)
    const [left, top, right, bottom] = target.rect
    assert(left >= 0 && top >= 0 && right <= viewport.width && bottom <= viewport.height && right - left > 15, `${label}: visible photo is clickable ${target.rect}`)
    const x = (left + right) / 2, y = (top + bottom) / 2
    assert.equal(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, { x, y }), 'CANVAS', 'photo click must reach the canvas')
    await page.mouse.click(x, y)
    await page.waitForFunction(() => window.__aurora.open(), null, { timeout: 5000 })
    await waitFrames(page, 90)
    const photo = await page.evaluate(() => window.__aurora.layout().photos.find(photo => photo.open))
    assert.equal(photo?.id, target.id, `${label}: the clicked photo must open`)
    const rect = photo.rect
    assert(rect[0] >= -.5 && rect[1] >= -.5 && rect[2] <= viewport.width + .5 && rect[3] <= viewport.height + .5, `${label} ${viewport.width}: complete open frame is clipped ${rect}`)
    assert(Math.abs((rect[0] + rect[2]) / 2 - viewport.width / 2) <= 3, `${label}: open photo must be centred`)
    const screenshot = `${output}/2026-12-20-frame-${slug}-${viewport.width}.png`
    await page.screenshot({ path: screenshot })
    report.frames.push({ label, viewport, rect, screenshot, openedByCanvasClick: true })
    console.log('Frame verified by canvas click:', label, viewport.width)
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !window.__aurora.open())
  }
}

async function setupExport(page, duration = '5') {
  if (await page.getByRole('button', { name: '退出', exact: true }).count()) await page.getByRole('button', { name: '退出', exact: true }).click()
  await page.getByRole('button', { name: '导出视频', exact: true }).click()
  await page.getByRole('combobox', { name: '时长', exact: true }).selectOption(duration)
  await page.getByRole('combobox', { name: '画面规格', exact: true }).selectOption('window')
  await page.getByRole('combobox', { name: '内容', exact: true }).selectOption('film')
  await page.getByRole('combobox', { name: '影片风格', exact: true }).selectOption('温柔慢镜')
}

async function verifyDownload(download, name) {
  const target = `${output}/2026-12-20-${name}.mp4`
  assert.match(download.suggestedFilename(), /\.mp4$/)
  await download.saveAs(target)
  const data = await fs.readFile(target)
  assert.equal(data.toString('ascii', 4, 8), 'ftyp', 'saved download must be a real MP4 container')
  return { file: target, bytes: data.length, suggestedFilename: download.suggestedFilename() }
}

async function main() {
  await fs.mkdir(output, { recursive: true })
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Users/Administrator/AppData/Local/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-win64/chrome-headless-shell.exe', args: ['--mute-audio'] })
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true })
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (['http:', 'https:'].includes(url.protocol) && url.origin !== origin) { report.rejectedExternal.push(url.origin);return route.abort() }
      if (route.request().method() !== 'GET' && route.request().method() !== 'HEAD') report.networkWrites.push({ url: url.pathname, method: route.request().method() })
      return route.continue()
    })
    await context.addInitScript(() => document.addEventListener('play', event => { if (event.target instanceof HTMLMediaElement) { event.target.muted = true;event.target.pause() } }, true))
    const page = await context.newPage()
    page.on('pageerror', error => report.pageErrors.push(String(error)))
    page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()) })
    await prepare(page)
    const ids = await uploadFixtures(page)
    console.log('Local fixtures uploaded into isolated browser context:', ids.length)
    const burst = page.getByRole('button', { name: '按住绽放', exact: true })
    const box = await burst.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);await page.mouse.down()
    await page.waitForFunction(() => document.querySelector('.burst-hold')?.getAttribute('aria-pressed') === 'true')
    await page.mouse.up()
    await page.waitForFunction(() => document.querySelector('.burst-hold')?.getAttribute('aria-pressed') === 'false')
    if (scope === 'frames') {
      const framesReport = []
      for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(viewport)
        await inspectFrames(page, viewport)
        framesReport.push(...report.frames)
        report.frames = []
      }
      report.frames = framesReport
      assert.deepEqual(report.pageErrors, [], 'browser errors must be reported')
      assert.deepEqual(report.consoleErrors, [], 'console errors must be reported')
      assert.deepEqual(report.networkWrites, [], 'photos must never be uploaded')
      assert.deepEqual((await page.evaluate(() => window.__aurora.cards().map(card => card.id))).sort(), [...ids].sort())
      report.albumUnchanged = true
      report.ok = true
      await context.close()
      return
    }
    const viewports = scope === 'desktop' || scope === 'desktop-frames' ? [{ width: 1280, height: 720 }] : scope === 'mobile' || scope === 'mobile-frames' ? [{ width: 390, height: 844 }] : [{ width: 1280, height: 720 }, { width: 390, height: 844 }]
    if (scope !== 'export' && scope !== 'desktop-frames' && scope !== 'mobile-frames') for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      for (const style of styles) {
        await inspectFilm(page, style, viewport)
        console.log('Film verified:', style, viewport.width)
      }
    }
    if (scope === 'desktop-frames' || scope === 'mobile-frames') for (const viewport of viewports) { await page.setViewportSize(viewport);await inspectFrames(page, viewport);console.log('Frames verified:', viewport.width) }
    if (scope === 'desktop' || scope === 'mobile') { report.ok = true;await context.close();return }
    if (scope === 'desktop-frames' || scope === 'mobile-frames') { report.ok = true;await context.close();return }
    await page.setViewportSize({ width: 640, height: 360 })
    await setupExport(page)
    await page.getByRole('button', { name: '开始导出', exact: true }).click()
    await page.getByRole('button', { name: '取消导出', exact: true }).click()
    await page.getByRole('button', { name: '开始导出', exact: true }).waitFor()
    assert.match(await page.locator('.export-panel').innerText(), /已取消/)
    const nativeDownload = page.waitForEvent('download', { timeout: 90000 })
    await page.getByRole('button', { name: '开始导出', exact: true }).click()
    report.exports.push({ route: 'native', ...await verifyDownload(await nativeDownload, 'native-export') })
    console.log('Native application export downloaded')
    await page.evaluate(() => {
      const supported = MediaRecorder.isTypeSupported.bind(MediaRecorder)
      MediaRecorder.isTypeSupported = mime => /^video\/mp4/i.test(mime) ? false : supported(mime)
    })
    await page.getByRole('button', { name: '关闭面板', exact: true }).click()
    await page.setViewportSize({ width: 641, height: 361 })
    await setupExport(page)
    const webmDownload = page.waitForEvent('download', { timeout: 180000 })
    await page.getByRole('button', { name: '开始导出', exact: true }).click()
    report.exports.push({ route: 'webm-to-local-mp4-odd-window', ...await verifyDownload(await webmDownload, 'local-transcoded-export') })
    console.log('WebM application recording converted and downloaded')
    await page.getByRole('button', { name: '关闭面板', exact: true }).click()
    assert.deepEqual((await page.evaluate(() => window.__aurora.cards().map(card => card.id))).sort(), [...ids].sort())
    assert.deepEqual(report.networkWrites, [], 'videos and photos must never be uploaded')
    assert.deepEqual(report.pageErrors, [], 'browser errors must be reported')
    assert.deepEqual(report.consoleErrors, [], 'console errors must be reported')
    assert.deepEqual(report.rejectedExternal, [], 'exports must use only same-origin local assets')
    const audio = await page.locator('audio').evaluateAll(elements => elements.map(audio => ({ paused: audio.paused, muted: audio.muted })))
    assert(audio.every(item => item.paused && item.muted), 'all media must stay paused and muted')
    report.audio = audio
    report.albumUnchanged = true
    report.ok = true
    await context.close()
  } finally {
    await browser.close()
    report.finishedAt = new Date().toISOString()
    await fs.writeFile(path.join(output, `2026-12-20-integration-qa-${scope}.json`), JSON.stringify(report, null, 2))
  }
}
main().catch(error => { console.error(error);process.exitCode = 1 })
