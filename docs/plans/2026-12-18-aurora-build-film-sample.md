# 极光造树氛围影片样片实施计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 在现有导演影片中新增一个可暂停、seek、导出的完整「极光造树」样片：树从下向上生成，右侧代码面板同步运行，镜头环绕、粒子铺满漂浮，照片逐张弹出展示并弹回原位。

**Architecture:** 用确定性的纯时间模型派生建树进度、代码步骤、轨道相机和粒子绽放；接入现有 directorClock。只给新风格使用树体增长 shader、单张照片弹簧姿态和代码屏，保留原有五种风格行为。代码屏同时以 DOM 展示并以 CanvasTexture 合成进 Three.js 视频画面。

**Tech Stack:** React 19、Three.js 0.181.2、CSS、Node `node:test`、Playwright CLI、现有 Vite。

---

## 已锁定的交付约束

- 只实现并预览一个效果；不把现有照片轮播包装成新效果。
- 时间全部取自现有影片逻辑时钟，暂停/seek/导出可重复定位；随机表现使用固定种子。
- 每个照片节拍只出现一张，进入有弹性，停留后沿反向轨迹回到原位。
- 右侧运行代码要同时出现在实时预览与录制文件中。
- 本轮仅在现有工作区修改；不提交、推送、部署，不碰已有测量文件删除、`tools/render-service.sh`、本地运行 README。
- 浏览器播放/导出时强制静音。

## Task 1：新增确定性「极光造树」时间模型

**Files:**
- Create: `src/film-aurora.js`
- Create: `tools/film-aurora.test.mjs`

**Step 1:** 先写测试覆盖 0→1 单调建树进度、每场景一次粒子绽放、环绕相机随逻辑时间变化、开场代码行逐步推进、暂停/相同 seek 输入得到相同状态。

**Step 2:** `node --test tools/film-aurora.test.mjs` 确认按缺少 `auroraFilmState` 失败。

**Step 3:** 实现无 DOM/Three.js 依赖的 `auroraFilmState(clock, sceneSeconds)`；返回 `buildProgress`、`scenePhase`、`bloom`、`orbitAngle`、`codeStep`。开场使用共享 4.2 秒片头长度，输出均为有界确定值。

**Step 4:** 重跑单测，确认通过；重复调用同一输入，返回值完全一致。

## Task 2：树体逐层生成和粒子大范围绽放

**Files:**
- Modify: `src/tree.js`
- Modify: `src/scene.js`
- Modify: `tools/film-pause.test.mjs`
- Modify: `tools/check-film-timeline-wiring.mjs`（仅当绑定检查确实需要覆盖新时钟）

**Step 1:** 扩展场景回归测试，断言导演时间驱动 `tree.film` 的 growth，并且 pause 后每帧增长/粒子状态不变化。

**Step 2:** 运行对应测试确认新契约失败。

**Step 3:** 把 growth uniform 接入树枝、针叶、灯串粒子与实例装饰；树干从树根向上伸展，星顶在生成收尾亮起。增加独立 `filmBloom` uniform，只把装饰粒子推向预生成的外扩目标，不用现有 `spread` 拆散树冠。

**Step 4:** 由 `auroraFilmState` 驱动增长/绽放，增加只对「极光造树」启用的确定性镜头轨道；保留普通导演样式的相机、树体与粒子路径。

**Step 5:** 运行 `node --test tools/film-aurora.test.mjs tools/film-pause.test.mjs tools/starlace.test.mjs`。

## Task 3：专属照片单张弹出与回位

**Files:**
- Modify: `src/film-choreography.js`
- Modify: `src/gallery.js`
- Modify: `tools/film-choreography.test.mjs`

**Step 1:** 新增姿态测试：极光风格在任意相册数量下 `count=1`，每个 photoIndex 只选一个 ID，入场/退场复用同一 home 到展示点路径，弹簧放大/偏移有界且帧框不出视口。

**Step 2:** 运行测试确认新增风格和姿态缺失导致失败。

**Step 3:** 在 `filmPose` 增加专属画面槽位和低阻尼回弹；不改现有 `styles` 的布局选择与节拍。照片索引仍由共享逻辑时间和 `photoSeconds` 驱动。

**Step 4:** 运行 `node --test tools/film-choreography.test.mjs`，并运行 `node tools/check-film-choreography.mjs`。

## Task 4：树上生长代码屏 Canvas 与实时 DOM 镜像

**Files:**
- Create: `src/film-code-panel.js`
- Create: `tools/film-code-panel.test.mjs`
- Modify: `src/scene.js`
- Modify: `src/main.jsx`
- Modify: `src/styles.css`

**Step 1:** 写测试验证 Canvas2D 绘制内容随建树/巡游代码阶段切换，代码行数和进度界限明确；在 app/scene 源码契约中确认面板仅在新 style 显示。

**Step 2:** 运行测试确认面板模块/绑定尚不存在而失败。

**Step 3:** 用固定尺寸 CanvasTexture 画代码窗口、逐行语法高亮、运行进度；将面板作为相机 layer-2 元素放在右侧，以共享 directorClock 更新，使 MediaRecorder 同时捕获。CSS/DOM镜像放在 Three.js canvas overlay 容器内部，并使用三个内容阶段的小型固定行数展示，避免额外重复的代码窗口；宽屏贴右、手机缩为窄边栏且避开影片标题和控制条。

**Step 4:** 默认预览入口选中「极光造树」，音乐复选框保持关闭的验收配置；不改变其他风格的显式选择行为。

**Step 5:** 运行代码面板测试、影片暂停测试、导出合同测试、构建。

## Task 5：本地完整播放验收

**Files:**
- 使用现有源码和 `output/playwright/` 截图路径；不添加用户照片，不改历史测量文件。

**Step 1:** 在专用本地端口启动 Vite，由 Playwright 强制 `HTMLMediaElement` 静音，冷启动应用并选择「极光造树」。

**Step 2:** 观测开场 0、1.5、3.8、4.2 秒：树从根部逐层生成，代码步骤跟随生长，星顶在最后点亮。

**Step 3:** 观测内容段 2–3 个完整照片节拍：树绕行、粒子形成大范围漂浮、仅一张照片弹入、停留后弹回其原位；在桌面/390px 手机记录截图和元素边界。

**Step 4:** 使用 5 秒、1080p、30 fps、静音录制一次，确认面板进入文件、画布/影片状态恢复、Vite 服务在文件落地后仍存活；以 ffprobe 帧时间戳报告实际有效 fps，不把目标 fps 当作实测 fps。

**Step 5:** 最后运行：

```powershell
node --test tools/*.test.mjs
node tools/check-film-choreography.mjs
node tools/check-photo-crop.mjs
node tools/check-owner-fixes.mjs
node tools/check-film-timeline-wiring.mjs
node tools/check-export-contract.mjs
git diff --check
npm run build
```

通过后在本地浏览器留下「极光造树」影片作为可直接查看样片；不提交、推送、部署。
