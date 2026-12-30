import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

function collectErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('response', response => {
    if (!response.ok() && response.status() >= 400) errors.push(response.url())
  })
  return errors
}

// 只拦截主画布，保留 FGUI 动态字体的离屏 2D 画布。
async function trackContexts(page: Page, blocked: string[] = []) {
  await page.addInitScript(blocked => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, canvas, args) {
        const [type] = args
        if (!type.includes('webgl') || canvas !== document.querySelector('canvas') || canvas.dataset.version)
          return Reflect.apply(target, canvas, args)
        canvas.dataset.requests = [canvas.dataset.requests, type].filter(Boolean).join(',')
        if (blocked.includes(type)) return null
        const gl = Reflect.apply(target, canvas, args)
        if (gl) canvas.dataset.version = gl.getParameter(gl.VERSION)
        return gl
      },
    })
  }, blocked)
}

for (const mode of [
  { name: '默认启动', url: '/?inspect', requests: 'webgl2', version: 2 },
  { name: '显式 WebGL 1', url: '/?inspect&webgl=1', requests: 'webgl', version: 1 },
  { name: '显式 WebGL 2', url: '/?inspect&webgl=2', requests: 'webgl2', version: 2 },
  { name: '自动回退', url: '/?inspect', requests: 'webgl2,webgl', version: 1, blocked: ['webgl2'] },
]) {
  test.describe(mode.name, () => {
    test.beforeEach(async ({ page }) => {
      await trackContexts(page, mode.blocked)
    })

    test.afterEach(async ({ page }) => {
      const canvas = page.locator('canvas')
      await expect(canvas).toHaveAttribute('data-engine', 'three.js r162')
      await expect(canvas).toHaveAttribute('data-requests', mode.requests)
      await expect(canvas).toHaveAttribute('data-version', new RegExp(`^WebGL ${mode.version}[.]0`))
    })

    test('缩放和横竖屏切换后，UI 与立方体分别响应点击', async ({ page }) => {
      await checkInteraction(page, mode.url)
    })
    test('加载已发布的 MainMenu，图标、标题及按钮边缘命中同一点击区域', async ({ page }) => {
      await checkButton(page, mode.url)
    })
    test('退后台取消手势并停止绘制，重复恢复仍每帧只绘制一次', async ({ page }) => {
      const errors = collectErrors(page)
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(mode.url)
      await waitForGame(page)
      const before = await readState(page)
      for (const y of [484, 422]) {
        await page.mouse.move(195, y)
        await page.mouse.down()
        const counts = await page.evaluate(async version => {
          const canvas = document.querySelector('canvas')!
          const gl = version === 2 ? canvas.getContext('webgl2')! : canvas.getContext('webgl')!
          const clear = gl.clear
          let draws = 0
          gl.clear = mask => {
            if (mask & gl.COLOR_BUFFER_BIT) draws++
            clear.call(gl, mask)
          }
          // 让浏览器本身继续发帧，单独检查应用能否主动停帧。
          function hide(hidden: boolean) {
            Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
            document.dispatchEvent(new Event('visibilitychange'))
          }
          hide(true)
          await new Promise(requestAnimationFrame)
          const background = draws
          hide(false)
          hide(false)
          for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
          gl.clear = clear
          Reflect.deleteProperty(document, 'hidden')
          return { background, foreground: draws - background }
        }, mode.version)
        expect(counts).toEqual({ background: 0, foreground: 4 })
        await page.mouse.up()
        expect(await readState(page)).toEqual(before)
      }
      await page.mouse.click(195, 484)
      await page.mouse.click(195, 422)
      expect(await readState(page)).toEqual({ ...before, paused: true, color: '#16D9B0' })
      expect(errors).toEqual([])
    })
    test.describe('高像素密度触屏模拟', () => {
      test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 })
      test('轻触重叠区只暂停，轻触立方体只变色', async ({ page }) => {
        await checkTouch(page, mode.url)
      })
    })
  })
}

test('所有上下文不可用时显示提示并记录平台与原因', async ({ page }) => {
  await trackContexts(page, ['webgl2', 'webgl', 'experimental-webgl'])
  const errors = collectErrors(page)
  await page.goto('/')
  const canvas = page.locator('canvas')
  await expect(canvas).toHaveAccessibleName(/无法启动 WebGL/)
  const ink = await canvas.evaluate((canvas: HTMLCanvasElement) => {
    const context = canvas.getContext('2d')!
    const { data } = context.getImageData(0, canvas.height / 2 - 22, canvas.width, 32)
    return data.filter((value, i) => i % 4 === 0 && value > 140).length
  })
  expect(ink).toBeGreaterThan(100)
  const userAgent = await page.evaluate(() => navigator.userAgent)
  const diagnostic = errors.find(message => message.startsWith('渲染器初始化失败'))
  expect(diagnostic).toContain(userAgent)
  expect(diagnostic).toContain('Error creating WebGL context.')
})

const readState = (page: Page) => page.evaluate(() => window.readGameState!())

async function waitForGame(page: Page) {
  await page.waitForFunction(() => !!window.readGameState)
  await expect(page.locator('canvas')).toHaveCount(1)
  await expect(page.locator('body > :visible:not(canvas), link[rel="stylesheet"]')).toHaveCount(0)
  expect(await readState(page)).toMatchObject({ paused: false, color: '#427AFF' })
}

// 从主画布检查文字笔画和背景，排除只有状态正确、画面缺失的情况。
async function checkHud(page: Page) {
  const sample = await page.evaluate(async () => {
    const canvas = document.querySelector('canvas')!
    const gl = canvas.dataset.version!.startsWith('WebGL 2')
      ? canvas.getContext('webgl2')!
      : canvas.getContext('webgl')!
    const { width, height, paused, color } = window.readGameState!()
    const scale = canvas.width / width
    await new Promise(requestAnimationFrame)
    function pixels(left: number, top: number, w: number, h: number) {
      const data = new Uint8Array(w * h * scale * scale * 4)
      gl.readPixels(left * scale, (height - top - h) * scale, w * scale, h * scale, gl.RGBA, gl.UNSIGNED_BYTE, data)
      return data
    }
    function ink(left: number, top: number, w: number) {
      const data = pixels(left, top, w, 30)
      return data.filter((value, i) => i % 4 === 0 && value > 100).length
    }
    const margin = Math.round(Math.max(16, Math.min(width * 0.04, 64)))
    const top = Math.round(Math.max(12, Math.min(height * 0.04, 44)))
    const bottom = height - top - 26
    const hintTop = width >= 440 ? bottom : bottom - (height > 500 ? 48 : 24)
    const indicator = pixels(width - margin - 78, top, 32, 30)
    const expected = paused ? [255, 189, 98] : [79, 227, 186]
    return {
      // 右侧面靠外的采样点能发现多边形绕序错误导致的三角形缺失。
      logo: Array.from(pixels(margin + 26, top + 23, 1, 1).slice(0, 3)),
      title: ink(margin + 40, top, 126),
      status: ink(width - margin - 50, top, 50),
      indicator: indicator.some((_, i) => i % 4 === 0 && expected.every((v, j) => indicator[i + j] === v)),
      color: ink(margin + 16, bottom, 65),
      size: ink(width - margin - 96, bottom, 96),
      hint: ink(width / 2 - 56, hintTop, 130),
      corner: Array.from(pixels(0, 0, 1, 1).slice(0, 4)),
      swatch: Array.from(pixels(margin + 4, bottom + 15, 1, 1).slice(0, 3)),
      expectedSwatch: color.slice(1).match(/../g)!.map(hex => parseInt(hex, 16)),
    }
  })
  for (const field of ['title', 'status', 'color', 'size', 'hint'] as const)
    expect(sample[field], field).toBeGreaterThan(35)
  expect(sample.corner).toEqual([9, 14, 27, 255])
  expect(sample.logo).toEqual([69, 82, 232])
  expect(sample.indicator).toBe(true)
  expect(sample.swatch).toEqual(sample.expectedSwatch)
}

async function checkInteraction(page: Page, url: string) {
  const errors = collectErrors(page)
  await page.goto(url)
  await waitForGame(page)
  for (const [width, height] of [[1280, 720], [390, 844], [844, 390], [480, 320], [320, 480]]) {
    await page.setViewportSize({ width, height })
    await expect.poll(() => readState(page)).toMatchObject({ width, height })
    await checkHud(page)
    const x = width / 2
    const y = height / 2
    const buttonY = y + Math.min(width, height) * 0.2 - 16
    const before = await readState(page)

    // 在按钮与立方体的重叠区按下，拖出后释放不能触发任何动作。
    await page.mouse.move(x, buttonY)
    await page.mouse.down()
    await page.mouse.move(x, y)
    await page.mouse.up()
    expect(await readState(page)).toEqual(before)

    await page.mouse.click(x, buttonY)
    const paused = { ...before, paused: true }
    expect(await readState(page)).toEqual(paused)

    // 比较立方体中心的实际像素，确认暂停和继续影响了画面。
    const frame = async () => {
      // 输入同步改变状态，下一次渲染才会把新状态提交给合成器。
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())))
      return page.screenshot({ clip: { x: x - 40, y: y - 40, width: 80, height: 80 } })
    }
    const frozen = await frame()
    await page.mouse.click(10, 10)
    expect(await readState(page)).toEqual(paused)
    expect((await frame()).equals(frozen)).toBe(true)

    await page.mouse.click(x, y)
    const after = await readState(page)
    expect(after.paused).toBe(true)
    expect(after.color).not.toBe(before.color)
    const changed = await frame()
    expect(changed.equals(frozen)).toBe(false)

    await page.mouse.click(x, buttonY)
    expect(await readState(page)).toEqual({ ...after, paused: false })
    await expect.poll(async () => (await frame()).equals(changed)).toBe(false)
  }
  expect(errors).toEqual([])
}

async function checkButton(page: Page, url: string) {
  const errors = collectErrors(page)
  await page.setViewportSize({ width: 390, height: 844 })
  const [description, atlas] = await Promise.all([
    page.waitForResponse('/assets/UI/MainMenu.fui'),
    page.waitForResponse('/assets/UI/MainMenu_atlas0.png'),
    page.goto(url),
  ])
  for (const response of [description, atlas]) {
    const path = new URL(response.url()).pathname
    expect(await response.body(), path).toEqual(await readFile(`public${path}`))
  }

  await waitForGame(page)
  // 竖屏下按钮左上角为 (119, 476)，尺寸由 Button.xml 决定。
  const click = (x: number, y: number) => page.mouse.click(119 + x, 476 + y)
  for (const [x, y] of [[-2, 24], [154, 24], [76, -2], [76, 50]]) {
    await click(x, y)
    expect((await readState(page)).paused).toBe(false)
  }
  const before = await readState(page)
  for (const [x, y] of [[35, 24], [2, 24], [76, 2]]) {
    await click(x, y)
    expect(await readState(page)).toEqual({ ...before, paused: true })
    await click(152 - x, 48 - y)
    expect(await readState(page)).toEqual(before)
  }
  await page.mouse.move(0, 0)
  await checkPixels(page, test.info().project.name === 'dev')
  expect(errors).toEqual([])
}

async function checkPixels(page: Page, checkClipping: boolean) {
  const result = await page.evaluate(async checkClipping => {
    const canvas = document.querySelector('canvas')!
    const gl = canvas.dataset.version!.startsWith('WebGL 2')
      ? canvas.getContext('webgl2')!
      : canvas.getContext('webgl')!
    // 在渲染回调后、浏览器合成前读取按钮区域，避免读取已清空的帧缓冲。
    async function readButton(top: number) {
      await new Promise(requestAnimationFrame)
      const pixels = new Uint8Array(152 * 48 * 4)
      gl.readPixels(119, 844 - top - 48, 152, 48, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    const pixels = await readButton(476)
    // 标题中心在按钮内 x=90，四个字各宽约 17 像素。逐字检查深色笔画。
    const ink = [56, 73, 90, 107].map(left => {
      let count = 0
      for (let y = 14; y < 34; y++) {
        for (let x = left; x < left + 17; x++) {
          const i = (y * 152 + x) * 4
          if (pixels[i] < 125 && pixels[i + 3] === 255) count++
        }
      }
      return count
    })
    if (!checkClipping) return { ink }

    // 开发服务可直接引用同一个 FGUI 模块，在同一块背景上比对裁剪和混合。
    const path = '/libs/fairygui/src/FairyGUI.ts'
    const { GRoot, Rect }: typeof import('../libs/fairygui/src/FairyGUI') = await import(path)
    const backdrop = await readButton(100)
    const button = GRoot.inst.getChild('rotation')
    button.setPosition(119, 100)
    button.displayObject.clipRect = new Rect(0, 0, 76, 48)
    button.alpha = 0.5
    const clipped = await readButton(100)
    const left = (8 * 152 + 12) * 4
    const right = (8 * 152 + 140) * 4
    const blend = {
      original: pixels[left], red: clipped[left], background: backdrop[left],
      outside: Array.from(clipped.slice(right, right + 4)),
      expected: Array.from(backdrop.slice(right, right + 4)),
    }
    return { ink, blend }
  }, checkClipping)
  for (const count of result.ink) expect(count).toBeGreaterThan(10)
  if (result.blend) {
    const { outside, expected, background, red, original } = result.blend
    expect(outside).toEqual(expected)
    expect(Math.abs(red - (original + background) / 2)).toBeLessThanOrEqual(1)
  }
}

async function checkTouch(page: Page, url: string) {
  const errors = collectErrors(page)
  await page.goto(url)
  await waitForGame(page)
  const before = await readState(page)
  const session = await page.context().newCDPSession(page)
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 484 }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: 422 }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await session.detach()
  expect(await readState(page)).toEqual(before)
  await page.touchscreen.tap(195, 484)
  expect(await readState(page)).toEqual({ ...before, paused: true })
  await page.touchscreen.tap(195, 422)
  expect(await readState(page)).toEqual({ ...before, paused: true, color: '#16D9B0' })
  await checkHud(page)
  expect(errors).toEqual([])
}

test('仅有文字宽度时仍能绘制中文，运行中切换像素比后保持逻辑尺寸', async ({ page }) => {
  const errors = collectErrors(page)
  await trackContexts(page)
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype
    const measure = proto.measureText
    proto.measureText = function (text) {
      return { width: measure.call(this, text).width } as TextMetrics
    }
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/?inspect')
  await waitForGame(page)
  const before = await readState(page)
  await checkHud(page)
  const session = await page.context().newCDPSession(page)
  for (const ratio of [3, 1]) {
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, mobile: false, deviceScaleFactor: ratio,
    })
    await expect(page.locator('canvas')).toHaveAttribute('width', String(390 * Math.min(ratio, 2)))
    await checkHud(page)
    expect(await readState(page)).toEqual(before)
  }
  await page.mouse.click(195, 484)
  expect(await readState(page)).toEqual({ ...before, paused: true })
  await session.detach()
  expect(errors).toEqual([])
})

for (const file of ['MainMenu.fui', 'MainMenu_atlas0.png']) {
  test(`缺少 ${file} 时报告失败且不开放操作`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('/assets/UI/' + file, route => route.fulfill({ status: 404 }))
    const diagnostic = page.waitForEvent('console', message => message.text().startsWith('MainMenu 加载失败'))
    await page.goto('/?inspect')
    expect((await diagnostic).text()).toContain(file)
    expect(await page.evaluate(() => !!window.readGameState)).toBe(false)
    expect(errors).toEqual([])
  })
}

for (const version of [1, 2]) {
  test(`WebGL ${version} 上下文丢失并恢复后仍能显示和操作界面`, async ({ page }) => {
    const errors = collectErrors(page)
    await trackContexts(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/?inspect&webgl=' + version)
    await waitForGame(page)
    await page.mouse.click(195, 484)
    const before = await readState(page)
    const handled = await page.evaluate(async version => {
      const canvas = document.querySelector('canvas')!
      const gl = version === 2 ? canvas.getContext('webgl2')! : canvas.getContext('webgl')!
      const extension = gl.getExtension('WEBGL_lose_context')
      if (!extension) throw new Error('缺少 WEBGL_lose_context 扩展')
      const lost = new Promise<Event>(resolve => canvas.addEventListener('webglcontextlost', resolve, { once: true }))
      const restored = new Promise<Event>(resolve => canvas.addEventListener('webglcontextrestored', resolve, { once: true }))
      extension.loseContext()
      const event = await lost
      // 由渲染器接收并处理丢失事件，测试只负责模拟和观察。
      if (!event.defaultPrevented) return false
      await new Promise(requestAnimationFrame)
      extension.restoreContext()
      await restored
      return true
    }, version)
    expect(handled).toBe(true)
    expect(await readState(page)).toEqual(before)
    await checkHud(page)
    await page.mouse.click(195, 422)
    await page.mouse.click(195, 484)
    expect(await readState(page)).toMatchObject({ color: '#16D9B0', paused: false })
    expect(errors).toEqual([])
  })
}
