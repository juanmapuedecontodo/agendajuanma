/* El Grimorio — palabras clave y pistas locales para la carta del diario.
   Todo se calcula en el navegador: no hay IA ni llamadas a ningún servidor.
   Las cartas y sus significados viven en tarot.js; aquí solo van las
   palabras que unen lo que Juanma escribe en el diario con cada carta, y
   los empujones según sus niveles de ánimo, energía y productividad.
   La pista nunca es una lectura: solo propone 2-3 cartas y Juanma elige.

   Cada palabra clave se compara sin acentos. Una palabra normal se busca
   entera («pasado» no casa con «pasando»); una palabra terminada en *
   es una raíz y casa con todas sus formas («reencuentr*» casa con
   reencuentro, reencontrado, reencontrarnos). Las frases de varias
   palabras («echar de menos») se buscan tal cual. */
import { TAROT_CARDS } from './tarot.js';

// Palabras de todos los días que pueden aparecer en el diario.
export const TAROT_DIARY_KEYWORDS = {
  // Arcanos mayores
  'el-loco': ['comienzo', 'empez*', 'empec*', 'nuevo', 'aventura', 'libertad', 'salto', 'viaje'],
  'el-mago': ['crea*', 'creativo', 'constru*', 'proyecto', 'habilidad', 'manos', 'hacer'],
  'la-sacerdotisa': ['intuición', 'silencio', 'secreto', 'escuchar', 'interior', 'sueño', 'tarot'],
  'la-emperatriz': ['cuid*', 'crecer', 'abundancia', 'naturaleza', 'cariño'],
  'el-emperador': ['orden', 'estructura', 'control', 'límites', 'autoridad', 'estabilidad'],
  'el-sumo-sacerdote': ['tradición', 'aprend*', 'consejo', 'valores', 'estudiar'],
  'los-enamorados': ['amor', 'decisión', 'eleg*', 'pareja', 'unión', 'corazón'],
  'el-carro': ['avanz*', 'avance', 'victoria', 'determinación', 'meta', 'conducir'],
  'la-fuerza': ['paciencia', 'valentía', 'calma', 'aguant*', 'fortaleza', 'autocontrol'],
  'el-ermitano': ['soledad', 'solo', 'reflexion*', 'introspección', 'retir*', 'silencio'],
  'la-rueda-de-la-fortuna': ['cambio', 'giro', 'suerte', 'ciclo', 'oportunidad', 'inesperado'],
  'la-justicia': ['justicia', 'justo', 'verdad', 'equilibrar', 'responsabilidad', 'decid*'],
  'el-colgado': ['pausa', 'esper*', 'soltar', 'perspectiva', 'sacrificio', 'parado'],
  'la-muerte': ['cierre', 'final', 'termin*', 'transform*', 'soltar', 'cambio'],
  'la-templanza': ['equilibrio', 'paciencia', 'moderación', 'armonía', 'calma'],
  'el-diablo': ['tentación', 'apego', 'dependencia', 'deseo', 'atado', 'vicio'],
  'la-torre': ['ruptura', 'crisis', 'verdad', 'derrumbe', 'inesperado', 'brusco'],
  'la-estrella': ['esperanza', 'ilusión', 'calma', 'inspiración', 'fe', 'serenidad'],
  'la-luna': ['confusión', 'miedo', 'incertidumbre', 'sueño', 'intuición', 'noche'],
  'el-sol': ['alegría', 'felicidad', 'éxito', 'claridad', 'vitalidad', 'contento'],
  'el-juicio': ['despert*', 'perdón', 'decisión', 'pasado', 'renovación', 'llamada'],
  'el-mundo': ['logro', 'culminación', 'plenitud', 'viaje', 'complet*', 'meta'],
  // Bastos
  'bastos-1': ['inspiración', 'idea', 'empez*', 'empec*', 'energía', 'chispa', 'proyecto'],
  'bastos-2': ['plan', 'planific*', 'futuro', 'decid*', 'horizonte', 'opciones'],
  'bastos-3': ['expansión', 'progreso', 'esper*', 'oportunidad', 'crec*', 'avance'],
  'bastos-4': ['celebr*', 'hogar', 'fiesta', 'alegría', 'familia'],
  'bastos-5': ['discusión', 'conflicto', 'tensión', 'competencia', 'pelea', 'desacuerdo'],
  'bastos-6': ['reconocimiento', 'éxito', 'victoria', 'aplauso', 'mérito', 'orgull*'],
  'bastos-7': ['defend*', 'límites', 'persever*', 'resist*', 'convicción', 'luch*'],
  'bastos-8': ['rapidez', 'noticias', 'mensaje', 'prisa', 'movimiento', 'acelerado'],
  'bastos-9': ['resistencia', 'cans*', 'cautela', 'aguant*', 'guardia', 'experiencia'],
  'bastos-10': ['sobrecarga', 'carga', 'peso', 'agobio', 'responsabilidades', 'demasiado'],
  'bastos-11': ['curiosidad', 'descubr*', 'aventura', 'entusiasmo', 'nuevo', 'explor*'],
  'bastos-12': ['acción', 'impulso', 'aventura', 'pasión', 'prisa', 'lanz*'],
  'bastos-13': ['carisma', 'seguridad', 'independencia', 'creatividad', 'confianza'],
  'bastos-14': ['liderazgo', 'visión', 'lider*', 'ambición', 'inspir*', 'mandar'],
  // Copas
  'copas-1': ['amor', 'cariño', 'emoción', 'corazón', 'abrirse', 'abierto', 'ternura'],
  'copas-2': ['unión', 'pareja', 'reciprocidad', 'acuerdo', 'conexión', 'amor'],
  'copas-3': ['amistad', 'amigos', 'celebr*', 'fiesta', 'comunidad', 'compart*'],
  'copas-4': ['apatía', 'aburr*', 'insatisfacción', 'indiferencia', 'pasar'],
  'copas-5': ['pérdida', 'trist*', 'llor*', 'decepción', 'duelo', 'echar de menos'],
  'copas-6': ['reencuentro', 'reencontr*', 'pasado', 'infancia', 'nostalgia', 'recuerdos', 'ternura'],
  'copas-7': ['fantasía', 'opciones', 'eleg*', 'ilusión', 'soñ*', 'sueño', 'confusión'],
  'copas-8': ['march*', 'dejar', 'abandon*', 'busc*', 'sentido', 'irse'],
  'copas-9': ['satisfacción', 'placer', 'content*', 'deseo', 'bienestar', 'disfrut*'],
  'copas-10': ['felicidad', 'familia', 'armonía', 'hogar', 'plenitud', 'amor'],
  'copas-11': ['sensibilidad', 'ternura', 'mensaje', 'imaginación', 'cariño', 'sentir'],
  'copas-12': ['romantic*', 'propuesta', 'ideal', 'amor', 'encanto'],
  'copas-13': ['empatía', 'comprensión', 'intuición', 'cuid*', 'madurez', 'escuch*'],
  'copas-14': ['serenidad', 'equilibrio', 'madurez', 'calma', 'comprensión', 'afecto'],
  // Espadas
  'espadas-1': ['claridad', 'verdad', 'decisión', 'idea', 'mente', 'pens*', 'pienso'],
  'espadas-2': ['indecisión', 'dud*', 'decid*', 'decisión', 'bloqueo', 'eleg*', 'parado'],
  'espadas-3': ['dolor', 'duel*', 'herida', 'decepción', 'roto', 'trist*', 'separación'],
  'espadas-4': ['descanso', 'descans*', 'dorm*', 'recuper*', 'pausa', 'silencio'],
  'espadas-5': ['conflicto', 'discusión', 'orgull*', 'tensión', 'pelea', 'ganar'],
  'espadas-6': ['transición', 'alej*', 'calma', 'dejar atrás', 'viaje', 'cambio'],
  'espadas-7': ['secreto', 'estrategia', 'discreción', 'mentira', 'engaño', 'ocult*'],
  'espadas-8': ['atrap*', 'miedo', 'bloqueo', 'inseguridad', 'límit*', 'atado'],
  'espadas-9': ['preocup*', 'ansi*', 'insomnio', 'culpa', 'noche', 'vueltas'],
  'espadas-10': ['final', 'agot*', 'ruptura', 'fondo', 'cierre', 'dolor'],
  'espadas-11': ['curiosidad', 'observ*', 'información', 'investig*', 'vigil*', 'pregunt*'],
  'espadas-12': ['prisa', 'determinación', 'discusión', 'impulso', 'directo', 'confrontación'],
  'espadas-13': ['lucidez', 'honestidad', 'límites', 'independencia', 'claridad', 'decir'],
  'espadas-14': ['razón', 'estrategia', 'autoridad', 'decisión', 'lógica', 'pens*', 'pienso'],
  // Oros
  'oros-1': ['oportunidad', 'dinero', 'proyecto', 'prosperidad', 'material', 'empez*', 'empec*'],
  'oros-2': ['equilibrio', 'organiz*', 'malabares', 'prioridades', 'gestion*', 'adaptación'],
  'oros-3': ['equipo', 'colaboración', 'aprend*', 'trabajo', 'oficio', 'ayud*'],
  'oros-4': ['ahorrar', 'seguridad', 'control', 'miedo', 'guard*', 'aferr*'],
  'oros-5': ['dinero', 'falta', 'carencia', 'ayud*', 'pedir', 'dificultad'],
  'oros-6': ['generosidad', 'ayud*', 'dar', 'compart*', 'equilibrio', 'recib*'],
  'oros-7': ['paciencia', 'esper*', 'esfuerzo', 'resultados', 'valor*', 'largo plazo'],
  'oros-8': ['práctica', 'aprend*', 'dedicación', 'constancia', 'oficio', 'mejorar'],
  'oros-9': ['independencia', 'bienestar', 'autonomía', 'disfrut*', 'logro', 'mío'],
  'oros-10': ['familia', 'legado', 'estabilidad', 'patrimonio', 'futuro', 'casa'],
  'oros-11': ['estudi*', 'aprend*', 'oportunidad', 'plan', 'curiosidad', 'nuevo'],
  'oros-12': ['constancia', 'responsabilidad', 'paciente', 'trabajo', 'paso a paso', 'rutina'],
  'oros-13': ['cuid*', 'practicidad', 'bienestar', 'hogar', 'abundancia', 'cotidiano', 'limpi*'],
  'oros-14': ['prosperidad', 'éxito', 'seguridad', 'experiencia', 'liderazgo', 'dinero']
};

// Empujones según los niveles del día (1-10). Cada lista son ids de cartas.
export const TAROT_DIARY_LEVEL_HINTS = {
  lowMood: ['espadas-3', 'copas-5', 'espadas-9', 'espadas-10', 'copas-4', 'la-luna', 'la-torre', 'espadas-8', 'oros-5', 'el-diablo'],
  lowEnergy: ['espadas-4', 'el-ermitano', 'la-templanza', 'espadas-9', 'bastos-9', 'bastos-10', 'el-colgado'],
  highProductivity: ['el-mago', 'oros-8', 'oros-3', 'bastos-1', 'el-emperador', 'oros-12', 'bastos-3', 'oros-1'],
  highEnergy: ['el-carro', 'bastos-12', 'bastos-8', 'bastos-1', 'el-sol', 'bastos-2', 'el-mundo'],
  highMood: ['el-sol', 'copas-10', 'copas-3', 'copas-9', 'la-estrella', 'bastos-4', 'copas-1', 'bastos-6']
};

const LEVEL_LABELS = {
  lowMood: 'ánimo bajo',
  lowEnergy: 'energía baja',
  highProductivity: 'mucha productividad',
  highEnergy: 'mucha energía',
  highMood: 'ánimo alto'
};

// Minúsculas, sin acentos, y con espacios alrededor para buscar palabras completas.
export function normalizeDiaryText(text) {
  return ' ' + String(text || '').toLocaleLowerCase('es')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ') + ' ';
}

// Sugiere hasta 3 cartas según el texto del día y los niveles (1-10).
// Devuelve [{id, name, meaning, reasons}] ordenadas por puntos.
// reasons explica el porqué en palabras llanas (palabras encontradas y/o niveles).
export function suggestDiaryCards(text, levels = {}) {
  const haystack = normalizeDiaryText(text);
  const words = haystack.trim().split(' ').filter(Boolean);
  const mood = Number(levels.emotional_state) || 5;
  const energy = Number(levels.energy) || 5;
  const productivity = Number(levels.productivity) || 5;
  const activeHints = [];
  if (mood <= 3) activeHints.push('lowMood');
  if (energy <= 3) activeHints.push('lowEnergy');
  if (productivity >= 8) activeHints.push('highProductivity');
  if (energy >= 8) activeHints.push('highEnergy');
  if (mood >= 8) activeHints.push('highMood');

  const scored = TAROT_CARDS.map((card, index) => {
    let score = 0;
    const matched = [];
    for (const kw of TAROT_DIARY_KEYWORDS[card.id] || []) {
      // El * marca una raíz: se quita ANTES de normalizar, porque el
      // normalizador borra los caracteres que no son letras.
      const isStem = String(kw).trim().endsWith('*');
      const normKw = normalizeDiaryText(String(kw).replace(/\*$/, '')).trim();
      if (!normKw) continue;
      let hit = false;
      if (isStem) {
        const stem = normKw;
        const found = stem.length >= 3 && words.find(w => w.startsWith(stem));
        hit = Boolean(found);
        // Se enseña la palabra que él escribió («reencontrado»), no la raíz.
        if (found) matched.push(found);
      } else {
        hit = haystack.includes(' ' + normKw + ' ');
        if (hit) matched.push(kw);
      }
      if (hit) score += 2;
    }
    if (score > 6) score = 6; // que ninguna carta arrase solo por sinónimos
    const levelReasons = [];
    for (const hint of activeHints) {
      if (TAROT_DIARY_LEVEL_HINTS[hint].includes(card.id)) {
        score += 2;
        levelReasons.push(LEVEL_LABELS[hint]);
      }
    }
    const reasons = [];
    if (matched.length) reasons.push('por «' + matched.slice(0, 3).join('», «') + '»');
    reasons.push(...levelReasons);
    return { card, index, score, matched: matched.length, reasons };
  });

  return scored
    .filter(s => s.score > 0)
    .sort((a, b) => (b.score - a.score) || (b.matched - a.matched) || (a.index - b.index))
    .slice(0, 3)
    .map(s => ({ id: s.card.id, name: s.card.name, meaning: s.card.meaning, reasons: s.reasons }));
}
