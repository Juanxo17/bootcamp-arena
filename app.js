/* Bootcamp ARENA — cronograma interactivo
 * Fuente de verdad: data/cronograma.json
 * El modo edición guarda cambios en localStorage y permite descargar el JSON
 * actualizado para reemplazarlo en el repositorio.
 */
(() => {
  "use strict";

  const DATA_URL = "data/cronograma.json";
  const STORE_KEY = "bootcamp-arena:cronograma";
  const TIPOS = { teoria: "Sesión teórica", practica: "Sesión práctica" };
  const TIPO_ORDEN = ["teoria", "practica"];

  const state = {
    base: null,       // datos publicados
    data: null,       // datos en uso (publicados o locales)
    local: false,     // hay cambios locales
    view: "semanas",
    editing: false,
    selected: null,   // id de sesión
    adding: null,     // panel «Agregar sesión» abierto
    hidden: new Set() // módulos ocultos por filtro
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "style") node.style.cssText = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    }
    for (const c of children.flat()) {
      if (c === null || c === undefined || c === false) continue;
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return node;
  };

  /* ---------- Fechas ---------- */
  const parseDate = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const startOfWeek = (d) => { const x = new Date(d); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); x.setHours(0, 0, 0, 0); return x; };
  const today = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };
  const dayDiff = (a, b) => Math.round((b - a) / 86400000);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  const fmt = {
    long: new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long" }),
    longY: new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", year: "numeric" }),
    short: new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric" }),
    dm: new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short" })
  };
  const clean = (s) => s.replace(/\./g, "").replace(",", "");
  const longDate = (d) => cap(fmt.long.format(d).replace(",", ""));
  const shortDay = (d) => cap(clean(fmt.short.format(d)));
  const dm = (d) => clean(fmt.dm.format(d));

  /* ---------- Datos ---------- */
  const modById = (id) => state.data.modulos.find((m) => m.id === id);
  const sorted = () => [...state.data.sesiones].sort((a, b) => a.fecha.localeCompare(b.fecha) || TIPO_ORDEN.indexOf(a.tipo) - TIPO_ORDEN.indexOf(b.tipo));
  const sessionById = (id) => state.data.sesiones.find((s) => s.id === id);

  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }
  function saveLocal() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state.data)); state.local = true; }
    catch { setEditMsg("No se pudieron guardar los cambios en este navegador. Descargá el archivo antes de cerrar la página."); }
  }
  function clearLocal() { try { localStorage.removeItem(STORE_KEY); } catch { /* sin almacenamiento */ } state.local = false; }

  function weeksModel() {
    const ses = sorted();
    if (!ses.length) return { weeks: [], start: null };
    const first = startOfWeek(parseDate(ses[0].fecha));
    const last = startOfWeek(parseDate(ses[ses.length - 1].fecha));
    const count = dayDiff(first, last) / 7 + 1;
    const weeks = Array.from({ length: count }, (_, i) => ({ i, start: addDays(first, i * 7), sessions: [] }));
    for (const s of ses) {
      const idx = dayDiff(first, startOfWeek(parseDate(s.fecha))) / 7;
      weeks[idx].sessions.push(s);
    }
    return { weeks, start: first };
  }

  function nextSession() {
    const t = today();
    return sorted().find((s) => parseDate(s.fecha) >= t) || null;
  }

  function moduleWeeks(modId) {
    const { weeks } = weeksModel();
    return weeks.filter((w) => w.sessions.some((s) => s.modulo === modId)).map((w) => w.i + 1);
  }

  const listWords = (nums) => nums.length <= 1 ? String(nums[0] ?? "") : `${nums.slice(0, -1).join(", ")} y ${nums[nums.length - 1]}`;

  /* ---------- Render: encabezado ---------- */
  function renderBinds() {
    const b = state.data.bootcamp || {};
    document.querySelectorAll('[data-bind="organizacion"]').forEach((n) => { n.textContent = b.organizacion || n.textContent; });
    document.querySelectorAll('[data-bind="director"]').forEach((n) => { n.textContent = b.director || n.textContent; });

    const ses = sorted();
    const note = $("#nota-fechas");
    note.textContent = "";
    if (ses.length) {
      const { weeks } = weeksModel();
      const a = parseDate(ses[0].fecha), z = parseDate(ses[ses.length - 1].fecha);
      note.append(`Del ${fmt.longY.format(a)} al ${fmt.longY.format(z)}: ${ses.length} sesiones en ${weeks.length} semanas. `);
    }
    if (b.nota_fechas) note.append(b.nota_fechas);
    if (state.local) note.append(el("strong", {}, " Estás viendo cambios guardados en este navegador que aún no se han publicado."));
  }

  function renderNext() {
    const box = $("#next-body");
    const s = nextSession();
    box.textContent = "";
    if (!s) {
      $("#next").style.removeProperty("--next-color");
      box.append(el("p", { class: "next__empty" }, "No hay sesiones próximas en el cronograma."));
      return;
    }
    const m = modById(s.modulo);
    const d = parseDate(s.fecha);
    const diff = dayDiff(today(), d);
    const when = diff === 0 ? "Es hoy" : diff === 1 ? "Es mañana" : `Faltan ${diff} días`;
    $("#next").style.setProperty("--next-color", m?.color || "#B27A12");
    box.append(
      el("p", { class: "next__date" }, longDate(d)),
      el("p", { class: "next__meta" }, `${TIPOS[s.tipo] || "Sesión"} de ${m ? m.nombre : s.modulo}${s.parte ? `, ${s.parte.toLowerCase()}` : ""}`),
      el("p", { class: "next__count" }, when),
      el("button", { type: "button", class: "next__btn", onclick: () => { select(s.id); $("#cronograma").scrollIntoView(); } }, "Ver en el cronograma")
    );
  }

  /* ---------- Render: filtros ---------- */
  function renderFilters() {
    const box = $("#filters");
    box.textContent = "";
    for (const m of state.data.modulos) {
      const on = !state.hidden.has(m.id);
      box.append(el("button", {
        type: "button", class: "chip", style: `--c:${m.color}`, "aria-pressed": String(on),
        onclick: () => { on ? state.hidden.add(m.id) : state.hidden.delete(m.id); renderFilters(); renderBoard(); }
      }, el("span", { class: "chip__dot", "aria-hidden": "true" }), `M${m.capitulo} ${m.nombre}`));
    }
  }

  /* ---------- Render: tablero ---------- */
  const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const planDias = () => (state.data.plan && state.data.plan.dias) || [3, 6];
  // Fila (0 = primer día de clase, 1 = segundo) según el día de la semana de la sesión.
  function rowOf(s) {
    const wd = parseDate(s.fecha).getDay();
    const dias = planDias();
    let best = 0;
    dias.forEach((d, i) => { if (Math.abs(d - wd) < Math.abs(dias[best] - wd)) best = i; });
    return best;
  }

  function renderBoard() {
    const board = $("#board");
    board.textContent = "";
    if (!state.data.sesiones.length) {
      board.append(el("p", { style: "padding:1.5rem" }, "El cronograma no tiene sesiones. Activá el modo edición y usá «Agregar sesión» para crear la primera."));
      return;
    }
    if (state.view === "lista") return renderList(board);

    const { weeks, start } = weeksModel();
    const dias = planDias();
    const grid = el("div", { class: "weeks", style: `--cols:${weeks.length}` });
    const next = nextSession();
    const t = today();

    grid.append(el("div", { class: "weeks__corner" }));
    for (const w of weeks) {
      grid.append(el("div", { class: "weeks__head" },
        el("span", { class: "weeks__num" }, `Semana ${w.i + 1}`),
        el("span", { class: "weeks__range" }, `${dm(w.start)} – ${dm(addDays(w.start, 6))}`)));
    }

    // Banda de módulos: cada semana se divide en dos mitades (un día de clase cada una)
    grid.append(el("div", { class: "band__label" }, "Módulo"));
    const band = el("div", { class: "band", style: `grid-template-columns:repeat(${weeks.length * 2}, minmax(42px, 1fr))` });
    const runs = [];
    for (const w of weeks) {
      for (let half = 0; half < 2; half++) {
        const ses = w.sessions.find((x) => rowOf(x) === half);
        const mod = ses ? ses.modulo : null;
        const pos = w.i * 2 + half;
        const last = runs[runs.length - 1];
        if (mod && last && last.mod === mod && last.end === pos - 1) last.end = pos;
        else if (mod) runs.push({ mod, start: pos, end: pos });
      }
    }
    for (const r of runs) {
      const m = modById(r.mod);
      band.append(el("div", {
        class: `band__seg${state.hidden.has(r.mod) ? " is-dim" : ""}`,
        style: `--c:${m?.color || "#888"};grid-column:${r.start + 1} / ${r.end + 2}`,
        title: m ? `M${m.capitulo} ${m.nombre}` : r.mod
      }, m ? m.nombre : r.mod));
    }
    grid.append(band);

    // Filas por día de clase
    dias.forEach((dia, ri) => {
      const last = ri === dias.length - 1;
      grid.append(el("div", { class: `row__label${last ? " is-lastrow" : ""}` }, cap(DIAS[dia])));
      for (const w of weeks) {
        const cell = el("div", { class: `cell${last ? " is-lastrow" : ""}` });
        for (const s of w.sessions.filter((x) => rowOf(x) === ri)) cell.append(slot(s, next, t));
        grid.append(cell);
      }
    });

    if (start) {
      const offset = dayDiff(start, t);
      const total = weeks.length * 7;
      if (offset >= 0 && offset < total) {
        const frac = (offset + 0.5) / total;
        grid.append(el("div", { class: "today", style: `left:calc(84px + (100% - 84px) * ${frac})`, "aria-hidden": "true" },
          el("span", { class: "today__tag" }, "Hoy")));
      }
    }
    board.append(grid);
  }

  function slot(s, next, t) {
    const m = modById(s.modulo);
    const d = parseDate(s.fecha);
    const cls = ["slot"];
    if (d < t) cls.push("is-past");
    if (next && next.id === s.id) cls.push("is-next");
    if (state.hidden.has(s.modulo)) cls.push("is-dim");
    return el("button", {
      type: "button", class: cls.join(" "), style: `--c:${m?.color || "#888"}`,
      "aria-pressed": String(state.selected === s.id),
      "aria-label": `${TIPOS[s.tipo] || "Sesión"}, ${longDate(d)}, ${m ? m.nombre : s.modulo}`,
      onclick: () => select(s.id)
    },
      el("span", { class: "slot__day" }, shortDay(d)),
      el("span", { class: "slot__mod" }, s.tipo === "teoria" ? "Teoría" : s.tipo === "practica" ? "Práctica" : (TIPOS[s.tipo] || s.tipo)));
  }

  function renderList(board) {
    const table = el("table", { class: "list" },
      el("caption", { class: "sr-only" }, "Sesiones del bootcamp"),
      el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "Fecha"), el("th", { scope: "col" }, "Sesión"), el("th", { scope: "col" }, "Módulo"), el("th", { scope: "col" }, "Secciones"))));
    const body = el("tbody");
    const t = today();
    for (const s of sorted()) {
      const m = modById(s.modulo);
      const d = parseDate(s.fecha);
      const cls = ["list__row"];
      if (state.selected === s.id) cls.push("is-sel");
      if (state.hidden.has(s.modulo)) cls.push("is-dim");
      body.append(el("tr", { class: cls.join(" "), style: `--c:${m?.color || "#888"}${d < t ? ";opacity:.6" : ""}`, onclick: () => select(s.id) },
        el("td", {}, el("button", { type: "button", class: "list__btn", onclick: (e) => { e.stopPropagation(); select(s.id); } }, longDate(d))),
        el("td", {}, TIPOS[s.tipo] || s.tipo),
        el("td", {}, el("span", { class: "list__mod" }, `M${m ? m.capitulo : "?"} ${m ? m.nombre : s.modulo}${s.parte ? `, ${s.parte.toLowerCase()}` : ""}`)),
        el("td", {}, s.secciones.join(", "))));
    }
    table.append(body);
    board.append(table);
  }

  /* ---------- Render: detalle ---------- */
  function renderDetail() {
    const box = $("#detail");
    box.textContent = "";
    if (state.editing && state.adding) return renderAddPanel(box);
    const s = sessionById(state.selected);
    if (!s) {
      box.append(el("p", {}, "Elegí una sesión del cronograma para ver su contenido."));
      return;
    }
    if (state.editing) return renderForm(box, s);

    const m = modById(s.modulo);
    const d = parseDate(s.fecha);
    box.style.setProperty("--c", m?.color || "#888");
    box.append(
      el("p", { class: "detail__mod" }, `M${m ? m.capitulo : "?"} ${m ? m.nombre : s.modulo}${s.parte ? `, ${s.parte.toLowerCase()}` : ""}`),
      el("h3", { class: "detail__date" }, longDate(d)),
      el("p", { class: "detail__type" }, s.tipo === "practica" ? "Sesión práctica: desarrollo guiado de los notebooks." : s.tipo === "teoria" ? "Sesión teórica: presentación de los conceptos." : (TIPOS[s.tipo] || s.tipo))
    );
    if (s.secciones.length) {
      box.append(el("h4", { class: "detail__h" }, "Lectura previa"));
      const ul = el("ul", { class: "detail__secs" });
      for (const code of s.secciones) {
        const sec = m?.secciones.find((x) => x.codigo === code);
        ul.append(el("li", {}, el("span", { class: "detail__code" }, sec?.externa ? "Extra" : code), el("span", {}, sec ? sec.nombre : code)));
      }
      box.append(ul);
    }
    if (m?.url) box.append(el("a", { class: "detail__link", href: m.url, target: "_blank", rel: "noopener" }, `Abrir el capítulo ${m.capitulo} en ARENA`));

    const list = sorted();
    const i = list.findIndex((x) => x.id === s.id);
    box.append(el("div", { class: "detail__nav" },
      el("button", { type: "button", class: "btn btn--quiet", disabled: i <= 0, onclick: () => select(list[i - 1].id) }, "Sesión anterior"),
      el("button", { type: "button", class: "btn btn--quiet", disabled: i >= list.length - 1, onclick: () => select(list[i + 1].id) }, "Sesión siguiente")));
  }

  function renderForm(box, s) {
    const m = modById(s.modulo);
    box.style.setProperty("--c", m?.color || "#888");
    const update = (patch) => { Object.assign(s, patch); commit(); };

    const secBox = el("fieldset", { style: "border:0;padding:0;margin:0;display:grid;gap:.3rem" },
      el("legend", { style: "font-size:.875rem;color:var(--ink-2);margin-bottom:.3rem" }, "Secciones de la sesión"));
    for (const sec of m?.secciones || []) {
      const id = `sec-${s.id}-${sec.codigo}`;
      secBox.append(el("label", { for: id, style: "display:flex;gap:.5rem;align-items:baseline;color:var(--ink);font-size:.95rem" },
        el("input", {
          type: "checkbox", id, checked: s.secciones.includes(sec.codigo),
          onchange: (e) => {
            const set = new Set(s.secciones);
            e.target.checked ? set.add(sec.codigo) : set.delete(sec.codigo);
            update({ secciones: (m.secciones.map((x) => x.codigo)).filter((c) => set.has(c)) });
          }
        }), `${sec.externa ? "Extra" : sec.codigo} ${sec.nombre}`));
    }

    box.append(el("form", { class: "form", onsubmit: (e) => e.preventDefault() },
      el("h3", { class: "detail__date", style: "font-size:1.35rem" }, "Editar sesión"),
      el("label", {}, "Fecha", el("input", { type: "date", value: s.fecha, required: true, onchange: (e) => e.target.value && update({ fecha: e.target.value }) })),
      el("label", {}, "Tipo",
        el("select", { onchange: (e) => update({ tipo: e.target.value }) },
          ...Object.entries(TIPOS).map(([k, v]) => el("option", { value: k, selected: s.tipo === k }, v)))),
      el("label", {}, "Módulo",
        el("select", { onchange: (e) => update({ modulo: e.target.value, secciones: [] }) },
          ...state.data.modulos.map((x) => el("option", { value: x.id, selected: s.modulo === x.id }, `M${x.capitulo} ${x.nombre}`)))),
      el("label", {}, "Parte del módulo (opcional)",
        el("input", { type: "text", value: s.parte || "", placeholder: "Por ejemplo: Primera parte", onchange: (e) => update({ parte: e.target.value.trim() }) })),
      secBox,
      el("div", { class: "form__row" },
        el("button", { type: "button", class: "btn btn--danger", onclick: () => remove(s) }, "Eliminar sesión"))
    ));
  }

  /* ---------- Render: módulos y recursos ---------- */
  function renderModules() {
    const box = $("#modlist");
    box.textContent = "";
    for (const m of state.data.modulos) {
      const wk = moduleWeeks(m.id);
      const ses = sorted().filter((s) => s.modulo === m.id);
      const when = wk.length
        ? `${wk.length > 1 ? "Semanas" : "Semana"} ${listWords(wk)}, del ${dm(parseDate(ses[0].fecha))} al ${dm(parseDate(ses[ses.length - 1].fecha))}`
        : "Sin sesiones en el cronograma";
      box.append(el("li", { class: "mod", style: `--c:${m.color}` },
        el("span", { class: "mod__num", "aria-hidden": "true" }, String(m.capitulo)),
        el("div", {},
          el("h3", { class: "mod__name" }, el("span", { class: "sr-only" }, `Capítulo ${m.capitulo}: `), m.nombre),
          el("p", { class: "mod__when" }, when),
          el("p", { class: "mod__desc" }, m.descripcion),
          el("a", { class: "mod__link", href: m.url, target: "_blank", rel: "noopener" }, `Abrir el capítulo ${m.capitulo} en ARENA`)),
        el("ul", { class: "mod__secs", "aria-label": `Secciones de ${m.nombre}` },
          ...m.secciones.map((s) => el("li", {}, el("span", { class: "detail__code" }, s.externa ? "Extra" : s.codigo), el("span", {}, s.nombre))))
      ));
    }
  }

  function renderResources() {
    const box = $("#reslist");
    box.textContent = "";
    for (const r of state.data.recursos || []) {
      box.append(el("li", { class: "res" }, el("a", { href: r.url, target: "_blank", rel: "noopener" },
        el("span", { class: "res__name" }, r.nombre), el("span", { class: "res__desc" }, r.descripcion))));
    }
  }

  /* ---------- Acciones ---------- */
  function select(id) {
    state.adding = null;
    state.selected = id;
    renderBoard();
    renderDetail();
  }

  function commit() {
    saveLocal();
    renderAll();
  }

  function newId() {
    let n = state.data.sesiones.length + 1;
    while (sessionById(`s${String(n).padStart(2, "0")}`)) n++;
    return `s${String(n).padStart(2, "0")}`;
  }

  // Reacomoda el cronograma: cada módulo arranca un miércoles (primer día de clase)
  // y sus sesiones van seguidas; si un módulo termina en el primer día, el segundo
  // día de esa semana queda libre. Respeta las semanas de plan.saltar.
  function repack(perModule) {
    const dias = planDias();
    const skip = new Set((state.data.plan && state.data.plan.saltar) || []);
    const first = sorted()[0];
    let week = startOfWeek(parseDate((state.data.plan && state.data.plan.inicio) || (first ? first.fecha : toISO(today()))));
    for (const m of state.data.modulos) {
      const own = perModule[m.id] || [];
      if (!own.length) continue;
      let half = 0;
      for (const ses of own) {
        while (skip.has(toISO(week))) week = addDays(week, 7);
        ses.fecha = toISO(addDays(week, dias[half] - 1));
        half++;
        if (half === dias.length) { half = 0; week = addDays(week, 7); }
      }
      if (half !== 0) week = addDays(week, 7);
    }
  }

  function byModule(data) {
    const map = {};
    for (const m of data.modulos) map[m.id] = [];
    [...data.sesiones].sort((a, b) => a.fecha.localeCompare(b.fecha) || TIPO_ORDEN.indexOf(a.tipo) - TIPO_ORDEN.indexOf(b.tipo))
      .forEach((x) => (map[x.modulo] = map[x.modulo] || []).push(x));
    return map;
  }

  // Inserta una sesión en la posición k dentro de su módulo y reacomoda.
  function insertInModule(ses, k) {
    const map = byModule(state.data);
    const own = map[ses.modulo] || (map[ses.modulo] = []);
    own.splice(Math.min(k, own.length), 0, ses);
    state.data.sesiones.push(ses);
    repack(map);
  }

  // Simula la inserción para mostrar la fecha resultante y cuántas sesiones cambian.
  function previewInsert(modulo, k, tipo) {
    const saved = state.data;
    const clone = structuredClone(saved);
    state.data = clone;
    const before = new Map(clone.sesiones.map((x) => [x.id, x.fecha]));
    const ses = { id: "__nueva__", fecha: "", tipo, modulo, parte: "", secciones: [] };
    insertInModule(ses, k);
    const moved = clone.sesiones.filter((x) => before.has(x.id) && before.get(x.id) !== x.fecha).length;
    state.data = saved;
    return { fecha: ses.fecha, moved };
  }

  function addSession() {
    if (!state.editing) return;
    state.adding = { modulo: state.data.modulos[0].id, pos: null };
    state.selected = null;
    renderBoard();
    renderDetail();
    $("#detail").scrollIntoView({ block: "nearest" });
  }

  function renderAddPanel(box) {
    const a = state.adding;
    const mod = modById(a.modulo);
    const own = byModule(state.data)[a.modulo] || [];
    if (a.pos === null || a.pos > own.length) a.pos = own.length;
    if (!a.tipo) a.tipo = own.length && own[own.length - 1].tipo === "teoria" ? "practica" : "teoria";
    const pv = previewInsert(a.modulo, a.pos, a.tipo);
    box.style.setProperty("--c", mod?.color || "#888");

    const label = (f) => `${shortDay(parseDate(f))} ${dm(parseDate(f)).replace(/^\d+ (de )?/, "")}`;
    const opts = own.map((x, i) => el("button", {
      type: "button", class: "pick", "aria-pressed": String(a.pos === i),
      onclick: () => { a.pos = i; renderDetail(); }
    }, `Antes del ${label(x.fecha)}`));
    opts.push(el("button", {
      type: "button", class: "pick", "aria-pressed": String(a.pos === own.length),
      onclick: () => { a.pos = own.length; renderDetail(); }
    }, "Al final del módulo"));

    box.append(el("div", { class: "form" },
      el("h3", { class: "detail__date", style: "font-size:1.35rem" }, "Agregar sesión"),
      el("label", {}, "Módulo",
        el("select", { onchange: (e) => { a.modulo = e.target.value; a.pos = null; a.tipo = null; renderDetail(); } },
          ...state.data.modulos.map((m) => el("option", { value: m.id, selected: m.id === a.modulo }, `M${m.capitulo} ${m.nombre}`)))),
      el("fieldset", { class: "picks" }, el("legend", {}, "Dónde va la sesión nueva"), ...opts),
      el("label", {}, "Tipo",
        el("select", { onchange: (e) => { a.tipo = e.target.value; renderDetail(); } },
          ...Object.entries(TIPOS).map(([k, v]) => el("option", { value: k, selected: a.tipo === k }, v)))),
      el("p", { class: "form__hint", role: "status" },
        `Queda el ${longDate(parseDate(pv.fecha)).toLowerCase()}.${pv.moved ? ` ${pv.moved === 1 ? "Cambia la fecha de 1 sesión" : `Cambia la fecha de ${pv.moved} sesiones`}; cada módulo sigue empezando un miércoles.` : ""}`),
      el("div", { class: "form__row" },
        el("button", { type: "button", class: "btn btn--primary", onclick: () => {
          const ses = { id: newId(), fecha: "", tipo: a.tipo, modulo: a.modulo, parte: "Sesión adicional", secciones: [] };
          insertInModule(ses, a.pos);
          state.adding = null;
          state.selected = ses.id;
          commit();
          setEditMsg(`Sesión agregada el ${longDate(parseDate(ses.fecha)).toLowerCase()}. Elegí sus secciones en el panel de la derecha.`);
        } }, "Agregar sesión"),
        el("button", { type: "button", class: "btn", onclick: () => { state.adding = null; state.selected = (nextSession() || sorted()[0])?.id || null; renderBoard(); renderDetail(); } }, "Cancelar"))
    ));
  }

  function remove(s) {
    state.data.sesiones = state.data.sesiones.filter((x) => x.id !== s.id);
    repack(byModule(state.data));
    state.selected = (sorted().find((x) => x.modulo === s.modulo) || sorted()[0])?.id || null;
    commit();
    setEditMsg(`Se eliminó la sesión del ${longDate(parseDate(s.fecha)).toLowerCase()} y el cronograma se reacomodó. Si fue un error, usá «Descartar cambios».`);
  }

  function exportJSON() {
    const out = { ...state.data, actualizado: toISO(today()), sesiones: sorted() };
    download("cronograma.json", JSON.stringify(out, null, 2) + "\n", "application/json");
    setEditMsg("Copia descargada. Para publicar los cambios usá «Guardar para todos».");
  }

  function resetLocal() {
    clearLocal();
    state.adding = null;
    state.data = structuredClone(state.base);
    state.selected = (nextSession() || sorted()[0])?.id || null;
    renderAll();
    setEditMsg("Se descartaron los cambios. Estás viendo el cronograma publicado.");
  }

  /* ---------- Duración por módulo ---------- */
  function chunk(list, n) {
    const out = [];
    let i = 0;
    for (let k = 0; k < n; k++) {
      const size = Math.ceil((list.length - i) / (n - k));
      out.push(list.slice(i, i + size));
      i += size;
    }
    return out;
  }

  // Recalcula todas las sesiones a partir de data.plan y de las semanas de cada módulo.
  function generarCronograma(data) {
    const plan = data.plan || { inicio: toISO(startOfWeek(today())), dias: [3, 6], saltar: [] };
    const skip = new Set(plan.saltar || []);
    let week = startOfWeek(parseDate(plan.inicio));
    let n = 1;
    const id = () => `s${String(n++).padStart(2, "0")}`;
    const sesiones = [];
    for (const m of data.modulos) {
      const semanas = Math.max(1, Math.min(12, Number(m.semanas) || 1));
      const grupos = chunk(m.secciones, semanas);
      for (let w = 0; w < semanas; w++) {
        while (skip.has(toISO(week))) week = addDays(week, 7);
        const g = grupos[w] || [];
        const parte = `Semana ${w + 1} de ${semanas}`;
        sesiones.push({ id: id(), fecha: toISO(addDays(week, plan.dias[0] - 1)), tipo: "teoria", modulo: m.id, parte, secciones: g.map((s) => s.codigo) });
        sesiones.push({ id: id(), fecha: toISO(addDays(week, plan.dias[1] - 1)), tipo: "practica", modulo: m.id, parte, secciones: g.filter((s) => !s.externa).map((s) => s.codigo) });
        week = addDays(week, 7);
      }
    }
    data.sesiones = sesiones;
  }

  function renderPlan() {
    const box = $("#plan-fields");
    if (!box) return;
    box.textContent = "";
    const plan = state.data.plan || {};
    box.append(el("label", {}, "Semana de inicio",
      el("input", { type: "date", id: "plan-inicio", value: plan.inicio || toISO(startOfWeek(today())), required: true })));
    for (const m of state.data.modulos) {
      const actual = new Set(state.data.sesiones.filter((s) => s.modulo === m.id).map((s) => toISO(startOfWeek(parseDate(s.fecha))))).size;
      box.append(el("label", {}, `M${m.capitulo} ${m.nombre}`,
        el("input", { type: "number", min: "1", max: "12", step: "1", "data-mod": m.id, value: String(m.semanas || actual || 1), required: true })));
    }
  }

  function reorganize(e) {
    e.preventDefault();
    const inicio = $("#plan-inicio").value;
    if (!inicio) { setEditMsg("Elegí la semana de inicio."); return; }
    state.data.plan = { dias: [3, 6], saltar: [], ...(state.data.plan || {}), inicio: toISO(startOfWeek(parseDate(inicio))) };
    document.querySelectorAll("#plan-fields input[data-mod]").forEach((inp) => {
      const m = modById(inp.dataset.mod);
      if (m) m.semanas = Math.max(1, Math.min(12, parseInt(inp.value, 10) || 1));
    });
    generarCronograma(state.data);
    state.selected = sorted()[0]?.id || null;
    commit();
    const sesiones = sorted();
    setEditMsg(`Cronograma reorganizado: ${sesiones.length} sesiones, del ${longDate(parseDate(sesiones[0].fecha)).toLowerCase()} al ${longDate(parseDate(sesiones[sesiones.length - 1].fecha)).toLowerCase()}. Revisalo y usá «Guardar para todos» para publicarlo.`);
  }

  async function saveShared(e) {
    e.preventDefault();
    const clave = $("#save-clave").value;
    const autor = $("#save-autor").value.trim();
    if (!clave) { setEditMsg("Escribí la clave de edición para guardar."); $("#save-clave").focus(); return; }
    const btn = $("#btn-save");
    btn.disabled = true;
    btn.textContent = "Guardando…";
    setEditMsg("Guardando el cronograma…");
    try {
      const res = await fetch("api/guardar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clave, autor, data: { ...state.data, sesiones: sorted() } })
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 404) throw new Error("El guardado compartido no está disponible en esta versión del sitio. Usá «Descargar copia».");
        throw new Error(body.error || `No se pudo guardar (${res.status}).`);
      }
      state.base = body.data || structuredClone(state.data);
      state.data = structuredClone(state.base);
      clearLocal();
      $("#save-clave").value = "";
      renderAll();
      setEditMsg("Guardado para todos. El sitio publica la nueva versión en uno o dos minutos.");
    } catch (err) {
      setEditMsg(err.message || "No se pudo guardar. Revisá la conexión y volvé a intentarlo.");
    } finally {
      btn.disabled = false;
      btn.textContent = "Guardar para todos";
    }
  }

  function countChanges() {
    if (!state.base || !state.data) return 0;
    const key = (x) => JSON.stringify([x.fecha, x.tipo, x.modulo, x.parte, x.secciones]);
    const before = new Map(state.base.sesiones.map((x) => [x.id, key(x)]));
    const after = new Map(state.data.sesiones.map((x) => [x.id, key(x)]));
    let n = 0;
    for (const [id, k] of after) if (before.get(id) !== k) n++;
    for (const id of before.keys()) if (!after.has(id)) n++;
    const meta = (d) => JSON.stringify([d.plan || null, d.modulos.map((m) => m.semanas || null)]);
    if (meta(state.base) !== meta(state.data)) n++;
    return n;
  }

  function renderDraft() {
    const bar = $("#draftbar");
    const n = state.local ? countChanges() : 0;
    bar.hidden = n === 0;
    $("#draft-count").textContent = n === 1 ? "Borrador sin publicar: 1 cambio." : `Borrador sin publicar: ${n} cambios en el cronograma.`;
  }

  function setEditMsg(msg) { $("#edit-msg").textContent = msg; }

  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = el("a", { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportICS() {
    const esc = (t) => String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Semillero IA//Bootcamp ARENA//ES", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Bootcamp ARENA"];
    for (const s of sorted().filter((x) => !state.hidden.has(x.modulo))) {
      const m = modById(s.modulo);
      const d = parseDate(s.fecha);
      const secs = s.secciones.map((c) => { const sec = m?.secciones.find((x) => x.codigo === c); return sec ? `${sec.externa ? "Extra" : c} ${sec.nombre}` : c; });
      lines.push(
        "BEGIN:VEVENT",
        `UID:${s.id}-${s.fecha}@bootcamp-arena`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${s.fecha.replace(/-/g, "")}`,
        `DTEND;VALUE=DATE:${toISO(addDays(d, 1)).replace(/-/g, "")}`,
        `SUMMARY:${esc(`Bootcamp ARENA: ${TIPOS[s.tipo] || "Sesión"}, ${m ? m.nombre : s.modulo}`)}`,
        `DESCRIPTION:${esc(`Lectura previa: ${secs.join("; ")}${m?.url ? `\nMaterial: ${m.url}` : ""}`)}`,
        "END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    download("bootcamp-arena.ics", lines.join("\r\n") + "\r\n", "text/calendar");
  }

  /* ---------- Render general ---------- */
  function renderAll() {
    renderBinds();
    renderNext();
    renderFilters();
    renderBoard();
    renderDetail();
    renderModules();
    renderResources();
    renderPlan();
    renderDraft();
    $("#editbar").hidden = !state.editing;
  }

  function bind() {
    document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
      state.view = b.dataset.view;
      document.querySelectorAll("[data-view]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      renderBoard();
    }));
    $("#btn-edit").addEventListener("click", (e) => {
      state.editing = !state.editing;
      state.adding = null;
      e.currentTarget.setAttribute("aria-pressed", String(state.editing));
      e.currentTarget.textContent = state.editing ? "Terminar edición" : "Editar cronograma";
      if (!state.selected) state.selected = sorted()[0]?.id || null;
      renderAll();
    });
    $("#btn-add").addEventListener("click", addSession);
    $("#btn-export").addEventListener("click", exportJSON);
    $("#btn-reset").addEventListener("click", resetLocal);
    $("#btn-ics").addEventListener("click", exportICS);
    $("#save-form").addEventListener("submit", saveShared);
    $("#plan").addEventListener("submit", reorganize);
    $("#draft-save").addEventListener("click", () => {
      if (!state.editing) $("#btn-edit").click();
      $("#save-form").scrollIntoView({ block: "center" });
      $("#save-clave").focus();
    });
    $("#draft-discard").addEventListener("click", resetLocal);
  }

  async function init() {
    bind();
    try {
      const res = await fetch(DATA_URL, { cache: "no-cache" });
      if (!res.ok) throw new Error(res.status);
      state.base = await res.json();
    } catch {
      $("#next-body").textContent = "";
      $("#next-body").append(el("p", { class: "next__empty" }, "No se pudo cargar el cronograma. Recargá la página."));
      $("#board").append(el("p", { style: "padding:1.5rem" }, "No se pudo cargar data/cronograma.json. Si abriste el archivo index.html directamente, servilo con un servidor local (por ejemplo: npx serve)."));
      return;
    }
    const local = loadLocal();
    state.data = local || structuredClone(state.base);
    state.local = Boolean(local);
    state.selected = (nextSession() || sorted()[0])?.id || null;
    renderAll();
  }

  init();
})();
