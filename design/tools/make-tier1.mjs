// Builds the mockup board for the first-tier features (design/design-demos/tier1.html):
// budgets, recurring bills, year in review. Mockup only, in layout C.
// node design/tools/make-tier1.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const ICONS = {
  receipt: 'receipt-outline', pie: 'pie-chart-outline', wallet: 'wallet-outline', settings: 'settings-outline',
  add: 'add-outline', back: 'chevron-back-outline', fwd: 'chevron-forward-outline', search: 'search-outline',
  filter: 'funnel-outline', dining: 'restaurant-outline', car: 'car-outline', film: 'film-outline',
  basket: 'basket-outline', bag: 'bag-handle-outline', wifi: 'wifi-outline', flash: 'flash-outline',
  home: 'home-outline', cash: 'cash-outline', time: 'time-outline', close: 'close-outline',
  repeat: 'repeat-outline', calendar: 'calendar-outline', check: 'checkmark-outline', phone: 'phone-portrait-outline',
  card: 'card-outline', plane: 'airplane-outline', trophy: 'trophy-outline', flag: 'flag-outline', down: 'chevron-down-outline',
};
const iconCss = Object.entries(ICONS)
  .map(([k, file]) => {
    const svg = readFileSync(`node_modules/ionicons/dist/svg/${file}.svg`, 'utf8').replaceAll('currentColor', '#000');
    return `.i-${k} { --i: url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}"); }`;
  })
  .join('\n');

const ic = (k) => `<span class="ic i-${k}"></span>`;
const tab = (on) =>
  `<nav class="ptab">${[['receipt', '账单'], ['pie', '统计'], ['wallet', '账户'], ['settings', '设置']]
    .map(([k, l]) => `<a class="${l === on ? 'on' : ''}">${ic(k)}${l}</a>`)
    .join('')}</nav>`;
const row = (tone, icon, title, sub, amt, cls = '') =>
  `<div class="r2"><span class="ci t-${tone}">${ic(icon)}</span><div class="rm"><div class="t">${title}</div><div class="s num">${sub}</div></div><span class="a num ${cls}">${amt}</span></div>`;
const gh = (date, week, rel, sum) =>
  `<div class="gh"><b>${date}</b><span>${week}</span>${rel ? `<span>${rel}</span>` : ''}<span class="sum num">支出<strong>${sum}</strong></span></div>`;
const monthHead = (right = `<div class="ics">${ic('search')}${ic('filter')}</div>`) =>
  `<div class="pbar"><div class="month">${ic('back')}2026年12月<span class="dim">${ic('fwd')}</span></div>${right}</div>`;
const list21 = `${gh('12月21日', '周一', '昨天', 'RM 27.50')}
  ${row('orange', 'dining', '午餐 椰浆饭', '12:15 · 餐饮 · 现金', '−RM 9.50')}
  ${row('blue', 'car', 'Grab 上班', "08:40 · 交通 · Touch 'n Go", '−RM 18.00')}
  ${gh('12月20日', '周日', '', 'RM 168.90')}
  ${row('purple', 'film', '电影《长夜》', '19:30 · 娱乐 · Maybank 信用卡', '−RM 36.00')}
  ${row('green', 'basket', "Lotus's 买菜", '16:05 · 买菜 · Maybank 借记卡', '−RM 126.40')}
  ${row('orange', 'dining', '早餐 Roti canai', '09:10 · 餐饮 · 现金', '−RM 6.50')}`;

// ---------- 1. budgets ----------
const budgetTop = `
  <div class="lab">本月已花</div>
  <div class="bigline"><span class="bigrm">RM</span><span class="big num">3,412.65</span><span class="ref"><span>/ 预算</span><span class="num">RM 4,000.00</span></span></div>
  <div class="prog"><i style="width:85.3%"></i><b style="left:71%"></b></div>
  <div class="proglab num"><span>用了预算的 85%</span><span><i class="tg"></i>本月过了 22 / 31 天</span></div>
  <div class="left num">还能花 <strong>RM 587.35</strong>，剩 10 天，每天约 RM 58</div>
  <div class="inout num"><span>收入 <strong class="mint">+RM 6,800.00</strong></span><span>结余 <strong>RM 3,387.35</strong></span></div>`;
const p1 = `<div class="phone" id="t-budget-bills"><div class="status"></div><div class="ptop">${monthHead()}${budgetTop}</div>
  <div class="plist">${list21}</div><div class="fab">${ic('add')}记一笔</div>${tab('账单')}</div>`;

const brow = (tone, icon, name, spent, cap, pct, over) =>
  `<div class="brow"><span class="ci sm t-${tone}">${ic(icon)}</span><div class="bmain"><div class="bline"><b>${name}</b><span class="num${over ? ' over' : ''}">${spent} <em>/ ${cap}</em></span></div>
   <div class="btrack"><i class="${over ? 'over' : pct >= 90 ? 'near' : ''}" style="width:${Math.min(100, pct)}%"></i><b style="left:71%"></b></div>
   <div class="bsub num${over ? ' over' : ''}">${over ? `超出 ${over}` : `还能花 RM ${(Number(cap.replace(/[^\d.]/g, '')) - Number(spent.replace(/[^\d.]/g, ''))).toFixed(2)}`}</div></div></div>`;
const p2 = `<div class="phone" id="t-budget-page"><div class="status"></div>
  <div class="nav"><span class="navb">${ic('back')}账单</span><b>预算</b><span class="navr">编辑</span></div>
  <div class="pad">
    <div class="card">
      <div class="lab">12月 总预算</div>
      <div class="bigline sm"><span class="bigrm">RM</span><span class="big num">4,000.00</span></div>
      <div class="prog"><i style="width:85.3%"></i><b style="left:71%"></b></div>
      <div class="proglab num"><span>已花 RM 3,412.65（85%）</span><span>还能花 RM 587.35</span></div>
    </div>
    <div class="sec">分类预算<span>可以不设，只管总数也行</span></div>
    <div class="card flush">
      ${brow('orange', 'dining', '餐饮', 'RM 742.30', 'RM 800', 92.8)}
      ${brow('pink', 'bag', '购物', 'RM 215.00', 'RM 200', 107.5, 'RM 15.00')}
      ${brow('green', 'basket', '买菜', 'RM 486.20', 'RM 600', 81)}
      ${brow('blue', 'car', '交通', 'RM 168.00', 'RM 300', 56)}
      ${brow('purple', 'film', '娱乐', 'RM 36.00', 'RM 200', 18)}
      <div class="addrow">${ic('add')}给一个分类设预算</div>
    </div>
    <p class="foot">竖线是今天在这个月的位置。条比竖线长，说明花得比日子快。预算每月自动沿用，想改哪个月就改哪个月。</p>
  </div>${tab('账单')}</div>`;

const overCard = `<div class="mini"><div class="mini-h">超支时</div>
  <div class="lab">本月已花</div>
  <div class="bigline sm"><span class="bigrm">RM</span><span class="big num">4,212.40</span><span class="ref"><span>/ 预算</span><span class="num">RM 4,000.00</span></span></div>
  <div class="prog"><i class="over" style="width:100%"></i><b style="left:71%"></b></div>
  <div class="left num over">超出预算 <strong>RM 212.40</strong></div></div>`;

// ---------- 2. recurring ----------
const due = `<div class="due"><div class="due-h">${ic('repeat')}<b>2 笔固定账单到期了</b><span>全部记下</span></div>
  <div class="due-r"><span class="ci sm t-amber">${ic('flash')}</span><div class="rm"><div class="t">TNB 电费</div><div class="s num">12月10日到期 · 上次 RM 148.60</div></div><span class="okb">记下</span></div>
  <div class="due-r"><span class="ci sm t-teal">${ic('wifi')}</span><div class="rm"><div class="t">Unifi 宽带</div><div class="s num">12月18日到期 · RM 129.00</div></div><span class="okb">记下</span></div>
  <div class="due-f">点「记下」打开记一笔，金额已填好，可以改；这个月不用记的，左滑跳过</div></div>`;
const p3 = `<div class="phone" id="t-rec-bills"><div class="status"></div><div class="ptop">${monthHead()}
  <div class="lab">本月已花</div>
  <div class="bigline"><span class="bigrm">RM</span><span class="big num">3,283.65</span><span class="ref"><span>/ 预算</span><span class="num">RM 4,000.00</span></span></div>
  <div class="prog"><i style="width:82.1%"></i><b style="left:71%"></b></div>
  <div class="proglab num"><span>用了预算的 82%</span><span><i class="tg"></i>本月过了 22 / 31 天</span></div></div>
  ${due}
  <div class="plist">${list21}</div><div class="fab">${ic('add')}记一笔</div>${tab('账单')}</div>`;

const rrow = (tone, icon, name, when, amt, mode, cls = '') =>
  `<div class="r2"><span class="ci t-${tone}">${ic(icon)}</span><div class="rm"><div class="t">${name}</div><div class="s num">${when}</div></div>
   <div class="ra"><span class="a num ${cls}">${amt}</span><span class="mode${mode === '自动记' ? ' auto' : ''}">${mode}</span></div></div>`;
const p4 = `<div class="phone" id="t-rec-list"><div class="status"></div>
  <div class="nav"><span class="navb">${ic('back')}设置</span><b>固定账单</b><span class="navr">${ic('add')}</span></div>
  <div class="pad">
    <div class="sumline num"><span>每月固定支出</span><b>RM 1,889.90</b></div>
    <div class="sec">支出</div>
    <div class="card flush">
      ${rrow('slate', 'home', '房租', '每月 1 号 · Maybank 借记卡', '−RM 1,500.00', '自动记')}
      ${rrow('amber', 'flash', 'TNB 电费', '每月 10 号 · 金额每次不同', '约 RM 150', '提醒我')}
      ${rrow('teal', 'wifi', 'Unifi 宽带', '每月 18 号 · Maybank 借记卡', '−RM 129.00', '提醒我')}
      ${rrow('teal', 'phone', '手机月费', "每月 25 号 · Touch 'n Go", '−RM 58.00', '自动记')}
      ${rrow('purple', 'film', 'Netflix', '每月 28 号 · Maybank 信用卡', '−RM 52.90', '自动记')}
    </div>
    <div class="sec">收入</div>
    <div class="card flush">
      ${rrow('mint', 'cash', '工资', '每月 25 号 · Maybank 借记卡', '+RM 6,500.00', '自动记', 'in')}
    </div>
    <p class="foot">「自动记」到日子就记上；「提醒我」到日子先放在账单页顶上，你点一下才记，适合水电费这类金额会变的。</p>
  </div>${tab('设置')}</div>`;

const p5 = `<div class="phone dim-bg" id="t-rec-edit"><div class="status"></div><div class="behind"></div>
  <div class="sheet">
    <div class="sh-h"><span>取消</span><b>固定账单</b><span class="ok">保存</span></div>
    <div class="seg"><span class="on">支出</span><span>收入</span></div>
    <div class="field big2"><span class="fl">金额</span><span class="num"><small>RM</small> 129.00</span></div>
    <div class="field"><span class="fl">名称</span><span>Unifi 宽带</span></div>
    <div class="field"><span class="fl">分类</span><span class="fv"><span class="ci xs t-teal">${ic('wifi')}</span>通讯${ic('fwd')}</span></div>
    <div class="field"><span class="fl">账户</span><span class="fv">Maybank 借记卡${ic('fwd')}</span></div>
    <div class="field"><span class="fl">重复</span><span class="fv">每月 18 号${ic('fwd')}</span></div>
    <div class="opts"><span>每周</span><span class="on">每月</span><span>每年</span></div>
    <div class="sec2">到日子时</div>
    <div class="choice"><div class="c on"><b>提醒我确认</b><span>先放在账单页顶上，可以改金额再记</span></div><div class="c"><b>自动记下</b><span>金额固定的，比如房租、订阅</span></div></div>
    <div class="field"><span class="fl">从</span><span class="fv num">2026年12月${ic('fwd')}</span></div>
    <div class="field"><span class="fl">到</span><span class="fv">一直重复${ic('fwd')}</span></div>
  </div></div>`;

// ---------- 3. year in review ----------
const months = [3620, 4890, 3180, 3350, 3940, 3210, 3560, 3470, 3090, 3730, 3895.2, 3412.65];
const maxM = Math.max(...months);
const bars = (h) =>
  `<div class="ybars" style="height:${h}px">${months
    .map((v, i) => `<div class="yb${i === 1 ? ' hi' : ''}${i === 11 ? ' cur' : ''}"><span class="yv num">${(v / 1000).toFixed(1)}k</span><i style="height:${((v / maxM) * (h - 44)).toFixed(0)}px"></i><span>${i + 1}月</span></div>`)
    .join('')}</div>`;
const yrank = [
  ['slate', 'home', '住房', '18,000.00', 41.5],
  ['orange', 'dining', '餐饮', '8,640.40', 19.9],
  ['green', 'basket', '买菜', '5,880.20', 13.6],
  ['blue', 'car', '交通', '3,120.00', 7.2],
  ['pink', 'bag', '购物', '2,410.60', 5.6],
]
  .map(([tone, icon, n, v, p]) => `<div class="yr"><span class="ci xs t-${tone}">${ic(icon)}</span><b>${n}</b><span class="yp num">${p}%</span><span class="num yv2">RM ${v}</span><div class="ytr"><i style="width:${(p / 41.5) * 100}%"></i></div></div>`)
  .join('');
const facts = `<div class="facts">
  <div class="fact"><span class="fk">花得最多的月</span><b class="num">2月 RM 4,890</b><span class="fs">春节回国那个月</span></div>
  <div class="fact"><span class="fk">花得最少的月</span><b class="num">9月 RM 3,090</b><span class="fs">比月均少 RM 522</span></div>
  <div class="fact"><span class="fk">最大的一笔</span><b class="num">RM 1,280.00</b><span class="fs">2月3日 机票（不算房租这类固定账单）</span></div>
  <div class="fact"><span class="fk">记了账的天数</span><b class="num">312 天</b><span class="fs">一年 356 天里（到今天）</span></div></div>`;
const ytop = `<div class="ysum"><div class="lab">2026年 一共花了</div>
  <div class="bigline sm"><span class="bigrm">RM</span><span class="big num">43,347.85</span></div>
  <div class="inout num"><span>收入 <strong class="mint">+RM 84,560.00</strong></span><span>结余 <strong>RM 41,212.15</strong></span><span>月均支出 <strong>RM 3,612</strong></span></div></div>`;
const p6 = `<div class="phone" id="t-year-phone"><div class="status"></div>
  <div class="ptop"><div class="pbar"><div class="segs"><span>月</span><span class="on">年</span></div><div class="month">${ic('back')}2026年<span class="dim">${ic('fwd')}</span></div></div>${ytop}</div>
  <div class="plist pad2"><div class="sec">每个月花了多少<span>点一个月份，看那个月</span></div>${bars(170)}
  <div class="sec">花在哪</div>${yrank}<div class="sec">这一年</div>${facts}</div>${tab('统计')}</div>`;

const desk = `<div class="desk" id="t-year-desk"><div class="dtop"><div class="brand"><span class="mark"></span>记一笔</div>
  <div class="segs"><span>月</span><span class="on">年</span></div><div class="month">${ic('back')}2026年<span class="dim">${ic('fwd')}</span></div></div>
  <div class="dgrid">
    <div class="dcol"><div class="dcard">${ytop}</div><div class="dcard"><div class="sec">每个月花了多少<span>点一个月份，看那个月</span></div>${bars(230)}</div></div>
    <div class="dcol"><div class="dcard"><div class="sec">花在哪<span>全年 RM 43,347.85</span></div>${yrank}</div><div class="dcard"><div class="sec">这一年</div>${facts}</div></div>
  </div>
  <nav class="dtab"><span class="foot">数据只存在这台设备上</span>${[['receipt', '账单'], ['pie', '统计'], ['wallet', '账户'], ['settings', '设置']]
    .map(([k, l]) => `<a class="${l === '统计' ? 'on' : ''}">${ic(k)}${l}</a>`)
    .join('')}</nav></div>`;

const css = readFileSync('design/tools/tier1.css', 'utf8');
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>第一梯队：预算、固定账单、年度回顾（样式图）</title>
<style>
@font-face { font-family: 'Archivo'; font-weight: 100 900; font-stretch: 62% 125%;
  src: url('../../node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2') format('woff2-variations');
  unicode-range: U+0000-00FF, U+2000-206F, U+2212; }
${iconCss}
${css}
</style></head><body>
<header class="board-h"><h1>第一梯队三个功能（样式图，还没改代码）</h1>
<p>都按现在的版式 C 画：圆形分类图标、灰底日期组头、标签栏在底部。数字是示意。</p></header>

<section class="sect"><h2>一、预算<span>设一个月总共能花多少，分类可设可不设</span></h2>
<div class="rowf">
  <figure><figcaption>① 账单页：设了预算以后，进度条对着预算</figcaption>${p1}</figure>
  <figure><figcaption>② 点「本月已花」进入预算页</figcaption>${p2}</figure>
  <div class="notes"><h3>怎么用</h3>
  <ul><li>没设预算时，账单页和现在一样，跟上个月比。</li>
  <li>设了以后，「/ 11 月全月」换成「/ 预算」，下面多一行「还能花多少，每天约多少」。</li>
  <li>竖线是今天在这个月的位置：橙条超过竖线，说明花得比日子快。</li>
  <li>分类预算快用完（90% 以上）条变深，超了变红并写超出多少。</li>
  <li>电脑上，第一张卡「本月已花」一样换成对着预算。</li></ul>
  ${overCard}</div>
</div></section>

<section class="sect"><h2>二、固定账单<span>房租、宽带、订阅、工资，设一次每月自动出现</span></h2>
<div class="rowf">
  <figure><figcaption>③ 到期的显示在账单页顶上，点「记下」</figcaption>${p3}</figure>
  <figure><figcaption>④ 设置 › 固定账单</figcaption>${p4}</figure>
  <figure><figcaption>⑤ 新建或编辑一笔</figcaption>${p5}</figure>
</div>
<div class="notes wide"><h3>要说明的两点</h3><ul>
  <li>网页 App 没有服务器，不能到点推送通知。所以是<b>打开 App 时</b>检查：错过的日子会一起补出来，不会漏。</li>
  <li>记一笔里也可以加一个「设为每月固定」，记完房租顺手设上。</li></ul></div>
</section>

<section class="sect"><h2>三、年度回顾<span>统计页顶上切「月 / 年」</span></h2>
<div class="rowf">
  <figure><figcaption>⑥ 手机：统计 › 年</figcaption>${p6}</figure>
  <figure class="grow"><figcaption>⑦ 电脑：左边总数和 12 个月，右边分类和这一年的几个数</figcaption>${desk}</figure>
</div></section>
</body></html>`;
writeFileSync('design/design-demos/tier1.html', html);
console.log('ok', html.length);
