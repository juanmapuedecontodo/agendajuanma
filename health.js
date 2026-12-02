// =====================================================
// SALUD — Sueño y medicación (módulo del Grimorio)
// Usa las mismas clases visuales que el resto de la app.
// Tablas: health_sleep_logs, medications, medication_logs (ver salud.sql)
// =====================================================

const MAD = 'Europe/Madrid';
const BASE = 18 * 60; // las "noches" se miden en minutos desde las 18:00

export const QUALITY = {
  good:    { label: 'Bien',    color: '#779879', dot: 'simple' },
  regular: { label: 'Regular', color: '#d3a84f', dot: 'medium' },
  bad:     { label: 'Mal',     color: '#b85c57', dot: 'critical' }
};
const TOD = { morning: 'Mañana', noon: 'Mediodía', afternoon: 'Tarde', night: 'Noche', any: 'Cualquier momento' };
const TOD_ORDER = { morning: 0, noon: 1, afternoon: 2, night: 3, any: 4 };
const STATUS_COLOR = { green: '#779879', yellow: '#d3a84f', red: '#b85c57' };

/* ---------- utilidades ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: MAD });
const parseD = s => new Date(s + 'T12:00:00');
const isoD = d => d.toLocaleDateString('en-CA');
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return isoD(d); };
const hhmm = t => (t ? String(t).slice(0, 5) : '--:--');
const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const fmtLong = d => parseD(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = d => parseD(d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
function fmtDur(min) { const t = Math.round(min); const h = Math.floor(t / 60), m = t % 60; return m ? `${h} h ${pad(m)} min` : `${h} h`; }
const fmtH = min => (min / 60).toFixed(1).replace('.', ',');
function clock(rel) { const m = ((Math.round(rel) + BASE) % 1440 + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
async function fetchAll(supabase, table, order) {
  let from = 0, out = [];
  for (;;) {
    const { data, error } = await supabase.from(table).select('*').order(order, { ascending: false }).range(from, from + 999);
    if (error) throw error;
    out = out.concat(data || []);
    if (!data || data.length < 1000) break;
    from += 1000;
  }
  return out;
}

/* ---------- lógica del sueño (datos preestablecidos, sin IA) ---------- */
export function calcDur(bed, wake) {
  const b = toMin(bed), w = toMin(wake);
  return w > b ? w - b : w + 1440 - b;
}

/**
 * Bien: duración 7–9,5 h y acostarse entre las 18:00 y las 00:30.
 * Mal: <6 h, >10,5 h, acostarse a partir de las 03:00 (hasta las 18:00),
 *      o duración fuera de rango combinada con acostarse tarde (00:30–03:00).
 * Regular: el resto.
 */
export function evalSleep(bed, wake) {
  const dur = calcDur(bed, wake), h = dur / 60;
  const rel = (toMin(bed) - BASE + 1440) % 1440;
  const dc = (h < 6 || h > 10.5) ? 'veryBad' : h < 7 ? 'short' : h > 9.5 ? 'long' : 'ok';
  const tc = rel <= 390 ? 'ok' : rel <= 540 ? 'late' : 'veryLate';
  let quality;
  if (dc === 'veryBad' || tc === 'veryLate') quality = 'bad';
  else if (dc === 'ok' && tc === 'ok') quality = 'good';
  else if (dc !== 'ok' && tc === 'late') quality = 'bad';
  else quality = 'regular';
  const reasons = [];
  reasons.push({ ok: 'duración adecuada', short: 'duración algo corta (menos de 7 h)', long: 'duración algo larga (más de 9,5 h)', veryBad: h < 6 ? 'duración muy corta (menos de 6 h)' : 'duración excesiva (más de 10,5 h)' }[dc]);
  reasons.push({ ok: 'buena hora para acostarte', late: 'te acostaste tarde (después de las 00:30)', veryLate: 'hora de acostarte muy tardía (de madrugada)' }[tc]);
  return { dur, rel, dc, tc, quality, reasons };
}
export function enrich(r) {
  const bed = hhmm(r.bedtime), wake = hhmm(r.wake_time);
  return { ...r, bed, wake, ...evalSleep(bed, wake) };
}

const CHRONO = [
  { max: 540, emoji: '🌅', name: 'Alondra marcada', text: 'Tu reloj interno va adelantado: te despiertas con energía y rindes más a primera hora. Por la tarde-noche decaes pronto.', light: 'Aprovecha la mañana para lo que más te exija. Cuida que la luz intensa de última hora de la tarde no te retrase el sueño.' },
  { max: 600, emoji: '🌤️', name: 'Matutino moderado', text: 'Tiendes a rendir mejor por la mañana y a sentirte tranquilo/a hacia la noche. Es un perfil cómodo con los horarios habituales.', light: 'Mantén la luz natural por la mañana y baja las luces pronto por la noche para conservar ese ritmo.' },
  { max: 660, emoji: '🌙', name: 'Intermedio', text: 'Tu reloj interno está en un punto medio: te adaptas bien a horarios normales, con un pico de energía a media mañana y otro a primera hora de la tarde.', light: 'Lo más útil es la constancia: horas parecidas todos los días y luz natural por la mañana.' },
  { max: 720, emoji: '🦉', name: 'Vespertino moderado', text: 'Tu reloj va algo retrasado: arrancas despacio por la mañana y tu mejor energía llega por la tarde.', light: 'Busca luz natural nada más levantarte y evita pantallas y luces fuertes en la última hora antes de dormir.' },
  { max: Infinity, emoji: '🦉', name: 'Búho marcado', text: 'Tu reloj interno va bastante retrasado: tu mejor momento llega al final de la tarde y por la noche, y las mañanas te cuestan.', light: 'La luz de la mañana es tu mejor aliada para adelantar el reloj; evita la luz intensa y las pantallas por la noche.' }
];

export function analyzeSleep(list, today) {
  const n = list.length;
  if (n < 3) return { n };
  const durs = list.map(r => r.dur), beds = list.map(r => r.rel), wakes = list.map(r => r.rel + r.dur);
  const counts = { good: 0, regular: 0, bad: 0 };
  list.forEach(r => counts[r.quality]++);
  const a = { n, avgDur: mean(durs), avgBed: mean(beds), avgWake: mean(wakes), sdBed: sd(beds), sdWake: sd(wakes), counts, badRate: counts.bad / n };
  const isFree = r => { const d = parseD(r.sleep_date).getDay(); return d === 0 || d === 6; };
  const free = list.filter(isFree), work = list.filter(r => !isFree(r));
  const mid = r => r.rel + r.dur / 2;
  const cutoff = addDays(today, -6);
  a.debt = list.filter(r => r.sleep_date >= cutoff && r.sleep_date <= today).reduce((s, r) => s + Math.max(0, 480 - r.dur), 0);
  if (free.length >= 2 && work.length >= 3) a.sjl = Math.abs(mean(free.map(mid)) - mean(work.map(mid)));
  if (n >= 7) {
    if (free.length >= 2 && work.length >= 3) {
      const msf = mean(free.map(mid));
      const sdf = mean(free.map(r => r.dur)), sdw = mean(work.map(r => r.dur));
      const sdweek = (5 * sdw + 2 * sdf) / 7;
      a.msfsc = sdf > sdweek ? msf - (sdf - sdweek) / 2 : msf; // corrección por "recuperar sueño" en días libres
      a.chronoApprox = false;
    } else {
      a.msfsc = mean(list.map(mid));
      a.chronoApprox = true;
    }
    a.chrono = CHRONO.find(c => a.msfsc < c.max);
  }
  return a;
}

export function buildTips(a) {
  const t = [];
  const add = (icon, title, text) => t.push({ icon, title, text });
  if (a.avgDur < 420) add('🌙', 'Duermes menos de lo que tu cuerpo pide', `Tu media es de ${fmtDur(a.avgDur)}. La mayoría de adultos rinde mejor con 7–9 h. Adelanta tu hora de acostarte 15 minutos cada dos o tres noches hasta llegar a esa franja.`);
  if (a.avgBed > 390) add('🕛', 'Te acuestas tarde', `De media te acuestas a las ${clock(a.avgBed)}. Intenta que sea antes de las 00:30: baja las luces y deja las pantallas una hora antes, y cena ligero.`);
  if (a.sdBed > 60 || a.sdWake > 60) add('⏰', 'Tus horarios son muy cambiantes', `Tu hora de acostarte varía unos ±${Math.round(a.sdBed)} min y la de levantarte ±${Math.round(a.sdWake)} min. Lo que más ancla el reloj interno es una hora de levantarte fija, también en fin de semana.`);
  if (a.sjl !== undefined && a.sjl >= 60) add('🔁', 'Jet lag social', `El punto medio de tu sueño se desplaza unos ${fmtDur(a.sjl)} entre días laborables y fines de semana. Intenta que la diferencia sea menor de una hora para no "viajar" cada lunes.`);
  if (a.debt >= 300) add('💤', 'Deuda de sueño acumulada', `En los últimos 7 días has dejado de dormir unas ${fmtDur(a.debt)} respecto a 8 h por noche. Recupérala poco a poco acostándote antes, más que durmiendo mucho de golpe.`);
  if (a.avgDur > 570) add('🛏️', 'Duermes bastante', `Tu media es de ${fmtDur(a.avgDur)}. Si aun así te levantas cansado/a, conviene comentarlo con tu médico.`);
  if (a.avgWake >= 1020) add('☀️', 'Luz por la mañana', 'Te levantas bastante tarde de media. Exponerte a luz natural en la primera hora tras levantarte es la señal más potente para ordenar tu ritmo.');
  if (a.badRate >= 0.4) add('📉', 'Muchas noches "Mal"', `${Math.round(a.badRate * 100)} % de tus noches salen en "Mal". Prueba a cambiar una sola cosa cada semana (hora de acostarte, pantallas, cafeína) para ver qué marca la diferencia.`);
  const head = [{ icon: '🧭', title: 'Tu hora ideal para acostarte', text: `Con tu hora media de levantarte (${clock(a.avgWake)}), acostarte hacia las ${clock(a.avgWake - 480)} te daría unas 8 h de sueño.` }];
  if (!t.length) head.push({ icon: '✨', title: 'Tu descanso va muy bien', text: 'Tus horas y tu regularidad están en buen camino. Sigue con tus rutinas y mantén horarios parecidos todos los días.' });
  return head.concat(t.slice(0, 5));
}
const HABITS = [
  'Cafeína: evítala en las 8 h previas a acostarte.',
  'Luz natural por la mañana y poca luz por la noche.',
  'Dormitorio oscuro, silencioso y fresco (unos 18–20 °C).',
  'Cenas ligeras y sin alcohol cerca de la hora de dormir.',
  'Pantallas fuera de la cama, o al menos 30–60 min antes.',
  'Si no te duermes en ~20 min, levántate y haz algo tranquilo con poca luz.'
];

/* ---------- gráficas (SVG) ---------- */
function xLabels(days, i, slot, week, today, cx, yBase) {
  const d = days[i], isToday = d === today, cls = isToday ? ' class="hs-strong"' : '';
  const num = parseD(d).getDate();
  if (week) {
    const wd = parseD(d).toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
    return `<text x="${cx}" y="${yBase + 14}" text-anchor="middle"${cls}>${wd}</text><text x="${cx}" y="${yBase + 27}" text-anchor="middle"${cls}>${num}</text>`;
  }
  const step = slot >= 16 ? 1 : slot >= 9 ? 2 : 5;
  if (i % step !== 0) return '';
  return `<text x="${cx}" y="${yBase + 14}" text-anchor="middle"${cls}>${num}</text>`;
}
const tip = r => `${fmtShort(r.sleep_date)} · ${fmtDur(r.dur)} · ${r.bed} → ${r.wake} · ${QUALITY[r.quality].label}`;

export function durationChart(days, byDate, width, today, week, type = 'bars') {
  const H = 230, L = 36, R = 10, T = 16, B = week ? 42 : 30, max = 12;
  const iw = width - L - R, ih = H - T - B, n = days.length, slot = iw / n, bw = Math.min(30, slot * 0.64);
  const y = v => T + ih - (v / max) * ih;
  let s = `<svg class="hs-svg" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" role="img" aria-label="Horas dormidas por día">`;
  s += `<rect x="${L}" y="${y(9)}" width="${iw}" height="${y(7) - y(9)}" fill="#779879" opacity=".15"/>`;
  [0, 3, 6, 9, 12].forEach(v => { s += `<line class="grid-line" x1="${L}" x2="${width - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${v} h</text>`; });
  s += `<text x="${width - R - 4}" y="${y(9) + 11}" text-anchor="end" style="font-size:9px">ideal 7–9 h</text>`;
  days.forEach((d, i) => {
    const cx = L + slot * i + slot / 2, r = byDate[d];
    if (r) {
      const hh = Math.min(r.dur / 60, max);
      if (type !== 'lines') s += `<rect x="${cx - bw / 2}" y="${y(hh)}" width="${bw}" height="${y(0) - y(hh)}" rx="4" fill="${QUALITY[r.quality].color}" opacity="${type === 'both' ? .4 : 1}"><title>${esc(tip(r))}</title></rect>`;
      if (week) s += `<text x="${cx}" y="${y(hh) - (type === 'bars' ? 4 : 9)}" text-anchor="middle" class="hs-strong">${fmtH(r.dur)}</text>`;
    } else {
      s += `<circle cx="${cx}" cy="${y(0) - 3}" r="2" fill="#b9a1bd" opacity=".7"/>`;
    }
    s += xLabels(days, i, slot, week, today, cx, H - B);
  });
  if (type !== 'bars') {
    const pts = days.map((d, i) => byDate[d] ? { r: byDate[d], x: L + slot * i + slot / 2, y: y(Math.min(byDate[d].dur / 60, max)) } : null).filter(Boolean);
    if (pts.length > 1) s += `<polyline points="${pts.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#80608d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    pts.forEach(p => { s += `<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="${QUALITY[p.r.quality].color}" stroke="#fbf6eb" stroke-width="1.5"><title>${esc(tip(p.r))}</title></circle>`; });
  }
  return s + '</svg>';
}

export function windowChart(days, byDate, width, today, week) {
  const H = 280, L = 40, R = 10, T = 14, B = week ? 42 : 30, RANGE = 1200;
  const iw = width - L - R, ih = H - T - B, n = days.length, slot = iw / n, bw = Math.min(26, slot * 0.6);
  const y = t => T + ih * (Math.min(Math.max(t, 0), RANGE) / RANGE);
  let s = `<svg class="hs-svg" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" role="img" aria-label="Ventana de sueño por día">`;
  s += `<rect x="${L}" y="${y(180)}" width="${iw}" height="${y(390) - y(180)}" fill="#779879" opacity=".15"/>`;
  s += `<text x="${width - R - 4}" y="${y(180) + 11}" text-anchor="end" style="font-size:9px">ideal para acostarte</text>`;
  [0, 180, 360, 540, 720, 900, 1080].forEach(v => { s += `<line class="grid-line" x1="${L}" x2="${width - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${clock(v)}</text>`; });
  days.forEach((d, i) => {
    const cx = L + slot * i + slot / 2, r = byDate[d];
    if (r) {
      const y1 = y(r.rel), y2 = y(r.rel + r.dur);
      s += `<rect x="${cx - bw / 2}" y="${y1}" width="${bw}" height="${Math.max(2, y2 - y1)}" rx="5" fill="${QUALITY[r.quality].color}" opacity=".88"><title>${esc(tip(r))}</title></rect>`;
      if (week) s += `<text x="${cx}" y="${y1 - 4}" text-anchor="middle" style="font-size:9px">${r.bed}</text><text x="${cx}" y="${y2 + 11}" text-anchor="middle" style="font-size:9px">${r.wake}</text>`;
    }
    s += xLabels(days, i, slot, week, today, cx, H - B);
  });
  return s + '</svg>';
}

/* ---------- módulo de interfaz ---------- */
export function initHealth({ supabase, getUserId, toast }) {
  let root = null, modal = null, loaded = false, loading = false;
  let sleepLogs = [], meds = [], medLogs = [], logKeys = new Set();
  let tab = 'sleep', sleepMode = 'week', chartType = 'bars', sleepAnchor = todayStr();
  let medMonth = todayStr().slice(0, 7), medSel = todayStr();
  let form = null; // { kind, rec }

  const $ = s => root.querySelector(s);
  const rebuildKeys = () => { logKeys = new Set(medLogs.map(l => `${l.medication_id}|${l.log_date}`)); };
  const enriched = () => sleepLogs.map(enrich);

  /* ----- estructura ----- */
  function mount() {
    root = document.getElementById('healthApp');
    root.innerHTML = `
      <div class="section-head"><div><h2>El rincón del bienestar</h2><p>Tu descanso y tu medicación, con cariño.</p></div><button class="btn primary" id="hsMainBtn" type="button">＋ Registrar sueño</button></div>
      <div class="tabs hs-tabs"><button class="active" data-hs-tab="sleep" type="button">☾ Sueño</button><button data-hs-tab="meds" type="button">✚ Medicación</button></div>

      <div id="hsSleep"><div class="grid">
        <article class="card span-4"><h3>Última noche</h3><div id="hsLast"></div></article>
        <article class="card span-4"><h3>Media del periodo</h3><div id="hsAvg"></div></article>
        <article class="card span-4"><h3>Tus horas habituales</h3><div id="hsHabit"></div></article>
        <article class="card span-12">
          <div class="row"><div class="tabs"><button class="active" data-hs-mode="week" type="button">Semana</button><button data-hs-mode="month" type="button">Mes</button></div><div class="row"><button class="btn small" data-hs-nav="-1" type="button">‹</button><strong class="hand" id="hsLabel"></strong><button class="btn small" data-hs-nav="1" type="button">›</button></div></div>
          <div class="row" style="margin-top:14px"><h3 style="margin:0">Horas dormidas</h3><div class="tabs"><button class="active" data-hs-chart="bars" type="button">Barras</button><button data-hs-chart="lines" type="button">Líneas</button><button data-hs-chart="both" type="button">Ambas</button></div></div>
          <div style="height:8px"></div>
          <div class="hs-chart" id="hsChartDur"></div>
          <div class="hs-legend"><span><i style="background:#779879"></i>Bien</span><span><i style="background:#d3a84f"></i>Regular</span><span><i style="background:#b85c57"></i>Mal</span><span><i style="background:#b9a1bd"></i>Sin registro</span></div>
        </article>
        <article class="card span-12"><h3>Ventana de sueño</h3><p class="tiny" style="margin-top:-4px">Cada barra va desde que te acuestas hasta que te levantas. La franja verde es la hora ideal para acostarse.</p><div class="hs-chart" id="hsChartWin"></div></article>
        <article class="card span-12"><h3>Tu perfil de sueño</h3><div id="hsProfile"></div></article>
        <article class="card span-12"><h3>Consejos para descansar mejor</h3><div id="hsTips"></div>
          <details class="hs-habits"><summary>Hábitos que ayudan a dormir</summary><div class="stack" style="margin-top:8px">${HABITS.map(h => `<div class="item-sub">✧ ${h}</div>`).join('')}</div></details>
          <p class="tiny" style="margin-top:12px">Orientación general basada en tus propios registros, no es un diagnóstico. Si el cansancio persiste, consúltalo con un profesional sanitario.</p>
        </article>
        <article class="card span-12"><h3>Registros recientes</h3><div id="hsRecent"></div></article>
      </div></div>

      <div id="hsMeds" class="hidden"><div class="grid">
        <article class="card span-6"><div class="row"><h3 id="hsDayTitle">Tomas de hoy</h3><span class="pill" id="hsDayCount"></span></div><div id="hsDayList"></div><div id="hsDayFoot" style="margin-top:12px"></div></article>
        <article class="card span-6 hs-cal"><div class="row"><button class="btn small" data-hs-mnav="-1" type="button">‹</button><strong class="hand" id="hsMonthLabel"></strong><button class="btn small" data-hs-mnav="1" type="button">›</button></div><div id="hsCal" style="margin-top:12px"></div>
          <div class="hs-legend"><span><i style="background:#779879"></i>Todo tomado</span><span><i style="background:#d3a84f"></i>Faltó alguna</span><span><i style="background:#b85c57"></i>Ninguna / sin registrar</span></div>
          <div class="tiny" id="hsCalSummary" style="margin-top:8px"></div></article>
        <article class="card span-12"><div class="row"><h3>Mi medicación</h3><button class="btn small" data-hs-add-med type="button">＋ Añadir</button></div><div id="hsMedList"></div></article>
      </div></div>`;

    modal = document.createElement('div');
    modal.className = 'modal-wrap';
    modal.innerHTML = `<div class="modal"><div class="row"><h2 id="hsModalTitle">Nueva entrada</h2><button class="iconbtn" data-hs-close type="button">✕</button></div><form id="hsForm"><div id="hsFormFields"></div><div class="modal-foot"><button type="button" class="btn" data-hs-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div></form></div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal || e.target.closest('[data-hs-close]')) closeModal(); });
    modal.querySelector('#hsForm').addEventListener('submit', onSubmit);
    root.addEventListener('click', onClick);
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (root && root.offsetParent && tab === 'sleep') renderCharts(); }, 150); });
  }

  /* ----- carga ----- */
  async function load() {
    if (loading) return; loading = true;
    try {
      const [s, m, l] = await Promise.all([fetchAll(supabase, 'health_sleep_logs', 'sleep_date'), fetchAll(supabase, 'medications', 'created_at'), fetchAll(supabase, 'medication_logs', 'log_date')]);
      sleepLogs = s; meds = m; medLogs = l; rebuildKeys(); loaded = true;
    } catch (err) { console.error(err); toast('No se pudo cargar Salud: ' + err.message + ' (¿has ejecutado salud.sql?)'); }
    loading = false;
  }
  async function onOpen() { if (!root) mount(); if (!loaded) await load(); renderAll(); }
  function reset() { sleepLogs = []; meds = []; medLogs = []; logKeys = new Set(); loaded = false; if (root) renderAll(); }

  /* ----- sueño: render ----- */
  function periodDays() {
    if (sleepMode === 'week') {
      const d = parseD(sleepAnchor); const off = (d.getDay() + 6) % 7;
      const start = addDays(sleepAnchor, -off);
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    const d = parseD(sleepAnchor), y = d.getFullYear(), m = d.getMonth(), n = new Date(y, m + 1, 0).getDate();
    return Array.from({ length: n }, (_, i) => isoD(new Date(y, m, i + 1, 12)));
  }
  function renderSleep() {
    const list = enriched(), today = todayStr();
    const days = periodDays(), byDate = {}; list.forEach(r => { byDate[r.sleep_date] = r; });
    $('#hsLabel').textContent = sleepMode === 'week'
      ? `${parseD(days[0]).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} – ${parseD(days[6]).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}`
      : parseD(sleepAnchor).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

    const q = r => `<span class="pill hs-q" style="--c:${QUALITY[r.quality].color}">${QUALITY[r.quality].label}</span>`;
    const last = list[0];
    $('#hsLast').innerHTML = last
      ? `<div class="stat">${fmtDur(last.dur)}</div><div class="row" style="justify-content:flex-start;margin:4px 0">${q(last)}</div><p class="tiny" style="margin:6px 0 0">${last.bed} → ${last.wake} · ${fmtShort(last.sleep_date)}</p><p class="tiny" style="margin:4px 0 0">${esc(last.reasons.join(' · '))}</p>`
      : '<div class="empty">Aún no hay registros. Pulsa «＋ Registrar sueño».</div>';

    const inP = days.map(d => byDate[d]).filter(Boolean);
    if (inP.length) {
      const c = { good: 0, regular: 0, bad: 0 }; inP.forEach(r => c[r.quality]++);
      $('#hsAvg').innerHTML = `<div class="stat">${fmtDur(mean(inP.map(r => r.dur)))}</div><p class="tiny" style="margin:6px 0 0">${inP.length} ${inP.length === 1 ? 'noche registrada' : 'noches registradas'}</p><p class="tiny" style="margin:4px 0 0">Bien ${c.good} · Regular ${c.regular} · Mal ${c.bad}</p>`;
    } else $('#hsAvg').innerHTML = '<div class="empty">Sin registros en este periodo.</div>';

    const recent30 = list.filter(r => r.sleep_date > addDays(today, -30) && r.sleep_date <= today);
    const a = analyzeSleep(recent30, today);
    $('#hsHabit').innerHTML = a.n >= 3
      ? `<div class="row"><span class="muted">Te acuestas</span><strong>${clock(a.avgBed)}</strong></div><div class="row"><span class="muted">Te levantas</span><strong>${clock(a.avgWake)}</strong></div><p class="tiny" style="margin:8px 0 0">Media de los últimos 30 días (${a.n} noches).</p>`
      : '<div class="empty">Con 3 noches registradas verás tus horas medias.</div>';

    renderCharts();
    renderProfile(a);
    $('#hsTips').innerHTML = a.n >= 3
      ? `<div class="stack">${buildTips(a).map(t => `<div class="item"><span class="hs-tip-ico">${t.icon}</span><div class="item-main"><div class="item-title">${esc(t.title)}</div><div class="item-sub">${esc(t.text)}</div></div></div>`).join('')}</div>`
      : '<div class="empty">Registra al menos 3 noches y te daré consejos a medida.</div>';

    const recent = list.slice(0, 14);
    $('#hsRecent').innerHTML = recent.length ? recent.map(r => `<div class="item"><span class="dot ${QUALITY[r.quality].dot}"></span><div class="item-main"><div class="item-title">${fmtDur(r.dur)} ${q(r)}</div><div class="item-sub">${fmtShort(r.sleep_date)} · ${r.bed} → ${r.wake}</div>${r.notes ? `<div class="item-sub">${esc(r.notes)}</div>` : ''}</div><button class="btn small" data-hs-edit-sleep="${r.id}" type="button">Editar</button><button class="btn small danger" data-hs-del-sleep="${r.id}" type="button">×</button></div>`).join('') : '<div class="empty">No hay registros todavía.</div>';
  }
  function renderCharts() {
    const days = periodDays(), byDate = {}; enriched().forEach(r => { byDate[r.sleep_date] = r; });
    const week = sleepMode === 'week', today = todayStr();
    ['#hsChartDur', '#hsChartWin'].forEach(sel => {
      const host = $(sel); const base = Math.max(host.clientWidth || 340, 300);
      const w = week ? base : Math.max(base, days.length * 17 + 50);
      host.innerHTML = sel === '#hsChartDur' ? durationChart(days, byDate, w, today, week, chartType) : windowChart(days, byDate, w, today, week);
    });
  }
  function renderProfile(a) {
    const host = $('#hsProfile');
    if (a.n < 3) { host.innerHTML = '<div class="empty">Necesito al menos 3 noches registradas para empezar a conocer tu perfil.</div>'; return; }
    const dl = a.avgDur < 360 ? 'déficit de sueño' : a.avgDur < 420 ? 'sueño algo corto' : a.avgDur <= 540 ? 'sueño suficiente' : 'sueño largo';
    const rg = Math.max(a.sdBed, a.sdWake); const rl = rg <= 30 ? 'horario muy regular' : rg <= 60 ? 'horario bastante regular' : 'horario irregular';
    let html = '';
    if (a.chrono) {
      html += `<div class="row" style="justify-content:flex-start;gap:12px"><div class="stat">${a.chrono.emoji} ${a.chrono.name}</div></div>`;
      html += `<div class="hs-pills"><span class="pill">${dl}</span><span class="pill">${rl}</span><span class="pill">punto medio del sueño ${clock(a.msfsc)}</span></div>`;
      html += `<p>${a.chrono.text}</p><p>${a.chrono.light}</p>`;
      if (a.chronoApprox) html += '<p class="tiny">Estimación aproximada: con registros de días laborables y de fin de semana afino mejor tu ritmo.</p>';
    } else {
      html += `<div class="hs-pills"><span class="pill">${dl}</span><span class="pill">${rl}</span></div><p class="tiny">Con 7 noches o más (mejor si incluyen fin de semana) podré indicarte tu perfil circadiano.</p>`;
    }
    const m = (label, v) => `<div class="hs-metric"><span class="tiny">${label}</span><strong>${v}</strong></div>`;
    html += `<div class="hs-metrics">${m('Sueño medio', fmtDur(a.avgDur))}${m('Acostarte (±)', `${clock(a.avgBed)} ±${Math.round(a.sdBed)} min`)}${m('Levantarte (±)', `${clock(a.avgWake)} ±${Math.round(a.sdWake)} min`)}${m('Jet lag social', a.sjl !== undefined ? fmtDur(a.sjl) : '—')}${m('Deuda 7 días', a.debt ? fmtDur(a.debt) : 'Sin deuda')}${m('Noches «Bien»', `${a.counts.good} de ${a.n}`)}</div>`;
    host.innerHTML = html;
  }

  /* ----- medicación: render ----- */
  const medsFor = d => meds.filter(m => m.start_date <= d && (!m.end_date || m.end_date >= d)).sort((a, b) => (TOD_ORDER[a.time_of_day] - TOD_ORDER[b.time_of_day]) || a.name.localeCompare(b.name, 'es'));
  function dayStatus(d) {
    const today = todayStr(), exp = medsFor(d);
    if (!exp.length) return 'none';
    const t = exp.filter(m => logKeys.has(`${m.id}|${d}`)).length;
    if (t === exp.length) return 'green';
    if (t > 0) return 'yellow';
    if (d < today) return 'red';
    return d === today ? 'pending' : 'none';
  }
  function renderMeds() {
    const today = todayStr(), exp = medsFor(medSel), taken = exp.filter(m => logKeys.has(`${m.id}|${medSel}`)).length;
    $('#hsDayTitle').textContent = medSel === today ? 'Tomas de hoy' : `Tomas del ${fmtShort(medSel)}`;
    $('#hsDayCount').textContent = exp.length ? `${taken}/${exp.length}` : '—';
    const future = medSel > today;
    $('#hsDayList').innerHTML = exp.length ? exp.map(m => {
      const on = logKeys.has(`${m.id}|${medSel}`);
      return `<div class="item"><div class="item-main"><div class="item-title">${esc(m.name)}${m.dose ? ` <span class="pill">${esc(m.dose)}</span>` : ''}</div><div class="item-sub">${TOD[m.time_of_day] || ''}${m.notes ? ' · ' + esc(m.notes) : ''}</div></div>${future ? '' : `<button class="btn small ${on ? 'primary' : ''}" data-hs-toggle="${m.id}" type="button">${on ? '✓ Tomada' : 'Marcar'}</button>`}</div>`;
    }).join('') : `<div class="empty">${meds.length ? 'No tienes medicación prevista para este día.' : 'Aún no has añadido medicación. Pulsa «＋ Añadir».'}</div>`;
    const foot = [];
    if (future && exp.length) foot.push('<span class="tiny">Es un día futuro: aún no se puede registrar.</span>');
    if (!future && exp.length && taken < exp.length) foot.push('<button class="btn small primary" data-hs-all type="button">✓ Marcar todas como tomadas</button>');
    if (medSel !== today) foot.push('<button class="btn small" data-hs-today type="button">Ir a hoy</button>');
    $('#hsDayFoot').innerHTML = `<div class="row" style="justify-content:flex-start;flex-wrap:wrap">${foot.join('')}</div>`;

    // calendario
    const [y, mo] = medMonth.split('-').map(Number), first = new Date(y, mo - 1, 1, 12), n = new Date(y, mo, 0).getDate(), offset = (first.getDay() + 6) % 7;
    $('#hsMonthLabel').textContent = first.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    const cells = ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<div class="tiny" style="text-align:center">${x}</div>`);
    for (let i = 0; i < offset; i++) cells.push('<div></div>');
    const c = { green: 0, yellow: 0, red: 0 };
    for (let d = 1; d <= n; d++) {
      const key = `${medMonth}-${pad(d)}`, st = dayStatus(key); if (c[st] !== undefined) c[st]++;
      const dot = STATUS_COLOR[st] ? `<span class="dot" style="background:${STATUS_COLOR[st]}"></span>` : '';
      cells.push(`<div class="day hs-${st} ${key === medSel ? 'selected' : ''} ${key === today ? 'hs-today' : ''}" data-hs-day="${key}"><strong>${d}</strong>${dot}</div>`);
    }
    $('#hsCal').innerHTML = `<div class="month">${cells.join('')}</div>`;
    $('#hsCalSummary').textContent = (c.green + c.yellow + c.red) ? `Este mes: ${c.green} completos · ${c.yellow} parciales · ${c.red} sin tomar${streak() > 1 ? ` · racha actual de ${streak()} días ✧` : ''}` : 'Sin datos de medicación en este mes.';

    $('#hsMedList').innerHTML = meds.length ? [...meds].sort((a, b) => (TOD_ORDER[a.time_of_day] - TOD_ORDER[b.time_of_day]) || a.name.localeCompare(b.name, 'es')).map(m => {
      const st = m.end_date && m.end_date < today ? 'Finalizada' : m.start_date > today ? 'Empieza pronto' : 'Activa';
      return `<div class="item"><div class="item-main"><div class="item-title">${esc(m.name)}${m.dose ? ` <span class="pill">${esc(m.dose)}</span>` : ''} <span class="pill">${st}</span></div><div class="item-sub">${TOD[m.time_of_day] || ''} · desde ${fmtLong(m.start_date)}${m.end_date ? ' hasta ' + fmtLong(m.end_date) : ''}</div>${m.notes ? `<div class="item-sub">${esc(m.notes)}</div>` : ''}</div><button class="btn small" data-hs-edit-med="${m.id}" type="button">Editar</button><button class="btn small danger" data-hs-del-med="${m.id}" type="button">×</button></div>`;
    }).join('') : '<div class="empty">Todavía no hay medicación.</div>';
  }
  function streak() {
    const today = todayStr(); let d = dayStatus(today) === 'green' ? today : addDays(today, -1), n = 0;
    const minStart = meds.length ? meds.reduce((m, x) => (x.start_date < m ? x.start_date : m), meds[0].start_date) : today;
    for (let i = 0; i < 400 && d >= minStart; i++, d = addDays(d, -1)) {
      const st = dayStatus(d);
      if (st === 'green') n++; else if (st !== 'none') break;
    }
    return n;
  }

  function renderAll() {
    $('#hsMainBtn').textContent = tab === 'sleep' ? '＋ Registrar sueño' : '＋ Medicación';
    root.querySelectorAll('[data-hs-tab]').forEach(b => b.classList.toggle('active', b.dataset.hsTab === tab));
    $('#hsSleep').classList.toggle('hidden', tab !== 'sleep');
    $('#hsMeds').classList.toggle('hidden', tab !== 'meds');
    root.querySelectorAll('[data-hs-mode]').forEach(b => b.classList.toggle('active', b.dataset.hsMode === sleepMode));
    root.querySelectorAll('[data-hs-chart]').forEach(b => b.classList.toggle('active', b.dataset.hsChart === chartType));
    if (tab === 'sleep') renderSleep(); else renderMeds();
  }

  /* ----- acciones ----- */
  async function onClick(e) {
    const t = e.target.closest('button, [data-hs-day]'); if (!t) return;
    const ds = t.dataset;
    try {
      if (ds.hsTab) { tab = ds.hsTab; renderAll(); return; }
      if (t.id === 'hsMainBtn') { tab === 'sleep' ? openSleepForm() : openMedForm(); return; }
      if (ds.hsMode) { sleepMode = ds.hsMode; renderAll(); return; }
      if (ds.hsChart) { chartType = ds.hsChart; renderAll(); return; }
      if (ds.hsNav) {
        const k = Number(ds.hsNav);
        if (sleepMode === 'week') sleepAnchor = addDays(sleepAnchor, 7 * k);
        else { const d = parseD(sleepAnchor); sleepAnchor = isoD(new Date(d.getFullYear(), d.getMonth() + k, 1, 12)); }
        renderSleep(); return;
      }
      if (ds.hsEditSleep) { const r = sleepLogs.find(x => x.id === ds.hsEditSleep); if (r) openSleepForm(r); return; }
      if (ds.hsDelSleep) {
        if (!confirm('¿Eliminar este registro de sueño?')) return;
        const { error } = await supabase.from('health_sleep_logs').delete().eq('id', ds.hsDelSleep); if (error) throw error;
        sleepLogs = sleepLogs.filter(x => x.id !== ds.hsDelSleep); renderSleep(); toast('Registro eliminado'); return;
      }
      if (ds.hsMnav) { const [y, m] = medMonth.split('-').map(Number), d = new Date(y, m - 1 + Number(ds.hsMnav), 1, 12); medMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; renderMeds(); return; }
      if (ds.hsDay) { medSel = ds.hsDay; medMonth = medSel.slice(0, 7); renderMeds(); return; }
      if (ds.hsToday !== undefined) { medSel = todayStr(); medMonth = medSel.slice(0, 7); renderMeds(); return; }
      if (ds.hsAddMed !== undefined) { openMedForm(); return; }
      if (ds.hsEditMed) { const m = meds.find(x => x.id === ds.hsEditMed); if (m) openMedForm(m); return; }
      if (ds.hsDelMed) {
        if (!confirm('Se eliminará esta medicación y todo su historial de tomas. Si solo quieres dejar de tomarla, edítala y pon una fecha de fin. ¿Eliminar de todos modos?')) return;
        const { error } = await supabase.from('medications').delete().eq('id', ds.hsDelMed); if (error) throw error;
        meds = meds.filter(x => x.id !== ds.hsDelMed); medLogs = medLogs.filter(l => l.medication_id !== ds.hsDelMed); rebuildKeys(); renderMeds(); toast('Medicación eliminada'); return;
      }
      if (ds.hsToggle) { await toggleMed(ds.hsToggle); return; }
      if (ds.hsAll !== undefined) { await markAll(); return; }
    } catch (err) { console.error(err); toast('No se pudo completar: ' + err.message); }
  }
  async function toggleMed(id) {
    if (medSel > todayStr()) return;
    const key = `${id}|${medSel}`, ex = medLogs.find(l => l.medication_id === id && l.log_date === medSel);
    if (ex) {
      const { error } = await supabase.from('medication_logs').delete().eq('id', ex.id); if (error) throw error;
      medLogs = medLogs.filter(l => l.id !== ex.id);
    } else {
      const { data, error } = await supabase.from('medication_logs').insert({ user_id: getUserId(), medication_id: id, log_date: medSel, taken_at: new Date().toISOString() }).select().single(); if (error) throw error;
      medLogs.push(data);
    }
    rebuildKeys(); renderMeds();
  }
  async function markAll() {
    const rows = medsFor(medSel).filter(m => !logKeys.has(`${m.id}|${medSel}`)).map(m => ({ user_id: getUserId(), medication_id: m.id, log_date: medSel, taken_at: new Date().toISOString() }));
    if (!rows.length) return;
    const { data, error } = await supabase.from('medication_logs').insert(rows).select(); if (error) throw error;
    medLogs = medLogs.concat(data || []); rebuildKeys(); renderMeds(); toast('Todas las tomas registradas ✧');
  }

  /* ----- formularios (modal con el mismo diseño que el resto) ----- */
  function closeModal() { modal.classList.remove('open'); form = null; }
  function openSleepForm(rec = null) {
    const list = enriched(), prev = list[0];
    const v = rec ? { d: rec.sleep_date, b: hhmm(rec.bedtime), w: hhmm(rec.wake_time), n: rec.notes || '' } : { d: todayStr(), b: prev?.bed || '', w: prev?.wake || '', n: '' };
    form = { kind: 'sleep', rec };
    modal.querySelector('#hsModalTitle').textContent = rec ? 'Editar sueño' : 'Registrar sueño';
    modal.querySelector('#hsFormFields').innerHTML = `<div class="formgrid">
      <div class="field wide"><label>Día en que te despertaste *</label><input type="date" name="sleep_date" value="${v.d}" max="${todayStr()}" required></div>
      <div class="field"><label>Me acosté a las *</label><input type="time" name="bedtime" value="${v.b}" required></div>
      <div class="field"><label>Me levanté a las *</label><input type="time" name="wake_time" value="${v.w}" required></div>
      <div class="field wide"><div class="hs-preview" id="hsPreview"></div></div>
      <div class="field wide"><label>Notas</label><textarea name="notes" placeholder="Despertares, sueños, cafeína, estrés…">${esc(v.n)}</textarea></div></div>`;
    const f = modal.querySelector('#hsForm');
    const upd = () => {
      const b = f.bedtime.value, w = f.wake_time.value, box = modal.querySelector('#hsPreview');
      if (!b || !w || b === w) { box.textContent = 'Indica la hora a la que te acostaste y la hora a la que te levantaste.'; return; }
      const ev = evalSleep(b, w);
      box.innerHTML = `<strong>${fmtDur(ev.dur)}</strong> · <span class="pill hs-q" style="--c:${QUALITY[ev.quality].color}">${QUALITY[ev.quality].label}</span><br><span class="tiny">${esc(ev.reasons.join(' · '))}</span>`;
    };
    f.sleep_date.onchange = () => { const ex = sleepLogs.find(x => x.sleep_date === f.sleep_date.value); if (ex && (!form.rec || form.rec.id !== ex.id)) { f.bedtime.value = hhmm(ex.bedtime); f.wake_time.value = hhmm(ex.wake_time); f.notes.value = ex.notes || ''; upd(); } };
    f.bedtime.oninput = f.wake_time.oninput = upd; upd();
    modal.classList.add('open');
  }
  function openMedForm(rec = null) {
    const v = rec || { name: '', dose: '', time_of_day: 'morning', start_date: todayStr(), end_date: '', notes: '' };
    form = { kind: 'med', rec };
    modal.querySelector('#hsModalTitle').textContent = rec ? 'Editar medicación' : 'Añadir medicación';
    modal.querySelector('#hsFormFields').innerHTML = `<div class="formgrid">
      <div class="field wide"><label>Nombre *</label><input type="text" name="name" value="${esc(v.name)}" required></div>
      <div class="field"><label>Dosis</label><input type="text" name="dose" value="${esc(v.dose || '')}" placeholder="p. ej. 1 comprimido"></div>
      <div class="field"><label>Momento del día</label><select name="time_of_day">${Object.entries(TOD).map(([k, l]) => `<option value="${k}" ${v.time_of_day === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Empieza el *</label><input type="date" name="start_date" value="${v.start_date}" required></div>
      <div class="field"><label>Termina el (opcional)</label><input type="date" name="end_date" value="${v.end_date || ''}"></div>
      <div class="field wide"><label>Notas</label><textarea name="notes">${esc(v.notes || '')}</textarea></div></div>`;
    modal.classList.add('open');
  }
  async function onSubmit(e) {
    e.preventDefault();
    const f = e.target, fd = Object.fromEntries(new FormData(f).entries());
    Object.keys(fd).forEach(k => { if (fd[k] === '') fd[k] = null; });
    try {
      if (form.kind === 'sleep') {
        if (fd.bedtime === fd.wake_time) { toast('La hora de acostarte y de levantarte no pueden ser iguales'); return; }
        const ev = evalSleep(fd.bedtime, fd.wake_time);
        if (ev.dur > 1080) { toast('Revisa las horas: salen más de 18 h de sueño'); return; }
        const row = { user_id: getUserId(), sleep_date: fd.sleep_date, bedtime: fd.bedtime, wake_time: fd.wake_time, duration_minutes: ev.dur, quality: ev.quality, notes: fd.notes };
        const { data, error } = await supabase.from('health_sleep_logs').upsert(row, { onConflict: 'user_id,sleep_date' }).select().single(); if (error) throw error;
        sleepLogs = sleepLogs.filter(x => x.id !== data.id && x.sleep_date !== data.sleep_date).concat(data).sort((a, b) => b.sleep_date.localeCompare(a.sleep_date));
        sleepAnchor = data.sleep_date; closeModal(); renderAll(); toast(`Sueño guardado: ${QUALITY[ev.quality].label} ✧`);
      } else {
        if (fd.end_date && fd.end_date < fd.start_date) { toast('La fecha de fin no puede ser anterior a la de inicio'); return; }
        const row = { name: fd.name.trim(), dose: fd.dose, time_of_day: fd.time_of_day, start_date: fd.start_date, end_date: fd.end_date, notes: fd.notes };
        let data, error;
        if (form.rec) ({ data, error } = await supabase.from('medications').update(row).eq('id', form.rec.id).select().single());
        else ({ data, error } = await supabase.from('medications').insert({ ...row, user_id: getUserId() }).select().single());
        if (error) throw error;
        meds = meds.filter(x => x.id !== data.id).concat(data); closeModal(); renderAll(); toast('Medicación guardada ✧');
      }
    } catch (err) { console.error(err); toast('No se pudo guardar: ' + err.message); }
  }

  return { onOpen, reset };
}
