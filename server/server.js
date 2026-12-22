/**
 * 词星测评 · 服务端（逆向复刻版）
 * ============================================================
 * 这是根据 znzgk.com 前端逆向出的服务端接口复刻实现。
 * 零依赖，Node.js 原生 http 模块，Node 16+ 直接运行：
 *
 *   node server/server.js
 *
 * 复刻的接口（base: /wapapi/v2）：
 *   GET  /website/studentTestWord          取题
 *   POST /website/studentTestWord          交卷 + 留资，返回报告
 *   POST /website/sendSMS                  发送验证码（演示）
 *   POST /website/createCustomer           创建客户
 *   POST /website/createFranchise          加盟申请
 *   GET  /website/queryAgentRegion         查询代理区域
 *   GET  /website/queryNewsList            新闻列表
 *   GET  /website/queryNewsDetail          新闻详情
 *   GET  /website/queryCoverageAnalysis    覆盖分析
 *   GET  /website/queryCoverageAnalysis/year  可选年份
 *   GET  /website/queryExampleCase         案例列表
 *
 * 你还想加接口 / 改逻辑：在下面的 ROUTES 里按格式加一条即可。
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const cfg = require('./config');

// ------------------------------------------------------------
// 数据加载：题库来自本地 words.json（已本地化，不依赖原站）
// ------------------------------------------------------------
let WORD_BANK = { levels: {} };
try {
  WORD_BANK = JSON.parse(fs.readFileSync(cfg.wordsFile, 'utf8'));
  console.log('[init] 题库已加载:', Object.keys(WORD_BANK.levels).map(k => WORD_BANK.levels[k].name).join('/'));
} catch (e) {
  console.error('[init] 题库加载失败:', e.message);
  process.exit(1);
}

// 验证码与留资的运行期存储（内存 + 落盘）
const smsCodes = {};                 // { phone: code }
const leadsFile = cfg.leadsFile;
if (!fs.existsSync(path.dirname(leadsFile))) fs.mkdirSync(path.dirname(leadsFile), { recursive: true });
if (!fs.existsSync(leadsFile)) fs.writeFileSync(leadsFile, JSON.stringify([], null, 2));

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ------------------------------------------------------------
// 报告算法：复刻自前端 689.js + 267.js 的档位逻辑
// 你可以随意改这里的换算规则和文案
// ------------------------------------------------------------
function buildReport(level, correctNum) {
  const scales = cfg.reportScales[level] || cfg.reportScales[1];
  const ceiling = scales[scales.length - 1];
  const rate = correctNum / cfg.questionCount;
  const wordRange = Math.round(ceiling * rate);
  const levelName = cfg.levelNames[level] || '小学';

  let TestResult, TestAnalysis, Suggest;
  if (rate >= 0.9) {
    TestResult = '你的词汇量表现出众，已经达到' + levelName + '阶段的优秀水平，词汇基础非常扎实。';
    TestAnalysis = '本次测评中你答对了 ' + correctNum + ' 道题，正确率 ' + Math.round(rate * 100) + '%。说明你对' + levelName + '阶段的核心词汇掌握得相当牢固，能够从容识别大多数单词的释义。';
    Suggest = ['继续保持大量阅读，接触真实语境中的词汇用法。', '开始涉猎更高阶的词汇，为下一阶段学习做准备。', '尝试用新学的单词造句、写作，把被动词汇转为主动词汇。'];
  } else if (rate >= 0.6) {
    TestResult = '你的词汇量处于' + levelName + '阶段的中上水平，基础良好，仍有提升空间。';
    TestAnalysis = '本次测评你答对 ' + correctNum + ' 题，正确率 ' + Math.round(rate * 100) + '%。大部分常用词汇你已经掌握，但部分中等难度词汇识别还不够稳定。';
    Suggest = ['整理本次答错和跳过的单词，建立自己的生词本。', '每天安排 15 分钟复习生词，配合读音加深记忆。', '通过分级阅读巩固词汇，在句子中理解单词含义。'];
  } else {
    TestResult = '你的词汇量还有较大提升空间，建议从基础词汇开始系统积累。';
    TestAnalysis = '本次测评你答对 ' + correctNum + ' 题，正确率 ' + Math.round(rate * 100) + '%。' + levelName + '阶段的部分基础词汇还需要进一步熟悉，这是提升的关键切入点。';
    Suggest = ['从高频基础词汇入手，分批记忆，每天 20 个左右。', '结合单词发音和例句记忆，避免孤立背单词。', '坚持定期复习，利用间隔重复巩固长期记忆。'];
  }

  // 返回字段名与原站保持一致（前端 689.js 直接消费这些字段）
  return {
    WordRange: wordRange,
    WordLevel: levelName,
    Level: level,
    SumWord: wordRange,
    TestResult: TestResult,
    TestAnalysis: TestAnalysis,
    Suggest: Suggest.join('。')
  };
}

// ------------------------------------------------------------
// 工具：统一响应（对齐原站 {code, data, message} 结构）
// ------------------------------------------------------------
function ok(res, data, message) {
  send(res, 200, { code: 1, message: message || 'ok', data: data === undefined ? null : data });
}
function fail(res, message, code) {
  send(res, 200, { code: code || 0, message: message || 'error', data: null });
}
function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}
function readBody(req) {
  return new Promise(resolve => {
    let data = '';
    req.on('data', c => data += c);
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (e) { resolve({}); }
    });
  });
}

// ------------------------------------------------------------
// 路由表：每条 = { method, path, handler }
// 想加接口就在这里追加。路径里的 /wapapi/v2 前缀由 cfg.apiPrefix 决定。
// handler 签名: async (ctx) => {}，ctx = { query, params, body, req, res }
// ------------------------------------------------------------
const P = cfg.apiPrefix;
const ROUTES = [
  // 1) 取题：GET /website/studentTestWord?level=N
  {
    method: 'GET', path: P + '/website/studentTestWord',
    handler: async ({ query, res }) => {
      const level = parseInt(query.level, 10) || 1;
      const pack = WORD_BANK.levels[String(level)] || WORD_BANK.levels['1'];
      const words = pack.words.slice(0, cfg.questionCount);
      const distractors = pack.distractors.slice(0, cfg.distractorCount);
      // 原站每次返回顺序随机，这里也打乱（可选）
      ok(res, { WordList: shuffle(words.slice()), OtherChineseDefinition: shuffle(distractors.slice()) });
    }
  },

  // 2) 交卷：POST /website/studentTestWord?phone=&verifyNumber=  body=表单+level+correct_num
  {
    method: 'POST', path: P + '/website/studentTestWord',
    handler: async ({ query, body, res }) => {
      const level = parseInt(body.level || query.level, 10) || 1;
      const correct = parseInt(body.correct_num, 10) || 0;
      const phone = query.phone || body.phone || '';
      const verify = query.verifyNumber || body.verifyNumber || '';

      // 演示校验：若发过验证码则校验，否则放行（本地演示用）
      if (smsCodes[phone] && verify && verify !== smsCodes[phone]) {
        return fail(res, '验证码错误', 0);
      }

      // 生成报告（与原站一致，由「年级 + 答对数」算出）
      const report = buildReport(level, correct);

      // 留资落盘：把提交的数据存起来，方便你自己查看/分析
      const record = {
        time: new Date().toISOString(),
        phone, verifyNumber: verify,
        name: body.name || '', grade: body.grade || '',
        school: body.school || '', province: body.province || '',
        city: body.city || '', area: body.area || '',
        level, correct_num: correct
      };
      const all = JSON.parse(fs.readFileSync(leadsFile, 'utf8'));
      all.push(record);
      fs.writeFileSync(leadsFile, JSON.stringify(all, null, 2));
      console.log('[lead] 收到留资:', phone, record.name, 'level=' + level, 'correct=' + correct);

      ok(res, report);
    }
  },

  // 3) 发送验证码：POST /website/sendSMS?phone=&type=
  {
    method: 'POST', path: P + '/website/sendSMS',
    handler: async ({ query, res }) => {
      const phone = query.phone || '';
      if (!/^1[3-9]\d{9}$/.test(phone)) return fail(res, '手机号格式不正确');
      const code = String(Math.floor(100000 + Math.random() * 900000));
      smsCodes[phone] = code;
      console.log('[sms] 验证码:', phone, code);
      // 演示模式：直接把验证码放回响应，方便本地测试；真实环境应接入短信服务商
      const data = cfg.smsDemoReturnCode ? { code: code } : null;
      ok(res, data);
    }
  },

  // 4) 创建客户：POST /website/createCustomer
  {
    method: 'POST', path: P + '/website/createCustomer',
    handler: async ({ query, body, res }) => {
      ok(res, { id: Date.now(), phone: query.phone || body.phone || '' });
    }
  },

  // 5) 加盟申请：POST /website/createFranchise
  {
    method: 'POST', path: P + '/website/createFranchise',
    handler: async ({ body, res }) => {
      ok(res, { id: Date.now(), name: body.name || '' });
    }
  },

  // 6) 查询代理区域：GET /website/queryAgentRegion
  {
    method: 'GET', path: P + '/website/queryAgentRegion',
    handler: async ({ query, res }) => {
      // 演示数据：实际可按省市区返回不同代理商
      ok(res, [
        { province: query.province || '北京市', city: query.city || '北京市', agent: '演示代理商', phone: '400-000-0000' }
      ]);
    }
  },

  // 7) 新闻列表：GET /website/queryNewsList
  {
    method: 'GET', path: P + '/website/queryNewsList',
    handler: async ({ res }) => {
      ok(res, {
        total: 2,
        list: [
          { id: 1, title: '词星词汇测评上线', date: '2026-01-01' },
          { id: 2, title: '科学测评，精准定位词汇水平', date: '2026-02-01' }
        ]
      });
    }
  },

  // 8) 新闻详情：GET /website/queryNewsDetail?id=
  {
    method: 'GET', path: P + '/website/queryNewsDetail',
    handler: async ({ query, res }) => {
      ok(res, { id: query.id || 1, title: '词星词汇测评上线', content: '这是一条演示新闻内容。' });
    }
  },

  // 9) 覆盖分析：GET /website/queryCoverageAnalysis
  {
    method: 'GET', path: P + '/website/queryCoverageAnalysis',
    handler: async ({ query, res }) => {
      ok(res, [
        { province: query.province || '北京市', category: query.category_id || '1', year: query.year || '2026', value: 88 }
      ]);
    }
  },

  // 10) 可选年份：GET /website/queryCoverageAnalysis/year
  {
    method: 'GET', path: P + '/website/queryCoverageAnalysis/year',
    handler: async ({ res }) => ok(res, [2026, 2025, 2024, 2023])
  },

  // 11) 案例列表：GET /website/queryExampleCase
  {
    method: 'GET', path: P + '/website/queryExampleCase',
    handler: async ({ query, res }) => {
      ok(res, [
        { id: 1, title: '案例一', province: query.province || '北京市', year: query.year || '2026' }
      ]);
    }
  }
];

// ------------------------------------------------------------
// 请求分发
// ------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
  const query = parsed.query;

  if (cfg.logRequests) console.log('[' + req.method + ']', pathname);

  // 处理 CORS 预检
  if (req.method === 'OPTIONS') return send(res, 204, {});

  // 根路径：给个说明页
  if (pathname === '/' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('词星测评服务端已启动。接口前缀: ' + cfg.apiPrefix + '\n题库档位: ' + Object.keys(WORD_BANK.levels).join(', '));
  }

  const route = ROUTES.find(r => r.method === req.method && r.path === pathname);
  if (!route) return fail(res, 'Not Found: ' + req.method + ' ' + pathname, 404);

  try {
    const body = (req.method === 'POST' || req.method === 'PUT') ? await readBody(req) : {};
    await route.handler({ query, body, req, res });
  } catch (e) {
    console.error('[error]', e);
    if (!res.headersSent) fail(res, 'Internal Error: ' + e.message, 500);
  }
});

server.listen(cfg.port, cfg.host, () => {
  console.log('============================================================');
  console.log('词星测评服务端已启动');
  console.log('  地址: http://' + cfg.host + ':' + cfg.port);
  console.log('  接口前缀: ' + cfg.apiPrefix);
  console.log('  已注册接口: ' + ROUTES.length + ' 个');
  console.log('  题库: ' + cfg.wordsFile);
  console.log('  留资存储: ' + leadsFile);
  console.log('============================================================');
});
