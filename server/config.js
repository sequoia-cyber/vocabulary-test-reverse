/**
 * 服务端配置文件
 * ------------------------------------------------------------
 * 想改端口、题库路径、报告档位、短信行为，都改这里。
 * 这是「你自己能改」的主要入口之一。
 */
'use strict';

const path = require('path');

module.exports = {
  // 监听端口与地址（3000 被占用时可改这里）
  port: 3100,
  host: '127.0.0.1',

  // 接口统一前缀（与原站保持一致：https://partner.imaginationedu.com/wapapi/v2/）
  apiPrefix: '/wapapi/v2',

  // 题库文件（相对本文件所在目录）
  wordsFile: path.join(__dirname, '..', 'site', 'data', 'words.json'),

  // 留资数据落盘文件（提交表单后写入，方便你查看「服务端收到的数据」）
  leadsFile: path.join(__dirname, 'data', 'leads.json'),

  // 每次测评的题目数量与每题秒数（原站 50 题 / 15 秒）
  questionCount: 50,
  distractorCount: 200,

  // 报告档位：每个年级对应的刻度尺（决定词汇量换算上限）
  // 复刻自原站报告页 689.js 的刻度数组
  reportScales: {
    1: [0, 100, 200, 300, 400, 500, 600, 700],   // 小学
    2: [0, 500, 1000, 1500, 2000],               // 初中
    3: [0, 1000, 2000, 3000, 4000]               // 高中
  },
  levelNames: { 1: '小学', 2: '初中', 3: '高中' },

  // 短信验证码：演示模式下直接在响应里返回验证码，方便本地测试
  // 设为 false 则不返回（更接近真实行为，但你本地就看不到验证码了）
  smsDemoReturnCode: true,

  // 是否在控制台打印每次请求日志
  logRequests: true
};
