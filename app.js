/* Gym Battle post-event reports — one report per Gym Battle (GvG5, GvG4), the same pages over each, one row of filters
   scoping them all, and a page comparing the two. Every chart has a table view ("Table"), so no value is reachable only
   by hovering. */
(() => {
const D = window.GVG;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const fmtK = n => (Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 }) + 'M' : Math.abs(n) >= 1e3 ? (n / 1e3).toLocaleString('en-US', { maximumFractionDigits: 1 }) + 'k' : String(Math.round(n)));
const pct = (a, b) => (b ? (a / b * 100).toLocaleString('en-US', { maximumFractionDigits: 1 }) + '%' : '—');
const sign = v => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const dt = iso => new Date(iso).toLocaleString('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = iso => new Date(iso).toLocaleDateString('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' });
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const SERIES = () => [1, 2, 3, 4, 5, 6, 7, 8].map(i => css(`--s${i}`));
const narrow = () => innerWidth < 640;   // phones: long category axes thin out their labels
const H = 3600e3;
const ROUND_LABELS = ['Round 1', 'Round 2', 'Round 3', ...Array.from({ length: 13 }, (_, i) => `EX ${i + 1}`)];
const ROUNDS = ROUND_LABELS.length;                                // 16: Round 1-3, EX 1-13
const roundLabel = r => ROUND_LABELS[r - 1] || `R${r}`;
const KINDS = ['On own type', 'Reinforcement', 'Off-plan support'];
const norm = n => String(n || '').trim().toLowerCase();

// ── The model of the Gym Battle in view (set by useSeason) ──
let G, S, P, T0, T1, STD, LEADERS, FULL, MEMBERS, SQUADS, RUNS, ALL, ROLES_AT_RUN;
const capOf = r => S.circuits[Math.min(r, S.circuits.length) - 1].pts;
const leaderOf = n => LEADERS.find(l => l.name === n);
const planFor = (leader, r) => (P ? (leader.group === 'Standard' ? P.standard : P.hard)[r - 1] || 0 : 0);
const memberOf = id => G.members.find(m => m.id === id);
// Tickets handed out to one member by an instant: day 1, then a few each day, up to the cap
const allowance = t => (t < T0 ? 0 : Math.min(S.cap, S.day1 + S.daily * Math.floor((t - T0) / (24 * H))));
// When each (stage, round) was cleared: the run that filled its points
function clears(list) {
  const got = new Map(), when = new Map();
  for (const r of list) {
    const k = `${r.leader}|${r.round}`;
    const v = (got.get(k) || 0) + r.score; got.set(k, v);
    if (v >= capOf(r.round) && !when.has(k)) when.set(k, r.t);
  }
  return { got, when };
}
function useSeason(key) {
  G = D.seasons.find(x => x.key === key) || D.seasons[0];
  S = G.season; P = G.plan; T0 = Date.parse(S.start); T1 = Date.parse(S.end);
  STD = new Set(P?.standardTypes || []);
  LEADERS = S.leaders.map((l, i) => ({ name: l.name, type: (l.weakness || [])[0], group: P ? (STD.has((l.weakness || [])[0]) ? 'Standard' : 'Hard') : '', slot: i }));
  FULL = Array.from({ length: ROUNDS }, (_, i) => capOf(i + 1)).reduce((a, b) => a + b, 0);   // points to clear EX 13 on one stage
  MEMBERS = G.members.filter(m => !m.banned);
  SQUADS = [...new Set(MEMBERS.map(m => m.main).filter(Boolean))].sort((a, b) => ((LEADERS.findIndex(l => l.type === a) + 99) % 99) - ((LEADERS.findIndex(l => l.type === b) + 99) % 99) || a.localeCompare(b));
  // the main type when the run was logged; a Gym Battle from before battle roles has only the roles set afterwards
  ROLES_AT_RUN = G.runs.some(r => r.main);
  const kindOf = r => { const t = leaderOf(r.leader)?.type, m = memberOf(r.uid), main = ROLES_AT_RUN ? r.main : m?.main, rein = ROLES_AT_RUN ? r.rein : m?.rein;
    return !main || !t ? 'Unclassified' : main === t ? KINDS[0] : rein === t ? KINDS[1] : KINDS[2]; };
  RUNS = G.runs.map(r => ({ ...r, t: Math.min(Date.parse(r.at), T1), L: leaderOf(r.leader), kind: kindOf(r), squad: memberOf(r.uid)?.main || '—' })).sort((a, b) => a.t - b.t || a.id - b.id);
  ALL = clears(RUNS);
}

// ── Both Gym Battles, for the comparison page (oldest first) ──
function seasonModel(src) {
  const s = src.season, t0 = Date.parse(s.start), t1 = Date.parse(s.end);
  const runs = src.runs.map(r => ({ ...r, t: Math.min(Date.parse(r.at), t1) })).sort((a, b) => a.t - b.t || a.id - b.id);
  const cap = r => s.circuits[Math.min(r, s.circuits.length) - 1].pts;
  const got = new Map(), when = new Map();
  for (const r of runs) { const k = `${r.leader}|${r.round}`, v = (got.get(k) || 0) + r.score; got.set(k, v); if (v >= cap(r.round) && !when.has(k)) when.set(k, r.t); }
  const roundAt = n => { const ts = s.leaders.map(l => when.get(`${l.name}|${n}`)); return ts.every(Boolean) ? Math.max(...ts) : null; };
  return { label: src.label, s, t0, t1, runs, pts: runs.reduce((a, r) => a + r.score, 0), tk: runs.reduce((a, r) => a + r.tickets, 0), roundAt, logged: runs.some(r => r.logged) };
}
const BY_AGE = [...D.seasons].sort((a, b) => Date.parse(a.season.start) - Date.parse(b.season.start));
const PREV = BY_AGE.length > 1 ? seasonModel(BY_AGE.at(-2)) : null, NOW = seasonModel(BY_AGE.at(-1));

// ── Pages, the Gym Battle in view and the filters; the address is "#overview" (newest) or "#gvg4-overview" ──
const F = { group: '', leader: '', squad: '', member: '' };
const PAGES = () => [
  ['overview', 'Overview', 'Where the gym finished, and how the points and tickets built up over the week.'],
  ...(P ? [['plan', 'Plan vs actual', 'How closely the tickets spent on each stage and round followed the ticket plan for a full EX 13 clear.']] : []),
  ['squads', 'Type squads', 'Where each core squad (members sharing a main type) spent its tickets, and how well.'],
  ['pace', 'Pace', 'How fast each stage moved through the rounds, day by day and hour by hour.'],
  ['members', 'Members', 'Points, tickets and efficiency for every member.'],
  ...(PREV ? [['compare', `${PREV.label} vs ${NOW.label}`, `${PREV.s.name} against ${NOW.s.name}: the same ticket budget and the same round thresholds, so the two weeks compare like for like.`]] : []),
];
const NEWEST = BY_AGE.at(-1).key;
let page = 'overview';
function fromHash() {
  const m = /^(?:(gvg\d+)-)?([a-z]+)$/.exec(location.hash.slice(1)) || [];
  useSeason(m[1] && D.seasons.some(x => x.key === m[1]) ? m[1] : NEWEST);
  page = PAGES().some(p => p[0] === m[2]) ? m[2] : 'overview';
}
const hashOf = () => (G.key === NEWEST ? `#${page}` : `#${G.key}-${page}`);
const inStage = l => (!F.group || l.group === F.group) && (!F.leader || l.name === F.leader);
const filtered = () => RUNS.filter(r => inStage(r.L) && (!F.squad || r.squad === F.squad) && (!F.member || r.uid === F.member));
const stages = () => LEADERS.filter(inStage);
const people = () => MEMBERS.filter(m => (!F.squad || m.main === F.squad) && (!F.member || m.id === F.member));
const peopleFiltered = () => !!(F.squad || F.member);

function filtersHtml() {
  const sel = (k, label, list) => `<select data-f="${k}" aria-label="${label}" class="${F[k] ? 'set' : ''}">${list.map(([v, l]) => `<option value="${esc(v)}" ${v === F[k] ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const any = Object.values(F).some(Boolean);
  return (P ? sel('group', 'Stage group', [['', 'All stage groups'], ['Standard', 'Standard stages'], ['Hard', 'Hard stages']]) : '')
    + sel('leader', 'Stage', [['', 'All stages'], ...LEADERS.filter(l => !F.group || l.group === F.group).map(l => [l.name, `${l.name} · ${l.type}`])])
    + sel('squad', 'Squad', [['', 'All squads'], ...SQUADS.map(s => [s, `${s} squad (${MEMBERS.filter(m => m.main === s).length})`])])
    + sel('member', 'Member', [['', 'All members'], ...MEMBERS.filter(m => !F.squad || m.main === F.squad).sort((a, b) => a.name.localeCompare(b.name)).map(m => [m.id, m.name])])
    + (any ? `<button type="button" class="reset" data-reset>Clear filters</button>` : '');
}

// ── Charts: ECharts on the palette's tokens; each card can flip to its table ──
const charts = [];
const base = () => ({
  animationDuration: 350, textStyle: { fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif', color: css('--ink-2'), fontSize: 12 },
  grid: { left: 4, right: 18, top: 40, bottom: 4, containLabel: true },
  tooltip: { backgroundColor: css('--surface'), borderColor: css('--border'), borderWidth: 1, padding: [10, 12], extraCssText: 'border-radius:10px;box-shadow:0 8px 24px -8px rgba(0,0,0,.18)', textStyle: { color: css('--ink'), fontSize: 12 }, confine: true },
  legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, itemGap: 16, textStyle: { color: css('--ink-2') } },
});
const axis = (o = {}) => ({ axisLine: { show: o.type === 'category', lineStyle: { color: css('--axis') } }, axisTick: { show: false },
  axisLabel: { color: css('--muted'), ...(o.type === 'time' ? { formatter: '{d} {MMM}', hideOverlap: true } : {}) }, splitLine: { lineStyle: { color: css('--grid') } }, ...o });
const merge = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge({ ...a[k] }, v) : v; return a; };
const ttRow = (color, label, value) => `<div style="display:flex;gap:8px;align-items:center;margin:3px 0"><i style="width:12px;height:2px;border-radius:1px;background:${color};display:inline-block"></i><b style="font-weight:600">${value}</b><span style="opacity:.7">${esc(label)}</span></div>`;
const ttHead = s => `<div style="font-weight:600;margin-bottom:4px">${s}</div>`;

function card({ id, title, sub = '', w = 6, h = '', wide = false, option, table, html }) {
  return { id, html: `<section class="card w${w}" id="c-${id}"><header><div><h3>${esc(title)}</h3>${sub ? `<p>${sub}</p>` : ''}</div><span class="sp"></span>
    ${table ? `<button type="button" class="tv" data-tv="${id}" aria-pressed="false">Table</button>` : ''}</header>
    ${html ?? `<div class="${wide ? 'hscroll' : ''}" id="ch-${id}-box"><div class="chart ${h} ${wide ? 'wide' : ''}" id="ch-${id}" role="img" aria-label="${esc(title)}"></div></div>`}
    ${table ? `<div class="tablewrap" id="tb-${id}" hidden>${tableHtml(table)}</div>` : ''}</section>`, option, table };
}
function tableHtml({ cols, rows }) {
  return `<table><thead><tr>${cols.map((c, i) => `<th class="${c.n ? 'n' : ''}" data-sort="${i}">${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td class="${cols[i].n ? 'n' : ''} ${cols[i].cls ? cols[i].cls(v) : ''}">${cols[i].f ? cols[i].f(v) : esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
const devCol = label => ({ label, n: 1, f: sign, cls: v => (v > 0 ? 'pos' : v < 0 ? 'neg' : '') });
const kpi = (label, value, note, meter) => ({ html: `<div class="kpi"><small>${label}</small><b>${value}</b><em>${note}</em>${meter != null ? `<div class="meter"><i style="width:${Math.max(0, Math.min(100, meter))}%"></i></div>` : ''}</div>` });

// ═════════ Overview ═════════
function overview() {
  const R = filtered(), out = [];
  if (RUNS.some(r => r.logged)) out.push({ html: `<p class="note">${esc(S.name)} kept no battle times: each run is placed at the time it was logged, usually within minutes of the battle.</p>` });
  const pts = R.reduce((a, r) => a + r.score, 0), tk = R.reduce((a, r) => a + r.tickets, 0);
  const whole = !F.group && !F.leader && !peopleFiltered();
  const granted = Math.min(S.gymCap, people().length * S.cap);
  const st = stages();
  const cleared13 = st.filter(l => ALL.when.has(`${l.name}|${ROUNDS}`)).length;
  const lastRound = Math.max(0, ...R.map(r => r.round));
  const gymPts = RUNS.reduce((a, r) => a + r.score, 0), gymTk = RUNS.reduce((a, r) => a + r.tickets, 0);
  const goal = whole && S.target;
  out.push(kpi('Total points', fmtK(pts), goal ? `${pct(pts, S.target)} of the ${fmtK(S.target)} target` : whole ? 'no target was set' : `${pct(pts, gymPts)} of the gym's points`, goal ? pts / S.target * 100 : null));
  out.push(kpi('Tickets used', fmt(tk), !F.group && !F.leader ? `of ${fmt(granted)} handed out` : `${pct(tk, gymTk)} of the gym's tickets`, !F.group && !F.leader ? tk / granted * 100 : null));
  out.push(kpi('Points per ticket', fmtK(tk ? pts / tk : 0), 'average over every run'));
  out.push(kpi('Runs', fmt(R.length), `by ${fmt(new Set(R.map(r => r.uid)).size)} members`));
  out.push(kpi('Furthest round', lastRound ? roundLabel(lastRound) : '—', 'the last round with a run'));
  out.push(kpi('Full EX 13 clears', `${cleared13} / ${st.length}`, `stages that reached ${fmtK(FULL)}`));

  let acc = 0; const cum = R.map(r => [r.t, (acc += r.score)]);
  out.push(card({ id: 'cum', w: 8, title: 'Points over time', sub: goal ? `Cumulative points; the line marks the ${fmt(S.target)} target` : whole ? 'Cumulative points' : 'Cumulative points for the current filters',
    option: merge(base(), { legend: { show: false }, grid: { top: 24 }, tooltip: { trigger: 'axis', formatter: p => `${ttHead(dt(p[0].value[0]))}${ttRow(css('--s1'), 'points so far', fmt(p[0].value[1]))}` },
      xAxis: axis({ type: 'time', min: T0, max: T1, splitLine: { show: false } }), yAxis: axis({ type: 'value', axisLabel: { color: css('--muted'), formatter: fmtK } }),
      series: [{ type: 'line', step: 'end', showSymbol: false, lineStyle: { width: 2, color: css('--s1') }, itemStyle: { color: css('--s1') },
        areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: css('--s1') + '2e' }, { offset: 1, color: css('--s1') + '00' }] } }, data: cum,
        markLine: goal ? { symbol: 'none', label: { formatter: 'Target', position: 'insideEndTop', color: css('--ink-2') }, lineStyle: { color: css('--muted'), type: 'solid', width: 1 }, data: [{ yAxis: S.target }] } : undefined }] }),
    table: { cols: [{ label: 'Time' }, { label: 'Member' }, { label: 'Stage' }, { label: 'Round' }, { label: 'Points', n: 1, f: fmt }, { label: 'Cumulative', n: 1, f: fmt }],
      rows: R.map((r, i) => [dt(r.at), r.name, r.leader, roundLabel(r.round), r.score, cum[i][1]]) } }));

  const byStage = st.map(l => ({ l, v: R.filter(r => r.leader === l.name).reduce((a, r) => a + r.score, 0) }));
  out.push(card({ id: 'stages', w: 4, title: 'Points by stage', sub: `Share of a full EX 13 clear (${fmtK(FULL)})`,
    option: merge(base(), { legend: { show: false }, grid: { top: 6, right: 44 }, tooltip: { trigger: 'item', formatter: p => `${ttHead(esc(p.name))}${ttRow(css('--s1'), 'points', fmt(p.value))}${ttRow(css('--muted'), 'of a full clear', pct(p.value, FULL))}` },
      xAxis: axis({ type: 'value', max: FULL, axisLabel: { show: false }, splitLine: { show: false } }), yAxis: axis({ type: 'category', inverse: true, data: byStage.map(x => x.l.name), axisLine: { show: false } }),
      series: [{ type: 'bar', barWidth: 10, showBackground: true, backgroundStyle: { color: css('--grid'), borderRadius: 5 }, itemStyle: { color: css('--s1'), borderRadius: 5 }, data: byStage.map(x => x.v),
        label: { show: true, position: 'right', color: css('--ink-2'), fontSize: 11, formatter: p => pct(p.value, FULL) } }] }),
    table: { cols: [{ label: 'Stage' }, { label: 'Type' }, { label: 'Group' }, { label: 'Points', n: 1, f: fmt }, { label: 'Of full clear', n: 1 }], rows: byStage.map(x => [x.l.name, x.l.type, x.l.group, x.v, pct(x.v, FULL)]) } }));

  const hours = []; for (let t = T0; t <= T1; t += H) hours.push(t);
  const used = hours.map(t => [t, R.filter(r => r.t <= t).reduce((a, r) => a + r.tickets, 0)]);
  const n = people().length;
  const give = hours.map(t => [t, Math.min(S.gymCap, n * allowance(t))]);
  out.push(card({ id: 'tix', w: 6, title: 'Tickets used vs handed out', sub: F.group || F.leader ? 'Tickets handed out are for the filtered members, across all stages' : 'The gap between the lines is the tickets held back',
    option: merge(base(), { tooltip: { trigger: 'axis', formatter: p => `${ttHead(dt(p[0].value[0]))}${p.map(x => ttRow(x.color, x.seriesName, fmt(x.value[1]))).join('')}` },
      xAxis: axis({ type: 'time', min: T0, max: T1, splitLine: { show: false } }), yAxis: axis({ type: 'value' }),
      series: [{ name: 'Handed out', type: 'line', step: 'end', showSymbol: false, lineStyle: { width: 2, color: css('--s2') }, itemStyle: { color: css('--s2') }, data: give },
        { name: 'Used', type: 'line', showSymbol: false, lineStyle: { width: 2, color: css('--s1') }, itemStyle: { color: css('--s1') }, data: used }] }),
    table: { cols: [{ label: 'Time' }, { label: 'Handed out', n: 1, f: fmt }, { label: 'Used', n: 1, f: fmt }, { label: 'Held back', n: 1, f: fmt }],
      rows: hours.filter((_, i) => i % 24 === 23 || i === hours.length - 1).map(t => { const g = Math.min(S.gymCap, n * allowance(t)), u = R.filter(r => r.t <= t).reduce((a, r) => a + r.tickets, 0); return [dt(new Date(t).toISOString()), g, u, g - u]; }) } }));

  const rc = roundClears(st);
  out.push(card({ id: 'rounds', w: 6, title: 'When each round was cleared', sub: 'Hours from the start until every stage in view cleared the round',
    option: merge(base(), { legend: { show: false }, grid: { top: 16 }, tooltip: { trigger: 'item', formatter: p => `${ttHead(esc(p.name))}${ttRow(css('--s1'), 'hours after the start', p.value == null ? 'not cleared' : p.value.toFixed(1))}${rc[p.dataIndex].at ? `<div style="opacity:.7">${dt(new Date(rc[p.dataIndex].at).toISOString())}</div>` : ''}` },
      xAxis: axis({ type: 'category', data: rc.map(x => roundLabel(x.r).replace('Round ', 'R')), axisLabel: { color: css('--muted'), interval: narrow() ? 'auto' : 0 } }), yAxis: axis({ type: 'value', axisLabel: { color: css('--muted'), formatter: v => `${v}h` } }),
      series: [{ type: 'bar', barWidth: '48%', itemStyle: { color: css('--s1'), borderRadius: [4, 4, 0, 0] }, data: rc.map(x => (x.at ? +((x.at - T0) / H).toFixed(1) : null)) }] }),
    table: { cols: [{ label: 'Round' }, { label: 'Cleared at' }, { label: 'Hours after start', n: 1 }, { label: 'Stages cleared', n: 1 }],
      rows: rc.map(x => [roundLabel(x.r), x.at ? dt(new Date(x.at).toISOString()) : 'not cleared', x.at ? ((x.at - T0) / H).toFixed(1) : '—', `${x.done}/${st.length}`]) } }));
  return out;
}
function roundClears(st) {
  return Array.from({ length: ROUNDS }, (_, i) => {
    const r = i + 1, ts = st.map(l => ALL.when.get(`${l.name}|${r}`));
    return { r, at: ts.every(Boolean) && ts.length ? Math.max(...ts) : null, done: ts.filter(Boolean).length };
  });
}

// ═════════ Plan vs actual (always the whole gym: the plan is the gym's) ═════════
function planPage() {
  const out = [], st = stages();
  out.push({ html: `<p class="note">This page always counts <b>the whole gym</b>, since the ticket plan is the gym's: the stage filters apply, the squad and member filters do not. Plan: <b>${esc(P.title)}</b> — ${P.standard.reduce((a, b) => a + b)} tickets per Standard stage, ${P.hard.reduce((a, b) => a + b)} per Hard stage.</p>` });
  const act = (l, r) => RUNS.filter(x => x.leader === l.name && x.round === r).reduce((a, x) => a + x.tickets, 0);
  const cells = [], rows = [];
  let maxDev = 1;
  st.forEach((l, yi) => { for (let r = 1; r <= ROUNDS; r++) { const a = act(l, r), p = planFor(l, r), d = a - p; maxDev = Math.max(maxDev, Math.abs(d)); cells.push([r - 1, yi, d, a, p]);
    const got = ALL.got.get(`${l.name}|${r}`); rows.push([l.name, l.type, l.group, roundLabel(r), p, a, d, ALL.when.has(`${l.name}|${r}`) ? 'cleared' : got ? pct(got, capOf(r)) : 'not started']); } });
  out.push(card({ id: 'heat', w: 12, h: 'tall', wide: true, title: 'Deviation from plan, by stage and round',
    sub: 'Each cell reads actual / planned tickets. Red: more tickets than planned · blue: fewer · grey: on plan.',
    option: merge(base(), { legend: { show: false }, grid: { top: 6, bottom: 52 },
      tooltip: { trigger: 'item', formatter: p => { const [x, y, d, a, pl] = p.value, l = st[y]; return `${ttHead(`${esc(l.name)} · ${esc(l.type)} · ${roundLabel(x + 1)}`)}${ttRow(css('--s1'), 'actual', a + ' tickets')}${ttRow(css('--muted'), 'planned', pl + ' tickets')}${ttRow(d > 0 ? css('--div-pos') : css('--div-neg'), 'difference', sign(d))}`; } },
      xAxis: axis({ type: 'category', data: ROUND_LABELS.map(r => r.replace('Round ', 'R')), axisLine: { show: false }, axisLabel: { color: css('--muted'), interval: 0 } }),
      yAxis: axis({ type: 'category', inverse: true, data: st.map(l => `${l.name} · ${l.type}`), axisLine: { show: false }, splitLine: { show: false } }),
      visualMap: { type: 'continuous', min: -maxDev, max: maxDev, dimension: 2, calculable: false, orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 8, itemHeight: 200,
        text: ['More than planned', 'Fewer than planned'], textGap: 10, textStyle: { color: css('--ink-2') }, inRange: { color: [css('--div-neg'), css('--div-mid'), css('--div-pos')] } },
      series: [{ type: 'heatmap', data: cells, itemStyle: { borderColor: css('--surface'), borderWidth: 3, borderRadius: 6 },
        label: { show: true, fontSize: 11, color: css('--ink'), formatter: p => `${p.value[3]}/${p.value[4]}` }, emphasis: { itemStyle: { borderColor: css('--ink'), borderWidth: 1 } } }] }),
    table: { cols: [{ label: 'Stage' }, { label: 'Type' }, { label: 'Group' }, { label: 'Round' }, { label: 'Planned', n: 1 }, { label: 'Actual', n: 1 }, devCol('Difference'), { label: 'Round progress' }], rows } }));

  const perRound = Array.from({ length: ROUNDS }, (_, i) => { const r = i + 1; return { r, plan: st.reduce((a, l) => a + planFor(l, r), 0), act: st.reduce((a, l) => a + act(l, r), 0) }; });
  const short = r => roundLabel(r).replace('Round ', 'R');
  out.push(card({ id: 'pr', w: 6, title: 'Tickets per round', sub: 'Planned vs actual',
    option: merge(base(), { tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: css('--grid') + '80' } }, formatter: p => `${ttHead(roundLabel(p[0].dataIndex + 1))}${p.map(x => ttRow(x.color, x.seriesName, x.value + ' tickets')).join('')}${ttRow(css('--muted'), 'difference', sign(p[1].value - p[0].value))}` },
      xAxis: axis({ type: 'category', data: perRound.map(x => short(x.r)), axisLabel: { color: css('--muted'), interval: narrow() ? 'auto' : 0 } }), yAxis: axis({ type: 'value' }),
      series: [{ name: 'Planned', type: 'bar', barGap: '15%', barWidth: '30%', itemStyle: { color: css('--s2'), borderRadius: [3, 3, 0, 0] }, data: perRound.map(x => x.plan) },
        { name: 'Actual', type: 'bar', barWidth: '30%', itemStyle: { color: css('--s1'), borderRadius: [3, 3, 0, 0] }, data: perRound.map(x => x.act) }] }),
    table: { cols: [{ label: 'Round' }, { label: 'Planned', n: 1 }, { label: 'Actual', n: 1 }, devCol('Difference')], rows: perRound.map(x => [roundLabel(x.r), x.plan, x.act, x.act - x.plan]) } }));

  let a1 = 0, a2 = 0; const cumP = perRound.map(x => (a1 += x.plan)), cumA = perRound.map(x => (a2 += x.act));
  out.push(card({ id: 'pc', w: 6, title: 'Cumulative tickets through the rounds', sub: 'Actual above planned means tickets were going faster than planned',
    option: merge(base(), { grid: { right: 44 }, tooltip: { trigger: 'axis', formatter: p => `${ttHead(roundLabel(p[0].dataIndex + 1))}${p.map(x => ttRow(x.color, x.seriesName, x.value + ' tickets')).join('')}` },
      xAxis: axis({ type: 'category', boundaryGap: false, data: perRound.map(x => short(x.r)), axisLabel: { color: css('--muted'), interval: narrow() ? 'auto' : 0 } }), yAxis: axis({ type: 'value' }),
      series: [['Planned', cumP, '--s2'], ['Actual', cumA, '--s1']].map(([name, data, c]) => ({ name, type: 'line', symbol: 'circle', symbolSize: 8, lineStyle: { width: 2, color: css(c) },
        itemStyle: { color: css(c), borderColor: css('--surface'), borderWidth: 2 }, data, endLabel: { show: true, color: css('--ink-2'), formatter: p => p.value } })) }),
    table: { cols: [{ label: 'Round' }, { label: 'Planned (cumulative)', n: 1 }, { label: 'Actual (cumulative)', n: 1 }, devCol('Difference')], rows: perRound.map((x, i) => [roundLabel(x.r), cumP[i], cumA[i], cumA[i] - cumP[i]]) } }));

  const perStage = st.map(l => ({ l, plan: Array.from({ length: ROUNDS }, (_, i) => planFor(l, i + 1)).reduce((a, b) => a + b, 0), act: RUNS.filter(r => r.leader === l.name).reduce((a, r) => a + r.tickets, 0), pts: RUNS.filter(r => r.leader === l.name).reduce((a, r) => a + r.score, 0) }));
  out.push(card({ id: 'ps', w: 6, title: 'Tickets by stage', sub: 'Planned vs actual over the whole event; the figure is the difference',
    option: merge(base(), { grid: { right: 40 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: css('--grid') + '80' } }, formatter: p => `${ttHead(esc(p[0].name))}${p.map(x => ttRow(x.color, x.seriesName, x.value + ' tickets')).join('')}` },
      xAxis: axis({ type: 'value' }), yAxis: axis({ type: 'category', inverse: true, data: perStage.map(x => `${x.l.name} · ${x.l.type}`), axisLine: { show: false }, splitLine: { show: false } }),
      series: [{ name: 'Planned', type: 'bar', barGap: '20%', barWidth: 8, itemStyle: { color: css('--s2'), borderRadius: [0, 4, 4, 0] }, data: perStage.map(x => x.plan) },
        { name: 'Actual', type: 'bar', barWidth: 8, itemStyle: { color: css('--s1'), borderRadius: [0, 4, 4, 0] }, data: perStage.map(x => x.act), label: { show: true, position: 'right', color: css('--ink-2'), fontSize: 11, formatter: p => sign(p.value - perStage[p.dataIndex].plan) } }] }),
    table: { cols: [{ label: 'Stage' }, { label: 'Type' }, { label: 'Group' }, { label: 'Planned', n: 1 }, { label: 'Actual', n: 1 }, devCol('Difference'), { label: 'Points', n: 1, f: fmt }, { label: 'Points / ticket', n: 1, f: fmt }],
      rows: perStage.map(x => [x.l.name, x.l.type, x.l.group, x.plan, x.act, x.act - x.plan, x.pts, x.act ? x.pts / x.act : 0]) } }));
  out.push(insights(st, perRound, perStage, cumP, cumA));
  return out;
}
// Key findings, written from the numbers
function insights(st, perRound, perStage, cumP, cumA) {
  const li = [];
  const tp = perStage.reduce((a, x) => a + x.plan, 0), ta = perStage.reduce((a, x) => a + x.act, 0);
  li.push(`<b>${ta}</b> tickets spent against <b>${tp}</b> planned (${sign(ta - tp)}).`);
  for (const g of ['Standard', 'Hard']) {
    const xs = perStage.filter(x => x.l.group === g); if (!xs.length) continue;
    const p = xs.reduce((a, x) => a + x.plan, 0), a = xs.reduce((s, x) => s + x.act, 0);
    li.push(`<b>${g} stages</b> used ${a} tickets against ${p} planned (${sign(a - p)}, ${pct(a, p)} of plan).`);
  }
  const ranked = [...perStage].sort((a, b) => (b.act - b.plan) - (a.act - a.plan));
  const over = ranked[0], under = ranked.at(-1);
  if (over && over.act > over.plan) li.push(`Furthest over plan: <b>${esc(over.l.name)}</b> (${esc(over.l.type)}), ${sign(over.act - over.plan)} tickets at only ${fmtK(over.act ? over.pts / over.act : 0)} points per ticket.`);
  if (under && under.act < under.plan) li.push(`Most economical: <b>${esc(under.l.name)}</b> (${esc(under.l.type)}), ${sign(under.act - under.plan)} tickets against plan at ${fmtK(under.act ? under.pts / under.act : 0)} points per ticket.`);
  const early = perRound.map((x, i) => ({ ...x, gap: cumA[i] - cumP[i] })).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  if (early && early.gap) li.push(`The widest gap came at <b>${roundLabel(early.r)}</b>: ${Math.abs(early.gap)} tickets ${early.gap > 0 ? 'ahead of' : 'behind'} the plan's pace.`);
  const big = perRound.filter(x => x.act - x.plan >= 4).map(x => `${roundLabel(x.r)} (${sign(x.act - x.plan)})`);
  if (big.length) li.push(`Rounds that cost more than planned (4+ tickets): ${big.join(', ')}.`);
  const small = perRound.filter(x => x.plan - x.act >= 4).map(x => `${roundLabel(x.r)} (${sign(x.act - x.plan)})`);
  if (small.length) li.push(`Rounds that cost less (4+ tickets): ${small.join(', ')}.`);
  const notDone = st.filter(l => !ALL.when.has(`${l.name}|${ROUNDS}`));
  if (notDone.length) li.push(`Not fully cleared in ${roundLabel(ROUNDS)}: ${notDone.map(l => `<b>${esc(l.name)}</b> ${pct(ALL.got.get(`${l.name}|${ROUNDS}`) || 0, capOf(ROUNDS))}`).join(', ')}.`);
  return { html: `<section class="card w6 insights"><header><div><h3>Key findings</h3><p>Written from the data; follows the stage filters</p></div></header><ol>${li.map(x => `<li>${x}</li>`).join('')}</ol></section>` };
}

// ═════════ Type squads ═════════
function squadsPage() {
  const R = filtered(), out = [];
  if (!ROLES_AT_RUN) { const none = MEMBERS.filter(m => !m.main && RUNS.some(r => r.uid === m.id)); out.push({ html: `<p class="note">${esc(S.name)} ran before battle roles existed. Squads here use the main types set for it afterwards${none.length ? `; ${none.length} members who played have none and are left out (${esc(none.map(m => m.name).join(', '))})` : ''}.</p>` }); }
  const sq = SQUADS.filter(s => !F.squad || s === F.squad);
  const colorK = [css('--s1'), css('--s2'), css('--s3')];
  const tk = (s, k) => R.filter(r => r.squad === s && r.kind === k).reduce((a, r) => a + r.tickets, 0);
  out.push(card({ id: 'sqk', w: 6, title: 'Where each squad spent its tickets', sub: 'On own type: the stage weak to their main type · Reinforcement: the type they back up · Off-plan: any other stage',
    option: merge(base(), { grid: { top: 40 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: css('--grid') + '80' } }, formatter: p => `${ttHead(esc(p[0].name) + ' squad')}${p.map(x => ttRow(x.color, x.seriesName, x.value + ' tickets')).join('')}` },
      xAxis: axis({ type: 'category', data: sq, axisLabel: { color: css('--muted'), interval: 0 } }), yAxis: axis({ type: 'value' }),
      series: KINDS.map((k, i) => ({ name: k, type: 'bar', stack: 'k', barWidth: '42%', itemStyle: { color: colorK[i], borderColor: css('--surface'), borderWidth: 2, borderRadius: i === KINDS.length - 1 ? [4, 4, 0, 0] : 0 }, data: sq.map(s => tk(s, k)) })) }),
    table: { cols: [{ label: 'Squad' }, { label: 'Members', n: 1 }, ...KINDS.map(k => ({ label: k, n: 1 })), { label: 'Total', n: 1 }, { label: 'On own type', n: 1 }],
      rows: sq.map(s => { const v = KINDS.map(k => tk(s, k)), t = v.reduce((a, b) => a + b, 0); return [s, MEMBERS.filter(m => m.main === s).length, ...v, t, pct(v[0], t)]; }) } }));

  const eff = sq.map(s => { const rs = R.filter(r => r.squad === s), own = rs.filter(r => r.kind === KINDS[0]); const t = rs.reduce((a, r) => a + r.tickets, 0), p = rs.reduce((a, r) => a + r.score, 0), to = own.reduce((a, r) => a + r.tickets, 0), po = own.reduce((a, r) => a + r.score, 0); return { s, t, p, eff: t ? p / t : 0, own: to ? po / to : 0 }; });
  out.push(card({ id: 'sqe', w: 6, title: 'Points per ticket, by squad', sub: 'Every run of the squad, support runs included',
    option: merge(base(), { legend: { show: false }, grid: { top: 24 }, tooltip: { trigger: 'item', formatter: p => `${ttHead(esc(p.name) + ' squad')}${ttRow(css('--s1'), 'points per ticket', fmt(p.value))}${ttRow(css('--muted'), 'tickets', eff[p.dataIndex].t)}${ttRow(css('--muted'), 'points', fmt(eff[p.dataIndex].p))}` },
      xAxis: axis({ type: 'category', data: sq, axisLabel: { color: css('--muted'), interval: 0 } }), yAxis: axis({ type: 'value', axisLabel: { color: css('--muted'), formatter: fmtK } }),
      series: [{ type: 'bar', barWidth: '36%', itemStyle: { color: css('--s1'), borderRadius: [4, 4, 0, 0] }, data: eff.map(x => Math.round(x.eff)), label: { show: true, position: 'top', color: css('--ink-2'), fontSize: 11, formatter: p => fmtK(p.value) } }] }),
    table: { cols: [{ label: 'Squad' }, { label: 'Tickets', n: 1 }, { label: 'Points', n: 1, f: fmt }, { label: 'Points / ticket', n: 1, f: fmt }, { label: 'On own type', n: 1, f: fmt }], rows: eff.map(x => [x.s, x.t, x.p, x.eff, x.own]) } }));

  const st = stages(), cells = []; let mx = 1;
  sq.forEach((s, y) => st.forEach((l, x) => { const v = R.filter(r => r.squad === s && r.leader === l.name).reduce((a, r) => a + r.tickets, 0); mx = Math.max(mx, v); cells.push([x, y, v]); }));
  out.push(card({ id: 'sqm', w: 12, wide: true, title: 'Squads × stages', sub: 'Tickets by squad (rows) and stage (columns). A strong diagonal means squads fought their own stage.',
    option: merge(base(), { legend: { show: false }, grid: { top: 6, bottom: 44 }, tooltip: { trigger: 'item', formatter: p => `${ttHead(`${esc(sq[p.value[1]])} squad → ${esc(st[p.value[0]].name)}`)}${ttRow(css('--s1'), 'tickets', p.value[2])}` },
      xAxis: axis({ type: 'category', data: st.map(l => `${l.name}\n${l.type}`), axisLine: { show: false }, axisLabel: { color: css('--muted'), interval: 0, lineHeight: 15 } }), yAxis: axis({ type: 'category', inverse: true, data: sq.map(s => `${s} squad`), axisLine: { show: false }, splitLine: { show: false } }),
      visualMap: { min: 0, max: mx, orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 8, itemHeight: 180, text: ['More', 'Fewer'], textGap: 10, textStyle: { color: css('--ink-2') }, inRange: { color: [css('--seq-0'), css('--seq-1')] }, calculable: false },
      series: [{ type: 'heatmap', data: cells, itemStyle: { borderColor: css('--surface'), borderWidth: 3, borderRadius: 6 }, label: { show: true, fontSize: 11, color: css('--ink'), formatter: p => (p.value[2] || '') } }] }),
    table: { cols: [{ label: 'Squad' }, ...st.map(l => ({ label: `${l.name} (${l.type})`, n: 1 }))], rows: sq.map((s, y) => [s, ...st.map((_, x) => cells.find(c => c[0] === x && c[1] === y)[2])]) } }));
  return out;
}

// ═════════ Pace ═════════
function pacePage() {
  const R = filtered(), out = [], st = stages();
  if (RUNS.some(r => r.logged)) out.push({ html: `<p class="note">${esc(S.name)} kept no battle times: each run is placed at the time it was logged, so the hours below are when members logged.</p>` });
  const col = SERIES();
  out.push(card({ id: 'lp', w: 12, h: 'tall', wide: true, title: 'Points by stage over time', sub: `One line per stage; the top line marks a full ${roundLabel(ROUNDS)} clear (${fmtK(FULL)})`,
    option: merge(base(), { legend: { top: 0, type: 'scroll' }, grid: { top: 44 },
      tooltip: { trigger: 'axis', formatter: p => `${ttHead(dt(p[0].axisValue))}${[...p].sort((a, b) => b.value[1] - a.value[1]).map(x => ttRow(x.color, x.seriesName, fmtK(x.value[1]))).join('')}` },
      xAxis: axis({ type: 'time', min: T0, max: T1, splitLine: { show: false } }), yAxis: axis({ type: 'value', max: FULL, axisLabel: { color: css('--muted'), formatter: fmtK } }),
      series: st.map(l => { let a = 0; const pts = [[T0, 0], ...R.filter(r => r.leader === l.name).map(r => [r.t, (a += r.score)])]; pts.push([Math.min(T1, Date.now()), a]);
        return { name: `${l.name} · ${l.type}`, type: 'line', step: 'end', showSymbol: false, lineStyle: { width: 1.75, color: col[l.slot] }, itemStyle: { color: col[l.slot] }, data: pts,
          emphasis: { focus: 'series', lineStyle: { width: 2.5 } },
          endLabel: { show: st.length <= 4, color: css('--ink-2'), formatter: '{a}' },
          markLine: l === st[0] ? { symbol: 'none', label: { show: false }, lineStyle: { color: css('--muted'), type: 'solid', width: 1 }, data: [{ yAxis: FULL }] } : undefined }; }) }),
    table: { cols: [{ label: 'Stage' }, ...ROUND_LABELS.map(r => ({ label: `${r} cleared` }))], rows: st.map(l => [l.name, ...Array.from({ length: ROUNDS }, (_, i) => { const w = ALL.when.get(`${l.name}|${i + 1}`); return w ? dt(new Date(w).toISOString()) : '—'; })]) } }));

  const days = Math.ceil((T1 - T0) / (24 * H));
  const dayOf = t => Math.min(days - 1, Math.floor((t - T0) / (24 * H)));
  const perDay = Array.from({ length: days }, (_, d) => { const rs = R.filter(r => dayOf(r.t) === d); return { d, tk: rs.reduce((a, r) => a + r.tickets, 0), pts: rs.reduce((a, r) => a + r.score, 0), runs: rs.length }; });
  const dayLabel = d => `Day ${d + 1}`;
  const dayTitle = d => `Day ${d + 1} · ${day(new Date(T0 + d * 24 * H).toISOString())}`;
  out.push(card({ id: 'pd', w: 6, title: 'Tickets per day', sub: `A day starts at the daily reset (${dt(S.start).split(', ').pop()})`,
    option: merge(base(), { legend: { show: false }, grid: { top: 24 }, tooltip: { trigger: 'item', formatter: p => `${ttHead(dayTitle(p.dataIndex))}${ttRow(css('--s1'), 'tickets', p.value)}${ttRow(css('--muted'), 'runs', perDay[p.dataIndex].runs)}` },
      xAxis: axis({ type: 'category', data: perDay.map(x => dayLabel(x.d)) }), yAxis: axis({ type: 'value' }),
      series: [{ type: 'bar', barWidth: '40%', itemStyle: { color: css('--s1'), borderRadius: [4, 4, 0, 0] }, data: perDay.map(x => x.tk), label: { show: true, position: 'top', color: css('--ink-2'), fontSize: 11 } }] }),
    table: { cols: [{ label: 'Day' }, { label: 'Runs', n: 1 }, { label: 'Tickets', n: 1 }, { label: 'Points', n: 1, f: fmt }], rows: perDay.map(x => [dayTitle(x.d), x.runs, x.tk, x.pts]) } }));
  out.push(card({ id: 'pdp', w: 6, title: 'Points per day', sub: 'Later days pay more: each round needs more points',
    option: merge(base(), { legend: { show: false }, grid: { top: 24 }, tooltip: { trigger: 'item', formatter: p => `${ttHead(dayTitle(p.dataIndex))}${ttRow(css('--s1'), 'points', fmt(p.value))}` },
      xAxis: axis({ type: 'category', data: perDay.map(x => dayLabel(x.d)) }), yAxis: axis({ type: 'value', axisLabel: { color: css('--muted'), formatter: fmtK } }),
      series: [{ type: 'bar', barWidth: '40%', itemStyle: { color: css('--s1'), borderRadius: [4, 4, 0, 0] }, data: perDay.map(x => x.pts), label: { show: true, position: 'top', color: css('--ink-2'), fontSize: 11, formatter: p => fmtK(p.value) } }] }),
    table: { cols: [{ label: 'Day' }, { label: 'Points', n: 1, f: fmt }], rows: perDay.map(x => [dayTitle(x.d), x.pts]) } }));

  const hourOf = t => +new Date(t).toLocaleString('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' });
  const cells = []; let mx = 1;
  for (let d = 0; d < days; d++) for (let h = 0; h < 24; h++) { const v = R.filter(r => dayOf(r.t) === d && hourOf(r.t) === h).reduce((a, r) => a + r.tickets, 0); mx = Math.max(mx, v); cells.push([h, d, v]); }
  out.push(card({ id: 'ph', w: 12, wide: true, title: 'When the gym played', sub: `Tickets by hour of the day (${TZ}) and event day`,
    option: merge(base(), { legend: { show: false }, grid: { top: 6, bottom: 44 }, tooltip: { trigger: 'item', formatter: p => `${ttHead(`${dayTitle(p.value[1])}, ${String(p.value[0]).padStart(2, '0')}:00`)}${ttRow(css('--s1'), 'tickets', p.value[2])}` },
      xAxis: axis({ type: 'category', data: Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0')), axisLine: { show: false }, axisLabel: { color: css('--muted'), interval: 0 } }),
      yAxis: axis({ type: 'category', inverse: true, data: Array.from({ length: days }, (_, d) => dayLabel(d)), axisLine: { show: false }, splitLine: { show: false } }),
      visualMap: { min: 0, max: mx, orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 8, itemHeight: 180, text: ['More', 'Fewer'], textGap: 10, textStyle: { color: css('--ink-2') }, inRange: { color: [css('--seq-0'), css('--seq-1')] }, calculable: false },
      series: [{ type: 'heatmap', data: cells, itemStyle: { borderColor: css('--surface'), borderWidth: 3, borderRadius: 6 }, label: { show: true, fontSize: 10, color: css('--ink'), formatter: p => (p.value[2] || '') } }] }),
    table: { cols: [{ label: 'Day' }, ...Array.from({ length: 24 }, (_, h) => ({ label: String(h).padStart(2, '0'), n: 1 }))], rows: Array.from({ length: days }, (_, d) => [dayTitle(d), ...Array.from({ length: 24 }, (_, h) => cells[d * 24 + h][2])]) } }));
  return out;
}

// ═════════ Members ═════════
let msort = { i: 3, dir: -1 };
function membersPage() {
  const R = filtered(), out = [];
  const rows = people().map(m => { const rs = R.filter(r => r.uid === m.id), t = rs.reduce((a, r) => a + r.tickets, 0), p = rs.reduce((a, r) => a + r.score, 0), own = rs.filter(r => r.kind === KINDS[0]).reduce((a, r) => a + r.tickets, 0);
    const top = Object.entries(rs.reduce((o, r) => ((o[r.leader] = (o[r.leader] || 0) + r.tickets), o), {})).sort((a, b) => b[1] - a[1])[0];
    return [m.name, m.main || '—', m.rein || '—', p, t, t ? p / t : 0, rs.length, pct(own, t), top ? `${top[0]} (${top[1]})` : '—']; });
  const sorted = [...rows].sort((a, b) => (typeof a[msort.i] === 'number' ? (a[msort.i] - b[msort.i]) : String(a[msort.i]).localeCompare(String(b[msort.i]))) * msort.dir);
  const byEff = [...rows].filter(r => r[4]).sort((a, b) => b[5] - a[5]);
  out.push(card({ id: 'me', w: 5, h: 'tall', title: 'Points per ticket, by member', sub: 'For the stages in view',
    option: merge(base(), { legend: { show: false }, grid: { top: 6, right: 44 }, tooltip: { trigger: 'item', formatter: p => `${ttHead(esc(p.name))}${ttRow(css('--s1'), 'points per ticket', fmt(p.value))}${ttRow(css('--muted'), 'tickets', byEff[p.dataIndex][4])}` },
      xAxis: axis({ type: 'value', axisLabel: { show: false }, splitLine: { show: false } }), yAxis: axis({ type: 'category', inverse: true, data: byEff.map(r => r[0]), axisLine: { show: false }, axisLabel: { color: css('--ink-2'), interval: 0 }, splitLine: { show: false } }),
      series: [{ type: 'bar', barWidth: 8, showBackground: true, backgroundStyle: { color: css('--grid'), borderRadius: 4 }, itemStyle: { color: css('--s1'), borderRadius: 4 }, data: byEff.map(r => Math.round(r[5])), label: { show: true, position: 'right', color: css('--ink-2'), fontSize: 11, formatter: p => fmtK(p.value) } }] }) }));
  const cols = [{ label: 'Member' }, { label: 'Main type' }, { label: 'Backs up' }, { label: 'Points', n: 1, f: fmt }, { label: 'Tickets', n: 1 }, { label: 'Pts / ticket', n: 1, f: fmt }, { label: 'Runs', n: 1 }, { label: 'On own type', n: 1 }, { label: 'Most tickets on' }];
  out.push({ html: `<section class="card w7"><header><div><h3>All members</h3><p>Click a column heading to sort</p></div></header><div class="tablewrap" style="max-height:460px" data-mtable>${tableHtml({ cols, rows: sorted })}</div></section>` });
  return out;
}

// ═════════ vs the previous Gym Battle ═════════
function comparePage() {
  const A = PREV, B = NOW, out = [], a4 = PREV.label, b5 = NOW.label;
  const cA = css('--s2'), cB = css('--s1');
  out.push({ html: `<p class="note">Both Gym Battles had ${fmt(B.s.gymCap)} tickets and the same points per round, so totals compare directly. The filters do not apply on this page, since the two had different Gym Leaders.${A.logged ? ` ${esc(A.s.name)} kept no battle times: its runs are placed at the time they were logged, usually within minutes.` : ''}</p>` });
  const furthest = M => Math.max(...M.runs.map(r => r.round));
  const ppt = M => (M.tk ? M.pts / M.tk : 0);
  const people = M => new Set(M.runs.map(r => norm(r.name))).size;
  const delta = (a, b, f = fmtK) => { const d = b - a, p = a ? (d / a) * 100 : 0; return `${d >= 0 ? '+' : '−'}${f(Math.abs(d))} (${d >= 0 ? '+' : '−'}${Math.abs(p).toFixed(0)}%) vs ${a4}`; };
  out.push(kpi('Total points', fmtK(B.pts), delta(A.pts, B.pts)));
  out.push(kpi('Points per ticket', fmtK(ppt(B)), delta(ppt(A), ppt(B))));
  out.push(kpi('Tickets used', fmt(B.tk), `${fmt(A.tk)} in ${a4}`));
  out.push(kpi('Runs', fmt(B.runs.length), `${fmt(A.runs.length)} in ${a4}`));
  out.push(kpi('Furthest round', roundLabel(furthest(B)), `${roundLabel(furthest(A))} in ${a4}`));
  out.push(kpi('Members who played', fmt(people(B)), `${fmt(people(A))} in ${a4}`));

  // both weeks on one clock: hours since the start
  const hrs = (M, x) => (x - M.t0) / H;
  const cumLine = (M, f) => { let acc = 0; return [[0, 0], ...M.runs.map(r => [+hrs(M, r.t).toFixed(2), (acc += f(r))])]; };
  const timeAxis = axis({ type: 'value', min: 0, max: 168, interval: 24, axisLabel: { color: css('--muted'), formatter: v => (v < 168 ? `Day ${v / 24 + 1}` : 'End') }, splitLine: { show: true, lineStyle: { color: css('--grid') } } });
  const twoLines = (f, fmtV) => merge(base(), { tooltip: { trigger: 'axis', axisPointer: { type: 'line' }, formatter: p => `${ttHead(`Day ${Math.floor(p[0].value[0] / 24) + 1}, hour ${Math.floor(p[0].value[0] % 24)}`)}${p.map(x => ttRow(x.color, x.seriesName, fmtV(x.value[1]))).join('')}` },
    xAxis: timeAxis, yAxis: axis({ type: 'value', axisLabel: { color: css('--muted'), formatter: fmtV } }),
    series: [[a4, A, cA], [b5, B, cB]].map(([name, M, c]) => ({ name, type: 'line', step: 'end', showSymbol: false, lineStyle: { width: 2, color: c }, itemStyle: { color: c }, data: cumLine(M, f),
      endLabel: { show: true, color: css('--ink-2'), formatter: p => fmtV(p.value[1]) } })) });
  out.push(card({ id: 'cmpPts', w: 6, title: 'Points through the week', sub: 'Cumulative points by hour since the start',
    option: merge(twoLines(r => r.score, fmtK), { grid: { right: 56 } }),
    table: { cols: [{ label: 'Day' }, { label: a4, n: 1, f: fmt }, { label: b5, n: 1, f: fmt }, devCol('Difference')],
      rows: Array.from({ length: 7 }, (_, d) => { const at = (M) => M.runs.filter(r => hrs(M, r.t) < (d + 1) * 24).reduce((s, r) => s + r.score, 0); return [`End of day ${d + 1}`, at(A), at(B), at(B) - at(A)]; }).map(r => [r[0], r[1], r[2], Math.round(r[3])]) } }));
  out.push(card({ id: 'cmpTk', w: 6, title: 'Tickets through the week', sub: 'Cumulative tickets by hour since the start',
    option: merge(twoLines(r => r.tickets, v => fmt(v)), { grid: { right: 44 } }),
    table: { cols: [{ label: 'Day' }, { label: a4, n: 1 }, { label: b5, n: 1 }, devCol('Difference')],
      rows: Array.from({ length: 7 }, (_, d) => { const at = (M) => M.runs.filter(r => hrs(M, r.t) < (d + 1) * 24).reduce((s, r) => s + r.tickets, 0); return [`End of day ${d + 1}`, at(A), at(B), at(B) - at(A)]; }) } }));

  // per round: tickets, points per ticket, time to clear
  const per = (M, n) => { const rs = M.runs.filter(r => r.round === n); const t = rs.reduce((s, r) => s + r.tickets, 0), p = rs.reduce((s, r) => s + r.score, 0); return { t, p, eff: t ? p / t : null, at: M.roundAt(n) }; };
  const rounds = Array.from({ length: ROUNDS }, (_, i) => i + 1);
  const shortR = n => roundLabel(n).replace('Round ', 'R');
  const grouped = (vals, unit) => merge(base(), { tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: css('--grid') + '80' } }, formatter: p => `${ttHead(roundLabel(p[0].dataIndex + 1))}${p.map(x => ttRow(x.color, x.seriesName, x.value == null ? '—' : unit(x.value))).join('')}` },
    xAxis: axis({ type: 'category', data: rounds.map(shortR), axisLabel: { color: css('--muted'), interval: narrow() ? 'auto' : 0 } }), yAxis: axis({ type: 'value', axisLabel: { color: css('--muted'), formatter: unit } }),
    series: [[a4, A, cA], [b5, B, cB]].map(([name, M, c]) => ({ name, type: 'bar', barGap: '15%', barWidth: '30%', itemStyle: { color: c, borderRadius: [3, 3, 0, 0] }, data: rounds.map(n => vals(M, n)) })) });
  out.push(card({ id: 'cmpClear', w: 12, title: 'Hours to clear each round', sub: 'From the start until all eight stages cleared it; a missing bar means the round was never fully cleared',
    option: grouped((M, n) => { const at = per(M, n).at; return at ? +((at - M.t0) / H).toFixed(1) : null; }, v => `${Math.round(v)}h`),
    table: { cols: [{ label: 'Round' }, { label: `${a4} (hours)`, n: 1 }, { label: `${b5} (hours)`, n: 1 }, { label: 'Faster by', n: 1 }],
      rows: rounds.map(n => { const a = per(A, n).at, b = per(B, n).at, ha = a ? (a - A.t0) / H : null, hb = b ? (b - B.t0) / H : null; return [roundLabel(n), ha == null ? 'not cleared' : ha.toFixed(1), hb == null ? 'not cleared' : hb.toFixed(1), ha != null && hb != null ? `${(ha - hb).toFixed(1)}h` : '—']; }) } }));
  out.push(card({ id: 'cmpRt', w: 6, title: 'Tickets per round',
    option: grouped((M, n) => per(M, n).t || null, v => fmt(v)),
    table: { cols: [{ label: 'Round' }, { label: a4, n: 1 }, { label: b5, n: 1 }, devCol('Difference')], rows: rounds.map(n => [roundLabel(n), per(A, n).t, per(B, n).t, per(B, n).t - per(A, n).t]) } }));
  out.push(card({ id: 'cmpEff', w: 6, title: 'Points per ticket, by round', sub: 'The same threshold in both weeks, so a higher bar means fewer tickets for the same work',
    option: grouped((M, n) => (per(M, n).eff ? Math.round(per(M, n).eff) : null), fmtK),
    table: { cols: [{ label: 'Round' }, { label: a4, n: 1, f: v => (v == null ? '—' : fmt(v)) }, { label: b5, n: 1, f: v => (v == null ? '—' : fmt(v)) }], rows: rounds.map(n => [roundLabel(n), per(A, n).eff, per(B, n).eff]) } }));

  // members who played both
  const eff = (M, key) => { const rs = M.runs.filter(r => norm(r.name) === key); const t = rs.reduce((s, r) => s + r.tickets, 0); return t ? { t, p: rs.reduce((s, r) => s + r.score, 0) } : null; };
  const names = new Map(); for (const r of [...A.runs, ...B.runs]) names.set(norm(r.name), r.name);
  const both = [...names.keys()].map(k => ({ k, name: names.get(k), a: eff(A, k), b: eff(B, k) })).filter(x => x.a && x.b)
    .map(x => ({ ...x, ea: x.a.p / x.a.t, eb: x.b.p / x.b.t })).sort((x, y) => (y.eb - y.ea) - (x.eb - x.ea));
  out.push(card({ id: 'cmpMem', w: 12, h: 'tall', title: 'Points per ticket, member by member', sub: `The ${both.length} members who played both, sorted by improvement`,
    option: merge(base(), { grid: { top: 36, right: 50 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: css('--grid') + '80' } }, formatter: p => `${ttHead(esc(p[0].name))}${p.map(x => ttRow(x.color, x.seriesName, fmt(x.value))).join('')}${ttRow(css('--muted'), 'change', `${pct(both[p[0].dataIndex].eb - both[p[0].dataIndex].ea, both[p[0].dataIndex].ea).replace(/^(?!-)/, '+')}`)}` },
      xAxis: axis({ type: 'category', data: both.map(x => x.name), axisLabel: { color: css('--ink-2'), interval: 0, rotate: narrow() ? 60 : 30 } }), yAxis: axis({ type: 'value', axisLabel: { color: css('--muted'), formatter: fmtK } }),
      series: [[a4, 'ea', cA], [b5, 'eb', cB]].map(([name, k, c]) => ({ name, type: 'bar', barGap: '15%', barWidth: '28%', itemStyle: { color: c, borderRadius: [3, 3, 0, 0] }, data: both.map(x => Math.round(x[k])) })) }),
    table: { cols: [{ label: 'Member' }, { label: `${a4} tickets`, n: 1 }, { label: `${a4} pts / ticket`, n: 1, f: fmt }, { label: `${b5} tickets`, n: 1 }, { label: `${b5} pts / ticket`, n: 1, f: fmt }, { label: 'Change', n: 1 }],
      rows: both.map(x => [x.name, x.a.t, x.ea, x.b.t, x.eb, `${x.eb >= x.ea ? '+' : ''}${pct(x.eb - x.ea, x.ea)}`]) } }));

  // findings
  const li = [];
  li.push(`<b>${fmtK(B.pts)}</b> points against <b>${fmtK(A.pts)}</b> in ${a4} with the same ${fmt(B.s.gymCap)} tickets: ${pct(B.pts - A.pts, A.pts)} more.`);
  li.push(`Each ticket earned <b>${fmtK(ppt(B))}</b> on average, up from ${fmtK(ppt(A))}.`);
  li.push(`The gym reached <b>${roundLabel(furthest(B))}</b>, against ${roundLabel(furthest(A))} in ${a4}.`);
  const firstBoth = rounds.filter(n => per(A, n).at && per(B, n).at), lastBoth = firstBoth.at(-1);
  if (lastBoth) { const ha = (per(A, lastBoth).at - A.t0) / H, hb = (per(B, lastBoth).at - B.t0) / H; li.push(`${roundLabel(lastBoth)}, the last round both cleared, fell after <b>${hb.toFixed(0)} hours</b> this time against ${ha.toFixed(0)} hours in ${a4} (${Math.abs(ha - hb).toFixed(0)} hours ${hb < ha ? 'sooner' : 'later'}).`); }
  const day3 = M => M.runs.filter(r => hrs(M, r.t) < 72).reduce((s, r) => s + r.tickets, 0);
  li.push(`By the end of day 3 the gym had used <b>${day3(B)}</b> tickets, against ${day3(A)} in ${a4}.`);
  const up = both.filter(x => x.eb > x.ea).length;
  if (both.length) li.push(`${up} of the ${both.length} members who played both earned more per ticket this time; the biggest gain was <b>${esc(both[0].name)}</b> (${fmtK(both[0].ea)} → ${fmtK(both[0].eb)}).`);
  out.push({ html: `<section class="card w12 insights"><header><div><h3>Key findings</h3><p>Written from the data</p></div></header><ol>${li.map(x => `<li>${x}</li>`).join('')}</ol></section>` });
  return out;
}

// ── Render ──
// The header, the season switch, the page tabs and the filters follow the Gym Battle in view
function chrome() {
  const target = S.target ? ` · ${fmt(S.target)}-point target` : '';
  $('#title').textContent = S.name;
  $('#subtitle').textContent = `${day(S.start)} – ${day(S.end)} · ${new Set(RUNS.map(r => r.uid)).size} members played${target} · ${S.gymCap} tickets`;
  $('#seasons').innerHTML = BY_AGE.slice().reverse().map(x => `<button type="button" data-season="${x.key}" class="${x.key === G.key ? 'on' : ''}" aria-pressed="${x.key === G.key}">${x.label}</button>`).join('');
  $('#pages').innerHTML = PAGES().map(([k, l]) => `<button type="button" data-page="${k}">${esc(l)}</button>`).join('');
  $('#slicers').innerHTML = filtersHtml();
  $('#foot').textContent = `Data exported ${dt(D.exportedAt)} from the gym's database (read-only).${P ? ` Ticket plan: ${P.title}.` : ''} Times in ${TZ}. The colours are a colour-blind-checked palette; every chart has a Table view.`;
  document.title = `${G.label} Report`;
}
function render() {
  document.querySelectorAll('[data-page]').forEach(b => { b.classList.toggle('on', b.dataset.page === page); b.setAttribute('aria-current', b.dataset.page === page ? 'page' : 'false'); });
  charts.splice(0).forEach(c => c.dispose());
  const items = ({ overview, plan: planPage, squads: squadsPage, pace: pacePage, members: membersPage, compare: comparePage })[page]();
  const [, title, about] = PAGES().find(p => p[0] === page);
  const parts = [F.group && `${F.group} stages`, F.leader && F.leader, F.squad && `${F.squad} squad`, F.member && memberOf(F.member)?.name].filter(Boolean);
  const scope = page === 'compare' ? `${PREV.runs.length} + ${NOW.runs.length} runs` : parts.length ? `Filtered: ${esc(parts.join(' · '))} · ${filtered().length} runs` : `All ${RUNS.length} runs`;
  $('#main').innerHTML = `<div class="pagehead"><h2>${esc(title)}</h2><p>${esc(about)}</p><span class="scope">${scope}</span></div>
    <div class="grid">${items.map(x => x.html).join('')}</div>`;
  for (const it of items) if (it.option) { const el = document.getElementById(`ch-${it.id}`); const c = echarts.init(el, null, { renderer: 'svg' }); c.setOption(it.option); charts.push(c); }
}
const go = () => { history.replaceState(null, '', hashOf()); render(); };
fromHash(); chrome();
document.addEventListener('click', e => {
  const sv = e.target.closest('[data-season]');
  if (sv) { if (sv.dataset.season !== G.key) { Object.keys(F).forEach(k => (F[k] = '')); useSeason(sv.dataset.season); if (!PAGES().some(p => p[0] === page)) page = 'overview'; chrome(); go(); } return; }
  const p = e.target.closest('[data-page]'); if (p) { page = p.dataset.page; go(); return; }
  if (e.target.closest('[data-reset]')) { Object.keys(F).forEach(k => (F[k] = '')); $('#slicers').innerHTML = filtersHtml(); render(); return; }
  const tv = e.target.closest('[data-tv]');
  if (tv) { const id = tv.dataset.tv, tb = document.getElementById(`tb-${id}`), box = document.getElementById(`ch-${id}-box`); const show = tb.hidden; tb.hidden = !show; if (box) box.hidden = show; tv.textContent = show ? 'Chart' : 'Table'; tv.setAttribute('aria-pressed', String(show)); if (!show) charts.forEach(c => c.resize()); return; }
  const th = e.target.closest('[data-mtable] th[data-sort]');
  if (th) { const i = +th.dataset.sort; msort = { i, dir: msort.i === i ? -msort.dir : -1 }; render(); }
});
document.addEventListener('change', e => {
  const k = e.target.dataset.f; if (!k) return;
  F[k] = e.target.value;
  if (k === 'group' && F.group && F.leader && leaderOf(F.leader).group !== F.group) F.leader = '';
  if (k === 'squad' && F.squad && F.member && memberOf(F.member)?.main !== F.squad) F.member = '';
  $('#slicers').innerHTML = filtersHtml(); render();
});
$('#theme').addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'light' : 'dark'; render();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
addEventListener('hashchange', () => { if (location.hash === hashOf()) return; const was = G.key; fromHash(); if (G.key !== was) Object.keys(F).forEach(k => (F[k] = '')); chrome(); render(); });
let wasNarrow = narrow();
addEventListener('resize', () => { if (narrow() !== wasNarrow) { wasNarrow = narrow(); render(); } else charts.forEach(c => c.resize()); });
render();
})();
