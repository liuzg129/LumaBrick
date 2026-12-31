import * as THREE from 'three'
import { Stage } from '../../../libs/fairygui/src/FairyGUI'
import type { Platform } from '../../platform/interfaces'

export interface Renderer {
  /** 首帧前和尺寸变化时同步画布与 FGUI。宽高用逻辑像素，pixelRatio 为每逻辑像素对应的绘制像素数。 */
  resize(width: number, height: number, pixelRatio: number): void
  /** 绘制场景后叠加 FGUI。场景和相机由调用方持有，几何体、材质和纹理由调用方负责释放。 */
  render(scene: THREE.Scene, camera: THREE.Camera): void
}

/**
 * 在宿主持有的主画布上创建一次渲染器并初始化 FGUI 舞台。
 * 两者随宿主退出一并回收，无需调用方单独销毁。
 * WebGL 初始化失败时调用 platform.showRendererFailure 并返回 undefined。
 */
export function createRenderer(platform: Platform): Renderer | undefined {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: platform.canvas, context: platform.context,
      alpha: true, antialias: true, stencil: true,
    })
    renderer.autoClear = false
    renderer.localClippingEnabled = true
    const gl = renderer.getContext()
    console.info(`Three.js r${THREE.REVISION}`, gl.getParameter(gl.VERSION))
  } catch (error) {
    platform.showRendererFailure(error)
    return
  }

  Stage.init(platform)
  return {
    resize(width, height, pixelRatio) {
      renderer.setDrawingBufferSize(width, height, pixelRatio)
      Stage.resize(width, height, pixelRatio)
    },
    render(scene, camera) {
      renderer.clear()
      renderer.render(scene, camera)
      // 保留场景颜色，清除深度以免 3D 物体遮挡同一画布上的界面。
      renderer.clearDepth()
      Stage.update()
      renderer.render(Stage.scene, Stage.camera)
    },
  }
}
