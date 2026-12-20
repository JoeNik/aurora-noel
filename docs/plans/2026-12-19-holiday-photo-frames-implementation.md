# 节日相册相框 Implementation Plan

> **For Claude:** 按 TDD 逐项执行；只做本地实现，不提交、不推送、不部署，不覆盖用户改动或清理文件。

**Goal:** 把五款相册相框重做成适配 Three.js 照片卡和多种画幅的原创节日装饰框。

**Architecture:** 保持独立照片裁切 plane，框体使用独立几何与材质，程序化 CanvasTexture/几何仅承载照片窗外的装饰。保留五个持久化 ID，单独映射新标签；几何重建、卡片删除和纹理生命周期由 Gallery 统一释放。

**Tech Stack:** React 19、Three.js 0.181、Vite 6、Node `node:test`、Playwright CLI。

---

## 设计锁定

详细视觉方向与约束见 `docs/plans/2026-12-19-holiday-photo-frames-design.md`。五种视觉为冰透取景、彩墨泼彩、圣诞松针、奶油拍立得、红金雪夜。保存 ID 固定依次为 `细金线`、`无框悬浮`、`曜石黑`、`拍立得`、`雾面银`。

## Task 1：相框几何及装饰层

**Files:** `src/gallery.js`、`tools/gallery-film.test.mjs`

1. 先增加失败测试：五款装饰风格/材质差异可辨；装饰几何完全位于照片开口外；横竖图与 panorama 的照片开口仍与裁切 plane 重合；拍立得底边留白显著；框前不遮照片；删除/切换释放纹理与几何。
2. 运行 `node --test --test-reporter=spec tools/gallery-film.test.mjs` 确认这些新断言以预期原因失败。
3. 在 Gallery 中构建 deterministic frame meshes / 程序纹理；按照片 aspect 生成窗外饰边；对所有 geometry、CanvasTexture 在重建和 dispose 路径中逐项释放；保留现有照片 map/crop API、开图阴影层和 hit testing。
4. 重跑 `node --test --test-reporter=spec tools/gallery-film.test.mjs tools/aurora-gallery.test.mjs tools/gallery-interaction.test.mjs`，确认绿灯。

## Task 2：选择器标签和五款小样

**Files:** `src/main.jsx`、`src/styles.css`、`tools/photo-frames-ui.test.mjs`

1. 先新增断言验证五款中文标签与保存 ID 映射、新小样各自体现对应材质/装饰，SVG/Canvas 小样保持照片同尺寸且装饰不侵图，键盘 focus 清楚。
2. 运行 `node --test --test-reporter=spec tools/photo-frames-ui.test.mjs`，记录期望失败。
3. 只替换 picker 的展示标签、小样组件/样式；设置保存值仍是原有五 ID。预览以代码绘制，不引入外网素材。
4. 重跑 picker 测试和 `node tools/check-owner-fixes.mjs`。

## Task 3：真实页面视觉验收

**Files:** `output/playwright/`（验收截图）

1. 确认已有 5183 预览服务仍可用；不启动新服务，关闭音乐。
2. 复用现存本机三张测试照片及 IndexedDB，不清理/覆盖相册数据。
3. 在 1280×720 与 390×844 逐个切换五种框；用屏幕实际坐标点开照片，检查真实裁切边缘、装饰不遮图与可读性；静态截图存 `output/playwright/`。
4. 逐款播放导演影片或用 debug clock 检查照片出现时的相框外轮廓和 viewport bounds。
5. 若页面显示不符，回到测试先复现后修正，再补截图。

## Task 4：回归与构建

1. 运行 `node --test --test-reporter=spec tools/gallery-film.test.mjs tools/photo-frames-ui.test.mjs tools/aurora-gallery.test.mjs tools/gallery-interaction.test.mjs tools/film-choreography.test.mjs`。
2. 运行 `node tools/check-film-choreography.mjs && node tools/check-photo-crop.mjs && node tools/check-owner-fixes.mjs`。
3. 运行 `node --test --test-reporter=spec tools/*.test.mjs`。
4. 运行 `npm run build`，记录任何既有 chunk-size warning。
5. 用 `git diff --check` 和 `git status --short` 核对改动只限于任务文件和用户已有工作；不提交、不推送、不部署。
