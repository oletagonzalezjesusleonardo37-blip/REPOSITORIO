const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];

const categoryNames = { all: "Todos", basicos: "Básicos", selectividad: "Selectividad", for: "Ciclos For", while: "Ciclos While", dowhile: "Do While", arreglos: "Arreglos", listas: "Listas" };

let catalog = window.CATALOGO || { js: [], java: [] };   // respaldo; se actualiza desde proyectos.json
let activeLang = "js", activeCategory = "all", searchTerm = "", currentProject = null, currentCode = "";

const isJs = p => p.language === "JavaScript";
const runUrl = p => isJs(p) ? p.file : `ejecutar.html?file=${encodeURIComponent(p.file)}`;
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function init() {
  render();
  try {
    const res = await fetch("proyectos.json");
    if (res.ok) { const data = await res.json(); if (data && (data.js || data.java)) { catalog = data; render(); } }
  } catch (e) { /* se usa el respaldo */ }
}

function syncCategories() {
  const list = catalog[activeLang] || [];
  $$(".category-filters .filter").forEach(b => { const c = b.dataset.category; b.style.display = (c === "all" || list.some(p => p.category === c)) ? "" : "none"; });
}

function render() {
  syncCategories();
  const list = catalog[activeLang] || [];
  const filtered = list.filter(p => {
    const okCat = activeCategory === "all" || p.category === activeCategory;
    const okSearch = !searchTerm || p.title.toLowerCase().includes(searchTerm) || p.description.toLowerCase().includes(searchTerm);
    return okCat && okSearch;
  });
  const grid = $("#project-grid");
  if (!filtered.length) { grid.innerHTML = '<div class="empty">No hay proyectos en esta categoría o que coincidan con tu búsqueda.</div>'; return; }

  // Con «Todos» se agrupan por apartado, en orden
  const groups = activeCategory === "all"
    ? Object.keys(categoryNames).filter(c => c !== "all").map(c => [c, filtered.filter(p => p.category === c)]).filter(g => g[1].length)
    : [[activeCategory, filtered]];

  grid.innerHTML = groups.map(([cat, items]) => `
    ${activeCategory === "all" ? `<h3 class="group-title">${categoryNames[cat]} <span class="muted">· ${items.length}</span></h3>` : ""}
    <div class="group-grid">${items.map(p => `
      <article class="project-card lang-${activeLang}">
        <span class="eyebrow">${categoryNames[p.category] || p.category} · ${p.language}</span>
        <h3>${escapeHtml(p.title)}</h3>
        <p>${escapeHtml(p.description)}</p>
        <div class="card-bottom">
          <button class="small-btn" data-details="${p.id}">Ver detalles</button>
          <a class="small-btn primary ${isJs(p) ? "" : "run-link"}" href="${runUrl(p)}" target="_blank" rel="noopener">▶ Ejecutar</a>
          <a class="small-btn" href="#" data-dl="${p.file}">Descargar</a>
        </div>
      </article>`).join("")}</div>`).join("");

  $$("[data-details]").forEach(btn => btn.addEventListener("click", () => openProject(btn.dataset.details)));
}

async function openProject(id, tab = "detalles") {
  const p = (catalog[activeLang] || []).find(x => x.id === id);
  if (!p) return;
  currentProject = p;
  $("#modal-category").textContent = `${p.language} · ${categoryNames[p.category] || p.category}`;
  $("#modal-title").textContent = p.title;
  $("#modal-description").textContent = p.description;
  const name = p.file.split("/").pop();
  $("#modal-download").href = "#"; $("#modal-download").dataset.dl = p.file;
  $("#modal-run").href = runUrl(p); $("#modal-run").classList.toggle("run-link", !isJs(p));
  $("#code-filename").textContent = name;
  $("#modal-code").textContent = "Cargando código…";
  currentCode = (window.FUENTES && window.FUENTES[p.file]) || "";
  if (!currentCode) { try { const r = await fetch(p.file); if (r.ok) currentCode = await r.text(); } catch (e) {} }
  $("#modal-code").textContent = currentCode || "// No se pudo cargar el archivo fuente.";
  switchTab(tab);
  $("#project-modal").classList.add("open");
  $("#modal-close").focus();
}

function switchTab(name) {
  $$(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  $$(".tab-content").forEach(c => c.classList.toggle("active", c.id === `tab-${name}`));
}
function closeModal() { $("#project-modal").classList.remove("open"); currentProject = null; }

async function copyCode() {
  if (!currentCode) return;
  try { await navigator.clipboard.writeText(currentCode); const b = $("#btn-copy-code"), o = b.textContent; b.textContent = "¡Copiado!"; setTimeout(() => b.textContent = o, 1500); }
  catch { alert("No se pudo copiar. Selecciona el código manualmente."); }
}

/* ===== Eventos ===== */
$("#menu-btn").addEventListener("click", () => $("#nav-links").classList.toggle("open"));
$$(".nav-links a").forEach(a => a.addEventListener("click", () => $("#nav-links").classList.remove("open")));

$$("[data-lang]").forEach(b => b.addEventListener("click", () => {
  activeLang = b.dataset.lang; activeCategory = "all";
  $$("[data-lang]").forEach(x => x.classList.toggle("active", x === b));
  $("#language-heading").textContent = activeLang === "js" ? "Proyectos JavaScript" : "Proyectos Java";
  $$(".category-filters .filter").forEach(x => x.classList.toggle("active", x.dataset.category === "all"));
  render();
}));
$$(".category-filters .filter").forEach(b => b.addEventListener("click", () => {
  activeCategory = b.dataset.category;
  $$(".category-filters .filter").forEach(x => x.classList.toggle("active", x === b));
  render();
}));
$("#search").addEventListener("input", e => { searchTerm = e.target.value.trim().toLowerCase(); render(); });
$("#modal-close").addEventListener("click", closeModal);
$("#project-modal").addEventListener("click", e => { if (e.target.id === "project-modal") closeModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
$$(".tab-btn").forEach(btn => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
$("#btn-go-code").addEventListener("click", () => switchTab("codigo"));
$("#btn-copy-code").addEventListener("click", copyCode);

/* Descarga el código fuente desde la copia incluida en datos.js (o desde el archivo si existe) */
async function descargar(file) {
  let txt = (window.FUENTES && window.FUENTES[file]) || "";
  if (!txt) { try { const r = await fetch(file); if (r.ok) txt = await r.text(); } catch (e) {} }
  if (!txt) { alert("No se encontró el archivo."); return; }
  const url = URL.createObjectURL(new Blob([txt], { type: "text/plain;charset=utf-8" }));
  const l = document.createElement("a"); l.href = url; l.download = file.split("/").pop(); document.body.appendChild(l); l.click(); l.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
document.addEventListener("click", e => { const d = e.target.closest("[data-dl]"); if (d) { e.preventDefault(); descargar(d.dataset.dl); } });

/* Java: «Ejecutar» abre una segunda ventana (si el navegador la bloquea, se abre como pestaña). JavaScript: pestaña nueva. */
document.addEventListener("click", e => {
  const a = e.target.closest(".run-link"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const w = Math.min(1200, screen.availWidth - 60), h = Math.min(760, screen.availHeight - 80);
  const win = window.open(a.href, "ejecucion", `popup=yes,width=${w},height=${h},left=${Math.round((screen.availWidth - w) / 2)},top=${Math.round((screen.availHeight - h) / 2)}`);
  if (win) { e.preventDefault(); win.focus(); }
});

init();
