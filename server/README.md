# 词星测评 · 服务端（逆向复刻版）

根据 znzgk.com 前端逆向复刻的服务端，零依赖，Node.js 原生实现。

## 运行

```bash
node server/server.js
# 默认 http://127.0.0.1:3100
```

无需 `npm install`。需要 Node.js 16+。

## 你能改什么

| 想改的东西 | 改哪个文件 |
|---|---|
| 端口、题库路径、题量、报告刻度、短信行为 | `server/config.js` |
| 接口的业务逻辑、返回数据、报告算法 | `server/server.js` 的 `buildReport()` 和 `ROUTES` |
| 题库内容 | `site/data/words.json` |
| 收到留资后存到哪里 | `server/config.js` 的 `leadsFile`，及 `server.js` 中「交卷」路由 |

**加新接口**：在 `server.js` 的 `ROUTES` 数组里追加一条 `{ method, path, handler }` 即可。

## 接口一览（base: `/wapapi/v2`）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/website/studentTestWord?level=N` | 取题，返回 50 题 + 200 干扰项 |
| POST | `/website/studentTestWord` | 交卷 + 留资，返回报告 |
| POST | `/website/sendSMS?phone=&type=` | 发验证码（演示模式在响应里返回验证码） |
| POST | `/website/createCustomer` | 创建客户 |
| POST | `/website/createFranchise` | 加盟申请 |
| GET | `/website/queryAgentRegion` | 代理区域 |
| GET | `/website/queryNewsList` | 新闻列表 |
| GET | `/website/queryNewsDetail?id=` | 新闻详情 |
| GET | `/website/queryCoverageAnalysis` | 覆盖分析 |
| GET | `/website/queryCoverageAnalysis/year` | 可选年份 |
| GET | `/website/queryExampleCase` | 案例列表 |

返回格式与原站对齐：`{ "code": 1, "message": "ok", "data": ... }`。

## 演示说明

- 短信是演示实现：验证码在响应里直接返回（`config.smsDemoReturnCode` 可关），不发真实短信。
- 交卷会校验验证码（若该手机号发过）；留资会落盘到 `server/data/leads.json`，可随时查看。
- 报告由「年级 + 答对数」算出，与原站逻辑一致；换算规则在 `buildReport()`。
- 本项目仅用于学习研究，请勿用于任何商业或影响原站的行为。
