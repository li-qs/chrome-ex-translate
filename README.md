# 火山翻译

[![Release](https://img.shields.io/github/v/release/li-qs/chrome-ex-translate?label=release&color=ff6b45&sort=semver)](https://github.com/li-qs/chrome-ex-translate/releases)
[![Chrome](https://img.shields.io/badge/Chrome-116%2B-4285F4?logo=googlechrome&logoColor=white)](https://www.google.com/chrome/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

基于[火山引擎机器翻译](https://www.volcengine.com/product/machine-translation)的 Chrome 扩展：输入翻译、网页划词翻译、音标与朗读。

## 界面

<p align="center">
  <img src="assets/right-click.png" alt="右键翻译" width="400">
</p>
<p align="center"><sub>⬆️ 右键翻译</sub></p>

<p align="center">
  <img src="assets/popup-preview.png" alt="翻译面板" width="720">
</p>
<p align="center"><sub>⬆️ 翻译面板</sub></p>

<p align="center">
  <img src="assets/options-preview.png" alt="设置界面" width="720">
</p>
<p align="center"><sub>⬆️ 设置界面（截图中的密钥为演示数据）</sub></p>

## 安装

1. 下载 [最新 Release](https://github.com/li-qs/chrome-ex-translate/releases) 中的 `volc-translate-x.y.z.zip` 并解压到一个固定目录。
2. 打开 `chrome://extensions`，开启右上角的“开发者模式”。
3. 点击“加载已解压的扩展程序”，选择解压后包含 `manifest.json` 的目录。
4. 在自动打开的设置页填入密钥。

> 需要 Chrome 116 或更高版本；未上架 Chrome Web Store，需通过开发者模式加载。
>
> 更新：下载新版本 zip 覆盖原目录，在扩展页点击本扩展的刷新按钮。

## 配置

1. 在[火山引擎控制台](https://console.volcengine.com/translate)开通“机器翻译”服务。
2. 进入“访问控制 → 密钥管理”，创建 Access Key ID 和 Secret Access Key。
3. 在扩展设置页填写密钥，点击“验证密钥”，成功后点击“保存设置”。

> 密钥和设置只保存在本机；Secret Access Key 只能填写，不提供查看或复制。翻译服务按火山引擎官方规则计费。

## 功能与使用

- **输入翻译**：点击工具栏图标，输入或粘贴文本，自动翻译；`Ctrl/Cmd + Enter` 立即翻译。
- **语言**：自动检测源语言，支持 123 种目标语言；右上角切换，交换按钮互换原文和译文。
- **划词翻译**：在网页上选中文字，右键选择“翻译“…””。
- **清空**：输入框右上角的「×」清空原文和译文；设置页“自动清空内容”开启（默认）时，关闭面板即清空，关闭该开关时内容保留到下次打开。
- **音标**：目标语言为英文且译文是单个英文单词时显示。
- **朗读**：点击译文旁的朗读按钮，使用浏览器内置语音。

## 常见问题

- 提示“签名校验失败”或权限不足：检查密钥是否正确、系统时间是否准确、机器翻译服务是否已开通。
- 没有朗读按钮：系统缺少对应语言的语音。
- 音标不显示：仅目标语言为英文且译文为单个英文单词时显示。

## 开发与许可

开发、测试、打包和发布说明见 [DEVELOPMENT.md](DEVELOPMENT.md)。

本项目采用 [MIT License](LICENSE) 发布。
