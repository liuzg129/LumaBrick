# Pixifact 项目参考

**结论**　对 Luma Brick 最有用的是小游戏适配、构建产物测试和 AI 运行时观测。两边都有“点击模型变色、点击界面暂停”的示例，适合对照相同操作在不同平台上的表现。沿用现有的 Three.js r162 + 本地 FairyGUI 即可研究这些做法。

**对照范围**　2026-12-29 整理。外部链接固定到 [Pixifact 提交 8e96ecf](https://github.com/hxg2050/pixifact/tree/8e96ecfc956077b39ced5b0ae92168893d8894d5)。本地以 [A01.5 最小平台适配层](A01兼容性验证.md#a015-最小平台适配层) 为准。本文依据源码、测试和已有验收记录整理，未运行 Pixifact，未做小游戏真机验证。任务编号沿用[引擎开发计划](引擎开发计划.md)，下文的对照用例仅供查阅，不增加验收项。

## 按问题查阅

| 遇到的问题 | 参考内容 | 关联任务 |
| --- | --- | --- |
| 微信、抖音如何共用启动逻辑，触摸坐标怎样转换 | [平台适配与输入](#平台适配与输入) | A01.6、A01.7、A07 |
| 浏览器能运行，小游戏构建后却启动失败 | [构建产物测试](#构建产物测试) | A01.6、A01.7、C07 |
| 模型能显示但没有纹理，或分包重复下载 | [模型加载与分包](#模型加载与分包) | A05、B01、C07 |
| AI 如何判断游戏是否正确响应，如何比较接手效果 | [运行时观测与协作评测](#运行时观测与协作评测) | B06、C06 |
| 如何组织可编辑的场景数据，哪些工具值得复用 | [场景与渲染边界](#场景与渲染边界) | B03、D |

## 本地已经实现的能力

最初对照 A01.1 时发现的几处风险，已有后续实现和 Web 验收记录。下表区分已覆盖的行为与仍需在小游戏上核实的部分。

| 关注点 | A01.5 的实现与证据 | 小游戏端仍需核实 |
| --- | --- | --- |
| 帧调度 | [主循环](../src/game/demo.ts#L96)统一推进场景和 `Timers.advance`，后台取消帧，恢复首帧时间增量为 0。[浏览器回归](../tests/compatibility.spec.ts#L58)检查重复恢复后每帧只绘制一次。 | 原生切后台、连续恢复和未结束触摸能否正确联动 |
| UI 包加载失败 | [UIPackage](../libs/fairygui/src/ui/UIPackage.ts#L77) 等待宿主读取和图集加载，失败会传到启动入口。[缺失文件测试](../tests/compatibility.spec.ts#L367)分别覆盖描述和图集缺失。 | 原生文件路径、图片解码失败、纹理上传和错误信息 |
| 浏览器依赖 | [UIHost](../libs/fairygui/src/core/UIHost.ts) 承接离屏画布、输入框、时间和资源读取。[本地运行时记录](../libs/fairygui/README.md#a015-宿主接口)列出改动及仍沿用上游实现的音频路径。 | 中文字形测量、原生输入法、安全区及音频 |
| 画面与逻辑验证 | [Web 入口](../src/platform/web/entry.ts)在带 `?inspect` 的页面提供只读 `readGameState()`，返回暂停、颜色、宽高。测试结合画布像素判断实际显示。 | 开发者工具和真机分别记录实际 WebGL 版本及合成画面 |

## 平台适配与输入

Pixifact 的[公共启动逻辑](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/pixifact/src/platform/minigame/application.ts)负责创建运行环境、绑定触摸与前后台事件、响应窗口变化，并在销毁时解绑。两端分别提供宿主 API、资源读取和坐标取值规则。Luma Brick 已有 [Platform](../src/platform/interfaces/index.ts) 接口，可对照各个宿主如何满足同一项能力。

| 细节 | Pixifact 源码中的做法 | 对照时看什么 |
| --- | --- | --- |
| 触摸坐标 | [微信](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/platform-wechat/src/application.ts)优先读 `clientX/Y`，[抖音](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/platform-douyin/src/application.ts)优先读 `screenX/Y`。抖音还注册了[图片加载适配](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/platform-douyin/src/imageAssets.ts)。 | 同时记录原始坐标、画布逻辑尺寸和命中结果。两种取值顺序仅代表该项目的实现，需用实际设备核对。 |
| 手势归属 | [Three 输入层](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/three/src/input.ts)按指针 ID 跟踪从场景开始的拖动，让相机控件只接收分配给场景的事件。 | 一指按住 UI，另一指拖动场景，分别检查两指抬起、越界和取消后的状态。 |
| 前后台切换 | [生命周期绑定](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/pixifact/src/platform/minigame/lifecycle.ts)记录隐藏前循环是否运行，[触摸层](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/pixifact/src/platform/minigame/input.ts)在隐藏时清空活动指针。 | 手动暂停后切后台再回来，UI 仍能操作，模型保持暂停。按住模型切后台，恢复后松手不能误触发变色。 |

要区分**拖动归属与点击判定**。[Pixifact 示例](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/sample-projects/three-demo/src/game.ts)按下时就拾取模型。[本地示例](../src/game/demo.ts#L83)在抬起时检查起止命中、UI 遮挡和 8 个逻辑像素的移动阈值。前者适合研究相机拖动，后者能避免把拖动起点算成一次点击。

## 构建产物测试

[three-build.test.ts](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/tests/three-build.test.ts#L168) 是最值得先读的测试。它构建微信和抖音的 CommonJS 产物，在模拟 `wx` 或 `tt` 的 JavaScript 环境中执行打包后的代码，并确认环境中没有 `document`、`fetch`、`TextDecoder` 和 `Blob`。测试读取真实 glTF 和 GLB 数据，检查代码所在分包、纹理路径、分包下载次数以及解码失败后的临时文件清理。

| 验证环境 | 能回答的问题 | 证据边界 |
| --- | --- | --- |
| 桌面浏览器 | UI 是否遮挡场景、画面与状态是否一致、WebGL 回退是否有效 | 宿主仍提供浏览器 API |
| 模拟小游戏环境执行构建产物 | 打包后能否解析模块、找到分包和资源、摆脱意外引入的浏览器全局对象 | 只能验证模拟接口覆盖的行为 |
| 开发者工具与真机 | 原生基础库能否启动、GPU 能否绘制、中文与触摸在设备上是否正常 | 结论限于实际测过的设备和环境 |

本地 A01.5 记录了在无 `window` 和 `requestAnimationFrame` 的 Node.js 中导入公共入口。Pixifact 的测试进一步执行了目标平台的打包代码。对应到当前示例，一个有用的对照是从产物读取 `MainMenu.fui` 及其图集，再分别模拟缺文件和图片解码失败，观察能否定位失败资源。这个用例无需先引入 3D 模型。

## 模型加载与分包

### 从文件读取到纹理显示

Pixifact 的 [Vite 插件](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/three/src/vite.ts)只在小游戏构建时切换 Three.js 源码入口，替换 `FileLoader`、`ImageLoader`，并为 `GLTFLoader` 局部补充所需能力。具体读取和图片解码见[加载器](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/three/src/nativeLoaders.ts)及[资源实现](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/three/src/nativeResources.ts)。

- **外部纹理**　保持模型与相对路径引用的图片、二进制文件之间的目录关系。检查模型文件成功读取之后，纹理所在分包是否已就绪。
- **内嵌纹理**　该实现把 GLB 内的图片写到用户目录临时文件，交给原生图片对象解码，成功和失败后都清理临时文件。[资源测试](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/tests/three-resources.test.ts)覆盖了临时文件和二进制读取。
- **部分失败**　[构建测试](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/tests/three-build.test.ts#L187)中，图片失败后几何仍可加载，材质贴图为空。只检查“模型对象存在”会漏掉这类错误，还需看贴图和错误记录。

本地 A01.5 的 UI 描述和图集已经走宿主接口。上述加载器主要供后续 A05 研究模型加载时参考。Pixifact 插件依赖 r187 的模块路径和源码结构，不能推定对 r162 同样有效。

### 分包下载与资源释放

[分包加载器](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/pixifact/src/platform/minigame/subpackage.ts)分别记录正在加载和已经就绪的包。同名并发请求共用一个 Promise，失败后移除进行中的记录，后续调用可以重试。[微信运行时测试](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/tests/wechat-platform-runtime.test.ts#L87)还验证了代码和资源共同请求同一分包时只下载一次。

分包就绪只说明文件可访问。场景退出后能否释放模型、共享纹理是否仍有人使用，要另行跟踪。[Three 图层销毁](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/three/src/layer.ts#L95)释放输入绑定和渲染器，业务模型由示例自行释放。B01 关注的共享引用、过期加载和 GPU 资源回收，不能由下载缓存代替。

[三端示例入口](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/sample-projects/three-demo/src/main.ts)先加载 PixiJS 界面，再动态导入包含 Three.js 的游戏模块。Luma Brick 的首屏 FairyGUI 本身依赖 Three.js，不能据此假定整个 Three.js 可以延迟到游戏分包。判断主包体积应看构建后的实际依赖。配置细节见[微信构建](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/docs/zh/wechat-minigame.md)和[抖音构建](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/docs/zh/douyin-minigame.md)。

## 运行时观测与协作评测

[Pixifact Runtime](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/docs/zh/runtime-agent.md) 在 Web 开发期提供节点树、节点属性、业务状态、日志、输入和截图。节点树反映 Pixi UI，业务代码通过 `getState` 主动提供游戏信息。[Three 示例](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/sample-projects/three-demo/src/main.ts#L21)还注册合成截图回调，避免只截到 UI。具体实现和测试见[运行时客户端](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/pixifact/src/runtime-dev/runtimeClient.ts)与[客户端测试](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/tests/runtime-client.test.ts)。

对本地 C06 的“快速敌人”任务，可以用三类证据交叉判断完成情况。

| 证据 | 可以验证什么 |
| --- | --- |
| 配置与行为测试 | 快速敌人的移速为普通敌人的 1.5 倍，生命值为一半，普通敌人保持原值 |
| 运行状态与操作记录 | 两种敌人同时生成，在相同起点、目标与时间段内观察实际移动，排除只改了配置却没有生效 |
| 画面与版本差异 | 训练场中能同时看到两种敌人，修改范围符合任务要求，能识别是否被迫改动引擎 |

[AI 评测协议](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/internal-docs/testing/AGENT_GAME_EVAL.md)把任务分成界面表现、规则修改、完整计时机制三类。每次从同一提交的独立副本开始，只提供任务原文和仓库文档，由评测人另行复验。值得记录的指标包括通过情况、耗时、验证失败后的修复轮次、人工提示次数、最终差异和截图。该项目首轮每题只测了一次，耗时和修复轮次也未完整采集，无法据此比较开发效率。

## 场景与渲染边界

- **场景编写**　[场景编写说明](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/docs/zh/agent-scene-authoring.md)将可编辑的 `.scene`、同名 TypeScript 行为脚本和生成物分开。对 B03 最容易复用的是错误定位方式，例如资源引用无效时给出文件、条目、字段、实际值和预期类型。FGUI 仍以编辑器源工程为准。
- **渲染**　[Three 插件说明](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/docs/zh/three.md)将插件标为实验性。[版本声明](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/three/package.json)限定 Three.js r187，[图层实现](https://github.com/hxg2050/pixifact/blob/8e96ecfc956077b39ced5b0ae92168893d8894d5/packages/three/src/layer.ts#L35)要求 WebGL 2，并在 Three.js 与 PixiJS 交替绘制时重置状态。[本地绘制流程](../src/engine/render/index.ts#L39)使用同一个 Three.js 渲染器，绘制 3D 后清除深度再绘制 FGUI，保留 WebGL 1 支持。
- **工具取舍**　现有 FairyGUI-Editor、TypeScript 和 Playwright 已承担界面编辑、类型检查和浏览器交互验证。参考 Pixifact 的诊断、状态查询和用例设计，无需同时引入其编辑器、场景编译器或专用 CLI。
