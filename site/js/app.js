/* ===== 词星 · 测评核心逻辑 ===== */
(function () {
  'use strict';

  var DATA = window.WORD_DATA;
  var TOTAL = 50;
  var SECONDS = 15;
  var API = window.API_CONFIG || { mode: 'local', base: '' };

  // ---------- API 封装 ----------
  // 统一走服务端；任何失败都回退到本地，保证网站始终可用
  function apiGet(path) {
    return fetch(API.base + path, { headers: { 'Content-Type': 'application/json' } })
      .then(function (r) { return r.json(); });
  }
  function apiPost(path, body, query) {
    var q = query ? '?' + query : '';
    return fetch(API.base + path + q, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.json(); });
  }
  function useServer() { return API.mode === 'server'; }

  // ---------- 工具 ----------
  function $(id) { return document.getElementById(id); }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove('show'); }, 2000);
  }

  // ---------- 全局状态 ----------
  var state = {
    level: 0,
    questions: [],
    index: 0,
    correct: 0,
    timer: null,
    remain: SECONDS,
    answered: false,
    lead: null,
    serverMode: false,
    serverReport: null
  };

  // ---------- 路由 ----------
  function route() {
    var hash = location.hash || '#/';
    var path = hash.replace(/^#/, '') || '/';
    hideAll();
    if (path === '/test') {
      show('page-test');
      resetTest();
    } else if (path === '/report') {
      renderReport();
      show('page-report');
    } else if (path === '/intro') {
      show('page-home');
      setTimeout(function () { var el = $('intro'); if (el) el.scrollIntoView(); }, 50);
    } else {
      show('page-home');
    }
    window.scrollTo(0, 0);
  }
  function hideAll() {
    ['page-home', 'page-test', 'page-report'].forEach(function (id) { $(id).style.display = 'none'; });
  }
  function show(id) { $(id).style.display = 'block'; }

  // ---------- 测评：引导页 ----------
  function resetTest() {
    state.level = 0; state.index = 0; state.correct = 0;
    state.questions = []; state.answered = false;
    state.serverReport = null; state.serverMode = false;
    stopTimer();
    $('test-intro').style.display = 'block';
    $('test-quiz').style.display = 'none';
    $('leadModal').style.display = 'none';
    $('btnStart').disabled = true;
    $('gradeTip').textContent = '请先选择年级';
    var opts = document.querySelectorAll('.grade-opt');
    for (var i = 0; i < opts.length; i++) opts[i].classList.remove('selected');
  }

  function bindIntro() {
    var opts = document.querySelectorAll('.grade-opt');
    for (var i = 0; i < opts.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          for (var k = 0; k < opts.length; k++) opts[k].classList.remove('selected');
          btn.classList.add('selected');
          state.level = parseInt(btn.getAttribute('data-level'), 10);
          $('btnStart').disabled = false;
          $('gradeTip').textContent = '已选择：' +btn.querySelector('b').textContent;
        });
      })(opts[i]);
    }
    $('btnStart').addEventListener('click', startQuiz);
    $('btnExit').addEventListener('click', function () {
      if (confirm('确认退出吗？退出后将丢失当前测试进度。')) location.hash = '#/';
    });
  }

  // ---------- 测评：组卷 ----------
  // 拿到原始的 {WordList, OtherChineseDefinition} 后按前端逻辑组卷
  function assemble(raw) {
    var pool = (raw.OtherChineseDefinition || []).slice(); // 干扰项池，跨题消耗
    var words = (raw.WordList || []).slice(0, TOTAL);
    var qs = [];
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var answers = [{ text: w.ChineseDefinition, correct: true }];
      for (var k = 0; k < 3 && pool.length; k++) {
        var idx = Math.floor(Math.random() * pool.length);
        answers.push({ text: pool.splice(idx, 1)[0], correct: false });
      }
      shuffle(answers);
      qs.push({ word: w.Word, audio: w.Audio, answers: answers });
    }
    return qs;
  }

  function buildQuestionsAsync() {
    if (useServer()) {
      return apiGet('/website/studentTestWord?level=' + state.level)
        .then(function (res) {
          if (res && res.code === 1 && res.data && res.data.WordList) {
            state.serverMode = true;
            return assemble(res.data);
          }
          throw new Error('server returned invalid data');
        })
        .catch(function () {
          state.serverMode = false;
          toast('服务端不可用，已切换到本地题库');
          var pack = DATA.levels[String(state.level)];
          return assemble({ WordList: pack.words, OtherChineseDefinition: pack.distractors });
        });
    }
    state.serverMode = false;
    var pack = DATA.levels[String(state.level)];
    return Promise.resolve(assemble({ WordList: pack.words, OtherChineseDefinition: pack.distractors }));
  }

  // ---------- 测评：答题 ----------
  function startQuiz() {
    $('btnStart').disabled = true;
    $('btnStart').textContent = '正在加载题目…';
    buildQuestionsAsync().then(function (qs) {
      state.questions = qs;
      state.index = 0; state.correct = 0;
      $('btnStart').textContent = '开始测评';
      $('btnStart').disabled = false;
      $('test-intro').style.display = 'none';
      $('test-quiz').style.display = 'block';
      renderQuestion();
    });
  }

  function renderQuestion() {
    var q = state.questions[state.index];
    state.answered = false;
    $('qIndex').textContent = state.index + 1;
    $('qCorrect').textContent = state.correct;
    $('quizWord').textContent = q.word;
    $('audioBtn').style.display = q.audio ? 'block' : 'none';

    var box = $('quizOptions');
    box.innerHTML = '';
    q.answers.forEach(function (a, i) {
      var btn = document.createElement('button');
      btn.className = 'quiz-option';
      btn.setAttribute('data-i', i);
      btn.innerHTML = '<span class="opt-key">' + 'ABCD'[i] + '</span><span>' + a.text + '</span>';
      btn.addEventListener('click', function () { answer(i); });
      box.appendChild(btn);
    });
    startTimer();
  }

  function startTimer() {
    stopTimer();
    state.remain = SECONDS;
    updateTimerUI();
    state.timer = setInterval(function () {
      state.remain--;
      updateTimerUI();
      if (state.remain <= 0) {
        stopTimer();
        nextQuestion(); // 超时视为跳过
      }
    }, 1000);
  }
  function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }
  function updateTimerUI() {
    var pct = state.remain / SECONDS * 100;
    $('quizTimer').style.width = pct + '%';
    $('quizTimer').style.background = state.remain > 5 ? 'var(--green)' : 'var(--red)';
    $('timerText').textContent = state.remain;
  }

  function answer(i) {
    if (state.answered) return;
    state.answered = true;
    stopTimer();
    var q = state.questions[state.index];
    var correct = q.answers[i].correct;
    if (correct) state.correct++;
    // 高亮
    var btns = $('quizOptions').children;
    for (var k = 0; k < btns.length; k++) {
      if (q.answers[k].correct) btns[k].classList.add('right');
      else if (k === i) btns[k].classList.add('wrong');
    }
    $('qCorrect').textContent = state.correct;
    setTimeout(nextQuestion, 450);
  }

  function nextQuestion() {
    if (state.index >= TOTAL - 1) {
      finishQuiz();
    } else {
      state.index++;
      renderQuestion();
    }
  }

  function skipQuestion() {
    if (state.answered) return;
    state.answered = true;
    stopTimer();
    nextQuestion();
  }

  function finishQuiz() {
    stopTimer();
    $('leadModal').style.display = 'flex';
  }

  // ---------- 键盘操作 ----------
  function bindKeys() {
    document.addEventListener('keydown', function (e) {
      if ($('test-quiz').style.display === 'none') return;
      if ($('leadModal').style.display !== 'none') return;
      if (e.key >= '1' && e.key <= '4') {
        var i = parseInt(e.key, 10) - 1;
        if (i < state.questions[state.index].answers.length) answer(i);
      } else if (e.key === 'Enter') {
        answer(0);
      } else if (e.key === ' ' || e.key === 'ArrowRight') {
        e.preventDefault();
        skipQuestion();
      }
    });
  }

  // ---------- 留资表单 ----------
  function bindLead() {
    $('modalClose').addEventListener('click', function () { $('leadModal').style.display = 'none'; });
    $('btnVerify').addEventListener('click', function () {
      var phone = $('leadForm').elements['phone'].value;
      if (!/^1[3-9]\d{9}$/.test(phone)) { toast('请输入有效手机号'); return; }
      var btn = $('btnVerify');
      btn.disabled = true;
      btn.textContent = '发送中…';

      function applyCode(code, fromServer) {
        window._demoCode = code;
        $('verifyHint').style.display = 'block';
        $('verifyHint').textContent = '演示验证码：' + code + '（' + (fromServer ? '服务端返回' : '本地生成') + '，不会发送真实短信）';
        var s = 60;
        btn.textContent = s + 's 后重试';
        var t = setInterval(function () {
          s--;
          if (s <= 0) { clearInterval(t); btn.disabled = false; btn.textContent = '获取验证码'; }
          else btn.textContent = s + 's 后重试';
        }, 1000);
      }

      if (useServer()) {
        apiPost('/website/sendSMS', {}, 'phone=' + encodeURIComponent(phone) + '&type=2')
          .then(function (res) {
            if (res && res.code === 1 && res.data && res.data.code) applyCode(res.data.code, true);
            else throw new Error('sms failed');
          })
          .catch(function () {
            applyCode(String(Math.floor(100000 + Math.random() * 900000)), false);
          });
      } else {
        applyCode(String(Math.floor(100000 + Math.random() * 900000)), false);
      }
    });
    $('leadForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target.elements;
      var verify = f['verify'].value.trim();
      if (window._demoCode && verify !== window._demoCode) { toast('验证码不正确'); return; }
      state.lead = {
        name: f['name'].value, grade: f['grade'].value,
        phone: f['phone'].value, school: f['school'].value,
        region: f['region'].value
      };
      var submitBtn = $('leadForm').querySelector('button[type=submit]');
      var phone = f['phone'].value;

      function goReport() {
        $('leadModal').style.display = 'none';
        submitBtn.disabled = false;
        submitBtn.textContent = '提交并查看报告';
        location.hash = '#/report';
      }

      if (useServer() && state.serverMode) {
        submitBtn.disabled = true;
        submitBtn.textContent = '提交中…';
        var body = {
          name: state.lead.name, grade: state.lead.grade, phone: phone,
          verifyNumber: verify, school: state.lead.school,
          province: state.lead.region, city: '', area: '',
          level: state.level, correct_num: state.correct
        };
        apiPost('/website/studentTestWord', body, 'phone=' + encodeURIComponent(phone) + '&verifyNumber=' + encodeURIComponent(verify))
          .then(function (res) {
            if (res && res.code === 1 && res.data && res.data.WordRange !== undefined) {
              state.serverReport = res.data; // 服务端返回的报告
            }
            goReport();
          })
          .catch(function () { goReport(); }); // 失败则用本地报告
      } else {
        state.serverReport = null;
        goReport();
      }
    });
  }

  // ---------- 报告 ----------
  var REPORT_KEY = 'cixing_last_report';
  function computeReport(level, correct) {
    var scales = {
      1: [0, 100, 200, 300, 400, 500, 600, 700],
      2: [0, 500, 1000, 1500, 2000],
      3: [0, 1000, 2000, 3000, 4000]
    };
    var scale = scales[level];
    var ceiling = scale[scale.length - 1];
    var rate = correct / TOTAL;
    var wordRange = Math.round(ceiling * rate);
    var levelName = { 1: '小学', 2: '初中', 3: '高中' }[level];
    var result, analysis, suggests;

    if (rate >= 0.9) {
      result = '你的词汇量表现出众，已经达到' +levelName + '阶段的优秀水平，词汇基础非常扎实。';
      analysis = '本次测评中你答对了 ' +correct + ' 道题，正确率 ' +Math.round(rate*100) + '%。说明你对' +levelName + '阶段的核心词汇掌握得相当牢固，能够从容识别大多数单词的释义。';
      suggests = ['继续保持大量阅读，接触真实语境中的词汇用法。', '开始涉猎更高阶的词汇，为下一阶段学习做准备。', '尝试用新学的单词造句、写作，把被动词汇转为主动词汇。'];
    } else if (rate >= 0.6) {
      result = '你的词汇量处于' +levelName + '阶段的中上水平，基础良好，仍有提升空间。';
      analysis = '本次测评你答对 ' +correct + ' 题，正确率 ' +Math.round(rate*100) + '%。大部分常用词汇你已经掌握，但部分中等难度词汇识别还不够稳定。';
      suggests = ['整理本次答错和跳过的单词，建立自己的生词本。', '每天安排 15 分钟复习生词，配合读音加深记忆。', '通过分级阅读巩固词汇，在句子中理解单词含义。'];
    } else {
      result = '你的词汇量还有较大提升空间，建议从基础词汇开始系统积累。';
      analysis = '本次测评你答对 ' +correct + ' 题，正确率 ' +Math.round(rate*100) + '%。' +levelName + '阶段的部分基础词汇还需要进一步熟悉，这是提升的关键切入点。';
      suggests = ['从高频基础词汇入手，分批记忆，每天 20 个左右。', '结合单词发音和例句记忆，避免孤立背单词。', '坚持定期复习，利用间隔重复巩固长期记忆。'];
    }
    return {
      wordRange: wordRange, level: levelName, scale: scale,
      correct: correct, result: result, analysis: analysis, suggests: suggests
    };
  }

  // 把服务端报告字段适配成前端渲染结构
  function adaptServerReport(s) {
    var scales = {
      1: [0, 100, 200, 300, 400, 500, 600, 700],
      2: [0, 500, 1000, 1500, 2000],
      3: [0, 1000, 2000, 3000, 4000]
    };
    var level = s.Level || state.level;
    return {
      wordRange: s.WordRange || 0,
      level: s.WordLevel || cfgLevelName(level),
      correct: state.correct,
      result: s.TestResult || '',
      analysis: s.TestAnalysis || '',
      suggests: (s.Suggest || '').split(/[。；;]/).filter(Boolean),
      scale: scales[level] || scales[1]
    };
  }
  function cfgLevelName(level) { return { 1: '小学', 2: '初中', 3: '高中' }[level] || '小学'; }

  function renderReport() {
    var r = null;
    // 优先级：1) 服务端本次返回的报告  2) 本地算出  3) localStorage 恢复
    if (state.serverReport) {
      r = adaptServerReport(state.serverReport);
      try { localStorage.setItem(REPORT_KEY, JSON.stringify(r)); } catch (e) {}
    } else if (state.questions.length && state.lead) {
      r = computeReport(state.level, state.correct);
      try { localStorage.setItem(REPORT_KEY, JSON.stringify(r)); } catch (e) {}
    } else {
      try {
        var saved = localStorage.getItem(REPORT_KEY);
        if (saved) r = JSON.parse(saved);
      } catch (e) {}
    }
    if (!r) { toast('请先完成一次测评'); location.hash = '#/test'; return; }
    $('rWordRange').textContent = r.wordRange.toLocaleString();
    $('rWordLevel').textContent = r.level;
    $('rCorrect').textContent = r.correct;
    $('rResult').textContent = r.result;
    $('rAnalysis').textContent = r.analysis;
    $('rSuggest').innerHTML = '';
    r.suggests.forEach(function (s) {
      var li = document.createElement('li'); li.textContent = s; $('rSuggest').appendChild(li);
    });

    // 刻度条
    var ceiling = r.scale[r.scale.length - 1];
    $('scaleStandard').style.width = '100%';
    $('scaleTicks').innerHTML = '';
    r.scale.forEach(function (v) {
      var s = document.createElement('span'); s.textContent = v.toLocaleString(); $('scaleTicks').appendChild(s);
    });
    var pos = Math.min(100, Math.max(0, r.wordRange / ceiling * 100));
    $('scaleUser').style.left = pos + '%';
    $('scaleUserText').textContent = r.wordRange.toLocaleString();
    $('legendLevel').textContent = r.level;
  }

  // ---------- 初始化 ----------
  function init() {
    bindIntro();
    bindKeys();
    bindLead();
    $('btnSkip').addEventListener('click', skipQuestion);
    $('audioBtn').addEventListener('click', function () {
      var q = state.questions[state.index];
      if (q && q.audio) { var a = new Audio(q.audio); a.play().catch(function () {}); }
    });
    window.addEventListener('hashchange', route);
    route();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
