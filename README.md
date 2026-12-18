# 注律 · LrcRuby

> 让每一行歌词，都有回响。

**注律 LrcRuby** 是一款面向 Windows、Linux 与 Android 的跨平台歌词工作台：本地离线生成粤拼 / 普通话拼音注音，支持 Google 免费翻译、微软 Azure Translator 与任意 OpenAI Chat Completions 兼容 API。界面采用清爽的亮 / 暗色自适应设计，桌面端为左右双栏，移动端自动切换为上下布局。

- GitHub：[MCdianhei/lrcruby](https://github.com/MCdianhei/lrcruby)
- 网页版：[mcdianhei.github.io/lrcruby](https://mcdianhei.github.io/lrcruby/)
- 下载：[GitHub Releases](https://github.com/MCdianhei/lrcruby/releases)
- X：[`@MCdianhei`](https://x.com/MCdianhei)

![普通文本注音工作台](docs/workbench-light.png)

![Google 免费翻译与 LRC 双行预览](docs/workbench-google-translation.png)

![LRC 双行歌词暗色模式](docs/workbench-lrc-dark.png)

## 核心功能

- **本地注音，零网络请求**
  - 普通话 → 粤拼：使用 `to-jyutping` 的词组级转换，处理常见多音字。
  - 普通话 → 拼音：使用 `pinyin-pro`，支持声调符号（`zhōng wén`）与数字声调（`zhong1 wen2`）。
  - 支持空格分隔 / 无空格连写；标点、英文、数字与换行保持原样。
  - 自定义粤拼覆盖词典，优先于内置词库，保存在本机。
- **免费 / 微软 / AI 双语翻译**
  - Google 免费模式无需 API Key，开箱即用；中文浏览器环境默认选中微软翻译。
  - 可切换 **微软翻译（Azure Translator F0）**：大陆网络通常可直接访问，需要免费 Azure Key。
  - 可切换 AI 模型模式，兼容 OpenAI Chat Completions 协议，可连接 DeepSeek、OpenAI、Ollama 或自建服务。
  - 内置中文 ↔ 英文、中文 → 日文、日文 → 中文、中文 → 韩文、自动检测 → 英文 / 中文等快捷模式。
  - 支持任意源语言 / 目标语言；多行歌词自动分段批量请求，严格保持行数一一对应。
  - 支持取消请求、错误提示、连通性测试；配置持久化在 `localStorage`。
- **LRC 双行生成**
  - 精准识别 `[02:53.038]`、`[02:53.03]` 等时间标签，以及单行多时间标签。
  - 保留 `[ti:]`、`[ar:]`、`[al:]`、`[by:]`、`[offset:]` 等元信息与所有原始行。
  - 自动识别「作词、作曲、编曲、演唱、制作、混音」等制作人员行，只保留原文，不生成附加行。
  - 生成行紧跟原文，并携带完全相同的时间标签。
- **文件工作流**
  - 通过系统对话框导入单个 / 多个 `.lrc` 文件。
  - 支持从文件管理器直接拖入 `.lrc` 文件（Tauri 原生 `tauri://drag-drop` 事件）。
  - 多文件自动进入批量队列，一键转换并导出到指定目录；网页版会自动打包为 ZIP 下载。
  - 预览区按时间戳、原文、制作人员、注音 / 译文分色显示。
- **网页版**
  - GitHub Pages 自动部署，浏览器打开即用。
  - 注音、翻译、单文件导出、批量 ZIP 下载均可用。
  - 浏览器不具备原生文件拖拽与目录写入能力，相关操作自动降级为文件选择器 / 下载。
- **细节体验**
  - 一键复制结果、复制 LRC、导出 `.lrc`，带「已复制」反馈。
  - 亮 / 暗色主题、响应式布局、键盘快捷键 `Ctrl / Cmd + Enter`。
  - 咖啡杯赞助弹窗，支持微信赞赏，并附 GitHub / X 链接。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 桌面 / 移动壳 | Tauri v2（Rust） |
| 网页版 | Vite 静态构建 + GitHub Pages |
| 前端 | Vue 3 Composition API + TypeScript + Vite |
| 样式 | Tailwind CSS v4 |
| 图标 | `@lucide/vue` |
| 注音 | `to-jyutping`、`pinyin-pro` |
| AI | Google 免费翻译 / Microsoft Azure Translator / OpenAI 兼容协议 |
| 测试 | Vitest |

## 目录结构

```text
lrcruby/
├─ src/
│  ├─ core/                  # 纯 TS 核心引擎，可复用到微信小程序
│  │  ├─ phonetic.ts         # 粤拼 / 拼音转换
│  │  ├─ translator.ts       # Google / 微软 / AI 批量翻译
│  │  └─ lrcParser.ts        # LRC 解析与双行生成
│  ├─ components/            # 工作台组件与弹窗
│  ├─ composables/           # 主题、词典、API 设置、Toast
│  ├─ services/              # Tauri 文件、剪贴板、外链适配
│  ├─ App.vue                # 单页工作台
│  └─ style.css              # Tailwind 与主题变量
├─ src-tauri/
│  ├─ capabilities/default.json
│  ├─ src/lib.rs             # 插件注册与拖入文件授权
│  └─ tauri.conf.json
├─ .github/workflows/
│  ├─ ci.yml                 # 单元测试、Web 构建与 Cargo check
│  ├─ pages.yml              # GitHub Pages 自动部署
│  └─ release.yml            # 桌面 / Android 构建与 Release
├─ scripts/
│  └─ setup-android-signing.mjs # CI 注入 Android release 签名
├─ public/
│  ├─ app-icon.svg
│  └─ sponsor-wechat.jpg     # 微信赞赏码
└─ docs/                     # README 截图
```

`src/core/` 不导入 `@tauri-apps/*`、Vue 或任何浏览器 DOM API。翻译网络层支持注入自定义 `Fetcher`，便于未来接入微信小程序的 `wx.request`。

## 本地开发

### 环境要求

- Node.js **20.19+**（推荐 22 / 24）与 npm
- Rust stable 与 Cargo（通过 [rustup](https://rustup.rs/) 安装）
- 各平台 Tauri v2 系统依赖

Linux 示例：

```bash
# Fedora
sudo dnf install webkit2gtk4.1-devel gtk3-devel libsoup3-devel \
  javascriptcoregtk4.1-devel librsvg2-devel

# Debian / Ubuntu
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

如果 `cargo check` 报 `glib-2.0`、`webkit2gtk-4.1` 或 `gobject-2.0` 未找到，通常是缺少上述 `*-devel` / `*-dev` 包。

### 安装与运行

```bash
npm install

# 浏览器内预览前端
npm run dev

# 启动 Tauri 桌面开发窗口
npm run tauri dev
```

Vite 固定使用 `http://localhost:1420`，与 `src-tauri/tauri.conf.json` 中的 `devUrl` 对应。

### 验证

```bash
npm test
npm run build
npm run build:web
cargo check --manifest-path src-tauri/Cargo.toml
```

- `npm test`：覆盖注音、LRC 解析、Google 免费翻译、微软翻译、AI 批量请求、取消与错误路径。
- `npm run build`：桌面 / Android 使用的 `vue-tsc` 类型检查 + Vite 生产打包。
- `npm run build:web`：GitHub Pages 子路径版本。
- `cargo check`：验证 Rust 端、Tauri v2 插件与 capability 权限配置。
- `.github/workflows/ci.yml`：每次推送 `main` 或 PR 自动运行以上检查。

## 翻译引擎与 API 配置

工作台参数栏可在 **Google 免费 / 微软翻译 / AI 模型** 之间切换。中文浏览器环境默认选中微软翻译。

### Google 免费翻译

- 无需 API Key，安装后即可使用。
- 使用 Google 公开翻译接口，输入文本会发送到 `translate.googleapis.com`。
- 适合快速翻译；这是公共免费接口，可能限流、变更或停止服务，不提供 SLA。
- 中国大陆网络可能无法直接访问，可切换到微软翻译。

### 微软翻译（Azure Translator F0）

- 使用官方 Azure Translator API，大陆网络通常可直接访问。
- 需要 Azure 账户与 Translator 资源。选择 **F0 免费层**，每月约 200 万字符免费额度。
- 在右上角设置中填写：
  - **Azure Translator Key**
  - **Region**：资源所在地，例如 `eastasia`、`japaneast`；全球资源可留空
  - **Endpoint**：默认 `https://api.cognitive.microsofttranslator.com`
- 官方 API 支持 CORS，可直接在网页版调用。
- 微软曾提供的 Edge 免 Key 接口已于 2026 年停用，因此目前稳定可用的微软方案是 Azure F0 Key。

### AI 模型

点击右上角齿轮进入「翻译 API 设置」。AI 配置仅写入当前设备的 `localStorage`，不会上传到任何中转服务器。

| 服务 | Base URL 示例 | 模型示例 | Key |
| --- | --- | --- | --- |
| DeepSeek | `https://api.deepseek.com` | `deepseek-chat` | 必填 |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | 必填 |
| Ollama | `http://localhost:11434/v1` | `qwen2.5:7b` | 可留空 |
| 自建兼容服务 | 你的服务地址 | 实际模型名 | 按服务要求 |

- Base URL 可写到 `/v1` 层级；若已包含 `/chat/completions` 会自动识别。
- 翻译请求从本机直接发往所填 API 地址。
- 若模型返回的行数与输入不一致，注律会拒绝写入 LRC 并给出错误提示，避免错行。

## 自定义粤拼词典

右上角「自定义粤拼词典」支持直接编辑或导入 JSON：

```json
{
  "香江": "hoeng1 gong1",
  "的士": "dik1 si2"
}
```

- 键可以是单字或词组，值使用空格分隔的粤拼音节。
- 自定义词条优先于内置词库。
- 词典只作用于粤拼模式，保存在 `localStorage`。

## LRC 处理规则

```text
[ti:歌名]
[ar:歌手]
[00:00.00]作词：某人
[00:04.80]晚风轻轻吹过海港
[00:09.60][00:21.60]灯火在远处摇晃
```

生成后：

```text
[ti:歌名]
[ar:歌手]
[00:00.00]作词：某人
[00:04.80]晚风轻轻吹过海港
[00:04.80]maan5 fung1 heng6 heng1 ceoi1 gwo3 hoi2 gong2
[00:09.60][00:21.60]灯火在远处摇晃
[00:09.60][00:21.60]dang1 fo2 zoi6 jyun5 cyu3 jiu4 fong2
```

- 制作人员行只保留原文。
- 空行原样保留，不生成无效附加行。
- 原始换行风格（LF / CRLF）与末尾换行会尽量保留。

## 打包

### 网页版 / GitHub Pages

网页版地址：<https://mcdianhei.github.io/lrcruby/>

本地构建：

```bash
npm run build:web
```

该命令使用 `--mode github-pages`，Vite 的 `base` 会设为 `/lrcruby/`。如果 fork 后的仓库名不同，请同步修改 `vite.config.ts` 中的 GitHub Pages 子路径。

推送 `main` 后，`.github/workflows/pages.yml` 会自动构建并部署。首次部署如果失败，请到仓库 **Settings → Pages**，将 **Source** 设为 **GitHub Actions** 后重新运行工作流。

### Windows / Linux 桌面端

在目标系统上执行：

```bash
npm run tauri build
```

安装包输出在：

- Linux：`src-tauri/target/release/bundle/`
- Windows：`src-tauri/target/release/bundle/`

Tauri 仍建议在目标操作系统上构建；跨平台交叉编译需要额外配置系统工具链。

### Android

1. 安装 Android Studio、Android SDK、NDK，并配置 `ANDROID_HOME` / `NDK_HOME`。
2. 添加 Android Rust target：

```bash
rustup target add aarch64-linux-android armv7-linux-androideabi \
  i686-linux-android x86_64-linux-android
```

3. 初始化 Android 工程（只需一次，生成 `src-tauri/gen/android`）：

```bash
npm run android:init
```

4. 开发与打包：

```bash
# 真机 / 模拟器调试
npm run android:dev

# 构建 debug APK（无需签名，可直接安装测试）
npm run android:build:debug

# 构建 release APK（需要签名配置）
npm run android:build
```

Android 上不支持桌面式文件拖拽，请使用「导入 .lrc」文件选择器。

### Android 签名

正式版 APK 必须使用固定签名，否则无法覆盖安装后续版本。**请备份 keystore 与密码，丢失后无法更新已发布应用。**

1. 生成 keystore（一次性）：

```bash
keytool -genkeypair -v \
  -keystore ~/lrcruby-release.jks \
  -alias lrcruby \
  -keyalg RSA -keysize 2048 -validity 10000
```

2. 初始化 Android 工程后，创建 `src-tauri/gen/android/keystore.properties`：

```properties
keyAlias=lrcruby
password=你的密码
storeFile=/绝对路径/lrcruby-release.jks
```

3. 让生成的 Gradle 工程读取签名配置（GitHub Actions 会自动执行）：

```bash
node scripts/setup-android-signing.mjs
```

4. 重新构建：

```bash
npm run android:build
```

#### GitHub Actions 签名

在仓库 **Settings → Secrets and variables → Actions** 添加：

| Secret | 内容 |
| --- | --- |
| `ANDROID_KEY_BASE64` | keystore 的 Base64 文本 |
| `ANDROID_KEY_ALIAS` | `lrcruby`（或你创建时的 alias） |
| `ANDROID_KEY_PASSWORD` | keystore 与 key 的密码 |

Linux / macOS 生成 Base64：

```bash
base64 -w 0 ~/lrcruby-release.jks > keystore.b64
```

Windows PowerShell：

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\lrcruby-release.jks")) | Set-Content keystore.b64
```

配置三个 Secret 后，Release 工作流会自动构建 **release 签名** 的 Universal 与 Arm64 APK。未配置时自动回退为 debug 签名 APK，便于安装测试。

发布新版本时请同时递增 `src-tauri/tauri.conf.json` 中的 `bundle.android.versionCode`，否则 Android 可能拒绝覆盖安装。

### GitHub Release

推送 `v*` 标签会触发 `.github/workflows/release.yml`：

```bash
git tag v0.1.1
git push origin v0.1.1
```

工作流会构建并附加：

- Linux `.deb` / `.AppImage`
- Windows NSIS `.exe`
- Android **Universal APK**
- Android **Arm64 APK**

Android 只保留 Universal 与 Arm64 两种产物，减少构建时间与下载体积。

## Tauri 配置与权限

- 窗口标题：`注律 · LrcRuby`
- 原生拖拽：`src-tauri/tauri.conf.json` → `app.windows[0].dragDropEnabled: true`
- 权限：`src-tauri/capabilities/default.json`
  - `dialog:default`
  - `fs:default` + `fs:allow-read-text-file` + `fs:allow-write-text-file`
  - `clipboard-manager:allow-write-text` / `allow-read-text`
  - `opener:default`
- 拖入文件通过 Rust 命令 `allow_dropped_paths` 按次加入 fs scope；相比开放整个磁盘更克制。

## 赞助收款码替换

点击右上角咖啡杯打开赞助弹窗。当前已接入微信赞赏码：

1. 微信赞赏码位于 `public/sponsor-wechat.jpg`。
2. 替换该图片后重新运行 `npm run build` 或 `npm run tauri build`。
3. GitHub 与 X 链接已指向真实地址，可在 `src/components/SponsorModal.vue` 的 `links` 数组中维护。

- GitHub：[MCdianhei/lrcruby](https://github.com/MCdianhei/lrcruby)
- X：[`@MCdianhei`](https://x.com/MCdianhei)

## 隐私说明

- 粤拼、拼音、LRC 解析与双行拼接全部在本机完成。
- Google 免费翻译模式会将待翻译文本发送到 `translate.googleapis.com`。
- 微软翻译模式会将待翻译文本发送到 `api.cognitive.microsofttranslator.com`（或你填写的 Azure Endpoint）。
- AI 模型模式会将待翻译文本发送到你自行配置的 API 地址。
- API Key、模型、翻译引擎选择与自定义词典仅保存在本机 `localStorage`，不经过注律的中转服务器。
- 请仅使用你信任的翻译服务。

## 可复用核心

`src/core/lrcParser.ts` 与 `src/core/translator.ts` 不依赖 UI。若迁移到微信小程序：

- 直接复制 `src/core/`。
- 为翻译模块注入基于 `wx.request` 的 `Fetcher`。
- 用小程序文件 API 替换 `src/services/` 中的 Tauri 文件适配层。

---

**注律 LrcRuby** · 离线注音，双语歌词。
