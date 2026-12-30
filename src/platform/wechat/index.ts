import { createMiniGamePlatform, screenSize } from '../minigame/platform'
import { openTextInput } from '../minigame/keyboard'

export function createWechatPlatform() {
  const info = wx.getAppBaseInfo?.() ?? wx.getSystemInfoSync()
  const device = wx.getDeviceInfo?.() ?? wx.getSystemInfoSync()
  return createMiniGamePlatform(wx, {
    platform: device.platform,
    sdk: info.SDKVersion,
    screen: () => screenSize(wx.getWindowInfo?.() ?? wx.getSystemInfoSync(), wx.getMenuButtonBoundingClientRect?.()),
    coordinates: point => [point.clientX ?? point.pageX, point.clientY ?? point.pageY],
    openTextInput: options => openTextInput(wx, options, 'text'),
    onResize(listener) {
      wx.onWindowResize(listener)
      return () => wx.offWindowResize(listener)
    },
    loadImage: path => new Promise((resolve, reject) => {
      const image = wx.createImage()
      image.onload = () => resolve(image)
      image.onerror = error => reject(new Error(`图片加载失败 ${path}，${String(error)}`))
      image.src = path
    }),
  })
}
