// Codex Steering 技术机制总览图（从零构图）
// 生成：node tools/diagrams/mechanism.mjs
// 检查：/usr/bin/python3 tools/diagrams/render.py local-test/steering-design/codex-steering-mechanism-lanes.svg
// 依据：content/knowledge/codex-steering.md（Codex 0.180.0）
import { writeFileSync } from "node:fs";

let body = "";
let seq = 0;
const C = {
  paper: "#FAF9F6",
  card: "#FFFFFF",
  ink: "#1D2733",
  sub: "#566575",
  rule: "#D8DEE4",
  body: "#1E5468",
  bodyBg: "#EAF2F4",
  bodyLine: "#BBD3D9",
  ctrl: "#B54A2A",
  ctrlBg: "#FBEDE7",
  ctrlLine: "#E9C2B2",
  keep: "#2B6B55",
  keepBg: "#E8F3EE",
  keepLine: "#B9D9C9",
  quiet: "#EEF0F1",
};
const FONT = "'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', Arial, sans-serif";

function rect(x, y, w, h, fill, stroke = "none", sw = 1, rx = 10) {
  body += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}
function txt(x, y, s, size = 22, c = C.ink, a = "start", weight = 400) {
  body += `<text id="t${++seq}" x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${c}" text-anchor="${a}">${s}</text>\n`;
}
function path(d, c = C.rule, w = 1.5, dash = "", marker = "") {
  body += `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash || "none"}" fill="none" stroke-linecap="round" stroke-linejoin="round"${marker ? ` marker-end="url(#${marker})"` : ""}/>`;
}
function rule(y, c = C.rule) {
  path(`M24 ${y}H616`, c, 1);
}
function section(y, n, label, c) {
  body += `<circle cx="36" cy="${y - 8}" r="14" fill="${c}"/>`;
  body += `<text id="t${++seq}" x="36" y="${y}" font-size="22" font-weight="700" fill="#FFFFFF" text-anchor="middle">${n}</text>`;
  txt(62, y, label, 23, c, "start", 700);
}

const H = 1580;
const head = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${H}" viewBox="0 0 640 ${H}" font-family="${FONT}" role="img">
<title>Codex Steering 技术机制总览：正文与抢占信号分路、按输出项截断并续接</title>
<desc>Codex 0.180.0。用户追问经输入队列与监听器分成正文轨和抢占控制轨；客户端发送 response.interrupt 并读完旧响应收尾，按输出项保留完整项、丢弃未完成参数，再在同一 Turn 内用前驱引用或本地历史重建下一次请求。</desc>
<defs>
<marker id="mb" orient="auto" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" refX="10" refY="6"><path d="M1 1 L10 6 L1 11" fill="none" stroke="${C.body}" stroke-width="2" stroke-linejoin="round"/></marker>
<marker id="mc" orient="auto" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" refX="10" refY="6"><path d="M1 1 L10 6 L1 11" fill="none" stroke="${C.ctrl}" stroke-width="2" stroke-linejoin="round"/></marker>
</defs>
<rect width="640" height="${H}" fill="${C.paper}"/>`;

// ── 标题区 ─────────────────────────────────────────────
txt(24, 38, "CODEX STEERING  ·  机制总览  ·  0.180.0", 22, C.sub, "start", 500);
txt(24, 80, "追问改写的是下一次请求，不是当前生成", 26, C.ink, "start", 700);
txt(24, 116, "正文走实线，抢占走虚线；同一 Turn 内按输出项续接", 22, C.sub);
rule(136);

// ── 双轨轨道头 ─────────────────────────────────────────
rect(24, 154, 278, 42, C.body, "none", 0, 8);
rect(338, 154, 278, 42, C.ctrl, "none", 0, 8);
txt(163, 182, "正文轨  ·  实线", 22, "#FFFFFF", "middle", 700);
txt(477, 182, "控制轨  ·  虚线", 22, "#FFFFFF", "middle", 700);

// ── ① 入口：归属校验与分路 ─────────────────────────────
rect(24, 216, 592, 54, C.card, C.rule, 1.2, 10);
body += `<circle cx="46" cy="243" r="14" fill="${C.ink}"/>`;
body += `<text id="t${++seq}" x="46" y="251" font-size="22" font-weight="700" fill="#FFFFFF" text-anchor="middle">1</text>`;
txt(72, 250, "turn/steer  ·  核对 expectedTurnId 与活动 Turn", 22, C.ink, "start", 500);
path("M320 270V286", C.sub, 1.6);
path("M320 286H163V306", C.body, 2, "", "mb");
path("M320 286H477V306", C.ctrl, 2, "7 6", "mc");

rect(24, 310, 278, 118, C.bodyBg, C.bodyLine, 1.2, 10);
txt(163, 346, "输入队列", 23, C.body, "middle", 700);
txt(163, 382, "追问正文入队", 22, C.ink, "middle");
txt(163, 412, "不进入当前请求", 22, C.sub, "middle");

rect(338, 310, 278, 118, C.ctrlBg, C.ctrlLine, 1.2, 10);
txt(477, 346, "输入监听器", 23, C.ctrl, "middle", 700);
txt(477, 382, "只发变化通知，不带正文", 22, C.ink, "middle");
txt(477, 412, "即时抢占 → 发抢占信号", 22, C.sub, "middle");

rule(454);

// ── ② 抢占 ─────────────────────────────────────────────
section(494, "2", "抢占旧响应：先截断，再收尾", C.ctrl);

path("M163 520V550", C.body, 2, "", "mb");
path("M477 520V550", C.ctrl, 2, "7 6", "mc");

// 左：正在生成的参数（视觉焦点之一）
rect(24, 554, 278, 268, C.card, C.bodyLine, 1.2, 10);
txt(44, 590, "当前请求已定型", 23, C.body, "start", 700);
txt(44, 628, "R2 先完成推理项，", 22, C.ink);
txt(44, 660, "再生成工具参数", 22, C.ink);
// 截断的参数片段：两段分离 + 断口处的丢弃叉号
rect(44, 684, 96, 22, C.quiet, "none", 0, 4);
rect(168, 684, 112, 22, C.quiet, "none", 0, 4);
path("M146 686l20 18M166 686l-20 18", C.ctrl, 2.8);
txt(44, 752, "参数片段未收齐 → 丢弃", 22, C.ctrl, "start", 600);
txt(44, 786, "不执行，也无需补工具结果", 22, C.sub);

// 右：中断判定与控制帧
rect(338, 554, 278, 110, C.ctrlBg, C.ctrlLine, 1.2, 10);
txt(358, 590, "并行等待事件与信号", 23, C.ctrl, "start", 700);
txt(358, 624, "满足 Drain 条件后发送", 22, C.ink);
txt(358, 652, "response.interrupt", 22, C.ctrl, "start", 700);

path("M477 664V678", C.ctrl, 2, "7 6", "mc");

rect(338, 682, 278, 140, C.card, C.ctrlLine, 1.2, 10);
txt(358, 714, "服务端依次返回", 22, C.ctrl, "start", 700);
txt(358, 744, "accepted  确认接受", 22, C.ink);
txt(358, 774, "output_item.interrupted", 22, C.sub);
txt(358, 804, "incomplete (interrupted)", 22, C.sub);

// Turn 状态带
rect(24, 842, 592, 48, C.keepBg, C.keepLine, 1.2, 10);
txt(320, 873, "Turn 始终 active · 完成用量记录 · end_turn=false", 22, C.keep, "middle", 600);

rule(918);

// ── ③ 按输出项重建 ─────────────────────────────────────
section(958, "3", "结算后：按输出项更新历史，不按响应回退", C.body);

rect(24, 984, 286, 210, C.keepBg, C.keepLine, 1.2, 10);
txt(44, 1020, "✓  保留  538 → 539", 23, C.keep, "start", 700);
txt(44, 1058, "原任务", 22, C.ink);
txt(44, 1094, "解说、读取调用与结果", 22, C.ink);
txt(44, 1130, "完整推理项", 22, C.ink);
txt(44, 1170, "已完成项具备完整语义", 22, C.sub);

rect(330, 984, 286, 210, C.ctrlBg, C.ctrlLine, 1.2, 10);
txt(350, 1020, "✗  排除  ＋  追加", 23, C.ctrl, "start", 700);
txt(350, 1058, "✗  未收齐的工具参数", 22, C.ctrl);
txt(350, 1094, "无完整调用与结果", 22, C.sub);
txt(350, 1134, "＋  用户追问  539 → 540", 22, C.body, "start", 600);
txt(350, 1170, "本地有效历史共 540 项", 22, C.sub);

rule(1220);

// ── ④ 续接与边界 ───────────────────────────────────────
section(1260, "4", "同一 Turn 内续接", C.keep);

rect(24, 1286, 592, 140, C.card, C.keepLine, 1.2, 10);
txt(44, 1320, "response.create(previous_response_id = R2)", 22, C.keep, "start", 700);
txt(44, 1352, "只发送后缀 [追问]；断线则用本地历史重建完整输入", 22, C.ink);
txt(44, 1384, "在途工具：参数中→丢弃 ｜ 待分派→分派前中止", 22, C.sub);
txt(44, 1412, "运行中→cell 句柄 ｜ 已完成→按 call_id 核对", 22, C.sub);

rect(24, 1446, 592, 48, C.bodyBg, C.bodyLine, 1.2, 10);
txt(320, 1477, "R3 先 Commentary 解释，再继续修改；队列空 → Turn 结束", 22, C.body, "middle", 600);

// ── 证据边界 ───────────────────────────────────────────
txt(24, 1526, "依据 Codex 0.180.0 源码、真实会话与四组回环实验；", 22, C.sub);
txt(24, 1556, "中断确认不等于服务端已停算，已提交的写入不会因中断撤销。", 22, C.sub);

writeFileSync(
  "local-test/steering-design/codex-steering-mechanism-lanes.svg",
  head + body + "</svg>\n",
);
console.log(`local-test/steering-design/codex-steering-mechanism-lanes.svg · ${seq} labels`);
