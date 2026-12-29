# 开发文档

本文面向开发者和维护者。安装与使用说明请见 [README.md](README.md)。

## 本地开发

要求：

- Chrome 116 或更高版本
- Node.js 20 或更高版本

项目使用原生 JavaScript + Manifest V3，没有构建步骤和第三方运行时依赖。

从源码加载：

```bash
git clone https://github.com/li-qs/chrome-ex-translate.git
cd chrome-ex-translate
```

打开 `chrome://extensions`，开启“开发者模式”，点击“加载已解压的扩展程序”，选择仓库根目录。修改源码后，在 `chrome://extensions` 点击扩展的刷新按钮；修改 Service Worker 后建议关闭并重新打开面板。

常用命令：

```bash
npm run check   # 语法检查所有源码
npm test        # Node 内置测试运行器，48 个单元测试
npm run package # 生成本地安装包 dist/volc-translate-<version>.zip
```

测试覆盖：

- 火山引擎 V4 签名：与官方 Python SDK `SignerV4` 在固定时间、固定请求体下生成的签名逐字节一致；
- 请求体构造（自动检测不发送 `SourceLanguage`）、响应解析、错误码、超时、取消、网络失败；
- 语言表、语言方向、音标判定；
- 设置读写（含自动清空开关）、截断、密钥掩码；
- 扩展后台的消息路由、缓存、右键菜单、划词内容暂存、音标查询；
- 面板关闭时清空会话的端口生命周期逻辑。

## 目录结构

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

## 接口说明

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
