# Luma Brick 协作约定

## 开始工作

- 使用简体中文回复，说明计划、进度、错误和解决办法。代码注释默认用中文。
- 先看[引擎开发计划](doc/引擎开发计划.md)中的当前任务和验收项，再查[使用指南](README.md)、相关调用方和测试。说明本次要改的模块和验证方法。
- 在仓库根目录执行命令。首次安装用 `npm ci`，脚本以 [package.json](package.json) 为准。

## 三端入口与模块边界

| 平台 | 启动入口 | 开发与构建 |
| --- | --- | --- |
| Web | [index.html](index.html) 加载 [src/platform/web/entry.ts](src/platform/web/entry.ts) | `npm run dev` 启动开发服务。`npm run build` 输出到 `dist/web/`，再用 `npm run preview` 预览 |
| 微信 | [src/platform/wechat/entry.ts](src/platform/wechat/entry.ts) | `npm run build:wechat` 后用微信开发者工具导入 `dist/wechat/` |
| 抖音 | [src/platform/douyin/entry.ts](src/platform/douyin/entry.ts) | `npm run build:douyin` 后用抖音开发者工具导入 `dist/douyin/` |

- **启动与平台**　Web 直接创建适配器，小游戏通过 [launchMiniGame](src/platform/minigame/launch.ts) 创建。三端都调用 [startGame(platform)](src/main.ts)。画布、输入、资源和生命周期通过 [Platform](src/platform/interfaces/index.ts) 提供。DOM、`window`、`wx`、`tt` 留在对应平台适配层，小游戏共用实现放在 [src/platform/minigame/](src/platform/minigame/)。
- **游戏**　立方体配色、交互和帧调度在 [demo.ts](src/game/demo.ts)，背景与界面分别在 [background.ts](src/game/background.ts) 和 [hud.ts](src/game/hud.ts)。UI 优先接收输入，按下时属于 UI 的手势拖出后也不能触发场景操作。
- **引擎**　启动入口与游戏只通过 [src/engine/index.ts](src/engine/index.ts) 引用引擎。引擎不导入游戏代码。[渲染模块](src/engine/render/index.ts)负责在同一画布上绘制 3D、清除深度，再更新并叠加 FairyGUI。变更公开接口时写明参数单位、失败行为、资源归属和清理责任。
- **构建**　小游戏打包逻辑和工程模板在 [builds/](builds/)。修改源文件或模板后重新构建，避免直接改 `dist/` 中的生成文件。

## FairyGUI

- 调整按钮外观或图集时，用 FairyGUI-Editor 打开 [UI 源工程](ui-project/FairyGUI-threejs-example.fairy)，修改 [MainMenu 源包](ui-project/assets/MainMenu/)，按[发布设置](ui-project/settings/Publish.json)重新发布。将源文件与 [public/assets/UI/](public/assets/UI/) 中变动的 `.fui` 和图集一起交付，不手改导出文件。小游戏构建自动将 `.fui` 原样输出为 `.bin`。详见[发布步骤](doc/A01兼容性验证.md#重新发布与复查)。
- 运行时使用 [libs/fairygui/](libs/fairygui/README.md) 的本地源码，与应用共用 Three.js。修改运行时时保留许可和上游来源，在该目录的 README 中记录改动原因。

## 按改动选择验证

Playwright 默认使用本机 Chrome，需支持 WebGL 1 和 2。`npm test` 需要空出 `5180`、`4180`。各测试命令会自动构建对应平台，详见[验证与排错](README.md#验证与排错)。

| 改动范围 | 验证方法 |
| --- | --- |
| 仅文档 | 对照 npm 脚本、源码和构建配置，检查命令、路径、链接与产物说明 |
| TypeScript 或构建配置 | 运行 `npm run typecheck`，再按下列范围选择测试 |
| 仅 Web、仅微信或仅抖音 | 分别选用 `npm test`、`npm run test:wechat` 或 `npm run test:douyin` |
| 小游戏共用适配、打包逻辑 | 运行 `npm run test:wechat` 和 `npm run test:douyin` |
| 公共启动、引擎、游戏、跨端接口、FairyGUI 运行时或共享资源 | 依次运行 `npm test`、`npm run test:wechat`、`npm run test:douyin` |

涉及画面、输入或音频时，在受影响的平台实测。按[真机检查](README.md#真机检查)复核点击、拖出取消和前后台恢复，记录环境、步骤和结果。浏览器模拟、开发者工具和真机的证据分开记录。

## 交付

- 说明改动、实际运行的命令和结果，单列未测项、原因和剩余风险。
- 完成计划任务后更新[开发计划](doc/引擎开发计划.md)的进度、验收勾选、开发记录和下一步。跨模块接口变更在 [doc/](doc/) 中记录原因和迁移方式。
