export type Locale = "en" | "zh";
export type ThemeMode = "daylight" | "twilight";

export interface BuildingInfo {
  id: "watermill" | "post-office" | "pier" | "tool-shed";
  name: string;
  subtitle: string;
  badge: string;
  icon: string;
  description: string;
  highlights: string[];
}

export interface GuideStage {
  id: string;
  label: string;
  badge: string;
  bed: string;
  crop?: string;
  tone: "amber" | "sage" | "gold" | "sky" | "rose" | "slate";
  trigger: string;
  action: string;
}

export interface CopyBundle {
  metaTitle: string;
  nav: {
    manor: string;
    buildings: string;
    guide: string;
    mobile: string;
    download: string;
    github: string;
    daylight: string;
    twilight: string;
  };
  hero: {
    eyebrow: string;
    tagline: string;
    subline: string;
    downloadPrimary: string;
    downloadFallback: string;
    viewGithub: string;
    mobileCta: string;
    providersNote: string;
  };
  sandbox: {
    title: string;
    hint: string;
    needsYou: string;
    running: string;
    ripe: string;
    harvested: string;
    sfxOn: string;
    sfxOff: string;
    reset: string;
    plantBtn: string;
    questComplete: string;
    inspectorEmptyTitle: string;
    inspectorEmptyDesc: string;
    approveBtn: string;
    declineBtn: string;
    harvestBtn: string;
    retryBtn: string;
    finishNowBtn: string;
    plantHereBtn: string;
    buildingInspectTitle: string;
    openInAppNote: string;
    toastApproved: string;
    toastHarvested: string;
    toastPlanted: string;
    toastRetried: string;
    toastDeclined: string;
    toastCopied: string;
    stages: Record<string, string>;
  };
  buildingsSection: {
    kicker: string;
    title: string;
    subtitle: string;
    items: BuildingInfo[];
  };
  guideSection: {
    kicker: string;
    title: string;
    subtitle: string;
    triggerLabel: string;
    actionLabel: string;
    stages: GuideStage[];
    galleryTitle: string;
    galleryTabs: { id: string; label: string; caption: string; src: string }[];
  };
  mobileSection: {
    kicker: string;
    title: string;
    subtitle: string;
    pills: { title: string; detail: string }[];
    cta: string;
  };
  engineSection: {
    kicker: string;
    title: string;
    subtitle: string;
    cards: { tag: string; title: string; desc: string; stat: string }[];
  };
  downloadSection: {
    kicker: string;
    title: string;
    subtitle: string;
    releaseLoading: string;
    releaseFound: string;
    releaseLatestLink: string;
    copy: string;
    copied: string;
    desktop: {
      badge: string;
      title: string;
      desc: string;
      macArm: string;
      macIntel: string;
      win: string;
      linuxAppImage: string;
      linuxDeb: string;
      gatekeeperNote: string;
    };
    mobile: {
      badge: string;
      title: string;
      desc: string;
      androidApk: string;
      iosGuide: string;
    };
    vps: {
      badge: string;
      title: string;
      desc: string;
      guideLink: string;
    };
    source: {
      badge: string;
      title: string;
      desc: string;
      repoLink: string;
    };
  };
  footer: {
    tagline: string;
    builtOn: string;
    links: { label: string; href: string }[];
  };
}

export const COPY: Record<Locale, CopyBundle> = {
  en: {
    metaTitle: "Soutii — Control Your Coding Agents in a Living 2.5D Pixel-Art Manor",
    nav: {
      manor: "Play Manor",
      buildings: "Buildings",
      guide: "Field Guide",
      mobile: "Mobile",
      download: "Download",
      github: "GitHub",
      daylight: "Daylight",
      twilight: "Twilight",
    },
    hero: {
      eyebrow: "16-BIT MULTI-AGENT ORCHESTRATION",
      tagline: "Control your coding agents inside a living 2.5D pixel-art manor.",
      subline:
        "Every bed is a live thread. Every building is a real subsystem. Orchestrate Claude Code, Codex, OpenCode & ACP across Desktop, Web, iOS, and Android.",
      downloadPrimary: "Download for",
      downloadFallback: "Get Soutii Releases",
      viewGithub: "Star on GitHub",
      mobileCta: "iOS & Android",
      providersNote: "Works with Claude Code · Codex · OpenCode · ACP · MIT Open Source",
    },
    sandbox: {
      title: "PLAYABLE MANOR DEMO",
      hint: "Click any glowing plot, empty tilled bed, or building to try Soutii's real workflow right here.",
      needsYou: "Needs You",
      running: "Running",
      ripe: "Ripe",
      harvested: "Harvested",
      sfxOn: "SFX On",
      sfxOff: "SFX Off",
      reset: "Reset",
      plantBtn: "+ Plant",
      questComplete: "Manor Tended! All approvals cleared.",
      inspectorEmptyTitle: "Inspect a Bed or Building",
      inspectorEmptyDesc:
        "Click any crop bed in the paddock to approve commands, harvest ripe threads, revive errors, or plant a new task. Click the Watermill, Post Office, Pier, or Tool Shed to inspect each subsystem.",
      approveBtn: "Approve & Run",
      declineBtn: "Decline",
      harvestBtn: "Harvest & Settle",
      retryBtn: "Retry Thread",
      finishNowBtn: "Fast-Forward to Ripe",
      plantHereBtn: "Plant New Thread",
      buildingInspectTitle: "Manor Subsystem",
      openInAppNote:
        "In the real Soutii app, this opens the full chat, diff viewer & integrated terminal.",
      toastApproved: "Command approved — plot watered & running!",
      toastHarvested: "Thread harvested into a settled barn crate!",
      toastPlanted: "New agent thread planted in the paddock!",
      toastRetried: "Wilted thread revived and back in motion!",
      toastDeclined: "Command declined — waiting for new instruction.",
      toastCopied: "Copied to clipboard!",
      stages: {
        approval: "Needs Approval",
        working: "Running",
        ripe: "Ripe · Ready",
        wilted: "Error · Wilted",
        greenhouse: "Pinned · Greenhouse",
        worktree: "Git Worktree",
        snoozed: "Snoozed · Coldframe",
        settled: "Settled · Barn Crate",
        empty: "Empty Tilled Bed",
      },
    },
    buildingsSection: {
      kicker: "CHAPTER II · WORLD MAP",
      title: "Every Building Is a Real Subsystem",
      subtitle:
        "Zero decorative clutter. Clicking any building on the Manor map opens the real underlying T3 orchestration workspace.",
      items: [
        {
          id: "watermill",
          name: "Watermill",
          subtitle: "Workflows & Schedules",
          badge: "AUTOMATION",
          icon: "./assets/icons/watermill.png",
          description:
            "Keep recurring tasks, cron schedules, and multi-agent workflow scripts turning reliably in the background.",
          highlights: [
            "Cron & one-shot scheduled agent runs",
            "Live active workflow status badges",
            "Trigger or inspect outputs in one click",
          ],
        },
        {
          id: "post-office",
          name: "Post Office",
          subtitle: "Pull Requests & Reviews",
          badge: "GITHUB PRs",
          icon: "./assets/icons/post-office.png",
          description:
            "Watch linked pull requests, track CI checks, monitor review states, and jump straight into fixing failed checks.",
          highlights: [
            "Live PR check & approval counter badge",
            "Direct link from plot to PR & diff",
            "Zero tab-switching across 20+ repos",
          ],
        },
        {
          id: "pier",
          name: "Harbor Pier",
          subtitle: "Multi-Machine Environments",
          badge: "REMOTE SYNC",
          icon: "./assets/icons/pier.png",
          description:
            "Link your MacBook, studio workstation, and Linux VPS over encrypted pairing links and manage them from one Manor.",
          highlights: [
            "Connect local + VPS machines seamlessly",
            "QR & soutii:// one-tap mobile pairing",
            "Dedicated isolated ~/.soutii state dir",
          ],
        },
        {
          id: "tool-shed",
          name: "Tool Shed",
          subtitle: "Settings, Models & Themes",
          badge: "CONFIG",
          icon: "./assets/icons/tool-shed.png",
          description:
            "Configure providers, MCP servers, 11 languages, and 7 handcrafted themes including Daylight & Twilight Manor.",
          highlights: [
            "Claude Code, Codex, OpenCode & ACP",
            "Full 11-language UI (EN, 简体中文 & more)",
            "Custom Manor Light/Dark & font controls",
          ],
        },
      ],
    },
    guideSection: {
      kicker: "CHAPTER III · FIELD GUIDE",
      title: "Read 30 Parallel Threads in One Glance",
      subtitle:
        "Instead of scanning 30 identical sidebar rows, every bed material, crop stage, and particle encodes real orchestration state.",
      triggerLabel: "Triggered By",
      actionLabel: "1-Click Manor Action",
      stages: [
        {
          id: "approval",
          label: "Needs You",
          badge: "URGENT",
          bed: "./assets/farm/sprites/bed_tilled_dry.png",
          crop: "./assets/farm/sprites/crop_sprout.png",
          tone: "amber",
          trigger:
            "Agent pauses for shell approval, file write permission, or a clarifying question.",
          action: "Approve, decline, or send a quick inline reply without leaving the Manor.",
        },
        {
          id: "working",
          label: "Growing Live",
          badge: "ACTIVE",
          bed: "./assets/farm/sprites/bed_tilled_wet.png",
          crop: "./assets/farm/sprites/crop_growing.png",
          tone: "sage",
          trigger: "Agent is actively editing code, running tests, or coordinating subagents.",
          action: "Watch live tool activity, inspect streaming output, or jump into the terminal.",
        },
        {
          id: "ripe",
          label: "Ripe Harvest",
          badge: "READY",
          bed: "./assets/farm/sprites/bed_tilled_wet.png",
          crop: "./assets/farm/sprites/crop_ripe_sunflower.png",
          tone: "gold",
          trigger: "Turn completed cleanly with unread results or ready-to-review git changes.",
          action: "Review the diff in one click, open PR, or harvest & settle the thread.",
        },
        {
          id: "worktree",
          label: "Git Worktree",
          badge: "ISOLATED",
          bed: "./assets/farm/sprites/bed_worktree.png",
          crop: "./assets/farm/sprites/crop_ripe_pumpkin.png",
          tone: "sky",
          trigger:
            "Thread runs in its own isolated git worktree branch so parallel agents never collide.",
          action: "Inspect branch diff, merge back, or hand off worktree cleanly.",
        },
        {
          id: "greenhouse",
          label: "Pinned Greenhouse",
          badge: "PINNED",
          bed: "./assets/farm/sprites/bed_greenhouse.png",
          crop: "./assets/farm/sprites/crop_ripe_berries.png",
          tone: "sage",
          trigger: "Long-lived flagship thread pinned to the prime row for quick return.",
          action: "Always visible near the manor cottage with zero scrolling.",
        },
        {
          id: "wilted",
          label: "Wilted Error",
          badge: "ATTENTION",
          bed: "./assets/farm/sprites/bed_tilled_dry.png",
          crop: "./assets/farm/sprites/crop_wilted.png",
          tone: "rose",
          trigger: "Command exited non-zero, provider disconnected, or turn encountered an error.",
          action: "Inspect failing output immediately, roll back a checkpoint, or retry.",
        },
      ],
      galleryTitle: "REAL HIGH-DPI CAPTURES FROM THE LIVE APP",
      galleryTabs: [
        {
          id: "daylight",
          label: "Daylight Manor (EN)",
          caption: "18 parallel threads across 5 repos with inline Approval Plot Inspector.",
          src: "./assets/screens/manor-daylight.webp",
        },
        {
          id: "twilight",
          label: "Twilight Mode (EN)",
          caption:
            "Warm lantern cottages, golden fireflies & high-contrast Terraria-outlined plaques.",
          src: "./assets/screens/manor-twilight.webp",
        },
        {
          id: "zh-light",
          label: "简体中文 · 日间",
          caption: "Native Simplified Chinese terminology synced across all 11 i18n catalogs.",
          src: "./assets/screens/manor-zh-light.webp",
        },
        {
          id: "zh-guide",
          label: "简体中文 · 庄园图鉴",
          caption: "Built-in (?) Field Guide explaining every crop state & building at a glance.",
          src: "./assets/screens/manor-zh-guide.webp",
        },
      ],
    },
    mobileSection: {
      kicker: "CHAPTER IV · POCKET MANOR",
      title: "Tend Your Agents From Anywhere in Locked Landscape",
      subtitle:
        "Built with a native Capacitor 9 shell for iOS (SwiftPM) and Android APK — embedding the full 2.5D pixel manor with Dynamic Island safe-area ergonomics.",
      pills: [
        {
          title: "Locked Landscape Ergonomics",
          detail: "Full 2.5D paddock panorama with thumb-ready HUD & 36px touch halos.",
        },
        {
          title: "Native Haptics & Push Alerts",
          detail:
            "Tactile taps on plots & instant background notifications when an agent needs approval.",
        },
        {
          title: "One-Tap soutii:// Pairing",
          detail:
            "Open a pairing link from your Mac or VPS to authenticate straight into your Manor.",
        },
        {
          title: "Zero CocoaPods · Direct APK",
          detail: "Pure SwiftPM iOS project + standalone Android APK builds via GitHub Actions.",
        },
      ],
      cta: "Read Mobile Shell Guide",
    },
    engineSection: {
      kicker: "CHAPTER V · UNDER THE SOIL",
      title: "100% Real Orchestration Engine. Zero Toy Compromises.",
      subtitle:
        "Beneath the 16-bit pixel surface runs the complete T3 Code multi-agent kernel — nothing stripped, nothing faked.",
      cards: [
        {
          tag: "MULTI-PROVIDER",
          title: "Bring Every Coding Agent",
          desc: "Run Claude Code, Codex, OpenCode, and any ACP-compatible agent side-by-side in the same manor.",
          stat: "4+ Backends",
        },
        {
          tag: "ZERO-WAIT MEMORY",
          title: "Background Compaction & Rollback",
          desc: "Shadow compaction at 65% context, warm-cache idle compaction, and checkpoint rollback that rewinds Claude auto-memory too.",
          stat: "Zero Interruptions",
        },
        {
          tag: "GIT-NATIVE",
          title: "Worktrees, Diffs & Terminals",
          desc: "Every plot links straight to full-screen chat, rich syntax diffs, embedded PTY terminals, and one-click PR checks.",
          stat: "Full Dev Loop",
        },
        {
          tag: "SIDE-BY-SIDE SAFE",
          title: "100% Isolated Runtime",
          desc: "Uses com.soutii.manor, soutii://, and ~/.soutii — runs cleanly beside official T3 Code without ever touching ~/.t3.",
          stat: "Zero Conflicts",
        },
      ],
    },
    downloadSection: {
      kicker: "CHAPTER VI · THE DOWNLOAD TAVERN",
      title: "Choose Your Platform & Enter the Manor",
      subtitle:
        "Open-source under MIT. Run locally on your desktop, install on iOS & Android, or self-host on your own VPS.",
      releaseLoading: "Checking latest release on Re-Min/soutii...",
      releaseFound: "Latest Release",
      releaseLatestLink: "Browse all releases on GitHub",
      copy: "Copy",
      copied: "Copied!",
      desktop: {
        badge: "DESKTOP APP",
        title: "macOS · Windows · Linux",
        desc: "Native Electron shell bundling the local server, 2.5D Manor UI, terminals, and auto-updater wired to Re-Min/soutii.",
        macArm: "macOS Apple Silicon (.dmg)",
        macIntel: "macOS Intel (.dmg)",
        win: "Windows x64 (.exe)",
        linuxAppImage: "Linux x64 (.AppImage)",
        linuxDeb: "Linux Debian/Ubuntu (.deb)",
        gatekeeperNote: "Unsigned beta tip (macOS): right-click → Open, or run:",
      },
      mobile: {
        badge: "POCKET MANOR",
        title: "iOS & Android Native Shell",
        desc: "Locked-landscape Capacitor 9 native app with haptics, safe-area HUD, background alerts & soutii:// pairing.",
        androidApk: "Download Android APK",
        iosGuide: "iOS Build & Simulator Guide",
      },
      vps: {
        badge: "SELF-HOST VPS",
        title: "Host at Your Own Domain",
        desc: "Zero-dependency Linux x64 archive + Caddy HTTPS reverse proxy + systemd unit ready in 3 minutes.",
        guideLink: "Full VPS Deployment Guide",
      },
      source: {
        badge: "MIT OPEN SOURCE",
        title: "Hack & Build From Source",
        desc: "Fork, customize sprites with our nb3 16-bit pixel pipeline, or contribute directly on GitHub.",
        repoLink: "Explore Re-Min/soutii",
      },
    },
    footer: {
      tagline: "Control your coding agents inside a living 2.5D pixel-art manor.",
      builtOn: "MIT Licensed · Built on T3 Code · Crafted with 16-bit pixel art at soutii.com",
      links: [
        { label: "GitHub", href: "https://github.com/Re-Min/soutii" },
        { label: "Releases", href: "https://github.com/Re-Min/soutii/releases" },
        {
          label: "Mobile Shell",
          href: "https://github.com/Re-Min/soutii/blob/main/mobile-shell/README.md",
        },
        {
          label: "Self-Host VPS",
          href: "https://github.com/Re-Min/soutii/blob/main/deploy/soutii/README.md",
        },
        {
          label: "中文 README",
          href: "https://github.com/Re-Min/soutii/blob/main/README.zh-CN.md",
        },
        {
          label: "Contributing",
          href: "https://github.com/Re-Min/soutii/blob/main/CONTRIBUTING.md",
        },
      ],
    },
  },
  zh: {
    metaTitle: "Soutii — 在活着的 2.5D 像素庄园里，统筹你的全部编程智能体",
    nav: {
      manor: "庄园试玩",
      buildings: "四大建筑",
      guide: "作物图鉴",
      mobile: "移动端",
      download: "立即下载",
      github: "GitHub",
      daylight: "日间",
      twilight: "暮光",
    },
    hero: {
      eyebrow: "16-BIT 多智能体可视化调度",
      tagline: "在一座活着的 2.5D 像素庄园里，统筹你的全部编程智能体。",
      subline:
        "每一块田地都是一条真实会话，每一栋建筑都是一个真实功能模块。统一调度 Claude Code、Codex、OpenCode 与 ACP —— 全覆盖桌面端、Web、iOS 与 Android。",
      downloadPrimary: "下载",
      downloadFallback: "获取 Soutii 安装包",
      viewGithub: "前往 GitHub 点赞",
      mobileCta: "iOS 与 Android",
      providersNote: "支持 Claude Code · Codex · OpenCode · ACP · MIT 开源协议",
    },
    sandbox: {
      title: "可交互像素庄园试玩",
      hint: "直接点击围栏里的任意田地、空地木牌或四大建筑，现场体验 Soutii 的审批、播种与收获工作流。",
      needsYou: "待审批",
      running: "运行中",
      ripe: "可收获",
      harvested: "已入仓",
      sfxOn: "音效开",
      sfxOff: "音效关",
      reset: "重置庄园",
      plantBtn: "+ 种新任务",
      questComplete: "庄园打理完成！所有待审批任务已清零。",
      inspectorEmptyTitle: "点击任意田地或建筑",
      inspectorEmptyDesc:
        "点击围栏中的作物即可直接批准命令、收获成熟会话、重试报错任务，或点击空地木牌种下新线程；点击水车、邮局、码头或工具房即可查看对应的真实子系统。",
      approveBtn: "批准并继续运行",
      declineBtn: "拒绝命令",
      harvestBtn: "收获并归档",
      retryBtn: "重试修复线程",
      finishNowBtn: "快进至成熟",
      plantHereBtn: "在此播种新会话",
      buildingInspectTitle: "庄园真实子系统",
      openInAppNote: "在真实 Soutii 应用中，点击即可一键进入完整对话流、代码差异审阅与集成终端。",
      toastApproved: "命令已批准 —— 田地灌溉并恢复运行！",
      toastHarvested: "任务已收获并打包入仓！",
      toastPlanted: "新智能体会话已播种到田地！",
      toastRetried: "枯萎线程已救活，正在重新运行！",
      toastDeclined: "已拒绝该命令，等待新的指令。",
      toastCopied: "已复制到剪贴板！",
      stages: {
        approval: "待你审批",
        working: "运行中",
        ripe: "成熟待收",
        wilted: "出错枯萎",
        greenhouse: "置顶温室",
        worktree: "Git 工作树",
        snoozed: "暂缓冷棚",
        settled: "已归档木箱",
        empty: "待播种空地",
      },
    },
    buildingsSection: {
      kicker: "第二章 · 庄园世界地图",
      title: "每一栋建筑，都是一个真实子系统",
      subtitle:
        "拒绝纯摆设装饰。庄园地图上的四座核心建筑各自直连 T3 底层引擎的真实功能面板，点击即达。",
      items: [
        {
          id: "watermill",
          name: "水车工坊",
          subtitle: "工作流与定时任务",
          badge: "自动化",
          icon: "./assets/icons/watermill.png",
          description:
            "集中管理定时 Cron 巡检、周期脚本与多智能体编排工作流，让自动化在后台像水车一样稳定运转。",
          highlights: [
            "支持定时 Cron 与一次性计划任务",
            "实时显示运行中工作流计数徽章",
            "一键手动触发或查看执行记录",
          ],
        },
        {
          id: "post-office",
          name: "庄园邮局",
          subtitle: "Pull Requests 与审查",
          badge: "PR 追踪",
          icon: "./assets/icons/post-office.png",
          description:
            "统一盯防关联的 PR 检查项、CI 状态与代码审查进度，CI 失败一键跳回对应会话修复。",
          highlights: [
            "屋顶徽章实时汇总待审与通过数",
            "田地与 PR 双向直连，一键看 Diff",
            "同时跟进 20+ 仓库不再疯狂切标签",
          ],
        },
        {
          id: "pier",
          name: "河岸码头",
          subtitle: "多机互联与远程节点",
          badge: "多机协同",
          icon: "./assets/icons/pier.png",
          description:
            "把 MacBook、工作室主机与云端 Linux VPS 通过加密配对链接汇入同一座庄园，跨设备无缝调度。",
          highlights: [
            "本地电脑与远程 VPS 同屏管理",
            "扫码或 soutii:// 深链一键配对手机",
            "独立 ~/.soutii 运行目录互不干扰",
          ],
        },
        {
          id: "tool-shed",
          name: "木匠工具房",
          subtitle: "设置、模型与主题工坊",
          badge: "系统配置",
          icon: "./assets/icons/tool-shed.png",
          description:
            "一站式管理全部模型 Provider、MCP 工具服务器、11 种界面语言以及日间/暮光双态庄园主题。",
          highlights: [
            "无缝接入 Claude Code / Codex / OpenCode / ACP",
            "原生支持简体中文等 11 国语言",
            "内置 7 套主题与泰拉瑞亚风文字描边",
          ],
        },
      ],
    },
    guideSection: {
      kicker: "第三章 · 庄园图鉴",
      title: "一眼读懂 30 条并行会话的全部状态",
      subtitle:
        "告别 30 行长得一模一样的侧边栏列表——田地材质、作物生长阶段与粒子特效全部一一映射真实的引擎状态。",
      triggerLabel: "触发条件",
      actionLabel: "庄园一键操作",
      stages: [
        {
          id: "approval",
          label: "待你审批",
          badge: "需处理",
          bed: "./assets/farm/sprites/bed_tilled_dry.png",
          crop: "./assets/farm/sprites/crop_sprout.png",
          tone: "amber",
          trigger: "智能体在执行终端命令、修改敏感文件或等待你回答关键问题时暂停。",
          action: "在庄园检查器内直接点击批准/拒绝，或发一条快捷回复，无需切屏。",
        },
        {
          id: "working",
          label: "生机生长",
          badge: "运行中",
          bed: "./assets/farm/sprites/bed_tilled_wet.png",
          crop: "./assets/farm/sprites/crop_growing.png",
          tone: "sage",
          trigger: "智能体正在改代码、跑测试或并发调度子智能体干活。",
          action: "实时查看当前工具调用进度，随时切入终端或流式对话。",
        },
        {
          id: "ripe",
          label: "成熟丰收",
          badge: "待审阅",
          bed: "./assets/farm/sprites/bed_tilled_wet.png",
          crop: "./assets/farm/sprites/crop_ripe_sunflower.png",
          tone: "gold",
          trigger: "本轮任务顺利完成，产出未读结果或待确认的 Git 改动。",
          action: "一键打开代码差异审阅、发起 PR，或直接收获归档进谷仓。",
        },
        {
          id: "worktree",
          label: "Git 工作树",
          badge: "分支隔离",
          bed: "./assets/farm/sprites/bed_worktree.png",
          crop: "./assets/farm/sprites/crop_ripe_pumpkin.png",
          tone: "sky",
          trigger: "该线程运行在独立的 Git Worktree 分支目录，多任务并行零冲突。",
          action: "随时查看分支状态、合并回主线或交接工作树。",
        },
        {
          id: "greenhouse",
          label: "置顶温室",
          badge: "重点置顶",
          bed: "./assets/farm/sprites/bed_greenhouse.png",
          crop: "./assets/farm/sprites/crop_ripe_berries.png",
          tone: "sage",
          trigger: "你置顶保留的核心主线会话，放进精致玻璃温室重点照看。",
          action: "始终停驻前排最佳视野，零翻找秒切回。",
        },
        {
          id: "wilted",
          label: "枯萎告警",
          badge: "出错",
          bed: "./assets/farm/sprites/bed_tilled_dry.png",
          crop: "./assets/farm/sprites/crop_wilted.png",
          tone: "rose",
          trigger: "命令异常退出、测试失败或远端 Provider 连接中断。",
          action: "第一时间定位红灯田地，检查报错、回滚检查点或一键重试。",
        },
      ],
      galleryTitle: "真实桌面客户端 2× Retina 实机截图",
      galleryTabs: [
        {
          id: "zh-light",
          label: "简体中文 · 日间庄园",
          caption: "18 块多状态并行田地，右侧面板直接批准命令与发送回复。",
          src: "./assets/screens/manor-zh-light.webp",
        },
        {
          id: "zh-guide",
          label: "简体中文 · 暮光图鉴",
          caption: "按 ? 随时唤出庄园图鉴，17 种作物状态与四大建筑一目了然。",
          src: "./assets/screens/manor-zh-guide.webp",
        },
        {
          id: "daylight",
          label: "English · Daylight",
          caption: "羊皮纸温暖日间主题，柔和低饱和久看不累眼。",
          src: "./assets/screens/manor-daylight.webp",
        },
        {
          id: "twilight",
          label: "English · Twilight",
          caption: "暮光模式自动亮起小屋暖灯与萤火虫，夜间氛围拉满。",
          src: "./assets/screens/manor-twilight.webp",
        },
      ],
    },
    mobileSection: {
      kicker: "第四章 · 掌上庄园",
      title: "默认锁定横屏，随时随地巡田审批",
      subtitle:
        "基于 Capacitor 9 构建的真原生 iOS（纯 SwiftPM）与 Android APK 外壳 —— 完整内嵌 2.5D 像素庄园与灵动岛安全区适配。",
      pills: [
        {
          title: "默认横屏全景视野",
          detail: "打开即横屏铺满整座 2.5D 庄园，HUD 紧凑单行、触控热区 36px 不误触。",
        },
        {
          title: "原生触感反馈与后台推送",
          detail: "点击田地有细腻震动反馈，切后台时遇到智能体请求审批立刻发本地通知。",
        },
        {
          title: "soutii:// 一键安全配对",
          detail: "电脑或 VPS 生成配对链接，手机点开自动鉴权直达你的庄园。",
        },
        {
          title: "零 CocoaPods · 直出 APK",
          detail: "iOS 纯 SwiftPM 工程开箱即编译，Android APK 支持 GitHub Actions 一键出包。",
        },
      ],
      cta: "查看移动端部署与编译文档",
    },
    engineSection: {
      kicker: "第五章 · 土壤之下的硬核内核",
      title: "100% 完整保留专业多智能体引擎",
      subtitle: "像素庄园不是阉割版玩具皮——表层治愈直觉，底层是完整的 T3 Code 工业级编排管线。",
      cards: [
        {
          tag: "多引擎统一",
          title: "全主流智能体同屏调度",
          desc: "Claude Code、Codex、OpenCode 与任意 ACP 智能体自由混编，切换模型自动携带预算交接历史。",
          stat: "4+ 智能体内核",
        },
        {
          tag: "无感记忆管理",
          title: "后台预压缩 + 记忆同频回滚",
          desc: "65% 上下文后台静默预压缩、热缓存空闲整理；会话回滚检查点时自动撤回对应写入的记忆文件。",
          stat: "零打断体验",
        },
        {
          tag: "工程全链路",
          title: "Git 工作树、差异审阅与终端",
          desc: "任意一块田地都能秒切全屏对话流、逐行语法高亮 Diff、内置 PTY 终端与 PR 检查面板。",
          stat: "零功能删减",
        },
        {
          tag: "安全共存",
          title: "完全独立的数据与包体隔离",
          desc: "独立标识 com.soutii.manor、协议 soutii:// 与数据目录 ~/.soutii，与官方 T3 Code 并存零冲突。",
          stat: "绝不污染 ~/.t3",
        },
      ],
    },
    downloadSection: {
      kicker: "第六章 · 庄园驿站下载",
      title: "选择你的平台，立刻开启庄园",
      subtitle:
        "MIT 协议完全开源。支持全平台桌面安装、iOS/Android 掌上运行，以及私有 VPS 独立部署。",
      releaseLoading: "正在检测 Re-Min/soutii 最新版本...",
      releaseFound: "最新版本",
      releaseLatestLink: "前往 GitHub Releases 查看全部包体",
      copy: "复制",
      copied: "已复制！",
      desktop: {
        badge: "桌面客户端",
        title: "macOS · Windows · Linux",
        desc: "原生 Electron 桌面包，内置本地服务端、完整像素庄园、集成终端及指向 Re-Min/soutii 的自动更新。",
        macArm: "macOS Apple Silicon (.dmg)",
        macIntel: "macOS Intel (.dmg)",
        win: "Windows x64 (.exe)",
        linuxAppImage: "Linux x64 (.AppImage)",
        linuxDeb: "Linux Debian/Ubuntu (.deb)",
        gatekeeperNote: "macOS 未签名公测版提示：右键点击“打开”，或在终端执行：",
      },
      mobile: {
        badge: "移动端原生壳",
        title: "iOS & Android 掌上庄园",
        desc: "锁定横屏 Capacitor 9 原生应用，自带触感反馈、安全区 HUD、后台通知与 soutii:// 配对。",
        androidApk: "下载 Android APK",
        iosGuide: "iOS 真机 / 模拟器编译指南",
      },
      vps: {
        badge: "VPS 自托管",
        title: "部署到你自己的域名",
        desc: "零依赖 Linux x64 服务端归档 + Caddy 自动 HTTPS + systemd 守护进程，3 分钟上线。",
        guideLink: "查看完整 VPS 部署手册",
      },
      source: {
        badge: "MIT 开源源码",
        title: "从源码构建或二次创作",
        desc: "自由 Fork、用同套 16-bit 像素管线定制你的专属庄园，欢迎提 Issue 与 PR。",
        repoLink: "访问 Re-Min/soutii 仓库",
      },
    },
    footer: {
      tagline: "在一座活着的 2.5D 像素庄园里，统筹你的全部编程智能体。",
      builtOn: "MIT 开源协议 · 基于 T3 Code 构建 · 16-bit 像素庄园工艺 · soutii.com",
      links: [
        { label: "GitHub 仓库", href: "https://github.com/Re-Min/soutii" },
        { label: "版本下载", href: "https://github.com/Re-Min/soutii/releases" },
        {
          label: "移动端说明",
          href: "https://github.com/Re-Min/soutii/blob/main/mobile-shell/README.md",
        },
        {
          label: "VPS 自托管",
          href: "https://github.com/Re-Min/soutii/blob/main/deploy/soutii/README.md",
        },
        { label: "English README", href: "https://github.com/Re-Min/soutii/blob/main/README.md" },
        { label: "参与贡献", href: "https://github.com/Re-Min/soutii/blob/main/CONTRIBUTING.md" },
      ],
    },
  },
};
