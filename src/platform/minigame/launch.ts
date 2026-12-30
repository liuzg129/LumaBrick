import { UIConfig } from '../../../libs/fairygui/src/FairyGUI'
import { startGame } from '../../main'
import type { MiniGameApi } from './api'
import type { createMiniGamePlatform } from './platform'

/** 两端代码包均用 .bin 保存编辑器原样发布的 .fui 内容。 */
export function launchMiniGame(name: string, api: MiniGameApi, create: () => ReturnType<typeof createMiniGamePlatform>) {
  launch().catch(error => {
    console.error('小游戏启动失败', error)
    api.showModal({ title: '小游戏启动失败', content: String(error), showCancel: false })
  })

  async function launch() {
    UIConfig.packageFileExtension = 'bin'
    const { platform, inspect, diagnostics, showDeviceInfo } = create()
    let status = 'loading'
    let read: Awaited<ReturnType<typeof startGame>> | undefined
    if (inspect) {
      GameGlobal.readGameState = () => ({ ...diagnostics(), ...read?.(), status })
      // 工具的控制台会截断对象。用短日志保留冷启动和手势结束后的可核对状态。
      const subscribe = platform.onInput
      platform.onInput = listener => subscribe(event => {
        listener(event)
        if (event.type === 'up' || event.type === 'cancel') {
          console.info(name, event.type, event.x, event.y, JSON.stringify(read?.()))
        }
      })
    }
    try {
      read = await startGame(platform)
      status = read ? 'ready' : 'failed'
      if (read) showDeviceInfo?.()
      if (inspect) {
        console.info(name, status, JSON.stringify(read?.()))
        console.info(name, JSON.stringify(diagnostics()))
      }
    } catch (error) {
      status = 'failed'
      throw error
    }
  }
}
