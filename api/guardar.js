// Función de Vercel: guarda el cronograma editado en el repositorio de GitHub.
// Al hacer commit de data/cronograma.json, Vercel vuelve a publicar el sitio.
//
// Variables de entorno (configurarlas en Vercel, nunca en el código):
//   GITHUB_TOKEN   Token de GitHub con permiso de escritura de contenido solo sobre este repositorio.
//   EDIT_PASSWORD  Clave de edición que se comparte con los monitores.
//   GITHUB_REPO    Opcional. Por defecto "Juanxo17/bootcamp-arena".
//   GITHUB_BRANCH  Opcional. Por defecto "main".

const crypto = require("crypto");

const FILE_PATH = "data/cronograma.json";
const MAX_BYTES = 200 * 1024;
const TIPOS = new Set(["teoria", "practica"]);

function sameSecret(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function validate(data) {
  if (!data || typeof data !== "object") return "El cronograma no es un objeto válido.";
  if (!Array.isArray(data.modulos) || !data.modulos.length) return "Faltan los módulos.";
  if (!Array.isArray(data.sesiones)) return "Faltan las sesiones.";
  const mods = new Map(data.modulos.map((m) => [m.id, new Set((m.secciones || []).map((s) => s.codigo))]));
  const ids = new Set();
  for (const s of data.sesiones) {
    if (!s || typeof s !== "object") return "Hay una sesión con formato inválido.";
    if (typeof s.id !== "string" || !s.id || ids.has(s.id)) return "Hay sesiones sin identificador o con identificador repetido.";
    ids.add(s.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.fecha || "") || Number.isNaN(Date.parse(s.fecha))) return `La sesión ${s.id} tiene una fecha inválida.`;
    if (!TIPOS.has(s.tipo)) return `La sesión ${s.id} tiene un tipo inválido.`;
    if (!mods.has(s.modulo)) return `La sesión ${s.id} apunta a un módulo que no existe.`;
    if (typeof s.parte !== "string") return `La sesión ${s.id} tiene una parte inválida.`;
    if (!Array.isArray(s.secciones) || s.secciones.some((c) => !mods.get(s.modulo).has(c))) return `La sesión ${s.id} tiene secciones que no son de su módulo.`;
  }
  return null;
}

async function gh(path, token, init = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "bootcamp-arena",
      ...(init.headers || {})
    }
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Usá POST para guardar el cronograma." });
  }

  const { GITHUB_TOKEN, EDIT_PASSWORD } = process.env;
  const repo = process.env.GITHUB_REPO || "Juanxo17/bootcamp-arena";
  const branch = process.env.GITHUB_BRANCH || "main";
  if (!GITHUB_TOKEN || !EDIT_PASSWORD) {
    return res.status(500).json({ error: "El guardado no está configurado. Faltan GITHUB_TOKEN o EDIT_PASSWORD en Vercel." });
  }

  let payload = req.body;
  if (typeof payload === "string") {
    try { payload = JSON.parse(payload); } catch { return res.status(400).json({ error: "La solicitud no es JSON válido." }); }
  }
  const { clave, autor, data } = payload || {};

  if (!clave || !sameSecret(clave, EDIT_PASSWORD)) {
    return res.status(401).json({ error: "La clave de edición no es correcta." });
  }

  const problem = validate(data);
  if (problem) return res.status(400).json({ error: problem });

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const out = { ...data, actualizado: today, sesiones: [...data.sesiones].sort((a, b) => a.fecha.localeCompare(b.fecha)) };
  const text = JSON.stringify(out, null, 2) + "\n";
  if (Buffer.byteLength(text) > MAX_BYTES) return res.status(413).json({ error: "El cronograma es demasiado grande." });

  const current = await gh(`/repos/${repo}/contents/${FILE_PATH}?ref=${encodeURIComponent(branch)}`, GITHUB_TOKEN);
  if (!current.ok) {
    return res.status(502).json({ error: `No se pudo leer el cronograma en GitHub (${current.status}). Revisá el token y el nombre del repositorio.` });
  }

  const nombre = String(autor || "").replace(/[\r\n]/g, " ").trim().slice(0, 60);
  const put = await gh(`/repos/${repo}/contents/${FILE_PATH}`, GITHUB_TOKEN, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `Actualizar cronograma desde la página${nombre ? ` (${nombre})` : ""}`,
      content: Buffer.from(text, "utf8").toString("base64"),
      sha: current.body.sha,
      branch
    })
  });
  if (!put.ok) {
    const conflict = put.status === 409 || put.status === 422;
    return res.status(conflict ? 409 : 502).json({
      error: conflict
        ? "Alguien guardó cambios al mismo tiempo. Recargá la página y volvé a intentarlo."
        : `GitHub rechazó el guardado (${put.status}).`
    });
  }

  return res.status(200).json({ ok: true, commit: put.body.commit && put.body.commit.html_url, data: out });
};
