/**
 * 前端配置文件
 * ------------------------------------------------------------
 * mode: 'local'  -> 纯静态模式，题目/报告都在浏览器本地生成（默认，双击 index.html 即可用）
 * mode: 'server' -> 对接服务端，题目/验证码/报告都从 server/server.js 获取
 *
 * 想切到服务端模式：
 *   1) 先运行服务端： node server/server.js
 *   2) 把下面的 mode 改成 'server'
 *   3) 用 http 方式打开前端（如 python3 -m http.server 8123），不要用 file://
 *
 * base: 服务端地址前缀。若服务端和前端同源，可填 '' 或 '/wapapi/v2'。
 *       若前后端分开跑（前端 8123、服务端 3000），填完整地址：
 *       'http://localhost:3000/wapapi/v2'
 */
window.API_CONFIG = {
  mode: 'local',
  base: 'http://localhost:3100/wapapi/v2'
};
