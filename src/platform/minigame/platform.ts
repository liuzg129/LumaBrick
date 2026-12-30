import type { Platform, ScreenSize } from '../interfaces'
import type { Listener, MiniGameApi, Touch, TouchListener, WindowInfo } from './api'
import { createTouches } from './input'
import { decodeUTF8 } from './utf8'

/** 安全区与胶囊下沿均为逻辑像素，给标题额外留出 4 像素。 */
export function screenSize(info: WindowInfo, menu?: { bottom: number }): ScreenSize {
  const { windowWidth: width, windowHeight: height, pixelRatio, safeArea } = info
  return {
    width, height, pixelRatio,
    safeArea: {
      left: safeArea?.left ?? 0, right: safeArea?.right ?? width,
      top: Math.max(safeArea?.top ?? 0, menu?.bottom ? menu.bottom + 4 : 0),
      bottom: safeArea?.bottom ?? height,
    },
  }
}

function createContext(canvas: ReturnType<MiniGameApi['createCanvas']>) {
  for (const type of ['webgl2', 'webgl'] as const) {
    try {
      const gl = canvas.getContext(type, { alpha: true, antialias: true, stencil: true })
      if (gl) return gl
    } catch (error) {
      console.warn(type, error)
    }
  }
  throw new Error('无法创建 WebGL 2 或 WebGL 1 上下文')
}

interface Host extends Pick<Platform, 'screen' | 'onResize' | 'loadImage' | 'openTextInput'> {
  platform: string
  sdk: string
  deviceLabel?: string
  coordinates(point: Touch): [number | undefined, number | undefined]
  diagnostics?(): object
}

/** 每次冷启动创建一次，主画布及前后台监听与小游戏同寿命。 */
export function createMiniGamePlatform(api: MiniGameApi, host: Host) {
  const canvas = api.createCanvas()
  const mode = api.getLaunchOptionsSync().query?.inspect
  const inspect = host.platform === 'devtools' || mode === '1'
  const resize = new Set<Listener>()
  const visibility = new Set<(visible: boolean) => void>()
  let visible = true
  const activeInputs = new Set<ReturnType<typeof createTouches>>()
  let version: string | undefined
  let lastTouch: object | undefined
  // 加载图集时也可能切后台。先记录状态，主循环订阅时同步当前值。
  api.onHide(() => {
    visible = false
    for (const touches of activeInputs) touches.cancelAll()
    for (const listener of visibility) listener(false)
  })
  api.onShow(() => {
    // 部分基础库不派发窗口变化事件，恢复时重新读取尺寸和安全区。
    if (!visible) for (const listener of resize) listener()
    visible = true
    for (const listener of visibility) listener(true)
  })
  const now = () => Date.now()
  const platform: Platform = {
    // 仅给 r162 的渲染入口提供事件接口，不改写宿主原生对象和全局环境。
    canvas: {
      get width() { return canvas.width },
      set width(width: number) { canvas.width = width },
      get height() { return canvas.height },
      set height(height: number) { canvas.height = height },
      addEventListener: canvas.addEventListener?.bind(canvas) ?? (() => {}),
      removeEventListener: canvas.removeEventListener?.bind(canvas) ?? (() => {}),
    } as Platform['canvas'],
    get context() {
      const gl = createContext(canvas)
      version = gl.getParameter(gl.VERSION)
      return gl
    },
    screen: host.screen, now, touchScreen: true, openTextInput: host.openTextInput, decodeUTF8,
    createOffscreenCanvas: () => api.createCanvas(),
    onResize(listener) {
      resize.add(listener)
      const unsubscribe = host.onResize(listener)
      return () => {
        resize.delete(listener)
        unsubscribe()
      }
    },
    onVisibility(listener) {
      visibility.add(listener)
      listener(visible)
      return () => visibility.delete(listener)
    },
    requestFrame: callback => requestAnimationFrame(() => callback(now())),
    cancelFrame: id => cancelAnimationFrame(id),
    onInput(listener) {
      const touches = createTouches(listener)
      activeInputs.add(touches)
      const handle = (type: 'down' | 'move' | 'up' | 'cancel'): TouchListener => event => {
        if (!visible) return
        if (type === 'cancel' && !event.changedTouches.length) touches.cancelAll()
        for (const point of event.changedTouches) {
          const [x, y] = host.coordinates(point)
          if (inspect) {
            const { identifier, clientX, clientY, pageX, pageY, screenX, screenY } = point
            lastTouch = { type, identifier, clientX, clientY, pageX, pageY, screenX, screenY, x, y }
          }
          if (x !== undefined && y !== undefined) touches.update(type, point.identifier, x, y)
          else if (type === 'cancel') touches.cancelAll()
        }
      }
      const down = handle('down'), move = handle('move'), up = handle('up'), cancel = handle('cancel')
      api.onTouchStart(down)
      api.onTouchMove(move)
      api.onTouchEnd(up)
      api.onTouchCancel(cancel)
      return () => {
        api.offTouchStart(down)
        api.offTouchMove(move)
        api.offTouchEnd(up)
        api.offTouchCancel(cancel)
        touches.cancelAll()
        activeInputs.delete(touches)
      }
    },
    loadBinary: path => new Promise((resolve, reject) => {
      api.getFileSystemManager().readFile({
        filePath: path, success: result => resolve(result.data),
        fail: error => reject(new Error(`读取 ${path} 失败，${error.errMsg}`)),
      })
    }),
    loadImage: host.loadImage,
    showRendererFailure(error) {
      console.error('渲染器初始化失败', host.platform, host.sdk, error)
      api.showModal({ title: '渲染器初始化失败', content: String(error), showCancel: false })
    },
  }
  const diagnostics = () => ({
    platform: host.platform, sdk: host.sdk, webgl: version, visible, lastTouch,
    ...host.diagnostics?.(), ...host.screen(), bufferWidth: canvas.width, bufferHeight: canvas.height,
  })
  // 真机预览无需连接调试器也能核对上下文。仅在显式请求时本地显示一次。
  function showDeviceInfo() {
    const { width, height, pixelRatio } = host.screen()
    api.showModal({
      title: '运行环境',
      content: [
        host.deviceLabel ?? host.platform, `基础库 ${host.sdk}`, version,
        `${width} × ${height}，DPR ${pixelRatio}`, `缓冲区 ${canvas.width} × ${canvas.height}`,
      ].join('\n'),
      showCancel: false,
    })
  }
  return { platform, inspect, diagnostics, showDeviceInfo: mode === 'device' ? showDeviceInfo : undefined }
}
