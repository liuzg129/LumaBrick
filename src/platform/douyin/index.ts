import { createMiniGamePlatform, screenSize } from '../minigame/platform'
import { openTextInput } from '../minigame/keyboard'

export function createDouyinPlatform() {
  const { platform, SDKVersion, system, model, appName, version } = tt.getSystemInfoSync()
  return createMiniGamePlatform(tt, {
    platform,
    sdk: SDKVersion,
    deviceLabel: `${model} · ${system || platform}\n${appName} ${version}`,
    diagnostics() {
      const env = tt.getEnvInfoSync?.().microapp
      return { system, model, appName, version, envType: env?.envType, mpVersion: env?.mpVersion }
    },
    screen: () => screenSize(tt.getSystemInfoSync(), tt.getMenuButtonLayout?.()),
    coordinates: point => [point.screenX ?? point.clientX ?? point.pageX, point.screenY ?? point.clientY ?? point.pageY],
    openTextInput: options => openTextInput(tt, options),
    onResize(listener) {
      tt.onDeviceOrientationChange?.(listener)
      return () => tt.offDeviceOrientationChange?.(listener)
    },
    loadImage: path => new Promise((resolve, reject) => {
      const image = tt.createImage()
      function clear() {
        image.removeEventListener('load', loaded)
        image.removeEventListener('error', failed)
      }
      function loaded() {
        clear()
        resolve(image)
      }
      function failed(error: unknown) {
        clear()
        reject(new Error(`图片加载失败 ${path}，${String(error)}`))
      }
      image.addEventListener('load', loaded)
      image.addEventListener('error', failed)
      image.src = path
    }),
  })
}
