(() => {
"use strict";
const $ = (s) => document.querySelector(s);

/* ---------- Iconos ---------- */
const ICONOS = {
  menu:'<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
  x:'<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  sliders:'<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  up:'<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
  stop:'<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
  copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  refresh:'<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
  trash:'<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  check:'<polyline points="20 6 9 17 4 12"/>'
};
const ic = (n) => '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONOS[n] + '</svg>';
document.querySelectorAll("[data-ic]").forEach((e) => { e.innerHTML = ic(e.dataset.ic); });
const LOGO = '<img class="logo" src="favicon.svg?v=4" alt="">';

/* ---------- Almacenamiento (en este navegador) ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
const DEFECTO = { proveedor: "auto", temperatura: 0.7, maxTokens: 0, contexto: 12, instrucciones: "", tema: "sistema", escritura: true, clave: "" };
let ajustes = Object.assign({}, DEFECTO, store.get("abl.ajustes2", {}));
let chats = store.get("abl.chats", []);
if (!Array.isArray(chats)) chats = [];
let actualId = store.get("abl.actual", null);
let estado = null;
let generando = false;
let controlador = null;
let animando = null;

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const chatActual = () => chats.find((c) => c.id === actualId) || null;
function guardar() {
  chats.sort((a, b) => b.actualizado - a.actualizado);
  if (chats.length > 60) chats.length = 60;
  if (!store.set("abl.chats", chats)) {
    if (chats.length > 5) { chats.length = Math.max(5, chats.length - 10); store.set("abl.chats", chats); }
  }
  store.set("abl.actual", actualId);
}
const guardarAjustes = () => store.set("abl.ajustes2", ajustes);

/* ---------- Formato del texto (Markdown seguro) ---------- */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function inline(s) {
  return esc(s).split(/(`[^`\n]+`)/g).map((p, i) => {
    if (i % 2 === 1) return "<code>" + p.slice(1, -1) + "</code>";
    return p
      .replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?!\w)/g, "$1<em>$2</em>")
      .replace(/~~([^~\n]+?)~~/g, "<del>$1</del>")
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  }).join("");
}
function bloqueCodigo(lang, code) {
  return '<div class="code"><div class="code-head"><span>' + esc(lang || "texto") + '</span><span class="code-btns">' +
    '<button type="button" data-accion="copiar-codigo">Copiar</button>' +
    '<button type="button" data-accion="descargar-codigo" data-lang="' + esc(lang) + '">Descargar</button>' +
    '</span></div><pre><code>' + esc(code) + '</code></pre></div>';
}
const celdas = (l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
function md(texto) {
  const L = String(texto).replace(/\r\n?/g, "\n").split("\n");
  let html = "", i = 0, par = [];
  const cerrar = () => { if (par.length) { html += "<p>" + par.map(inline).join("<br>") + "</p>"; par = []; } };
  while (i < L.length) {
    const l = L[i]; let m;
    if ((m = l.match(/^\s*\x60\x60\x60([^\s\x60]*)\s*$/))) {
      cerrar();
      const cod = []; i++;
      while (i < L.length && !/^\s*\x60\x60\x60\s*$/.test(L[i])) { cod.push(L[i]); i++; }
      i++;
      html += bloqueCodigo(m[1], cod.join("\n"));
      continue;
    }
    if (/^\s*$/.test(l)) { cerrar(); i++; continue; }
    if ((m = l.match(/^(#{1,6})\s+(.*)$/))) { cerrar(); const n = Math.min(m[1].length, 4); html += "<h" + n + ">" + inline(m[2]) + "</h" + n + ">"; i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { cerrar(); html += "<hr>"; i++; continue; }
    if (/^\s*>/.test(l)) {
      cerrar(); const q = [];
      while (i < L.length && /^\s*>/.test(L[i])) { q.push(L[i].replace(/^\s*>\s?/, "")); i++; }
      html += "<blockquote>" + q.map(inline).join("<br>") + "</blockquote>";
      continue;
    }
    if (/^(\s*)([-*+]|\d+[.)])\s+/.test(l)) {
      cerrar(); html += '<div class="lista">';
      while (i < L.length && (m = L[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/))) {
        const nivel = Math.min(Math.floor(m[1].length / 2), 4);
        const marca = /\d/.test(m[2]) ? m[2] : "•";
        html += '<div class="li" style="margin-left:' + (nivel * 1.3) + 'em"><span class="b">' + esc(marca) + '</span><span>' + inline(m[3]) + '</span></div>';
        i++;
      }
      html += "</div>";
      continue;
    }
    if (l.indexOf("|") >= 0 && i + 1 < L.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(L[i + 1])) {
      cerrar();
      const cab = celdas(l); i += 2;
      let t = '<div class="tabla"><table><thead><tr>' + cab.map((c) => "<th>" + inline(c) + "</th>").join("") + "</tr></thead><tbody>";
      while (i < L.length && L[i].indexOf("|") >= 0 && !/^\s*$/.test(L[i])) {
        t += "<tr>" + celdas(L[i]).map((c) => "<td>" + inline(c) + "</td>").join("") + "</tr>"; i++;
      }
      html += t + "</tbody></table></div>";
      continue;
    }
    par.push(l); i++;
  }
  cerrar();
  return html;
}

/* ---------- Utilidades ---------- */
const EXT = { javascript:"js", js:"js", node:"js", jsx:"jsx", typescript:"ts", ts:"ts", tsx:"tsx", python:"py", py:"py", html:"html", css:"css", json:"json", java:"java", c:"c", cpp:"cpp", "c++":"cpp", csharp:"cs", cs:"cs", "c#":"cs", php:"php", go:"go", rust:"rs", rs:"rs", bash:"sh", sh:"sh", shell:"sh", sql:"sql", lua:"lua", kotlin:"kt", swift:"swift", ruby:"rb", rb:"rb", yaml:"yml", yml:"yml", markdown:"md", md:"md", xml:"xml", dart:"dart" };
function descargar(nombre, texto) {
  if (window.OpenIA && typeof window.OpenIA.guardar === "function") { window.OpenIA.guardar(nombre, texto); return; } // app de Android
  const b = new Blob([texto], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b); a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
let toastT = null;
function aviso(t) {
  const el = $("#toast"); el.textContent = t; el.classList.add("ver");
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("ver"), 1600);
}
function copiar(texto) {
  const ok = () => aviso("Copiado");
  const viejo = () => {
    const ta = document.createElement("textarea"); ta.value = texto; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); ok(); } catch (e) { aviso("No se pudo copiar"); }
    ta.remove();
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(texto).then(ok, viejo); else viejo();
}
const chatEl = $("#chat"), col = $("#col"), entrada = $("#entrada"), btnEnviar = $("#btnEnviar");
function scrollAbajo(forzar) {
  const cerca = chatEl.scrollHeight - chatEl.scrollTop - chatEl.clientHeight < 160;
  if (forzar || cerca) chatEl.scrollTop = chatEl.scrollHeight;
}

/* ---------- Tema ---------- */
function aplicarTema() {
  let t = ajustes.tema;
  if (t === "sistema") t = (window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches) ? "claro" : "oscuro";
  document.documentElement.dataset.tema = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t === "claro" ? "#ffffff" : "#212121";
}
try { matchMedia("(prefers-color-scheme: light)").addEventListener("change", aplicarTema); } catch (e) {}

/* ---------- Pintar la pantalla ---------- */
const SUGERENCIAS = ["Explícame cómo funciona la inteligencia artificial", "Escribe un script en Python para renombrar archivos", "Dame ideas para un proyecto con un bot de Discord", "Ayúdame a redactar un mensaje"];
function pintarBienvenida() {
  col.innerHTML = '<div class="bienvenida">' + LOGO + '<h1>¿En qué puedo ayudarte?</h1><div class="sugerencias">' +
    SUGERENCIAS.map((s) => '<button type="button" class="chip" data-sug="' + esc(s) + '">' + esc(s) + "</button>").join("") + "</div></div>";
}
function botonesAcciones(m, esUltimo) {
  let h = '<button type="button" class="act" data-accion="copiar" title="Copiar" aria-label="Copiar">' + ic("copy") + "</button>";
  if (esUltimo) h += '<button type="button" class="act" data-accion="regenerar" title="Regenerar" aria-label="Regenerar">' + ic("refresh") + "</button>";
  if (m.proveedor) h += '<span class="via">' + esc(m.proveedor) + "</span>";
  return h;
}
function elMensaje(m, esUltimo) {
  const d = document.createElement("div");
  d.className = "msg " + (m.role === "user" ? "user" : "ai");
  if (m.role === "user") { d.innerHTML = '<div class="burbuja"></div>'; d.firstChild.textContent = m.content; return d; }
  d.innerHTML = '<div class="avatar">' + LOGO + '</div><div class="cuerpo"><div class="contenido md"></div><div class="acciones"></div></div>';
  d.querySelector(".contenido").innerHTML = md(m.content);
  d.querySelector(".acciones").innerHTML = botonesAcciones(m, esUltimo);
  return d;
}
function pintarLista() {
  const l = $("#listaChats"); l.innerHTML = "";
  if (!chats.length) { l.innerHTML = '<div class="vacio-lista">Aquí aparecerán tus chats.</div>'; return; }
  [...chats].sort((a, b) => b.actualizado - a.actualizado).forEach((c) => {
    const it = document.createElement("div");
    it.className = "chat-item" + (c.id === actualId ? " activo" : ""); it.dataset.id = c.id;
    it.innerHTML = '<button type="button" class="titulo"></button><button type="button" class="borrar" aria-label="Borrar chat">' + ic("trash") + "</button>";
    it.querySelector(".titulo").textContent = c.titulo || "Chat nuevo";
    l.appendChild(it);
  });
}
function pintarChat() {
  const c = chatActual();
  col.innerHTML = "";
  if (!c || !c.mensajes.length) pintarBienvenida();
  else c.mensajes.forEach((m, i) => col.appendChild(elMensaje(m, i === c.mensajes.length - 1)));
  pintarLista(); scrollAbajo(true);
}
function actualizarBoton() {
  btnEnviar.innerHTML = ic(generando ? "stop" : "up");
  btnEnviar.disabled = !generando && !entrada.value.trim();
  btnEnviar.setAttribute("aria-label", generando ? "Detener" : "Enviar");
}
function autoTam() { entrada.style.height = "auto"; entrada.style.height = Math.min(entrada.scrollHeight, 200) + "px"; }

/* ---------- Hablar con la IA ---------- */
function elPlaceholder() {
  const d = document.createElement("div"); d.className = "msg ai";
  d.innerHTML = '<div class="avatar">' + LOGO + '</div><div class="cuerpo"><div class="contenido"><span class="puntos"><i></i><i></i><i></i></span></div></div>';
  col.appendChild(d); scrollAbajo(true); return d;
}
function mostrarError(ph, msg) {
  ph.querySelector(".contenido").innerHTML = '<p class="err"></p><button type="button" class="chip" data-accion="reintentar">Reintentar</button>';
  ph.querySelector(".err").textContent = msg;
  ph.dataset.error = "1";
}
function animar(el, texto, fin) {
  const sinEfecto = !ajustes.escritura || texto.length > 5000;
  if (sinEfecto) { el.innerHTML = md(texto); scrollAbajo(true); fin(); return; }
  let n = 0; const paso = Math.max(3, Math.ceil(texto.length / 150));
  const terminar = () => { clearInterval(t); animando = null; el.innerHTML = md(texto); scrollAbajo(true); fin(); };
  const t = setInterval(() => {
    n = Math.min(texto.length, n + paso);
    if (n >= texto.length) return terminar();
    el.innerHTML = md(texto.slice(0, n)); scrollAbajo(false);
  }, 20);
  animando = { terminar };
}
function mostrarRespuesta(ph, m) {
  const cont = ph.querySelector(".contenido");
  const acc = document.createElement("div"); acc.className = "acciones";
  ph.querySelector(".cuerpo").appendChild(acc);
  animar(cont, m.content, () => { acc.innerHTML = botonesAcciones(m, true); });
}
async function pedirIA(c) {
  generando = true; actualizarBoton();
  document.querySelectorAll('[data-accion="regenerar"]').forEach((b) => b.remove());
  const ph = elPlaceholder();
  const n = Number(ajustes.contexto);
  const mensajes = (n > 0 ? c.mensajes.slice(-n) : c.mensajes.slice()).map((m) => ({ role: m.role, content: m.content }));
  controlador = new AbortController();
  try {
    const headers = { "Content-Type": "application/json" };
    if (ajustes.clave) headers["x-clave-web"] = ajustes.clave;
    const r = await fetch((window.API_BASE || "") + "/api/chat", {
      method: "POST", headers, signal: controlador.signal,
      body: JSON.stringify({ mensajes, ajustes: { proveedor: ajustes.proveedor, temperatura: Number(ajustes.temperatura), maxTokens: Number(ajustes.maxTokens), instrucciones: ajustes.instrucciones } })
    });
    let data; try { data = await r.json(); } catch (e) { data = { ok: false, error: (!window.API_BASE && /github\.io$/.test(location.hostname)) ? "Falta poner la dirección de tu servidor en config.js." : "Respuesta inválida del servidor." }; }
    if (!r.ok || !data.ok) {
      if (r.status === 401) abrirAjustes(true);
      mostrarError(ph, data.error || "No se pudo obtener respuesta."); return;
    }
    const m = { role: "assistant", content: data.texto, proveedor: data.proveedor, ts: Date.now() };
    c.mensajes.push(m); c.actualizado = Date.now(); guardar();
    mostrarRespuesta(ph, m);
  } catch (e) {
    if (e && e.name === "AbortError") ph.remove(); else mostrarError(ph, "No pude conectarme con el servidor. Revisa tu conexión.");
  } finally {
    generando = false; controlador = null; actualizarBoton();
  }
}
async function enviar(texto) {
  texto = (texto || "").trim();
  if (!texto || generando) return;
  let c = chatActual();
  if (!c) { c = { id: uid(), titulo: "", mensajes: [], actualizado: Date.now() }; chats.unshift(c); actualId = c.id; }
  if (!c.mensajes.length) col.innerHTML = "";
  c.mensajes.push({ role: "user", content: texto, ts: Date.now() });
  if (!c.titulo) c.titulo = texto.replace(/\s+/g, " ").slice(0, 48);
  c.actualizado = Date.now(); guardar();
  col.appendChild(elMensaje(c.mensajes[c.mensajes.length - 1], false));
  entrada.value = ""; autoTam(); pintarLista(); scrollAbajo(true);
  await pedirIA(c);
}
function detener() {
  if (controlador) controlador.abort();
  if (animando) animando.terminar();
}
function regenerar() {
  const c = chatActual(); if (!c || generando) return;
  if (c.mensajes.length && c.mensajes[c.mensajes.length - 1].role === "assistant") c.mensajes.pop();
  guardar(); pintarChat(); pedirIA(c);
}
function abrirChat(id) {
  detener(); actualId = id; store.set("abl.actual", actualId); pintarChat(); cerrarLado();
}
function nuevoChat() { detener(); actualId = null; store.set("abl.actual", null); pintarChat(); cerrarLado(); entrada.focus(); }
function borrarChat(id) {
  if (!confirm("¿Borrar este chat?")) return;
  chats = chats.filter((c) => c.id !== id);
  if (actualId === id) actualId = null;
  guardar(); pintarChat();
}

/* ---------- Eventos ---------- */
col.addEventListener("click", (e) => {
  const b = e.target.closest("[data-accion],[data-sug]"); if (!b) return;
  if (b.dataset.sug) { enviar(b.dataset.sug); return; }
  const a = b.dataset.accion;
  if (a === "copiar-codigo") { copiar(b.closest(".code").querySelector("code").textContent); return; }
  if (a === "descargar-codigo") {
    const lang = (b.dataset.lang || "").toLowerCase();
    descargar("codigo." + (EXT[lang] || "txt"), b.closest(".code").querySelector("code").textContent + "\n"); return;
  }
  if (a === "regenerar") { regenerar(); return; }
  if (a === "reintentar") { const ph = b.closest(".msg"); if (ph) ph.remove(); const c = chatActual(); if (c && !generando) pedirIA(c); return; }
  if (a === "copiar") {
    const c = chatActual(); const msg = b.closest(".msg"); if (!c || !msg) return;
    const idx = Array.prototype.indexOf.call(col.children, msg);
    if (c.mensajes[idx]) copiar(c.mensajes[idx].content);
  }
});
$("#listaChats").addEventListener("click", (e) => {
  const it = e.target.closest(".chat-item"); if (!it) return;
  if (e.target.closest(".borrar")) borrarChat(it.dataset.id); else abrirChat(it.dataset.id);
});
btnEnviar.addEventListener("click", () => { if (generando) detener(); else enviar(entrada.value); });
entrada.addEventListener("input", () => { autoTam(); actualizarBoton(); });
const tactil = (() => { try { return matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } })();
entrada.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !tactil && !e.isComposing) { e.preventDefault(); enviar(entrada.value); }
});
$("#btnNuevo").addEventListener("click", nuevoChat);
$("#btnNuevo2").addEventListener("click", nuevoChat);
const lado = $("#sidebar"), scrim = $("#scrim");
const abrirLado = () => { lado.classList.add("abierta"); scrim.classList.add("ver"); };
function cerrarLado() { lado.classList.remove("abierta"); scrim.classList.remove("ver"); }
$("#btnMenu").addEventListener("click", abrirLado);
$("#btnCerrarLado").addEventListener("click", cerrarLado);
scrim.addEventListener("click", cerrarLado);

/* ---------- Ajustes ---------- */
const modal = $("#modal");
function llenarModelos() {
  const sels = [$("#selModelo"), $("#aProveedor")];
  sels.forEach((s) => {
    s.innerHTML = "";
    const o = document.createElement("option"); o.value = "auto"; o.textContent = "Automático"; s.appendChild(o);
    ((estado && estado.proveedores) || []).forEach((p) => {
      const op = document.createElement("option"); op.value = p.id;
      op.textContent = p.nombre + (p.disponible ? "" : " (no disponible)"); op.disabled = !p.disponible; s.appendChild(op);
    });
    s.value = ajustes.proveedor;
    if (s.value !== ajustes.proveedor) { s.value = "auto"; ajustes.proveedor = "auto"; }
  });
}
function pintarAjustes() {
  $("#aTemp").value = ajustes.temperatura; $("#vTemp").textContent = Number(ajustes.temperatura).toFixed(1);
  $("#aTokens").value = String(ajustes.maxTokens);
  $("#aContexto").value = String(ajustes.contexto);
  $("#aInstr").value = ajustes.instrucciones; $("#aTema").value = ajustes.tema;
  $("#aEscritura").checked = !!ajustes.escritura; $("#aClave").value = ajustes.clave;
  $("#campoClave").hidden = !(estado && estado.requiereClave);
  llenarModelos();
}
function abrirAjustes(pedirClave) {
  pintarAjustes(); modal.hidden = false; cerrarLado();
  if (pedirClave && !$("#campoClave").hidden) $("#aClave").focus();
}
const cerrarAjustes = () => { modal.hidden = true; };
$("#btnAjustes").addEventListener("click", () => abrirAjustes());
$("#btnAjustes2").addEventListener("click", () => abrirAjustes());
$("#btnCerrarAjustes").addEventListener("click", cerrarAjustes);
modal.addEventListener("click", (e) => { if (e.target === modal) cerrarAjustes(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { cerrarAjustes(); cerrarLado(); } });
$("#selModelo").addEventListener("change", (e) => { ajustes.proveedor = e.target.value; guardarAjustes(); llenarModelos(); });
$("#aProveedor").addEventListener("change", (e) => { ajustes.proveedor = e.target.value; guardarAjustes(); llenarModelos(); });
$("#aTemp").addEventListener("input", (e) => { ajustes.temperatura = Number(e.target.value); $("#vTemp").textContent = ajustes.temperatura.toFixed(1); guardarAjustes(); });
$("#aTokens").addEventListener("change", (e) => { ajustes.maxTokens = Number(e.target.value); guardarAjustes(); });
$("#aContexto").addEventListener("change", (e) => { ajustes.contexto = Number(e.target.value); guardarAjustes(); });
$("#aInstr").addEventListener("input", (e) => { ajustes.instrucciones = e.target.value; guardarAjustes(); });
$("#aTema").addEventListener("change", (e) => { ajustes.tema = e.target.value; guardarAjustes(); aplicarTema(); });
$("#aEscritura").addEventListener("change", (e) => { ajustes.escritura = e.target.checked; guardarAjustes(); });
$("#aClave").addEventListener("input", (e) => { ajustes.clave = e.target.value.trim(); guardarAjustes(); });
$("#bReset").addEventListener("click", () => {
  const clave = ajustes.clave; ajustes = Object.assign({}, DEFECTO, { clave }); guardarAjustes(); aplicarTema(); pintarAjustes(); aviso("Ajustes restablecidos");
});
$("#bBorrar").addEventListener("click", () => {
  if (!confirm("¿Borrar TODOS tus chats de este navegador?")) return;
  detener(); chats = []; actualId = null; guardar(); pintarChat(); cerrarAjustes();
});
$("#bExportar").addEventListener("click", () => {
  const c = chatActual(); if (!c || !c.mensajes.length) { aviso("No hay un chat abierto"); return; }
  const txt = "# " + (c.titulo || "Chat") + "\n\n" + c.mensajes.map((m) => (m.role === "user" ? "**Tú:**\n\n" : "**Open IA:**\n\n") + m.content).join("\n\n---\n\n") + "\n";
  descargar("chat-open-ia.md", txt);
});

/* ---------- Inicio ---------- */
aplicarTema();
pintarChat();
actualizarBoton();
fetch((window.API_BASE || "") + "/api/estado").then((r) => r.json()).then((d) => {
  estado = d; llenarModelos();
  if (d.requiereClave && !ajustes.clave) abrirAjustes(true);
}).catch(() => { aviso("No pude conectar con el servidor"); });
if ("serviceWorker" in navigator) { window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); }); }
})();
