# 影片、手势与相框 Implementation Plan

> **For Claude:** 按 TDD 逐项执行；只做本地实现，不提交、不推送、不部署，不恢复既有删除或覆盖用户运行文档。

**Goal:** 完成五种风格影片、可靠的手势点击与旋转、五款新相框，并让短时长导出实际包含照片。

**Architecture:** 沿用统一逻辑时钟；新建可独立测试的影片导演状态、导出时长规划、手势交互解析器。Three.js 场景只负责消费这些状态；照片裁切、开图阴影保护及资源恢复契约保持不变。

**Tech Stack:** React 19、Three.js、Vite、node:test、Playwright CLI。

---

## 设计锁定

- 影片：温柔慢镜（烛光缓推与暖尘）、经典环绕（连续环树与轨道灯）、产品橱窗（克制定镜与双侧掠光）、动感快切（停住—快速切换—停住，定时粒子脉冲）、星河梦境（缓升漂移与暖白星群）。每种有进场、主体照片、退场，镜头由时间直接采样，暂停和 seek 不依赖历史帧。
- 手势：指向只吸附与高亮；捏合触发一次点击并允许近边容差；张掌横移旋转；握拳停住；短暂丢手不触发动作。保留原 pinch 双阈值。操作反馈出现在光标与摄像头下方。
- 相框：保留旧存储键，显示名更新为香槟细金、冰透悬浮、胡桃木、奶油拍立得、雾银画廊。用窄金属压边、透明边缘、木纹、下留白纸边和银色切角区分结构；不使用统一厚重双重描边。
- 色彩：松针绿 #153c31、香槟金 #cfac72、浆果红 #9c3948、纸白 #f5f0e4、冰银 #c9d4d7、胡桃木 #644330。正文沿用站内中文字体，细节标签沿用 serif；相框预览以图像为主，不堆英文装饰文字。
- 设置面板五款相框用可点击小样呈现，2 列网格，文字左对齐。页面和已有布局不重做。
- 参考边界：小红书直搜未登录，公开搜索索引仅提供拍贴、纸边、木制实体礼物等方向；不下载、不复制第三方素材。
- 导出：保留用户选定的实际秒数；录制专用时间线把片头、环绕与有限数量的完整照片周期纳入时长，不把全部照片挤成闪烁；较长相册显示本片覆盖张数。静态画面导出不改变时长或设置。

## Task 1：导出时长回归

1. 以真实 timeline 证明默认极光 10 秒全程未到照片展示；新增导出规划测试，覆盖 5/10/15/30 秒、所有 pace、空相册与禁用照片。
2. 实现 `src/film-export.js`：返回实际 duration、录制用 options、预计照片周期数；片头至多占时长约 36%，首个照片必须留足完整进出周期。
3. 将录制 options 接入 `startExport`，取消/结束仍恢复旧 options、clock、暂停和尺寸；UI 提示短片覆盖数量。
4. 运行 export lifecycle、timeline、export contract；真实浏览器静音录制并抽帧核对。

## Task 2：五种影片

1. 新增 `tools/film-direction.test.mjs`，覆盖五种签名、周期边界、确定性、构图范围与 reduced-motion。
2. 新增 `src/film-direction.js`，用 keyframe 曲线直接采样相机、粒子脉冲、漂浮与灯光节奏。
3. 接入 scene 与 tree；新增摄像机前的轻量粒子层，不覆盖照片，不引入计时器或无种子随机。
4. 扩展真实 tick 的暂停/seek 测试，保留 Aurora 原样。

## Task 3：手势

1. 手势核心与 tracker 单独测试先红后绿。
2. Gallery 提供可见照片目标与按 ID 点击；scene 消费解析器旋转相机环树，避免与鼠标/导演竞争。
3. 更新光标吸附、旋转/暂停反馈、指南；鼠标轻点容差区分 touch，pointercancel 不能点击。
4. 测试近边点击、连捏、丢手、不同宽高和旋转首帧锚定；真实摄像头未测不得声称通过。

## Task 4：相框

1. 测试五款几何和材质差异、稳定裁切、开图阴影、dispose；原边界与照片不重叠测试继续成立。
2. 抽出 `src/photo-frames.js` 统一配置及几何，保留旧样式 ID。gallery 中适配，旧 storage 不丢失。
3. Settings 增加相框视觉小样；不增加外部字体/图像请求。
4. 桌面与 390px 截图逐款检查，并跑整个相册几何测试。

## 最终验收

`node --test tools/*.test.mjs`；`node tools/check-film-choreography.mjs`；`node tools/check-film-timeline-wiring.mjs`；`node tools/check-export-contract.mjs`；`node tools/check-photo-crop.mjs`；`node tools/check-owner-fixes.mjs`；`npm run build`。驱动已有 5183 服务，不重复启动。检查 git diff，不触碰既有测量文件删除、render-service 或 README。
