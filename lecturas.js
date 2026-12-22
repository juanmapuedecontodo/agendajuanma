/* Lecturas — módulo independiente para El Grimorio de Juanma.
   La estantería de sus libros y el cuaderno de lectura de cada uno:
   sesiones, curiosidades, reflexiones, citas, observaciones, ideas,
   preguntas, vocabulario, experiencia y valoración.
   Requiere el cliente Supabase ya autenticado. No utiliza service_role
   ni la API Edge. Si las tablas aún no existen, la estantería se muestra
   vacía y la app sigue funcionando igual. */

export function initLecturas({ supabase, getUserId, toast = () => {} }) {
  const root = document.getElementById('lecturasApp');
  if (!root) return { onOpen() {}, exportData() { return {}; } };

  const state = {
    ready: false, tablesMissing: false, dictionaryMissing: false,
    books: [], entries: [], words: [],
    view: 'shelf', openBookId: null, openWordId: null, fromDictionary: false,
  };

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const pad = n => String(n).padStart(2, '0');
  const parseDate = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const fmtDate = s => s ? parseDate(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const fmtDateShort = s => s ? parseDate(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '';
  const notify = msg => { toast(msg); };
  const userId = () => getUserId?.();

  // ---- Catálogos ----
  const STATUS_LABELS = { reading: 'Leyendo', finished: 'Terminado', paused: 'En pausa' };
  const TYPE_ORDER = ['session', 'curiosity', 'reflection', 'quote', 'observation', 'idea', 'question', 'vocabulary', 'experience', 'rating'];
  const TYPE_GROUPS = {
    session: 'Sesiones de lectura',
    curiosity: 'Curiosidades y detalles',
    reflection: 'Reflexiones e interpretaciones',
    quote: 'Citas destacadas',
    observation: 'El universo de la novela',
    idea: 'Ideas y adaptaciones',
    question: 'Preguntas',
    vocabulary: 'Palabras y vocabulario',
    experience: 'Mi experiencia como lector',
    rating: 'Valoración final',
  };
  const TYPE_SINGULAR = {
    session: 'Sesión de lectura', curiosity: 'Curiosidad', reflection: 'Reflexión',
    quote: 'Cita', observation: 'Observación', idea: 'Idea', question: 'Pregunta',
    vocabulary: 'Vocabulario', experience: 'Experiencia', rating: 'Valoración',
  };
  // Paleta en sus colores: negro y rosa hada, verde esmeralda, ciruela y
  // dorado lunar, más algunos compañeros. `ink` es el color de las letras
  // del lomo: dorado sobre fondos oscuros, tinta oscura sobre fondos claros.
  const PALETTE = [
    { hex: '#14532d', name: 'Esmeralda oscuro', ink: 'gold' },
    { hex: '#1e4634', name: 'Verde bosque', ink: 'gold' },
    { hex: '#241f26', name: 'Negro', ink: 'gold' },
    { hex: '#5b2a52', name: 'Ciruela', ink: 'gold' },
    { hex: '#6b2237', name: 'Borgoña', ink: 'gold' },
    { hex: '#1f2a4a', name: 'Azul noche', ink: 'gold' },
    { hex: '#8a6591', name: 'Malva', ink: 'gold' },
    { hex: '#6b4a2f', name: 'Marrón cuero', ink: 'gold' },
    { hex: '#3a3f44', name: 'Gris pizarra', ink: 'gold' },
    { hex: '#c98a9b', name: 'Rosa hada', ink: 'dark' },
    { hex: '#b99a62', name: 'Dorado lunar', ink: 'dark' },
    { hex: '#7a8b6f', name: 'Verde salvia', ink: 'dark' },
  ];
  const SPINE_STYLES = [
    { id: 'plain', name: 'Liso' },
    { id: 'bands', name: 'Bandas doradas' },
    { id: 'minimal', name: 'Minimalista' },
  ];
  const paletteByHex = hex => PALETTE.find(c => c.hex === (hex || '').toLowerCase()) || PALETTE[0];
  const inkColor = hex => paletteByHex(hex).ink === 'dark' ? '#2a2118' : '#f2d492';

  // ---- Texto del lomo ----
  // A partir de SPINE_TITLE_MAX caracteres el título ya no cabe cómodo en
  // el lomo: el formulario ofrece escribir un texto corto para el lomo.
  const SPINE_TITLE_MAX = 20;
  const spineText = book => (book.spine_title && String(book.spine_title).trim()) || book.title;
  const spineSuggestion = title => {
    const words = String(title || '').trim().split(/\s+/).filter(Boolean);
    let out = '';
    for (const w of words) {
      const next = out ? out + ' ' + w : w;
      if (next.length > 18 && out) break;
      out = next;
    }
    return out;
  };
  const titleTooLong = title => [...String(title || '').trim()].length > SPINE_TITLE_MAX;
  function spineFit(text, maxPx, maxFs, minFs) {
    const len = Math.max(1, [...String(text ?? '')].length);
    // En vertical cada carácter ocupa ~0,6em de alto: se encoge la letra
    // para que quepa, con un mínimo legible; si aun así no cabe, el CSS
    // recorta con puntos suspensivos y nada se descuadra.
    return Math.max(minFs, Math.min(maxFs, Math.floor(maxPx / (len * 0.6))));
  }

  // ---- Carga ----
  async function loadAll() {
    root.innerHTML = `<div class="lecturas-loading"><span>✧</span><p>Abriendo la estantería…</p></div>`;
    try {
      const { data: books, error: booksError } = await supabase.from('reading_books').select('*').order('created_at', { ascending: true });
      if (booksError) throw booksError;
      const { data: entries, error: entriesError } = await supabase.from('reading_entries').select('*').order('sort_order', { ascending: true });
      if (entriesError) throw entriesError;
      state.books = books || [];
      state.entries = entries || [];
      state.tablesMissing = false;
    } catch (error) {
      // Las tablas aún no existen en Supabase: estantería vacía, sin romper nada.
      console.warn('Lecturas aún no está creado en la base de datos', error);
      state.books = [];
      state.entries = [];
      state.tablesMissing = true;
    }
    try {
      const { data: words, error: wordsError } = await supabase.from('dictionary_words').select('*').order('word', { ascending: true });
      if (wordsError) throw wordsError;
      state.words = words || [];
      state.dictionaryMissing = false;
    } catch (error) {
      // La tabla del diccionario aún no existe: el diccionario se muestra
      // vacío con su aviso, sin romper la estantería.
      console.warn('El diccionario aún no está creado en la base de datos', error);
      state.words = [];
      state.dictionaryMissing = true;
    }
    state.ready = true;
    // Las anotaciones de vocabulario de los libros se reúnen solas en el
    // diccionario la primera vez que se abre Lecturas (sin duplicar).
    await importVocabularyWords();
    render();
  }

  // ---- Diccionario: importar el vocabulario de los libros ----
  // Solo importa títulos que son una palabra suelta («perorar»): una
  // anotación titulada «Palabras y vocabulario» es una nota, no una
  // palabra, y no se importa. Si el contenido termina con la nota personal
  // «La encontré leyendo…», esa parte no es el significado: se queda solo
  // en el libro y el diccionario guarda el significado limpio.
  const WORD_LIKE = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ'-]+$/;
  function splitVocabularyMeaning(content) {
    const text = String(content || '').trim();
    if (!text) return '';
    const marker = 'La encontré leyendo';
    const i = text.indexOf(marker);
    return (i >= 0 ? text.slice(0, i) : text).trim();
  }
  async function importVocabularyWords() {
    if (state.dictionaryMissing || !state.entries.length) return;
    const known = new Set(state.words.map(w => String(w.word || '').trim().toLowerCase()));
    const seen = new Set();
    const pending = [];
    for (const e of state.entries) {
      if (e.entry_type !== 'vocabulary') continue;
      const word = String(e.title || '').trim();
      if (!WORD_LIKE.test(word)) continue;
      const key = word.toLowerCase();
      if (known.has(key) || seen.has(key)) continue;
      const meaning = splitVocabularyMeaning(e.content);
      if (!meaning) continue;
      seen.add(key);
      pending.push({ word, meaning, book_id: e.book_id || null, added_date: e.entry_date || null });
    }
    if (!pending.length) return;
    for (const row of pending) {
      try {
        const { error } = await supabase.from('dictionary_words').insert({ ...row, user_id: userId() });
        if (error) throw error;
      } catch (error) {
        console.warn('No se pudo importar la palabra al diccionario', row.word, error);
      }
    }
    try {
      const { data: words, error } = await supabase.from('dictionary_words').select('*').order('word', { ascending: true });
      if (!error) state.words = words || [];
    } catch (error) { console.warn('No se pudo releer el diccionario', error); }
  }

  function bookEntries(bookId) {
    return state.entries.filter(e => e.book_id === bookId).sort((a, b) => (a.sort_order - b.sort_order) || String(a.created_at).localeCompare(String(b.created_at)));
  }
  function bookProgress(book) {
    if (book.status === 'finished') return 100;
    const sessions = bookEntries(book.id).filter(e => e.entry_type === 'session' && typeof e.progress_to === 'number');
    if (!sessions.length) return 0;
    return Math.max(...sessions.map(s => s.progress_to));
  }
  function bookProgressLabel(book) {
    const p = bookProgress(book);
    return p > 0 ? `${p} %` : 'Sin empezar';
  }

  // ---- Render ----
  function shell(content) {
    return `<div class="lecturas-shell">
      <div class="lecturas-header">
        <div>
          <span class="lecturas-eyebrow">✧ Tu cuaderno de campo ✧</span>
          <h1>Lecturas</h1>
          <p>Los libros que vas leyendo, con tus reflexiones, anotaciones e ideas.</p>
        </div>
        <div class="lecturas-sigil">❦</div>
      </div>
      ${content}
    </div>`;
  }

  function tabsHtml(active) {
    return `<div class="lecturas-tabs" role="tablist">
      <button class="lecturas-tab${active === 'shelf' ? ' active' : ''}" data-action="show-shelf" role="tab">Estantería</button>
      <button class="lecturas-tab${active === 'dictionary' ? ' active' : ''}" data-action="show-dictionary" role="tab">Diccionario${state.words.length ? ` (${state.words.length})` : ''}</button>
    </div>`;
  }

  function spineHtml(book, size) {
    const ink = inkColor(book.color);
    const large = size === 'large';
    const text = spineText(book);
    const titleFs = spineFit(text, large ? 200 : 150, large ? 21 : 16, large ? 11 : 10);
    const authorFs = book.author ? spineFit(book.author, large ? 150 : 110, 10, 8) : 10;
    const cls = `lecturas-spine lecturas-spine-${book.spine_style || 'plain'}${large ? ' large' : ''}`;
    return `<div class="${cls}" style="background-color:${esc(book.color)};color:${ink}" role="button" tabindex="0" data-action="open-book" data-id="${book.id}" title="${esc(book.title)} — ${esc(book.author || '')}">
      <span class="lecturas-spine-title" style="font-size:${titleFs}px">${esc(text)}</span>
      ${book.spine_style !== 'minimal' && book.author ? `<span class="lecturas-spine-author" style="font-size:${authorFs}px">${esc(book.author)}</span>` : ''}
    </div>`;
  }

  function renderShelf() {
    const books = state.books;
    const shelf = books.length ? `<div class="lecturas-shelf-scroll"><div class="lecturas-shelf">
      ${books.map(b => `<div class="lecturas-shelf-book">
        ${spineHtml(b)}
        <span class="lecturas-shelf-caption">${esc(STATUS_LABELS[b.status] || 'Leyendo')} · ${esc(bookProgressLabel(b))}</span>
      </div>`).join('')}
    </div></div><div class="lecturas-shelf-board"></div>` : '';
    const empty = books.length ? '' : `<div class="lecturas-empty">Aún no hay libros en la estantería.<br>Añade el primero y empieza tu cuaderno de lectura.</div>`;
    const missing = state.tablesMissing ? `<p class="lecturas-note">La estantería aún no está creada en la base de datos. Cuando se cree, tus libros aparecerán aquí.</p>` : '';
    return `${tabsHtml('shelf')}${missing}
    <div class="lecturas-section-head">
      <div><h2>Tu estantería</h2><p>${books.length ? `${books.length} ${books.length === 1 ? 'libro' : 'libros'} en tu cuaderno` : 'Tu rincón de lectura'}</p></div>
      <button class="lecturas-btn primary" data-action="new-book">＋ Añadir libro</button>
    </div>
    ${shelf}${empty}`;
  }

  function entryMeta(entry) {
    const bits = [];
    if (entry.entry_date) bits.push(fmtDateShort(entry.entry_date));
    if (entry.entry_type === 'session' && typeof entry.progress_from === 'number' && typeof entry.progress_to === 'number') {
      bits.push(`${entry.progress_from}–${entry.progress_to} %`);
    }
    return bits.join(' · ');
  }

  function renderEntry(entry) {
    const meta = entryMeta(entry);
    return `<article class="lecturas-entry">
      ${entry.title ? `<h4>${esc(entry.title)}</h4>` : ''}
      ${meta ? `<p class="lecturas-entry-meta">${esc(meta)}</p>` : ''}
      ${entry.content ? `<div class="lecturas-entry-text">${esc(entry.content)}</div>` : ''}
      <div class="lecturas-inline-actions">
        <button class="lecturas-btn" data-action="edit-entry" data-id="${entry.id}">Editar</button>
        <button class="lecturas-btn danger" data-action="delete-entry" data-id="${entry.id}">Eliminar</button>
      </div>
    </article>`;
  }

  function renderBook() {
    const book = state.books.find(b => b.id === state.openBookId);
    if (!book) { state.view = 'shelf'; return renderShelf(); }
    const entries = bookEntries(book.id);
    const progress = bookProgress(book);
    const groups = TYPE_ORDER.map(type => ({ type, items: entries.filter(e => e.entry_type === type) })).filter(g => g.items.length);
    const dates = [book.started_date ? `Empezado el ${fmtDate(book.started_date)}` : null, book.finished_date ? `Terminado el ${fmtDate(book.finished_date)}` : null].filter(Boolean).join(' · ');
    return `<button class="lecturas-back" data-action="back-shelf">‹ Volver a la estantería</button>
    <div class="lecturas-book-head">
      ${spineHtml(book, 'large')}
      <div class="lecturas-book-info">
        <span class="lecturas-pill">${esc(STATUS_LABELS[book.status] || 'Leyendo')}</span>
        <h2>${esc(book.title)}</h2>
        ${book.author ? `<p class="lecturas-book-author">${esc(book.author)}</p>` : ''}
        ${book.device ? `<p class="lecturas-book-meta">Leyendo en ${esc(book.device)}</p>` : ''}
        ${dates ? `<p class="lecturas-book-meta">${esc(dates)}</p>` : ''}
        <div class="lecturas-progress" title="${progress} %"><div style="width:${progress}%"></div></div>
        <p class="lecturas-book-meta">${progress > 0 ? `Progreso: ${progress} %` : 'Aún no hay sesiones registradas'}</p>
        <div class="lecturas-inline-actions">
          <button class="lecturas-btn" data-action="edit-book" data-id="${book.id}">Editar libro</button>
          <button class="lecturas-btn danger" data-action="delete-book" data-id="${book.id}">Eliminar libro</button>
        </div>
      </div>
    </div>
    <div class="lecturas-add-card">
      <h3>Añadir una anotación</h3>
      <form id="lecturasEntryForm" data-book-id="${book.id}">
        <div class="lecturas-form-grid">
          <div class="lecturas-field"><label for="lecturasEntryType">Tipo de anotación</label>
            <select id="lecturasEntryType" name="entry_type">${TYPE_ORDER.map(t => `<option value="${t}">${TYPE_SINGULAR[t]}</option>`).join('')}</select>
          </div>
          <div class="lecturas-field"><label for="lecturasEntryTitle">Título (opcional)</label>
            <input id="lecturasEntryTitle" name="title" placeholder="Un título para esta nota…" autocomplete="off">
          </div>
          <div class="lecturas-field lecturas-session-only hidden"><label for="lecturasEntryDate">Fecha de la sesión</label>
            <input id="lecturasEntryDate" name="entry_date" type="date">
          </div>
          <div class="lecturas-field lecturas-session-only hidden"><label>Progreso (%)</label>
            <div class="lecturas-progress-fields">
              <input name="progress_from" type="number" min="0" max="100" placeholder="Desde" inputmode="numeric">
              <span>–</span>
              <input name="progress_to" type="number" min="0" max="100" placeholder="Hasta" inputmode="numeric">
            </div>
          </div>
          <div class="lecturas-field wide"><label for="lecturasEntryContent">Contenido</label>
            <textarea id="lecturasEntryContent" name="content" placeholder="Escribe aquí tu nota, tu cita, tu pregunta…"></textarea>
          </div>
        </div>
        <div class="lecturas-form-foot"><button class="lecturas-btn primary" type="submit">Añadir anotación</button></div>
      </form>
    </div>
    ${groups.length ? groups.map(g => `<section class="lecturas-group">
      <div class="lecturas-section-head"><div><h3>${esc(TYPE_GROUPS[g.type])}</h3><p>${g.items.length} ${g.items.length === 1 ? 'anotación' : 'anotaciones'}</p></div></div>
      <div class="lecturas-entry-list">${g.items.map(renderEntry).join('')}</div>
    </section>`).join('') : `<div class="lecturas-empty">Este libro aún no tiene anotaciones.<br>Empieza con una sesión de lectura, una cita o una pregunta.</div>`}`;
  }

  // ---- Diccionario personal ----
  function sortedWords() {
    return [...state.words].sort((a, b) => String(a.word || '').localeCompare(String(b.word || ''), 'es', { sensitivity: 'base' }));
  }
  function bookById(id) { return state.books.find(b => b.id === id); }

  function renderDictionary() {
    const words = sortedWords();
    const missing = state.dictionaryMissing
      ? `<p class="lecturas-note">El diccionario aún no está creado en la base de datos. Cuando se cree la tabla, las palabras de vocabulario de tus libros aparecerán aquí solas.</p>` : '';
    const form = state.dictionaryMissing ? '' : `<div class="lecturas-add-card">
      <h3>Añadir una palabra</h3>
      <form id="lecturasWordForm">
        <div class="lecturas-form-grid">
          <div class="lecturas-field"><label for="lecturasWordWord">Palabra</label>
            <input id="lecturasWordWord" name="word" required maxlength="100" placeholder="La palabra nueva…" autocomplete="off">
          </div>
          <div class="lecturas-field"><label for="lecturasWordBook">Libro donde la encontraste (opcional)</label>
            <select id="lecturasWordBook" name="book_id">
              <option value="">Sin libro concreto</option>
              ${state.books.map(b => `<option value="${b.id}">${esc(b.title)}</option>`).join('')}
            </select>
          </div>
          <div class="lecturas-field wide"><label for="lecturasWordMeaning">Significado</label>
            <textarea id="lecturasWordMeaning" name="meaning" required placeholder="Qué significa esta palabra…"></textarea>
          </div>
          <div class="lecturas-field wide"><label for="lecturasWordExample">Ejemplo o contexto (opcional)</label>
            <textarea id="lecturasWordExample" name="example" placeholder="La frase del libro donde apareció…"></textarea>
          </div>
        </div>
        <div class="lecturas-form-foot"><button class="lecturas-btn primary" type="submit">Añadir al diccionario</button></div>
      </form>
    </div>`;
    const list = words.length ? `<div class="lecturas-word-list">
      ${words.map(w => {
        const book = w.book_id ? bookById(w.book_id) : null;
        return `<button class="lecturas-word-row" data-action="open-word" data-id="${w.id}">
          <span class="lecturas-word-name">${esc(w.word)}</span>
          <span class="lecturas-word-meaning">${esc(w.meaning)}</span>
          ${book ? `<span class="lecturas-word-book">De «${esc(book.title)}»</span>` : ''}
        </button>`;
      }).join('')}
    </div>` : `<div class="lecturas-empty">Tu diccionario aún no tiene palabras.<br>Añade la primera cuando te encuentres una que te guste.</div>`;
    return `${tabsHtml('dictionary')}${missing}
    <div class="lecturas-section-head">
      <div><h2>Diccionario personal</h2><p>${words.length ? `${words.length} ${words.length === 1 ? 'palabra' : 'palabras'} que has aprendido leyendo` : 'Las palabras nuevas que vas aprendiendo al leer'}</p></div>
    </div>
    ${form}${list}`;
  }

  function renderWord() {
    const word = state.words.find(w => w.id === state.openWordId);
    if (!word) { state.view = 'dictionary'; return renderDictionary(); }
    const book = word.book_id ? bookById(word.book_id) : null;
    return `<button class="lecturas-back" data-action="back-dictionary">‹ Volver al diccionario</button>
    <div class="lecturas-word-detail">
      <span class="lecturas-pill">Diccionario personal</span>
      <h2>${esc(word.word)}</h2>
      <p class="lecturas-word-meaning-full">${esc(word.meaning)}</p>
      ${word.example ? `<div class="lecturas-word-example"><span>Ejemplo o contexto</span><p>${esc(word.example)}</p></div>` : ''}
      ${book ? `<p class="lecturas-book-meta">La encontraste en «${esc(book.title)}»${book.author ? `, de ${esc(book.author)}` : ''}</p>
      <div class="lecturas-inline-actions"><button class="lecturas-btn" data-action="open-book-from-word" data-id="${book.id}">Ver el libro</button></div>` : ''}
      ${word.added_date ? `<p class="lecturas-book-meta">Añadida el ${fmtDate(word.added_date)}</p>` : ''}
      <div class="lecturas-inline-actions">
        <button class="lecturas-btn" data-action="edit-word" data-id="${word.id}">Editar palabra</button>
        <button class="lecturas-btn danger" data-action="delete-word" data-id="${word.id}">Eliminar palabra</button>
      </div>
    </div>`;
  }

  function wordFormHtml(word) {
    return `<div class="lecturas-modal-backdrop" data-action="close-form">
      <section class="lecturas-modal lecturas-form-modal" data-stop>
        <div class="lecturas-book-top">
          <h2>Editar palabra</h2>
          <button class="lecturas-close" data-action="close-form" aria-label="Cerrar">×</button>
        </div>
        <form id="lecturasEditWordForm" data-id="${word.id}">
          ${word.added_date ? `<p class="lecturas-note">Añadida el ${fmtDate(word.added_date)}</p>` : ''}
          <div class="lecturas-form-grid">
            <div class="lecturas-field"><label for="lecturasEditWordWord">Palabra</label>
              <input id="lecturasEditWordWord" name="word" required maxlength="100" value="${esc(word.word)}" autocomplete="off">
            </div>
            <div class="lecturas-field"><label for="lecturasEditWordBook">Libro donde la encontraste (opcional)</label>
              <select id="lecturasEditWordBook" name="book_id">
                <option value="">Sin libro concreto</option>
                ${state.books.map(b => `<option value="${b.id}"${word.book_id === b.id ? ' selected' : ''}>${esc(b.title)}</option>`).join('')}
              </select>
            </div>
            <div class="lecturas-field wide"><label for="lecturasEditWordMeaning">Significado</label>
              <textarea id="lecturasEditWordMeaning" name="meaning" required>${esc(word.meaning)}</textarea>
            </div>
            <div class="lecturas-field wide"><label for="lecturasEditWordExample">Ejemplo o contexto (opcional)</label>
              <textarea id="lecturasEditWordExample" name="example">${esc(word.example || '')}</textarea>
            </div>
          </div>
          <div class="lecturas-form-foot">
            <button type="button" class="lecturas-btn" data-action="close-form">Cancelar</button>
            <button class="lecturas-btn primary" type="submit">Guardar cambios</button>
          </div>
        </form>
      </section>
    </div>`;
  }

  function render() {
    if (state.view === 'book') root.innerHTML = shell(renderBook());
    else if (state.view === 'word') root.innerHTML = shell(renderWord());
    else if (state.view === 'dictionary') root.innerHTML = shell(renderDictionary());
    else root.innerHTML = shell(renderShelf());
  }

  // ---- Formularios (libro) ----
  function bookFormHtml(book) {
    const b = book || { title: '', author: '', device: '', started_date: '', finished_date: '', status: 'reading', color: PALETTE[0].hex, spine_style: 'plain', spine_title: '' };
    const color = paletteByHex(b.color).hex;
    return `<div class="lecturas-modal-backdrop" data-action="close-form">
      <section class="lecturas-modal lecturas-form-modal" data-stop>
        <div class="lecturas-book-top">
          <h2>${book ? 'Editar libro' : 'Añadir un libro'}</h2>
          <button class="lecturas-close" data-action="close-form" aria-label="Cerrar">×</button>
        </div>
        <form id="lecturasBookForm" data-id="${book ? book.id : ''}">
          <div class="lecturas-form-grid">
            <div class="lecturas-field wide"><label for="lecturasBookTitle">Título</label>
              <input id="lecturasBookTitle" name="title" required maxlength="200" value="${esc(b.title)}" placeholder="El título del libro…" autocomplete="off">
            </div>
            <div class="lecturas-field wide${(titleTooLong(b.title) || b.spine_title) ? '' : ' hidden'}" id="lecturasSpineTitleField"><label for="lecturasBookSpineTitle">Qué quieres que ponga en el lomo</label>
              <input id="lecturasBookSpineTitle" name="spine_title" maxlength="60" value="${esc(b.spine_title || '')}" placeholder="p. ej. «${esc(spineSuggestion(b.title) || 'Nicolás San Norte')}»" autocomplete="off">
              <small>El título es demasiado largo para el lomo: escribe aquí una versión corta, que es lo que se verá en la estantería.</small>
            </div>
            <div class="lecturas-field"><label for="lecturasBookAuthor">Autor/a</label>
              <input id="lecturasBookAuthor" name="author" maxlength="200" value="${esc(b.author || '')}" placeholder="Quién lo escribió…" autocomplete="off">
            </div>
            <div class="lecturas-field"><label for="lecturasBookDevice">Dispositivo de lectura</label>
              <input id="lecturasBookDevice" name="device" maxlength="120" value="${esc(b.device || '')}" placeholder="Kobo, papel, móvil…" autocomplete="off">
            </div>
            <div class="lecturas-field"><label for="lecturasBookStart">Fecha de inicio</label>
              <input id="lecturasBookStart" name="started_date" type="date" value="${esc(b.started_date || '')}">
            </div>
            <div class="lecturas-field${b.status === 'finished' ? '' : ' hidden'}" id="lecturasBookEndField"><label for="lecturasBookEnd">Fecha de finalización</label>
              <input id="lecturasBookEnd" name="finished_date" type="date" value="${esc(b.finished_date || '')}">
            </div>
            <div class="lecturas-field wide"><label for="lecturasBookStatus">Estado</label>
              <select id="lecturasBookStatus" name="status">
                ${Object.entries(STATUS_LABELS).map(([v, l]) => `<option value="${v}"${b.status === v ? ' selected' : ''}>${l}</option>`).join('')}
              </select>
            </div>
            <div class="lecturas-field wide"><label>Color del lomo</label>
              <div class="lecturas-palette" id="lecturasPalette">
                ${PALETTE.map(c => `<button type="button" class="lecturas-swatch${c.hex === color ? ' selected' : ''}" data-action="pick-color" data-color="${c.hex}" style="background:${c.hex}" title="${esc(c.name)}" aria-label="${esc(c.name)}"></button>`).join('')}
              </div>
              <input type="hidden" name="color" id="lecturasBookColor" value="${color}">
              <small id="lecturasColorName">${esc(paletteByHex(color).name)}</small>
            </div>
            <div class="lecturas-field wide"><label>Diseño del lomo</label>
              <div class="lecturas-spine-picker" id="lecturasSpinePicker">
                ${SPINE_STYLES.map(s => `<button type="button" class="lecturas-spine-option${b.spine_style === s.id ? ' selected' : ''}" data-action="pick-spine" data-spine="${s.id}">${esc(s.name)}</button>`).join('')}
              </div>
              <input type="hidden" name="spine_style" id="lecturasBookSpine" value="${esc(b.spine_style || 'plain')}">
            </div>
            <div class="lecturas-field wide"><label>Vista previa del lomo</label>
              <div class="lecturas-preview" id="lecturasSpinePreview">${spinePreviewHtml(b.title || 'Título', b.author || '', color, b.spine_style || 'plain', b.spine_title || '')}</div>
            </div>
          </div>
          <div class="lecturas-form-foot">
            <button type="button" class="lecturas-btn" data-action="close-form">Cancelar</button>
            <button class="lecturas-btn primary" type="submit">${book ? 'Guardar cambios' : 'Añadir a la estantería'}</button>
          </div>
        </form>
      </section>
    </div>`;
  }

  function spinePreviewHtml(title, author, color, style, spineTitle) {
    const ink = inkColor(color);
    const text = (spineTitle && String(spineTitle).trim()) || title;
    const titleFs = spineFit(text, 200, 21, 11);
    const authorFs = author ? spineFit(author, 150, 10, 8) : 10;
    return `<div class="lecturas-spine lecturas-spine-${style}" style="background-color:${esc(color)};color:${ink}">
      <span class="lecturas-spine-title" style="font-size:${titleFs}px">${esc(text)}</span>
      ${style !== 'minimal' && author ? `<span class="lecturas-spine-author" style="font-size:${authorFs}px">${esc(author)}</span>` : ''}
    </div>`;
  }

  function entryFormHtml(entry) {
    const e = entry || {};
    const book = state.books.find(b => b.id === (entry ? entry.book_id : state.openBookId));
    return `<div class="lecturas-modal-backdrop" data-action="close-form">
      <section class="lecturas-modal lecturas-form-modal" data-stop>
        <div class="lecturas-book-top">
          <h2>Editar anotación</h2>
          <button class="lecturas-close" data-action="close-form" aria-label="Cerrar">×</button>
        </div>
        <form id="lecturasEditEntryForm" data-id="${entry.id}" data-book-id="${entry.book_id}">
          <p class="lecturas-note">En «${esc(book ? book.title : '')}» · ${esc(TYPE_SINGULAR[entry.entry_type] || entry.entry_type)}</p>
          <div class="lecturas-form-grid">
            <div class="lecturas-field"><label for="lecturasEditEntryTitle">Título (opcional)</label>
              <input id="lecturasEditEntryTitle" name="title" value="${esc(e.title || '')}" autocomplete="off">
            </div>
            ${entry.entry_type === 'session' ? `<div class="lecturas-field"><label for="lecturasEditEntryDate">Fecha de la sesión</label>
              <input id="lecturasEditEntryDate" name="entry_date" type="date" value="${esc(e.entry_date || '')}">
            </div>
            <div class="lecturas-field"><label>Progreso (%)</label>
              <div class="lecturas-progress-fields">
                <input name="progress_from" type="number" min="0" max="100" value="${e.progress_from ?? ''}" placeholder="Desde" inputmode="numeric">
                <span>–</span>
                <input name="progress_to" type="number" min="0" max="100" value="${e.progress_to ?? ''}" placeholder="Hasta" inputmode="numeric">
              </div>
            </div>` : ''}
            <div class="lecturas-field wide"><label for="lecturasEditEntryContent">Contenido</label>
              <textarea id="lecturasEditEntryContent" name="content">${esc(e.content || '')}</textarea>
            </div>
          </div>
          <div class="lecturas-form-foot">
            <button type="button" class="lecturas-btn" data-action="close-form">Cancelar</button>
            <button class="lecturas-btn primary" type="submit">Guardar cambios</button>
          </div>
        </form>
      </section>
    </div>`;
  }

  function openOverlay(html) { root.insertAdjacentHTML('beforeend', html); }
  function closeOverlays() { root.querySelectorAll('.lecturas-modal-backdrop').forEach(x => x.remove()); }

  // ---- Guardado ----
  function nullIfEmpty(v) { const t = String(v ?? '').trim(); return t === '' ? null : t; }
  function intIfPresent(v) { const t = String(v ?? '').trim(); if (t === '') return null; const n = Number(t); return Number.isInteger(n) ? n : null; }

  async function saveRecord(table, id, data) {
    const uid = userId();
    const query = id
      ? supabase.from(table).update(data).eq('id', id).eq('user_id', uid)
      : supabase.from(table).insert({ ...data, user_id: uid });
    const { error } = await query;
    if (error) throw error;
    await loadAll();
  }
  async function deleteRecord(table, id) {
    const uid = userId();
    const { error } = await supabase.from(table).delete().eq('id', id).eq('user_id', uid);
    if (error) throw error;
    await loadAll();
  }

  async function handleBookSubmit(form) {
    const data = new FormData(form);
    const status = data.get('status') || 'reading';
    const payload = {
      title: nullIfEmpty(data.get('title')),
      spine_title: nullIfEmpty(data.get('spine_title')),
      author: nullIfEmpty(data.get('author')),
      device: nullIfEmpty(data.get('device')),
      started_date: nullIfEmpty(data.get('started_date')),
      // La fecha de fin solo existe si el libro está terminado: si está
      // leyendo o en pausa se guarda vacía, no la de hoy ni ninguna otra.
      finished_date: status === 'finished' ? nullIfEmpty(data.get('finished_date')) : null,
      status,
      color: data.get('color') || PALETTE[0].hex,
      spine_style: data.get('spine_style') || 'plain',
    };
    if (!payload.title) { notify('Escribe al menos el título del libro'); return; }
    try {
      await saveRecord('reading_books', form.dataset.id || null, payload);
    } catch (error) {
      // La columna spine_title aún no existe (falta ejecutar el SQL de
      // Lecturas): se guarda el libro sin ella y el lomo usará el título.
      if (String(error?.message || '').includes('spine_title')) {
        const { spine_title, ...withoutSpine } = payload;
        await saveRecord('reading_books', form.dataset.id || null, withoutSpine);
      } else throw error;
    }
    closeOverlays();
    state.view = 'shelf';
    render();
    notify(form.dataset.id ? 'Libro actualizado ✧' : 'Libro añadido a tu estantería ✧');
  }

  async function handleEntrySubmit(form, isEdit) {
    const data = new FormData(form);
    const type = data.get('entry_type') || 'curiosity';
    const payload = {
      title: nullIfEmpty(data.get('title')),
      content: nullIfEmpty(data.get('content')),
      entry_date: type === 'session' ? nullIfEmpty(data.get('entry_date')) : undefined,
      progress_from: type === 'session' ? intIfPresent(data.get('progress_from')) : undefined,
      progress_to: type === 'session' ? intIfPresent(data.get('progress_to')) : undefined,
    };
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);
    if (isEdit) {
      await saveRecord('reading_entries', form.dataset.id, payload);
      closeOverlays();
      notify('Anotación actualizada ✧');
      return;
    }
    const bookId = form.dataset.bookId;
    const siblings = bookEntries(bookId);
    const sortOrder = siblings.length ? Math.max(...siblings.map(e => e.sort_order || 0)) + 10 : 10;
    await saveRecord('reading_entries', null, {
      ...payload, book_id: bookId, entry_type: type, sort_order: sortOrder,
    });
    render();
    notify('Anotación añadida a tu cuaderno ✧');
  }

  async function handleWordSubmit(form, isEdit) {
    const data = new FormData(form);
    const word = nullIfEmpty(data.get('word'));
    const meaning = nullIfEmpty(data.get('meaning'));
    if (!word) { notify('Escribe la palabra'); return; }
    if (!meaning) { notify('Escribe su significado'); return; }
    // Una palabra, una sola vez (sin distinguir mayúsculas y minúsculas).
    const clash = state.words.find(w => String(w.word || '').trim().toLowerCase() === word.toLowerCase() && (!isEdit || w.id !== form.dataset.id));
    if (clash) { notify(`«${clash.word}» ya está en tu diccionario`); return; }
    const payload = {
      word,
      meaning,
      example: nullIfEmpty(data.get('example')),
      book_id: nullIfEmpty(data.get('book_id')),
    };
    if (isEdit) {
      await saveRecord('dictionary_words', form.dataset.id, payload);
      closeOverlays();
      notify('Palabra actualizada ✧');
      return;
    }
    // La fecha la pone la base de datos (el día en que se añade).
    await saveRecord('dictionary_words', null, payload);
    render();
    notify('Palabra añadida a tu diccionario ✧');
  }

  // ---- Eventos ----
  root.addEventListener('change', e => {
    if (e.target.id === 'lecturasEntryType') {
      const isSession = e.target.value === 'session';
      root.querySelectorAll('.lecturas-session-only').forEach(x => x.classList.toggle('hidden', !isSession));
    }
    if (e.target.id === 'lecturasBookStatus') {
      const form = e.target.closest('form');
      if (!form) return;
      const isFinished = e.target.value === 'finished';
      const endField = form.querySelector('#lecturasBookEndField');
      if (endField) endField.classList.toggle('hidden', !isFinished);
      if (!isFinished) {
        // Al dejar de estar terminado, la fecha de fin se borra: no puede
        // quedar una fecha de hoy (ni de ningún día) en un libro leyendo.
        const endInput = form.querySelector('#lecturasBookEnd');
        if (endInput) endInput.value = '';
      }
    }
  });
  root.addEventListener('submit', async e => {
    if (e.target.id === 'lecturasBookForm') {
      e.preventDefault();
      const submit = e.target.querySelector('[type="submit"]'); submit.disabled = true;
      try { await handleBookSubmit(e.target); } catch (error) { console.error(error); notify('No se pudo guardar: ' + error.message); submit.disabled = false; }
      return;
    }
    if (e.target.id === 'lecturasEntryForm') {
      e.preventDefault();
      const submit = e.target.querySelector('[type="submit"]'); submit.disabled = true;
      try { await handleEntrySubmit(e.target, false); } catch (error) { console.error(error); notify('No se pudo guardar: ' + error.message); submit.disabled = false; }
      return;
    }
    if (e.target.id === 'lecturasEditEntryForm') {
      e.preventDefault();
      const submit = e.target.querySelector('[type="submit"]'); submit.disabled = true;
      try { await handleEntrySubmit(e.target, true); } catch (error) { console.error(error); notify('No se pudo guardar: ' + error.message); submit.disabled = false; }
      return;
    }
    if (e.target.id === 'lecturasWordForm') {
      e.preventDefault();
      const submit = e.target.querySelector('[type="submit"]'); submit.disabled = true;
      try { await handleWordSubmit(e.target, false); } catch (error) { console.error(error); notify('No se pudo guardar: ' + error.message); submit.disabled = false; }
      return;
    }
    if (e.target.id === 'lecturasEditWordForm') {
      e.preventDefault();
      const submit = e.target.querySelector('[type="submit"]'); submit.disabled = true;
      try { await handleWordSubmit(e.target, true); } catch (error) { console.error(error); notify('No se pudo guardar: ' + error.message); submit.disabled = false; }
    }
  });
  root.addEventListener('click', async e => {
    const stop = e.target.closest('[data-stop]');
    if (stop && e.target !== stop && !e.target.closest('[data-action]')) return;
    const b = e.target.closest('[data-action]');
    if (!b) return;
    const action = b.dataset.action, id = b.dataset.id;
    try {
      if (action === 'close-form') { if (e.target === b || b.classList.contains('lecturas-close') || b.classList.contains('lecturas-btn')) closeOverlays(); return; }
      if (action === 'show-shelf') { state.view = 'shelf'; state.openBookId = null; state.openWordId = null; state.fromDictionary = false; render(); return; }
      if (action === 'show-dictionary') { state.view = 'dictionary'; state.openBookId = null; state.openWordId = null; render(); return; }
      if (action === 'open-word') { state.view = 'word'; state.openWordId = id; render(); window.scrollTo({ top: 0 }); return; }
      if (action === 'back-dictionary') { state.view = 'dictionary'; state.openWordId = null; render(); return; }
      if (action === 'open-book-from-word') { state.view = 'book'; state.openBookId = id; state.fromDictionary = true; render(); window.scrollTo({ top: 0 }); return; }
      if (action === 'edit-word') {
        const word = state.words.find(x => x.id === id);
        if (word) { closeOverlays(); openOverlay(wordFormHtml(word)); }
        return;
      }
      if (action === 'delete-word') {
        const word = state.words.find(x => x.id === id);
        if (word && confirm(`¿Seguro que quieres eliminar «${word.word}» de tu diccionario? Esta acción no se puede deshacer.`)) {
          await deleteRecord('dictionary_words', id);
          state.view = 'dictionary'; state.openWordId = null; render();
          notify('Palabra eliminada');
        }
        return;
      }
      if (action === 'new-book') { openOverlay(bookFormHtml(null)); return; }
      if (action === 'open-book') { state.view = 'book'; state.openBookId = id; render(); window.scrollTo({ top: 0 }); return; }
      if (action === 'back-shelf') {
        state.openBookId = null;
        if (state.fromDictionary) { state.view = 'dictionary'; state.fromDictionary = false; }
        else state.view = 'shelf';
        render(); return;
      }
      if (action === 'edit-book') {
        const book = state.books.find(x => x.id === id);
        if (book) { closeOverlays(); openOverlay(bookFormHtml(book)); }
        return;
      }
      if (action === 'delete-book') {
        const book = state.books.find(x => x.id === id);
        if (book && confirm(`¿Seguro que quieres eliminar «${book.title}» y todas sus anotaciones? Esta acción no se puede deshacer.`)) {
          await deleteRecord('reading_books', id);
          state.view = 'shelf'; state.openBookId = null; state.fromDictionary = false; render();
          notify('Libro eliminado');
        }
        return;
      }
      if (action === 'edit-entry') {
        const entry = state.entries.find(x => x.id === id);
        if (entry) { closeOverlays(); openOverlay(entryFormHtml(entry)); }
        return;
      }
      if (action === 'delete-entry') {
        if (confirm('¿Seguro que quieres eliminar esta anotación? Esta acción no se puede deshacer.')) {
          await deleteRecord('reading_entries', id);
          notify('Anotación eliminada');
        }
        return;
      }
      if (action === 'pick-color') {
        const form = b.closest('form');
        form.querySelectorAll('.lecturas-swatch').forEach(x => x.classList.toggle('selected', x === b));
        form.querySelector('#lecturasBookColor').value = b.dataset.color;
        form.querySelector('#lecturasColorName').textContent = paletteByHex(b.dataset.color).name;
        updateSpinePreview(form);
        return;
      }
      if (action === 'pick-spine') {
        const form = b.closest('form');
        form.querySelectorAll('.lecturas-spine-option').forEach(x => x.classList.toggle('selected', x === b));
        form.querySelector('#lecturasBookSpine').value = b.dataset.spine;
        updateSpinePreview(form);
        return;
      }
    } catch (error) { console.error(error); notify('Ha ocurrido un error: ' + error.message); }
  });
  root.addEventListener('input', e => {
    const form = e.target.closest('#lecturasBookForm');
    if (!form) return;
    if (e.target.id === 'lecturasBookTitle') {
      // El campo del texto del lomo aparece cuando el título es
      // demasiado largo; si ya tiene un texto escrito, no se esconde.
      const field = form.querySelector('#lecturasSpineTitleField');
      const spineInput = form.querySelector('#lecturasBookSpineTitle');
      if (field) field.classList.toggle('hidden', !titleTooLong(e.target.value) && !(spineInput && spineInput.value));
    }
    if (['lecturasBookTitle', 'lecturasBookAuthor', 'lecturasBookSpineTitle'].includes(e.target.id)) updateSpinePreview(form);
  });

  function updateSpinePreview(form) {
    const preview = form.querySelector('#lecturasSpinePreview');
    if (!preview) return;
    const title = form.querySelector('#lecturasBookTitle').value.trim() || 'Título';
    const author = form.querySelector('#lecturasBookAuthor').value.trim();
    const color = form.querySelector('#lecturasBookColor').value;
    const style = form.querySelector('#lecturasBookSpine').value;
    const spineInput = form.querySelector('#lecturasBookSpineTitle');
    const spineTitle = spineInput ? spineInput.value : '';
    if (spineInput && !spineTitle) spineInput.placeholder = `p. ej. «${spineSuggestion(title) || 'Nicolás San Norte'}»`;
    preview.innerHTML = spinePreviewHtml(title, author, color, style, spineTitle);
  }

  return {
    async onOpen() { if (!state.ready) await loadAll(); else render(); },
    async refresh() { await loadAll(); },
    exportData() { return { reading_books: state.books, reading_entries: state.entries, dictionary_words: state.words }; },
  };
}
