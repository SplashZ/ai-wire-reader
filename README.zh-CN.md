<div align="center">

<h1>ai-wire-reader</h1>

<p>
  <strong>面向 <a href="https://github.com/SplashZ/ai-wire">ai-wire</a> 生成的 Markdown 简报打造的只读、零侵入投研阅览台与跨日检索中心。</strong>
</p>

[![配套项目: ai-wire](https://img.shields.io/badge/%E9%85%8D%E5%A5%97%E9%A1%B9%E7%9B%AE-ai--wire-0EA5E9?style=flat-square)](https://github.com/SplashZ/ai-wire)
[![Vite 6](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=0f172a)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square)](LICENSE)

<p>
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

</div>

---

## 为什么做 `ai-wire-reader`？

[`ai-wire`](https://github.com/SplashZ/ai-wire) 刻意保持为纯净、零依赖的 Agent Skill，将每日盘前/午盘/盘后及休市简报归档为纯 Markdown（`reports/YYYY-MM-DD.md`）。

`ai-wire-reader` 是与它完全解耦的独立配套 Web 阅览器：**严格只读、绝不修改原始 `.md` 文件、不改动 Skill 任何代码**，把结构化简报实时升级为高对比度投研终端界面，并补齐跨日标的追踪、实时热刷新与多端阅读体验。

---

## 界面实拍

### 1. 午盘多时段实战视图与右侧时间轴定位
同一交易日自动按 `全部时段 / 1 盘前 / 2 午盘休市 / 3 盘后` 拆分 Tab，顶部醒目呈现 13:00 开盘前结论、无损保留原样标签与右上角 `#序号 · 时间戳` 徽章的 P0 卡片、紧凑去重的可点击产业链快捷追踪芯片，以及右侧实时跟随的**时间轴速览**栏。

<p align="center">
  <img src="docs/assets/preview-midday.png" alt="ai-wire-reader 午盘多时段实战截图" width="100%" />
</p>

### 2. 双休 / 节假日全天联览与休市前瞻视图
多时段日报默认开启「全部时段」整日联览（支持一键切换「整日原味 MD」），完整呈现复市开盘总览、含休市说明的美港股外盘风向标（支持红涨绿跌 / 绿涨红跌切换）、左侧按月折叠归档栏与右侧跨时段交互时间轴。

<p align="center">
  <img src="docs/assets/preview-offmarket.png" alt="ai-wire-reader 休市前瞻实拍截图" width="100%" />
</p>

### 3. 跨日标的催化时间线
点击任意公司/股票代码芯片（或按 `Ctrl+K` 检索）即可按时间轴回溯该标的在所有历史简报中的催化脉络，一键跳回对应原简报。

<p align="center">
  <img src="docs/assets/preview-search-timeline.png" alt="ai-wire-reader 跨日标的催化时间线截图" width="100%" />
</p>

---

## 核心特性

- **严格只读、零侵入**：默认不写死任何路径，打开即由用户自行选择或输入 `reports/` 目录，绝不污染原始 Markdown 归档。
- **网页内秒开本地目录浏览器**：入口页、顶部栏和侧边栏均提供目录加载入口；点击「选择本地文件夹…」直接呼出内置本地目录浏览器（彻底避免后台守护进程下系统弹窗卡死，支持手机局域网浏览），自动标出「含 N 份简报」或「含 `reports/`」的文件夹，选中项目根目录时自动定位其下 `reports/` 子目录，并本地记忆最近目录。
- **零丢字、零重复渐进式语义渲染**：
  - 自动按 `全部时段 / 盘前 / 午盘休市 / 盘后 / 休市前瞻` 拆分为当日多时段 Tab，多时段文件默认整日完整联览，避免遗漏早先时段。
  - 原样保留各区块基准副标题、P0 方括号限定语、多链接来源行、嵌套列表/表格、P1 细分分类名与港股休市标注；将顶部开盘结论、美/港股外盘风向标、**P0 硬核催化卡片**（附右上角 `#序号 · ⏱ 时间戳` 徽章与信息差三级视觉权重）、紧凑 **P1 重点跟踪**、主线演进串联与底部降噪统计升级为高可读卡片。
  - 任何大模型偶发格式变动或自由段落，原位回退给 `react-markdown + remark-gfm` 渲染，**100% 零丢字、零重复**；随时按 `M` 一键切换「语义卡片视图 / 整日原味 MD」。
- **右侧交互式时间轴定位栏**：宽屏固定显示右侧时间轴（窄屏自动收起为右下角毛玻璃悬浮胶囊抽屉），按时段串联每条 P0 精确时间戳（当日显示 `HH:MM`、跨日自动带月日 `MM-DD HH:MM`）与 2 行标题速览，附带 `P1` / `主线串联` 快捷入口；采用单调 `rAF` 滚动追踪（0 回跳）+ 点击平滑定位与青色光环脉冲高亮，按 `T` 一键显隐。
- **跨日检索与点击标的查时间线**：按 `Ctrl+K`（或直接点击 P0 卡片/外盘风向标中的任意公司与股票代码芯片，如 `寒武纪 688256`、`NVDA`），立刻查看该标的在所有历史简报中的催化时间线；支持组合筛选时段、上/中/下游环节、信息差等级与辟谣/反转，并同步 URL 支持浏览器前进/后退。
- **增量内存索引与非侵入式 SSE 热刷新**：服务端按 `(mtimeMs, size)` 增量缓存解析结果，文件变更时仅重解析改动文件；针对 Windows `fs.watch` 做 300ms 尾防抖 + 25 秒 SSE 心跳；`ai-wire` 写入新简报时当前页原地平滑刷新，浏览历史日期时弹出非侵入式顶部跳转胶囊。
- **交易员细节打磨**：默认暗黑投研终端风 + 一键切明亮模式；默认 A 股 **红涨绿跌** + 一键切美港股 **绿涨红跌**（附显式 `+`/`-`、`▲`/`▼` 与 `tabular-nums`）；移动端抽屉导航 + `npm run dev:lan` 局域网手机浏览；支持 `npm run build:static` 一键静态导出部署。

---

## 快速上手

> **上游数据依赖 [`ai-wire`](https://github.com/SplashZ/ai-wire)**：本项目是 [`ai-wire`](https://github.com/SplashZ/ai-wire) 的专属只读可视化阅览端，专门解析其归档的 `reports/YYYY-MM-DD.md` 简报。如果你尚未安装简报抓取 Skill，请先前往 **[`ai-wire`](https://github.com/SplashZ/ai-wire)**（支持 Antigravity / Claude Code / Codex）生成本地 `reports/` 目录。

### 1. 运行前提
- **已使用 [`ai-wire`](https://github.com/SplashZ/ai-wire) 生成的简报目录**（含 `reports/YYYY-MM-DD.md`）。
- **Node.js 20+**（已在 Node.js 22 实测通过）。

### 2. 两步联动使用
1. **在 [`ai-wire`](https://github.com/SplashZ/ai-wire) 中生成简报**：日常发一句 `盘前` / `午盘` / `盘后` / `休市`，简报会自动归档到 `<你的工作区>/reports/YYYY-MM-DD.md`。
2. **一键启动 `ai-wire-reader`**：
   - **Windows**：直接双击根目录的 **`start.bat`**（或在终端运行 `.\start.bat`）
   - **macOS / Linux**：终端运行 **`./start.sh`**
   - 首次启动自动安装依赖并构建，端口 `5188` 若被占用会自动探测 IPv4/IPv6 并顺延至空闲端口，同时输出本机与局域网手机访问地址，并在服务就绪后自动打开浏览器。
   - 支持可选参数：`--dir D:\path\to\reports`、`--port 5180`、`--rebuild`、`--no-open`。

   首次打开页面不会预填硬编码路径，直接点击「选择本地文件夹…」浏览选中，或粘贴你的 `ai-wire` `reports/` 路径（也可直接选 `ai-wire` 根目录，自动识别子目录）。选定路径会自动记住在本地 `.reader-config.json`（已被 `.gitignore` 忽略），后续 `ai-wire` 每次写入新简报都会自动热刷新展示。

### 3. 开发模式与静态导出部署
```bash
# 开发态热更新（本机或局域网手机阅读）
npm install
npm run dev        # http://localhost:5188
npm run dev:lan    # 暴露 http://192.168.x.x:5188 供同一 Wi-Fi 下手机/平板访问

# 手动构建与启动生产服务
npm run build && npm run start -- --open

# 静态导出（将当前 reports/*.md 打包进 dist/，可直接推到 Vercel / Cloudflare Pages / GitHub Pages）
npm run build:static
```

也可以在 `.env` 中按需预配置 `REPORTS_DIR` 或 `PORT`（参考 [.env.example](.env.example)）。

---

## 交易员快捷键

| 快捷键 | 功能 |
| :--- | :--- |
| `Ctrl+K` 或 `/` | 聚焦全局搜索 / 查个股历史催化时间线 |
| `↑` / `↓` | 切换上一个 / 下一个日期的简报 |
| `0` | 切换当日「全部时段」整日联览 |
| `1` – `9` | 切换当日单个时段 Tab |
| `T` | 显隐右侧「时间轴速览」定位栏 |
| `M` | 切换「语义卡片视图」与「原味 Markdown 视图」 |
| `Esc` | 清空搜索与筛选条件，或关闭当前弹窗 |

---

## 目录结构与本地 API

<details>
<summary><strong>展开查看工程结构与只读 HTTP 接口列表</strong></summary>

```text
ai-wire-reader/
├── server/
│   ├── env.ts                # CLI / 环境变量 / .reader-config.json / .env 路径解析
│   ├── reportsStore.ts       # (mtimeMs, size) 增量索引 + 300ms 防抖文件监听
│   ├── httpHandler.ts        # 本地只读 API 与 SSE 事件流处理
│   ├── vitePlugin.ts         # Vite 开发态挂载中间件
│   └── prodServer.ts         # 独立 Node 生产服务（含 SSE 优雅关闭）
├── scripts/
│   └── exportStatic.ts       # 将 reports/*.md 预编译为 public/static-reports.json
├── src/
│   ├── lib/
│   │   ├── types.ts          # 简报、时段、P0/P1、外盘与检索类型定义
│   │   ├── parser.ts         # 零丢字渐进式 Markdown 解析与跨日检索引擎
│   │   └── api.ts            # 本地 API 与静态包自动回退客户端
│   ├── components/
│   │   ├── DirPicker.tsx     # 内置本地目录浏览器、路径输入与最近目录记忆
│   │   ├── Sidebar.tsx       # 按月折叠归档导航与移动端抽屉菜单
│   │   ├── TimelineRail.tsx  # 右侧交互式时间轴定位栏（单调滚动追踪与脉冲跳转）
│   │   ├── SessionView.tsx   # 时段主视图、置顶横幅、卡片/原味 MD 切换
│   │   ├── P0Card.tsx        # 信息差权重 P0 卡片与可点击产业链标的芯片
│   │   ├── MarketPulseStrip.tsx  # 支持红涨绿跌/绿涨红跌的外盘风向标条
│   │   ├── SearchTimeline.tsx    # 跨日标的与多维筛选催化时间线
│   │   ├── MarkdownView.tsx  # react-markdown + remark-gfm 排版渲染器
│   │   └── badges.ts         # 时段、环节、信息差与多空色标规范
│   └── App.tsx               # URL 状态同步、SSE 更新胶囊、快捷键与主题管理
├── start.bat                 # Windows 双击一键启动脚本（自动安装、构建并打开浏览器）
├── start.sh                  # macOS / Linux 一键启动脚本
├── docs/assets/              # README 实机界面截图
├── .env.example
├── LICENSE
└── package.json
```

**本地只读接口一览**：
- `GET /api/reports` — 全部日期摘要、时段统计与当前目录元信息
- `GET /api/reports/:date` — 指定日期（`YYYY-MM-DD`）的解析结构与原始 Markdown
- `GET /api/search?q=&mode=&segment=&gap=&reversal=` — 跨日关键词与多维条件检索
- `GET /api/fs/list?dir=` — 内置本地目录浏览器列目录与简报数量统计
- `POST /api/config/reports-dir` — 热切换并持久化记住监听的 `reports/` 目录
- `GET /api/events` — SSE 实时变更推送（25 秒心跳保活）

</details>

---

## 免责声明与开源协议

> 本项目仅用于个人公开财经科技资讯归档的本地化阅读与检索辅助，**不构成任何投资建议**。

本项目基于 [MIT License](LICENSE) 开源发布。
