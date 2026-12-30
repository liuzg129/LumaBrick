import { readFile, writeFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { installHost, type Options } from './host'

declare const host: ReturnType<typeof installHost>
const target = () => test.info().project.name
const root = () => `dist/${target()}/`
const sourceDescription = 'assets/UI/MainMenu.fui'
const description = 'assets/UI/MainMenu.bin'
const atlas = 'assets/UI/MainMenu_atlas0.png'

async function boot(page: Page, options: Omit<Options, 'files' | 'target'> = {}, badFile?: string) {
  const files: Options['files'] = {}
  for (const path of [description, atlas]) {
    const data = await readFile(root() + path)
    expect(data).toEqual(await readFile('public/' + (path === description ? sourceDescription : path)))
    if (path !== badFile) files[path] = data.toString('base64')
  }
  if (badFile === 'decode') files[atlas] = 'AAEC'
  const code = await readFile(root() + 'game.js', 'utf8')
  const setup = `const host = (${installHost.toString()})(${JSON.stringify({ ...options, files, target: target() })});\n`
  const created = page.waitForEvent('worker')
  await page.evaluate(source => {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    new Worker(url)
  }, setup + code)
  const worker = await created
  const state = () => worker.evaluate(() => host.state())
  const expected = options.inspect === false || options.inspect === 'device'
    ? { frames: 1, inspectable: false }
    : { status: badFile || options.mode === 'no-gl' ? 'failed' : 'ready' }
  await expect.poll(state).toMatchObject({ ...expected, globals: [] })
  return { worker, state }
}

test('独立工程配置和小游戏入口', async () => {
  const json = async (file: string) => JSON.parse(await readFile(root() + file, 'utf8'))
  const appid = target() === 'douyin'
    ? process.env.DOUYIN_APPID || expect.stringMatching(/^(tt[0-9a-z]+)?$/i)
    : process.env.WECHAT_APPID || expect.stringMatching(/^(touristappid|wx[0-9a-f]{16})$/i)
  expect(await json('project.config.json')).toMatchObject({
    compileType: 'game', appid,
  })
  expect(await json('game.json')).toMatchObject({ deviceOrientation: 'portrait' })
  await expect(readFile(root() + sourceDescription)).rejects.toMatchObject({ code: 'ENOENT' })
  expect((await readFile(root() + 'game.js')).length).toBeGreaterThan(0)
})

test('真机自检只在启动时显示一次实际基础库和 WebGL 版本', async ({ page }) => {
  const { worker, state } = await boot(page, { inspect: 'device', mode: 'fallback' })
  await worker.evaluate(() => { host.emit('Hide'); host.emit('Show') })
  const { modals } = await state()
  expect(modals).toHaveLength(1)
  expect(modals[0]).toContain('WebGL 1')
  expect(modals[0]).toContain('基础库 mock')
  if (target() === 'douyin') expect(modals[0]).toContain('模拟设备 · Android 13\nDouyin mock')
})

test('普通启动不暴露诊断入口，仍可绘制和触摸', async ({ page }) => {
  const { worker, state } = await boot(page, { inspect: false })
  const before = await worker.evaluate(() => host.sample())
  await worker.evaluate(() => host.tap(422))
  expect((await worker.evaluate(() => host.sample())).cube).not.toBe(before.cube)
  expect(await state()).toMatchObject({ errors: [], modals: [], frames: 1, inspectable: false })
})

for (const mode of [undefined, 'fallback', 'throw'] as const) {
  test(`真实图集、中文、安全区与交互，${mode ?? '默认 WebGL 2'}`, async ({ page }) => {
    const { worker, state } = await boot(page, { mode })
    if (target() === 'douyin') {
      expect(await state()).toMatchObject({
        sdk: 'mock-tt', platform: 'android', appName: 'Douyin', envType: 'development', mpVersion: 'preview',
      })
    }
    expect(await state()).toMatchObject({
      errors: [], modals: [], frames: 1, resources: [description, atlas], glsl300: !mode,
      webgl: mode ? /^WebGL 1/ : /^WebGL 2/, requests: mode ? ['webgl2', 'webgl'] : ['webgl2'],
      width: 390, height: 844, pixelRatio: 3, bufferWidth: 780, bufferHeight: 1688,
      safeArea: { top: 84, bottom: 810 }, paused: false, color: '#427AFF',
    })
    const before = await worker.evaluate(() => host.sample())
    expect(before.glError).toBe(0)
    expect(before.logo).toBe(69)
    expect(before.above).toBeLessThan(30)
    expect(before.button).toBeGreaterThan(150)
    for (const ink of before.ink) {
      expect(ink).toBeGreaterThan(10)
      expect(ink).toBeLessThan(270)
    }
    const capture = async (name: string) => writeFile(test.info().outputPath(name + '.png'),
      await worker.evaluate(() => host.screenshot()), 'base64')
    if (!mode) await capture('webgl2')
    await worker.evaluate(() => host.tap(484))
    expect(await state()).toMatchObject({ paused: true, color: '#427AFF' })
    await worker.evaluate(() => host.tap(422))
    expect(await state()).toMatchObject({ paused: true, color: '#16D9B0', errors: [] })
    expect((await worker.evaluate(() => host.sample())).cube).not.toBe(before.cube)
    if (mode === 'fallback') await capture('webgl1-paused')
    await worker.evaluate(() => host.tap(500, 0, 121))
    expect(await state()).toMatchObject({ paused: false, lastTouch: target() === 'douyin' ? { x: 121, screenX: 121 } : { x: 121, pageX: 1 } })
  })
}

test('没有胶囊和窗口变化通知时按安全区布局，恢复时重读尺寸且触摸坐标准确', async ({ page }) => {
  const { worker, state } = await boot(page, { minimal: true })
  expect(await state()).toMatchObject({ safeArea: { top: 44, bottom: 810 } })
  await worker.evaluate(douyin => {
    host.emit('Hide')
    Object.assign(host.windowInfo, { windowWidth: 360, windowHeight: 720, pixelRatio: 1 })
    host.emit('Show')
    host.tick()
    for (const action of ['TouchStart', 'TouchEnd']) {
      const point = douyin
        ? { identifier: 0, screenX: 180, screenY: 432, clientX: 0, clientY: 0 }
        : { identifier: 0, clientX: 180, clientY: 432, screenX: 0, screenY: 0 }
      host.emit(action, { changedTouches: [point] })
    }
  }, target() === 'douyin')
  expect(await state()).toMatchObject({
    paused: true, lastTouch: { x: 180, y: 432 }, width: 360, height: 720, bufferWidth: 360, errors: [],
  })
})

test('先按住按钮，第二指点方块不变色，松开按钮才暂停', async ({ page }) => {
  const { worker, state } = await boot(page)
  await worker.evaluate(() => {
    host.touch('Start', 484, 7)
    host.tap(422, 2)
  })
  expect(await state()).toMatchObject({
    lastTouch: { type: 'up', identifier: 2 }, paused: false, color: '#427AFF',
  })
  await worker.evaluate(() => host.touch('End', 484, 7))
  expect(await state()).toMatchObject({ paused: true, color: '#427AFF' })
  await worker.evaluate(() => host.tap(422, 2))
  expect(await state()).toMatchObject({ paused: true, color: '#16D9B0', errors: [] })
})

test('先按住方块，第二指点按钮可暂停，松开第一指才变色', async ({ page }) => {
  const { worker, state } = await boot(page)
  await worker.evaluate(() => {
    host.touch('Start', 422, 7)
    host.tap(484, 2)
  })
  expect(await state()).toMatchObject({ paused: true, color: '#427AFF' })
  await worker.evaluate(() => host.touch('End', 422, 7))
  expect(await state()).toMatchObject({ paused: true, color: '#16D9B0', errors: [] })
})

test('拖出、双指、取消及按住切后台不残留手势，重复恢复只有一个循环', async ({ page }) => {
  const { worker, state } = await boot(page)
  await worker.evaluate(() => {
    host.touch('Start', 484)
    host.touch('Move', 422)
    host.touch('End', 422)
    host.touch('Start', 484)
    host.tap(422, 9)
    host.touch('Cancel', 484)
    host.touch('End', 484)
  })
  expect(await state()).toMatchObject({ paused: false, color: '#427AFF' })
  await worker.evaluate(() => host.tap(484))
  for (const y of [422, 484]) {
    await worker.evaluate(y => {
      host.touch('Start', y)
      host.emit('Hide')
      host.tap(422)
    }, y)
    expect(await state()).toMatchObject({ visible: false, frames: 0 })
    await worker.evaluate(y => {
      host.emit('Show')
      host.emit('Show')
      host.touch('End', y)
      host.tick()
    }, y)
    expect(await state()).toMatchObject({
      visible: true, paused: true, color: '#427AFF', frames: 1,
      listeners: [1, 1, 1, 1, 1, 1, 1], errors: [],
    })
  }
  await worker.evaluate(() => { host.tap(484); host.tap(422) })
  expect(await state()).toMatchObject({ paused: false, color: '#16D9B0' })
})

test('加载中切后台，恢复和窗口变化后同步逻辑尺寸、DPR 及点击位置', async ({ page }) => {
  const { worker, state } = await boot(page, { hiddenDuringLoad: true })
  expect(await state()).toMatchObject({ visible: false, frames: 0 })
  await worker.evaluate(() => {
    Object.assign(host.windowInfo, { windowWidth: 360, windowHeight: 720, pixelRatio: 1 })
    host.emit('Show')
    host.emit(host.resize)
    host.tick()
    host.tap(432, 1, 180)
  })
  expect(await state()).toMatchObject({
    visible: true, frames: 1, width: 360, height: 720, bufferWidth: 360, bufferHeight: 720,
    paused: true, color: '#427AFF', errors: [],
  })
})

for (const failure of [description, atlas, 'decode']) {
  test(`资源异常可定位且不启动主循环，${failure}`, async ({ page }) => {
    const { state } = await boot(page, {}, failure)
    const result = await state()
    expect(result.errors.join()).toContain(failure === 'decode' ? atlas : failure)
    expect(result.frames).toBe(0)
  })
}

test('两个 WebGL 上下文均不可用时提示失败', async ({ page }) => {
  const { state } = await boot(page, { mode: 'no-gl' })
  expect(await state()).toMatchObject({
    requests: ['webgl2', 'webgl'], frames: 0, resources: [], modals: [expect.stringContaining('WebGL')],
  })
})
