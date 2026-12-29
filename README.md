# 火山翻译

[![Release](https://img.shields.io/github/v/release/li-qs/chrome-ex-translate?label=release&color=ff6b45&sort=semver)](https://github.com/li-qs/chrome-ex-translate/releases)
[![Release workflow](https://github.com/li-qs/chrome-ex-translate/actions/workflows/release.yml/badge.svg)](https://github.com/li-qs/chrome-ex-translate/actions/workflows/release.yml)
[![Chrome](https://img.shields.io/badge/Chrome-116%2B-4285F4?logo=googlechrome&logoColor=white)](https://www.google.com/chrome/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

一个使用[火山引擎机器翻译](https://www.volcengine.com/product/machine-translation)的 Chrome 扩展：输入文本即时翻译，选中网页文字后从右键菜单直接翻译。

纯原生 JavaScript + Manifest V3，无构建步骤、无第三方运行时依赖。

> 使用前需要自备火山引擎机器翻译的 Access Key ID 与 Secret Access Key，并确认账号已开通“机器翻译”服务。

## 界面预览

<p align="center">
  <img src="assets/popup-result.png" alt="火山翻译面板" width="720">
</p>
<p align="center"><sub>翻译面板：输入即译，支持划词、音标、朗读和语言切换</sub></p>

<p align="center">
  <img src="assets/options-preview.png" alt="火山翻译设置界面" width="720">
</p>
<p align="center"><sub>设置界面：API 密钥、默认目标语言和自动清空</sub></p>

> 截图中的密钥均为演示数据。

## 功能

- **输入翻译**：点击工具栏图标打开面板，输入或粘贴文本，停止输入约 0.65 秒后自动翻译；`Ctrl/Cmd + Enter` 可立即翻译。
- **自动检测源语言**：默认自动识别，也可手动指定 128 种源语言。
- **目标语言**：默认中文（简体），支持 123 种目标语言，常用语言置顶，可搜索。
- **交换语言**：圆形交换按钮会同时交换语言和两侧文本；自动检测时会使用上一次识别出的语言。
- **划词翻译**：选中文字后打开右键菜单，点击“翻译“…””，扩展面板会自动打开、填入选中文字并开始翻译。不会在页面上注入悬浮按钮。
- **音标**：当目标语言是英文、且译文是单个英文单词时，会在译文旁显示国际音标（来源为 [dictionaryapi.dev](https://dictionaryapi.dev/)）；中文译成英文单词也能显示。查不到时自动隐藏，其他目标语言不显示音标。
- **朗读**：使用浏览器内置的语音合成朗读原文/译文，只在该语言存在系统语音时显示按钮。
- **复制译文**、字数统计、输入框清除按钮、错误提示与重试。
- **自动清空内容**：设置页可开启或关闭「自动清空内容」，默认开启；关闭开关后会保留原文和译文，下次打开时恢复。
- **密钥验证**：设置页可以直接测试密钥是否可用，并显示接口延迟与 RequestId。
- **隐私**：密钥只保存在本机 `chrome.storage.local`，不会上传到除火山引擎接口以外的任何地方；签名在扩展后台完成。原文和译文会发送到火山引擎完成翻译；本地另保留一份用于会话恢复，并可按上面的清空开关自动移除。

## 安装

### 从 Releases 安装（推荐）

1. 打开 [Releases](https://github.com/li-qs/chrome-ex-translate/releases) 页面，下载最新版本的 `volc-translate-x.y.z.zip`。
2. 解压到一个固定目录，例如 `~/chrome-ex-translate/`。加载后不要删除或移动这个目录，否则扩展会失效。
3. 在 Chrome 地址栏打开 `chrome://extensions`，开启右上角的“开发者模式”。
4. 点击“加载已解压的扩展程序”，选择解压后包含 `manifest.json` 的目录。
5. 安装完成后会自动打开设置页；也可以点击工具栏中的扩展图标，再点击面板右上角的齿轮进入设置。

> 本扩展未上架 Chrome Web Store，需要通过开发者模式加载。Chrome 116 或更高版本可用；如果浏览器不允许直接打开工具栏弹窗，扩展会自动退回独立小窗口或标签页。

### 从源码安装

```bash
git clone https://github.com/li-qs/chrome-ex-translate.git
cd chrome-ex-translate
```

然后按上面的第 3、4 步，选择仓库根目录加载即可。项目没有构建步骤，修改源码后到 `chrome://extensions` 点击扩展的刷新按钮生效。

### 更新

下载新版本 zip，解压并覆盖原目录后，在 `chrome://extensions` 点击本扩展的刷新按钮。密钥和设置保存在浏览器本地，不会因更新丢失。

## 配置火山引擎

1. 登录[火山引擎控制台](https://console.volcengine.com/translate)，开通“机器翻译”服务。
2. 进入“访问控制 → 密钥管理”，创建 Access Key ID 与 Secret Access Key；Secret Access Key 通常只在创建时完整显示，请立即保存。
3. 在扩展设置页填入两项密钥，点击“验证密钥”；看到“连接成功”后点击“保存设置”。

> Secret Access Key 在设置页始终以密码形式显示，只允许填写，不提供查看或复制按钮。

> 只需要机器翻译的文本翻译接口，不需要创建推理接入点。若提示缺少权限，请确认账号已开通服务、已授权且没有欠费。

## 使用

### 输入翻译

点击浏览器工具栏中的扩展图标。输入文本后会自动翻译；右侧顶部可切换目标语言。再次点击扩展图标或点击面板外部会关闭弹窗。

- `Ctrl/Cmd + Enter`：立即翻译（跳过防抖等待）。
- `Esc`：关闭语言下拉菜单。
- 交换按钮：交换源/目标语言，并把当前译文放进左侧继续编辑。
- 输入框右上角的「×」：清除原文、译文和当前本地会话；输入为空时隐藏，悬停提示为「清除原文」。

### 自动清空内容

设置页「面板设置」卡片中的「自动清空内容」是一个开关，修改后立即生效，无需保存：

- **开启**（默认）：面板关闭时立即删除本地会话，下次打开是空白面板，适合共用电脑或希望关闭即清除的场景。
- **关闭**：关闭面板后保留原文、译文和语言选择，下次打开面板时自动恢复。

这个开关与 API 密钥分开管理，避免误以为会清空密钥。从面板打开设置页时不会触发清空，方便先修改配置再返回。无论开关处于哪种状态，都可以随时用输入框右上角的「×」手动清除。

### 划词翻译

在网页上选中文字 → 右键 → “翻译“…””。扩展会打开面板、填入文字并自动翻译。选中内容超过 5000 字符时会截断并提示。

如果浏览器不允许直接打开工具栏弹窗（部分版本/企业策略），扩展会自动打开一个独立小窗口，再不行则在新标签页打开面板。

## 权限与隐私

扩展只申请以下权限：

| 权限 | 用途 |
| --- | --- |
| `storage` | 保存 API 密钥、默认语言、清空设置和临时翻译会话 |
| `contextMenus` | 在网页右键菜单中增加“翻译选中文字” |
| `https://translate.volcengineapi.com/*` | 调用火山引擎机器翻译接口 |
| `https://api.dictionaryapi.dev/*` | 查询单个英文单词的音标 |

- 不注入内容脚本，不读取网页正文；划词文本由 Chrome 右键菜单 API 直接提供。
- 密钥保存在本机 `chrome.storage.local`，不会同步到其他设备，也不会发送到火山引擎以外的服务。
- 不包含统计、埋点或远程配置。
- 扩展会用 Secret Access Key 在本地生成请求签名，Secret 不会作为请求字段上传。

## 常见问题

**提示“签名校验失败”（100010）**

Access Key 与 Secret Key 不匹配，或本机时间偏差过大。先校准系统时间，再到控制台重新复制一对密钥。

**提示“缺少服务权限”（100012）/“访问被拒绝”（100013）**

账号未开通机器翻译、未授权或欠费。到火山引擎控制台开通服务并检查账号状态。

**划词后没有自动翻译**

确认设置页已保存密钥；如果浏览器阻止了 `chrome.action.openPopup()`，扩展会改为打开独立窗口。也可以在面板中手动点击“重试”。

**没有朗读按钮**

浏览器没有安装对应语言的系统语音。朗读使用 `speechSynthesis`，不依赖网络；没有语音时按钮会自动隐藏。

**音标不显示**

音标只在目标语言为英文、且译文是单个英文单词时查询；英译中、短语、其他目标语言或词典无记录时会隐藏，这是预期行为。

**是否收费？额度在哪里看？**

火山引擎机器翻译按官方计费规则收费。机器翻译目前没有公开的额度查询 API，用量统计只在控制台提供，因此面板不显示额度；设置页提供了控制台入口。

**修改代码后如何生效**

在 `chrome://extensions` 点击本扩展的刷新按钮；修改了 Service Worker 后建议关闭并重新打开面板。

## 开发与测试

要求 Node.js 20 或更高版本。

```bash
npm run check   # 语法检查所有源码
npm test        # Node 内置测试运行器，48 个单元测试
npm run package # 生成本地安装包 dist/volc-translate-<version>.zip
```

测试覆盖：

- 火山引擎 V4 签名：与官方 Python SDK `SignerV4` 在固定时间、固定请求体下生成的签名逐字节一致；
- 请求体构造（自动检测不发送 `SourceLanguage`）、响应解析、错误码、超时、取消、网络失败；
- 语言表、语言方向、音标判定；
- 设置读写（含关闭时清空开关）、截断、密钥掩码；
- 扩展后台的消息路由、缓存、右键菜单、划词内容暂存、音标查询；
- 面板关闭时清空会话的端口生命周期逻辑。

### 目录结构

```
manifest.json          Manifest V3 配置
LICENSE                MIT 许可证
background.js          Service Worker：签名请求、缓存、右键菜单、消息路由
lib/volcengine.js      火山引擎 V4 签名 + TranslateText 调用
lib/languages.js       语言表与语言方向规则
lib/errors.js          错误码 → 中文提示
lib/settings.js        chrome.storage 封装
popup.html/css/js      翻译面板
options.html/css/js    设置页
icons/                 扩展图标（源文件 icon.svg）
assets/                README 截图
tests/                 Node 单元测试
scripts/package.sh     本地/CI 打包脚本
.github/workflows/     GitHub Actions（打标签自动发布）
```

### 接口说明

- 接口：`POST https://translate.volcengineapi.com/?Action=TranslateText&Version=2020-06-01`
- 鉴权：Volcengine AK/SK HMAC-SHA256 V4 签名，`Region=cn-north-1`，`Service=translate`
- 请求体：`{ "TargetLanguage": "zh", "TextList": ["..."] }`，不传 `SourceLanguage` 表示自动检测
- 单次最多 5000 字符

签名实现位于 `lib/volcengine.js` 的 `createSignedRequest()`。如果火山引擎调整签名规则，优先修改这里并补充测试向量。

## 发布

仓库包含 [`.github/workflows/release.yml`](.github/workflows/release.yml)。推送 `v*` 标签后，GitHub Actions 会自动：

1. 执行语法检查和单元测试；
2. 校验标签版本与 `manifest.json`、`package.json` 的 `version` 一致；
3. 运行 `bash scripts/package.sh` 生成扩展压缩包；
4. 上传构建产物，并创建对应的 GitHub Release、附带压缩包。

发布新版本：

```bash
# 先同步修改 manifest.json 和 package.json 的 version，例如 1.0.1
git add .
git commit -m "release: v1.0.1"
git tag v1.0.1
git push origin main
git push origin v1.0.1
```

也可以在 GitHub Actions 页面手动触发 `workflow_dispatch`，只生成并上传 artifact，不创建 Release。

## 贡献

欢迎提交 Issue 和 Pull Request。提交前请先运行：

```bash
npm run check
npm test
```

## 许可

本项目采用 [MIT License](LICENSE) 发布。

Copyright (c) 2026 li-qs

MIT 允许个人和商业使用、修改和再分发，但需保留版权声明和许可证文本。火山引擎机器翻译服务本身受其官方条款约束；本项目为个人开源项目，与火山引擎官方无关。
