import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { scaleLinear } from "d3-scale";
import assert from "node:assert/strict";
const md = readFileSync("content/knowledge/codex-steering.md", "utf8");
const alt = Object.fromEntries(
  [...md.matchAll(/!\[(.*?)\]\(\/media\/codex-steering\/(\w+)\.svg\)/g)].map(
    (m) => [m[2], m[1]],
  ),
);
const requests = [
  ...md.matchAll(/\| (R\d) 09:(\d\d):(\d\d\.\d+)–09:(\d\d):(\d\d\.\d+)/g),
].map(([, id, m, s, n, t]) => [
  id,
  Math.round((m * 60 + Number(s)) * 1000),
  Math.round((n * 60 + Number(t)) * 1000),
]);
assert.equal(requests.length, 5);
const start = requests[0][1],
  query = 37 * 60000 + 29373;
const events = ["29.373", "29.624", "29.669", "30.094", "32.206"].map((t) => {
  assert(md.includes(t));
  return Math.round(Number(t) * 1000);
});
const intervals = events.slice(1).map((t, i) => t - events[i]);
assert.deepEqual(intervals, [251, 45, 425, 2112]);
assert.deepEqual(Object.keys(alt), [
  "turn",
  "loop",
  "wire",
  "history",
  "tools",
  "running",
  "timeline",
]);
for (const t of [
  "538",
  "539",
  "540",
  "0.420 s",
  "0.429 s",
  "1.489 s",
  "Output: 21",
  "response.output_item.interrupted",
])
  assert(md.includes(t), t);
assert.equal(requests[2][1] - query, 721);
assert.equal(
  intervals.reduce((a, b) => a + b),
  2833,
);
const out = "local-test/steering";
const base = process.argv.includes("--baseline");
const dir = out + (base ? "/baseline" : "/trial");
mkdirSync(dir, { recursive: true });
let body = "",
  seq = 0,
  ink,
  sub,
  blue,
  green,
  red,
  line,
  paper;
function theme(dark = false) {
  [ink, sub, blue, green, red, line, paper] = dark
    ? [
        "#f6faff",
        "#bbcae1",
        "#9cbaff",
        "#65ebd2",
        "#ffb079",
        "#394967",
        "#101d34",
      ]
    : [
        "#10284a",
        "#465e7c",
        "#2453cf",
        "#007568",
        "#ad400e",
        "#c8d7ea",
        "#f4f8ff",
      ];
}
function box(x, y, w, h, c, r = 10) {
  body +=
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" rx="' +
    r +
    '" fill="' +
    c +
    '"/>';
}
function txt(x, y, s, size = 18, c = ink, a = "start", weight = 500) {
  if (!base) size = Math.max(size, 21.5);
  body +=
    '<text id="t' +
    ++seq +
    '" x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="' +
    a +
    '" font-weight="' +
    weight +
    '" font-size="' +
    size +
    '" fill="' +
    c +
    '">' +
    s +
    "</text>\n";
}
function path(d, c = line, w = 1.5, dash = "") {
  body +=
    '<path d="' +
    d +
    '" stroke="' +
    c +
    '" stroke-width="' +
    w +
    '" stroke-dasharray="' +
    (dash || "none") +
    '" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
}
function save(id, h) {
  writeFileSync(
    dir + "/" + id + ".svg",
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="' +
      h +
      '" viewBox="0 0 640 ' +
      h +
      '" role="img" font-family="Arial, Noto Sans CJK SC, PingFang SC, Microsoft YaHei, sans-serif"><title>' +
      alt[id] +
      '</title><desc>Codex 0.180.0 · codex-steering · 2026-12-30 · tools/diagrams/steering.mjs</desc><rect width="640" height="' +
      h +
      '" rx="20" fill="' +
      paper +
      '"/>' +
      body +
      "</svg>",
  );
  body = "";
  seq = 0;
}
const X = scaleLinear([start, start + 65000], [36, 604]);
if (base) {
  theme();
  txt(26, 36, "从追问到解说开始，共 2.833 秒", 18, ink, "start", 700);
  for (let i = 0; i <= 60; i += 10)
    txt(X(start + i * 1000), 77, i + " s", 11, sub, "middle");
  requests.forEach(([id, s, e], i) => {
    box(X(s), 90, X(e) - X(s), 32, i === 1 ? "#ffdbc1" : "#d1dfff", 3);
    txt((X(s) + X(e)) / 2, 111, id, 13, ink, "middle");
  });
  txt(28, 160, "收到追问 → 解说项开始（毫秒）", 14);
  intervals.forEach((v, i) => {
    txt(
      28,
      197 + 38 * i,
      ["中断确认", "用量记录", "请求标记", "开始解说"][i],
      13,
    );
    box(126, 185 + 38 * i, v / 5, 14, i === 3 ? green : blue, 2);
    txt(604, 197 + 38 * i, v, 13, ink, "end");
  });
  save("timeline", 338);
  process.exit();
}
function head(n, title, tag, dark = false) {
  theme(dark);
  txt(30, 40, "0" + n + "   /   " + tag, 17, blue, "start", 700);
  txt(
    610,
    40,
    n === 3
      ? "回环实验 · on"
      : n === 6
        ? "回环实验 · running"
        : [1, 4, 7].includes(n)
          ? "真实会话"
          : "机制示意",
    17,
    sub,
    "end",
  );
  txt(28, 88, title, 29, ink, "start", 700);
}
const mid = (x, y, s, z = 20, c = ink, b = 600) =>
  txt(x, y, s, z, c, "middle", b);
function dot(x, y, r, c) {
  body +=
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>';
}
function arrow(a, b, y, c = ink, dash = "") {
  const k = b > a ? 1 : -1;
  path("M" + a + " " + y + "H" + b, c, 2, dash);
  path(
    "M" + (b - k * 9) + " " + (y - 6) + "L" + b + " " + y + "l" + -k * 9 + " 6",
    c,
    2,
  );
}
function note(y, s, c = ink) {
  path("M30 " + (y - 32) + "H610", line);
  txt(30, y, s, 19, c);
}
head(1, "一次任务，五次模型响应", "TURN");
const centers = [82, 201, 320, 439, 558];
centers.forEach((x, i) => {
  box(
    x - 55,
    122,
    110,
    90,
    ["#e2ecff", "#ffe6d8", blue, "#e2ecff", "#e2ecff"][i],
    13,
  );
  mid(x, 158, "R" + (i + 1), 25, i === 2 ? "white" : i === 1 ? red : blue, 700);
  mid(
    x,
    191,
    ["读代码", "被抢占", "答疑修改", "看预览", "总结"][i],
    20,
    i === 2 ? "white" : ink,
  );
});
body += '<path d="M265 213H375L610 264H30Z" fill="#d6e3ff"/>';
box(30, 257, 580, 162, "white", 14);
txt(50, 293, "R3  ·  模型输出", 19, blue, "start", 700);
txt(437, 293, "客户端", 19, green, "start", 700);
path("M404 280V398", line, 2, "4 6");
["解释阈值", "调用工具", "修改并测试"].forEach((s, i) => {
  let x = [115, 302, 510][i];
  mid(x, 345, s, 23, i === 2 ? green : ink);
  mid(x, 384, ["解说消息", "完整参数", "返回结果"][i], 19, sub, 500);
});
arrow(179, 229, 338, blue);
arrow(366, 430, 338, green);
note(475, "R4 读到解说、工具调用及按调用 ID 配对的结果。");
save("turn", 505);

head(2, "同一句追问，正文和信号分开走", "INPUT");
box(30, 119, 580, 68, "#dfeaff", 16);
mid(320, 161, "“为啥只优化一天的间断？”", 23, blue);
path("M320 187V220", ink, 2);
mid(320, 248, "核对活动 Turn，追问入队", 21);
path("M320 268V278Q320 296 302 296H176Q156 296 156 316V339", green, 3);
path("M320 268V278Q320 296 338 296H464Q484 296 484 316V339", red, 3, "7 7");
[green, red].forEach((c, i) => {
  const x = i ? 484 : 156;
  dot(x, 339, 6, c);
  mid(x, 379, i ? "监听器收到通知" : "队列保存正文", 22, c);
  mid(x, 414, i ? "开启即时抢占时发信号" : "保留到旧响应收尾", 19, sub, 500);
  path("M" + x + " 436V486m-7 -10l7 10 7 -10", c, 3, i ? "7 6" : "");
});

box(30, 494, 580, 78, "#112c50", 16);
mid(173, 541, "取正文，发起新请求", 22, "white");
mid(465, 541, "旧响应收尾", 22, "white");
arrow(378, 295, 534, "white");
note(630, "未抢占时，执行循环也能在旧响应结束后取出追问。");
save("loop", 660);

head(3, "收到中断确认，还要等响应结束", "WEBSOCKET", true);
function lanes(xs, labels, bottom) {
  xs.forEach((x, i) => {
    mid(x, 143, labels[i], 20);
    path("M" + x + " 164V" + bottom, line, 2, "5 7");
  });
}
function message(a, b, y, s, c = ink, dash = "") {
  mid((a + b) / 2, y - 13, s, 19, c, 500);
  dot(a, y, 4, c);
  arrow(a, b, y, c, dash);
}
box(28, 353, 584, 265, "#342b32", 15);
lanes([78, 562], ["客户端", "模拟服务"], 727);
message(78, 562, 208, "response.create  ·  原任务");
message(562, 78, 268, "返回 ID，推理项完成，工具参数开始传输");
mid(320, 325, "收到追问，客户端决定抢占", 20, green);
message(78, 562, 405, "response.interrupt  ·  指定旧响应", red);
message(562, 78, 468, "确认  ·  response.interrupt.accepted", red);
message(562, 78, 531, "中断项  ·  response.output_item.interrupted", red);
message(562, 78, 594, "终态  ·  response.incomplete", red);
mid(320, 660, "旧响应收尾，读取队列", 20, green);
message(78, 562, 717, "response.create  ·  前驱 ID + 追问", green);
note(788, "追问随第二次 create 发出。interrupt 指向旧响应。");
save("wire", 818);

head(4, "历史从 538 项增加到 540 项", "HISTORY");
[538, 539, 540].forEach((v, i) => {
  let x = 112 + i * 208,
    c = [blue, green, ink][i];
  mid(x, 164, v, 40, c, 700);
  mid(x, 200, ["R2 采样前", "R2 结算后", "R3 采样前"][i], 19, sub);
  if (i < 2) arrow(x + 60, x + 145, 151, sub);
});
mid(157, 262, "R2 输入与输出", 21);
mid(483, 262, "R3 有效历史", 21);
[
  "更早的历史",
  "修改趋势图",
  "说明方案",
  "读取调用及结果",
  "完整推理项",
  "未收齐的工具参数",
].forEach((s, i) => {
  const y = 286 + i * 57;
  [157, 483].forEach((x, j) => {
    const c =
      i < 4 ? "#e2ebfa" : i === 4 ? "#d4f3ed" : j ? "#dce6ff" : "#ffe3d4";
    box(x - 128, y, 256, 48, c, 10);
    mid(
      x,
      y + 32,
      i === 5 && j ? "新增用户追问" : s,
      20,
      i < 4 ? ink : i === 4 ? green : j ? blue : red,
    );
  });
  if (i < 5) arrow(293, 347, y + 24, i === 4 ? green : sub);
  else path("M307 " + (y + 12) + "l24 24m0 -24l-24 24", red, 3);
});
note(677, "只新增完整推理项和追问。未收齐的参数被丢弃。");
save("history", 707);

head(5, "追问到达时，工具走到了哪一步？", "TOOL CALL");
path("M58 154V475", line, 4);
const states = [
  ["参数生成中", "输出项中断且被丢弃", "不执行，也无需补工具结果"],
  ["完整待分派", "缓冲模式下，分派检查未通过", "配对返回「执行前已中止」"],
  ["正在运行", "执行器支持提前返回", "交回句柄，原实例可继续运行"],
  ["执行完成", "按调用 ID 核对结果", "保留真实结果，核查已有副作用"],
];
states.forEach(([stage, test, action], i) => {
  let y = 154 + i * 107,
    c = i < 2 ? red : green;
  dot(58, y, 22, c);
  mid(58, y + 7, i + 1, 20, "white");
  txt(96, y + 8, stage, 22, ink, "start", 700);
  txt(254, y - 8, test, 18, sub);
  txt(254, y + 29, action, 20, c, "start", 600);
  if (i < 3) path("M94 " + (y + 59) + "H610", line);
});
note(581, "中断模型生成，无法撤销工具已经提交的写入。");
save("tools", 610);

head(6, "两次工具调用，共用一个执行实例", "CELL  1", true);
lanes([83, 320, 557], ["模拟服务", "客户端", "执行器"], 645);
box(548, 263, 18, 313, green, 8);
message(83, 320, 204, "exec · 启动计时");
message(320, 548, 263, "执行代码");
box(54, 290, 466, 48, "#24395b", 10);
mid(287, 321, "0.420 s   客户端收到追问", 20);
message(548, 320, 387, "提前返回 cell 1", green, "6 5");
message(320, 83, 439, "0.429 s  句柄和追问", green);
message(83, 320, 501, "解说并调用 wait");
message(320, 548, 518, "等待 cell 1");
message(548, 320, 576, "取回结果 21", green, "6 5");
message(320, 83, 638, "1.489 s  发送结果", green);
note(700, "竖条表示实例持续运行。wait 等待同一个实例。");
save("running", 731);

head(7, "收到追问后，多久开始解说？", "TRACE", true);
for (let i = 0; i <= 60; i += 10)
  mid(X(start + i * 1000), 147, i + "s", 17, sub);
requests.forEach(([id, s, e], i) => {
  box(X(s), 164, X(e) - X(s), 52, i === 1 ? red : i === 2 ? green : blue, 5);
  mid((X(s) + X(e)) / 2, 197, id, 18, paper, 700);
});
const end = query + 2833;
path("M" + X(query) + " 217L36 300H604L" + X(end) + " 217", sub, 1.5);
mid(320, 282, "局部放大", 18, sub);
txt(36, 351, "09:37:29.373", 20);
txt(604, 351, "09:37:32.206", 20, ink, "end");
mid(320, 356, "2.833 秒", 32, green, 700);
const zoom = scaleLinear([0, 2833], [36, 604]);
let time = 0;
intervals.forEach((v, i) => {
  const a = zoom(time),
    b = zoom((time += v));
  box(a, 383, b - a, 22, [red, ink, blue, green][i], 0);
  const y = 479 + i * 42;
  mid(45, y, "①②③④"[i], 22, [red, ink, blue, green][i]);
  const labelX = [55, 112, 168, 398][i];
  path("M" + (a + b) / 2 + " 406L" + labelX + " 412", sub, 1);
  mid(labelX, 434, "①②③④"[i], 21, [red, ink, blue, green][i]);
  txt(
    68,
    y,
    [
      "收到追问 → 中断确认",
      "中断确认 → R2 用量记录",
      "R2 用量记录 → R3 请求标记",
      "R3 请求标记 → 解说项开始",
    ][i],
    20,
  );
  txt(604, y, v + " ms", 21, i === 3 ? green : ink, "end", 700);
});
note(674, "最后一段约占 75%，包含网络和两端的耗时。");
save("timeline", 705);
