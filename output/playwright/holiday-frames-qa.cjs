async page => {
  const styles = [
    ['冰透取景框', '细金线', 'ice'],
    ['彩墨泼彩', '无框悬浮', 'ink'],
    ['圣诞松针', '曜石黑', 'pine'],
    ['奶油拍立得', '拍立得', 'polaroid'],
    ['红金雪夜', '雾面银', 'night'],
  ]
  const originalViewport = page.viewportSize()
  const original = await page.evaluate(() => ({
    frame: localStorage.getItem('aurora-noel:frame-style'),
    director: localStorage.getItem('aurora-noel:director'),
    settings: localStorage.getItem('aurora-noel:settings'),
  }))
  const results = [], errors = [], warnings = []
  const onError = error => errors.push(String(error))
  const onConsole = message => {
    if (message.type() === 'error') errors.push(message.text())
    if (message.type() === 'warning') warnings.push(message.text())
  }
  page.on('pageerror', onError)
  page.on('console', onConsole)
  await page.addInitScript(() => {
    // Intro and ordinary UI interactions may unlock audio. Mute before playback,
    // independently of the React play/pause button, without changing audio files.
    document.addEventListener('play', event => {
      if (event.target instanceof HTMLMediaElement) event.target.muted = true
    }, true)
  })
  const frames = count => page.evaluate(count => new Promise(resolve => {
    let index = 0
    const step = () => ++index >= count ? resolve() : requestAnimationFrame(step)
    requestAnimationFrame(step)
  }), count)
  const load = async (width = 1280, height = 720) => {
    await page.setViewportSize({ width, height })
    await page.goto('http://127.0.0.1:5183/?debug')
    await page.locator('audio').evaluateAll(elements => elements.forEach(audio => { audio.muted = true }))
    await page.getByRole('button', { name: '跳过', exact: true }).click()
    await page.waitForFunction(() => window.__aurora?.cards().length >= 3)
    const music = page.getByRole('button', { name: '暂停音乐', exact: true })
    if (await music.count()) await music.click()
  }
  const choose = async label => {
    await page.getByRole('button', { name: '圣诞布置', exact: true }).click()
    const choices = page.getByRole('group', { name: '相框样式', exact: true })
    await choices.getByRole('button', { name: new RegExp(label) }).click()
    await page.waitForFunction(label => [...document.querySelectorAll('.frame-choice')].some(button => button.getAttribute('aria-pressed') === 'true' && button.innerText.includes(label)), label)
  }
  let originalPhotoIds
  try {
    await load()
    originalPhotoIds = await page.evaluate(() => window.__aurora.cards().map(card => card.id))
    for (const [width, height] of [[1280, 720], [390, 844]]) {
      for (const [label, savedId, slug] of styles) {
        // Reload between looks to reset tree yaw, not album data. Loading desktop
        // first deliberately covers the camera-distance-preserving mobile resize.
        await load()
        await page.setViewportSize({ width, height })
        await frames(3)
        await choose(label)
        if (slug === 'ice') {
          await page.screenshot({ path: `output/playwright/holiday-picker-${width}.png` })
          const layout = await page.evaluate(() => ({
            overflow: document.documentElement.scrollWidth > innerWidth,
            choices: [...document.querySelectorAll('.frame-choice')].map(button => {
              const rect = button.getBoundingClientRect()
              return [rect.left, rect.top, rect.right, rect.bottom]
            }),
            windows: [...document.querySelectorAll('.frame-sample')].map(sample => ({
              width: getComputedStyle(sample).width,
              height: getComputedStyle(sample).height,
              artWidth: getComputedStyle(sample.querySelector('svg')).width,
              artHeight: getComputedStyle(sample.querySelector('svg')).height,
            })),
          }))
          if (layout.overflow || layout.choices.some(rect => rect[0] < 0 || rect[2] > width)) throw Error(`Picker overflows ${width}px: ${JSON.stringify(layout)}`)
          if (layout.windows.some(window => window.artWidth !== '72px' || window.artHeight !== '48px')) throw Error(`Picker changed photo-window dimensions: ${JSON.stringify(layout.windows)}`)
        }
        await page.getByRole('button', { name: '关闭面板', exact: true }).click()
        const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('aurora-noel:frame-style')))
        if (stored !== savedId) throw Error(`${label}: saved ID changed from ${savedId} to ${stored}`)
        // The second hanging photo is front-facing at initial yaw. Use its actual
        // current projected rectangle, not stale coordinates from another look.
        const target = await page.evaluate(() => window.__aurora.layout().photos[1])
        const [left, top, right, bottom] = target.rect
        if (left < 0 || right > width || top < 0 || bottom > height || right - left < 15) throw Error(`${label}: initial photo is not clickable: ${target.rect}`)
        await page.mouse.click((left + right) / 2, (top + bottom) / 2)
        await page.waitForFunction(() => window.__aurora.open(), null, { timeout: 5000 })
        await frames(120)
        const layout = await page.evaluate(() => window.__aurora.layout())
        const opened = layout.photos.find(photo => photo.open)
        await page.screenshot({ path: `output/playwright/holiday-${slug}-open-${width}.png` })
        if (!opened || opened.rect[0] < 0 || opened.rect[1] < 0 || opened.rect[2] > width || opened.rect[3] > height) throw Error(`${label} ${width}px clipped: ${JSON.stringify(opened)}`)
        const centerX = (opened.rect[0] + opened.rect[2]) / 2
        if (Math.abs(centerX - width / 2) > 3) throw Error(`${label} ${width}px drifted off centre: ${opened.rect}`)
        results.push({ label, viewport: [width, height], rect: opened.rect, photoCount: layout.photos.length })
      }
    }
    const saved = await page.evaluate(() => ({
      director: localStorage.getItem('aurora-noel:director'),
      settings: localStorage.getItem('aurora-noel:settings'),
      ids: window.__aurora.cards().map(card => card.id),
    }))
    if (saved.director !== original.director || saved.settings !== original.settings || JSON.stringify(saved.ids) !== JSON.stringify(originalPhotoIds)) throw Error('Frame QA changed saved director/settings or album IDs')
    if (errors.length) throw Error(`Browser errors: ${errors.join('; ')}`)
    return { results, errors, warnings, originalDirectorPreserved: true, originalSettingsPreserved: true, originalPhotoIds }
  } finally {
    try {
      // Restore only the frame preference. The album, director and scene settings
      // are never written by this script; failures still restore the prior look.
      await page.evaluate(frame => {
        if (frame === null) localStorage.removeItem('aurora-noel:frame-style')
        else localStorage.setItem('aurora-noel:frame-style', frame)
      }, original.frame)
      await load(originalViewport?.width || 1280, originalViewport?.height || 720)
      if (original.frame === null) await page.evaluate(() => localStorage.removeItem('aurora-noel:frame-style'))
    } finally {
      page.off('pageerror', onError)
      page.off('console', onConsole)
    }
  }
}
