import type { TextureSource } from '../../../libs/fairygui/src/core/UIHost'
import type { Listener, MiniGameApi, WindowInfo } from '../minigame/api'

// 按 @douyin-minigame/api-typings 的小游戏接口声明，避免引入与 DOM 冲突的全局类型。
interface Douyin extends MiniGameApi {
  getSystemInfoSync(): WindowInfo & {
    platform: string, SDKVersion: string, system: string, model: string, appName: string, version: string
  }
  getEnvInfoSync?(): { microapp: { envType: string, mpVersion: string } }
  getMenuButtonLayout?(): { bottom: number }
  onDeviceOrientationChange?(listener: Listener): void
  offDeviceOrientationChange?(listener: Listener): void
  createImage(): TextureSource & {
    src: string
    addEventListener(type: 'load' | 'error', listener: (event: unknown) => void): void
    removeEventListener(type: 'load' | 'error', listener: (event: unknown) => void): void
  }
}

declare global {
  const tt: Douyin
}
