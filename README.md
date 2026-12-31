# Luma Brick 使用指南

Luma Brick 用 TypeScript、Three.js 和 FairyGUI 开发，同一套游戏逻辑可以构建为微信小游戏、抖音小游戏和 Web 网页。

当前版本是渲染与交互示例，可用来验证打包、扫码和触控。建议先跑通真机预览，等游戏玩法和平台必接功能完成后再提交正式审核。

[快速开始](#快速开始) · [三端启动路径](#三端启动路径) · [目录导航](#目录导航) · [构建与发布](#构建与发布) · [验证与排错](#验证与排错) · [协作约定](AGENTS.md)

## 快速开始

在包含 `package.json` 的项目根目录打开 PowerShell。项目已在 Node.js 24.19.0 和 npm 11.17.0 环境下构建通过。

```powershell
# 首次安装依赖，已有依赖时可跳过
npm ci

# 启动浏览器开发环境
npm run dev
```

打开终端打印的本地地址。点击立方体应能切换颜色，点击下方按钮应能暂停或继续旋转。按 `Ctrl+C` 停止服务。

## 三端启动路径

| 平台 | 本地运行 | 源码入口 |
| --- | --- | --- |
| Web / H5 | 执行 `npm run dev`，用浏览器打开终端打印的地址 | [index.html](index.html) 加载 [Web 入口](src/platform/web/entry.ts)，调用 `createWebPlatform` |
| 微信小游戏 | 执行 `npm run build:wechat`，用[微信开发者工具](#微信小游戏)导入 `dist/wechat/` | [微信入口](src/platform/wechat/entry.ts) 将 `wx` 和 `createWechatPlatform` 传给 `launchMiniGame` |
| 抖音小游戏 | 执行 `npm run build:douyin`，用[抖音开发者工具](#抖音小游戏)导入 `dist/douyin/` | [抖音入口](src/platform/douyin/entry.ts) 将 `tt` 和 `createDouyinPlatform` 传给 `launchMiniGame` |

Web 入口直接启动游戏。两个小游戏从各自产物中的 `game.js` 启动，经过[共用启动函数](src/platform/minigame/launch.ts)创建适配器。三端最终都调用 [startGame(platform)](src/main.ts)，由它创建渲染器并启动 [startDemo](src/game/demo.ts)。

## 目录导航

| 想修改的内容 | 从哪里开始 |
| --- | --- |
| 立方体配色、灯光、点击与暂停 | [src/game/demo.ts](src/game/demo.ts) 中的 `palette`、场景和交互逻辑。背景见 [background.ts](src/game/background.ts)，提示文字和按钮布局见 [hud.ts](src/game/hud.ts) |
| 3D 与界面绘制顺序 | [src/engine/render/index.ts](src/engine/render/index.ts) 在同一画布上绘制 3D、清除深度、更新并叠加 FairyGUI。调用方通过 [src/engine/index.ts](src/engine/index.ts) 使用 `createRenderer` 和 `Renderer` |
| 屏幕尺寸、输入、资源读取和前后台事件 | 先看 [Platform 接口](src/platform/interfaces/index.ts)。浏览器逻辑在 [web/](src/platform/web/)，小游戏共用逻辑在 [minigame/](src/platform/minigame/)，两端差异分别在 [wechat/](src/platform/wechat/) 和 [douyin/](src/platform/douyin/) |
| FairyGUI 运行时 | [libs/fairygui/](libs/fairygui/README.md) 记录本地源码来源、宿主接口和修改原因 |
| 构建配置 | [Web 配置](vite.config.mts)、[微信配置](vite.wechat.config.mts)、[抖音配置](vite.douyin.config.mts)。小游戏共用[打包脚本](builds/minigame.mts)，工程模板在 [builds/](builds/) |
| 回归用例和验收记录 | [Web 兼容性](tests/compatibility.spec.ts)、[FairyGUI 开发环境](tests/fgui.dev.spec.ts)、[小游戏模拟宿主](tests/minigame/) 和 [A01 三端实测记录](doc/A01兼容性验证.md#三端汇总) |

### 修改按钮外观

直接运行示例可使用仓库中已发布的 UI 包。需要改图标或按钮样式时，用 FairyGUI-Editor（已验证 `2022.1.0p1`）打开[源工程](ui-project/FairyGUI-threejs-example.fairy)，编辑 [MainMenu](ui-project/assets/MainMenu/)，按[发布设置](ui-project/settings/Publish.json)重新发布到 [public/assets/UI/](public/assets/UI/)。将源文件和更新后的 `MainMenu.fui`、图集一起纳入版本管理。Web 保留 `.fui`，小游戏构建时将同一份内容输出为 `.bin`。详见[重新发布与复查](doc/A01兼容性验证.md#重新发布与复查)。

## 构建与发布

按目标平台选择一行。构建命令会先检查类型，再生成本地文件。上传和提审需要在对应平台操作。

| 目标 | 构建命令 | 输出目录 | 下一步 |
| --- | --- | --- | --- |
| 微信小游戏 | `npm run build:wechat` | `dist/wechat/` | [导入微信开发者工具](#微信小游戏) |
| 抖音小游戏 | `npm run build:douyin` | `dist/douyin/` | [导入抖音开发者工具](#抖音小游戏) |
| Web / H5 | `npm run build` | `dist/web/` | [本地预览或部署](#网页发布) |

修改源码或资源后，重新构建目标平台，再到开发者工具中编译、预览。导入小游戏时，选中直接包含 `game.js`、`game.json` 和 `project.config.json` 的目录。不要选仓库根目录或整个 `dist/`。

### 配置小游戏 AppID

微信和抖音各用自己的小游戏 AppID。首次导入可以在开发者工具里填写，也可以将下面的示例值替换为实际 AppID 后，执行对应平台的两行命令。

```powershell
# 微信
$env:WECHAT_APPID = '替换为微信小游戏 AppID'
npm run build:wechat

# 抖音
$env:DOUYIN_APPID = '替换为抖音小游戏 AppID'
npm run build:douyin
```

[构建脚本](builds/minigame.mts)按以下顺序选择 AppID。

1. 当前终端中的非空环境变量 `WECHAT_APPID` 或 `DOUYIN_APPID`。
2. 对应输出目录中同名小游戏工程已保存的 AppID。重建时也会保留该工程的 `project.private.config.json`。
3. 仓库模板的默认值。微信为 `touristappid`，抖音为空。

切换账号时，用新 AppID 重新构建，并在开发者工具中核对。关闭终端只会清除本次设置的环境变量，已写入输出目录的 AppID 仍会保留。清空输出目录后需要重新配置。团队共享设置改在[微信模板](builds/wechat/)或[抖音模板](builds/douyin/)中，避免重建时丢失。

### 微信小游戏

1. 在[微信公众平台](https://mp.weixin.qq.com/)注册或选择游戏类目账号，确认自己有对应的开发和上传权限。正式上传前把测试号换成目标小游戏的 AppID。
2. 执行 `npm run build:wechat`，在微信开发者工具中按「小游戏」导入 `dist/wechat/`，核对 AppID，选择普通编译。
3. 点击「预览」，用微信扫码，完成[真机检查](#真机检查)。如果只想自己验证，到这一步即可。
4. 需要其他人体验时，点击「上传」，填写版本号和更新说明。在公众平台的「版本管理」中找到开发版本，选为体验版并添加体验成员。
5. 准备公开上线时，按后台要求完善游戏名称、图标、简介、玩法说明、截图、隐私说明、资质及备案信息。在「版本管理」中选择对应版本提交审核，审核通过且满足上线条件后点击「发布」。

具体菜单和所需材料以账号后台为准。可参考[微信小游戏上线流程（腾讯云开发者社区）](https://developer.cloud.tencent.com/article/2523834?policyId=1003)。

### 抖音小游戏

1. 在[抖音开放平台](https://developer.open-douyin.com/)创建或选择普通小游戏，取得 AppID，按[创建与信息完善指引](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/improve-information)准备基础信息和资质。
2. 执行 `npm run build:douyin`，在抖音开发者工具中导入 `dist/douyin/`，选择普通小游戏、竖屏，核对 AppID。
3. 编译后点击「预览」，用抖音扫码，完成[真机检查](#真机检查)。需要保留测试版本时，按[开发指南](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/develop)点击「上传」，在后台「版本管理」中扫码复测。
4. 提审前核对[必接能力](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/essential-skills)。所有小游戏都要接入侧边栏复访，当前示例尚未接入。内购游戏还需接入客服，允许用户自定义输入时需处理敏感词。
5. 选中测试通过的版本，按[版本提审指引](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/examineguide)准备三张游戏内截图并提交审核。按后台提示跟进[小游戏备案](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/game-filing-application-works)和 [ICP 核准](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/icp/icp-filings)。审核通过且满足上线条件后，在版本管理中[发布小游戏](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/guide/minigame/release)。

### 网页发布

执行 `npm run build`，再执行 `npm run preview`，打开终端打印的地址检查生产版本。对外发布时，将 `dist/web/` 内的全部文件部署到静态站点根目录，保留 `assets/` 的目录结构。

## 真机检查

微信和抖音都建议分别用 Android 和 iPhone 扫码检查。已有[兼容性验证记录](doc/A01兼容性验证.md#三端汇总)覆盖安卓真机 WebGL 2，iOS 和安卓真机 WebGL 1 仍待验证。

- [ ] 冷启动后能看到立方体、中文和按钮，界面没有被刘海或右上角胶囊遮挡。
- [ ] 点击立方体能变色，暂停后仍可变色，点击继续后恢复旋转。
- [ ] 按住按钮拖到立方体再松手，既不暂停也不变色。
- [ ] 暂停后切到后台再返回，仍保持暂停。反复切换前后台后，旋转速度正常。
- [ ] 上传前核对目标 AppID、版本号和更新说明，移除预览时添加的诊断参数。

## 验证与排错

在项目根目录安装依赖后，按改动范围选择下表中的[脚本](package.json)。三套 Playwright 测试默认使用本机 Chrome，需支持 WebGL 1 和 WebGL 2。若使用其他已安装的兼容浏览器，可在 PowerShell 中设置 `$env:BROWSER_CHANNEL`。运行 Web 测试前请空出本机端口 `5180` 和 `4180`，测试会自行启动和关闭服务。

| 命令 | 验证内容 | 产物或测试结果目录 |
| --- | --- | --- |
| `npm run typecheck` | 检查本地 FairyGUI、应用、测试和构建配置的 TypeScript 类型 | `.local/types/` |
| `npm test` | 启动开发服务，执行 `npm run build` 并启动生产预览。两种环境都跑兼容性用例，`*.dev.spec.ts` 仅在开发环境运行 | `dist/web/`、`test-results/` |
| `npm run test:wechat` | 先执行 `npm run build:wechat`，再用浏览器模拟微信宿主加载产物 | `dist/wechat/`、`.local/wechat-results/` |
| `npm run test:douyin` | 先执行 `npm run build:douyin`，再用浏览器模拟抖音宿主加载产物 | `dist/douyin/`、`.local/douyin-results/` |

修改三端共用逻辑时，依次运行上表四条命令。小游戏模拟测试无需登录开发者工具或扫码。涉及画面、输入等平台表现时，另按[真机检查](#真机检查)在受影响的平台上复测。

| 现象 | 处理方法 |
| --- | --- |
| 抖音预览提示 AppID 错误 | 检查是否填写了有效的抖音小游戏 AppID、登录账号是否有预览权限，以及环境变量是否覆盖了本地值。 |
| 改了代码，手机仍显示旧版 | 重新构建目标平台，核对工程路径，重新编译并生成预览二维码。 |
| 有立方体却没有按钮 | 检查产物的 `assets/UI/` 下是否同时有描述文件和 `MainMenu_atlas0.png`。Web 使用 `MainMenu.fui`，小游戏使用 `MainMenu.bin`。 |
| 需要查看 Web 状态 | 在页面地址末尾加 `?inspect`，加载成功后在浏览器控制台执行 `window.readGameState()`。 |
| 需要查看小游戏启动状态 | 在开发者工具的游戏上下文执行 `GameGlobal.readGameState()`。微信控制台需从 `top` 切到 `gameContext`。真机调试时在启动参数中加 `inspect=1`。 |
| 手机没有连接调试器 | 在预览启动参数中填 `inspect=device`，界面加载后会弹出一次设备和渲染信息。 |

更多项目背景见[引擎开发计划](doc/引擎开发计划.md)。一键发布批处理和自动上传尚未实现，当前使用上面的 npm 命令和开发者工具完成发布。
