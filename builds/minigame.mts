import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { UserConfig } from 'vite'

// r162 用浏览器全局构造器识别 WebGL 2。小游戏只依赖上下文本身报告的版本。
const browserCheck = "typeof WebGL2RenderingContext !== 'undefined' && gl.constructor.name === 'WebGL2RenderingContext'"
const versionCheck = "/^(WebGL 2|OpenGL ES 3)/.test(gl.getParameter(gl.VERSION))"

export function miniGameConfig(target: 'wechat' | 'douyin', appId?: string): UserConfig {
  // 开发者工具导入时会写入测试号和本地设置，在 Vite 清空输出目录前保留它们。
  const templates = join('builds', target)
  const project = JSON.parse(readFileSync(join(templates, 'project.config.json'), 'utf8'))
  let privateConfig: Buffer | undefined

  return {
    build: {
      outDir: `dist/${target}`,
      copyPublicDir: false,
      target: 'es2019',
      lib: { name: 'LumaBrick', entry: `src/platform/${target}/entry.ts`, formats: ['iife'], fileName: () => 'game.js' },
    },
    plugins: [{
      name: `${target}-game`,
      configResolved({ root, build }) {
        const configPath = join(root, build.outDir, 'project.config.json')
        const privatePath = join(root, build.outDir, 'project.private.config.json')
        if (existsSync(configPath)) {
          const local = JSON.parse(readFileSync(configPath, 'utf8'))
          if (local.projectname === project.projectname && local.compileType === 'game') {
            if (local.appid) project.appid = local.appid
            if (existsSync(privatePath)) privateConfig = readFileSync(privatePath)
          }
        }
        if (appId) project.appid = appId
      },
      transform(code, id) {
        if (!id.endsWith('/three/build/three.module.js')) return
        if (!code.includes(browserCheck)) this.error('请重新核对 Three.js 的 WebGL 2 检测逻辑')
        return code.replace(browserCheck, versionCheck)
      },
      generateBundle() {
        // 两个小游戏平台均支持 .bin，保持 FGUI 文件内容和图集相对路径不变。
        for (const path of readdirSync('public', { recursive: true, encoding: 'utf8' })) {
          const source = join('public', path)
          if (!statSync(source).isFile()) continue
          const fileName = path.replaceAll('\\', '/').replace(/\.fui$/, '.bin')
          this.emitFile({ type: 'asset', fileName, source: readFileSync(source) })
        }
        if (privateConfig) this.emitFile({ type: 'asset', fileName: 'project.private.config.json', source: privateConfig })
        this.emitFile({ type: 'asset', fileName: 'project.config.json', source: JSON.stringify(project, null, 2) })
        this.emitFile({ type: 'asset', fileName: 'game.json', source: readFileSync(join(templates, 'game.json')) })
      },
    }],
  }
}
