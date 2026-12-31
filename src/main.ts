import { createRenderer } from './engine'
import { startDemo } from './game/demo'
import type { Platform } from './platform/interfaces'

/**
 * 每个宿主启动一次，示例与主画布同寿命。成功后返回只读状态查询函数。
 * WebGL 初始化或 MainMenu 加载失败时，分别由平台或 HUD 提示，返回 undefined。
 */
export async function startGame(platform: Platform) {
  const renderer = createRenderer(platform)
  if (!renderer) return
  return startDemo(platform, renderer)
}
