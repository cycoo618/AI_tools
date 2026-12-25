'use strict';
/* 难度检查：打开 http://localhost:4403/?check 自动跑，半分钟左右出一张表；想更准就用 ?check=100，每档玩 100 局。
   先查关卡配置有没有违反 DESIGN.md 的规则，再用脚本模拟几种手速，每档各玩 RUNS 局。
   随机数是固定的：什么都没改，两次结果一样；改了数字，和上次不同的格子会标出差多少。
   脚本不会忘事、不会手忙脚乱，只能看趋势和前后变化，不能代替试玩。不会动你的存档。 */
(async () => {
  const RUNS = +new URLSearchParams(location.search).get('check') || 30, LAST = 'night-stall-check-' + RUNS;
  // think 几秒做一个动作，miss 走神的机会
  const HANDS = {新手:{think:3,miss:.2}, 慢手:{think:2.2,miss:.12}, 中等:{think:1.5,miss:.06}, 快手:{think:.9,miss:.03}};
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:99;overflow:auto;background:#fff;color:#1d1512;font:14px/1.5 sans-serif;padding:16px;user-select:text';
  box.innerHTML = '<h2>难度检查</h2><p id="ck-state"></p><div id="ck-rules"></div><div id="ck-table"></div>';
  document.body.append(box);
  const state = t => { box.querySelector('#ck-state').textContent = t; };

  /* ===== 1. 规则 ===== */
  const bad = [], seen = new Set();
  LEVELS.forEach((L, n) => {
    const say = t => bad.push(`${title(n)}「${L.name}」：${t}`), wx = L.wx || [], kinds = new Set(wx.map(w => w[0]));
    // 要学的新东西。菜自带的步骤（切、必须蘸酱）和菜算一样；奖励不用学，不算
    const things = [...L.foods.map(k => FOODS[k].name), ...Object.entries(L.sauce || {}).filter(([, v]) => v === 'maybe').map(([k]) => `${FOODS[k].name}有人要酱有人不要`),
      ...[...kinds].map(k => GEAR[k].wx), ...(wx.some(([a, s, l]) => wx.some(([b, t, m]) => a !== b && s < t + m && t < s + l)) ? ['风雨同时来'] : []), ...(L.drops > 1 ? ['倒霉事'] : [])];
    const fresh = things.filter(t => !seen.has(t)); fresh.forEach(t => seen.add(t));
    if (n && fresh.length > 1) say(`一关出了 ${fresh.length} 样新东西（${fresh.join('、')}）`);
    if (!(L.goals[0] < L.goals[1] && L.goals[1] < L.goals[2])) say('三条星线没有从低到高');
    if (wx.some(([, at, len]) => at + len > L.time)) say('有一阵天气超过打烊时间');
    if ([...L.show.map(x => x[0]), ...Object.keys(L.sauce || {})].some(k => !L.foods.includes(k))) say('提到了这关没有的菜');
    if (L.k === CHAPTERS[L.ch].levels.length - 1 && L.foods.length < Object.keys(FOODS).length) say('每篇最后一关应该上齐所有菜');
  });
  const list = (h, a, ok) => `<h3>${h}</h3>${a.length ? `<ul>${a.map(t => `<li>${t}</li>`).join('')}</ul>` : `<p>${ok}</p>`}`;
  box.querySelector('#ck-rules').innerHTML = list('规则', bad, `${LEVELS.length} 关都符合。`);

  /* ===== 2. 模拟 ===== */
  const plate = i => $$('.plate')[i], slot = i => $$('.slot')[i];
  // 一个动作：能端就端，该蘸就蘸，该切就切，缺什么烤什么。没事可做返回 false
  function act(miss) {
    if (Math.random() < miss) return true;
    const serveFrom = s => [0, 1, 2].some(i => check(s, plate(i)) === true && (doDrop(s, plate(i)), true));
    if (S.jar && serveFrom({loc:{t:'jar'}, item:S.jar})) return true;
    for (let g = 0; g < S.L.slots; g++) {
      const c = S.grill[g]; if (!c) continue;
      const s = {loc:{t:'grill', i:g}, item:c}, st = stage(c);
      if (st === 'burnt') { doDrop(s, $('#trash')); return true; }
      if (st === 'raw') continue;
      if (serveFrom(s)) return true;
      if (S.seats.some(p => p && p.out <= 0 && p.order.some(o => !o.done && o.k === c.k && o.sauce)) && check(s, $('#jar')) === true) { doDrop(s, $('#jar')); return true; }
    }
    if (S.board && !S.board.cut) { chop(); chop(); chop(); return true; }
    const free = S.grill.findIndex((x, i) => !x && i < S.L.slots);
    if (S.board?.cut && free >= 0) { doDrop({loc:{t:'board'}, item:S.board}, slot(free)); return true; }
    const need = {}; S.seats.forEach(p => p && p.out <= 0 && p.order.forEach(o => { if (!o.done) need[o.k] = (need[o.k] || 0) + 1; }));
    [...S.grill, S.board, S.jar].forEach(c => { if (c) need[c.k] = (need[c.k] || 0) - 1; });
    for (const k of S.L.foods.filter(k => need[k] > 0).sort((a, b) => FOODS[b].gold - FOODS[a].gold)) {
      if (FOODS[k].cut) { if (!S.board) { doDrop({item:{k, p:0, cut:false}}, $('#board')); return true; } }
      else if (free >= 0) { doDrop({item:{k, p:0, cut:true}}, slot(free)); return true; }
    }
    return false;
  }
  function play1(n, hand, tools) {
    setup(n); let cd = 0, idle = 0, fast = 0, buff0 = null, good = 0, ill = 0, run = 0, longest = 0;
    while (S.t < S.L.time - .2) {
      const served = S.served; step(.1); cd -= .1;
      if (cd <= 0) {
        const k = tools && kit().find(k => S.wx[k] && S.uses[k] > 0 && !S.shield[k]);
        if (k) { deploy(k); cd = hand.think * .5; }
        else if (S.wx.rain && !S.shield.rain && S.fire < .35) { stoke(); cd = hand.think * .5; }
        else if (act(hand.miss)) cd = hand.think * (.7 + Math.random() * .6); else { idle += .1; run += .1; longest = Math.max(longest, run); }
      }
      if (cd > 0) run = 0;
      if (S.served > served && S.seats.some(p => p?.say === '真快！' && p.out > OUT - .05)) fast++;
      if (S.buff !== buff0) { if (S.buff) S.buff.good ? good++ : ill++; buff0 = S.buff; }
    }
    $$('.pop').forEach(e => e.remove());
    return {coins:S.coins, served:S.served, lost:S.lost, idle:idle / S.L.time, longest, fast, good, ill};
  }
  const mySave = save, random = Math.random;
  // 模拟时不画画面，不然每次弹字都要重新排版，慢十倍
  $$('#street,#stall,#menu').forEach(e => e.style.display = 'none');
  pop = smear = banner = drawSeat = drawSlot = () => {};
  const seed = n => { let a = n; Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  function batch(n, name, tools) {
    save = {...mySave, big:false, fireOpen:false, got:{}, stars:LEVELS.map((_, i) => i < n ? 1 : 0)};   // 当作刚打到这一关、用普通火
    const R = Array.from({length:RUNS}, (_, i) => { seed(n * 1000 + i + 1); return play1(n, HANDS[name], tools); });
    const sum = k => R.reduce((a, x) => a + x[k], 0), c = R.map(x => x.coins).sort((a, b) => a - b);
    return {mid:c[RUNS >> 1], stars:LEVELS[n].goals.map(g => Math.round(c.filter(x => x >= g).length / RUNS * 100)), fast:Math.round(sum('fast') / Math.max(1, sum('served')) * 100),
      lost:+(sum('lost') / RUNS).toFixed(1), idle:Math.round(sum('idle') / RUNS * 100), longest:+(sum('longest') / RUNS).toFixed(1), good:+(sum('good') / RUNS).toFixed(1), ill:+(sum('ill') / RUNS).toFixed(1)};
  }
  const out = {}, jobs = [];
  LEVELS.forEach((L, n) => { for (const h in HANDS) jobs.push([n, h, true]); });
  LEVELS.forEach((L, n) => { if (L.wx && !L.gear) for (const h of ['新手', '慢手', '中等']) jobs.push([n, h, false]); });
  try {
    for (const [i, [n, h, tools]] of jobs.entries()) {
      state(`模拟中 ${i + 1} / ${jobs.length}……`); await new Promise(r => setTimeout(r, 0));
      ((out[LEVELS[n].name] ??= {})[tools ? '有' : '无'] ??= {})[h] = batch(n, h, tools);
    }
  } finally { Math.random = random; save = mySave; }

  /* ===== 3. 出表 ===== */
  let old = {}; try { old = JSON.parse(localStorage.getItem(LAST) || '{}'); } catch (e) {}
  const warn = [];
  const rows = LEVELS.map((L, n) => {
    const o = out[L.name], was = old[L.name];
    const cells = Object.keys(HANDS).map(h => { const r = o['有'][h], d = was?.['有']?.[h] ? r.mid - was['有'][h].mid : 0;
      return `<td><b>${r.mid}</b>${d ? ` <i style="color:${d > 0 ? '#1a7f37' : '#b3200f'}">${d > 0 ? '+' : ''}${d}</i>` : ''}<br>${r.stars.join(' / ')}<br><small>快单 ${r.fast}%　走 ${r.lost}　闲 ${r.idle}%，最久 ${r.longest} 秒<br>奖 ${r.good}　罚 ${r.ill}</small></td>`; }).join('');
    if (o['有'].新手.stars[0] < 80) warn.push(`「${L.name}」新手过关率只有 ${o['有'].新手.stars[0]}%`);
    let gear = '';
    if (o['无']) { const g = Object.keys(o['无']).map(h => Math.round((o['有'][h].mid / o['无'][h].mid - 1) * 100)); gear = g.map(x => (x > 0 ? '+' : '') + x + '%').join(' / ');
      if (g.reduce((a, b) => a + b) / g.length < 8) warn.push(`「${L.name}」支不支道具差不多（新手 / 慢手 / 中等：${gear}）`); }
    return `<tr><td>${title(n)}<br><b>${L.name}</b><br><small>${L.goals.join(' / ')}</small></td>${cells}<td>${gear}</td></tr>`; });
  CHAPTERS.forEach((c, ch) => { const m = L => out[L.name]['有'].中等.stars[2], a = c.levels.filter(L => m(L) >= 90).length;
    if (a > c.levels.length / 2) warn.push(`${c.name}篇有 ${a} / ${c.levels.length} 关，中等手速九成以上能拿三星，偏松`); });
  box.querySelector('#ck-table').innerHTML = list('数字上要留意的', warn, '没有。') +
    `<h3>明细</h3><p>每格：中位分（和上次比）、一 / 二 / 三星的百分比。最后一列：支道具比不支多挣多少（新手 / 慢手 / 中等）。</p><table border="1" cellpadding="6" style="border-collapse:collapse"><tr><th>关</th>${Object.keys(HANDS).map(h => `<th>${h}</th>`).join('')}<th>道具</th></tr>${rows.join('')}</table>`;
  try { localStorage.setItem(LAST, JSON.stringify(out)); } catch (e) {}
  window.checkResult = {bad, warn, out};
  state(`跑完了：${LEVELS.length} 关，每格 ${RUNS} 局。要玩游戏，把网址里的 ?check 去掉。`);
})();
