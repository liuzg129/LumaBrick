# Luma Brick 使用指南

Luma Brick 用 TypeScript、Three.js 和 FairyGUI 开发，同一套游戏逻辑可以构建为微信小游戏、抖音小游戏和 Web 网页。

当前版本是渲染与交互示例，可用来验证打包、扫码和触控。建议先跑通真机预览，等游戏玩法和平台必接功能完成后再提交正式审核。

## 快速开始

在包含 `package.json` 的项目根目录打开 PowerShell。项目已在 Node.js 24.19.0 和 npm 11.17.0 环境下构建通过。

```powershell
# 首次安装依赖，已有依赖时可跳过
npm ci

# 启动浏览器开发环境
npm run dev
```

打开终端打印的本地地址。点击立方体应能切换颜色，点击下方按钮应能暂停或继续旋转。按 `Ctrl+C` 停止服务。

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

| 命令 | 验证内容 |
| --- | --- |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm test` | Web 开发环境和生产预览，需空出本机端口 5180、4180 |
| `npm run test:wechat` | 重建微信工程，在浏览器中模拟微信宿主测试产物 |
| `npm run test:douyin` | 重建抖音工程，在浏览器中模拟抖音宿主测试产物 |

自动化测试默认使用本机 Chrome。小游戏模拟测试通过后，仍需用开发者工具和手机检查真实平台行为。

| 现象 | 处理方法 |
| --- | --- |
| 抖音预览提示 AppID 错误 | 检查是否填写了有效的抖音小游戏 AppID、登录账号是否有预览权限，以及环境变量是否覆盖了本地值。 |
| 改了代码，手机仍显示旧版 | 重新构建目标平台，核对工程路径，重新编译并生成预览二维码。 |
| 有立方体却没有按钮 | 检查产物里的 `assets/UI/MainMenu.bin` 和 `MainMenu_atlas0.png`。构建会自动把 FairyGUI 的 `.fui` 输出为 `.bin`，无需手工改名。 |
| 需要查看启动状态 | 在开发者工具的游戏上下文执行 `GameGlobal.readGameState()`。微信控制台需从 `top` 切到 `gameContext`。真机调试时在启动参数中加 `inspect=1`。 |
| 手机没有连接调试器 | 在预览启动参数中填 `inspect=device`，界面加载后会弹出一次设备和渲染信息。 |

更多项目背景见[引擎开发计划](doc/引擎开发计划.md)。一键发布批处理和自动上传尚未实现，当前使用上面的 npm 命令和开发者工具完成发布。
