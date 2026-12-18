# LUMIÈRE · 把心愿，留在冬夜

一座实时生成的 WebGL 2 粒子圣诞树，现在可以**用摄像头隔空一收一放**，也能**给朋友留一封随链接抵达的星夜寄语**。

66,821 粒微光、三条灯带、36 颗玻璃彩球、星芒、极光、冰湖倒影、飘雪与生成式音景；支持触屏手势、长按绽放、四套夜色与 2× 海报导出。

**稳定访问（GitHub Pages · HTTPS）：<https://niu-1-e.github.io/lumiere-christmas-tree/>**

- 轻量版（更快加载）：<https://niu-1-e.github.io/lumiere-christmas-tree/lite/>
- 源码仓库：<https://github.com/NIU-1-E/lumiere-christmas-tree>

![LUMIÈRE 粒子圣诞树](preview.png)

<p>
  <img src="preview-mobile.png" width="300" alt="手机竖屏效果">
  <img src="preview-note.png" width="300" alt="朋友打开分享链接时自动展开的寄语">
</p>

## 给朋友的寄语

- 页面右侧（手机上在底部、提示行上方）有一张 **「给朋友的寄语」** 便笺卡：`致 远方的朋友：愿今夜的星光，替你照亮来路。`
- 点开可以修改 **朋友的称呼**、**你的署名** 与 **寄语**（最长 90 字），信纸预览实时更新，`<b>` 等字符只会原样显示，不会被当成 HTML。
- 点 **生成分享链接**，链接会自动复制，并带上 `?to=…&from=…&msg=…` 三个参数。例如：
  `https://niu-1-e.github.io/lumiere-christmas-tree/?to=阿远&from=小满&msg=愿新的一年，日日有小确幸`
- 朋友打开链接时，树聚拢完成后会**自动展开这封寄语**，署名与寄语都在信纸上；点「收起」即可继续看树。链接在手机上同样有效，手机版还会自动切到轻量入口的同一套页面。
- 寄语会同时保存在本机浏览器（`localStorage`）里，下次不带参数打开仍会显示；「恢复默认」会清掉本地寄语与 URL 参数。分享链接**不经过任何服务器**，接收方只看到 URL 里的文字，不会上传或统计。
- 之前被去掉的「写心愿 / 挂上冷杉 / 星愿珠」依旧不存在——这里只有一张寄给朋友的话笺。

## 隔空手势 · 一收一放

![张开手掌：星河散作星尘](preview-hand-open.png)

点顶部 **手势** 按钮（或按 `G`），允许摄像头后即可不接触屏幕控制冷杉：

| 手势 | 效果 |
|---|---|
| **握拳 → 收** | 枝叶、彩球与星芒向树心聚拢收紧，转暖金色，并荡开一圈光波；HUD 显示「收 · 星光入怀」 |
| **张开手掌 → 放** | 冷杉舒展、散作一片星尘；彩球随星尘漂开，同时绽放烟花；HUD 显示「放 · 星河散作星尘」 |
| **掌心左右移动** | 手掌偏离画面中心时会轻轻转动冷杉（类似触碰拖拽的方向） |
| **收 / 放之间** | 手指张合程度是连续的：半握是含苞，全开是盛放；状态机带滞回，避免在临界值反复触发 |

- 识别使用 **MediaPipe Hand Landmarker**（21 个手部关键点）。模型、WASM 与 JS 都来自本仓库，开启手势时优先从 **jsDelivr Fastly 边缘节点**加载（`fastly.jsdelivr.net/gh/NIU-1-E/lumiere-christmas-tree@main/vendor/mediapipe/`，同源 `vendor/mediapipe/` 为回退），首次约 3–10 秒；手部推理完全在**本机浏览器**完成，画面**不上传、不录制、不保存**，关闭预览、切换页面或关闭页面即释放摄像头。
- 左下角（手机在底部）会出现带关键点连线的小预览窗与状态：`等待手掌入镜…` / `握拳 · 收` / `张掌 · 放`；旁边 `LOCAL` 表示端侧推理。
- 隔空手势与触摸手势并行：没有摄像头或未授权时，触摸拖动 / 双指缩放旋转 / 长按绽放照常可用。
- 因为没有输入框，底部菜单现在直接贴底；隔空手势预览会浮在便笺上方，不挡色球与「星夜配方」。
- 摄像头需要 **HTTPS**（GitHub Pages 已满足）并在浏览器里授权；本地 `file://` 与普通 HTTP 局域网地址无法开启摄像头手势，但触摸手势不受影响。

### 参考与借鉴

交互约定参考了 GitHub 上这些手势圣诞树 / 粒子项目，并用本项目自己的 WebGL 渲染管线与本地 MediaPipe 集成实现：

- [fuguther/gesture-christmas-tree-2](https://github.com/fuguther/gesture-christmas-tree-2) — Three.js + MediaPipe Hands 的手势粒子圣诞树
- [Mzying022/christmas-tree](https://github.com/Mzying022/christmas-tree) — 握拳聚拢成树、张手散开的交互模式
- [ZQWD023/gesture-particles](https://github.com/ZQWD023/gesture-particles) — 单文件 MediaPipe HandLandmarker 手势粒子与摄像头排查
- [liutingfenga/gemini3-gesture-3d-particle-tree](https://github.com/liutingfenga/gemini3-gesture-3d-particle-tree) — 摄像头手势控制 3D 粒子树
- [google-ai-edge/mediapipe](https://github.com/google-ai-edge/mediapipe) — Hand Landmarker 与 Tasks Vision

## 其他交互

| 操作 | 反馈 |
|---|---|
| 拖拽 / 单指拖动 | 环绕冷杉、调整俯仰；松手带一小段惯性滑行 |
| 滚轮 / 双指捏合 | 拉近、拉远；镜头读数实时更新 |
| 双指旋转 | 捏合的同时绕树转动，屏幕出现实时 HUD：`双指 · 缩放 1.47× · 旋转 12°` |
| 双指轻点 | 清空惯性、缩放与角度归位，提示「双指轻点 · 镜头归位」 |
| 长按约 0.6 秒 | 蓄力星环 + HUD，蓄满自动绽放双重烟花、树身光波与震动 |
| 单指轻点 | 在指尖或树身放一朵烟花 / 光波 |
| 掠过枝桠（鼠标） | 暖息融霜，附近霜粒转成琥珀色并上浮 |
| 4 个色球 / 星夜配方 | 午夜金、极光青、绯红夜、冰晶蓝；辉光、落雪、环绕速度；自动环绕、远天极光、冰湖倒影、生成式音景 |
| 重聚星尘 | 所有光粒重新散作星云，再旋回冷杉 |
| 捕捉星夜 | 导出 2880×1800 的 2× 编辑海报 |

键盘：`G` 隔空手势、`F` 烟花、`S` 音景、`R` 重聚、`P` 海报、`1–4` 换夜色、`0` 归位、`Space` 自动环绕开关、方向键与 `+ / −` 微调镜头、`Esc` 关闭面板 / 弹窗。右上角 `?` 中有 **8 张手势图解卡**（含两张隔空手势）与摄像机本地隐私说明。

## 验证

- **浏览器实测（Edge 无头，Intel Arc / ANGLE D3D11）**：桌面 1440×900 约 57 FPS，手机 390×844 约 60 FPS。新增的 **19 项** 检查全部通过：
  - 寄语：便笺卡、对话框、实时信纸预览与 HTML 转义、生成分享 URL 并复制、刷新后自动展开朋友寄语、Esc 关闭与焦点恢复；
- 隔空手势：**假摄像头**下真实加载 MediaPipe 模型并启动（CDN 节点加载耗时 3.6 秒，模型/WASM/任务文件均 200）、预览窗与按钮状态、注入 0/1 开合值后完成 收 / 放 状态转换、枝叶与彩球着色器收放、烟花与 HUD、停止后摄像头释放与状态归零；
  - 手机版面：便笺条位于底部提示行与色球之上、无横向溢出、便笺对话框可完整滚动；轻量版 `/lite/` 同样能加载分享寄语并解析到 `../vendor/mediapipe` 启动摄像头手势；全流程零 console error。
- 之前的完整手势回归（17 项触屏手势、5 项 CDP 真实多指触摸、26 项桌面/手机集成、4 项兼容分支）仍全部通过；拍摄海报、重聚、音景与面板均未受影响。
- 说明：无头环境用假视频 + 注入的开合值验证了**模型加载、摄像头权限流程、状态机与视觉变换**；真实手指的开合阈值会因手型、距离和光线略有差异，建议在有前置摄像头的手机上实际授权体验一次。

## 渲染与文件

- 原生 WebGL 2：RGBA16F HDR → 双尺度 Bloom → ACES；不支持时退回 LDR（`?hdr=0`）。隔空手势通过新增的 `uHandOpen` 统一驱动枝叶、灯带、彩球与星芒的收放。
- 66,821 粒：55,039 针叶与霜尘、4,400 灯带、190 星尘、150 霜晶、36 彩球、3,719 雪林、1,400 雪、1,350 雪地碎晶、450 树根星环、9 暖光、78 浮尘。
- [index.html](index.html) 约为 0.60 MB（gzip ≈ 328 KB），普通打开零网络请求；[lite/index.html](lite/index.html) 约为 260 KB（gzip ≈ 70 KB），用于移动网络。摄像头手势所需的 `vendor/mediapipe/`（模型 7.5 MB + 两套 WASM + bundle）只在首次开启手势时按需加载，普通打开不会下载；优先走 jsDelivr Fastly CDN，失败时回退到仓库同源文件。
- 源码：`src/js/65-hand.js`（手部关键点 → 开合度 → 收放/转动）、`src/js/66-note.js`（寄语与分享链接）、`70-app.js`（主循环与相机）、`20-shaders.js` / `40-renderer.js`（收放变换）。
- 构建：`node tools/build.mjs`（完整）与 `node tools/build.mjs --lite`（轻量）；字体按 SIL OFL 1.1（4 个可变字体字重已去重）、MediaPipe 按 Apache-2.0，许可文本随仓库附带。

## 许可

代码与视觉为本项目原创实现；字体许可见 `assets/fonts/licenses/`；MediaPipe Tasks Vision 与随附模型/许可见 `vendor/mediapipe/LICENSE`、`NOTICE`；旧的手机局域入口二维码依赖 python-qrcode（BSD-3-Clause，`tools/_vendor/qrcode/LICENSE.txt`）。
