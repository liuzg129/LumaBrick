import type { MiniGameApi } from '../../src/platform/minigame/api'

export interface Options {
  target: 'wechat' | 'douyin'
  minimal?: boolean
  mode?: 'fallback' | 'throw' | 'no-gl'
  hiddenDuringLoad?: boolean
  inspect?: boolean | 'device'
  files: Record<string, string>
}

// 整个函数在独立 Worker 中执行。宿主保留 PNG 解码能力，游戏只能经指定宿主访问文件。
export function installHost({ target, minimal, mode, hiddenDuringLoad, inspect = true, files }: Options) {
  const douyin = target === 'douyin'
  const Canvas = OffscreenCanvas
  const Binary = Blob
  const decode = createImageBitmap.bind(globalThis)
  const missing = ['window', 'document', 'fetch', 'TextDecoder', 'Blob', 'WebGL2RenderingContext', 'OffscreenCanvas']
  for (const key of missing) Object.defineProperty(globalThis, key, { value: undefined })
  const errors: string[] = []
  const modals: string[] = []
  const requests: string[] = []
  const resources: string[] = []
  const events = new Map<string, Set<(event: unknown) => void>>()
  const frames = new Map<number, () => void>()
  const windowInfo = {
    windowWidth: 390, windowHeight: 844, pixelRatio: 3,
    safeArea: { left: 0, top: 44, right: 390, bottom: 810 },
  }
  let id = 0
  let main: OffscreenCanvas
  let gl: WebGLRenderingContext
  let glsl300 = false
  let time = 0
  Date.now = () => time
  console.error = (...args) => errors.push(args.map(String).join(' '))
  self.addEventListener('error', e => errors.push(String(e.message)))
  self.addEventListener('unhandledrejection', e => errors.push(String(e.reason)))

  function emit(name: string, event = {}) {
    for (const handler of events.get(name) ?? []) handler(event)
  }
  function file(path: string) {
    resources.push(path)
    if (!files[path]) throw new Error('文件不存在 ' + path)
    return Uint8Array.from(atob(files[path]), ch => ch.charCodeAt(0)).buffer
  }
  const api: Record<string, unknown> = {
    ...(douyin ? {
      getSystemInfoSync: () => ({
        ...windowInfo, platform: 'android', SDKVersion: 'mock-tt', appName: 'Douyin',
        system: 'Android 13', model: '模拟设备', version: 'mock',
      }),
      ...(!minimal && {
        getMenuButtonLayout: () => ({ bottom: 80 }),
        getEnvInfoSync: () => ({ microapp: { envType: 'development', mpVersion: 'preview' } }),
      }),
    } : {
      getAppBaseInfo: () => ({ SDKVersion: 'mock' }),
      getDeviceInfo: () => ({ platform: 'mock' }),
      getWindowInfo: () => windowInfo,
      ...(!minimal && { getMenuButtonBoundingClientRect: () => ({ bottom: 80 }) }),
    }),
    getLaunchOptionsSync: () => ({ query: inspect ? { inspect: inspect === 'device' ? 'device' : '1' } : {} }),
    showModal: ({ content }: { content: string }) => modals.push(content),
    createCanvas() {
      if (main) return new Canvas(1, 1)
      main = new Canvas(390, 844)
      // 上屏对象没有 DOM 事件接口。绘制、像素读取和贴图上传使用真实 WebGL。
      return {
        get width() { return main.width },
        set width(value: number) { main.width = value },
        get height() { return main.height },
        set height(value: number) { main.height = value },
        getContext(type: 'webgl' | 'webgl2', options: WebGLContextAttributes) {
          requests.push(type)
          if (mode === 'no-gl') return null
          if (type === 'webgl2' && mode === 'fallback') return null
          if (type === 'webgl2' && mode === 'throw') throw new Error('不支持 webgl2')
          gl = (type === 'webgl' ? main.getContext('webgl', options) : main.getContext('webgl2', options))!
          // 仅成功申请 WebGL 2 不能证明 r162 识别正确，还要核对实际提交的着色器。
          const shaderSource = gl.shaderSource.bind(gl)
          gl.shaderSource = (shader, source) => {
            if (source.startsWith('#version 300 es')) glsl300 = true
            shaderSource(shader, source)
          }
          return gl
        },
      }
    },
    getFileSystemManager: () => ({
      readFile({ filePath, success, fail }: Parameters<ReturnType<MiniGameApi['getFileSystemManager']>['readFile']>[0]) {
        if (hiddenDuringLoad) emit('Hide')
        queueMicrotask(() => {
          try { success({ data: file(filePath) }) }
          catch (error) { fail({ errMsg: String(error) }) }
        })
      },
    }),
    createImage() {
      const image = new Canvas(1, 1) as OffscreenCanvas & ReturnType<typeof wx.createImage>
      Object.defineProperty(image, 'src', {
        set: async (path: string) => {
          try {
            const bitmap = await decode(new Binary([file(path)], { type: 'image/png' }))
            image.width = bitmap.width
            image.height = bitmap.height
            image.getContext('2d')!.drawImage(bitmap, 0, 0)
            bitmap.close()
            if (douyin) image.dispatchEvent(new Event('load'))
            else image.onload()
          } catch (error) {
            if (douyin) image.dispatchEvent(new Event('error'))
            else image.onerror(error)
          }
        },
      })
      return image
    },
  }
  const resize = douyin ? 'DeviceOrientationChange' : 'WindowResize'
  for (const name of ['Show', 'Hide', resize, 'TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel']) {
    if (douyin && name === resize && minimal) continue
    const listeners = new Set<(event: unknown) => void>()
    events.set(name, listeners)
    api['on' + name] = listeners.add.bind(listeners)
    api['off' + name] = listeners.delete.bind(listeners)
  }
  Object.assign(globalThis, {
    [douyin ? 'tt' : 'wx']: api, GameGlobal: {},
    requestAnimationFrame(callback: () => void) { frames.set(++id, callback); return id },
    cancelAnimationFrame(key: number) { frames.delete(key) },
  })
  function state() {
    return {
      ...GameGlobal.readGameState?.() as Record<string, unknown>,
      frames: frames.size, resources, errors, requests, modals, glsl300,
      inspectable: typeof GameGlobal.readGameState === 'function',
      globals: missing.filter(key => Reflect.get(globalThis, key) !== undefined),
      listeners: Array.from(events.values(), set => set.size),
    }
  }
  function tick() {
    time += 16
    const pending = [...frames.values()]
    frames.clear()
    for (const frame of pending) frame()
  }
  function touch(name: string, y: number, identifier = 0, x = 195) {
    const point = douyin ? { identifier, screenX: x, screenY: y } : { identifier, clientX: x, clientY: y, pageX: 1, pageY: 1 }
    emit('Touch' + name, { changedTouches: [point] })
  }
  function tap(y: number, identifier = 0, x = 195) {
    touch('Start', y, identifier, x)
    touch('End', y, identifier, x)
  }
  function sample() {
    tick()
    const pixels = new Uint8Array(main.width * main.height * 4)
    gl.readPixels(0, 0, main.width, main.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    const red = (x: number, y: number) => pixels[((main.height - 1 - y * 2) * main.width + x * 2) * 4]
    const ink = [175, 192, 209, 226].map(left => {
      let count = 0
      for (let y = 490; y < 510; y++)
        for (let x = left; x < left + 17; x++) if (red(x, y) < 125) count++
      return count
    })
    return {
      ink, logo: red(42, 107), above: red(42, 57), button: red(131, 500),
      cube: red(195, 422), glError: gl.getError(),
    }
  }
  async function screenshot() {
    tick()
    const blob = await main.convertToBlob()
    const reader = new FileReader()
    return new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result).split(',')[1])
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
  }
  return { state, emit, resize, touch, tap, tick, sample, windowInfo, screenshot }
}
