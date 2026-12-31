import {
  Color4, GButton, GComponent, GGraph, GObject, GRoot, GTextField, Stage, UIPackage,
} from '../../libs/fairygui/src/FairyGUI'
import type { ScreenSize } from '../platform/interfaces'

function label(text: string, size: number, color: number, font = 'Microsoft YaHei, sans-serif') {
  const field = new GTextField()
  field.touchable = false
  field.singleLine = true
  Object.assign(field.textFormat, { font, size, color })
  field.applyFormat()
  field.text = text
  GRoot.inst.addChild(field)
  return field
}

function shape(width: number, height: number, parent: GComponent = GRoot.inst) {
  const graph = new GGraph()
  graph.touchable = false
  graph.setSize(width, height)
  parent.addChild(graph)
  return graph
}

function dot() {
  const graph = shape(9, 9)
  const fill = new Color4(0xffffff)
  graph.shape.drawEllipse(0, fill, fill, fill, 0, 360)
  return graph
}

// 沿用原图标的三个面，在高像素比下直接按轮廓绘制。
function brickLogo() {
  const icon = new GComponent()
  icon.touchable = false
  icon.setSize(30, 32)
  shape(30, 32, icon).shape.drawPolygon([15, 0, 29, 8, 15, 16, 1, 8], new Color4(0xa2dfff))
  shape(30, 32, icon).shape.drawPolygon([1, 10, 14, 17.5, 14, 32, 1, 24.5], new Color4(0x538dff))
  shape(30, 32, icon).shape.drawPolygon([16, 17.5, 29, 10, 29, 24.5, 16, 32], new Color4(0x4552e8))
  GRoot.inst.addChild(icon)
  return icon
}

function place(item: GObject, left: number, centerY: number) {
  item.setPosition(Math.round(left), Math.round(centerY - item.height / 2))
}

// 界面与示例共用 GRoot 的生命周期。只有 MainMenu 按钮接收输入。
export function createHud(onToggle: () => void, screen: () => ScreenSize) {
  const logo = brickLogo()
  const title = label('Luma Brick', 19, 0xf1f5ff, 'Arial Black, sans-serif')
  const separator = shape(1, 18)
  separator.shape.drawRect(0, new Color4(), new Color4(0x33415e))
  const task = label('A01 · 渲染与交互', 14, 0x9eafce)
  const status = label('加载中', 14, 0xc4d4ec)
  const statusDot = dot()
  const color = label('', 14, 0xa8bbd9, 'Consolas, monospace')
  const colorDot = dot()
  const size = label('', 14, 0xa8bbd9, 'Consolas, monospace')
  const hint = label('点击立方体切换颜色', 14, 0xc4d4ec)
  const pointer = shape(15, 16)
  pointer.shape.drawPolygon([1, 1, 14, 6, 9, 8, 14, 13, 12, 15, 7, 10, 5, 15], new Color4(0xc4d4ec))
  let button: GButton

  function layout() {
    const { width, height } = Stage
    const safe = screen().safeArea
    const margin = Math.round(Math.max(16, Math.min(width * 0.04, 64), safe?.left ?? 0, width - (safe?.right ?? width)))
    const top = Math.round(Math.max(12, Math.min(height * 0.04, 44)))
    const footer = Math.min(height - top, safe?.bottom ?? height) - 11
    const header = Math.max(top, safe?.top ?? 0) + 16
    size.text = `${width} × ${height}`
    place(logo, margin, header)
    place(title, margin + 40, header)
    separator.visible = task.visible = width > 560
    place(separator, title.x + title.width + 20, header)
    place(task, separator.x + 20, header)
    place(status, width - margin - status.width, header)
    place(statusDot, status.x - 17, header)
    place(colorDot, margin, footer)
    place(color, margin + 16, footer)
    place(size, width - margin - size.width, footer)
    const hintY = width >= 440 ? footer : footer - (height > 500 ? 48 : 24)
    place(hint, (width - hint.width + 22) / 2, hintY)
    place(pointer, hint.x - 22, hintY)

    // 保留按钮和立方体的重叠区，用于验证输入归属。
    if (button) place(button, (width - button.width) / 2, height / 2 + Math.min(width, height) * 0.2)
  }
  layout()
  Stage.eventDispatcher.on('size_changed', layout)

  function setPaused(paused: boolean) {
    button.title = paused ? '继续旋转' : '暂停旋转'
    status.text = paused ? '已暂停' : '旋转中'
    statusDot.color = paused ? 0xffbd62 : 0x4fe3ba
  }

  function attachMenu() {
    const control = UIPackage.createObject('MainMenu', 'Button')
    if (!(control instanceof GButton)) throw new Error('MainMenu 缺少 Button 组件')
    button = control
    button.name = 'rotation'
    button.opaque = true
    button.onClick(onToggle)
    GRoot.inst.addChild(button)
    setPaused(false)
    layout()
  }

  function setColor(hex: string) {
    color.text = hex
    colorDot.color = parseInt(hex.slice(1), 16)
  }

  function showError() {
    status.text = '界面加载失败'
    statusDot.color = 0xff8053
    hint.text = '请检查资源后重试'
    layout()
  }

  return { attachMenu, setPaused, setColor, showError, layout }
}
