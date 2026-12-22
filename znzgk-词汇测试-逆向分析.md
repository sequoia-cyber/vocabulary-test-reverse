# znzgk.com 词汇测试 · 逆向分析报告

> 目标站点：https://www.znzgk.com/#/vocabulary-test （想象力智能中高考）
> 分析时间：2026-12-18
> 性质：公开前端资源分析 + 接口实测，仅用于学习研究

---

## 1. 站点概况

- 产品名：**想象力智能中高考**（官网 znzgk.com）
- 核心链路：官网引流 → 「10 分钟词汇量测评」 → 留资（姓名/手机号/学校/地区） → 生成测评报告
- 移动端会跳转到 `m.znzgk.com`（由首页 UA 检测脚本控制）
- 该测评本质是一个**营销获客工具**：题目与判分全在前端，服务端只接收最终答对数与留资信息

## 2. 技术架构

| 项 | 结论 |
|---|---|
| 前端框架 | React 18 + React Router v6 + Ant Design |
| 构建方式 | create-react-app，webpack 打包，主包 + 33 个按需 chunk |
| 主 bundle | `static/js/main.dd1271b9.js`（约 198 KB） |
| 关键 chunk | `267.js`（测评页 + 全部 API 封装）、`689.js`（报告页） |
| 请求库 | axios（超时 5s，Content-Type: application/json） |
| API 域名 | `https://partner.imaginationedu.com/wapapi/v2/` |
| 静态资源 | 阿里云 OSS：`imagine-website`、`imagine-sxh` |
| 路由 | hash 路由（`/vocabulary-test`、`/vocabulary-test/report`） |

### 前端分包映射（webpack `n.u`）

主包内嵌了 chunk 文件名映射表，形如：

```js
n.u = e => "static/js/" + e + "." + {
  55:"d20553e8", 103:"7f256fd1", 127:"b5b6fa59", 136:"3aa5a5af",
  206:"b2f9919f", 243:"67ea1f78", 255:"08ce8cbc", 267:"74217646",
  276:"afdbd7bb", 280:"5ea45f75", 287:"aa746f61", 304:"99d90690",
  ...
}[e] + ".chunk.js"
```

业务组件通过 `React.lazy` + `n.e(chunkId)` 按需加载。找到 `vocabulary-test` 路由对应的组件 `P`、`R` 后，定位到 `267.js`（测评 + API）、`689.js`（报告）。

## 3. 接口清单

Base URL：`https://partner.imaginationedu.com/wapapi/v2/`
所有接口**无鉴权头**，提交类接口仅靠手机号 + 短信验证码校验。

| 接口 | 方法 | 参数 | 用途 |
|---|---|---|---|
| `/website/studentTestWord` | GET | `level` | 拉取测评题目（无需验证码） |
| `/website/studentTestWord` | POST | query: `phone`, `verifyNumber`；body: 表单对象 | 提交测评 + 留资，返回报告 |
| `/website/sendSMS` | POST | query: `phone`, `type`（测评用 `type=2`） | 发送短信验证码 |
| `/website/createCustomer` | POST | query: `phone`, `verifyNumber`；body: 表单 | 创建意向客户 |
| `/website/createFranchise` | POST | body: 表单 | 加盟申请 |
| `/website/queryAgentRegion` | GET | `province`, `city`, `lat`, `lng` | 查询代理商区域 |
| `/website/queryNewsList` | GET | 无 | 新闻列表 |
| `/website/queryNewsDetail` | GET | `id` | 新闻详情 |
| `/website/queryCoverageAnalysis` | GET | `province`, `category_id`, `year` | 覆盖分析 |
| `/website/queryCoverageAnalysis/year` | GET | 无 | 可选年份 |
| `/website/queryExampleCase` | GET | `category_id`, `province`, `year` | 案例列表 |

其它静态数据（无需鉴权）：
- `https://imagine-sxh.oss-cn-shanghai.aliyuncs.com/index/area.json`（省市区数据，测评页加载）
- `https://imagine-sxh.oss-cn-shanghai.aliyuncs.com/index/subject.json`

## 4. 实测结果

直接请求题目接口（无需登录/验证码）：

```
GET https://partner.imaginationedu.com/wapapi/v2/website/studentTestWord?level=1
```

返回：

```json
{
  "code": 1,
  "message": "ok",
  "data": {
    "WordList": [
      { "Word": "apple", "ChineseDefinition": "苹果", "WordId": 175826,
        "Audio": "https://imagine-sxh.oss-cn-shanghai.aliyuncs.com/media/a/apple.mp3" }
    ],
    "OtherChineseDefinition": ["宇宙飞船", "澳式橄榄球", "造句", "灯", "..."]
  }
}
```

各 level 实测：

| level | 对应年级 | code | WordList 题数 | 干扰项池 | 样例词 |
|---|---|---|---|---|---|
| 1 | 小学 | 1 | 50 | 200 | apple / know |
| 2 | 初中 | 1 | 50 | 200 | pronounce |
| 3 | 高中 | 1 | 50 | 200 | DDT |
| 4 | （扩展） | 1 | 50 | 200 | filth |
| 0 | （默认） | 1 | 50 | 200 | know |

响应头/耗时：HTTP 200，约 0.2–0.5s，未发现频率限制或鉴权。

## 5. 答题与判分逻辑（已从 267.js 还原）

### 5.1 组卷算法

```js
// 拉题：level = 选中索引 + 1（小学=1 / 初中=2 / 高中=3）
const res = await studentTestWord({ level });

// 组卷：每题 1 个正确项 + 3 个随机干扰项
for (const word of res.WordList) {
  const q = { question: word.Word, answers: [] };
  q.answers.push({ answer: word.ChineseDefinition, isCorrect: true });  // 正确项
  for (let i = 0; i < 3; i++) {
    const idx = Math.floor(Math.random() * (OtherChineseDefinition.length - 1));
    q.answers.push({ answer: OtherChineseDefinition.splice(idx, 1)[0], isCorrect: false });
  }
  shuffle(q.answers);  // sort(() => Math.random() - .5)
  questions.push(q);
}
```

选项固定 5 个字母位 `A/B/C/D/E`，实际用 4 个。

### 5.2 交互规则

- 共 **50 题**，每题 **15 秒**倒计时，超时自动进入下一题
- 点击选项 / 回车键作答；答对显示绿色对勾，答错显示红色叉
- 「跳过」按钮：不作答直接进入下一题
- 首次进入有 4 步引导遮罩，标记 `localStorage.hasCompletedTour`

### 5.3 判分与提交

- 答对数 `correct_num` 在前端累加
- 交卷后弹出留资表单：姓名、年级、手机号、短信验证码、学校、省 / 市 / 区
- 验证码：`POST /website/sendSMS?phone={phone}&type=2`
- 提交：

```js
const r = await studentTestWordPOST({
  name, grade, phone, verifyNumber, school,
  province, city, area,
  level: selectedIndex + 1,
  correct_num: correctCount
});
```

- 提交成功（`code===1`）后跳转报告页，数据通过 React Router `state` 传递（不落库再查）

### 5.4 报告数据结构（689.js 使用）

| 字段 | 含义 |
|---|---|
| `WordRange` | 估算词汇量（报告页大字显示「xx 词」） |
| `WordLevel` | 相当于什么水平 |
| `Level` | 年级档位（决定刻度尺数组索引） |
| `SumWord` | 用于进度条计算 |
| `TestResult` | 测评结果文本 |
| `TestAnalysis` | 测评分析文本 |
| `Suggest` | 学习建议（按「。」「；」「;」切分逐条展示） |

## 6. 关键发现

1. **答案随题目下发**：正确项通过 `isCorrect` 标志直接暴露在接口响应与前端状态中，判分完全在前端完成。
2. **服务端不校验答题过程**：只接收最终 `correct_num`，报告由「年级档位 + 答对数」套档生成。
3. **接口无鉴权、CORS 全开**：响应头 `Access-Control-Allow-Origin: *`、`Access-Control-Allow-Headers: *`、`Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS`，任何第三方页面均可跨域调用；拿题接口可匿名高频访问；提交接口仅靠短信验证码，无图形验证码 / 签名 / 时间戳。
4. **数据资产**：题库与音频全部托管在公开 OSS bucket，可被直接枚举抓取。
5. **用户数据流向**：手机号、姓名、学校、地区提交至 `partner.imaginationedu.com`，用于销售线索收集。

## 7. 复现方法

```bash
# 拉题
curl -sk "https://partner.imaginationedu.com/wapapi/v2/website/studentTestWord?level=1"

# 发验证码（需真实手机号，谨慎使用）
curl -sk -X POST "https://partner.imaginationedu.com/wapapi/v2/website/sendSMS?phone=138xxxx&type=2"

# 交卷（需有效验证码）
curl -sk -X POST -H "Content-Type: application/json" \
  "https://partner.imaginationedu.com/wapapi/v2/website/studentTestWord?phone=138xxxx&verifyNumber=123456" \
  -d '{"name":"张三","grade":"初一","phone":"138xxxx","verifyNumber":"123456","school":"xx中学","province":"xx","city":"xx","area":"xx","level":1,"correct_num":50}'
```

> 说明：本报告仅记录公开前端资源与接口的技术分析，请勿用于刷分、绕过留资、批量请求或任何影响线上服务的行为。
