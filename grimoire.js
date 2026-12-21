/* El Grimorio — módulo independiente para Mi Agenda / La Mansión de Juanma.
   Requiere el cliente Supabase ya autenticado. No utiliza service_role ni la API Edge. */
import { TAROT_CARDS } from './tarot.js';
import { suggestDiaryCards } from './tarot-diary-keywords.js';

export function initGrimoire({ supabase, getUserId, toast = () => {} }) {
  const root = document.getElementById('grimoireApp');
  if (!root) return { onOpen() {} };

  const state = {
    ready: false,
    diary: [], rituals: [], potions: [],
    section: 'home', diaryMode: 'calendar',
    diaryMonth: '', graphMonth: '',
    ritualFilter: 'all', ritualSort: 'newest',
    editing: null, searchTerm: '', selectedDiaryDate: ''
  };

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const pad = n => String(n).padStart(2, '0');
  const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}`;
  const parseDate = s => { const [y,m,d] = String(s).split('-').map(Number); return new Date(y,m-1,d,12); };
  const fmtDate = s => s ? parseDate(s).toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'}) : '';
  const fmtTime = s => s ? new Date(s).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}) : '';
  const diariesToday = () => {
    const now = new Date();
    const localParts = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now);
    const p = Object.fromEntries(localParts.map(x=>[x.type,x.value]));
    const base = new Date(Number(p.year),Number(p.month)-1,Number(p.day),12);
    if (Number(p.hour) < 4) base.setDate(base.getDate()-1);
    return isoDate(base);
  };
  // Inicializar las fechas después de declarar sus funciones auxiliares.
  state.selectedDiaryDate = diariesToday();
  state.diaryMonth = monthKey(parseDate(state.selectedDiaryDate));
  state.graphMonth = state.diaryMonth;
  const currentMadridDateTime = () => new Date().toISOString();
  const monthBounds = key => { const [y,m]=key.split('-').map(Number); return {start:`${key}-01`,end:isoDate(new Date(y,m,0,12)),year:y,month:m}; };
  const monthLabel = key => { const {year,month}=monthBounds(key); return new Date(year,month-1,1).toLocaleDateString('es-ES',{month:'long',year:'numeric'}); };
  const notify = msg => { toast(msg); };
  const userId = () => getUserId?.();
  const safeUrl = raw => { try { const u=new URL(String(raw||'').trim()); return ['http:','https:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };
  // ---- La carta de hoy en el diario ----
  // La carta se guarda por su nombre en español (p. ej. «Seis de Copas»),
  // que es lo que entiende la API y lo que Juanma lee en la base de datos.
  const tarotCardById = id => TAROT_CARDS.find(c => c.id === id) || null;
  const tarotCardByName = name => {
    const n = String(name || '').trim().toLocaleLowerCase('es');
    return n ? TAROT_CARDS.find(c => c.name.toLocaleLowerCase('es') === n) || null : null;
  };
  const tarotCardGroups = () => ([
    { label: 'Arcanos mayores', cards: TAROT_CARDS.filter(c => !c.suit) },
    { label: 'Bastos', cards: TAROT_CARDS.filter(c => c.suit === 'Bastos') },
    { label: 'Copas', cards: TAROT_CARDS.filter(c => c.suit === 'Copas') },
    { label: 'Espadas', cards: TAROT_CARDS.filter(c => c.suit === 'Espadas') },
    { label: 'Oros', cards: TAROT_CARDS.filter(c => c.suit === 'Oros') }
  ]);
  function tarotCardField(entry) {
    const selected = tarotCardByName(entry?.tarot_card);
    const options = tarotCardGroups().map(g => `<optgroup label="${esc(g.label)}">${g.cards.map(c => `<option value="${esc(c.id)}" ${selected && selected.id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
    return `<div class="grimoire-field grimoire-tarot-field"><label for="diaryTarotCard">La carta de hoy sería…</label><select id="diaryTarotCard" name="tarot_card"><option value="">— Sin carta —</option>${options}</select><p class="grimoire-tarot-meaning" id="diaryTarotMeaning">${selected ? esc(selected.meaning) : 'Elige una carta y aquí verás su significado en una línea.'}</p><button type="button" class="grimoire-btn grimoire-tarot-hint-btn" data-action="diary-tarot-hint">¿Una pista?</button><p class="grimoire-tarot-hint-note">Pista local, sin IA: unas ideas según tus palabras y tus niveles. No es una lectura.</p><div class="grimoire-tarot-hints" id="diaryTarotHints"></div></div>`;
  }
  function tarotCardDetail(entry) {
    if (!entry.tarot_card) return '';
    const card = tarotCardByName(entry.tarot_card);
    if (!card) return `<div class="grimoire-tarot-detail"><span class="grimoire-kicker">LA CARTA DE HOY</span><p><strong>${esc(entry.tarot_card)}</strong></p></div>`;
    return `<div class="grimoire-tarot-detail"><span class="grimoire-kicker">LA CARTA DE HOY</span><p><strong>${esc(card.name)}</strong> — ${esc(card.meaning)}</p></div>`;
  }
  function updateTarotMeaning() {
    const select = root.querySelector('#diaryTarotCard');
    const meaning = root.querySelector('#diaryTarotMeaning');
    if (!select || !meaning) return;
    const card = tarotCardById(select.value);
    meaning.textContent = card ? card.meaning : 'Elige una carta y aquí verás su significado en una línea.';
  }

  // ---- La luna (solo cálculo en el navegador; no toca la base de datos) ----
  // Ancla: luna llena del 24 de diciembre de 2026, 01:28 UTC (Cold Moon, superluna).
  const MOON_SYNODIC = 29.530588853;
  // Las lunaciones de este invierno duran unos 29,46 días (24 dic → 22 ene → 20 feb);
  // se usa ese valor solo para la lista de próximas lunas llenas, para que caigan en su día.
  const MOON_LUNATION = 29.46;
  const MOON_FULL_REF = Date.UTC(2026, 11, 24, 1, 28);
  const MOON_PHASES = [
    {max: 1.84, name: 'Luna nueva', tip: 'Momento de intenciones: escribe lo que quieres sembrar este ciclo.'},
    {max: 5.53, name: 'Luna creciente', tip: 'La luna crece: buen momento para rituales de crecimiento y para atraer lo que deseas.'},
    {max: 9.22, name: 'Cuarto creciente', tip: 'Impulso y decisiones: la tradición lo asocia a superar obstáculos y seguir adelante.'},
    {max: 12.91, name: 'Gibosa creciente', tip: 'Afina y pule: momento de perseverar y ajustar lo que estás construyendo.'},
    {max: 16.61, name: 'Luna llena', tip: 'Culminación y gratitud: la tradición lo asocia a cargar objetos, agradecer y celebrar lo conseguido.'},
    {max: 20.30, name: 'Gibosa menguante', tip: 'Empieza a soltar: agradece lo que el ciclo te ha dado y deja ir lo que sobra.'},
    {max: 23.99, name: 'Cuarto menguante', tip: 'Soltar y limpiar: momento de rituales de limpieza y de cortar con lo que pesa.'},
    {max: 27.68, name: 'Luna menguante', tip: 'Descanso y cierre: limpia, ordena y deja el libro listo para la luna nueva.'},
    {max: 29.54, name: 'Luna nueva', tip: 'Momento de intenciones: escribe lo que quieres sembrar este ciclo.'}
  ];
  function moonInfo(date = new Date()) {
    const days = (date.getTime() - MOON_FULL_REF) / 86400000;
    const age = ((days + MOON_SYNODIC / 2) % MOON_SYNODIC + MOON_SYNODIC) % MOON_SYNODIC;
    const illum = Math.round((1 - Math.cos(2 * Math.PI * age / MOON_SYNODIC)) / 2 * 100);
    const phase = MOON_PHASES.find(p => age < p.max) || MOON_PHASES[0];
    const fulls = [];
    let k = Math.floor((date.getTime() - MOON_FULL_REF) / 86400000 / MOON_LUNATION);
    while (fulls.length < 3) {
      const d = new Date(MOON_FULL_REF + k * MOON_LUNATION * 86400000);
      if (d > date) fulls.push(d);
      k++;
    }
    return { age, illum, ...phase, fulls };
  }
/* ---- Visor lunar 3D (esfera en canvas 2D) ----
   La esfera se dibuja en canvas: textura procedural de la luna llena
   (mares + cráteres con semilla fija, siempre la misma luna), máscara de
   fase con el terminador suavizado y sombreado esférico (luz del sol
   desde el lado iluminado + oscurecimiento del limbo). Todo se calcula
   en el navegador; no toca la base de datos. */

function moonMulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Región iluminada de la luna para una edad dada: arco del limbo por el
// lado iluminado + elipse del terminador. Reutiliza la misma geometría
// que el SVG estático anterior (moonSvg).
function moonLitPath(ctx, cx, cy, R, age, synodic) {
  const theta = 2 * Math.PI * age / synodic;
  const cos = Math.cos(theta);
  const rx = Math.max(R * Math.abs(cos), 0.001);
  const waxing = age < synodic / 2;
  const litSide = waxing ? 1 : -1;            // lado iluminado: +1 derecha, -1 izquierda
  const crescent = cos > 0;                    // menos del 50% iluminada
  const termSide = crescent ? litSide : -litSide; // por qué lado pasa el terminador
  ctx.beginPath();
  ctx.moveTo(cx, cy - R);
  ctx.arc(cx, cy, R, -Math.PI / 2, Math.PI / 2, litSide < 0);
  if (termSide > 0) ctx.ellipse(cx, cy, rx, R, 0, Math.PI / 2, -Math.PI / 2, true);
  else ctx.ellipse(cx, cy, rx, R, 0, Math.PI / 2, 3 * Math.PI / 2, false);
  ctx.closePath();
}

const MOON_TEXTURE_CACHE = new Map();
function moonTexture(size) {
  const cached = MOON_TEXTURE_CACHE.get(size);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const R = size / 2, cx = R, cy = R;
  // Base: gris claro uniforme (la luz direccional se añade después, en el
  // sombreado, para que valga igual en creciente y en menguante).
  let g = x.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
  g.addColorStop(0, '#f4f1e8');
  g.addColorStop(0.55, '#ddd9cb');
  g.addColorStop(0.85, '#b3afa1');
  g.addColorStop(1, '#8f8b7e');
  x.fillStyle = g;
  x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill();
  // Mares: manchas oscuras grandes y suaves (posiciones en fracción del lienzo).
  const maria = [
    [0.38, 0.40, 0.20], [0.62, 0.36, 0.15], [0.58, 0.62, 0.17],
    [0.38, 0.68, 0.12], [0.72, 0.56, 0.10], [0.30, 0.56, 0.09],
    [0.48, 0.30, 0.09], [0.66, 0.74, 0.08]
  ];
  for (const [fx, fy, fr] of maria) {
    const px = fx * size, py = fy * size, pr = fr * size;
    const mg = x.createRadialGradient(px, py, 0, px, py, pr);
    mg.addColorStop(0, 'rgba(96, 94, 86, 0.42)');
    mg.addColorStop(0.7, 'rgba(96, 94, 86, 0.20)');
    mg.addColorStop(1, 'rgba(96, 94, 86, 0)');
    x.fillStyle = mg;
    x.beginPath(); x.arc(px, py, pr, 0, Math.PI * 2); x.fill();
  }
  // Cráteres: semilla fija para que la luna sea siempre la misma.
  const rnd = moonMulberry32(20261216);
  for (let i = 0; i < 52; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * R * 0.86;
    const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
    const cr = (0.012 + rnd() * 0.038) * R;
    const cg = x.createRadialGradient(px, py, 0, px, py, cr);
    cg.addColorStop(0, 'rgba(74, 72, 64, 0.55)');
    cg.addColorStop(0.75, 'rgba(74, 72, 64, 0.18)');
    cg.addColorStop(1, 'rgba(74, 72, 64, 0)');
    x.fillStyle = cg;
    x.beginPath(); x.arc(px, py, cr, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(244, 241, 232, 0.35)';
    x.lineWidth = Math.max(1, cr * 0.14);
    x.beginPath(); x.arc(px, py, cr * 0.85, 0, Math.PI * 2); x.stroke();
  }
  // Grano fino.
  for (let i = 0; i < 500; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * R * 0.97;
    x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(40,38,34,0.06)';
    x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, rnd() * 1.3 + 0.4, 0, Math.PI * 2); x.fill();
  }
  MOON_TEXTURE_CACHE.set(size, c);
  return c;
}

// Dibuja la esfera lunar en un <canvas> para una edad (en días).
// El canvas se dimensiona a su ancho CSS por la densidad de píxeles.
function drawMoonSphere(canvas, age, synodic) {
  if (!canvas) return;
  const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
  const css = canvas.clientWidth || 300;
  const size = Math.round(css * dpr);
  if (canvas.width !== size || canvas.height !== size) { canvas.width = size; canvas.height = size; }
  const ctx = canvas.getContext('2d');
  const S = size, C = S / 2, R = S * 0.47;
  const waxing = age < synodic / 2;
  const litSide = waxing ? 1 : -1;
  ctx.clearRect(0, 0, S, S);
  // Halo dorado tenue detrás de la esfera.
  let glow = ctx.createRadialGradient(C, C, R * 0.7, C, C, R * 1.45);
  glow.addColorStop(0, 'rgba(185, 154, 98, 0.20)');
  glow.addColorStop(1, 'rgba(185, 154, 98, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(C, C, R * 1.45, 0, Math.PI * 2); ctx.fill();
  // Estrellitas alrededor de la esfera.
  const rnd = moonMulberry32(1612);
  ctx.fillStyle = '#e8dcc8';
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const d = R * (1.12 + rnd() * 0.42);
    const sx = C + Math.cos(a) * d, sy = C + Math.sin(a) * d;
    if (sx < 2 || sy < 2 || sx > S - 2 || sy > S - 2) continue;
    ctx.globalAlpha = 0.25 + rnd() * 0.6;
    ctx.beginPath(); ctx.arc(sx, sy, (0.6 + rnd() * 1.1) * dpr, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Disco oscuro (lado en sombra, con un poco de luz de la Tierra).
  const dark = ctx.createRadialGradient(C - R * 0.2, C - R * 0.25, R * 0.1, C, C, R);
  dark.addColorStop(0, '#241d33');
  dark.addColorStop(1, '#100d1a');
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.fill();
  // Textura tenue en el lado oscuro (earthshine).
  ctx.save();
  ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.clip();
  ctx.globalAlpha = 0.12;
  ctx.drawImage(moonTexture(S), 0, 0, S, S);
  ctx.restore();
  ctx.globalAlpha = 1;
  // Parte iluminada: textura recortada por la fase, con terminador suavizado.
  const lit = document.createElement('canvas');
  lit.width = lit.height = S;
  const lx = lit.getContext('2d');
  lx.drawImage(moonTexture(S), 0, 0, S, S);
  const mask = document.createElement('canvas');
  mask.width = mask.height = S;
  const mx = mask.getContext('2d');
  moonLitPath(mx, C, C, R, age, synodic);
  mx.fillStyle = '#fff';
  mx.fill();
  lx.globalCompositeOperation = 'destination-in';
  if ('filter' in lx) lx.filter = 'blur(' + Math.max(2, S * 0.008) + 'px)';
  lx.drawImage(mask, 0, 0);
  lx.filter = 'none';
  lx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lit, 0, 0);
  // Sombreado esférico: luz del sol solo sobre la parte iluminada.
  ctx.save();
  moonLitPath(ctx, C, C, R, age, synodic);
  ctx.clip();
  let sun = ctx.createRadialGradient(C + litSide * R * 0.55, C - R * 0.2, R * 0.1, C + litSide * R * 0.3, C, R * 1.15);
  sun.addColorStop(0, 'rgba(255, 250, 235, 0.20)');
  sun.addColorStop(0.6, 'rgba(255, 250, 235, 0.05)');
  sun.addColorStop(1, 'rgba(255, 250, 235, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
  // Oscurecimiento del limbo sobre todo el disco.
  ctx.save();
  ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.clip();
  let limb = ctx.createRadialGradient(C, C, R * 0.55, C, C, R);
  limb.addColorStop(0, 'rgba(8, 6, 16, 0)');
  limb.addColorStop(0.82, 'rgba(8, 6, 16, 0.10)');
  limb.addColorStop(1, 'rgba(8, 6, 16, 0.42)');
  ctx.fillStyle = limb;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();
  // Borde fino del disco.
  ctx.strokeStyle = 'rgba(232, 220, 200, 0.30)';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.beginPath(); ctx.arc(C, C, R, 0, Math.PI * 2); ctx.stroke();
}

  // ---- Visor lunar 3D ----
  // Fecha que muestra el visor: null = hoy, en vivo; si no, fecha a mediodía.
  let moonViewDate = null;
  function moonSelectedDate() { return moonViewDate || new Date(); }
  function moonIsToday(d) { const t = new Date(); return d.getFullYear() === t.getFullYear() && d.getMonth() === t.getMonth() && d.getDate() === t.getDate(); }
  function moonOffsetDays(d) { const t = new Date(); t.setHours(12, 0, 0, 0); return Math.max(-29, Math.min(29, Math.round((d.getTime() - t.getTime()) / 86400000))); }
  function renderMoon() {
    const d = moonSelectedDate();
    const m = moonInfo(d);
    const fulls = m.fulls.map(x => x.toLocaleDateString('es-ES', {day: 'numeric', month: 'long', year: 'numeric'})).join(' · ');
    return `<section class="grimoire-moon">
      <div class="grimoire-moon-stage"><canvas id="moonCanvas" class="grimoire-moon-canvas" width="440" height="440" role="img" aria-label="La luna en tres dimensiones"></canvas></div>
      <div class="grimoire-moon-info">
        <span class="grimoire-kicker" id="moonKicker">${moonIsToday(d) ? 'LA LUNA DE HOY' : 'LA LUNA DE ESE DÍA'}</span>
        <h3 id="moonTitle">${esc(m.name)} · ${m.illum}% iluminada</h3>
        <p id="moonDateLabel">${esc(d.toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}))}</p>
        <p id="moonTip">${esc(m.tip)}</p>
        <p class="grimoire-moon-fulls" id="moonFulls">Próximas lunas llenas: ${esc(fulls)}</p>
        <div class="grimoire-moon-controls">
          <label class="grimoire-moon-field">Ver otra fecha<input type="date" id="moonDate" value="${isoDate(d)}"></label>
          <label class="grimoire-moon-field">Desliza por los días<input type="range" id="moonDateSlider" min="-29" max="29" step="1" value="${moonOffsetDays(d)}" aria-label="Desliza por los días"></label>
          <button type="button" class="grimoire-btn${moonIsToday(d) ? '' : ' primary'}" data-action="moon-today" id="moonTodayBtn">☾ Volver a la luna de hoy</button>
        </div>
      </div>
    </section>`;
  }

  // Repinta la esfera y los datos del visor sin reconstruir la vista.
  function paintMoonViewer() {
    const canvas = root.querySelector('#moonCanvas');
    if (!canvas) return;
    const d = moonSelectedDate();
    const m = moonInfo(d);
    drawMoonSphere(canvas, m.age, MOON_SYNODIC);
    const setText = (id, txt) => { const el = root.querySelector('#' + id); if (el) el.textContent = txt; };
    setText('moonKicker', moonIsToday(d) ? 'LA LUNA DE HOY' : 'LA LUNA DE ESE DÍA');
    setText('moonTitle', `${m.name} · ${m.illum}% iluminada`);
    setText('moonDateLabel', d.toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}));
    setText('moonTip', m.tip);
    setText('moonFulls', 'Próximas lunas llenas: ' + m.fulls.map(x => x.toLocaleDateString('es-ES', {day: 'numeric', month: 'long', year: 'numeric'})).join(' · '));
    const dateInput = root.querySelector('#moonDate');
    if (dateInput) dateInput.value = isoDate(d);
    const slider = root.querySelector('#moonDateSlider');
    if (slider) slider.value = String(moonOffsetDays(d));
    const btn = root.querySelector('#moonTodayBtn');
    if (btn) btn.classList.toggle('primary', !moonIsToday(d));
  }
  function moonSetOffset(days) {
    const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + days);
    moonViewDate = t; paintMoonViewer();
  }
  function moonSetDate(iso) {
    if (!iso) return;
    const [y, mo, da] = iso.split('-').map(Number);
    if (!y || !mo || !da) return;
    moonViewDate = new Date(y, mo - 1, da, 12); paintMoonViewer();
  }
  function moonResetToday() { moonViewDate = null; paintMoonViewer(); }

  async function loadAll() {
    if (!userId()) return;
    root.innerHTML = `<div class="grimoire-loading"><span>✧</span><p>Abriendo las páginas del Grimorio…</p></div>`;
    try {
      const [d,r,p] = await Promise.all([
        supabase.from('grimoire_diary').select('*').order('diary_date',{ascending:false}),
        supabase.from('grimoire_rituals').select('*').order('created_at',{ascending:false}),
        supabase.from('grimoire_potions').select('*').order('created_at',{ascending:false})
      ]);
      const err = d.error || r.error || p.error;
      if (err) throw err;
      state.diary=d.data||[]; state.rituals=r.data||[]; state.potions=p.data||[];
      state.ready=true;
      render();
    } catch (error) {
      console.error('Grimorio: error al cargar',error);
      root.innerHTML = `<div class="grimoire-paper"><h2>No hemos podido abrir el Grimorio</h2><p>${esc(error.message||'Error desconocido')}</p><button class="grimoire-btn primary" data-action="reload">Volver a intentar</button></div>`;
    }
  }

  function shell(content) {
    return `<div class="grimoire-shell">
      <header class="grimoire-header"><div><div class="grimoire-eyebrow">TORRE DEL CONOCIMIENTO</div><h1>El Grimorio</h1><p>Un lugar para guardar tus días, rituales y conocimientos.</p></div><div class="grimoire-sigil">✧</div></header>
      <nav class="grimoire-tabs" aria-label="Secciones del Grimorio">
        <button data-section="home" class="${state.section==='home'?'active':''}">⌂ <span>Inicio</span></button>
        <button data-section="diary" class="${state.section==='diary'?'active':''}">☾ <span>Diario</span></button>
        <button data-section="rituals" class="${state.section==='rituals'?'active':''}">✧ <span>Rituales</span></button>
        <button data-section="potions" class="${state.section==='potions'?'active':''}">⚗ <span>Pócimas</span></button>
      </nav>${content}</div>`;
  }

  function render() {
    if (!state.ready) return;
    let content='';
    if(state.section==='home') content=renderHome();
    if(state.section==='diary') content=renderDiary();
    if(state.section==='rituals') content=renderRituals();
    if(state.section==='potions') content=renderPotions();
    root.innerHTML=shell(content);
    paintMoonViewer();
  }

  function renderHome() {
    const todayEntry=state.diary.find(x=>x.diary_date===diariesToday());
    const recent=state.diary.slice(0,3);
    return `<section class="grimoire-intro"><div><span class="grimoire-kicker">BIENVENIDO A TU LIBRO PERSONAL</span><h2>Todo lo que merece permanecer, tiene aquí su página.</h2><p>Escribe cómo ha sido tu día, conserva tus rituales y reúne tus pócimas.</p></div></section>
      <section class="grimoire-search"><label for="grimoireGlobalSearch">Buscar en todo el Grimorio</label><div class="grimoire-searchline"><input id="grimoireGlobalSearch" type="search" placeholder="Una palabra, un recuerdo, un ingrediente…" value="${esc(state.searchTerm)}"><button class="grimoire-btn primary" data-action="global-search">Buscar</button></div></section>
      <div class="grimoire-home-grid">
        <article class="grimoire-home-card diary"><div class="grimoire-card-icon">☾</div><h3>Diario personal</h3><p>Tu día, tus emociones y tu energía.</p><div class="grimoire-card-actions"><button class="grimoire-btn primary" data-action="open-diary">${todayEntry?'Ver el diario de hoy':'Escribir el diario de hoy'}</button><button class="grimoire-btn" data-section="diary">Consultar</button></div></article>
        <article class="grimoire-home-card rituals"><div class="grimoire-card-icon">✧</div><h3>Libro de rituales</h3><p>Tus prácticas, materiales y recursos.</p><div class="grimoire-card-actions"><button class="grimoire-btn primary" data-section="rituals">Abrir rituales</button><button class="grimoire-btn" data-action="new-ritual">Añadir ritual</button></div></article>
        <article class="grimoire-home-card potions"><div class="grimoire-card-icon">⚗</div><h3>Recetario de pócimas</h3><p>Ingredientes, efectos y preparaciones.</p><div class="grimoire-card-actions"><button class="grimoire-btn primary" data-section="potions">Abrir pócimas</button><button class="grimoire-btn" data-action="new-potion">Añadir pócima</button></div></article>
      </div>
      ${renderMoon()}
      <div class="grimoire-home-lower"><article class="grimoire-paper"><div class="grimoire-section-title"><div><span class="grimoire-kicker">ÚLTIMAS PÁGINAS</span><h3>Diario reciente</h3></div><button class="grimoire-text-btn" data-section="diary">Ver todo →</button></div>${recent.length?recent.map(x=>`<button class="grimoire-recent" data-action="view-diary" data-id="${x.id}"><span class="grimoire-recent-date">${esc(fmtDate(x.diary_date))}</span><span>${esc((x.description||'Sin descripción').slice(0,100))}</span></button>`).join(''):'<p class="grimoire-empty">Todavía no has escrito ninguna entrada.</p>'}</article>
      <article class="grimoire-paper"><div class="grimoire-section-title"><div><span class="grimoire-kicker">TU COLECCIÓN</span><h3>El archivo</h3></div></div><div class="grimoire-counts"><div><strong>${state.diary.length}</strong><span>Entradas</span></div><div><strong>${state.rituals.length}</strong><span>Rituales</span></div><div><strong>${state.potions.length}</strong><span>Pócimas</span></div></div><p class="grimoire-note">Cada página es tuya. Puedes volver, corregirla o ampliarla cuando quieras.</p></article></div>
      ${state.searchTerm?renderSearchResults(state.searchTerm):''}`;
  }

  function scoreField(name,label,value) {
    return `<div class="grimoire-score-field"><div class="grimoire-score-label"><label>${label}</label><output data-score-output="${name}">${value||'—'}/10</output></div><input type="range" min="1" max="10" step="1" name="${name}" value="${value||5}" data-score="${name}"><div class="grimoire-range-labels"><span>1 · Muy bajo</span><span>10 · Muy alto</span></div></div>`;
  }
  const DEFAULT_TAGS=['Feliz','Tranquilo','Ilusionado','Motivado','Agradecido','Nostálgico','Triste','Ansioso','Frustrado','Cansado','Saturado','Desconectado','Orgulloso','Acompañado','Solitario','En paz','Creativo','Aburrido'];
  function renderDiary() {
    const {start,end}=monthBounds(state.diaryMonth);
    const monthEntries=state.diary.filter(x=>x.diary_date>=start&&x.diary_date<=end);
    const selected=state.diary.find(x=>x.diary_date===state.selectedDiaryDate);
    return `<div class="grimoire-section-head"><div><span class="grimoire-kicker">TUS RECUERDOS</span><h2>Diario personal</h2><p>Un espacio para registrar el día sin exigencias.</p></div><button class="grimoire-btn primary" data-action="new-diary">＋ Escribir entrada</button></div>
      <div class="grimoire-subnav"><button data-diary-mode="calendar" class="${state.diaryMode==='calendar'?'active':''}">Calendario</button><button data-diary-mode="list" class="${state.diaryMode==='list'?'active':''}">Listado</button><button data-action="show-graph">Gráfico del mes</button></div>
      ${state.diaryMode==='calendar'?renderDiaryCalendar(monthEntries):renderDiaryList(monthEntries)}
      ${selected?renderDiaryDetail(selected):''}`;
  }
  function renderDiaryCalendar(entries) {
    const {year,month}=monthBounds(state.diaryMonth); const first=new Date(year,month-1,1,12); const offset=(first.getDay()+6)%7; const days=new Date(year,month,0).getDate();
    const cells=[]; for(let i=0;i<offset;i++)cells.push('<div class="grimoire-cal-blank"></div>');
    for(let d=1;d<=days;d++) { const date=`${year}-${pad(month)}-${pad(d)}`; const entry=entries.find(x=>x.diary_date===date); const avg=entry?Math.round((Number(entry.productivity)+Number(entry.emotional_state)+Number(entry.energy))/3):null; cells.push(`<button class="grimoire-cal-day ${entry?'has-entry':''} ${state.selectedDiaryDate===date?'selected':''}" data-action="select-diary-date" data-date="${date}"><strong>${d}</strong>${entry?`<span class="grimoire-cal-score">${avg}/10</span><i></i>`:''}</button>`); }
    return `<div class="grimoire-paper"><div class="grimoire-month-nav"><button data-action="diary-month-prev" aria-label="Mes anterior">‹</button><h3>${esc(monthLabel(state.diaryMonth))}</h3><button data-action="diary-month-next" aria-label="Mes siguiente">›</button></div><div class="grimoire-calendar"><div class="grimoire-weekdays"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div><div class="grimoire-calendar-grid">${cells.join('')}</div></div><p class="grimoire-calendar-legend">Los días con una pequeña marca tienen una entrada. La cifra muestra la media de tus tres puntuaciones.</p></div>`;
  }
  function renderDiaryList(entries) {
    return `<div class="grimoire-paper"><div class="grimoire-month-nav"><button data-action="diary-month-prev" aria-label="Mes anterior">‹</button><h3>${esc(monthLabel(state.diaryMonth))}</h3><button data-action="diary-month-next" aria-label="Mes siguiente">›</button></div>${entries.length?`<div class="grimoire-entry-list">${entries.map(x=>`<article class="grimoire-entry-row"><div class="grimoire-entry-date"><strong>${parseDate(x.diary_date).getDate()}</strong><span>${parseDate(x.diary_date).toLocaleDateString('es-ES',{month:'short',year:'numeric'})}</span></div><div class="grimoire-entry-preview"><h3>${esc(fmtDate(x.diary_date))}</h3><p>${esc((x.description||'Sin descripción').slice(0,160))}</p><div class="grimoire-tags">${(x.tags||[]).slice(0,5).map(t=>`<span>${esc(t)}</span>`).join('')}</div></div><button class="grimoire-btn" data-action="view-diary" data-id="${x.id}">Abrir</button></article>`).join('')}</div>`:'<p class="grimoire-empty">No hay entradas en este mes.</p>'}</div>`;
  }
  function renderDiaryDetail(entry) {
    return `<article class="grimoire-paper grimoire-diary-detail"><div class="grimoire-section-title"><div><span class="grimoire-kicker">PÁGINA DEL DIARIO</span><h3>${esc(fmtDate(entry.diary_date))}</h3><p>Escrito a las ${esc(fmtTime(entry.written_at))}</p></div><div class="grimoire-inline-actions"><button class="grimoire-btn" data-action="edit-diary" data-id="${entry.id}">Editar</button><button class="grimoire-btn danger" data-action="delete-diary" data-id="${entry.id}">Eliminar</button></div></div><div class="grimoire-score-chips"><span>Productividad <b>${entry.productivity}/10</b></span><span>Estado emocional <b>${entry.emotional_state}/10</b></span><span>Energía <b>${entry.energy}/10</b></span></div>${(entry.tags||[]).length?`<div class="grimoire-tags large">${entry.tags.map(t=>`<span>${esc(t)}</span>`).join('')}</div>`:''}${tarotCardDetail(entry)}<div class="grimoire-diary-text">${esc(entry.description||'').replace(/\n/g,'<br>')||'<em>Esta página está en blanco.</em>'}</div></article>`;
  }
  function renderGraph() {
    const {start,end,year,month}=monthBounds(state.graphMonth); const entries=state.diary.filter(x=>x.diary_date>=start&&x.diary_date<=end); const days=new Date(year,month,0).getDate();
    const w=760,h=290,left=42,right=18,top=18,bottom=38,plotW=w-left-right,plotH=h-top-bottom;
    const xFor=day=>left+(day-1)*(plotW/Math.max(days-1,1)); const yFor=value=>top+(10-Number(value))*plotH/9;
    const colors={productivity:'#80608d',emotional_state:'#b87976',energy:'#789276'};
    const series=[['productivity','Productividad'],['emotional_state','Estado emocional'],['energy','Energía']];
    const grid=Array.from({length:10},(_,i)=>{const val=10-i,y=yFor(val);return `<line x1="${left}" y1="${y}" x2="${w-right}" y2="${y}" class="grimoire-chart-gridline"/><text x="${left-12}" y="${y+4}" text-anchor="end" class="grimoire-chart-axis">${val}</text>`}).join('');
    const xTicks=Array.from({length:days},(_,i)=>i+1).filter(d=>d===1||d%5===0||d===days).map(d=>`<text x="${xFor(d)}" y="${h-10}" text-anchor="middle" class="grimoire-chart-axis">${d}</text>`).join('');
    const lines=series.map(([key,label])=>{const points=entries.filter(e=>e[key]!=null).map(e=>`${xFor(Number(e.diary_date.slice(8,10)))},${yFor(e[key])}`).join(' ');const circles=entries.filter(e=>e[key]!=null).map(e=>`<circle cx="${xFor(Number(e.diary_date.slice(8,10)))}" cy="${yFor(e[key])}" r="4" fill="${colors[key]}"/>`).join('');return `<polyline points="${points}" fill="none" stroke="${colors[key]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${circles}`}).join('');
    const averages=series.map(([key,label])=>{const vals=entries.map(e=>Number(e[key])).filter(Number.isFinite);const avg=vals.length?(vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1):'—';return `<span><i style="background:${colors[key]}"></i>${label}: <b>${avg}</b></span>`}).join('');
    return `<div class="grimoire-modal-backdrop" data-action="close-graph"><section class="grimoire-modal grimoire-graph-modal" role="dialog" aria-modal="true" aria-label="Gráfico del mes" data-stop><div class="grimoire-section-title"><div><span class="grimoire-kicker">EVOLUCIÓN PERSONAL</span><h2>Gráfico del mes</h2></div><button class="grimoire-close" data-action="close-graph">×</button></div><div class="grimoire-month-nav"><button data-action="graph-prev">‹</button><h3>${esc(monthLabel(state.graphMonth))}</h3><button data-action="graph-next">›</button></div>${entries.length?`<div class="grimoire-chart-wrap"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Evolución de productividad, estado emocional y energía">${grid}${lines}${xTicks}</svg></div><div class="grimoire-chart-legend">${averages}</div><p class="grimoire-calendar-legend">Se muestran únicamente los días que tienen entrada. Los días sin registro no cuentan como cero.</p>`:'<p class="grimoire-empty">Todavía no hay entradas en este mes para dibujar el gráfico.</p>'}</section></div>`;
  }

  function renderRituals() {
    const moon = moonInfo();
    const purposes=[...new Set(state.rituals.map(x=>x.purpose).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
    let items=[...state.rituals]; if(state.ritualFilter==='favorites')items=items.filter(x=>x.is_favorite); else if(state.ritualFilter!=='all')items=items.filter(x=>x.purpose===state.ritualFilter);
    items.sort((a,b)=>state.ritualSort==='az'?a.name.localeCompare(b.name,'es'):new Date(b.created_at)-new Date(a.created_at));
    return `<div class="grimoire-section-head"><div><span class="grimoire-kicker">TU LIBRO DE PRÁCTICAS</span><h2>Rituales</h2><p>Conserva tus rituales, materiales, procedimientos y recursos.</p><p class="grimoire-moon-hint">☾ Hoy: ${esc(moon.name)} · ${moon.illum}% iluminada — ${esc(moon.tip)}</p></div><button class="grimoire-btn primary" data-action="new-ritual">＋ Nuevo ritual</button></div><div class="grimoire-controls"><select id="ritualFilter"><option value="all">Todos los propósitos</option><option value="favorites" ${state.ritualFilter==='favorites'?'selected':''}>★ Favoritos</option>${purposes.map(p=>`<option value="${esc(p)}" ${state.ritualFilter===p?'selected':''}>${esc(p)}</option>`).join('')}</select><select id="ritualSort"><option value="newest" ${state.ritualSort==='newest'?'selected':''}>Más recientes</option><option value="az" ${state.ritualSort==='az'?'selected':''}>Orden alfabético</option></select></div>${items.length?`<div class="grimoire-ritual-grid">${items.map(x=>`<article class="grimoire-ritual-card"><button class="grimoire-fav ${x.is_favorite?'on':''}" data-action="toggle-favorite" data-id="${x.id}" aria-label="${x.is_favorite?'Quitar de':'Añadir a'} favoritos">${x.is_favorite?'★':'☆'}</button>${safeUrl(x.image_url)?`<img src="${esc(safeUrl(x.image_url))}" alt="Ilustración de ${esc(x.name)}" loading="lazy" onerror="this.style.display='none'">`:`<div class="grimoire-ritual-placeholder">✧</div>`}<div class="grimoire-ritual-card-body"><span class="grimoire-kicker">${esc(x.purpose||'SIN PROPÓSITO')}</span><h3>${esc(x.name)}</h3><p>${esc((x.procedure||x.materials||'Sin descripción').slice(0,110))}</p><button class="grimoire-btn" data-action="view-ritual" data-id="${x.id}">Abrir página</button></div></article>`).join('')}</div>`:`<div class="grimoire-paper"><p class="grimoire-empty">${state.rituals.length?'No hay rituales en este filtro.':'Tu libro de rituales está esperando su primera página.'}</p></div>`}`;
  }
  function renderRitualDetail(x) {
    const resources=Array.isArray(x.extra_resources)?x.extra_resources:[];
    return `<div class="grimoire-modal-backdrop" data-action="close-detail"><article class="grimoire-modal grimoire-book-page" role="dialog" aria-modal="true" data-stop><div class="grimoire-book-top"><span class="grimoire-kicker">LIBRO DE RITUALES · ${esc(x.purpose||'SIN PROPÓSITO')}</span><div class="grimoire-inline-actions"><button class="grimoire-btn" data-action="edit-ritual" data-id="${x.id}">Editar</button><button class="grimoire-btn danger" data-action="delete-ritual" data-id="${x.id}">Eliminar</button><button class="grimoire-close" data-action="close-detail">×</button></div></div><h2>${esc(x.name)}</h2><div class="grimoire-book-layout"><div class="grimoire-book-copy"><section><h3>Materiales</h3><div>${esc(x.materials||'No se han indicado materiales.').replace(/\n/g,'<br>')}</div></section><section><h3>Procedimiento</h3><div>${esc(x.procedure||'No se ha indicado un procedimiento.').replace(/\n/g,'<br>')}</div></section></div><aside class="grimoire-book-art">${safeUrl(x.image_url)?`<img src="${esc(safeUrl(x.image_url))}" alt="Ilustración de ${esc(x.name)}" onerror="this.style.display='none'">`:'<div class="grimoire-art-fallback">✧<small>Sin ilustración</small></div>'}</aside></div>${resources.length?`<section class="grimoire-book-resources"><h3>Recursos extra</h3><ul>${resources.filter(r=>safeUrl(r.url)).map((r,i)=>`<li><a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">${esc(r.label||`Recurso ${i+1}`)} ↗</a></li>`).join('')}</ul></section>`:''}</article></div>`;
  }
  function renderPotions() {
    return `<div class="grimoire-section-head"><div><span class="grimoire-kicker">RECETARIO ALQUÍMICO</span><h2>Pócimas</h2><p>Ingredientes, efectos y preparaciones reunidos en un solo lugar.</p></div><button class="grimoire-btn primary" data-action="new-potion">＋ Nueva pócima</button></div><div class="grimoire-potion-list">${state.potions.length?state.potions.map(x=>`<article class="grimoire-potion-row"><div class="grimoire-potion-symbol">⚗</div><div class="grimoire-potion-info"><h3>${esc(x.name)}</h3><p>${esc((x.effects||'Sin efectos descritos').slice(0,150))}</p><span>${esc((x.ingredients||'').replace(/\n/g,' · ').slice(0,120))}</span></div><div class="grimoire-inline-actions"><button class="grimoire-btn" data-action="view-potion" data-id="${x.id}">Consultar</button><button class="grimoire-btn" data-action="edit-potion" data-id="${x.id}">Editar</button></div></article>`).join(''):'<div class="grimoire-paper"><p class="grimoire-empty">Todavía no has escrito ninguna pócima.</p></div>'}</div>`;
  }
  function renderPotionDetail(x) {
    return `<div class="grimoire-modal-backdrop" data-action="close-detail"><article class="grimoire-modal grimoire-potion-detail" role="dialog" aria-modal="true" data-stop><div class="grimoire-section-title"><div><span class="grimoire-kicker">RECETARIO ALQUÍMICO</span><h2>${esc(x.name)}</h2></div><div class="grimoire-inline-actions"><button class="grimoire-btn" data-action="edit-potion" data-id="${x.id}">Editar</button><button class="grimoire-btn danger" data-action="delete-potion" data-id="${x.id}">Eliminar</button><button class="grimoire-close" data-action="close-detail">×</button></div></div><section><h3>Efectos</h3><p>${esc(x.effects||'Sin efectos descritos.').replace(/\n/g,'<br>')}</p></section><section><h3>Ingredientes</h3><p>${esc(x.ingredients||'Sin ingredientes descritos.').replace(/\n/g,'<br>')}</p></section><section><h3>Preparación</h3><p>${esc(x.preparation||'Sin preparación descrita.').replace(/\n/g,'<br>')}</p></section></article></div>`;
  }

  function renderSearchResults(q) {
    const term=q.toLocaleLowerCase('es');
    const matches=[];
    state.diary.filter(x=>[x.description,...(x.tags||[])].join(' ').toLocaleLowerCase('es').includes(term)).forEach(x=>matches.push({type:'Diario',title:fmtDate(x.diary_date),snippet:x.description||'',action:'view-diary',id:x.id}));
    state.rituals.filter(x=>[x.name,x.purpose,x.materials,x.procedure].join(' ').toLocaleLowerCase('es').includes(term)).forEach(x=>matches.push({type:'Ritual',title:x.name,snippet:x.purpose||'',action:'view-ritual',id:x.id}));
    state.potions.filter(x=>[x.name,x.effects,x.ingredients,x.preparation].join(' ').toLocaleLowerCase('es').includes(term)).forEach(x=>matches.push({type:'Pócima',title:x.name,snippet:x.effects||'',action:'view-potion',id:x.id}));
    return `<section class="grimoire-paper grimoire-search-results"><div class="grimoire-section-title"><div><span class="grimoire-kicker">RESULTADOS</span><h3>Coincidencias para «${esc(q)}»</h3></div><button class="grimoire-text-btn" data-action="clear-search">Cerrar</button></div>${matches.length?matches.map(x=>`<button class="grimoire-search-result" data-action="${x.action}" data-id="${x.id}"><span class="grimoire-result-type">${x.type}</span><strong>${esc(x.title)}</strong><small>${esc(x.snippet.slice(0,130))}</small></button>`).join(''):'<p class="grimoire-empty">No he encontrado coincidencias.</p>'}</section>`;
  }

  function formOverlay(title,body,submitLabel='Guardar') {
    return `<div class="grimoire-modal-backdrop" data-action="close-form"><form class="grimoire-modal grimoire-form-modal" id="grimoireForm" data-stop><div class="grimoire-section-title"><div><span class="grimoire-kicker">EL GRIMORIO</span><h2>${esc(title)}</h2></div><button type="button" class="grimoire-close" data-action="close-form">×</button></div>${body}<div class="grimoire-form-foot"><button type="button" class="grimoire-btn" data-action="close-form">Cancelar</button><button type="submit" class="grimoire-btn primary">${submitLabel}</button></div></form></div>`;
  }
  function renderDiaryForm(entry=null, dateOverride=null) {
    const date=entry?.diary_date||dateOverride||diariesToday(); const tags=entry?.tags||[]; const time=entry?.written_at?fmtTime(entry.written_at):new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'});
    const body=`<div class="grimoire-form-note">La fecha se asigna automáticamente. Entre las 00:00 y las 03:59, la entrada pertenece al día anterior. Puedes cambiarla si lo necesitas.</div><div class="grimoire-form-grid"><div class="grimoire-field"><label>Fecha del diario</label><input type="date" name="diary_date" value="${esc(date)}" required></div><div class="grimoire-field"><label>Hora de escritura</label><input type="text" value="${esc(time)}" disabled><small>Se conserva la hora real de creación.</small></div></div><div class="grimoire-score-grid">${scoreField('productivity','Productividad',entry?.productivity||5)}${scoreField('emotional_state','Estado emocional',entry?.emotional_state||5)}${scoreField('energy','Energía',entry?.energy||5)}</div><div class="grimoire-field"><label>¿Cómo me he sentido?</label><div class="grimoire-tag-picker">${DEFAULT_TAGS.map(t=>`<label class="grimoire-check-tag"><input type="checkbox" name="tags" value="${esc(t)}" ${tags.includes(t)?'checked':''}><span>${esc(t)}</span></label>`).join('')}</div><div class="grimoire-custom-tag"><input id="customDiaryTag" type="text" placeholder="Añadir una etiqueta propia"><button type="button" class="grimoire-btn" data-action="add-diary-tag">Añadir</button></div><div id="customDiaryTags" class="grimoire-tags">${tags.filter(t=>!DEFAULT_TAGS.includes(t)).map(t=>`<span data-tag="${esc(t)}">${esc(t)} <button type="button" data-action="remove-custom-tag" data-tag="${esc(t)}">×</button></span>`).join('')}</div></div>${tarotCardField(entry)}<div class="grimoire-field"><label>Describe tu día</label><textarea name="description" rows="7" placeholder="¿Qué ha pasado hoy? ¿Qué te gustaría recordar?">${esc(entry?.description||'')}</textarea></div>`;
    return formOverlay(entry?'Editar entrada del diario':'Una página nueva en tu diario',body);
  }
  function renderRitualForm(entry=null) {
    const resources=Array.isArray(entry?.extra_resources)?entry.extra_resources.map(r=>r.url).join('\n'):'';
    const body=`<div class="grimoire-field"><label>Nombre del ritual *</label><input name="name" required maxlength="160" value="${esc(entry?.name||'')}" placeholder="Nombre del ritual"></div><div class="grimoire-field"><label>Propósito *</label><input name="purpose" list="grimoirePurposes" required value="${esc(entry?.purpose||'')}" placeholder="Ej. Protección"><datalist id="grimoirePurposes"><option>Venganza</option><option>Curación</option><option>Amor y sexo</option><option>Protección</option><option>Salud</option><option>Dinero</option></datalist></div><div class="grimoire-field"><label>Materiales</label><textarea name="materials" rows="3" placeholder="Anota los materiales necesarios">${esc(entry?.materials||'')}</textarea></div><div class="grimoire-field"><label>Procedimiento</label><textarea name="procedure" rows="6" placeholder="Describe el ritual paso a paso">${esc(entry?.procedure||'')}</textarea></div><div class="grimoire-field"><label>Enlace directo a la ilustración</label><input name="image_url" type="url" value="${esc(entry?.image_url||'')}" placeholder="https://…"><small>La imagen se alojará fuera de Supabase.</small></div><div class="grimoire-field"><label>Recursos extra (un enlace por línea)</label><textarea name="resource_urls" rows="3" placeholder="https://…">${esc(resources)}</textarea><small>Puedes añadir enlaces a canciones, vídeos u otros recursos.</small></div><label class="grimoire-favorite-check"><input type="checkbox" name="is_favorite" ${entry?.is_favorite?'checked':''}> Marcar como favorito</label>`;
    return formOverlay(entry?'Editar ritual':'Añadir un ritual',body);
  }
  function renderPotionForm(entry=null) {
    const body=`<div class="grimoire-field"><label>Nombre de la pócima *</label><input name="name" required maxlength="160" value="${esc(entry?.name||'')}"></div><div class="grimoire-field"><label>Efectos</label><textarea name="effects" rows="3">${esc(entry?.effects||'')}</textarea></div><div class="grimoire-field"><label>Ingredientes</label><textarea name="ingredients" rows="4">${esc(entry?.ingredients||'')}</textarea></div><div class="grimoire-field"><label>Preparación</label><textarea name="preparation" rows="5">${esc(entry?.preparation||'')}</textarea></div><p class="grimoire-form-note">Si una preparación está destinada a ingerirse, comprueba siempre la seguridad de sus ingredientes.</p>`;
    return formOverlay(entry?'Editar pócima':'Añadir una pócima',body);
  }

  function openOverlay(html) { root.insertAdjacentHTML('beforeend',html); }
  function closeOverlays() { root.querySelectorAll('.grimoire-modal-backdrop').forEach(x=>x.remove()); }
  function findRecord(type,id) { const pool=type==='diary'?state.diary:type==='ritual'?state.rituals:state.potions; return pool.find(x=>x.id===id); }
  async function saveRecord(table,id,data) {
    const uid=userId(); if(!uid) throw new Error('Tu sesión ha caducado. Vuelve a entrar en la Mansión.');
    let query;
    if(id) query=supabase.from(table).update(data).eq('id',id).eq('user_id',uid);
    else query=supabase.from(table).insert({...data,user_id:uid});
    const {error}=await query; if(error) throw error;
    await loadAll();
  }
  async function deleteRecord(table,id) {
    const uid=userId(); const {error}=await supabase.from(table).delete().eq('id',id).eq('user_id',uid); if(error)throw error; await loadAll();
  }
  async function handleSubmit(form) {
    const fd=new FormData(form); const type=form.dataset.type;
    if(type==='diary') {
      const tags=[...form.querySelectorAll('input[name="tags"]:checked')].map(x=>x.value);
      form.querySelectorAll('#customDiaryTags [data-tag-value]').forEach(x=>tags.push(x.dataset.tagValue));
      const custom=[...form.querySelectorAll('#customDiaryTags span')].map(x=>x.dataset.tag).filter(Boolean); custom.forEach(t=>{if(!tags.includes(t))tags.push(t)});
      const tarotSelect=form.querySelector('#diaryTarotCard');
      const tarotCard=tarotCardById(tarotSelect?.value||'');
      const data={diary_date:String(fd.get('diary_date')),productivity:Number(fd.get('productivity')),emotional_state:Number(fd.get('emotional_state')),energy:Number(fd.get('energy')),tags:[...new Set(tags)],description:String(fd.get('description')||'').trim(),tarot_card:tarotCard?tarotCard.name:null};
      const duplicate=state.diary.find(x=>x.diary_date===data.diary_date&&x.id!==form.dataset.id); if(duplicate) throw new Error('Ya existe una entrada para ese día. Abre la página existente para editarla.');
      try {
        await saveRecord('grimoire_diary',form.dataset.id||null,data);
      } catch (error) {
        // La columna tarot_card se crea con sql/tarot-card.sql; si aún no
        // existe, se guarda la entrada sin la carta en lugar de perderla.
        if (data.tarot_card && /tarot_card/i.test(error.message || '')) {
          const { tarot_card, ...withoutCard } = data;
          await saveRecord('grimoire_diary',form.dataset.id||null,withoutCard);
          notify('Entrada guardada sin la carta: falta activar la columna tarot_card en Supabase (el SQL está en el Grimorio).');
        } else throw error;
      }
      state.selectedDiaryDate=data.diary_date; state.diaryMonth=data.diary_date.slice(0,7); closeOverlays(); state.section='diary'; render(); notify('Tu página del diario se ha guardado ✧');
    } else if(type==='ritual') {
      const image=String(fd.get('image_url')||'').trim(); if(image&&!safeUrl(image))throw new Error('El enlace de la ilustración debe ser una dirección http o https válida.');
      const urls=String(fd.get('resource_urls')||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      const resources=urls.map((url,i)=>{const valid=safeUrl(url);if(!valid)throw new Error(`El recurso de la línea ${i+1} no es un enlace http o https válido.`);return {label:`Recurso ${i+1}`,url:valid};});
      const data={name:String(fd.get('name')).trim(),purpose:String(fd.get('purpose')).trim(),materials:String(fd.get('materials')||'').trim(),procedure:String(fd.get('procedure')||'').trim(),image_url:image||null,extra_resources:resources,is_favorite:fd.get('is_favorite')==='on'};
      await saveRecord('grimoire_rituals',form.dataset.id||null,data); closeOverlays(); state.section='rituals'; render(); notify('El ritual se ha guardado en tu libro ✧');
    } else if(type==='potion') {
      const data={name:String(fd.get('name')).trim(),effects:String(fd.get('effects')||'').trim(),ingredients:String(fd.get('ingredients')||'').trim(),preparation:String(fd.get('preparation')||'').trim()};
      await saveRecord('grimoire_potions',form.dataset.id||null,data); closeOverlays(); state.section='potions'; render(); notify('La pócima se ha guardado en el recetario ✧');
    }
  }

  root.addEventListener('input',e=>{
    if(e.target.id==='moonDateSlider'){moonSetOffset(Number(e.target.value));return;}
    const range=e.target.closest('[data-score]'); if(range){const out=root.querySelector(`[data-score-output="${range.dataset.score}"]`);if(out)out.textContent=`${range.value}/10`;}
  });
  root.addEventListener('change',e=>{
    if(e.target.id==='moonDate'){moonSetDate(e.target.value);return;}
    if(e.target.id==='ritualFilter'){state.ritualFilter=e.target.value;render();}
    if(e.target.id==='ritualSort'){state.ritualSort=e.target.value;render();}
    if(e.target.id==='diaryTarotCard'){updateTarotMeaning();}
  });
  root.addEventListener('submit',async e=>{
    if(e.target.id!=='grimoireForm')return; e.preventDefault();
    const form=e.target; const submit=form.querySelector('[type="submit"]'); submit.disabled=true;
    try{await handleSubmit(form);}catch(error){console.error(error);notify('No se pudo guardar: '+error.message);submit.disabled=false;}
  });
  root.addEventListener('click',async e=>{
    const stop=e.target.closest('[data-stop]'); if(stop&&e.target!==stop&&!e.target.closest('[data-action]'))return;
    const section=e.target.closest('[data-section]'); if(section){state.section=section.dataset.section;state.searchTerm='';render();return;}
    const mode=e.target.closest('[data-diary-mode]');if(mode){state.diaryMode=mode.dataset.diaryMode;render();return;}
    const b=e.target.closest('[data-action]'); if(!b)return;
    const action=b.dataset.action,id=b.dataset.id;
    try {
      if(action==='reload'){await loadAll();return;}
      if(action==='moon-today'){moonResetToday();return;}
      if(action==='new-diary'){const targetDate=state.selectedDiaryDate||diariesToday();const existing=state.diary.find(x=>x.diary_date===targetDate);if(existing){openOverlay(renderDiaryForm(existing));const f=root.querySelector('#grimoireForm');f.dataset.type='diary';f.dataset.id=existing.id;}else{openOverlay(renderDiaryForm(null,targetDate));root.querySelector('#grimoireForm').dataset.type='diary';}return;}
      if(action==='new-ritual'){openOverlay(renderRitualForm());root.querySelector('#grimoireForm').dataset.type='ritual';return;}
      if(action==='new-potion'){openOverlay(renderPotionForm());root.querySelector('#grimoireForm').dataset.type='potion';return;}
      if(action==='edit-diary'){const x=findRecord('diary',id);if(x){openOverlay(renderDiaryForm(x));const f=root.querySelector('#grimoireForm');f.dataset.type='diary';f.dataset.id=id;}return;}
      if(action==='edit-ritual'){const x=findRecord('ritual',id);if(x){closeOverlays();openOverlay(renderRitualForm(x));const f=root.querySelector('#grimoireForm');f.dataset.type='ritual';f.dataset.id=id;}return;}
      if(action==='edit-potion'){const x=findRecord('potion',id);if(x){closeOverlays();openOverlay(renderPotionForm(x));const f=root.querySelector('#grimoireForm');f.dataset.type='potion';f.dataset.id=id;}return;}
      if(action==='view-diary'){const x=findRecord('diary',id);if(x){state.section='diary';state.selectedDiaryDate=x.diary_date;render();}return;}
      if(action==='select-diary-date'){state.selectedDiaryDate=b.dataset.date;render();return;}
      if(action==='diary-month-prev'||action==='diary-month-next'){const [y,m]=state.diaryMonth.split('-').map(Number);const d=new Date(y,m-1+(action==='diary-month-prev'?-1:1),1,12);state.diaryMonth=monthKey(d);state.selectedDiaryDate=null;render();return;}
      if(action==='open-diary'){state.section='diary';state.selectedDiaryDate=diariesToday();render();const existing=state.diary.find(x=>x.diary_date===diariesToday());if(existing){state.selectedDiaryDate=existing.diary_date;render();}else{openOverlay(renderDiaryForm());root.querySelector('#grimoireForm').dataset.type='diary';}return;}
      if(action==='show-graph'){state.graphMonth=state.diaryMonth;openOverlay(renderGraph());return;}
      if(action==='graph-prev'||action==='graph-next'){const [y,m]=state.graphMonth.split('-').map(Number);state.graphMonth=monthKey(new Date(y,m-1+(action==='graph-prev'?-1:1),1,12));const old=root.querySelector('.grimoire-graph-modal');if(old)old.outerHTML=renderGraph().match(/<section class="grimoire-modal grimoire-graph-modal"[\s\S]*?<\/section>/)[0];return;}
      if(action==='close-graph'||action==='close-detail'||action==='close-form'){if(e.target===b||b.classList.contains('grimoire-close')||b.classList.contains('grimoire-btn'))closeOverlays();return;}
      if(action==='view-ritual'){const x=findRecord('ritual',id);if(x)openOverlay(renderRitualDetail(x));return;}
      if(action==='view-potion'){const x=findRecord('potion',id);if(x)openOverlay(renderPotionDetail(x));return;}
      if(action==='toggle-favorite'){const x=findRecord('ritual',id);if(x){await saveRecord('grimoire_rituals',id,{is_favorite:!x.is_favorite});state.section='rituals';notify(x.is_favorite?'Ritual retirado de favoritos':'Ritual añadido a favoritos');}return;}
      if(action==='delete-diary'||action==='delete-ritual'||action==='delete-potion'){
        if(!confirm('¿Seguro que quieres eliminar esta página? Esta acción no se puede deshacer.'))return;
        await deleteRecord(action==='delete-diary'?'grimoire_diary':action==='delete-ritual'?'grimoire_rituals':'grimoire_potions',id);closeOverlays();state.section=action==='delete-diary'?'diary':action==='delete-ritual'?'rituals':'potions';notify('Página eliminada');return;
      }
      if(action==='global-search'){const input=root.querySelector('#grimoireGlobalSearch');state.searchTerm=input?.value.trim()||'';render();return;}
      if(action==='clear-search'){state.searchTerm='';render();return;}
      if(action==='add-diary-tag'){const input=root.querySelector('#customDiaryTag');const tag=input?.value.trim();if(tag){const wrap=root.querySelector('#customDiaryTags');if(![...wrap.querySelectorAll('span')].some(x=>x.dataset.tag===tag)){wrap.insertAdjacentHTML('beforeend',`<span data-tag="${esc(tag)}">${esc(tag)} <button type="button" data-action="remove-custom-tag" data-tag="${esc(tag)}">×</button></span>`);}input.value='';}return;}
      if(action==='remove-custom-tag'){const tag=b.dataset.tag;const node=[...root.querySelectorAll('#customDiaryTags span')].find(x=>x.dataset.tag===tag);node?.remove();return;}
      if(action==='diary-tarot-hint'){
        const form=root.querySelector('#grimoireForm'); if(!form) return;
        const text=form.querySelector('textarea[name="description"]')?.value||'';
        const levels={productivity:Number(form.querySelector('input[name="productivity"]')?.value||5),emotional_state:Number(form.querySelector('input[name="emotional_state"]')?.value||5),energy:Number(form.querySelector('input[name="energy"]')?.value||5)};
        const hints=suggestDiaryCards(text,levels);
        const box=root.querySelector('#diaryTarotHints'); if(!box) return;
        if(!hints.length){box.innerHTML='<p class="grimoire-tarot-hint-empty">No he encontrado ninguna pista: escribe algo más del día o elige la carta tú directamente.</p>';return;}
        box.innerHTML=`<p class="grimoire-tarot-hint-title">Pistas locales (no es una lectura, solo ideas):</p>${hints.map(h=>`<button type="button" class="grimoire-btn grimoire-tarot-suggestion" data-action="diary-tarot-pick" data-id="${esc(h.id)}"><strong>${esc(h.name)}</strong><span>${esc(h.reasons.join(' · '))}</span></button>`).join('')}`;
        return;
      }
      if(action==='diary-tarot-pick'){
        const select=root.querySelector('#diaryTarotCard'); if(!select) return;
        select.value=b.dataset.id; updateTarotMeaning();
        const box=root.querySelector('#diaryTarotHints'); if(box) box.innerHTML='';
        return;
      }
    } catch(error){console.error(error);notify('Ha ocurrido un error: '+error.message);}
  });

  return {
    async onOpen(){ if(!state.ready) await loadAll(); else render(); },
    async refresh(){await loadAll();}
  };
}
