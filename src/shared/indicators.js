import { computeToolkit, toolkitHCI, TOOLKIT_DEFAULTS } from "./toolkit.js";
import { detectPatterns } from "./patterns.js";
/** Shared terminal adapter for the source-derived TA Toolkit engine. */

export const DEFAULT_CFG = Object.freeze({
  hi: 3,     // HCI at or above → "too high"
  lo: -3,    // HCI at or below → "too low"
  prox: 1.5, // % distance from a Hill Zone that counts as "in the zone"
  tol: 1.5,  // % tolerance when clustering swing points into one zone
});

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

export function ema(a, n) {
  const k = 2 / (n + 1);
  let p = NaN;
  return a.map((v) => {
    if (Number.isNaN(v)) return NaN;
    p = Number.isNaN(p) ? v : v * k + p * (1 - k);
    return p;
  });
}

export function sma(a, n) {
  const out = [];
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    s += a[i];
    if (i >= n) s -= a[i - n];
    out.push(i >= n - 1 ? s / n : NaN);
  }
  return out;
}

export function rsi(c, n = 14) {
  const out = Array(c.length).fill(NaN);
  let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) {
      g += up; l += dn;
      if (i === n) { g /= n; l /= n; out[i] = g===0&&l===0?50:l===0?100:100-100/(1+g/l); }
    } else {
      g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n;
      out[i] = g===0&&l===0?50:l===0?100:100-100/(1+g/l);
    }
  }
  return out;
}

/** Confirmed swing highs/lows: a bar higher/lower than L bars before and R bars after. */
export function pivots(b, L = 5, R = 5) {
  const hi = [], lo = [];
  for (let i = L; i < b.length - R; i++) {
    let isH = true, isL = true;
    for (let j = i - L; j <= i + R; j++) {
      if (j === i) continue;
      if (b[j].h >= b[i].h) isH = false;
      if (b[j].l <= b[i].l) isL = false;
    }
    if (isH) hi.push({ i, p: b[i].h });
    if (isL) lo.push({ i, p: b[i].l });
  }
  return { hi, lo };
}

/** Merge price points within `tol` (fraction) of each other into zones. */
export function cluster(pts, tol) {
  const sorted = [...pts].sort((a, b) => a.p - b.p), out = [];
  for (const x of sorted) {
    const c = out[out.length - 1];
    if (c && Math.abs(x.p - c.level) / c.level <= tol) {
      c.sum += x.p; c.n++; c.level = c.sum / c.n; c.last = Math.max(c.last, x.i);
    } else out.push({ level: x.p, sum: x.p, n: 1, last: x.i });
  }
  return out.map((c) => ({ level: c.level, touches: c.n, last: c.last }));
}

/* ------------------------------------------------------------------ */
/* Toolkit indicators                                                  */
/* ------------------------------------------------------------------ */

/** Compatibility exports all use the same Pine-derived engine. */
export function computeHCI(bars, options={}) { return toolkitHCI(bars, options).hci; }
export function computeHillZones(bars, _pv, cfg=DEFAULT_CFG) { return adaptZones(computeToolkit(bars, cfg.toolkit),bars.at(-1)?.c,cfg); }
export function computeDivergence(bars, _pv, _hci, options={}) { return computeToolkit(bars,{...options,divergences:true}).divergences.at(-1)||null; }
export function computeGoldenZone(bars, options={}) { return adaptGolden(computeToolkit(bars,{...options,topside:true,downside:true}),bars); }
export function isLastBarClosed(bars,tf='D',now=Date.now(),market='crypto') {
 const date=bars.at(-1)?.d;if(!date)return false;
 const today=new Date(now).toISOString().slice(0,10);
 if(market==='stocks'){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23',weekday:'short'}).formatToParts(new Date(now)).map(x=>[x.type,x.value]));
  const sessionDate=parts.year+'-'+parts.month+'-'+parts.day,closed=date<sessionDate||(date===sessionDate&&Number(parts.hour)>=16);
  if(tf==='D')return closed;
  if(tf==='W'&&closed&&['Fri','Sat','Sun'].includes(parts.weekday))return true;
  if(tf==='M'&&closed){const next=new Date(date+'T00:00:00Z');do{next.setUTCDate(next.getUTCDate()+1);}while([0,6].includes(next.getUTCDay()));if(next.toISOString().slice(0,7)>date.slice(0,7))return true;}
 }
 if(tf==='M')return date.slice(0,7)<today.slice(0,7);
 if(tf==='W'){const d=new Date(today+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return date<d.toISOString().slice(0,10);}
 return date<today;
}
function adaptZones(t,price,cfg){const map=z=>({...z,level:(z.low+z.high)/2,last:z.created}),active=t.zones.filter(z=>!z.invalid),buyers=active.filter(z=>z.side==='buyer').map(map).sort((a,b)=>Math.abs(a.level-price)-Math.abs(b.level-price)),sellers=active.filter(z=>z.side==='seller').map(map).sort((a,b)=>Math.abs(a.level-price)-Math.abs(b.level-price));
 const near=active.map(map).filter(z=>Math.abs(z.level-price)/price<=(cfg.prox??1.5)/100).sort((a,b)=>Math.abs(a.level-price)-Math.abs(b.level-price))[0];return {buyers,sellers,status:near?.side||'neutral',near:near||null};}
function adaptGolden(t,bars){const last=bars.at(-1)?.c,available=t.goldens||[],g=available.slice().sort((a,b)=>Math.min(Math.abs(last-a.low),Math.abs(last-a.high))-Math.min(Math.abs(last-b.low),Math.abs(last-b.high)))[0];
 if(!g)return {dir:'neutral',top:last,bot:last,from:Math.max(0,bars.length-1),hiI:Math.max(0,bars.length-1),loI:Math.max(0,bars.length-1),inZone:false,fibs:[],available:false};
 return {...g,available:true,dir:g.up?'bull':'bear',top:g.high,bot:g.low,hiI:g.up?g.endBar:g.from,loI:g.up?g.from:g.endBar,inZone:g.breakAt===null&&last>=g.low&&last<=g.high,fibs:[{f:.618,p:g.up?g.high:g.low},{f:.786,p:g.up?g.low:g.high}]};}
export function computeCore(o,cfg=DEFAULT_CFG){
 const b=o.bars,c=b.map(x=>x.c),options={...TOOLKIT_DEFAULTS,...cfg.toolkit,scale:5,lastBarClosed:o.lastBarClosed??isLastBarClosed(b,o.timeframe||'D',Date.now(),o.mk||(o.pair?'crypto':'stocks'))};
 const t=computeToolkit(b,options);o.toolkit=t;o.hci=t.hci;o.sma20=sma(c,20);o.sma50=sma(c,50);o.zone=adaptZones(t,b.at(-1)?.c,cfg);
 const latest=t.divergences.at(-1);o.div=latest&&b.length-1-latest.confirmed<=25?latest:null;
 o.golden=adaptGolden(t,b);o.h=t.hci.at(-1);o.setup=setupOf(o,cfg);o.patterns=detectPatterns(b);return o;
}

/** 0–5 confluence score on each side. */
export function setupOf(s, cfg = DEFAULT_CFG) {
  const h = s.h;
  const bull = (h <= cfg.lo ? 2 : h < 0 ? 1 : 0) + (s.zone.status === "buyer") + (s.div?.type === "bull") + (s.golden.inZone && s.golden.dir === "bull");
  const bear = (h >= cfg.hi ? 2 : h > 0 ? 1 : 0) + (s.zone.status === "seller") + (s.div?.type === "bear") + (s.golden.inZone && s.golden.dir === "bear");
  return { bull, bear, side: bull > bear ? "bull" : bear > bull ? "bear" : "flat", score: Math.max(bull, bear) };
}

/** Full per-stock calculation: indicators + returns + market cap + setup score. */
export function computeStock(s, cfg = DEFAULT_CFG) {
  computeCore(s, cfg);
  const b = s.bars, n = b.length, last = b[n - 1].c;
  const ch = (k) => (n > k ? (last / b[n - 1 - k].c - 1) * 100 : 0);
  const currentQuote=Number.isFinite(s.quote?.price)&&s.quote.price>0&&candleDataStatus(s).quoteDate>=b.at(-1).d;
  s.price = currentQuote?s.quote.price:last;
  s.indicatorClose=last;
  const crypto=s.mk === "crypto" || !!s.pair;
  s.chg = currentQuote&&s.quote?.prevClose>0?(s.price/s.quote.prevClose-1)*100:ch(1); s.chgW = ch(crypto?7:5); s.chgM = ch(crypto?30:21); s.chg3M = ch(crypto?90:63);
  s.h = s.hci[n - 1];
  s.capNow = s.shares ? (s.shares * last) / 1e9 : s.capB || 0; // $ billions
  s.above50 = last > s.sma50[n - 1];
  s.spark = b.slice(-30).map((x) => x.c);
  s.setup = setupOf(s, cfg);
  s.w = null; // weekly series is rebuilt lazily
  return s;
}

/** Aggregate daily bars into weekly bars (Mon–Fri), dated by the week's last session. */
export function toWeekly(bars) {
  const out = [];
  let key = null, cur = null;
  for (const x of bars) {
    const dt = new Date(x.d + "T00:00:00Z");
    const monday = new Date(dt.getTime() - ((dt.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10);
    if (monday !== key) {
      if (cur) out.push(cur);
      key = monday;
      cur = { d: x.d, o: x.o, h: x.h, l: x.l, c: x.c, v: Number.isFinite(x.v)?x.v:NaN };
    } else {
      cur.d = x.d; cur.h = Math.max(cur.h, x.h); cur.l = Math.min(cur.l, x.l); cur.c = x.c; cur.v += Number.isFinite(x.v)?x.v:NaN;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Screener signals — used by the server API and the browser filters. */
export const SIGNALS = [
  { id: "os", label: (c) => `Price Meter too low ≤ ${c.lo}`, test: (s, c) => s.h <= c.lo },
  { id: "ob", label: (c) => `Price Meter too high ≥ +${c.hi}`, test: (s, c) => s.h >= c.hi },
  { id: "bz", label: () => "Buyer zone", test: (s) => s.zone.status === "buyer" },
  { id: "sz", label: () => "Seller zone", test: (s) => s.zone.status === "seller" },
  { id: "bd", label: () => "Bullish Momentum Signal", test: (s) => s.div?.type === "bull" },
  { id: "brd", label: () => "Bearish Momentum Signal", test: (s) => s.div?.type === "bear" },
  { id: "gz", label: () => "Golden zone", test: (s) => s.golden.inZone },
  { id: "cb", label: () => "Bull confluence ≥ 3", test: (s) => s.setup.bull >= 3 },
  { id: "cs", label: () => "Bear confluence ≥ 3", test: (s) => s.setup.bear >= 3 },
  { id: "up50", label: () => "Above 50-day", test: (s) => s.above50 },
];

/** A fresh HTTP response may still contain an older session candle. */
export function candleDataStatus(s){const date=s.bars?.at(-1)?.d||null;const ts=s.quote?.ts;let quoteDate=null;if(Number.isFinite(ts))quoteDate=new Intl.DateTimeFormat('en-CA',{timeZone:s.mk==='crypto'||s.pair?'UTC':'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ts));return {date,quoteDate,lagging:!!(date&&quoteDate&&quoteDate>date)};}
