# Aurora Noël 纯静态部署

`dist-static/` 是一个不需要后台服务的完整站点。相册、祝福语、手势、影片、音乐和本机视频导出都在浏览器内完成。

## 构建

    npm install
    npm run build:static

产物在 `dist-static/`，约 56 MB，其中约 31 MB 是视频导出用的 FFmpeg WASM，约 23 MB 是手势模型。把 `dist-static/` 里的全部文件原样放进现有服务的任意静态目录即可，不需要 Node、数据库或函数服务。

## 放置路径

最简单：访问时带 `index.html` 或目录结尾斜杠。

    https://your-host/aurora/index.html
    https://your-host/aurora/

如果服务只提供 `https://your-host/aurora`（没有结尾斜杠，也不会自动加），相对资源会解析到上一级目录。此时按实际路径重新构建：

    # PowerShell
    $env:PUBLIC_BASE='/aurora/'; npm run build:static

    # bash
    PUBLIC_BASE=/aurora/ npm run build:static

`PUBLIC_BASE` 必须以 `/` 开头和结尾。

## 纯静态模式与在线版的区别

- 分享链接功能已隐藏。在线版的 `?gift=` 和 `/api/gift` 依赖 Netlify Functions，静态包不会请求它们。
- 默认音乐改为包内的 `audio/silent-night-music-box.mp3`，不依赖外部 CDN。
- 照片和设置只保存在当前浏览器的 IndexedDB / localStorage，不会上传。
- 导出视频在本机用包内的 FFmpeg 转换，不上传服务器。

## 来源与许可

本包基于 [wdaaaa/aurora-noel](https://github.com/wdaaaa/aurora-noel) 修改，原项目以 MIT License 分发，许可证原文在包内 `LICENSE`。`NOTICE` 只列出原项目地址、修改版地址和第三方组件许可信息。部署时请保留 `LICENSE`，MIT 要求随分发副本保留版权与许可声明。

## 摄像头与嵌入

- 摄像头要求安全上下文：`https://` 或 `http://localhost`，普通 `http://` 域名下无法打开。
- 作为独立页面访问最稳。需要嵌进别的页面时用 iframe，不要把这套 HTML 直接塞进宿主的 DOM：它的样式按整页 `html/body/#root` 设计，会覆盖宿主布局。

    <iframe src="/aurora/index.html" allow="camera; fullscreen" style="width:100%;height:100dvh;border:0"></iframe>

- 宿主如果设置了 `Permissions-Policy: camera=()`，需要给 iframe 放行摄像头；`allow="camera"` 只是把权限委托给页面，不能绕过宿主的全局禁用。

## CSP 参考

站点内的脚本、字体、手势模型和 WASM 都是同源加载。宿主有严格 CSP 时至少需要：

    default-src 'self';
    script-src 'self' 'wasm-unsafe-eval';
    style-src 'self' 'unsafe-inline';
    img-src 'self' data: blob:;
    media-src 'self' blob:;
    connect-src 'self';
    worker-src 'self' blob:;
    font-src 'self';

`style-src 'unsafe-inline'` 是界面内联样式需要的；`worker-src blob:` 留给手势/FFmpeg 的 Worker 兼容。站点使用单线程 FFmpeg 核心，不需要 COOP/COEP 或 SharedArrayBuffer。

## 浏览器要求

建议使用近两年的 Chrome、Edge、Safari 或 Firefox。需要 WebAssembly、Web Worker、IndexedDB、`getUserMedia` 和 WebGL；视频导出还要求浏览器支持 `MediaRecorder`。
