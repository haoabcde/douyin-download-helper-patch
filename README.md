# 网页视频下载补丁（抖音）

在电脑 Chrome 打开抖音视频，点击播放器左侧的下载按钮即可保存视频。按钮可以拖到顺手的位置，刷新后仍会记住。点击后会显示解析、下载或失败提示，遇到临时故障会自动重试一次。

**安装前需要 Chrome、Python 3，以及本机已安装的[原版抖音视频下载助手](https://chromewebstore.google.com/detail/nkffbmomkmgaoogcenpadgmclfnjjfbk)。** 这个仓库是 `1.3.2` 的补丁源码。它会在本地读取原版文件，生成可以加载到 Chrome 的 `dist` 文件夹。

## 安装

### 1. 找到原版文件夹

1. 在装有原版的 Chrome 中打开 `chrome://version/`，复制「个人资料路径」（Profile Path）。[Chrome 配置目录说明](https://chromium.googlesource.com/chromium/src/+/main/docs/user_data_dir.md#current-location)
2. 用访达或文件资源管理器打开该路径，进入 `Extensions` → `nkffbmomkmgaoogcenpadgmclfnjjfbk`，再打开里面的版本文件夹。测试时该文件夹叫 `1.1_0`，商店详情显示版本 `1.01`。以直接包含 `manifest.json` 的文件夹为准。

### 2. 生成补丁版

在 GitHub 页面点 **Code → Download ZIP**，解压后在有 `build.py` 的目录打开终端。把命令里的示例路径替换成上一步找到的完整路径。

macOS 或 Linux

```sh
python3 build.py "/路径/到/1.1_0" dist
```

Windows PowerShell

```powershell
py -3 .\build.py "C:\路径\到\1.1_0" dist
```

成功后，同一目录下会出现 `dist` 文件夹。

### 3. 加载到 Chrome

1. 打开 `chrome://extensions/`，开启右上角的「开发者模式」。
2. 点击「加载未打包的扩展程序」，选择刚生成的 `dist` 文件夹。[Chrome 加载本地扩展说明](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)
3. 确认「网页视频下载补丁（抖音）」已启用，再停用商店原版并刷新抖音页面。这样页面上只会出现一个下载按钮。

Chrome 会从 `dist` 读取扩展，请保留这个文件夹。想切回原版时，在扩展管理页停用补丁版，再启用商店原版。

## 下载到哪里了？

通常保存在 **Chrome 下载目录 → `douyin_downloader`**。如果弹出「保存」窗口，确认后才会完成，文件会放到你选的目录。

找不到文件时，直接打开 `chrome://downloads/`，找到视频并点击旁边的文件夹图标。

## 常见问题

- **找不到原版文件夹，或构建提示版本不匹配。** 先确认你打开的是安装了原版的 Chrome 个人资料。构建脚本通过文件内容确认版本，改文件夹名称不会解决校验失败。
- **构建提示 `dist` 已存在。** 把命令末尾的 `dist` 换成新目录名，例如 `dist-new`，再在 Chrome 选择新目录。
- **页面上没有按钮。** 确认补丁版在 Chrome 里已启用，然后刷新抖音视频页。普通视频播放器加载出来后，按钮才会出现。
- **提示解析或下载失败。** 看页面提示卡在哪一步，检查网络或重新打开视频后再试。文件已交给 Chrome 时，可以到 `chrome://downloads/` 查看进度。

## 验证与来源

已在真实 Chrome 保存过一条公开抖音视频。仓库里的浏览器测试覆盖拖动、位置记忆、连点去重、切换视频、失败重试和下载完成提示。

```sh
npm install --no-save playwright
npx playwright install chromium
node verification/check-extension.cjs dist
node verification/check-download.cjs dist
```

仓库包含补丁源码、构建脚本和自制图标。构建会保留原版文件随附的许可声明。此项目与抖音及原扩展发布者无隶属关系。
