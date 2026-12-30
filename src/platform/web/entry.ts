import { startGame } from '../../main'
import { createWebPlatform } from './index'

declare global {
  interface Window {
    readGameState?: Awaited<ReturnType<typeof startGame>>
  }
}

const params = new URLSearchParams(location.search)
const platform = createWebPlatform(document.querySelector('canvas')!, params.get('webgl'))
const inspect = await startGame(platform)
if (params.has('inspect') && inspect) window.readGameState = inspect
