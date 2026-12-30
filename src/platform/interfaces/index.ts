import type { WebGLRendererParameters } from 'three'
import type { StageInput, UIHost } from '../../../libs/fairygui/src/core/UIHost'

export type { StageInput }

export interface ScreenSize {
  /** 逻辑像素，pixelRatio 为每逻辑像素对应的物理像素数。 */
  width: number
  height: number
  pixelRatio: number
  /** HUD 可用边界，使用画布逻辑坐标，场景和触摸仍以整个画布为准。 */
  safeArea?: { left: number, top: number, right: number, bottom: number }
}

type Unsubscribe = () => void

/** 宿主持有唯一上屏画布，提供 r162 所需的上下文事件和可选的指定上下文。
 * 订阅返回取消函数。帧为单次请求，时间戳与 now 同源，单位为毫秒。
 */
export interface Platform extends UIHost {
  readonly canvas: NonNullable<WebGLRendererParameters['canvas']>
  readonly context?: WebGLRendererParameters['context']
  screen(): ScreenSize
  onResize(listener: () => void): Unsubscribe
  onInput(listener: (input: StageInput) => void): Unsubscribe
  /** 订阅时立即报告当前状态。 */
  onVisibility(listener: (visible: boolean) => void): Unsubscribe
  requestFrame(callback: (time: number) => void): number
  cancelFrame(id: number): void
  showRendererFailure(error: unknown): void
}
