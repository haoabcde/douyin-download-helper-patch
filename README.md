# 网页视频下载补丁（抖音）

这是本机已验证的 1.3.2 修复备份。下载按钮可拖动并记住位置，点击立即显示状态，临时故障会重试一次。解析会复用播放器已收到的同一条视频信息，清晰度和文件命名继续沿用原规则。

## 从备份恢复

需要 Chrome 应用商店中「抖音视频下载助手」的本地 1.1 安装目录。浏览器可能把该目录显示为 `1.1_0`，以目录中的文件校验为准。

本仓库包含补丁源码、构建脚本和自己的图标。构建时从本地读取原扩展的代码，并保留随原代码提供的许可声明。此项目与抖音及原扩展发布者无隶属关系。

```sh
python3 build.py /path/to/1.1_0 dist
```

在 `chrome://extensions/` 的开发者模式里选择「加载未打包的扩展程序」，选刚生成的 `dist` 文件夹。启用修正版后停用商店原版，避免页面出现重复入口。原版和修正版都可以在扩展管理页切换。

正常下载时，插件将文件放在 Chrome 下载目录的 `douyin_downloader` 子文件夹。若 Chrome 弹出保存窗口，以该窗口里确认的位置为准。

## 验证

已在真实 Chrome 保存过一条公开抖音视频。可以用 Playwright 在独立配置下复测按钮拖动、位置记忆、视频切换、重复点击、失败重试及 Chrome 下载完成事件。

```sh
npm install --no-save playwright
npx playwright install chromium
node verification/check-extension.cjs dist
node verification/check-download.cjs dist
```
