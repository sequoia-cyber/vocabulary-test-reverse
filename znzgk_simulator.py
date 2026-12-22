#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
znzgk 词汇测评 · 逆向复现脚本

复现 267.js 中的完整流程：
  选年级 -> 拉取题目 -> 前端组卷(1正确+3干扰打乱) -> 模拟答题 -> 统计答对数 -> 生成提交请求

仅用于学习研究。默认不会向提交接口发送任何数据，也不会触发短信发送。

用法:
  python znzgk_simulator.py                 # 交互模式，打印报告和提交请求体
  python znzgk_simulator.py --level 2       # 指定年级档位 1=小学 2=初中 3=高中
  python znzgk_simulator.py --mode correct  # 全部答对
  python znzgk_simulator.py --mode random   # 随机作答
  python znzgk_simulator.py --mode wrong    # 全部答错
  python znzgk_simulator.py --json          # 输出 JSON
"""

import argparse
import json
import random
import ssl
import sys
import urllib.parse
import urllib.request

BASE = "https://partner.imaginationedu.com/wapapi/v2/"
QUESTION_API = BASE + "website/studentTestWord"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36"

LEVEL_NAMES = {1: "小学", 2: "初中", 3: "高中"}
# 报告页 689.js 中各档位刻度尺
SCALES = {
    1: [0, 100, 200, 300, 400, 500, 600, 700],
    2: [0, 500, 1000, 1500, 2000],
    3: [0, 1000, 2000, 3000, 4000],
}


def fetch_questions(level: int) -> dict:
    """GET /website/studentTestWord?level=N —— 匿名可取，无需验证码。"""
    url = QUESTION_API + "?" + urllib.parse.urlencode({"level": level})
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": "https://www.znzgk.com/"})
    with urllib.request.urlopen(req, context=ctx, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def build_quiz(payload: dict) -> list:
    """还原前端组卷：每题 1 个正确项 + 3 个随机干扰项，然后 shuffle。"""
    data = payload.get("data") or {}
    word_list = data.get("WordList") or []
    pool = list(data.get("OtherChineseDefinition") or [])
    questions = []
    for item in word_list:
        answers = [{"answer": item.get("ChineseDefinition"), "isCorrect": True}]
        for _ in range(3):
            if not pool:
                break
            idx = random.randrange(len(pool))
            answers.append({"answer": pool.pop(idx), "isCorrect": False})
        random.shuffle(answers)
        questions.append({
            "question": item.get("Word"),
            "answers": answers,
            "audio": item.get("Audio"),
            "wordId": item.get("WordId"),
        })
    return questions


def answer_quiz(questions: list, mode: str) -> list:
    """返回每道题用户选择的索引。"""
    picks = []
    for i, q in enumerate(questions, 1):
        n = len(q["answers"])
        if mode == "correct":
            pick = next(j for j, a in enumerate(q["answers"]) if a["isCorrect"])
        elif mode == "wrong":
            pick = next(j for j, a in enumerate(q["answers"]) if not a["isCorrect"])
        elif mode == "random":
            pick = random.randrange(n)
        else:
            print("\n题目 %d/%d: %s" % (i, len(questions), q["question"]))
            for j, a in enumerate(q["answers"]):
                print("  %s. %s" % ("ABCDE"[j], a["answer"]))
            while True:
                raw = input("请选择 A-%s（回车跳过）: " % "ABCDE"[n - 1]).strip().upper()
                if raw == "":
                    pick = None
                    break
                if raw in "ABCDE"[:n]:
                    pick = "ABCDE".index(raw)
                    break
                print("无效输入")
        picks.append(pick)
    return picks


def score(questions: list, picks: list):
    correct = 0
    details = []
    for q, pick in zip(questions, picks):
        ok = pick is not None and q["answers"][pick]["isCorrect"]
        if ok:
            correct += 1
        details.append({
            "question": q["question"],
            "picked": None if pick is None else q["answers"][pick]["answer"],
            "correct_answer": next(a["answer"] for a in q["answers"] if a["isCorrect"]),
            "right": ok,
        })
    return correct, details


def estimate_report(level: int, correct: int, total: int) -> dict:
    """
    前端无法得知服务端的换算公式，这里按报告页刻度和答对率做合理估算，
    仅用于演示；真实报告由服务端根据 correct_num 返回。
    """
    scale = SCALES[level]
    ceiling = scale[-1]
    rate = correct / total if total else 0
    word_range = round(ceiling * rate)
    return {
        "WordRange": word_range,
        "WordLevel": LEVEL_NAMES[level],
        "Level": level,
        "SumWord": word_range,
        "estimated": True,
        "note": "服务端根据 level + correct_num 计算，此处为按报告刻度的估算",
        "scale": scale,
    }


def build_submission(level: int, correct: int, phone: str = "", code: str = "") -> dict:
    """还原交卷请求体（对应 b.HQ 即 POST studentTestWord）。"""
    return {
        "_endpoint": "POST " + QUESTION_API,
        "_query": {"phone": phone, "verifyNumber": code},
        "_headers": {"Content-Type": "application/json"},
        "body": {
            "name": "",
            "grade": "",
            "phone": phone,
            "verifyNumber": code,
            "school": "",
            "province": "",
            "city": "",
            "area": "",
            "level": level,
            "correct_num": correct,
        },
    }


def main():
    ap = argparse.ArgumentParser(description="znzgk 词汇测评逆向复现")
    ap.add_argument("--level", type=int, default=1, choices=[1, 2, 3], help="年级档位")
    ap.add_argument("--mode", default="interactive", choices=["interactive", "correct", "random", "wrong"])
    ap.add_argument("--json", action="store_true", help="输出 JSON")
    ap.add_argument("--phone", default="", help="手机号（仅用于生成请求体，不会发送）")
    ap.add_argument("--code", default="", help="验证码（仅用于生成请求体，不会发送）")
    args = ap.parse_args()

    try:
        payload = fetch_questions(args.level)
    except Exception as e:
        print("拉取题目失败: %s" % e, file=sys.stderr)
        sys.exit(1)

    if payload.get("code") != 1:
        print("接口返回异常: %s" % payload.get("message"), file=sys.stderr)
        sys.exit(1)

    raw = (payload.get("data") or {})
    questions = build_quiz(payload)
    picks = answer_quiz(questions, args.mode)
    correct, details = score(questions, picks)
    report = estimate_report(args.level, correct, len(questions))
    submission = build_submission(args.level, correct, args.phone, args.code)

    if args.json:
        print(json.dumps({
            "level": args.level,
            "level_name": LEVEL_NAMES[args.level],
            "question_count": len(questions),
            "distractor_pool_size": len(raw.get("OtherChineseDefinition") or []),
            "correct_num": correct,
            "report": report,
            "submission": submission,
            "details": details,
        }, ensure_ascii=False, indent=2))
        return

    print("\n" + "=" * 56)
    print("测评完成 · %s档" % LEVEL_NAMES[args.level])
    print("=" * 56)
    print("题目总数      : %d" % len(questions))
    print("答对题数      : %d" % correct)
    print("正确率        : %.1f%%" % (100 * correct / len(questions)))
    print("估算词汇量    : %d 词（服务端真实换算未知）" % report["WordRange"])
    print("报告刻度尺    : %s" % report["scale"])
    print("\n--- 提交的 HTTP 请求（未实际发送）---")
    print("%s" % submission["_endpoint"])
    print("query         : %s" % json.dumps(submission["_query"], ensure_ascii=False))
    print("body          : %s" % json.dumps(submission["body"], ensure_ascii=False))
    print("\n注：脚本默认不发送短信、不提交数据；真实报告由服务端接口返回。")


if __name__ == "__main__":
    main()
