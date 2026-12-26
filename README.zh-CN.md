<p align="center">
  <a href="https://soutii.com">
    <img src="./.github/readme/soutii-logo.png" width="128" height="128" alt="Soutii 像素庄园徽标" />
  </a>
</p>

<h1 align="center">
  <a href="https://soutii.com">
    <img src="./.github/readme/soutii-wordmark.png" width="255" height="100" alt="Soutii" />
  </a>
</h1>

<p align="center">
  <strong>在一座活着的 2.5D 像素庄园里，统筹你的全部编程智能体。</strong><br />
  统一调度 Claude Code、Codex、OpenCode 与任意 ACP 智能体 —— 全面覆盖 macOS、Windows、Linux、Web、iOS 与 Android。
</p>

<p align="center">
  <a href="./README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  <a href="https://github.com/Re-Min/soutii/releases"><strong>版本下载</strong></a> ·
  <a href="https://soutii.com">官网</a> ·
  <a href="./mobile-shell/README.md">iOS 与 Android</a> ·
  <a href="./deploy/soutii/README.md">VPS 自托管部署</a> ·
  <a href="./docs/README.md">完整文档</a> ·
  <a href="./CONTRIBUTING.md">参与贡献</a>
</p>

<p align="center">
  <a href="https://github.com/Re-Min/soutii/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-2B3D2F?style=flat-square" alt="MIT 开源协议" /></a>
  <img src="https://img.shields.io/badge/desktop-macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-7B5434?style=flat-square" alt="桌面平台" />
  <img src="https://img.shields.io/badge/mobile-iOS%20%C2%B7%20Android%20APK-3B5873?style=flat-square" alt="移动平台" />
  <img src="https://img.shields.io/badge/i18n-11%20%E7%A7%8D%E8%AF%AD%E8%A8%80-5D7A52?style=flat-square" alt="11 种语言" />
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/manor-twilight.png" />
    <source media="(prefers-color-scheme: light)" srcset="./.github/readme/manor-daylight.png" />
    <img src="./.github/readme/manor-daylight.png" width="100%" alt="Soutii 2.5D 像素庄园界面" />
  </picture>
</p>

> **每一块田地都是一条真实会话，每一栋建筑都是一个真实功能模块。**
> 同时跑 10～30 个 AI 编程任务时，传统的纯文本列表很快会让人信息过载。**Soutii** 将整个工作区映射为一座高密度、低饱和、2:1 斜侧视角的 **16-bit 2.5D 像素庄园** —— 审批卡点、运行进度、Git 工作树、PR 状态与多机节点一眼尽收眼底，同时**100% 完整保留底层多智能体引擎的所有专业能力**（差异审阅、集成终端、回滚检查点、跨模型交接、子智能体、MCP 与工作流）。

---

## 视觉实拍

### 日间与暮光双主题 + 全套中文界面

内置专属羊皮纸与暮光双态 **Manor 庄园主题**（随系统深浅色自动切换），同时保留 6 套预设主题与包含**简体中文**在内的 11 语种完整本地化。

<table>
  <tr>
    <td width="50%">
      <img src="./.github/readme/manor-zh-light.png" alt="Soutii 中文日间庄园与地块检查器" />
      <p align="center"><sub><strong>简体中文 · 日间庄园</strong> · 面板内直接批准/拒绝、查看差异与发送快速回复</sub></p>
    </td>
    <td width="50%">
      <img src="./.github/readme/manor-zh-guide.png" alt="Soutii 中文暮光庄园与庄园图鉴" />
      <p align="center"><sub><strong>简体中文 · 暮光庄园与图鉴 (<code>?</code>)</strong> · 17 种作物状态与四大建筑一目了然</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./.github/readme/manor-daylight.png" alt="Soutii 英文日间庄园" />
      <p align="center"><sub><strong>English Daylight</strong> · 18 块多状态田地、温室与小地图联动</sub></p>
    </td>
    <td width="50%">
      <img src="./.github/readme/manor-twilight.png" alt="Soutii 英文暮光庄园" />
      <p align="center"><sub><strong>English Twilight</strong> · 暮光灯火、萤火虫氛围与高对比度石板 HUD</sub></p>
    </td>
  </tr>
</table>

### 原生横屏 iOS & Android App 壳（`mobile-shell/`）

基于 **Capacitor 9**（iOS 纯 SwiftPM 零 CocoaPods；Android Gradle 9）原生锁定**横屏体验**，完整内嵌 2.5D 像素庄园，深度适配灵动岛与底部安全区、真机触感反馈、后台本地通知以及 `soutii://` / `t3code://` 扫码配对直连。

<p align="center">
  <img src="./.github/readme/mobile-showcase.png" width="100%" alt="Soutii 在 iPhone 17 锁定横屏下的日间与暮光实机模拟图" />
</p>

---

## 庄园元素与真实管线的严格映射

Soutii 庄园里的每一个视觉细节都绑定真实状态，不做纯装饰摆设：

| 庄园视觉元素               | 对应的真实系统状态                                           | 一键可执行的操作                                       |
| -------------------------- | ------------------------------------------------------------ | ------------------------------------------------------ |
| **向日葵 + `!` 警报灯**    | 会话卡在 **待批准 / 待输入 / 访客请求**                      | 在检查器内直接「批准 / 拒绝」或回复（按 `N` 依次跳转） |
| **生长嫩芽与光点**         | 智能体正在 **运行中** 或 **初始化工作树**                    | 查看运行中终端、本地开发服务或子任务状态               |
| **金黄成熟作物**           | **待验收（新完成）**，等待你查看改动                         | 打开代码差异、验收成果或一键收尾装箱                   |
| **玻璃温室大棚**           | **已置顶**重点任务或 **待审阅方案**                          | 始终优先排布在庭院最前排                               |
| **木框工作树花坛**         | 独立 **Git Worktree** 分支                                   | 直达差异面板、独立终端或外部编辑器                     |
| **保温冷床**               | **已暂缓（Snoozed）**，到期自动唤醒                          | 顶部 HUD 随时显隐切换，到期自动浮现提醒                |
| **水车磨坊（工作流）**     | **Workflows 工作流** 与 **定时任务**                         | 查看自动化任务流水线与定时触发状态                     |
| **运河码头与灯塔（环境）** | **Environments 多机环境**（本机 / 局域网 / Tailscale / VPS） | 按机器筛选庭院，或配对连接新电脑                       |
| **邮局与蓝邮筒（PR）**     | **Pull Requests**、CI 检查与访客消息                         | 一眼发现失败或已通过审批的 PR 并直达对应会话           |
| **木工坊与烟囱（设置）**   | **Settings 设置**、模型提供商、MCP 状态与主机负载            | 排查提供商认证、MCP 报错与 CPU/内存压力                |

### 核心特性

- **直连你自己的订阅。** 不转售 Token，直接驱动本机已登录的 Claude Code、Codex、OpenCode、Antigravity、Kiro 及任意 [ACP](./docs/user/providers-acp.md) 智能体。
- **高密度 30 格庭院管理。** 支持「自动 / 项目 / 会话」粒度切换、实时搜索（`/`）、按状态筛选、多选批量操作（批量收尾、暂缓、置顶、归档）与可点击小地图导航。
- **完备的上下文与记忆管理。** 保留后台预压缩、空闲压缩、跨模型预算交接、检查点连带记忆回滚与跨会话全文检索。
- **零妥协保留全部专业视图。** 单击地块在庄园内快速处置，双击或按 `Enter` 无缝切入完整对话、差异审阅、终端、文件预览、内嵌浏览器与 PR 审阅台。
- **彻底隔离的独立品牌运行态。** 独立数据目录（`~/.soutii`）、独立应用标识（`com.soutii.manor`）、独立协议（`soutii://`）与独立更新源（`Re-Min/soutii`），可与上游 T3 Code 安全共存互不串库。

---

## 系统架构

```mermaid
flowchart LR
  subgraph Agents["本地或远端编程智能体"]
    CC["Claude Code"]
    CX["Codex CLI"]
    ACP["OpenCode / ACP / MCP"]
  end

  subgraph Core["Soutii 服务端 (apps/server · SQLite + Effect)"]
    ORCH["编排引擎 v2 与状态投影"]
    AUTH["DPoP 鉴权 / 配对与 CORS"]
    GIT["Git 工作树、差异与终端"]
  end

  subgraph Clients["全平台客户端 (2.5D 像素庄园 + 完整工作台)"]
    DESK["桌面端 (Electron · macOS / Win / Linux)"]
    WEB["Web 静态端 (soutii.com · PWA)"]
    MOB["原生移动端 (Capacitor 9 · iOS & Android APK)"]
  end

  Agents <--> ORCH
  ORCH <--> GIT
  ORCH <--> AUTH
  AUTH <--> DESK
  AUTH <--> WEB
  AUTH <--> MOB
```

---

## 快速开始

### 1. 桌面端（macOS / Windows / Linux）

前往 **[GitHub Releases（`v0.1.17-beta.1`）](https://github.com/Re-Min/soutii/releases/tag/v0.1.17-beta.1)** 或 **[soutii.com/#download](https://soutii.com/#download)** 直接下载各平台安装包（`.dmg` / `.exe` / `.AppImage` / `.deb` / Android `.apk` / iOS `.ipa` / VPS 服务端包），也可以从源码启动或本地打包：

```bash
git clone https://github.com/Re-Min/soutii.git
cd soutii
vp install
vp run dev
```

在 Apple Silicon Mac 上本地打包 `.dmg` 安装器：

```bash
TMPDIR=/tmp T3CODE_WEB_SOURCEMAP=0 T3CODE_DESKTOP_UPDATE_REPOSITORY="Re-Min/soutii" \
  node scripts/build-desktop-artifact.ts --platform mac --target dmg --arch arm64
```

### 2. 原生移动端（iOS 与 Android APK）

详细说明见 [mobile-shell/README.md](./mobile-shell/README.md)。

```bash
# 构建生产 Web 资产并同步到 iOS / Android 原生壳
T3CODE_WEB_SOURCEMAP=0 vp run --filter @t3tools/web build
node scripts/apply-web-brand-assets.ts production apps/web/dist
cd mobile-shell && npm install && npm run sync:all

# 在 Xcode 中打开（零 CocoaPods，可直接运行在模拟器或你的真机 iPhone）
npm run ios:open

# 或编译 Android APK（需要 JDK 21 + Android SDK）
cd android && ./gradlew assembleRelease
```

### 3. 官方网站（`soutii.com`）与自有域名 / VPS 自托管

- **16-bit 游戏化官网**：延续同套像素庄园管线，内置可交互试玩 2.5D 庄园、日间/暮光双态天空、中英双语切换与平台自动识别下载驿站，源码见 [website/README.md](./website/README.md)。
- **VPS 自托管**：[deploy/soutii/README.md](./deploy/soutii/README.md) 提供了完整的 `systemd` + `Caddy` 自动 HTTPS 反代与静态前端部署套件。

---

## 运行态与品牌隔离说明

| 配置项                  | Soutii 独立配置                                                   |
| ----------------------- | ----------------------------------------------------------------- |
| 应用名称                | `Soutii`                                                          |
| Bundle / Application ID | `com.soutii.manor`                                                |
| 深度链接协议            | `soutii://`（同时兼容 CLI 输出的 `t3code://pair?pairingUrl=...`） |
| 默认数据目录            | `~/.soutii`                                                       |
| 发版与更新源            | `Re-Min/soutii`                                                   |
| 托管域名                | `https://soutii.com`                                              |

---

## 致谢、开源协议与商标声明

- **源代码协议**：[MIT License](./LICENSE)。
- **上游归属与非官方声明**：**Soutii** 是基于 T3 Tools, Inc. 以 MIT 协议开源的 [T3 Code](https://github.com/pingdotgg/t3code) 源代码构建的**独立非官方分支项目**，与 T3 Tools, Inc. **无任何隶属、背书或官方关联关系**。本项目已完整替换品牌名称、图标、包标识与视觉资产，详见 [TRADEMARK.md](./TRADEMARK.md)。
- **像素庄园美术与管线致谢**：2:1 斜侧像素场景与角色工作流致谢开源项目 [cayden970207/nb3-pixel-scene-craft](https://github.com/cayden970207/nb3-pixel-scene-craft) 与 [nb3-pixel-character-craft](https://github.com/cayden970207/nb3-pixel-character-craft)（CC0 素材 / MIT 管线）。
