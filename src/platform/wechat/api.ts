import type { TextureSource } from '../../../libs/fairygui/src/core/UIHost'
import type { Listener, MiniGameApi, WindowInfo } from '../minigame/api'

interface Wechat extends MiniGameApi {
  createImage(): TextureSource & { src: string, onload: Listener, onerror: (error: unknown) => void }
  getWindowInfo?(): WindowInfo
  getSystemInfoSync(): WindowInfo & { SDKVersion: string, platform: string }
  getMenuButtonBoundingClientRect?(): { bottom: number }
  getAppBaseInfo?(): { SDKVersion: string, enableDebug?: boolean }
  getDeviceInfo?(): { platform: string }
  onWindowResize(listener: Listener): void
  offWindowResize(listener: Listener): void
}

declare global {
  const wx: Wechat
}
