# 词星 · 词汇量测评项目（逆向复刻）

基于对 znzgk.com「想象力智能中高考」词汇测评的前端逆向与接口复刻，做的一套**学习研究用途**的完整项目：包含逆向分析文档、可复现脚本、前端网站、以及可自行修改的服务端。

> ⚠️ 本项目仅用于学习研究，请勿用于商业用途或任何影响原站服务的行为。

## 项目结构

```
.
├── znzgk-词汇测试-逆向分析.md   # 完整逆向分析报告（架构/接口/算法/发现）
├── znzgk_simulator.py            # Python 复现脚本：拉题→组卷→答题→生成提交请求
├── site/                         # 前端网站（首页 + 测评 + 报告）
│   ├── index.html
│   ├── css/style.css
│   ├── js/data.js                # 本地题库
│   ├── js/config.js              # 前端模式配置（local / server）
│   ├── js/app.js                 # 核心逻辑
│   └── data/words.json           # 题库原始数据（三档各 50 题 + 200 干扰项）
└── server/                       # 服务端（逆向复刻，零依赖）
    ├── server.js                 # 11 个接口的路由与报告算法
    ├── config.js                 # 端口/题库/刻度/短信行为（主要修改入口）
    ├── README.md
    └── data/leads.json           # 留资落盘（运行时写入）
```

## 快速开始

### 纯前端（零后端）
```bash
cd site
python3 -m http.server 8123
# 打开 http://localhost:8123/
```
默认 `local` 模式，题目和报告都在浏览器本地生成，双击 `index.html` 也能用。

### 前端 + 服务端
```bash
# 1. 启动服务端（默认 3100 端口，零依赖）
node server/server.js

# 2. 把 site/js/config.js 的 mode 改为 'server'

# 3. 启动前端
cd site && python3 -m http.server 8123
# 打开 http://localhost:8123/
```
此时取题、验证码、交卷、报告全部走服务端。服务端接口结构与原站对齐。

### Python 复现脚本
```bash
python znzgk_simulator.py --level 1 --mode correct
```

## 服务端你能改什么

- 端口、题库路径、题量、报告刻度、短信行为 → `server/config.js`
- 接口逻辑、返回数据、报告算法 → `server/server.js` 的 `buildReport()` 和 `ROUTES`
- 加新接口 → 在 `ROUTES` 数组追加 `{ method, path, handler }`

详见 `server/README.md`。

## 逆向要点

- 技术栈：React/CRA + 33 个 webpack chunk；业务在 `267.js`（测评+API）、`689.js`（报告）
- API base：`https://partner.imaginationedu.com/wapapi/v2/`，全部接口无鉴权、CORS 全开
- 题库接口 `GET /website/studentTestWord?level=N` 匿名可取，返回 50 题 + 200 干扰项
- 判分全在前端（正确答案随题目下发），服务端只收 `correct_num`，报告由「年级 + 答对数」套档生成

完整细节见 `znzgk-词汇测试-逆向分析.md`。
