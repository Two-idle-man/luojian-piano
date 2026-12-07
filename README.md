<div align="center">

# 落键 · Piano

**搜一首歌，找到可弹的 MIDI，跟着瀑布流落键练琴。**

钢琴 · MIDI · 瀑布流 · Web Audio · 零依赖

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)
![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![Status](https://img.shields.io/badge/status-v1.1.0--dev-f59e0b)

[项目概览](#1-项目概览) · [核心特性](#2-核心特性) · [系统架构](#3-系统架构) · [快速开始](#4-快速开始) · [配置与 API](#5-配置与-api) · [已知限制](#6-已知限制) · [目录结构](#7-目录结构) · [Roadmap](#8-roadmap) · [变更记录](#9-变更记录) · [License](#license)

</div>

> **项目定位：一个搜歌找 MIDI、跟着落键练琴的网页播放器，不是五线谱排版软件，也不自带 MIDI 曲库。**
> 曲谱数据来自 HamieNET 开放 MIDI 档案，音频采样来自 Salamander Grand Piano；需要部署机可访问上游，浏览器支持 Web Audio。
>
> `v1.1.0-dev · 2026-12-07 · 实测 Python 3.12 + Chromium（桌面 1440×960 / 手机 390×844）`

**搜歌即练** · **本地导入** · **30 个钢琴采样** · **左手音量可调** · **0 运行时依赖** · **手机可用**

**在线体验：<https://piano.010626.xyz>**（公开只读，无需登录）

<p align="center">
  <img src="docs/screenshot.png" alt="落键播放器：瀑布流音符、88 键键盘、速度/音量/左手音量控制" width="900">
</p>

<p align="center"><sub>《Merry Christmas Mr. Lawrence》练习界面：蓝色左手、橙色右手，底部可单独调小或静音左手。</sub></p>

---

## 目录

- [1. 项目概览](#1-项目概览)
- [2. 核心特性](#2-核心特性)
- [3. 系统架构](#3-系统架构)
- [4. 快速开始](#4-快速开始)
- [5. 配置与 API](#5-配置与-api)
- [6. 已知限制](#6-已知限制)
- [7. 目录结构](#7-目录结构)
- [8. Roadmap](#8-roadmap)
- [9. 变更记录](#9-变更记录)
- [License](#license)

---

## 1. 项目概览

### 1.1 要解决的问题

想练一首歌时，通常要经历“找谱、找 MIDI、找播放器”三步。在线钢琴应用往往要登录、曲库收费，或者只能听不能跟着弹；而普通 MIDI 播放器又缺少键盘高亮、落键可视化和慢速练习。

这个项目把三步压成一步：输入歌名，选一个结果，直接在浏览器里看落键、听钢琴、跟着弹。

### 1.2 方案

- 后端代理 **HamieNET** 开放 MIDI 档案的搜索与下载，按标题/演奏者做简单排序，并缓存下载过的 MIDI。
- 也支持**导入本地琴谱**：`.mid` 与 `.musicxml` / `.mxl` 都在浏览器端解析，不上传文件；MusicXML 经 `musicxml-io` 转成标准 MIDI 后走同一套渲染与播放管线。
- 前端用 `@tonejs/midi` 解析 MIDI，用 Canvas 2D 绘制瀑布流落键与 88 键键盘。
- 用 Web Audio 按音符时间表调度 30 个本地 Salamander 钢琴采样，支持变速、暂停、拖动、重播和左手音量。
- 不建账号、不上传用户文件、不内置 MIDI 曲库；界面不依赖前端框架，后端只用 Python 标准库。
- 不做五线谱排版；当前定位是“落键练习器”，不是完整制谱/阅谱工具。

---

## 2. 核心特性

| 能力 | 实现 | 说明 |
|---|---|---|
| 搜歌找谱 | 代理 HamieNET API，多查询召回 + 本地排序 | 最多返回 30 条；英文标题最准；中文名支持示例映射与原名回退 |
| 导入本地琴谱 | 浏览器端解析 `.mid` / `.musicxml` / `.mxl`，支持拖拽与粘贴 | 全程在本机完成、不上传；MusicXML 用 `musicxml-io`（MIT）转成 MIDI 后复用同一套解析与播放管线；踏板标记会转成延音 |
| 瀑布流落键 | `@tonejs/midi` + Canvas 2D | 88 键全键盘，5.5 秒可视窗口，左手蓝 / 右手橙，按键发光 |
| 钢琴音色 | Salamander Grand Piano 30 采样 + Web Audio | 本地约 2 MB，无运行时 CDN；用 playbackRate 补偿音高 |
| 练习控制 | Web Audio 调度器 | 0.5×–1.5×、播放/暂停、拖动进度、重播；空格 / ← → 快捷键 |
| 双手平衡 | 左手音量总线 + 滑杆 + 音区增益 | 默认 65%，可拖到 0 只听右手旋律；调节会实时作用于已调度与正在发声的左手音符 |
| 音色调整 | 35 Hz 高通 + 200 Hz 低切 + 2.5 kHz 提亮 + 软压缩 | 缓解完整编曲低音过厚、弱旋律被压住的问题 |
| 取谱缓存 | 后端下载并按 track id 缓存 MIDI | 签名 URL 过期自动刷新；单文件 6 MB 上限 |
| 移动端 / 无障碍 | 响应式 CSS、键盘焦点、ARIA、reduced-motion | 手机可单手操作；滑块与按钮保留原生可访问性 |

---

## 3. 系统架构

```text
Browser (Canvas 2D + Web Audio + @tonejs/midi)
    │  GET /api/search?q=...      GET /api/midi/{id}
    ▼
Python stdlib HTTP server (server.py)
    │  search / detail / signed MIDI URL
    ▼
HamieNET open MIDI archive

Browser（本地导入路径，全程不上传）
    本地 .mid ────────────────► @tonejs/midi ──┐
    本地 .musicxml/.mxl ───► musicxml-io ──────┤
                                               ▼
                                    buildNotes → 同一套动画/音乐
```

| 模块 | 位置 | 职责 |
|---|---|---|
| HTTP / 搜索 | `server.py` | 静态文件、搜索代理、排序、MIDI 下载与缓存、健康检查 |
| 播放器 | `static/app.js` | 搜索 UI、音符解析、音频调度、Canvas 绘制、双手平衡、本地导入与 MusicXML 踏板提取 |
| 页面结构 | `static/index.html` | 语义化结构、表单、播放器控制、ARIA、本地导入入口与转换助手弹窗 |
| 视觉 | `static/style.css` | 深色主题、响应式布局、滑块与焦点状态、导入按钮与弹窗样式 |
| MIDI 解析 | `static/vendor/Midi.js` | @tonejs/midi UMD 构建 |
| MusicXML 解析 | `static/vendor/musicxml-io.js` | musicxml-io 0.14.0 IIFE 打包（MIT），解析/转 MIDI |
| 钢琴采样 | `static/samples/*.mp3` | Salamander 30 个音高采样（CC BY 3.0） |
| 部署 | `deploy/piano-player.service` | systemd 单元示例 |

数据流：搜索 → 排序 → 选择结果 → 后端拉取 MIDI（缓存）→ 浏览器解析 → 按时间调度采样 → Canvas 与音频同步。

---

## 4. 快速开始

前置：Python 3.10+、可访问 `hamienet.com` 的网络、现代浏览器。无需 `pip install`。

```bash
git clone https://github.com/Two-idle-man/luojian-piano.git
cd luojian-piano
python3 server.py --host 127.0.0.1 --port 18086
```

预期输出：

```text
piano-player listening on http://127.0.0.1:18086
```

打开 `http://127.0.0.1:18086`，搜索 `Merry Christmas Mr. Lawrence`，点第一首 4:48 的 Piano 版即可落键播放。

**导入自己的琴谱**（不需要访问 HamieNET，文件不会上传）：

- 点「导入 MIDI」或直接把 `.mid` 文件拖进页面；
- 点「导入 MusicXML」选择 `.musicxml` / `.mxl` 文件；
- 点「谱子转 MIDI」：复制内置提示词发给支持图片理解的 AI，把 AI 输出的 MusicXML 粘贴进来即可播放。

跑内置检查：

```bash
python3 server.py --selftest
# selftest ok
```

首次播放会加载本地 30 个采样；首次搜索会请求上游，之后同关键词命中内存缓存。

---

## 5. 配置与 API

### 5.1 命令行配置

| 参数 | 默认 | 说明 |
|---|---|---|
| `--host` | `127.0.0.1` | 监听地址；公网部署请放在反向代理/隧道后 |
| `--port` | `18086` | HTTP 端口 |
| `--cache-dir` | `./cache` | MIDI 缓存目录；生产建议用独立可写目录 |
| `--selftest` | — | 运行标题清洗、排序、结果归一化检查 |

上游地址固定为 `https://www.hamienet.com`；搜索缓存 TTL 为 600 秒；MIDI 单文件上限 6 MB；单曲加载上限 30 分钟。

### 5.2 HTTP API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查，返回 `{"ok":true}` |
| GET | `/api/search?q=<关键词>` | 搜索并排序，返回最多 30 条结果 |
| GET | `/api/midi/{id}` | 返回 MIDI 字节，响应类型 `audio/midi` |
| GET | `/api/midi/{id}?download=1` | 以附件形式下载 MIDI |

失败响应：`{"error":"..."}`；搜索上游不可用返回 502，其余异常返回 500。默认**无认证**，公开部署时建议在反向代理层加 Basic Auth 或 Cloudflare Access。

搜索结果字段：`id`、`title`、`artist`、`duration`、`durationSec`、`difficulty`、`noteCount`、`piano`、`url`。

### 5.3 安全模型

- 应用只读：没有账号、上传、写接口或用户数据；唯一的磁盘写入是 MIDI 缓存。
- 后端只访问固定上游 `hamienet.com`，并校验下载路径以 `/storage/` 开头，避免开放代理/SSRF。
- 前端所有上游文本用 `textContent` 渲染；不拼接 HTML。
- 公开 demo 按需求保持**无鉴权**，拿到链接即可使用；适合个人练琴演示，不适合承载敏感数据。
- 需要私密使用时，在 nginx/Caddy 加 Basic Auth，或用 Cloudflare Access 做邮箱验证码；systemd 单元已开启 `NoNewPrivileges`、`PrivateTmp`、`ProtectSystem` 等基础加固。

### 5.4 部署（systemd 示例）

```bash
sudo mkdir -p /opt/piano-player
sudo cp -r . /opt/piano-player
sudo cp deploy/piano-player.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now piano-player
```

`deploy/piano-player.service` 使用 `DynamicUser=yes` 与 `StateDirectory=piano-player`，默认监听 `127.0.0.1:18086`，由反向代理或 Cloudflare Tunnel 对外提供 HTTPS。

---

## 6. 已知限制

- **数据源依赖**：曲库来自 HamieNET；上游不可用、限流或下架时，对应搜索/曲目会失败。项目不是官方客户端，也不保证曲目完整或长期存在。
- **中文覆盖有限**：只对常见曲名做少量映射，并用中文原名回退；输入英文标题或演奏者最稳。
- **不是五线谱工具**：当前只展示落键谱；没有谱面排版、编辑、打印能力。需要五线谱可接 Verovio/MEI 渲染。
- **音频是采样回放**：30 个音高采样 + 移调，不是逐键逐力度录音；极端移调或密集和弦会有音色/动态妥协。
- **单进程后端**：搜索与 MIDI 下载通过线程池并发，未做多实例/分布式缓存；大量并发时需要加反向代理限流。
- **公开 demo 无鉴权**：任何人拿到链接都可搜索和播放；主要风险是流量与被刷上游。需要限制时请加认证/限流。
- **本地导入的边界**：MusicXML 转换在浏览器内完成，但复杂记谱（装饰音、微音程、跨谱表连音）可能被简化；AI 从图片转出的 MusicXML 质量取决于 AI 本身，建议先校对。
- **版权**：MIDI 与谱面版权归原权利人；仓库不包含 MIDI 文件，仅供个人练习。用户导入的琴谱不会上传，但商用或再分发前请自行确认授权。

---

## 7. 目录结构

```text
luojian-piano/
├── server.py                  # 标准库 HTTP 服务、搜索代理、MIDI 缓存
├── static/
│   ├── index.html             # 页面结构、本地导入入口、转换助手弹窗
│   ├── app.js                 # 搜索、音频调度、Canvas 落键、本地导入与踏板处理
│   ├── style.css              # 深色主题与响应式、导入 UI
│   ├── favicon.svg
│   ├── vendor/
│   │   ├── Midi.js            # @tonejs/midi UMD
│   │   └── musicxml-io.js     # musicxml-io 0.14.0 IIFE（MIT）
│   └── samples/*.mp3          # Salamander 30 个采样
├── deploy/piano-player.service
├── docs/screenshot.png
├── NOTICE                     # 第三方资源与许可
├── LICENSE                    # MIT（仅本项目代码）
└── README.md
```

---

## 8. Roadmap

当前版本：**v1.1.0-dev**（2026-12-07，`dev` 分支）

- [x] 搜歌找 MIDI、瀑布流落键、钢琴采样播放
- [x] 变速、暂停/拖动、重播、MIDI 下载
- [x] 左手音量、音色 EQ、移动端布局
- [x] 左手音量实时响应（独立总线，作用于已调度/正在发声音符）
- [x] MIDI 延音踏板（CC64）处理，视觉/音频时长分离
- [x] 本地 MIDI 文件导入与拖拽播放
- [x] 本地 MusicXML / MXL 导入（浏览器端转换，不上传）
- [x] 谱子转 MIDI 助手（提示词模板 + MusicXML 粘贴）
- [ ] 整体移调（±12 半音）与右手单独模式
- [ ] A/B 循环、分句练习
- [ ] 五线谱视图（Verovio / MEI）
- [ ] 更多开放曲库与检索源

---

## 9. 变更记录

### 9.1 v1.0.0 → v1.1.0-dev（2026-12-07，`dev` 分支）

本轮包含三类改动：**修复播放断续问题**、**新增本地琴谱导入**，以及**修复左手音量调节的响应缺陷**。

#### 修复：MIDI 延音踏板被忽略导致的断续/颤音

- **现象**：播放某些 MIDI（如卡农）时音符听起来断续、有颤音感；HamieNET 原站播放同一 MIDI 却连贯。
- **根因**：`buildNotes()` 只读取了音符（note on/off），**完全没有处理 MIDI 的延音踏板事件（CC64）**。以卡农为例，该 MIDI 含 372 个 CC64 事件、26.9% 音符短于 150 ms；踏板踩下期间本应延续的和弦被按原始短时值切断，于是听起来断续。这不是音准问题，也不是编译/解析错误。
- **附带发现**：原版播放器「音条是断续短块、但听感连续」，说明它把**可视化时长与音频时长分开**处理；本项目最初两者共用同一个 `note.d`。
- **修复**：
  1. `buildNotes()` 收集 CC64 踏板事件（`@tonejs/midi` 中 `event.value` 是 0/1，不是 0–127），音符自然结束点若落在踏板按下区间，就延长到抬起时刻（上限 +2.5 s）。
  2. 音符新增 `audioD` 字段：**`d` 保持原始时值供 Canvas 绘制音条，`audioD` 存延音后的时值供 Web Audio 播放**，两者分离，与原版表现一致。
  3. 修正极短音符的音量包络：`setValueAtTime(peak, fadeStart)` 原先可能早于 attack 结束，导致音量骤变。
- **效果验证**：3299 音符的卡农中 1817 个被延音；<150 ms 短音符从 888 降到 152（−82.9%）；平均音符时长 0.76 s → 1.23 s。

#### 新增：本地琴谱导入（排名 1/2/3 增量需求）

- **MIDI 上传/拖拽**：搜索页新增「导入 MIDI」按钮，支持把 `.mid` 文件拖进页面。
- **MusicXML 上传/粘贴**：支持 `.musicxml` / `.mxl` 文件与 XML 文本粘贴。实现上用 `musicxml-io`（MIT）的 `exportMidi()` 把 MusicXML 转成标准 MIDI，再复用现有 `@tonejs/midi` + `buildNotes()` 管线——避免自己拼音符事件，准确且改动小。
- **踏板缺口与修复**：`musicxml-io` 的 `exportMidi()` 不输出 CC64。通过 `extractMusicXmlPedals()` 读取 `<pedal>` 标记与播放时间轴，把踏板时间换算成秒，作为 `extraPedals` 传给 `buildNotes()`，因此 MusicXML 导入同样有延音效果。
- **谱子转 MIDI 助手**：弹窗内置提示词模板（一键复制）、MusicXML 粘贴框与本地播放按钮；提示用户解析全在本机浏览器完成，版权谱面需自行确认授权。
- **依赖与许可**：新增 `static/vendor/musicxml-io.js`（`musicxml-io` 0.14.0 的 IIFE 打包，约 72 KB，MIT），已记入 [`NOTICE`](NOTICE)。使用 esbuild 从 `musicxml-io/browser` 入口打包，命令见 NOTICE。
- **验证**：双声部 + 踏板测试谱端到端通过（MusicXML → MIDI → 8 音符、左右手分离正确、3 个音符被延音）；`server.py --selftest` 通过；静态资源全部 200；无语法错误。

#### 修复：左手音量调节存在延迟与新旧音量混杂

- **现象**：播放中拖动左手音量时，已调度或正在发声的左手音符不会立即响应；低全局音量下更明显，像有残留低音或杂音。
- **根因**：`playNote()` 原先在音符创建时把 `state.leftVolume` 一次性写入该音符的 peak；而 `scheduleAhead()` 会提前 1.5 秒调度音符。滑杆只更新了 `state.leftVolume`，不会修改已调度/正在发声音符的固定 peak，因此出现约 1.5 秒延迟和音量台阶。
- **修复**：新增共享 `leftBus`（左手音量总线）。
  - `ensureAudio()` 创建 `leftBus` 并接入 `compressor`；
  - `playNote()` 不再在音符级乘左手音量，左手音符接入 `leftBus`，右手仍直接接 `compressor`；
  - `applyLeftVolume()` 用 `setTargetAtTime(..., 0.02)` 实时平滑控制 `leftBus`，所有左手音符都随滑杆即时变化。
- **行为保持**：稳态音量与修复前一致：修复前是 `peak × leftVolume × master`，修复后是 `peak × leftBus(= leftVolume) × master`；右手音量、全局音量、包络和音色链均未改变。
- **验证**：`read_lints` 无错误；`server.py --selftest` 通过；静态源码检查 8 项全 PASS（含 `leftBus` 创建/连接/路由/实时更新与 `handGain` 移除）；`git diff` 显示仅 `static/app.js` 改动，+10/−3。

---

## License

[MIT](LICENSE) © 2026 Two-idle-man

第三方资源（Salamander 采样、@tonejs/midi、MIDI 数据来源）见 [`NOTICE`](NOTICE)。本项目与 HamieNET 无隶属关系。
