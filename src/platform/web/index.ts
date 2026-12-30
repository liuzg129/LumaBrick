import type { Platform } from '../interfaces'
import { listenInput, openTextInput } from './input'

export function createWebPlatform(canvas: HTMLCanvasElement, version: string | null): Platform {
  Object.assign(canvas.style, {
    position: 'fixed', inset: '0', width: '100%', height: '100%', touchAction: 'none',
  })
  const decoder = new TextDecoder()
  const resizeListeners = new Set<() => void>()
  let pixelRatio = window.devicePixelRatio
  function resize() {
    pixelRatio = window.devicePixelRatio
    for (const listener of resizeListeners) listener()
  }

  const base = new URL(import.meta.env.BASE_URL, location.href)
  const assetURL = (path: string) => new URL(path, base).href

  return {
    canvas,
    // 默认交给 r162 依次尝试两个版本。仅验收时指定上下文。
    get context() {
      if (version !== '1' && version !== '2') return undefined
      const options: WebGLContextAttributes = { alpha: true, antialias: true, stencil: true }
      const gl = version === '1' ? canvas.getContext('webgl', options) : canvas.getContext('webgl2', options)
      if (!gl) throw new Error(`无法创建指定的 WebGL ${version} 上下文`)
      return gl
    },
    createOffscreenCanvas: () => document.createElement('canvas'),
    screen: () => ({
      width: Math.max(canvas.clientWidth, 1),
      height: Math.max(canvas.clientHeight, 1),
      pixelRatio: window.devicePixelRatio,
    }),
    onResize(listener) {
      resizeListeners.add(listener)
      window.addEventListener('resize', resize)
      return () => {
        resizeListeners.delete(listener)
        if (!resizeListeners.size) window.removeEventListener('resize', resize)
      }
    },
    now: () => performance.now(),
    requestFrame: callback => window.requestAnimationFrame(time => {
      // 只切换像素比时，宿主可能不派发尺寸变化事件。
      if (pixelRatio !== window.devicePixelRatio) resize()
      callback(time)
    }),
    cancelFrame: id => window.cancelAnimationFrame(id),
    touchScreen: navigator.maxTouchPoints > 0,
    onInput: listener => listenInput(canvas, listener),
    openTextInput,
    onVisibility(listener) {
      const update = () => listener(!document.hidden)
      document.addEventListener('visibilitychange', update)
      update()
      return () => document.removeEventListener('visibilitychange', update)
    },
    async loadBinary(path) {
      const response = await fetch(assetURL(path))
      if (!response.ok) throw new Error(`读取 ${path} 失败，HTTP ${response.status}`)
      return response.arrayBuffer()
    },
    decodeUTF8: bytes => decoder.decode(bytes),
    loadImage(path) {
      return new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image()
        image.crossOrigin = 'anonymous'
        image.onload = () => resolve(image)
        image.onerror = () => reject(new Error(`图片加载失败 ${path}`))
        image.src = assetURL(path)
      })
    },
    showRendererFailure(error) {
      console.error('渲染器初始化失败', navigator.userAgent, error)
      showFailure(canvas)
    },
  }
}

function showFailure(canvas: HTMLCanvasElement) {
  const message = '无法启动 WebGL，请检查浏览器的硬件加速设置。'
  canvas.ariaLabel = message
  const context = canvas.getContext('2d')
  if (!context) return window.alert(message)
  const draw = () => {
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight
    context.fillStyle = '#090e1b'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#f1f5ff'
    context.font = '16px sans-serif'
    context.textAlign = 'center'
    context.fillText(message, canvas.width / 2, canvas.height / 2, canvas.width - 24)
  }
  draw()
  window.addEventListener('resize', draw)
}
