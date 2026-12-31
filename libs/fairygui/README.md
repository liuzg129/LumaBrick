# FairyGUI 本地运行时

2026-12-29 从 [FairyGUI-threejs 的提交 `3ea188c1a7b49557fdf413277df3702798303d10`](https://github.com/fairygui/FairyGUI-threejs/tree/3ea188c1a7b49557fdf413277df3702798303d10) 引入 `src/` 下全部 112 个 TypeScript 文件和 [MIT 许可证](LICENSE)。保留源码内的第三方版权声明。未引入上游构建产物、测试工程或打包工具。

## 与 npm 1.0.1 的核对

- [npm 发布记录](https://registry.npmjs.org/fairygui-three/1.0.1) 的 `gitHead` 指向上述提交。仓库的 `package.json` 写的是 `1.0.0`，npm 包写的是 `1.0.1`，其余清单内容一致。
- 分别计算该提交与 A01 已安装包的 `LICENSE`、`dist/` 下 6 个文件的 SHA-256，逐个相同。其中 `fairygui.module.js` 为 `0cf7d8ac91f0e5a06134855015f21dcd2bfa58b268dd3347ec91407780c79b89`。
- 用 TypeScript 5.9.3 将上游入口及其依赖按 ES2015 目标和模块格式编译。按路径对照 npm 的 `fairygui.module.js.map` 中的 `sourcesContent`，统一换行并去掉首尾空白后，103 个 JavaScript 模块全部相同。

## 本地改动

- [FairyGUI.ts](src/FairyGUI.ts) 仅将接口 `Frame` 标为类型导出。Vite 逐文件转译时可直接移除它，避免浏览器请求不存在的运行时导出。
- [独立的 TypeScript 配置](tsconfig.json) 保留上游的 `strictNullChecks: false` 和类字段赋值语义，启用 `isolatedModules` 检查逐文件转译。应用与测试继续启用完整严格检查。
- [渲染器](../../src/engine/render/index.ts)和[示例](../../src/game/demo.ts)直接导入本地源码。根项目通过 TypeScript 项目引用执行 `npm run typecheck`，先检查库并在 `.local/types/` 生成声明，再检查应用。Vite 开发和生产构建直接编译源码，和应用共用根目录的 Three.js。

### A01.5 宿主接口

上游在加载模块时启动计时器，并由 Stage 直接监听浏览器事件。为让同一套 UI 运行在不同宿主中，保留上游场景和控件，将运行环境相关操作移到 [UIHost](src/core/UIHost.ts) 和 [Web 适配器](../../src/platform/web/index.ts)。

- [Stage](src/core/Stage.ts) 通过 `init(host, defaultLayer?)` 获取宿主并创建场景。由调用方传入逻辑尺寸、实际渲染像素比及画布坐标下的指针事件。原有 `domElement`、`canvasTransform` 和 `screenMode` 由宿主布局和坐标转换取代。按压时长和连击间隔统一用秒。
- [Timers](src/utils/Timers.ts) 改由主循环每帧调用 `advance(deltaMs)`。[AsyncOperation](src/ui/AsyncOperation.ts) 与 [ScrollPane](src/ui/ScrollPane.ts) 通过宿主取时，滚动使用舞台尺寸和像素比。
- [DynamicFont](src/core/text/DynamicFont.ts) 使用离屏画布，只有字宽时按字号估算基线。[FontManager](src/core/text/FontManager.ts) 在像素比变化时刷新字形缓存。[InputTextField](src/core/text/InputTextField.ts) 仅在编辑时打开宿主输入框，失焦或销毁时关闭。
- [ByteBuffer](src/utils/ByteBuffer.ts) 通过宿主解码 UTF-8。[UIPackage](src/ui/UIPackage.ts) 与 [GLoader](src/ui/GLoader.ts) 通过宿主读取描述和图片，外部图片由加载控件释放。包含声音的包仍沿用上游音频路径，留待 B04。

2026-12-29 通过 47 项 Web 测试，详见 [A01.5 迁移说明与验收记录](../../doc/A01兼容性验证.md#a015-最小平台适配层)。升级时先对照上述提交复核本地改动，再执行类型检查、构建和浏览器回归。
