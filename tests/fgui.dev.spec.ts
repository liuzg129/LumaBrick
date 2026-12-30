import { expect, test } from '@playwright/test'

// 仅开发服务能导入游戏所用的同一份 FairyGUI 模块。
const source = '/libs/fairygui/src/FairyGUI.ts'
type FairyGUI = typeof import('../libs/fairygui/src/FairyGUI')

test('FGUI 单行和多行编辑由宿主按需创建，失焦或销毁后移除', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/?inspect')
  await page.waitForFunction(() => !!window.readGameState)
  for (const singleLine of [true, false]) {
    await page.evaluate(async ({ source, singleLine }) => {
      const { GRoot, GTextInput, Stage, AutoSizeType }: FairyGUI = await import(source)
      const field = new GTextInput()
      field.name = 'edit'
      field.autoSize = AutoSizeType.None
      field.singleLine = singleLine
      field.password = singleLine
      field.maxLength = 8
      field.setSize(160, 50)
      field.setPosition(30, 90)
      GRoot.inst.addChild(field)
      Stage.setFocus(field.displayObject)
    }, { source, singleLine })
    const editor = page.locator(singleLine ? 'input' : 'textarea')
    await expect(editor).toBeFocused()
    if (singleLine) await expect(editor).toHaveAttribute('type', 'password')
    await expect(editor).toHaveAttribute('maxlength', '8')
    await editor.fill('中文测试')
    if (singleLine) await page.mouse.click(10, 10)
    const text = await page.evaluate(async source => {
      const { GRoot }: FairyGUI = await import(source)
      const field = GRoot.inst.getChild('edit')
      const text = field.text
      field.dispose()
      return text
    }, source)
    expect(text).toBe('中文测试')
    await expect(page.locator('input, textarea')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test('FGUI 外部图片通过宿主加载，销毁控件时释放纹理', async ({ page }) => {
  await page.goto('/?inspect')
  await page.waitForFunction(() => !!window.readGameState)
  const disposed = await page.evaluate(async source => {
    const { GLoader, Stage }: FairyGUI = await import(source)
    const load = Stage.host.loadImage.bind(Stage.host)
    const calls: string[] = []
    Stage.host.loadImage = path => {
      calls.push(path)
      return load(path)
    }
    const loader = new GLoader()
    loader.url = 'assets/UI/MainMenu_atlas0.png'
    while (!loader.content.texture) await new Promise(requestAnimationFrame)
    let released = false
    loader.content.texture.nativeTexture.addEventListener('dispose', () => { released = true })
    loader.dispose()
    return { calls, released }
  }, source)
  expect(disposed).toEqual({ calls: ['assets/UI/MainMenu_atlas0.png'], released: true })
})

test('FGUI 计时器与主循环同步，恢复首帧不补算后台时间', async ({ page }) => {
  await page.goto('/?inspect')
  await page.waitForFunction(() => !!window.readGameState)
  const result = await page.evaluate(async source => {
    const { Timers }: FairyGUI = await import(source)
    const frame = () => new Promise(requestAnimationFrame)
    const start = Timers.frameCount
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    await frame()
    await frame()
    const hidden = Timers.frameCount - start
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    await frame()
    const first = Timers.deltaTime
    await frame()
    return { hidden, first, ticks: Timers.frameCount - start }
  }, source)
  expect(result).toEqual({ hidden: 0, first: 0, ticks: 2 })
})
