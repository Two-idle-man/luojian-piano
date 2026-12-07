<div align="center">

# 落键 · Piano

**搜一首歌，找到可弹的 MIDI，跟着瀑布流落键练琴。**

钢琴 · MIDI · 瀑布流 · Web Audio · 零依赖

![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)
![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![Status](https://img.shields.io/badge/status-v1.0.0-f59e0b)

[项目概览](#1-项目概览) · [核心特性](#2-核心特性) · [系统架构](#3-系统架构) · [快速开始](#4-快速开始) · [配置与 API](#5-配置与-api) · [已知限制](#6-已知限制) · [目录结构](#7-目录结构) · [Roadmap](#8-roadmap) · [License](#license)

</div>

> **项目定位：一个搜歌找 MIDI、跟着落键练琴的网页播放器，不是五线谱排版软件，也不自带 MIDI 曲库。**
> 曲谱数据来自 HamieNET 开放 MIDI 档案，音频采样来自 Salamander Grand Piano；需要部署机可访问上游，浏览器支持 Web Audio。
>
> `v1.0.0 · 2026-12-07 · 实测 Python 3.12 + Chromium（桌面 1440×960 / 手机 390×844）`

**搜歌即练** · **30 个钢琴采样** · **左手音量可调** · **0 运行时依赖** · **手机可用**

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
- [License](#license)

---

## 1. 项目概览

### 1.1 要解决的问题

想练一首歌时，通常要经历“找谱、找 MIDI、找播放器”三步。在线钢琴应用往往要登录、曲库收费，或者只能听不能跟着弹；而普通 MIDI 播放器又缺少键盘高亮、落键可视化和慢速练习。

这个项目把三步压成一步：输入歌名，选一个结果，直接在浏览器里看落键、听钢琴、跟着弹。

### 1.2 方案

- 后端代理 **HamieNET** 开放 MIDI 档案的搜索与下载，按标题/演奏者做简单排序，并缓存下载过的 MIDI。
- 前端用 `@tonejs/midi` 解析 MIDI，用 Canvas 2D 绘制瀑布流落键与 88 键键盘。
- 用 Web Audio 按音符时间表调度 30 个本地 Salamander 钢琴采样，支持变速、暂停、拖动、重播和左手音量。
- 不建账号、不做上传、不内置 MIDI 曲库；界面不依赖前端框架，后端只用 Python 标准库。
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
| 双手平衡 | 左手音量滑杆 + 音区增益 | 默认 65%，可拖到 0 只听右手旋律 |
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
- **版权**：MIDI 与谱面版权归原权利人；仓库不包含 MIDI 文件，仅供个人练习。商用或再分发前请自行确认授权。

---

## 7. 目录结构

```text
luojian-piano/
├── server.py                  # 标准库 HTTP 服务、搜索代理、MIDI 缓存
├── static/
│   ├── index.html             # 页面结构
│   ├── app.js                 # 搜索、音频调度、Canvas 落键
│   ├── style.css              # 深色主题与响应式
│   ├── favicon.svg
│   ├── vendor/Midi.js         # @tonejs/midi UMD
│   └── samples/*.mp3          # Salamander 30 个采样
├── deploy/piano-player.service
├── docs/screenshot.png
├── NOTICE                     # 第三方资源与许可
├── LICENSE                    # MIT（仅本项目代码）
└── README.md
```

---

## 8. Roadmap

当前版本：**v1.0.0**（2026-12-07）

- [x] 搜歌找 MIDI、瀑布流落键、钢琴采样播放
- [x] 变速、暂停/拖动、重播、MIDI 下载
- [x] 左手音量、音色 EQ、移动端布局
- [ ] 整体移调（±12 半音）与右手单独模式
- [ ] A/B 循环、分句练习
- [ ] 五线谱视图（Verovio / MEI）
- [ ] 本地 MIDI 文件拖拽播放
- [ ] 更多开放曲库与检索源

---

## License

[MIT](LICENSE) © 2026 Two-idle-man

第三方资源（Salamander 采样、@tonejs/midi、MIDI 数据来源）见 [`NOTICE`](NOTICE)。本项目与 HamieNET 无隶属关系。
