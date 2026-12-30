import type { ScreenSize } from '../interfaces'
import type { FontCanvas } from '../../../libs/fairygui/src/core/UIHost'

// 只描述两端共用的小游戏能力，避免小游戏全局类型覆盖 Web 和 Node 的同名声明。
export type Listener = () => void
export interface Touch {
  identifier: number
  screenX?: number
  screenY?: number
  clientX?: number
  clientY?: number
  pageX?: number
  pageY?: number
}
export type TouchListener = (event: { changedTouches: Touch[] }) => void
type KeyboardListener = (event: { value: string }) => void
type Failure = (error: { errMsg: string }) => void
export interface WindowInfo {
  windowWidth: number
  windowHeight: number
  pixelRatio: number
  safeArea?: ScreenSize['safeArea']
}
interface Canvas extends FontCanvas, Partial<EventTarget> {
  getContext(type: '2d'): ReturnType<FontCanvas['getContext']>
  getContext(type: 'webgl' | 'webgl2', options: WebGLContextAttributes): WebGLRenderingContext | null
}
export interface MiniGameApi {
  createCanvas(): Canvas
  getFileSystemManager(): {
    readFile(options: { filePath: string, success(result: { data: ArrayBuffer }): void, fail: Failure }): void
  }
  getLaunchOptionsSync(): { query?: Record<string, string> }
  onShow(listener: Listener): void
  onHide(listener: Listener): void
  onTouchStart(listener: TouchListener): void
  onTouchMove(listener: TouchListener): void
  onTouchEnd(listener: TouchListener): void
  onTouchCancel(listener: TouchListener): void
  offTouchStart(listener: TouchListener): void
  offTouchMove(listener: TouchListener): void
  offTouchEnd(listener: TouchListener): void
  offTouchCancel(listener: TouchListener): void
  showModal(options: { title: string, content: string, showCancel: boolean }): void
  showKeyboard(options: {
    defaultValue: string, multiple: boolean, maxLength: number, keyboardType?: 'text',
    confirmType: 'done', confirmHold: boolean, fail: Failure
  }): void
  updateKeyboard(options: { value: string }): void
  hideKeyboard(options: object): void
  onKeyboardInput(listener: KeyboardListener): void
  offKeyboardInput(listener: KeyboardListener): void
  onKeyboardConfirm(listener: KeyboardListener): void
  offKeyboardConfirm(listener: KeyboardListener): void
  onKeyboardComplete(listener: KeyboardListener): void
  offKeyboardComplete(listener: KeyboardListener): void
}

declare global {
  const GameGlobal: { readGameState?: () => unknown }
}
