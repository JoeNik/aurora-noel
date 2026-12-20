# 相册交互、影片场景与导出 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use `test-driven-development` for each behavior. Execute tasks sequentially in the existing worktree. Do not commit, push, deploy, reset, clean, or overwrite unrelated local work.

**Goal:** 改善照片手势缩放与粒子控制，制作五种可辨识的氛围影片场景和按照片顺序单张循环动画，增强五款相框辨识度，并提供本机 MP4 转换。

**Architecture:** 手势状态、照片循环时间线、影片场景均使用可测试的确定性逻辑模块；Three.js scene 消费同一导演时钟并渲染。导出复用现有 `createExportSession` 状态恢复合同，在本地转换阶段增加 FFmpeg WASM adapter。相框沿用现有 Gallery geometry、照片窗口与旧 style IDs，只调整照片窗外装饰。

**Tech Stack:** React 19、Three.js 0.181、Vite 6、Node `node:test`、MediaRecorder、FFmpeg WASM、Playwright CLI。

---

## 固定约束

- 先以 `git status --short` 和相关文件现状为准；不重置、清理、覆盖用户已有更改或删除，不触碰本地相册数据。
- 复用已运行的 `http://127.0.0.1:5183/`，不启动重复服务；静音验收。
- 每个新行为先写测试，运行确认按预期失败，再改最小实现并验证；保留既有导演、手势、照片裁切/阴影/命中和导出生命周期合同。
- 不提交、不推送、不部署。
- MP4 fallback 必须在浏览器本机完成：FFmpeg core JS/WASM/worker 以同源构建资产随站点发布，视频不上传，不使用 CDN/远程转码。先核实具体版本、许可、Vite worker/asset 接入和包体积，再安装依赖；核验无法离线运行则停止 MP4 实现并报告事实，不伪造格式。

## Task 1：开图后的捏合缩放

**Files:** `src/hand-gesture.js`、`src/hand-interaction.js`、`src/gallery.js`、`src/scene.js`、`tools/hand-gesture.test.mjs`、`tools/hand-interaction.test.mjs`，必要时新增 `tools/photo-zoom.test.mjs`。

1. 在 `tools/hand-gesture.test.mjs` 增加失败断言：21 点输入下 tracker 输出以 palm size 归一化的 pinch gap；非 pinch、无追踪时不提供可用缩放 delta；原 pinch hysteresis 不变。
2. 运行 `node --test --test-reporter=spec tools/hand-gesture.test.mjs`，确认只有新断言因缺少 gap 行为失败。
3. 在 `tools/hand-interaction.test.mjs` 写失败测试：未开图 pinch 仍只发一次 open click；照片打开后 pinch 第一个 sample 只锚定；gap 拉大放大、合拢缩小；松开停留在现倍率；tracked loss/关闭照片清锚点；张掌上下滑动仍只切照片。
4. 运行 `node --test --test-reporter=spec tools/hand-interaction.test.mjs`，确认新 zoom assertions 因 zoom state 缺失而失败。
5. 最小实现 opened-photo pinch zoom state，以首帧 gap 锚定，倍率按 gap 比例平滑并限制在 1–3.5；放大时更新 Gallery opened card scale target，保持照片边界在视口内。取消捏合停止缩放，追踪丢失、照片切换、director 进出清锚点；不可改 photo crop data。
6. 运行 `node --test --test-reporter=spec tools/hand-gesture.test.mjs tools/hand-interaction.test.mjs tools/gallery-film.test.mjs tools/gallery-interaction.test.mjs`，所有相关测试通过。

## Task 2：点击不散粒子，新增明确的粒子控制

**Files:** `src/scene.js`、`src/main.jsx`、`src/styles.css`，必要时新增 `src/burst-control.js` 和对应 node tests。

1. 写失败测试：普通 pointer tap/drag、未开图 pinch-open 不触发 burst；held control=true 才令鼠标粒子散开；pointerup、pointercancel、blur、lostpointercapture、离开按钮都复位； tracked open-hand 散开，fist 或 tracking loss 收起。
2. 运行 `node --test --test-reporter=spec tools/hand-integration.test.mjs tools/burst-control.test.mjs`（若新增）确认 RED，并以现有 `scene.js` pointerdown 将 `mouse.pinch=true`、`handBurstActive` 同时接纳 pinch/open 为根因证据。
3. 从 canvas pointer tap/drag 路径移除粒子 burst 输入；照片 click / drag / camera orbit 保持原义。把 burst reducer 的用户输入限制为独立按住按钮或 tracked open-hand，握拳/丢手回到 0；导演自己的粒子动效隔离保留。
4. 增加有键盘 focus、`aria-pressed`、 pointer capture 的“按住绽放”控件；按钮事件 stop propagation，释放和取消全部收粒子。更新 footer/help 的交互文案，不改其他菜单逻辑。
5. 运行 focused hand tests 和 `node tools/check-owner-fixes.mjs`；Playwright 确认照片点击开图不散粒子、保持按钮才散、释放收回、张掌散/握拳收。

## Task 3：电影照片顺序、单张展示、循环及可重复随机入场

**Files:** `src/film-timeline.js`、`src/film-aurora.js`、`src/film-choreography.js`、`src/film-direction.js`、`src/gallery.js`、`src/scene.js`、`tools/film-timeline.test.mjs`、`tools/film-choreography.test.mjs`、`tools/film-direction.test.mjs`、`tools/film-export.test.mjs`，必要时新增 `tools/film-photo-sequence.test.mjs`。

1. 在 timeline 测试为可选 `photoCount=N` 添加 RED：照片 index 为 0..N-1 后循环到 0，cycle 递增；可见集合长度只可为 0 或 1；照片关闭、空相册、开场/极光环绕阶段无可见 photo ID；固定输入 seed/入场变体在相同 clock 可重现，跨循环 seed 改变。
2. 运行 `node --test --test-reporter=spec tools/film-timeline.test.mjs`，确认现实现 index 永增并无 visible ID/seed。
3. 扩展 `filmTimeline(clock,{photoCount})`，返回 rawPhotoIndex、循环 photoIndex、photoCycle、visiblePhotoIndex/visiblePhotoIndices、entranceSeed、entranceRoll。未提供 photoCount 时维持旧 raw-index 合同；保留 photosVisible 的旧调用语义，检查已有 caller 并同步必要 options。
4. 为单张 pose 写 RED：五种入场动作（缓升、侧滑、轻旋、雪落承接、柔和弹出）从同一 absolute phase/cycle/index/seed 确定；起始点是原位，结束返回原位；暂停、seek、导出相同 clock 得到相同 pose。
5. 通过 hash/PRNG 从 `(style,photoCycle,photoIndex)` 选择动作，不随 frame 更新。scene 传入相册数量和唯一 ID/phase/variant；Gallery 每时刻仅给这一张赋予非零 opacity，停留后离场回位再展示下一张；移除正在让多张照片同时出现的 companion 显示路径。保留极光造树开场和环绕，照片只在 opening 结束后进单张队列；循环展示所有相册照片。
6. 运行 `node --test --test-reporter=spec tools/film-timeline.test.mjs tools/film-choreography.test.mjs tools/film-direction.test.mjs tools/film-export.test.mjs tools/gallery-film.test.mjs`；真实页面走两轮，检查任一帧只有一张显示，pause/seek 同时刻可重现。

## Task 4：五种氛围影片的场景视觉差异

**Files:** `src/film-direction.js`、新增 `src/film-atmosphere.js` 或 `src/film-stage-effects.js`、`src/scene.js`、`tools/film-direction.test.mjs`、`tools/check-film-direction-wiring.mjs`、`tools/aurora-scene.test.mjs`。

1. 为五种 scene descriptor 写 RED：每风格有独立 signature、色彩/空间/动势字段；不同时间画面参数变化；相同 clock 完全相同；reduced-motion 固定；暂停与 seek 仅由 shared clock 决定；极光造树专属开场保持不变。
2. 运行 `node --test --test-reporter=spec tools/film-direction.test.mjs`，确认 scene descriptor 缺失。
3. 在 `filmDirection()` 返回确定性 scene descriptor：温柔慢镜烛光尘埃、经典环绕轨道灯点、产品橱窗侧掠光/台座轮廓、动感快切节奏闪光、星河梦境暖白星群。无帧随机、独立 timer 或真实图片。
4. 增加 wiring contract，RED 后新增轻量复用的 Points/line/plane 元件和材质，消费 scene descriptor；投影避开照片/主体/title/controls；Aurora 模式不显示通用环境。`dispose()` 完整释放几何和材质。
5. 运行 `node --test --test-reporter=spec tools/film-direction.test.mjs tools/aurora-scene.test.mjs && node tools/check-film-direction-wiring.mjs`；在 5183 桌面/手机查看五场景，seek 与录制同 clock 对照截图。

## Task 5：相框装饰尺寸、颜色与材质

**Files:** `src/gallery.js`、`src/main.jsx`、`src/styles.css`、`tools/gallery-film.test.mjs`、`tools/photo-frames-ui.test.mjs`。

1. 增加相框 RED tests：松针和红金角饰 footprint/边框宽度相对照片短边加大；拍立得哑光色值亮度低于原纯白且仍读得清；彩墨由较少宽笔触构成并覆盖原面积特征；冰透有独特切面/折射棱；picker 与真实颜色语言一致；装饰任意三角不得进入照片开口。
2. 运行 `node --test --test-reporter=spec tools/gallery-film.test.mjs tools/photo-frames-ui.test.mjs`，确认新视觉断言因原 geometry/material 未满足而失败。
3. 最小调整五款 palette 与 `frameOrnaments`：放大松针、浆果、铃铛、雪花与星点；奶油拍立得换较低亮度的哑光暖灰米；彩墨做 2–3 块宽而不规则的色片及少量飞点；冰透加入角落切面晶体、双折射棱。外扩只增长框外，不改窗口和照片裁切；更新 picker SVG/CSS。
4. 运行 `node --test --test-reporter=spec tools/gallery-film.test.mjs tools/photo-frames-ui.test.mjs tools/gallery-interaction.test.mjs`；桌面/手机树卡与开图截图逐款验收，旧资源 disposal 契约必须通过。

## Task 6：MP4 原生录制与本机 WebM→MP4

**Files:** `src/main.jsx`、必要时 `src/export-session.js`、新增 `src/mp4-transcode.js`、新增 `tools/mp4-transcode.test.mjs`、依赖 manifest/lockfile（核验后再决定）。

1. 检查项目 lockfile/package manager、Vite asset 路径、当前 CSP、所选 FFmpeg WASM 版本的许可/包体/同源 Worker+WASM 发布方式。调查阶段不加载或运行外部下载脚本；选一个支持本地构建资产并可离线转换的具体版本。
2. 先写 RED 测试：MediaRecorder 支持 MP4 时直录；否则 WebM→本机 adapter；输出 MIME 与扩展名对应；FFmpeg 失败时 WebM fallback 只能显式下载且不能伪造 `.mp4`；取消/失败/成功均清 virtual FS、terminate worker 并恢复 renderer/director/settings。
3. 运行 `node --test --test-reporter=spec tools/mp4-transcode.test.mjs tools/export-lifecycle.test.mjs` 确认缺失行为失败。
4. 若依赖同源离线方案符合设计，再安装 exact-version FFmpeg WASM，保留依赖 license；`src/mp4-transcode.js` 用 Vite 同源资产加载 core JS/WASM/worker，封装 `load/transcode(blob,{signal,onProgress})/dispose`。不得用 CDN 或上传 API。
5. 接入已有 `createExportSession`：MP4 默认；支持原生则直写；不支持时录 WebM 后本地转换；展示录制/转换进度，转换可取消，失败提供原格式 WebM 的明确保存动作。清理 adapter、转码输入输出文件和 stream，restore 原 camera、settings、director 状态。
6. 运行 focused export tests/build，现有浏览器实际导出片段检查 `video/mp4` MIME、`ftyp` header 和视频轨/时长；Network 面板无视频上传请求；取消后可以重新导出。若依赖无法在本机浏览器离线使用，停下并汇报具体阻断条件。

## Task 7：完整验收

1. 使用现存 5183 服务、静音、保留原照片/设置，真实测试开图缩放、单击开图不散粒子、hold burst、张掌/握拳、六风格影片、逐张循环/重随机入场、五款相框和 MP4/WebM 路径。
2. 在 1280×720 与 390×844 截图写入已有 `output/playwright/`，不新建顶层目录。
3. 运行相关合同脚本、全部 `node --test --test-reporter=spec tools/*.test.mjs`、`npm run build` 与 `git diff --check`；新失败逐项诊断，不删/跳过测试掩盖。
4. 最后检查 `git status --short` 和 diff，准确列明所有本轮文件与既存用户更改边界；不提交、不推送、不部署，不清理或恢复其他工作。
