# T3 Pixel Farm — 像素农场美术工艺、开源资产与 UI 组件工程指南

> 本指南沉淀了多 Agent 联合调研成果，指导 [apps/farm-web](../) 的像素视觉体系、开源资产选型与 React 19 + Tailwind v4 + PixiJS v8 组件实现。
> 设计铁律：**16-bit 精致立体像素工艺 + 100% 商用安全授权（CC0 / MIT / Apache-2.0 / SIL OFL） + 100% 绑定真实 T3 契约与命令（零摆设/零虚假数值）**。

## 1. 顶级像素农场标杆与视觉工艺规范

- **投影与构图（QQ 农场 2.5D × Fields of Mistria）**：`2:1` 等距菱形抬高地块（`64×32` 顶面 + `10px` 立体土沿）搭配 `3/4` 正面朝向的农作物、建筑与汉字名牌，兼顾 30+ 地块同屏空间感与极速扫描可读性。
- **色相偏移（Hue-Shifting）**：严格锁定左上角光源（315°/45°）；受光面偏暖黄/奶油色，阴影面偏冷紫/靛蓝/青绿；禁用纯黑 `#000000`。
- **低对比背景 + 高对比前景**：4 种草地变体保持柔和低对比（`#5AC54F` 基底），作物采用冷青暗部（`#134C4C`）与鲜活高光（`#D3FC7E`）自然跳出；运行中地块的湿土使用深梅紫（`#3B2434`）+ `1px` 冷蓝水光（`#8EA4B8`），一眼区分静止与执行态。
- **统一阴影层**：所有建筑、地块与作物的地面 AO 投影使用不透明 `#1A1932` 绘制于单一 `shadowLayer`（容器级 `alpha = 0.32`），零重影叠加。
- **PixiJS v8 像素锁死**：资产创建前强制设置 `TextureStyle.defaultOptions.scaleMode = "nearest"` 与 `TexturePool.textureOptions.scaleMode = "nearest"`，静态草地/鹅卵石广场/木栈道通过 `cacheAsTexture(true)` 合批为单次 Draw Call。

## 2. 商用安全开源资产与参考仓库清单

| 名称                                  | 链接                                                                                     | 协议              | 说明                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------- |
| **Ninja Adventure Asset Pack**        | https://github.com/pixel-boy/NinjaAdventure                                              | CC0 1.0           | `16×16` 完整村庄/地砖/围栏/9-slice UI/状态气泡          |
| **Kenney Pixel Farm & UI Suite**      | https://kenney.nl/assets/tiny-town · https://kenney.nl/assets/ui-pack-pixel-adventure    | CC0 1.0           | 1,000+ 模块化地砖、农庄建筑与像素 UI 边框               |
| **Cozy Farm 32×32 Pixel Tileset**     | https://kestrelwick.itch.io/cozy-farm-32x32-pixel-tileset                                | CC0 1.0           | 10 种作物 × 5 生长阶段 + 农舍/谷仓/池塘                 |
| **Screaming Brain Studios Iso Tiles** | https://opengameart.org/content/1000-isometric-floor-tiles                               | CC0 1.0           | 1,000+ 真 2:1 等距草地/土路/石板地砖                    |
| **Pocket Panels: Oak & Cream**        | https://sheetwise.itch.io/pocket-panels-oak-cream                                        | CC0 1.0           | 暖橡木 + 奶油羊皮纸 9-slice 面板套件                    |
| **Ark Pixel / Fusion Pixel 12px**     | https://github.com/TakWolf/ark-pixel-font · https://github.com/TakWolf/fusion-pixel-font | MIT / SIL OFL 1.1 | 商用免费全量中文像素字体（本项目已内嵌 Ark Pixel 12px） |
| **Pixelarticons**                     | https://github.com/halfmage/pixelarticons                                                | MIT               | 1,036 个 `24×24` 像素图标，原生 React 树摇组件          |
| **Pictogrammers Memory Icons**        | https://github.com/Pictogrammers/Memory                                                  | Apache-2.0 / MIT  | 651 个 `22×22` 复古 RPG/HUD 像素图标                    |
| **8bitcn/ui**                         | https://github.com/TheOrcDev/8bitcn-ui                                                   | MIT               | shadcn + Tailwind v4 像素组件行为范式                   |
| **pixi-tiledmap / @pixi/tilemap**     | https://github.com/riebel/pixi-tiledmap · https://github.com/pixijs/tilemap              | MIT               | PixiJS v8 等距地图与 GPU 合批 tilemap 运行时            |

> **授权避坑提示**：切勿在商用或公开 GitHub 仓库中使用 **Zpix**（商用收费 ~$1,000）、**Silver**（CC BY + $100k 上限）、**Sprout Lands / LimeZu / Sunnyside** 原始 PNG（禁止公开仓库再分发）或 **LPC**（CC-BY-SA/GPL 传染性协议）。

## 3. UI 组件与 T3 契约 1:1 绑定原则

- **Safari 兼容木框 9-slice**：采用步进像素木框 + 3×3 `crispEdges` 角铆钉与内凹羊皮纸槽（`.px-frame-wood` / `.px-frame-wood-dark` / `.px-frame-inset`），规避 WebKit SVG `border-image` 糊边。
- **混合排版规范**：短 HUD/标题/名牌严格使用 `12px`/`24px` 整数倍像素字体（`font-synthesis: none`）；长对话、Markdown、代码与 Diff 坚持无衬线/等宽清晰字体。
- **高对比安全破框**：权限审批（`pushHooks`、`fullAccessOverride`）、`userOnly` 密钥请求与报错卡片严格保持暗底高亮边框（`.safety-card` / `.safety-card-danger`），不做可爱化包装。
- **全元素真实映射**：湿土/洒水灯 = 运行中；邮局旗帜 = `hasPr` / PR 数；水车风轮 = `workflowsEnabled`；渡口灯塔 = 多机连接态（静默 `alwaysOn: false`）；农具房警灯 = `hostPressure`；蓝图卷轴 = `hasProposedPlan`；小地图 = 12–30+ 真实地块定位与视口框同步。
