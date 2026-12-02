// =====================================================
// SALUD — Sueño real (tramos, siestas, hábitos) y medicación
// Módulo del Grimorio. Usa las mismas clases visuales que el resto de la app.
// Tablas: health_sleep_logs, health_sleep_segments, medications, medication_logs
// (ver salud.sql y salud_v2.sql)
// =====================================================

const MAD = 'Europe/Madrid';
const BASE = 18 * 60; // las "noches" se miden en minutos desde las 18:00

export const QUALITY = {
  good:    { label: 'Bien',    color: '#779879', dot: 'simple' },
  regular: { label: 'Regular', color: '#d3a84f', dot: 'medium' },
  bad:     { label: 'Mal',     color: '#b85c57', dot: 'critical' }
};
const NAP_COLOR = '#80608d';
const TOD = { morning: 'Mañana', noon: 'Mediodía', afternoon: 'Tarde', night: 'Noche', any: 'Cualquier momento' };
const TOD_ORDER = { morning: 0, noon: 1, afternoon: 2, night: 3, any: 4 };
const STATUS_COLOR = { green: '#779879', yellow: '#d3a84f', red: '#b85c57' };

/* =====================================================
   BASE DE CONOCIMIENTO
   Aquí vive todo lo "científico" de la app. Se puede ampliar o corregir
   sin tocar el resto del código. Cada afirmación apunta a su referencia.
   ===================================================== */
export const REFS = {
  aasm:      { short: 'AASM/SRS 2015',      full: 'Watson NF, et al. Recommended amount of sleep for a healthy adult: a joint consensus statement of the American Academy of Sleep Medicine and Sleep Research Society. Sleep 2015;38(6):843–844. doi:10.5665/sleep.4716' },
  nsf:       { short: 'NSF 2017',           full: 'Ohayon M, et al. National Sleep Foundation’s sleep quality recommendations: first report. Sleep Health 2017;3(1):6–19. doi:10.1016/j.sleh.2016.11.006' },
  brooks:    { short: 'Brooks y Lack 2006', full: 'Brooks A, Lack L. A brief afternoon nap following nocturnal sleep restriction: which nap duration is most recuperative? Sleep 2006;29(6):831–840. doi:10.1093/sleep/29.6.831' },
  milner:    { short: 'Milner y Cote 2009', full: 'Milner CE, Cote KA. Benefits of napping in healthy adults: impact of nap length, time of day, age, and experience with napping. J Sleep Res 2009;18(2):272–281. doi:10.1111/j.1365-2869.2008.00718.x' },
  dhand:     { short: 'Dhand y Sohal 2006', full: 'Dhand R, Sohal H. Good sleep, bad sleep! The role of daytime naps in healthy adults. Curr Opin Pulm Med 2006;12(6):379–382. doi:10.1097/01.mcp.0000245703.92311.d0' },
  drake:     { short: 'Drake 2013',         full: 'Drake C, et al. Caffeine effects on sleep taken 0, 3, or 6 hours before going to bed. J Clin Sleep Med 2013;9(11):1195–1200. doi:10.5664/jcsm.3170' },
  ebrahim:   { short: 'Ebrahim 2013',       full: 'Ebrahim IO, et al. Alcohol and sleep I: effects on normal sleep. Alcohol Clin Exp Res 2013;37(4):539–549. doi:10.1111/acer.12006' },
  windred:   { short: 'Windred 2024',       full: 'Windred DP, et al. Sleep regularity is a stronger predictor of mortality risk than sleep duration: a prospective cohort study. Sleep 2024;47(1):zsad253. doi:10.1093/sleep/zsad253' },
  phillips:  { short: 'Phillips 2017',      full: 'Phillips AJK, et al. Irregular sleep/wake patterns are associated with poorer academic performance and delayed circadian and sleep/wake timing. Sci Rep 2017;7:3216. doi:10.1038/s41598-017-03171-4' },
  coven:     { short: 'Coven 2026',         full: 'Coven S, Jelic S, St-Onge MP. Fluctuations in sleep duration and timing and cardiometabolic risk. Arterioscler Thromb Vasc Biol 2026;46(3):e322872. doi:10.1161/ATVBAHA.125.322872' },
  edinger:   { short: 'Edinger 2021',       full: 'Edinger JD, et al. Behavioral and psychological treatments for chronic insomnia disorder in adults: an AASM systematic review, meta-analysis, and GRADE assessment. J Clin Sleep Med 2021;17(2):263–298.' },
  zhang:     { short: 'Zhang y Qin 2023',   full: 'Zhang C, Qin G. Irregular sleep and cardiometabolic risk: clinical evidence and mechanisms. Front Cardiovasc Med 2023;10:1059257. doi:10.3389/fcvm.2023.1059257' },
  roenneberg:{ short: 'Roenneberg 2007',    full: 'Roenneberg T, et al. Epidemiology of the human circadian clock. Sleep Med Rev 2007;11(6):429–438. (Referencia clásica del cronotipo corregido; no verificada de nuevo para esta versión.)' },
  wittmann:  { short: 'Wittmann 2006',      full: 'Wittmann M, et al. Social jetlag: misalignment of biological and social time. Chronobiol Int 2006;23(1–2):497–509. (Referencia clásica del jet lag social; no verificada de nuevo para esta versión.)' }
};
const refText = ids => (ids && ids.length ? ids.map(i => REFS[i]?.short).filter(Boolean).join(' · ') : '');

// Criterios que aplica la app (se muestran en la ficha "Base científica")
export const CRITERIA = [
  { name: 'Duración del sueño real', rule: 'Adecuada: 7–9,5 h de sueño real. Algo corta: 6–7 h. Algo larga: 9,5–10,5 h. Muy corta o excesiva: <6 h o >10,5 h.', note: 'El consenso AASM/SRS recomienda 7 h o más para adultos; dormir más de 9 h puede ser normal en jóvenes o tras una deuda de sueño y en el resto es incierto. El margen hasta 9,5 h es un criterio propio de tolerancia.', refs: ['aasm'] },
  { name: 'Continuidad (eficiencia, despertares, latencia)', rule: 'Buena: eficiencia ≥85 %, ≤1 despertar de ≥5 min, ≤20 min despierto tras dormirte y ≤30 min en dormirte. Mejorable: por encima de esos valores. Pobre: eficiencia <75 %, >40 min despierto, >45 min en dormirte o ≥4 despertares.', note: 'Los valores «buenos» son los del panel de la National Sleep Foundation; los de «pobre» son una adaptación de sus límites de «no recomendable».', refs: ['nsf'] },
  { name: 'Hora de dormirte', rule: 'Buena: te duermes antes de las 00:30. Tardía: 00:30–03:00. Muy tardía: de 03:00 en adelante.', note: 'Criterio propio de la app. Hay asociación observacional entre dormirse tarde y mayor riesgo cardiometabólico, pero no existe un umbral universal: depende de tu cronotipo y de tus horarios.', refs: ['zhang'] },
  { name: 'Puntuación de la noche', rule: 'Bien: ningún problema. Mal: algún indicador «muy» (muy corta, muy tardía), 3 o más puntos de problema, o problema de duración junto con dormirse tarde. Regular: el resto.', note: 'Regla de la app para resumir en una palabra; no es un diagnóstico.', refs: [] },
  { name: 'Siestas', rule: 'Ideal: 10–30 min y empezar antes de las 15:00. Mejorable: 30–60 min o empezar entre 15:00 y 17:00. Desaconsejable: más de 60 min o empezar después de las 17:00 (o ambas cosas a la vez).', note: 'Las siestas de 10–20 min mejoran la alerta; a partir de 30 min aparece inercia del sueño. El mejor momento es a primera hora de la tarde y las muy tardías pueden restar presión de sueño nocturna.', refs: ['brooks', 'milner', 'dhand'] },
  { name: 'Regularidad (SRI)', rule: 'Índice de Regularidad del Sueño de 0 a 100 calculado con tus tramos y siestas: ≥87 regular, 72–87 moderadamente irregular, <72 irregular.', note: 'Los umbrales proceden de estudios con acelerómetro; con un diario manual es una aproximación. La regularidad predijo la mortalidad mejor que la duración en un estudio de 60 000 personas (observacional).', refs: ['phillips', 'windred', 'coven'] },
  { name: 'Cronotipo y jet lag social', rule: 'Punto medio del sueño en días libres (corregido por recuperación de sueño) frente a días de entre semana; el jet lag social es la diferencia entre ambos puntos medios.', note: 'Estimación orientativa; con pocos fines de semana registrados se calcula con todas las noches.', refs: ['roenneberg', 'wittmann'] },
  { name: 'Cuándo consultar', rule: 'El insomnio crónico se define como dificultad para iniciar o mantener el sueño ≥3 noches por semana durante ≥3 meses, con consecuencias diurnas.', note: 'Esta app no diagnostica. Si tus datos muestran ese patrón o te preocupa tu descanso, coméntalo con un profesional sanitario.', refs: ['edinger'] }
];

// Hábitos / incidencias que puedes marcar en cada noche.
// pol: good (favorable) · bad (conviene corregir) · neutral (solo registro)
// ev: tipo de evidencia detrás del texto; si no hay referencia, es solo registro personal.
export const HABITS = [
  { key: 'cafeina_tarde', label: 'Cafeína en las 6 h previas', pol: 'bad', ev: 'ensayo cruzado doble ciego', refs: ['drake'],
    text: 'En un ensayo, 400 mg de cafeína (unas 2–3 tazas de café) tomados 6 h antes de acostarse redujeron el sueño total en más de 1 h, y los participantes no lo percibieron.',
    fix: 'Deja la cafeína para la mañana o la primera hora de la tarde.' },
  { key: 'alcohol', label: 'Alcohol por la noche', pol: 'bad', ev: 'revisión de estudios de laboratorio', refs: ['ebrahim'],
    text: 'El alcohol acorta el tiempo en dormirse, pero aumenta las interrupciones en la segunda mitad de la noche y reduce el sueño REM con dosis moderadas o altas.',
    fix: 'Evita el alcohol cerca de la hora de dormir; no es una ayuda para dormir.' },
  { key: 'cama_pantalla', label: 'Pantalla, trabajo o comida en la cama', pol: 'bad', ev: 'guía clínica (control de estímulos)', refs: ['edinger'],
    text: 'El control de estímulos, tratamiento conductual de primera línea del insomnio, indica usar la cama solo para dormir y para el sexo.',
    fix: 'Reserva la cama para dormir; si llevas un rato despierto, levántate y haz algo tranquilo con poca luz.' },
  { key: 'siesta_tarde', label: 'Siesta larga o tardía', pol: 'bad', ev: 'revisiones', refs: ['milner', 'dhand'], auto: true,
    text: 'Las siestas largas (más de 30 min) producen inercia del sueño y las tardías pueden afectar al sueño de la noche.',
    fix: 'Siestas de 10–20 min y antes de las 15:00.' },
  { key: 'luz_manana', label: 'Luz natural por la mañana', pol: 'good', ev: 'registro personal', refs: [],
    text: 'La luz es el principal sincronizador externo del reloj interno; aquí solo se registra para ver si en tus noches marca diferencia.', fix: '' },
  { key: 'ejercicio', label: 'Ejercicio hoy', pol: 'good', ev: 'registro personal', refs: [], text: 'Se registra para ver si en tus noches marca diferencia.', fix: '' },
  { key: 'rutina', label: 'Rutina tranquila antes de dormir', pol: 'good', ev: 'registro personal', refs: [], text: 'Se registra para ver si en tus noches marca diferencia.', fix: '' },
  { key: 'cena_tarde', label: 'Cena copiosa o tardía', pol: 'neutral', ev: 'registro personal', refs: [], text: 'Se registra para ver si en tus noches marca diferencia.', fix: '' },
  { key: 'estres', label: 'Estrés o preocupaciones', pol: 'neutral', ev: 'registro personal', refs: [], text: 'Se registra para ver si en tus noches marca diferencia.', fix: '' },
  { key: 'ruido_luz', label: 'Ruido, luz o calor en el dormitorio', pol: 'neutral', ev: 'registro personal', refs: [], text: 'Se registra para ver si en tus noches marca diferencia.', fix: '' },
  { key: 'dolor', label: 'Dolor o malestar', pol: 'neutral', ev: 'registro personal', refs: [], text: 'Se registra para ver si en tus noches marca diferencia. Si es frecuente, coméntalo con tu médico/a.', fix: '' },
  { key: 'bano', label: 'Me desperté para ir al baño', pol: 'neutral', ev: 'registro personal', refs: [], text: 'Se registra para ver si explica tus despertares.', fix: '' },
  { key: 'pesadillas', label: 'Pesadillas o sueños muy intensos', pol: 'neutral', ev: 'registro personal', refs: [], text: 'Se registra para ver si explica tus despertares.', fix: '' },
  { key: 'ayuda_sueno', label: 'Melatonina o medicación para dormir', pol: 'neutral', ev: 'registro personal', refs: [], text: 'Se registra solo para que veas qué noches la usaste; cualquier decisión sobre medicación corresponde a tu médico/a.', fix: '' }
];
const HABIT_BY_KEY = Object.fromEntries(HABITS.map(h => [h.key, h]));

/* ---------- utilidades ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: MAD });
const parseD = s => new Date(s + 'T12:00:00');
const isoD = d => d.toLocaleDateString('en-CA');
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return isoD(d); };
const dayNum = s => Math.round(parseD(s).getTime() / 864e5);
const hhmm = t => (t ? String(t).slice(0, 5) : '--:--');
const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const fmtLong = d => parseD(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = d => parseD(d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
function fmtDur(min) { const t = Math.round(min); const h = Math.floor(t / 60), m = t % 60; if (!h) return `${m} min`; return m ? `${h} h ${pad(m)} min` : `${h} h`; }
const fmtH = min => (min / 60).toFixed(1).replace('.', ',');
const pct = x => `${Math.round(x * 100)} %`;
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

/* =====================================================
   LÓGICA DEL SUEÑO (datos preestablecidos, sin IA)
   ===================================================== */
export function calcDur(bed, wake) {
  const b = toMin(bed), w = toMin(wake);
  return w > b ? w - b : w + 1440 - b;
}
const offs = (t, bed) => ((toMin(t) - toMin(bed)) + 1440) % 1440;

/** Valida y ordena tramos [{start,end}] dentro de la ventana en cama. Devuelve {error} o {tib,list:[{a,b}]} (minutos desde que te acuestas). */
export function normSegs(bed, wake, segs) {
  const tib = calcDur(bed, wake), list = [];
  for (const s of segs) {
    const a = offs(s.start, bed), b = offs(s.end, bed);
    if (!(b > a)) return { error: 'Un tramo termina antes de empezar, o dura 0 min.' };
    if (a >= tib || b > tib) return { error: 'Cada tramo debe estar dentro del tiempo que estuviste en la cama.' };
    list.push({ a, b });
  }
  list.sort((x, y) => x.a - y.a);
  for (let i = 0; i < list.length - 1; i++) if (list[i].b > list[i + 1].a) return { error: 'Dos tramos se solapan.' };
  return { tib, list };
}

/**
 * Evalúa una noche. segs = null/[] → se asume un solo tramo de sueño entre acostarte y levantarte.
 * Devuelve métricas (tst, se, sol, waso, awakenings…) y la puntuación Bien/Regular/Mal.
 */
export function evalNight(bed, wake, segs) {
  const tib = calcDur(bed, wake);
  const norm = segs && segs.length ? normSegs(bed, wake, segs) : null;
  const hasSegs = !!(norm && !norm.error);
  const list = hasSegs ? norm.list : [{ a: 0, b: tib }];
  const tst = list.reduce((s, x) => s + x.b - x.a, 0);
  const sol = list[0].a;
  let waso = 0, awakenings = 0;
  for (let i = 0; i < list.length - 1; i++) { const gap = list[i + 1].a - list[i].b; waso += gap; if (gap >= 5) awakenings++; }
  const terminal = tib - list[list.length - 1].b;
  const se = tst / tib;
  const bedRel = (toMin(bed) - BASE + 1440) % 1440;
  const blocks = list.map(x => ({ a: bedRel + x.a, b: bedRel + x.b }));
  const rel = blocks[0].a, endRel = blocks[blocks.length - 1].b;
  const h = tst / 60;

  const dc = (h < 6 || h > 10.5) ? 2 : (h < 7 || h > 9.5) ? 1 : 0;
  const poor = se < 0.75 || waso > 40 || sol > 45 || awakenings >= 4;
  const mid = se < 0.85 || waso > 20 || sol > 30 || awakenings >= 2;
  const cc = poor ? 2 : mid ? 1 : 0;
  const tc = rel <= 390 ? 0 : rel <= 540 ? 1 : 2;
  const sum = dc + cc + tc;
  let quality;
  if (dc === 2 || tc === 2 || sum >= 3 || (dc > 0 && tc > 0)) quality = 'bad';
  else if (sum === 0) quality = 'good';
  else quality = 'regular';

  const reasons = [];
  reasons.push(dc === 0 ? 'duración adecuada' : h < 6 ? 'duración muy corta (menos de 6 h)' : h < 7 ? 'duración algo corta (menos de 7 h)' : h > 10.5 ? 'duración excesiva (más de 10,5 h)' : 'duración algo larga (más de 9,5 h)');
  if (hasSegs || cc > 0) {
    const bits = [`eficiencia ${pct(se)}`];
    if (awakenings) bits.push(`${awakenings} ${awakenings === 1 ? 'despertar' : 'despertares'}`);
    if (waso >= 5) bits.push(`${fmtDur(waso)} despierto`);
    if (sol > 30) bits.push(`${fmtDur(sol)} en dormirte`);
    reasons.push(`${cc === 0 ? 'sueño continuo' : cc === 1 ? 'sueño algo interrumpido' : 'sueño muy interrumpido'} (${bits.join(', ')})`);
  }
  reasons.push(tc === 0 ? 'buena hora para dormirte' : tc === 1 ? 'te dormiste tarde (después de las 00:30)' : 'te dormiste de madrugada');
  return { tib, tst, dur: tst, se, sol, waso, awakenings, terminal, rel, endRel, blocks, off: list, hasSegs, dc, cc, tc, quality, reasons };
}

/** Evalúa una siesta. start/end "HH:MM". */
export function evalNap(start, end) {
  const s = toMin(start), e = toMin(end);
  if (e <= s) return { error: 'La siesta debe terminar después de empezar (el mismo día).' };
  const dur = e - s;
  const dp = dur > 60 ? 2 : dur > 30 ? 1 : 0;
  const tp = s <= 15 * 60 ? 0 : s <= 17 * 60 ? 1 : 2;
  const sum = dp + tp;
  const quality = sum === 0 ? 'good' : sum === 1 ? 'regular' : 'bad';
  const notes = [];
  notes.push(dur < 10 ? 'muy corta: aporta poco, pero es inocua' : dur <= 30 ? 'duración ideal' : dur <= 60 ? 'más de 30 min: riesgo de inercia del sueño al despertar' : 'más de 60 min: inercia del sueño y más impacto en el sueño nocturno');
  notes.push(tp === 0 ? 'buena hora (antes de las 15:00)' : tp === 1 ? 'algo tardía (entre 15:00 y 17:00)' : 'muy tardía (después de las 17:00): puede restar sueño por la noche');
  return { dur, startMin: s, quality, dp, tp, notes };
}

export function enrichNight(log, segRows) {
  const bed = hhmm(log.bedtime), wake = hhmm(log.wake_time);
  const segs = (segRows || []).map(r => ({ start: hhmm(r.start_time), end: hhmm(r.end_time) }));
  return { ...log, bed, wake, tags: log.tags || [], ...evalNight(bed, wake, segs) };
}
export function enrichNap(row) {
  const start = hhmm(row.start_time), end = hhmm(row.end_time);
  const ev = evalNap(start, end);
  return { ...row, start, end, ...(ev.error ? { dur: row.duration_minutes || 0, startMin: toMin(start), quality: 'regular', notes: [] } : ev) };
}
const napCol = n => (toMin(n.start) >= BASE ? addDays(n.sleep_date, 1) : n.sleep_date);

/** Índice de Regularidad del Sueño (SRI) a partir de tramos y siestas. 100 = idéntico cada día; 0 = aleatorio. */
export function sriFromData(nights, naps) {
  const windows = {}, recorded = new Set();
  nights.forEach(n => recorded.add(dayNum(n.sleep_date)));
  const get = d => windows[d] || (windows[d] = new Uint8Array(1440));
  const mark = (absA, absB) => {
    recorded.forEach(d => {
      const base = d * 1440 - 360, w = get(d);
      const a = Math.max(absA, base), b = Math.min(absB, base + 1440);
      for (let m = a; m < b; m++) w[m - base] = 1;
    });
  };
  nights.forEach(n => {
    const wakeAbs = dayNum(n.sleep_date) * 1440 + toMin(n.wake), bedAbs = wakeAbs - n.tib;
    n.off.forEach(x => mark(bedAbs + x.a, bedAbs + x.b));
  });
  naps.forEach(p => { const a = dayNum(p.sleep_date) * 1440 + toMin(p.start); mark(a, a + p.dur); });
  let same = 0, total = 0, pairs = 0;
  [...recorded].forEach(d => {
    if (!recorded.has(d + 1)) return;
    const w1 = get(d), w2 = get(d + 1);
    for (let i = 0; i < 1440; i++) { if (w1[i] === w2[i]) same++; total++; }
    pairs++;
  });
  if (pairs < 3) return null;
  return { sri: 200 * (same / total) - 100, pairs };
}

const CHRONO = [
  { max: 540, emoji: '🌅', name: 'Alondra marcada', text: 'Tu reloj interno va adelantado: te despiertas con energía y rindes más a primera hora. Por la tarde-noche decaes pronto.', light: 'Aprovecha la mañana para lo que más te exija. Cuida que la luz intensa de última hora de la tarde no te retrase el sueño.' },
  { max: 600, emoji: '🌤️', name: 'Matutino moderado', text: 'Tiendes a rendir mejor por la mañana y a sentirte tranquilo/a hacia la noche. Es un perfil cómodo con los horarios habituales.', light: 'Mantén la luz natural por la mañana y baja las luces pronto por la noche para conservar ese ritmo.' },
  { max: 660, emoji: '🌙', name: 'Intermedio', text: 'Tu reloj interno está en un punto medio: te adaptas bien a horarios normales, con un pico de energía a media mañana y otro a primera hora de la tarde.', light: 'Lo más útil es la constancia: horas parecidas todos los días y luz natural por la mañana.' },
  { max: 720, emoji: '🦉', name: 'Vespertino moderado', text: 'Tu reloj va algo retrasado: arrancas despacio por la mañana y tu mejor energía llega por la tarde.', light: 'Busca luz natural nada más levantarte y evita pantallas y luces fuertes en la última hora antes de dormir.' },
  { max: Infinity, emoji: '🦉', name: 'Búho marcado', text: 'Tu reloj interno va bastante retrasado: tu mejor momento llega al final de la tarde y por la noche, y las mañanas te cuestan.', light: 'La luz de la mañana es tu mejor aliada para adelantar el reloj; evita la luz intensa y las pantallas por la noche.' }
];

/** Análisis del periodo (normalmente últimos 30 días). nights y naps ya enriquecidos. */
export function analyzeSleep(list, today, naps = []) {
  const n = list.length;
  if (n < 3) return { n };
  const durs = list.map(r => r.dur), onsets = list.map(r => r.rel), ends = list.map(r => r.endRel);
  const counts = { good: 0, regular: 0, bad: 0 };
  list.forEach(r => counts[r.quality]++);
  const dates = list.map(r => r.sleep_date).sort();
  const spanDays = Math.max(7, dayNum(dates[dates.length - 1]) - dayNum(dates[0]) + 1);
  const poorNights = list.filter(r => r.se < 0.75 || r.waso > 30).length;
  const a = {
    n, avgDur: mean(durs), avgBed: mean(onsets), avgWake: mean(ends), sdBed: sd(onsets), sdWake: sd(ends), counts, badRate: counts.bad / n,
    avgSE: mean(list.map(r => r.se)), avgWaso: mean(list.map(r => r.waso)), avgSol: mean(list.map(r => r.sol)), avgAwak: mean(list.map(r => r.awakenings)),
    spanDays, freqPoor: poorNights / spanDays * 7, fragNights: list.filter(r => r.awakenings >= 2).length, anySegs: list.some(r => r.hasSegs)
  };
  // siestas
  if (naps.length) {
    a.naps = { n: naps.length, avg: mean(naps.map(p => p.dur)), late: naps.filter(p => p.startMin > 15 * 60).length / naps.length,
      long: naps.filter(p => p.dur > 30).length / naps.length, ideal: naps.filter(p => p.quality === 'good').length / naps.length };
  }
  const napByDate = {};
  naps.forEach(p => { napByDate[p.sleep_date] = (napByDate[p.sleep_date] || 0) + p.dur; });
  // deuda de sueño de los últimos 7 días (sueño real + siestas frente a 8 h)
  const cutoff = addDays(today, -6);
  const last7 = list.filter(r => r.sleep_date >= cutoff && r.sleep_date <= today);
  a.debt = last7.reduce((s, r) => s + Math.max(0, 480 - r.dur - (napByDate[r.sleep_date] || 0)), 0);
  a.total24 = mean(list.map(r => r.dur + (napByDate[r.sleep_date] || 0)));
  // fines de semana vs entre semana
  const isFree = r => { const d = parseD(r.sleep_date).getDay(); return d === 0 || d === 6; };
  const free = list.filter(isFree), work = list.filter(r => !isFree(r));
  const mid = r => (r.rel + r.endRel) / 2;
  if (free.length >= 2 && work.length >= 3) a.sjl = Math.abs(mean(free.map(mid)) - mean(work.map(mid)));
  if (n >= 7) {
    if (free.length >= 2 && work.length >= 3) {
      const msf = mean(free.map(mid));
      const sdf = mean(free.map(r => r.dur)), sdw = mean(work.map(r => r.dur));
      const sdweek = (5 * sdw + 2 * sdf) / 7;
      a.msfsc = sdf > sdweek ? msf - (sdf - sdweek) / 2 : msf;
      a.chronoApprox = false;
    } else { a.msfsc = mean(list.map(mid)); a.chronoApprox = true; }
    a.chrono = CHRONO.find(c => a.msfsc < c.max);
  }
  const s = sriFromData(list, naps);
  if (s) a.sri = s;
  return a;
}

/** Comparación de tus noches con y sin cada hábito marcado (asociación observada en tus datos). */
export function habitInsights(list) {
  const out = [];
  HABITS.filter(h => !h.auto).forEach(h => {
    const w = list.filter(r => r.tags.includes(h.key)), o = list.filter(r => !r.tags.includes(h.key));
    if (w.length < 2 || o.length < 2) return;
    const m = arr => ({ tst: mean(arr.map(r => r.dur)), se: mean(arr.map(r => r.se)), waso: mean(arr.map(r => r.waso)) });
    const a = m(w), b = m(o);
    if (Math.abs(a.se - b.se) >= 0.05 || Math.abs(a.tst - b.tst) >= 30 || Math.abs(a.waso - b.waso) >= 15) out.push({ habit: h, nWith: w.length, nWithout: o.length, a, b });
  });
  return out;
}

export function buildTips(a) {
  const t = [];
  const add = (icon, title, text, refs = []) => t.push({ icon, title, text, refs });
  if (a.avgDur < 420) add('🌙', 'Duermes menos de lo que tu cuerpo pide', `Tu sueño real medio es de ${fmtDur(a.avgDur)}. El consenso AASM/SRS recomienda 7 h o más de forma regular; dormir menos se asocia con peor salud y rendimiento. Adelanta tu hora de acostarte 15 minutos cada dos o tres noches.`, ['aasm']);
  if (a.avgSE < 0.85 || a.avgWaso > 20 || a.avgAwak > 1) add('🧩', 'Tu sueño está fragmentado', `De media pasas ${fmtDur(a.avgWaso)} despierto tras dormirte, con ${a.avgAwak.toFixed(1).replace('.', ',')} despertares por noche y una eficiencia del ${pct(a.avgSE)}. Una referencia de buen sueño (NSF) es eficiencia ≥85 %, como máximo 1 despertar y ≤20 min despierto. Lo que mejor respaldo tiene: hora de levantarte fija, usar la cama solo para dormir y, si llevas un rato despierto, levantarte a hacer algo tranquilo con luz tenue hasta tener sueño. Revisa también cafeína tardía y alcohol.`, ['nsf', 'edinger', 'drake', 'ebrahim']);
  if (a.freqPoor >= 3 && a.spanDays >= 28) add('🩺', 'Patrón frecuente: conviene consultarlo', `En tus registros, unas ${a.freqPoor.toFixed(1).replace('.', ',')} noches por semana tienen una continuidad pobre (más de 30 min despierto o eficiencia <75 %). El insomnio crónico se define por dificultades ≥3 noches por semana durante ≥3 meses con consecuencias diurnas. Esta app no diagnostica, pero si te reconoces en esto, coméntalo con tu médico/a.`, ['edinger']);
  if (a.avgSol > 30) add('⏳', 'Tardas en dormirte', `Tardas de media ${fmtDur(a.avgSol)} en dormirte; lo recomendable es ≤30 min. Evita pantallas y luz intensa antes de acostarte y no te metas en la cama hasta tener sueño.`, ['nsf', 'edinger']);
  if (a.avgBed > 390) add('🕛', 'Te duermes tarde', `De media te duermes a las ${clock(a.avgBed)}. Intenta que sea antes de las 00:30: baja las luces y deja las pantallas una hora antes, y cena ligero. La asociación entre dormirse tarde y mayor riesgo cardiometabólico es observacional.`, ['zhang']);
  if (a.sri) {
    if (a.sri.sri < 72) add('⏰', 'Tu sueño es muy irregular', `Tu índice de regularidad es ${Math.round(a.sri.sri)} (<72 se considera irregular). En un estudio con 60 000 personas la regularidad predijo la mortalidad mejor que la duración (observacional). Lo que más ayuda: la misma hora de levantarte todos los días, también en fin de semana.`, ['phillips', 'windred', 'coven']);
    else if (a.sri.sri < 87) add('⏰', 'Regularidad mejorable', `Tu índice de regularidad es ${Math.round(a.sri.sri)} (72–87: moderadamente irregular). Acercar tus horas de acostarte y levantarte día a día lo mejora.`, ['phillips', 'coven']);
  } else if (a.sdBed > 60 || a.sdWake > 60) add('⏰', 'Tus horarios son muy cambiantes', `Tu hora de dormirte varía unos ±${Math.round(a.sdBed)} min y la de despertarte ±${Math.round(a.sdWake)} min. Lo que más ancla el reloj interno es una hora de levantarte fija, también en fin de semana.`, ['windred']);
  if (a.sjl !== undefined && a.sjl >= 60) add('🔁', 'Jet lag social', `El punto medio de tu sueño se desplaza unos ${fmtDur(a.sjl)} entre días laborables y fines de semana. Intenta que la diferencia sea menor de una hora.`, ['wittmann', 'roenneberg']);
  if (a.debt >= 300) add('💤', 'Deuda de sueño acumulada', `En los últimos 7 días has dejado de dormir unas ${fmtDur(a.debt)} respecto a 8 h por noche (contando siestas). Recupérala poco a poco acostándote antes, más que durmiendo mucho de golpe.`, ['aasm']);
  if (a.avgDur > 570) add('🛏️', 'Duermes bastante', `Tu sueño real medio es de ${fmtDur(a.avgDur)}. Dormir más de 9 h puede ser normal tras una deuda de sueño; si aun así te levantas cansado/a, coméntalo con tu médico.`, ['aasm']);
  if (a.avgWake >= 1020) add('☀️', 'Luz por la mañana', 'Te levantas bastante tarde de media. Exponerte a luz natural en la primera hora tras levantarte ayuda a ordenar tu ritmo.', []);
  if (a.badRate >= 0.4) add('📉', 'Muchas noches «Mal»', `${Math.round(a.badRate * 100)} % de tus noches salen en «Mal». Prueba a cambiar una sola cosa cada semana (hora de dormirte, pantallas, cafeína) para ver qué marca la diferencia.`, []);
  if (a.naps) {
    if (a.naps.late > 0.3) add('🌇', 'Siestas tardías', `${pct(a.naps.late)} de tus siestas empiezan después de las 15:00. La evidencia sitúa el mejor momento a primera hora de la tarde; las muy tardías pueden restar sueño por la noche, sobre todo si ya te cuesta dormirte.`, ['milner']);
    if (a.naps.long > 0.3) add('⏱️', 'Siestas largas', `${pct(a.naps.long)} de tus siestas superan los 30 min. Pueden dejarte con inercia del sueño al despertar; las de 10–20 min dan más alerta con menos efectos secundarios. Los estudios observacionales asocian las siestas largas y frecuentes con peor salud, aunque no está claro que sean la causa.`, ['brooks', 'milner', 'dhand']);
    if (a.naps.ideal >= 0.6) add('☀️', 'Tus siestas son una buena herramienta', `${pct(a.naps.ideal)} de tus siestas están en la franja ideal (10–30 min y antes de las 15:00). Siguen ayudándote a compensar sin robarle sueño a la noche.`, ['brooks', 'milner']);
  }
  const head = [{ icon: '🧭', title: 'Tu hora ideal para dormirte', text: `Con tu hora media de despertarte (${clock(a.avgWake)}), dormirte hacia las ${clock(a.avgWake - 480)} te daría unas 8 h de sueño real, si no hay interrupciones.`, refs: [] }];
  if (!t.length) head.push({ icon: '✨', title: 'Tu descanso va muy bien', text: 'Tus horas, tu continuidad y tu regularidad están en buen camino. Sigue con tus rutinas.', refs: [] });
  return head.concat(t.slice(0, 7));
}

/* =====================================================
   GRÁFICAS (SVG)
   ===================================================== */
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
const tip = r => `${fmtShort(r.sleep_date)} · sueño real ${fmtDur(r.dur)} · en cama ${r.bed} → ${r.wake} · eficiencia ${pct(r.se)}${r.awakenings ? ` · ${r.awakenings} despertar${r.awakenings === 1 ? '' : 'es'}` : ''} · ${QUALITY[r.quality].label}`;
const napTip = p => `Siesta ${fmtShort(p.sleep_date)} · ${p.start} → ${p.end} (${fmtDur(p.dur)}) · ${QUALITY[p.quality].label}`;

export function durationChart(days, byDate, napsBy, width, today, week, type = 'bars') {
  const H = 230, L = 36, R = 10, T = 16, B = week ? 42 : 30, max = 12;
  const iw = width - L - R, ih = H - T - B, n = days.length, slot = iw / n, bw = Math.min(30, slot * 0.64);
  const y = v => T + ih - (Math.min(v, max) / max) * ih;
  let s = `<svg class="hs-svg" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" role="img" aria-label="Horas de sueño real por día">`;
  s += `<rect x="${L}" y="${y(9)}" width="${iw}" height="${y(7) - y(9)}" fill="#779879" opacity=".15"/>`;
  [0, 3, 6, 9, 12].forEach(v => { s += `<line class="grid-line" x1="${L}" x2="${width - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${v} h</text>`; });
  s += `<text x="${width - R - 4}" y="${y(9) + 11}" text-anchor="end" style="font-size:9px">ideal 7–9 h</text>`;
  const pts = [];
  days.forEach((d, i) => {
    const cx = L + slot * i + slot / 2, r = byDate[d], naps = napsBy[d] || [];
    const nightH = r ? r.dur / 60 : 0, napH = naps.reduce((a, p) => a + p.dur, 0) / 60;
    if (r) {
      if (type !== 'lines') s += `<rect x="${cx - bw / 2}" y="${y(nightH)}" width="${bw}" height="${y(0) - y(nightH)}" rx="4" fill="${QUALITY[r.quality].color}" opacity="${type === 'both' ? .4 : 1}"><title>${esc(tip(r))}</title></rect>`;
      pts.push({ r, x: cx, y: y(nightH) });
    } else if (!napH) s += `<circle cx="${cx}" cy="${y(0) - 3}" r="2" fill="#b9a1bd" opacity=".7"/>`;
    if (napH) {
      const tt = esc(naps.map(napTip).join('\n'));
      if (type === 'lines') s += `<circle cx="${cx}" cy="${y(nightH + napH)}" r="4" fill="none" stroke="${NAP_COLOR}" stroke-width="2"><title>${tt}</title></circle>`;
      else s += `<rect x="${cx - bw / 2}" y="${y(nightH + napH)}" width="${bw}" height="${Math.max(2, y(nightH) - y(nightH + napH))}" rx="3" fill="${NAP_COLOR}" opacity=".6"><title>${tt}</title></rect>`;
    }
    if (week && r) s += `<text x="${cx}" y="${y(nightH + napH) - (type === 'bars' ? 4 : 9)}" text-anchor="middle" class="hs-strong">${fmtH(r.dur)}</text>`;
    s += xLabels(days, i, slot, week, today, cx, H - B);
  });
  if (type !== 'bars') {
    if (pts.length > 1) s += `<polyline points="${pts.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="${NAP_COLOR}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    pts.forEach(p => { s += `<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="${QUALITY[p.r.quality].color}" stroke="#fbf6eb" stroke-width="1.5"><title>${esc(tip(p.r))}</title></circle>`; });
  }
  return s + '</svg>';
}

export function windowChart(days, byDate, napsBy, width, today, week) {
  const H = 300, L = 40, R = 10, T = 14, B = week ? 42 : 30, RANGE = 1440;
  const iw = width - L - R, ih = H - T - B, n = days.length, slot = iw / n, bw = Math.min(26, slot * 0.6);
  const y = t => T + ih * (Math.min(Math.max(t, 0), RANGE) / RANGE);
  let s = `<svg class="hs-svg" width="${width}" height="${H}" viewBox="0 0 ${width} ${H}" role="img" aria-label="Ventana de sueño por día">`;
  s += `<rect x="${L}" y="${y(180)}" width="${iw}" height="${y(390) - y(180)}" fill="#779879" opacity=".15"/>`;
  s += `<text x="${width - R - 4}" y="${y(180) + 11}" text-anchor="end" style="font-size:9px">ideal para dormirte</text>`;
  [0, 180, 360, 540, 720, 900, 1080, 1260, 1440].forEach(v => { s += `<line class="grid-line" x1="${L}" x2="${width - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${clock(v)}</text>`; });
  days.forEach((d, i) => {
    const cx = L + slot * i + slot / 2, r = byDate[d];
    if (r) {
      const col = QUALITY[r.quality].color, tt = esc(tip(r));
      const top = y(r.blocks[0].a), bottom = y(r.blocks[r.blocks.length - 1].b);
      if (r.hasSegs && r.blocks.length > 1) s += `<rect x="${cx - bw / 2}" y="${top}" width="${bw}" height="${Math.max(2, bottom - top)}" rx="5" fill="none" stroke="${col}" stroke-width="1" stroke-dasharray="2 3" opacity=".6"><title>${tt}</title></rect>`;
      r.blocks.forEach(b => { const y1 = y(b.a), y2 = y(b.b); s += `<rect x="${cx - bw / 2}" y="${y1}" width="${bw}" height="${Math.max(2, y2 - y1)}" rx="5" fill="${col}" opacity=".9"><title>${tt}</title></rect>`; });
      if (week) s += `<text x="${cx}" y="${top - 4}" text-anchor="middle" style="font-size:9px">${clock(r.blocks[0].a)}</text><text x="${cx}" y="${bottom + 11}" text-anchor="middle" style="font-size:9px">${clock(r.blocks[r.blocks.length - 1].b)}</text>`;
    }
    (napsBy[d] || []).forEach(p => {
      const a = (p.startMin - BASE + 1440) % 1440, y1 = y(a), y2 = y(a + p.dur);
      s += `<rect x="${cx - bw / 2}" y="${y1}" width="${bw}" height="${Math.max(3, y2 - y1)}" rx="4" fill="${NAP_COLOR}" opacity=".75"><title>${esc(napTip(p))}</title></rect>`;
    });
    s += xLabels(days, i, slot, week, today, cx, H - B);
  });
  return s + '</svg>';
}

/* =====================================================
   MÓDULO DE INTERFAZ
   ===================================================== */
export function initHealth({ supabase, getUserId, toast }) {
  let root = null, modal = null, loaded = false, loading = false;
  let sleepLogs = [], segRows = [], meds = [], medLogs = [], logKeys = new Set();
  let tab = 'sleep', sleepMode = 'week', chartType = 'bars', sleepAnchor = todayStr();
  let medMonth = todayStr().slice(0, 7), medSel = todayStr();
  let form = null; // { kind, rec }

  const $ = s => root.querySelector(s);
  const rebuildKeys = () => { logKeys = new Set(medLogs.map(l => `${l.medication_id}|${l.log_date}`)); };
  const nights = () => {
    const by = {}; segRows.filter(r => r.kind === 'sleep').forEach(r => (by[r.log_id] || (by[r.log_id] = [])).push(r));
    return sleepLogs.map(l => enrichNight(l, by[l.id]));
  };
  const naps = () => segRows.filter(r => r.kind === 'nap').map(enrichNap).sort((a, b) => (b.sleep_date + b.start).localeCompare(a.sleep_date + a.start));
  const clockFromBed = (bed, off) => { const m = (toMin(bed) + off) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
  const qpill = q => `<span class="pill hs-q" style="--c:${QUALITY[q].color}">${QUALITY[q].label}</span>`;

  /* ----- estructura ----- */
  function mount() {
    root = document.getElementById('healthApp');
    root.innerHTML = `
      <div class="section-head"><div><h2>El rincón del bienestar</h2><p>Tu descanso y tu medicación, con cariño.</p></div><div class="hs-headbtns"><button class="btn" id="hsNapBtn" type="button">☀ Siesta</button><button class="btn primary" id="hsMainBtn" type="button">＋ Registrar noche</button></div></div>
      <div class="tabs hs-tabs"><button class="active" data-hs-tab="sleep" type="button">☾ Sueño</button><button data-hs-tab="meds" type="button">✚ Medicación</button></div>

      <div id="hsSleep"><div class="grid">
        <article class="card span-4"><h3>Última noche</h3><div id="hsLast"></div></article>
        <article class="card span-4"><h3>Media del periodo</h3><div id="hsAvg"></div></article>
        <article class="card span-4"><h3>Tus horas habituales</h3><div id="hsHabit"></div></article>
        <article class="card span-12">
          <div class="row"><div class="tabs"><button class="active" data-hs-mode="week" type="button">Semana</button><button data-hs-mode="month" type="button">Mes</button></div><div class="row"><button class="btn small" data-hs-nav="-1" type="button">‹</button><strong class="hand" id="hsLabel"></strong><button class="btn small" data-hs-nav="1" type="button">›</button></div></div>
          <div class="row" style="margin-top:14px"><h3 style="margin:0">Sueño real</h3><div class="tabs"><button class="active" data-hs-chart="bars" type="button">Barras</button><button data-hs-chart="lines" type="button">Líneas</button><button data-hs-chart="both" type="button">Ambas</button></div></div>
          <div style="height:8px"></div>
          <div class="hs-chart" id="hsChartDur"></div>
          <div class="hs-legend"><span><i style="background:#779879"></i>Bien</span><span><i style="background:#d3a84f"></i>Regular</span><span><i style="background:#b85c57"></i>Mal</span><span><i style="background:${NAP_COLOR}"></i>Siestas</span><span><i style="background:#b9a1bd"></i>Sin registro</span></div>
        </article>
        <article class="card span-12"><h3>Ventana de sueño</h3><p class="tiny" style="margin-top:-4px">Cada columna es un día (de las 18:00 a las 18:00). Las barras sólidas son el sueño real, los huecos son despertares, el contorno punteado es el tiempo en cama y en morado van las siestas. La franja verde es la hora ideal para dormirse.</p><div class="hs-chart" id="hsChartWin"></div></article>
        <article class="card span-12"><h3>Tu perfil de sueño</h3><div id="hsProfile"></div></article>
        <article class="card span-12"><h3>Qué influye en tu sueño</h3><div id="hsInsights"></div></article>
        <article class="card span-12"><h3>Consejos para descansar mejor</h3><div id="hsTips"></div>
          <details class="hs-habits"><summary>Hábitos que ayudan a dormir</summary><div class="stack" style="margin-top:8px"><div class="item-sub">✧ Hora de levantarte fija, también en fin de semana.</div><div class="item-sub">✧ Cafeína solo por la mañana y alcohol lejos de la hora de dormir.</div><div class="item-sub">✧ Cama solo para dormir; si no te duermes, levántate y haz algo tranquilo con poca luz.</div><div class="item-sub">✧ Siestas de 10–20 min y antes de las 15:00.</div><div class="item-sub">✧ Luz natural por la mañana y poca luz intensa por la noche.</div></div></details>
          <p class="tiny" style="margin-top:12px">Orientación general basada en tus propios registros y en la literatura citada abajo; no es un diagnóstico. Si el cansancio o los despertares persisten, consúltalo con un profesional sanitario.</p>
        </article>
        <article class="card span-12"><div class="row"><h3>Registros recientes</h3></div><div id="hsRecent"></div></article>
        <article class="card span-12"><h3>Base científica</h3>
          <p class="tiny" style="margin-top:-4px">Todo lo que la app evalúa se apoya en estas reglas y referencias. Los datos que registras son tuyos y sirven para estudiar tu propio sueño.</p>
          <details class="hs-habits"><summary>Cómo se puntúa cada noche y cada siesta</summary><div class="stack" style="margin-top:8px">${CRITERIA.map(c => `<div class="hs-know"><strong>${esc(c.name)}</strong><div>${esc(c.rule)}</div><div class="tiny">${esc(c.note)}${c.refs.length ? ` <em>Base: ${esc(refText(c.refs))}.</em>` : ''}</div></div>`).join('')}</div></details>
          <details class="hs-habits"><summary>Hábitos e incidencias, y qué dice la evidencia</summary><div class="stack" style="margin-top:8px">${HABITS.map(h => `<div class="hs-know"><strong>${h.pol === 'good' ? '✓' : h.pol === 'bad' ? '⚠' : '•'} ${esc(h.label)}</strong><div>${esc(h.text)}</div>${h.fix ? `<div class="tiny">Qué hacer: ${esc(h.fix)}</div>` : ''}<div class="tiny">Tipo de evidencia: ${esc(h.ev)}${h.refs.length ? `. Base: ${esc(refText(h.refs))}` : ''}.</div></div>`).join('')}</div></details>
          <details class="hs-habits"><summary>Referencias</summary><ol class="hs-refs">${Object.values(REFS).map(r => `<li>${esc(r.full)}</li>`).join('')}</ol></details>
        </article>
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
    modal.addEventListener('click', e => {
      if (e.target === modal || e.target.closest('[data-hs-close]')) { closeModal(); return; }
      if (e.target.closest('[data-hs-seg-add]')) { addSegRow(); updatePreview(); return; }
      const del = e.target.closest('[data-hs-seg-del]'); if (del) { del.closest('.hs-segrow').remove(); updatePreview(); }
    });
    modal.addEventListener('input', () => updatePreview());
    modal.querySelector('#hsForm').addEventListener('submit', onSubmit);
    root.addEventListener('click', onClick);
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (root && root.offsetParent && tab === 'sleep') renderCharts(); }, 150); });
  }

  /* ----- carga ----- */
  async function load() {
    if (loading) return; loading = true;
    try {
      const [s, g, m, l] = await Promise.all([fetchAll(supabase, 'health_sleep_logs', 'sleep_date'), fetchAll(supabase, 'health_sleep_segments', 'sleep_date'), fetchAll(supabase, 'medications', 'created_at'), fetchAll(supabase, 'medication_logs', 'log_date')]);
      sleepLogs = s; segRows = g; meds = m; medLogs = l; rebuildKeys(); loaded = true;
    } catch (err) { console.error(err); toast('No se pudo cargar Salud: ' + err.message + ' (¿has ejecutado salud.sql y salud_v2.sql?)'); }
    loading = false;
  }
  async function onOpen() { if (!root) mount(); if (!loaded) await load(); renderAll(); }
  function reset() { sleepLogs = []; segRows = []; meds = []; medLogs = []; logKeys = new Set(); loaded = false; if (root) renderAll(); }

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
  const napsByCol = list => { const by = {}; list.forEach(p => { const c = napCol(p); (by[c] || (by[c] = [])).push(p); }); return by; };

  function renderSleep() {
    const list = nights(), napList = naps(), today = todayStr();
    const days = periodDays(), byDate = {}; list.forEach(r => { byDate[r.sleep_date] = r; });
    const napBy = napsByCol(napList);
    $('#hsLabel').textContent = sleepMode === 'week'
      ? `${parseD(days[0]).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} – ${parseD(days[6]).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}`
      : parseD(sleepAnchor).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });

    const last = list[0];
    if (last) {
      const dayNaps = napList.filter(p => p.sleep_date === last.sleep_date);
      const lines = [`En cama ${last.bed} → ${last.wake} · eficiencia ${pct(last.se)}`];
      if (last.hasSegs && last.awakenings) lines.push(`${last.awakenings} ${last.awakenings === 1 ? 'despertar' : 'despertares'} · ${fmtDur(last.waso)} despierto`);
      if (dayNaps.length) lines.push(`Siestas: ${dayNaps.map(p => `${p.start} (${fmtDur(p.dur)})`).join(', ')}`);
      $('#hsLast').innerHTML = `<div class="stat">${fmtDur(last.dur)}</div><div class="row" style="justify-content:flex-start;margin:4px 0">${qpill(last.quality)}</div><p class="tiny" style="margin:6px 0 0">${fmtShort(last.sleep_date)}</p>${lines.map(x => `<p class="tiny" style="margin:4px 0 0">${esc(x)}</p>`).join('')}<p class="tiny" style="margin:4px 0 0">${esc(last.reasons.join(' · '))}</p>`;
    } else $('#hsLast').innerHTML = '<div class="empty">Aún no hay registros. Pulsa «＋ Registrar noche».</div>';

    const inP = days.map(d => byDate[d]).filter(Boolean);
    if (inP.length) {
      const c = { good: 0, regular: 0, bad: 0 }; inP.forEach(r => c[r.quality]++);
      const napMin = days.reduce((s, d) => s + (napBy[d] || []).reduce((a, p) => a + p.dur, 0), 0);
      $('#hsAvg').innerHTML = `<div class="stat">${fmtDur(mean(inP.map(r => r.dur)))}</div><p class="tiny" style="margin:6px 0 0">${inP.length} ${inP.length === 1 ? 'noche registrada' : 'noches registradas'} · eficiencia media ${pct(mean(inP.map(r => r.se)))}</p><p class="tiny" style="margin:4px 0 0">Bien ${c.good} · Regular ${c.regular} · Mal ${c.bad}${napMin ? ` · siestas ${fmtDur(napMin)}` : ''}</p>`;
    } else $('#hsAvg').innerHTML = '<div class="empty">Sin registros en este periodo.</div>';

    const win30 = d => d > addDays(today, -30) && d <= today;
    const a = analyzeSleep(list.filter(r => win30(r.sleep_date)), today, napList.filter(p => win30(p.sleep_date)));
    $('#hsHabit').innerHTML = a.n >= 3
      ? `<div class="row"><span class="muted">Te duermes</span><strong>${clock(a.avgBed)}</strong></div><div class="row"><span class="muted">Te despiertas</span><strong>${clock(a.avgWake)}</strong></div><p class="tiny" style="margin:8px 0 0">Media de los últimos 30 días (${a.n} noches).</p>`
      : '<div class="empty">Con 3 noches registradas verás tus horas medias.</div>';

    renderCharts();
    renderProfile(a);
    renderInsights(list, napList, today);
    $('#hsTips').innerHTML = a.n >= 3
      ? `<div class="stack">${buildTips(a).map(t => `<div class="item"><span class="hs-tip-ico">${t.icon}</span><div class="item-main"><div class="item-title">${esc(t.title)}</div><div class="item-sub">${esc(t.text)}</div>${t.refs.length ? `<div class="tiny hs-base">Base: ${esc(refText(t.refs))}</div>` : ''}</div></div>`).join('')}</div>`
      : '<div class="empty">Registra al menos 3 noches y te daré consejos a medida.</div>';
    renderRecent(list, napList);
  }
  function renderCharts() {
    const days = periodDays(), byDate = {}; nights().forEach(r => { byDate[r.sleep_date] = r; });
    const napBy = napsByCol(naps()), week = sleepMode === 'week', today = todayStr();
    ['#hsChartDur', '#hsChartWin'].forEach(sel => {
      const host = $(sel); const base = Math.max(host.clientWidth || 340, 300);
      const w = week ? base : Math.max(base, days.length * 17 + 50);
      host.innerHTML = sel === '#hsChartDur' ? durationChart(days, byDate, napBy, w, today, week, chartType) : windowChart(days, byDate, napBy, w, today, week);
    });
  }
  function renderProfile(a) {
    const host = $('#hsProfile');
    if (a.n < 3) { host.innerHTML = '<div class="empty">Necesito al menos 3 noches registradas para empezar a conocer tu perfil.</div>'; return; }
    const dl = a.avgDur < 360 ? 'déficit de sueño' : a.avgDur < 420 ? 'sueño algo corto' : a.avgDur <= 570 ? 'sueño suficiente' : 'sueño largo';
    const regV = a.sri ? a.sri.sri : null;
    const rl = regV !== null ? (regV >= 87 ? 'horario regular' : regV >= 72 ? 'horario moderadamente irregular' : 'horario irregular') : (Math.max(a.sdBed, a.sdWake) <= 30 ? 'horario muy regular' : Math.max(a.sdBed, a.sdWake) <= 60 ? 'horario bastante regular' : 'horario irregular');
    const cl = a.avgSE >= 0.85 && a.avgWaso <= 20 ? 'sueño continuo' : a.avgSE >= 0.75 ? 'sueño algo interrumpido' : 'sueño fragmentado';
    let html = '';
    if (a.chrono) {
      html += `<div class="row" style="justify-content:flex-start;gap:12px"><div class="stat">${a.chrono.emoji} ${a.chrono.name}</div></div>`;
      html += `<div class="hs-pills"><span class="pill">${dl}</span><span class="pill">${cl}</span><span class="pill">${rl}</span><span class="pill">punto medio del sueño ${clock(a.msfsc)}</span></div>`;
      html += `<p>${a.chrono.text}</p><p>${a.chrono.light}</p>`;
      if (a.chronoApprox) html += '<p class="tiny">Estimación aproximada: con registros de días laborables y de fin de semana afino mejor tu ritmo.</p>';
    } else {
      html += `<div class="hs-pills"><span class="pill">${dl}</span><span class="pill">${cl}</span><span class="pill">${rl}</span></div><p class="tiny">Con 7 noches o más (mejor si incluyen fin de semana) podré indicarte tu perfil circadiano.</p>`;
    }
    const m = (label, v) => `<div class="hs-metric"><span class="tiny">${label}</span><strong>${v}</strong></div>`;
    html += `<div class="hs-metrics">${m('Sueño real medio', fmtDur(a.avgDur))}${m('Eficiencia media', pct(a.avgSE))}${m('Despertares por noche', a.avgAwak.toFixed(1).replace('.', ','))}${m('Despierto tras dormirte', fmtDur(a.avgWaso))}${m('Tiempo en dormirte', fmtDur(a.avgSol))}${m('Te duermes (±)', `${clock(a.avgBed)} ±${Math.round(a.sdBed)} min`)}${m('Te despiertas (±)', `${clock(a.avgWake)} ±${Math.round(a.sdWake)} min`)}${m('Regularidad (SRI)', a.sri ? `${Math.round(a.sri.sri)} / 100` : '—')}${m('Jet lag social', a.sjl !== undefined ? fmtDur(a.sjl) : '—')}${m('Deuda 7 días', a.debt ? fmtDur(a.debt) : 'Sin deuda')}${m('Total en 24 h (con siestas)', fmtDur(a.total24))}${m('Noches «Bien»', `${a.counts.good} de ${a.n}`)}</div>`;
    if (a.naps) html += `<p class="tiny" style="margin-top:12px">Siestas: ${a.naps.n} en 30 días, de ${fmtDur(a.naps.avg)} de media; ${pct(a.naps.ideal)} en la franja ideal.</p>`;
    if (!a.anySegs) html += '<p class="tiny" style="margin-top:8px">Aún no has anotado tramos de sueño real: la eficiencia y los despertares se calculan suponiendo que dormiste de un tirón. Añade tus tramos para afinar el análisis.</p>';
    host.innerHTML = html;
  }
  function renderInsights(list, napList, today) {
    const host = $('#hsInsights');
    const l30 = list.filter(r => r.sleep_date > addDays(today, -30) && r.sleep_date <= today);
    const l60 = list.filter(r => r.sleep_date > addDays(today, -60) && r.sleep_date <= today);
    const used = {}; l30.forEach(r => r.tags.forEach(k => { used[k] = (used[k] || 0) + 1; }));
    const lateNaps = napList.filter(p => p.sleep_date > addDays(today, -30) && (p.dur > 30 || p.startMin > 15 * 60)).length;
    let html = '';
    const ins = habitInsights(l60);
    if (ins.length) {
      html += '<div class="stack">' + ins.map(i => `<div class="item"><span class="hs-tip-ico">${i.habit.pol === 'good' ? '✓' : i.habit.pol === 'bad' ? '⚠' : '•'}</span><div class="item-main"><div class="item-title">${esc(i.habit.label)}</div><div class="item-sub">En ${i.nWith} noches con esto dormiste de media ${fmtDur(i.a.tst)} reales con ${pct(i.a.se)} de eficiencia; en las otras ${i.nWithout}, ${fmtDur(i.b.tst)} y ${pct(i.b.se)}.</div></div></div>`).join('') + '</div>';
      html += '<p class="tiny" style="margin-top:8px">Es una asociación observada en tus datos (pocas noches); no demuestra que sea la causa.</p>';
    }
    const keys = Object.keys(used).filter(k => HABIT_BY_KEY[k]);
    if (keys.length || lateNaps) {
      const rows = keys.map(k => HABIT_BY_KEY[k]);
      if (lateNaps && !keys.includes('siesta_tarde')) rows.push(HABIT_BY_KEY.siesta_tarde);
      html += `<h4 class="hs-sub">Lo que dice la ciencia sobre lo que has registrado</h4><div class="stack">` + rows.map(h => `<div class="item"><span class="hs-tip-ico">${h.pol === 'good' ? '✓' : h.pol === 'bad' ? '⚠' : '•'}</span><div class="item-main"><div class="item-title">${esc(h.label)}${used[h.key] ? ` <span class="pill">${used[h.key]} ${used[h.key] === 1 ? 'noche' : 'noches'}</span>` : ''}</div><div class="item-sub">${esc(h.text)}${h.fix ? ' ' + esc(h.fix) : ''}</div><div class="tiny hs-base">Evidencia: ${esc(h.ev)}${h.refs.length ? ` · Base: ${esc(refText(h.refs))}` : ''}</div></div></div>`).join('') + '</div>';
    }
    host.innerHTML = html || '<div class="empty">Marca hábitos e incidencias al registrar cada noche y aquí verás qué se asocia con tus mejores y peores noches.</div>';
  }
  function renderRecent(list, napList) {
    const items = [];
    list.slice(0, 21).forEach(r => {
      const segTxt = r.hasSegs ? r.off.map(x => `${clockFromBed(r.bed, x.a)}–${clockFromBed(r.bed, x.b)}`).join(' · ') : '';
      const tags = r.tags.filter(k => HABIT_BY_KEY[k]).map(k => `<span class="pill">${esc(HABIT_BY_KEY[k].label)}</span>`).join(' ');
      items.push({ k: r.sleep_date + '1', html: `<div class="item"><span class="dot ${QUALITY[r.quality].dot}"></span><div class="item-main"><div class="item-title">${fmtDur(r.dur)} ${qpill(r.quality)}</div><div class="item-sub">${fmtShort(r.sleep_date)} · en cama ${r.bed} → ${r.wake}${r.hasSegs ? ` · eficiencia ${pct(r.se)}${r.awakenings ? ` · ${r.awakenings} ${r.awakenings === 1 ? 'despertar' : 'despertares'}` : ''}` : ''}</div>${segTxt ? `<div class="item-sub">Tramos: ${segTxt}</div>` : ''}${tags ? `<div class="hs-pills">${tags}</div>` : ''}${r.notes ? `<div class="item-sub">${esc(r.notes)}</div>` : ''}</div><button class="btn small" data-hs-edit-sleep="${r.id}" type="button">Editar</button><button class="btn small danger" data-hs-del-sleep="${r.id}" type="button">×</button></div>` });
    });
    napList.slice(0, 14).forEach(p => {
      items.push({ k: p.sleep_date + '0' + p.start, html: `<div class="item"><span class="dot ${QUALITY[p.quality].dot}"></span><div class="item-main"><div class="item-title">☀ Siesta de ${fmtDur(p.dur)} ${qpill(p.quality)}</div><div class="item-sub">${fmtShort(p.sleep_date)} · ${p.start} → ${p.end}</div>${p.notes && p.notes.length ? `<div class="item-sub">${esc(p.notes.join(' · '))}</div>` : ''}</div><button class="btn small" data-hs-edit-nap="${p.id}" type="button">Editar</button><button class="btn small danger" data-hs-del-nap="${p.id}" type="button">×</button></div>` });
    });
    items.sort((a, b) => b.k.localeCompare(a.k));
    $('#hsRecent').innerHTML = items.length ? items.slice(0, 24).map(i => i.html).join('') : '<div class="empty">No hay registros todavía.</div>';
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
  function streak() {
    const today = todayStr(); let d = dayStatus(today) === 'green' ? today : addDays(today, -1), n = 0;
    const minStart = meds.length ? meds.reduce((m, x) => (x.start_date < m ? x.start_date : m), meds[0].start_date) : today;
    for (let i = 0; i < 400 && d >= minStart; i++, d = addDays(d, -1)) {
      const st = dayStatus(d);
      if (st === 'green') n++; else if (st !== 'none') break;
    }
    return n;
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

  function renderAll() {
    $('#hsMainBtn').textContent = tab === 'sleep' ? '＋ Registrar noche' : '＋ Medicación';
    $('#hsNapBtn').classList.toggle('hidden', tab !== 'sleep');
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
      if (t.id === 'hsNapBtn') { openNapForm(); return; }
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
        if (!confirm('¿Eliminar esta noche y sus tramos de sueño?')) return;
        const { error } = await supabase.from('health_sleep_logs').delete().eq('id', ds.hsDelSleep); if (error) throw error;
        sleepLogs = sleepLogs.filter(x => x.id !== ds.hsDelSleep); segRows = segRows.filter(x => x.log_id !== ds.hsDelSleep); renderSleep(); toast('Registro eliminado'); return;
      }
      if (ds.hsEditNap) { const r = segRows.find(x => x.id === ds.hsEditNap); if (r) openNapForm(r); return; }
      if (ds.hsDelNap) {
        if (!confirm('¿Eliminar esta siesta?')) return;
        const { error } = await supabase.from('health_sleep_segments').delete().eq('id', ds.hsDelNap); if (error) throw error;
        segRows = segRows.filter(x => x.id !== ds.hsDelNap); renderSleep(); toast('Siesta eliminada'); return;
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
    const ex = medLogs.find(l => l.medication_id === id && l.log_date === medSel);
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
  const segRowHtml = (s = '', e = '') => `<div class="hs-segrow"><input type="time" data-seg="start" value="${esc(s)}" aria-label="Me dormí a las"><span class="tiny">→</span><input type="time" data-seg="end" value="${esc(e)}" aria-label="Me desperté a las"><button type="button" class="btn small danger" data-hs-seg-del aria-label="Quitar tramo">×</button></div>`;
  function addSegRow(s, e) { modal.querySelector('#hsSegs').insertAdjacentHTML('beforeend', segRowHtml(s, e)); }
  function readNightForm() {
    const rows = [...modal.querySelectorAll('.hs-segrow')].map(r => ({ start: r.querySelector('[data-seg=start]').value, end: r.querySelector('[data-seg=end]').value }));
    const segs = []; let partial = false;
    rows.forEach(r => { if (r.start && r.end) segs.push(r); else if (r.start || r.end) partial = true; });
    return { segs, partial };
  }
  function updatePreview() {
    const box = modal.querySelector('#hsPreview'); if (!box || !form) return;
    const f = modal.querySelector('#hsForm');
    if (form.kind === 'sleep') {
      const b = f.bedtime.value, w = f.wake_time.value;
      if (!b || !w || b === w) { box.textContent = 'Indica a qué hora te acostaste y a qué hora te levantaste definitivamente.'; return; }
      const { segs, partial } = readNightForm();
      if (partial) { box.textContent = 'Completa el inicio y el fin de cada tramo (o quita la fila).'; return; }
      if (segs.length) { const n = normSegs(b, w, segs); if (n.error) { box.innerHTML = `<span class="hs-err">${esc(n.error)}</span>`; return; } }
      const ev = evalNight(b, w, segs);
      box.innerHTML = `<strong>${fmtDur(ev.tst)} de sueño real</strong> · en cama ${fmtDur(ev.tib)} · eficiencia ${pct(ev.se)} ${qpill(ev.quality)}<br><span class="tiny">${esc(ev.reasons.join(' · '))}</span>`;
    } else if (form.kind === 'nap') {
      const s = f.start_time.value, e = f.end_time.value;
      if (!s || !e) { box.textContent = 'Indica cuándo empezaste y cuándo terminaste la siesta.'; return; }
      const ev = evalNap(s, e);
      if (ev.error) { box.innerHTML = `<span class="hs-err">${esc(ev.error)}</span>`; return; }
      box.innerHTML = `<strong>${fmtDur(ev.dur)}</strong> ${qpill(ev.quality)}<br><span class="tiny">${esc(ev.notes.join(' · '))}</span>`;
    }
  }
  function openSleepForm(rec = null) {
    const list = nights(), prev = list[0];
    const cur = rec ? list.find(x => x.id === rec.id) : null;
    const v = rec ? { d: rec.sleep_date, b: hhmm(rec.bedtime), w: hhmm(rec.wake_time), n: rec.notes || '', tags: rec.tags || [] } : { d: todayStr(), b: prev?.bed || '', w: prev?.wake || '', n: '', tags: [] };
    form = { kind: 'sleep', rec };
    modal.querySelector('#hsModalTitle').textContent = rec ? 'Editar noche' : 'Registrar noche';
    const tagChips = pol => HABITS.filter(h => h.pol === pol && !h.auto).map(h => `<label class="hs-chip"><input type="checkbox" name="tags" value="${h.key}" ${v.tags.includes(h.key) ? 'checked' : ''}><span>${esc(h.label)}</span></label>`).join('');
    modal.querySelector('#hsFormFields').innerHTML = `<div class="formgrid">
      <div class="field wide"><label>Día en que te levantaste *</label><input type="date" name="sleep_date" value="${v.d}" max="${todayStr()}" required></div>
      <div class="field"><label>Me acosté a las *</label><input type="time" name="bedtime" value="${v.b}" required></div>
      <div class="field"><label>Me levanté (ya de día) a las *</label><input type="time" name="wake_time" value="${v.w}" required></div>
      <div class="field wide"><label>Tramos de sueño real</label><p class="tiny" style="margin:0 0 6px">Anota cada vez que te dormiste y a qué hora te despertaste. Los huecos entre tramos cuentan como despertares. Si dormiste de un tirón, deja la fila vacía. Las siestas se registran aparte con «☀ Siesta».</p><div id="hsSegs"></div><button type="button" class="btn small" data-hs-seg-add>＋ Añadir tramo</button></div>
      <div class="field wide"><div class="hs-preview" id="hsPreview"></div></div>
      <div class="field wide"><label>Hábitos e incidencias de este día</label><div class="hs-tagpicker">${tagChips('bad')}${tagChips('good')}${tagChips('neutral')}</div></div>
      <div class="field wide"><label>Notas</label><textarea name="notes" placeholder="Despertares, sueños, cómo te sentiste al levantarte…">${esc(v.n)}</textarea></div></div>`;
    const f = modal.querySelector('#hsForm');
    if (cur && cur.hasSegs) cur.off.forEach(x => addSegRow(clockFromBed(cur.bed, x.a), clockFromBed(cur.bed, x.b))); else addSegRow();
    f.sleep_date.onchange = () => {
      const ex = sleepLogs.find(x => x.sleep_date === f.sleep_date.value);
      if (ex && (!form.rec || form.rec.id !== ex.id)) {
        const e = nights().find(x => x.id === ex.id);
        f.bedtime.value = hhmm(ex.bedtime); f.wake_time.value = hhmm(ex.wake_time); f.notes.value = ex.notes || '';
        modal.querySelector('#hsSegs').innerHTML = ''; if (e && e.hasSegs) e.off.forEach(x => addSegRow(clockFromBed(e.bed, x.a), clockFromBed(e.bed, x.b))); else addSegRow();
        modal.querySelectorAll('input[name=tags]').forEach(c => { c.checked = (ex.tags || []).includes(c.value); });
        form.rec = ex; updatePreview();
      }
    };
    updatePreview(); modal.classList.add('open');
  }
  function openNapForm(rec = null) {
    const v = rec ? { d: rec.sleep_date, s: hhmm(rec.start_time), e: hhmm(rec.end_time) } : { d: todayStr(), s: '', e: '' };
    form = { kind: 'nap', rec };
    modal.querySelector('#hsModalTitle').textContent = rec ? 'Editar siesta' : 'Registrar siesta';
    modal.querySelector('#hsFormFields').innerHTML = `<div class="formgrid">
      <div class="field wide"><label>Día de la siesta *</label><input type="date" name="sleep_date" value="${v.d}" max="${todayStr()}" required></div>
      <div class="field"><label>Me dormí a las *</label><input type="time" name="start_time" value="${v.s}" required></div>
      <div class="field"><label>Me desperté a las *</label><input type="time" name="end_time" value="${v.e}" required></div>
      <div class="field wide"><div class="hs-preview" id="hsPreview"></div></div></div>`;
    updatePreview(); modal.classList.add('open');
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

  async function saveNight(f) {
    const fd = Object.fromEntries(new FormData(f).entries());
    const tags = new FormData(f).getAll('tags');
    if (fd.bedtime === fd.wake_time) { toast('La hora de acostarte y de levantarte no pueden ser iguales'); return; }
    const { segs, partial } = readNightForm();
    if (partial) { toast('Completa el inicio y el fin de cada tramo (o quita la fila)'); return; }
    if (segs.length) { const n = normSegs(fd.bedtime, fd.wake_time, segs); if (n.error) { toast(n.error); return; } }
    const ev = evalNight(fd.bedtime, fd.wake_time, segs);
    if (ev.tib > 1080) { toast('Revisa las horas: pasas más de 18 h en la cama'); return; }
    if (ev.tst < 1) { toast('El sueño real no puede ser 0 min'); return; }
    const row = { user_id: getUserId(), sleep_date: fd.sleep_date, bedtime: fd.bedtime, wake_time: fd.wake_time, duration_minutes: ev.tst, quality: ev.quality, notes: fd.notes || null, tags };
    let data, error;
    if (form.rec) ({ data, error } = await supabase.from('health_sleep_logs').update(row).eq('id', form.rec.id).select().single());
    else ({ data, error } = await supabase.from('health_sleep_logs').upsert(row, { onConflict: 'user_id,sleep_date' }).select().single());
    if (error) throw error;
    const del = await supabase.from('health_sleep_segments').delete().eq('log_id', data.id); if (del.error) throw del.error;
    let newSegs = [];
    if (segs.length) {
      const n = normSegs(fd.bedtime, fd.wake_time, segs);
      const rows = n.list.map(x => ({ user_id: getUserId(), log_id: data.id, kind: 'sleep', sleep_date: data.sleep_date, start_time: clockFromBed(fd.bedtime, x.a), end_time: clockFromBed(fd.bedtime, x.b), duration_minutes: x.b - x.a }));
      const ins = await supabase.from('health_sleep_segments').insert(rows).select(); if (ins.error) throw ins.error;
      newSegs = ins.data || [];
    }
    sleepLogs = sleepLogs.filter(x => x.id !== data.id && x.sleep_date !== data.sleep_date).concat(data).sort((a, b) => b.sleep_date.localeCompare(a.sleep_date));
    segRows = segRows.filter(x => x.log_id !== data.id).concat(newSegs);
    sleepAnchor = data.sleep_date; closeModal(); renderAll(); toast(`Noche guardada: ${QUALITY[ev.quality].label} ✧`);
  }
  async function saveNap(f) {
    const fd = Object.fromEntries(new FormData(f).entries());
    const ev = evalNap(fd.start_time, fd.end_time);
    if (ev.error) { toast(ev.error); return; }
    const row = { sleep_date: fd.sleep_date, start_time: fd.start_time, end_time: fd.end_time, duration_minutes: ev.dur };
    let data, error;
    if (form.rec) ({ data, error } = await supabase.from('health_sleep_segments').update(row).eq('id', form.rec.id).select().single());
    else ({ data, error } = await supabase.from('health_sleep_segments').insert({ ...row, user_id: getUserId(), kind: 'nap', log_id: null }).select().single());
    if (error) throw error;
    segRows = segRows.filter(x => x.id !== data.id).concat(data); sleepAnchor = data.sleep_date; closeModal(); renderAll(); toast(`Siesta guardada: ${QUALITY[ev.quality].label} ✧`);
  }
  async function saveMed(f) {
    const fd = Object.fromEntries(new FormData(f).entries());
    Object.keys(fd).forEach(k => { if (fd[k] === '') fd[k] = null; });
    if (fd.end_date && fd.end_date < fd.start_date) { toast('La fecha de fin no puede ser anterior a la de inicio'); return; }
    const row = { name: fd.name.trim(), dose: fd.dose, time_of_day: fd.time_of_day, start_date: fd.start_date, end_date: fd.end_date, notes: fd.notes };
    let data, error;
    if (form.rec) ({ data, error } = await supabase.from('medications').update(row).eq('id', form.rec.id).select().single());
    else ({ data, error } = await supabase.from('medications').insert({ ...row, user_id: getUserId() }).select().single());
    if (error) throw error;
    meds = meds.filter(x => x.id !== data.id).concat(data); closeModal(); renderAll(); toast('Medicación guardada ✧');
  }
  async function onSubmit(e) {
    e.preventDefault();
    const f = e.target;
    try {
      if (form.kind === 'sleep') await saveNight(f);
      else if (form.kind === 'nap') await saveNap(f);
      else await saveMed(f);
    } catch (err) { console.error(err); toast('No se pudo guardar: ' + err.message); }
  }

  return { onOpen, reset };
}
