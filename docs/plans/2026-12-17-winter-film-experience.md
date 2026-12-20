# Aurora Noël 冬夜电影体验 Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 把 Aurora Noël 改造成以实时圣诞树为主角、照片交互可靠、影片编排有完整镜头节奏的冬夜圣诞体验，并保持多文件线上部署。

**Architecture:** 保留 React、Three.js、Vite 多模块结构。先把照片开合和导演镜头变成可测的显式状态/构图规则，再统一 Three.js 场景与 UI 使用同一时间线，最后用实测投影数据校准响应式布局和导出。仅调整经检查确有问题的渲染与交互路径，不重写稳定模块，不触碰工作区已有用户改动。

**Tech Stack:** React 19, Three.js 0.181, Vite 6, Node.js assert / `node:test`, 现有 `tools/check-*.mjs` 与相册照片样本。

---

## 工作规约

- 开始前用 `git status --short` 核对工作区，只触碰本计划列出的源码、检查器和新增计划文件；保留开始时已有的测量文件删除、`tools/render-service.sh` 修改及 `README-本地运行.md`。
- 用户确认的照片曝光/裁切行为由 `tools/check-owner-fixes.mjs` 和 `tools/check-photo-crop.mjs` 守护；改层级或材质时先保持其结果，再更新检查器覆盖新增规则。
- 每个代码任务先加/扩展失败检查，再改最少代码；每个子任务结束跑列出的局部检查。完成时跑全部检查和正式构建。
- 不宣称真实摄像头、触屏或视频录制通过，除非有本轮真实浏览器/设备输出作证。截图使用样本照片；真实照片与个人资料不加入仓库。
- 正式部署不是本任务的一部分；不推送、不部署、不清理本地测量产物。

## Task 1: 固定照片开合状态转换与原位归还

**Files:**
- Create: `src/gallery-interaction.js`
- Create: `tools/gallery-interaction.test.mjs`
- Modify: `src/gallery.js` (`tap`, `close`, `step`, card home transform)
- Modify: `tools/check-owner-fixes.mjs`

**Step 1: 写红灯转换测试**

新增测试覆盖：未打开时点卡片打开；打开卡片再次点击关闭；打开时点其他可见卡片切换；点空白关闭；未打开时点空白不改变；无照片时翻页无操作；翻页始终选中有效照片 ID。

**Step 2: 验证测试失败**

Run: `node --test tools/gallery-interaction.test.mjs`  
Expected: FAIL，转换模块尚未实现。

**Step 3: 实现纯状态解析函数**

在 `src/gallery-interaction.js` 中实现仅依赖输入/输出对象的照片动作解析器，返回 `open`、`close`、`switch` 或 `none`，输入至少包含当前打开 ID、实际命中 ID 与可选的稳定家庭卡片命中 ID。保持 DOM、Three.js、事件监听器不进入此纯模块。

**Step 4: 用状态解析器接入 Three.js 卡片**

`gallery.js` 的 `tap()` 以状态解析器决定动作。卡片建立时保存原始家庭位置/旋转/缩放；关闭时恢复这个目标，不能把打开态的相机位置覆盖 `home`。切换卡片先正确 demote 前卡片，再 promote 新卡片。翻页在空相册/无效 ID 时不执行 promote，也不把默认的空状态绕成末张照片。

**Step 5: 验证状态及所有者锁定项**

Run: `node --test tools/gallery-interaction.test.mjs`  
Run: `node tools/check-owner-fixes.mjs`  
Run: `node tools/check-photo-crop.mjs`  
Expected: 三项通过；开图 artwork 仍不被 shadow 覆盖，crop 仍由 `coverCrop` 决定。

**Step 6: 对失败/重入路径做源码绑定检查**

Run: `node tools/check-source-bindings.mjs`  
Expected: `source bindings checked in ... files` 且退出码 0。

## Task 2: 稳定点开照片的层级、清晰度和触控收回

**Files:**
- Modify: `src/gallery.js` (`promote`, `demote`, `applyStyle`, `frame`, `screenLayout`)
- Modify: `src/scene.js` (canvas pointer/key handlers and status transitions)
- Modify: `src/main.jsx` (photo navigation and visible close control only if keyboard/empty-space is insufficient)
- Modify: `tools/check-owner-fixes.mjs`
- Modify: `tools/measure.mjs` only if its measurements need a corrected photo-hit/viewport field

**Step 1: 将层级契约写入守护检查**

扩展 owner-fix checker：打开态 shadow 不可绘制覆盖 art；art 保持 unlit、tone mapping 关闭；关闭时 depth test/layer/阴影状态必须归还；照片导航控件在 opened 状态保持命中可达。对每项失败输出单独、明确的回归原因。

**Step 2: 运行检查确认守护规则有效**

Run: `node tools/check-owner-fixes.mjs`  
Expected: 当前已确认的三条规则通过；新规则与实现不符时显示具体失败行。

**Step 3: 统一提升/还原函数**

整理 `promote`、`demote`，使 layer、每个 mesh 的 depthTest、shadow 可见性、renderOrder、透明度状态成对设置且幂等。影片切换、相框风格变化和正常关闭不可留下影片透明度/深度状态。删除/相册刷新后若打开卡片已不存在，立即清空 opened 状态。

**Step 4: 让开图/收图只由明确输入触发**

保留 canvas 点击/轻触和手势 pinch edge；悬停仅改变微弱外观，不调用 tap。点空白、Esc、已开卡片和导航按钮行为一致。指针拖动、pointercancel、窗口 blur 不能误触发打开。触屏翻页按钮最小触控区保持 44px 并远离照片/系统安全区。

**Step 5: 增加状态转换与投影检查**

Run: `node --test tools/gallery-interaction.test.mjs`  
Run: `node tools/check-owner-fixes.mjs`  
Run: `node tools/check-photo-crop.mjs`  
Expected: 全通过。

## Task 3: 把五种相框做成克制、可辨认的材质系列

**Files:**
- Modify: `src/gallery.js` (`styles`, `rebuild`, `applyStyle`)
- Modify: `src/styles.css` (相册缩略图相框)
- Modify: `tools/check-owner-fixes.mjs`

**Step 1: 定义五个互不混淆的视觉签名**

让款式分别呈现：细窄暖金属边与干净奶油垫片、无框照片与细小圆角、窄黑漆边加一线暗金、具有明确下沿留白的拍立得、低反光冷银边与淡灰白垫片。五种差异来自边缘、色温、留白和反射率，而不是一律加厚、加亮或加投影。照片本身的宽高比和裁切不得被相框几何改写。

**Step 2: 添加边界回归检查**

checker 核验五个命名款式都有不同的 profile/material-kind 数据、art 为独立几何、非相片装饰不占入 art 面积；保留无阴影覆盖照片的守护项。

**Step 3: 运行检查确认新规则抓得到缺项**

Run: `node tools/check-owner-fixes.mjs`  
Expected: 现状若任意两款参数完全同质，先显示对应样式名的诊断；否则通过。

**Step 4: 调整样式几何与材料**

减少不必要的外挤出、宽垫片、高发光；所有 frame/trim/inlay 层采用稳定、固定 renderOrder 与 z 间距，材质只在 frame/trim 上响应场景灯光。圆角遮罩只作用于无框照片款式。释放被替换 geometry 和纹理。

**Step 5: 用全套检查锁定曝光和裁切**

Run: `node tools/check-owner-fixes.mjs`  
Run: `node tools/check-photo-crop.mjs`  
Run: `node tools/check-source-bindings.mjs`  
Expected: 均通过。

## Task 4: 收紧影片姿态模型，覆盖实际安全边界

**Files:**
- Modify: `src/film-choreography.js`
- Modify: `tools/check-film-choreography.mjs`
- Modify: `src/gallery.js` (`filmPose` roles and `keepOnScreen` inputs)

**Step 1: 让现有 checker 暴露真实失败而非跳过碰撞**

删除把“经典环绕/星河梦境”所有照片重叠直接视为通过的 blanket exception；检查所有实际可见卡片对，并显式定义唯有设计预期的叠放关系才允许重叠。增测片头入场、稳定停驻、退场时间点及所有角色，而不是只查 hero 或稳定帧。

**Step 2: 运行 checker 确认失败样本**

Run: `node tools/check-film-choreography.mjs`  
Expected: 对目前已知的 16:9 overlap/控件压图或窄屏微小照片给出可复现的 style/aspect/role/time 断言，而非跳过。

**Step 3: 定义风格专属的照片布局与镜头签名**

保留五类概念，但给出一眼可识别的配置：单张暖灯笼记忆、三张有间距的轨道环绕、双张橱窗并列、四张对角快切、星点稀疏的深景星座。每个样式明确同时照片数、进入侧、停驻区域、相机动作、旋转上限及速度。窄屏用纵向/斜向错位布局，不将 16:9 坐标简单压扁。

**Step 4: 修正照片框安全区求解**

用完整旋转外框估算宽高（含当前相框 style、挂件/下沿），将照片裁切到画面安全区域；同时避开 title、顶部星与控制 dock。按照片宽高比与角色分配尺寸。屏幕空间 clamp 后需把位置写回实际 transform；避免测量公式和 renderer 实际姿态不一致。

**Step 5: 增加全时段多比例断言**

在每个 style、camera aspect `[9/16, 640/560, 4/3, 16/9, 21/9]`、photo aspect `[.65, 1, 1.5, 2.2]` 下，从 0 至 7.2s 采样各角色；检查旋转外框完整入屏、title 不碰撞、角色间无非预期重叠、照片可读尺寸底线、轨迹连续、进出场速度不突变、风格签名仍有差别。标题/控制区区域按影片 UI 的实际响应式安全区更新。

**Step 6: 跑姿态、照片和声明绑定检查**

Run: `node tools/check-film-choreography.mjs`  
Run: `node tools/check-source-bindings.mjs`  
Expected: 所有组合通过且 checker 打印风格/宽高比数量。

## Task 5: 影片共用时钟、开场光效与优雅退场

**Files:**
- Modify: `src/scene.js` (director clock, film phases, preset/camera/mode, title/export timing)
- Modify: `src/film-choreography.js` (phase/shot timing helpers if needed)
- Modify: `src/main.jsx` (title and controls should derive from world scene/shot event)
- Modify: `src/tree.js` (only the film-specific tree/garland lighting transition requiring actual change)
- Modify: `tools/check-film-choreography.mjs` and `tools/check-source-bindings.mjs` if new pure helpers are added

**Step 1: 测试时间线转换边界**

新增纯时间线测试：开始时 opening 先于照片；照片在明确的 hold phase 到位；转场退场不回到树内；暂停保持 phase；手动上/下一幕仅跳过一次；退出能清空 film、title、ribbon 与 transient card state。速度 slow/normal/fast/extreme 下相位单调且同源。

**Step 2: 运行新测试验证尚未通过**

Run: `node --test tools/film-timeline.test.mjs`  
Expected: FAIL，尚无共用时间线 API。

**Step 3: 抽出小型纯时间线函数**

从 `scene.js` 的 clock/slot/phase 计算中提炼可测函数（例如 `filmTimelineState(clock, options)`），不要把 Three.js 对象或 React 依赖放进纯函数。scene、影片标题与手动翻页使用同一组事件/索引，不再靠两个独立 interval 近似同步。

**Step 4: 将 scene 和 UI 接到同一时间线**

首屏聚光/彗尾渐入后让树和完整星顶建立，再打开环绕光带；照片仅在开场聚拢之后沿明亮但短促的光迹进入；停驻时缩减光束数量/亮度，让照片与树都清晰；换场让前一张先退再迎下一张；片尾让光带和照片淡出后留一拍树景。名称按 showName 配置显示，动画保持锐利和节制。所有 transient state 通过 pause/exit/export finish 复位。

**Step 5: 不同风格各自驱动同源时间线**

各 style 的 light path、camera drift、turning rate、card entrance 和 palette 有明确差异；导出预览复用同一导演参数/时间线，不另造一段近似动画。调速仅缩放时间，不跳动画 phase。

**Step 6: 运行时间线和相关检查**

Run: `node --test tools/film-timeline.test.mjs`  
Run: `node tools/check-film-choreography.mjs`  
Run: `node tools/check-source-bindings.mjs`  
Expected: 全通过；暂停、进出场和跳幕的 phase assertion 清楚显示。

## Task 6: 场景美术层级与移动端工具可达

**Files:**
- Modify: `src/scene.js` (bloom, scene lights, aurora/snow/magic strengths, resize behavior only after visual review)
- Modify: `src/sky.js` (only if the actual sky layer fails the visual palette target)
- Modify: `src/tree.js` (garland/light intensity and wave; keep tree shape/geometry unless screenshots identify a defect)
- Modify: `src/styles.css` (film title, director controls, mobile-safe areas)
- Modify: `src/main.jsx` (film controls accessible actions / aria labels)

**Step 1: 设置清楚的美术层级**

夜空为深蓝黑底，青绿极光远景，低密度星幕；树体和星顶最高层级，暖金灯串次之，红色绸带为少量识别点；飘雪和近景微光低对比、分前中后三层，不能持续盖在树和照片前。禁止把全场亮度提升当氛围。尊重 `?lite` 和 reduced-motion。

**Step 2: 调整影片文字与操作控件的响应布局**

标题限制为安全矩形、保持高可读对比与纤细衬线层次；常态、影片播放、照片 opened 三种 UI 互不覆盖。手机上控制改为可换行/可横向滚动的稳定触控栏，不借 hover 才出现功能，至少保留暂停、上/下幕、退出、导出。

**Step 3: 检查静态断言与构建**

Run: `node tools/check-source-bindings.mjs`  
Run: `npm run build`  
Expected: 源码检查通过；Vite 生成普通 `dist/` 资源目录。按构建输出记录而非假设 chunk 大小。

**Step 4: 浏览器截图看常态、打开与影片**

先确认可用的浏览器/截图工具，再构建并在 800×450、640×560、手机 portrait 三类视口分别采样。每个 viewport 记录：树顶可视、photo frame 与 title/controls 是否相交、opened card 是否越界、console/page errors。样本照片通过 `tools/sample-photos/` 注入，不提交截图/录像以外的用户素材。若现有 Playwright 脚本仍指向宿主专用绝对路径，先把可执行测试入口改成环境配置路径或使用当前可用浏览器，不以无法启动的脚本结果代替通过。

**Step 5: 按截图证据作局部修正**

只调整由截图/数值指出的具体 CSS/场景参数；每次复测同一视口和状态，避免无证据的全局参数漂移。记录软件渲染和真实 GPU 的区别。

## Task 7: 导出生命周期与视频文件实测

**Files:**
- Modify: `src/main.jsx` (`startExport`, cancellation and restoration)
- Modify: `src/scene.js` (`captureSize`, export mood cleanup and timing)
- Create: `tools/check-export-contract.mjs` (only pure/static contract checks, no fake browser MediaRecorder)
- Modify: `CHANGES_MUSE.md` (append measured outcomes, separate pass and unavailable checks)

**Step 1: 写导出资源恢复守护检查**

新增检查保证开始/失败/取消/完成路径都能停止 tracks、释放 AudioContext capture source、还原 renderer/camera/composer尺寸、director状态及 title overlay；多次启动同一页面不会残留上次导出的 mood 或 interval。

**Step 2: 实现统一清理入口**

将散落在 `captureStream` throw、`MediaRecorder` 构造失败、`onstop`、cancel 路径里的恢复逻辑集中为一次幂等的 cleanup 函数；保存导出前是否已处于 director 的状态，只有本次启动的 director 才由导出清理关闭；设置错误状态时不触发下载。

**Step 3: 跑导出合同与构建检查**

Run: `node tools/check-export-contract.mjs`  
Run: `node tools/check-source-bindings.mjs`  
Run: `npm run build`  
Expected: 全通过；`dist/` 仍包含入口 HTML 与独立按需资源，不使用 `vite.single.config.js`。

**Step 4: 在支持录制的真实浏览器输出文件**

导出 5s 横屏默认文件并用媒体信息工具检查编码格式、1920×1080、时间范围、文件大小；打开文件抽查片头、树顶、照片停驻、尾帧。另验证取消、浏览器不支持 MIME、捕获失败的用户提示和画面恢复。没有录制工具/浏览器时记录未验证项目，不用静态断言冒充文件实测。

**Step 5: 写准确的轮次交付记录**

在 `CHANGES_MUSE.md` 新增本轮记录，只列本轮实际完成的改动、命令输出和真实浏览器证据；明确列出尚未能测的手势、GPU、移动设备或导出项目。

## Task 8: 全套回归与交付核验

**Files:**
- Modify only if regression found: plan列出上述 `src/`、`tools/` 文件
- Modify: `CHANGES_MUSE.md` (verification block)

**Step 1: 运行完整回归命令**

```sh
node --test tools/gallery-interaction.test.mjs tools/film-timeline.test.mjs
node tools/check-film-choreography.mjs
node tools/check-source-bindings.mjs
node tools/check-photo-crop.mjs
node tools/check-owner-fixes.mjs
node tools/check-export-contract.mjs
npm run build
git diff --check
git status --short
```

Expected: 全部退出码 0，`npm run build` 输出成功；diff check 无 whitespace error；状态只含本轮源码/测试/文档和原有用户工作区更改，没有删除/覆盖用户文件，也没有生成单文件离线版。

**Step 2: 复查本地修改边界**

Run: `git diff --stat`  以及 `git diff -- src tools CHANGES_MUSE.md`  
Expected: 差异只对应已确认的交互、视觉、动画、测试；原有 `tools/measure-*` 删除、`tools/render-service.sh` 修改和 `README-本地运行.md` 内容保持。

**Step 3: 发布前证据摘要**

列出构建/检查结果、实际测过的浏览器和视口、仍未实测的设备能力；不推送或部署。用户确认后再执行任何线上发布操作。
