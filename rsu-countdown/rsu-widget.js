// RSU 倒计时 · iOS 主屏小组件
// 用法：iPhone 装 App Store 的「Scriptable」→ 新建脚本 → 粘贴本文件全部内容
//      → 先改下面这几行 → 回主屏长按空白处 → 加小组件 → Scriptable → 选中等尺寸
//      → 编辑小组件 → Script 选本脚本

// ============ 改这几行 ============
const AMOUNT = 0;              // vest 总金额（税后到手）。填 0 会提示你来改
const VEST   = "";             // vest 日期，格式 YYYY-MM-DD，例如 "2027-03-01"
const CUR    = "$";            // 主币种符号
const MODE   = "cal";          // 剩余天数：'cal' = 自然日 | 'biz' = 只算工作日
const WINDOW = "day";          // 「已到账」什么时候在涨：'day' = 全天 00:00→24:00 | 'work' = 上班时段
const WORK_START = 9;          // WINDOW='work' 时的上班时间（整点）
const WORK_END   = 18;         // WINDOW='work' 时的下班时间（整点）
const RATE   = "auto";         // 加元汇率：填 "auto" 联网取实时；填数字（如 1.40）用固定值；填 0 不显示加元
// =================================

const GOLD = new Color("#f3c969");
const DIM  = new Color("#7a7686");
const TEXT = new Color("#e8e6e1");
const BG1  = new Color("#0b0b12");
const BG2  = new Color("#15121c");

const w = new ListWidget();
const grad = new LinearGradient();
grad.colors = [BG1, BG2];
grad.locations = [0, 1];
w.backgroundGradient = grad;
w.setPadding(14, 16, 14, 16);

function say(title, body) {
  const a = w.addText(title);
  a.font = Font.mediumSystemFont(13); a.textColor = GOLD;
  w.addSpacer(4);
  const b = w.addText(body);
  b.font = Font.systemFont(11); b.textColor = DIM;
}

function midnight(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function parseYMD(s) { const p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }

// 汇率：auto 时联网取，取不到就退回缓存，再取不到就不显示加元
async function getRate() {
  if (RATE === 0 || RATE === "0") return 0;
  if (typeof RATE === "number") return RATE;
  const fm = FileManager.local();
  const cache = fm.joinPath(fm.cacheDirectory(), "rsu-rate.json");
  try {
    const r = new Request("https://api.frankfurter.dev/v1/latest?base=USD&symbols=CAD");
    r.timeoutInterval = 8;
    const j = await r.loadJSON();
    const v = j && j.rates && j.rates.CAD;
    if (v > 0) { fm.writeString(cache, String(v)); return v; }
  } catch (e) { /* 离线就用缓存 */ }
  try { if (fm.fileExists(cache)) return Number(fm.readString(cache)) || 0; } catch (e) {}
  return 0;
}

async function run() {
  if (!(AMOUNT > 0) || !VEST) {
    say("还没设置", "打开 Scriptable 编辑本脚本，\n把顶部的 AMOUNT 和 VEST 填上。");
    return;
  }

  const now  = new Date();
  const vest = parseYMD(VEST);
  const calLeft = Math.round((vest - midnight(now)) / 86400000);
  const rate = await getRate();

  const money = (v, dec = 2) =>
    CUR + v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const cad = (v, dec = 2) =>
    rate > 0 ? "C$" + (v * rate).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : "";

  if (calLeft <= 0) {
    const a = w.addText("已解锁");
    a.font = Font.mediumSystemFont(12); a.textColor = DIM;
    w.addSpacer(4);
    const b = w.addText(money(AMOUNT, 0));
    b.font = Font.boldRoundedSystemFont(30); b.textColor = GOLD;
    if (rate > 0) {
      w.addSpacer(2);
      const c = w.addText("≈ " + cad(AMOUNT, 0));
      c.font = Font.systemFont(12); c.textColor = DIM;
    }
    return;
  }

  let units = calLeft;
  if (MODE === "biz") {
    let d = midnight(now), n = 0;
    while (d < vest) {
      const wd = d.getDay();
      if (wd !== 0 && wd !== 6) n++;
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    }
    units = n;
  }
  units = Math.max(units, 1);

  const perDay = AMOUNT / units;
  const todayCounts = MODE === "biz" ? [1, 2, 3, 4, 5].includes(now.getDay()) : true;

  // 计价窗口：全天，或上班时段（下班后当天就算涨满）
  const m = midnight(now);
  let winStart, winEnd;
  if (WINDOW === "work") {
    winStart = new Date(m).setHours(WORK_START, 0, 0, 0);
    winEnd   = new Date(m).setHours(WORK_END, 0, 0, 0);
  } else {
    winStart = m.getTime();
    winEnd   = m.getTime() + 86400000;
  }
  let progress = (now.getTime() - winStart) / (winEnd - winStart);
  progress = Math.max(0, Math.min(1, progress));
  if (!todayCounts) progress = 0;

  const earned = perDay * progress;

  const head = w.addText(`还有 ${calLeft} 天 · ${vest.getMonth() + 1}/${vest.getDate()}`);
  head.font = Font.mediumSystemFont(11); head.textColor = DIM;

  w.addSpacer(6);

  const lbl = w.addText(todayCounts ? "今天值" : "下个工作日值");
  lbl.font = Font.systemFont(10); lbl.textColor = DIM;

  w.addSpacer(2);

  const big = w.addText(money(perDay));
  big.font = Font.boldRoundedSystemFont(28);
  big.textColor = GOLD;
  big.minimumScaleFactor = 0.5;
  big.lineLimit = 1;

  if (rate > 0) {
    const alt = w.addText("≈ " + cad(perDay));
    alt.font = Font.mediumSystemFont(13); alt.textColor = TEXT;
    alt.minimumScaleFactor = 0.6; alt.lineLimit = 1;
  }

  w.addSpacer(6);

  // 今日进度条（Scriptable 没有原生进度条，用方块拼）
  const cells = 12;
  const filled = Math.round(progress * cells);
  const bar = w.addText("▮".repeat(filled) + "▯".repeat(cells - filled));
  bar.font = Font.systemFont(8);
  bar.textColor = todayCounts ? GOLD : DIM;

  w.addSpacer(4);

  const foot = w.addText(todayCounts ? `已到账 ${money(earned)}` : "周末不计价 · 歇着");
  foot.font = Font.mediumSystemFont(11); foot.textColor = TEXT;

  w.addSpacer(2);

  const sub = w.addText(`${money(AMOUNT, 0)} ÷ 剩 ${units}${MODE === "biz" ? " 个工作日" : " 天"}`);
  sub.font = Font.systemFont(9); sub.textColor = DIM;
}

await run();

// 每 15 分钟刷新一次（iOS 只把这当建议，实际由系统决定）
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

if (config.runsInWidget) Script.setWidget(w);
else w.presentMedium();
Script.complete();
