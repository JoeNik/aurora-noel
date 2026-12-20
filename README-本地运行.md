# Aurora Noël 本地运行

需要 Node.js 18 以上。

    npm install
    npm run dev      # 本地预览，按提示打开 http://localhost:5173
    npm run build    # 打包到 dist/

- 源码在 src/：gallery.js（相框、照片卡片、点开/收回）、film-choreography.js（氛围大片的照片编排）、scene.js（场景、灯光、开场光效、导出）、main.jsx（界面）、photo-adjustment.js（裁切）、styles.css。
- CHANGES_MUSE.md 是每一轮改动的记录。
- `tools/` 里包含 `node:test` 回归测试和渲染检查脚本。
- 地址后面加 `?debug` 会打开调试接口，加 `?lite` 关闭后期特效。
