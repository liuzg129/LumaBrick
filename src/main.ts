import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Stage, Timers, UIPackage } from '../libs/fairygui/src/FairyGUI'
import { createBackground } from './background'
import { createHud } from './hud'
import type { Platform, StageInput } from './platform/interfaces'

function createRenderer(platform: Platform) {
  try {
    const renderer = new THREE.WebGLRenderer({
      canvas: platform.canvas, context: platform.context,
      alpha: true, antialias: true, stencil: true,
    })
    renderer.autoClear = false
    renderer.localClippingEnabled = true
    const gl = renderer.getContext()
    console.info(`Three.js r${THREE.REVISION}`, gl.getParameter(gl.VERSION))
    return renderer
  } catch (error) {
    platform.showRendererFailure(error)
  }
}

/** 每个宿主启动一次，示例与主画布同寿命。加载完成后返回只读状态查询函数。 */
export async function startGame(platform: Platform) {
  const renderer = createRenderer(platform)
  if (!renderer) return

  const scene = new THREE.Scene()
  const background = createBackground()
  scene.add(background.mesh)
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  camera.position.z = 6

  const palette = ['#427AFF', '#16D9B0', '#FF8053', '#BE70FF', '#FFCB42']
  let colorIndex = 0
  const cube = new THREE.Mesh(
    new RoundedBoxGeometry(2, 2, 2, 6, 0.14),
    new THREE.MeshPhongMaterial({ specular: 0x809aff, shininess: 60 }),
  )
  cube.rotation.set(0.46, -0.65, 0)
  // r154 的默认光照会将强度乘以 π，r162 需要显式换算以保持原亮度。
  const key = new THREE.DirectionalLight(0xf2faff, 2.3 * Math.PI)
  key.position.set(-4, 6, 3)
  const rim = new THREE.DirectionalLight(0x99dfff, 3 * Math.PI)
  rim.position.set(2, 4, -3)
  scene.add(cube, key, rim, new THREE.HemisphereLight(0xe1faff, 0x7757ff, 0.65 * Math.PI))

  Stage.init(platform)
  const resize = () => {
    const { width, height, pixelRatio } = platform.screen()
    const ratio = Math.min(pixelRatio, 2)
    if (Stage.width === width && Stage.height === height && Stage.devicePixelRatio === ratio) return
    renderer.setDrawingBufferSize(width, height, ratio)
    const scale = 3 / Math.min(width, height)
    camera.left = -width * scale
    camera.right = width * scale
    camera.top = height * scale
    camera.bottom = -height * scale
    camera.updateProjectionMatrix()
    background.viewport.set(width, height)
    Stage.resize(width, height, ratio)
  }
  resize()
  let paused = false
  const hud = createHud(() => {
    paused = !paused
    hud.setPaused(paused)
  }, platform.screen)
  function setColor(index: number) {
    colorIndex = index % palette.length
    cube.material.color.set(palette[colorIndex])
    hud.setColor(palette[colorIndex])
  }
  setColor(0)

  const render = () => {
    renderer.clear()
    renderer.render(scene, camera)
    renderer.clearDepth()
    Stage.update()
    renderer.render(Stage.scene, Stage.camera)
  }
  render()
  try {
    await UIPackage.loadPackage('assets/UI/MainMenu')
    hud.attachMenu()
  } catch (error) {
    console.error('MainMenu 加载失败', error)
    hud.showError()
    render()
    return
  }
  resize()
  platform.onResize(() => {
    resize()
    // 胶囊或安全区单独变化时，舞台尺寸可能保持不变。
    hud.layout()
  })

  const ray = new THREE.Raycaster()
  const point = new THREE.Vector2()
  function hitsCube({ x, y }: StageInput) {
    point.set(2 * x / Stage.width - 1, 1 - 2 * y / Stage.height)
    ray.setFromCamera(point, camera)
    return ray.intersectObject(cube).length > 0
  }

  // UI 先接收输入，只有从立方体开始且在其上结束的主指针点击才能变色。
  let press: StageInput | undefined
  platform.onInput(input => {
    const overUI = Stage.handleInput(input)
    if (input.type === 'down' && input.primary && input.button === 0) {
      press = !overUI && hitsCube(input) ? input : undefined
    } else if (press?.id === input.id && (input.type === 'up' || input.type === 'cancel')) {
      const distance = Math.hypot(input.x - press.x, input.y - press.y)
      press = undefined
      if (input.type === 'up' && !overUI && distance <= 8 && hitsCube(input)) setColor(colorIndex + 1)
    }
  })

  let frame: number | undefined
  let lastTime: number | undefined
  const tick = (time: number) => {
    const elapsed = Math.max(0, Math.min(time - (lastTime ?? time), 100))
    lastTime = time
    Timers.advance(elapsed)
    if (!paused) cube.rotation.y += elapsed / 1000 * 0.55
    render()
    frame = platform.requestFrame(tick)
  }
  platform.onVisibility(visible => {
    if (!visible) {
      if (frame !== undefined) platform.cancelFrame(frame)
      frame = lastTime = undefined
      press = undefined
      Stage.setFocus(null)
    } else if (frame === undefined) {
      frame = platform.requestFrame(tick)
    }
  })

  return () => ({
    paused,
    color: '#' + cube.material.color.getHexString().toUpperCase(),
    width: Stage.width,
    height: Stage.height,
  })
}
