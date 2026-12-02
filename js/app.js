// =====================================================================
//  C.D. Badajoz · App del club (v3)
// =====================================================================
import { CONFIG } from './config.js?v=3';
import { crearApi, usuarioValido } from './datos.js?v=3';
import * as E from './estadisticas.js';
import { leerActaPdf } from './acta_pdf.js';

let api, yo = null, equipos = [], equipo = null;
const $app = document.getElementById('app');
const esDir = () => yo?.rol === 'direccion';
const esStaff = () => yo?.rol === 'direccion' || yo?.rol === 'entrenador';

// ---------------------------------------------------------------------
//  Utilidades
// ---------------------------------------------------------------------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoyIso = () => iso(new Date());
const deIso = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const fechaLarga = (s) => { const d = deIso(s); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; };
const fechaCorta = (s) => { if (!s) return ''; const d = deIso(s); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
/** 1 de julio del primer año de la temporada ("2026-2027" → 2026-07-01). */
const inicioTemporada = () => { const y = parseInt(String(CONFIG.TEMPORADA || '').slice(0, 4), 10) || new Date().getFullYear(); return `${y}-07-01`; };
const hora = (h) => (h ? String(h).slice(0, 5) : '');
const iniciales = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const tamano = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const limpiarNombre = (n) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-80);
const enActas = () => (equipo?.nombre_en_actas || CONFIG.EQUIPO_EN_ACTAS || '').toUpperCase();
const esNuestro = (n) => !!enActas() && String(n || '').toUpperCase().replace(/"/g, '').includes(enActas());
const nombreEquipo = (n) => String(n || '').replace(/"/g, '').replace(/\s+A$/, '').trim();
const guardarLocal = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const leerLocal = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const ESTADOS = { disponible: 'Disponible', duda: 'Duda', lesionado: 'Lesionado', sancionado: 'Sancionado', baja: 'Baja' };

function aviso(txt, mal = false) {
  const t = document.getElementById('toast');
  t.textContent = txt; t.className = 'ver' + (mal ? ' mal' : '');
  clearTimeout(aviso._t); aviso._t = setTimeout(() => (t.className = ''), 3400);
}
async function intentar(fn, ok) {
  try { const r = await fn(); if (ok) aviso(ok); return r; } catch (e) { console.error(e); aviso(e.message || 'Algo ha fallado.', true); throw e; }
}

const svg = (d, w = 20, extra = '') => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const ICONOS = {
  inicio: svg('<path d="M3 11 12 4l9 7v8a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  calendario: svg('<rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><circle cx="8" cy="14" r="1" fill="currentColor"/><circle cx="12" cy="14" r="1" fill="currentColor"/>'),
  stats: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  entreno: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/>'),
  docs: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'),
  ficha: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  plantilla: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><circle cx="17" cy="7" r="2.5"/><path d="M17 12.5c2.5 0 4 1.3 4.8 4"/>'),
  usuarios: svg('<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.5"/>'),
  actas: svg('<circle cx="12" cy="12" r="9"/><path d="m12 7 3.5 2.5-1.3 4h-4.4l-1.3-4zM12 3v4M20.5 9.5h-5M3.5 9.5h5M7 20l2.8-6.5M17 20l-2.8-6.5"/>'),
  equipos: svg('<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/><path d="M9 12h6M12 9v6"/>'),
  organigrama: svg('<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>', 18),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  campana: svg('<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/>'),
  salir: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
  llave: svg('<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l3 3M14.5 8.5l2 2"/>'),
  cerrar: svg('<path d="M6 6l12 12M18 6 6 18"/>', 22, 'stroke-width="2"'),
  izq: svg('<path d="m15 18-6-6 6-6"/>', 22, 'stroke-width="2"'),
  der: svg('<path d="m9 18 6-6-6-6"/>', 22, 'stroke-width="2"'),
  mas: svg('<path d="M12 5v14M5 12h14"/>', 18, 'stroke-width="2.2"'),
  editar: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>', 18),
  papelera: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', 18),
  bajar: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 18),
  subir: svg('<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>', 26),
  balon: svg('<circle cx="12" cy="12" r="9"/><path d="m12 7 3.5 2.5-1.3 4h-4.4l-1.3-4z" fill="currentColor"/>', 16),
  cambio: svg('<path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/>', 16, 'stroke-width="2"'),
  galeria: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.8"/><path d="m21 16-5.5-5.5L5 20"/>', 18),
  camara: svg('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>', 18),
  lista: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>', 18),
  enviar: svg('<path d="M4 12 20 4l-6 16-3-7z"/>', 18),
  reloj: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 16),
  pin: svg('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', 16),
};

const escudoHTML = () => `<div class="escudo"><img src="img/escudo.png" alt="Escudo" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'monograma',textContent:'CDB'}))"></div>`;

// ---------------------------------------------------------------------
//  Modal, confirmación, visor
// ---------------------------------------------------------------------
function modal({ titulo, cuerpo, pie = '', ancho = false, alAbrir }) {
  const cont = document.createElement('div');
  cont.className = 'modal-fondo';
  cont.innerHTML = `<div class="modal ${ancho ? 'ancho' : ''}" role="dialog" aria-modal="true">
    <div class="modal-cab"><h2>${esc(titulo)}</h2><button class="boton-icono" data-cerrar aria-label="Cerrar">${ICONOS.cerrar}</button></div>
    <div class="modal-cuerpo">${cuerpo}</div>${pie ? `<div class="modal-pie">${pie}</div>` : ''}</div>`;
  const cerrar = () => { cont.remove(); document.removeEventListener('keydown', tecla); };
  const tecla = (e) => { if (e.key === 'Escape') cerrar(); };
  cont.addEventListener('click', (e) => { if (e.target === cont || e.target.closest('[data-cerrar]')) cerrar(); });
  document.addEventListener('keydown', tecla);
  document.getElementById('modal-root').appendChild(cont);
  alAbrir?.(cont, cerrar);
  return { el: cont, cerrar };
}
function confirmar(texto, boton = 'Borrar') {
  return new Promise((ok) => {
    let resp = false;
    const m = modal({
      titulo: 'Confirmar', cuerpo: `<p style="margin:0">${esc(texto)}</p>`,
      pie: `<button class="boton claro" data-cerrar>Cancelar</button><button class="boton peligro" data-si>${esc(boton)}</button>`,
      alAbrir: (el, cerrar) => { $('[data-si]', el).onclick = () => { resp = true; cerrar(); ok(true); }; },
    });
    const obs = new MutationObserver(() => { if (!m.el.isConnected) { obs.disconnect(); if (!resp) ok(false); } });
    obs.observe(document.getElementById('modal-root'), { childList: true });
  });
}
function pedirTexto(titulo, etiqueta, valor = '') {
  return new Promise((ok) => {
    let hecho = false;
    const m = modal({
      titulo, cuerpo: `<form id="fpt"><div class="campo"><label>${esc(etiqueta)}</label><input name="t" value="${esc(valor)}" maxlength="200"></div></form>`,
      pie: `<button class="boton claro" data-cerrar>Cancelar</button><button class="boton" form="fpt">Aceptar</button>`,
      alAbrir: (el, cerrar) => { $('input', el).focus(); $('#fpt', el).onsubmit = (e) => { e.preventDefault(); hecho = true; const v = $('input', el).value.trim(); cerrar(); ok(v); }; },
    });
    const obs = new MutationObserver(() => { if (!m.el.isConnected) { obs.disconnect(); if (!hecho) ok(null); } });
    obs.observe(document.getElementById('modal-root'), { childList: true });
  });
}
function visor(src) {
  const v = document.createElement('div'); v.className = 'visor';
  v.innerHTML = `<img alt="Foto" src="${esc(src)}">`; v.onclick = () => v.remove();
  document.body.appendChild(v);
}
const datosForm = (form) => Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));

// ---------------------------------------------------------------------
//  Arranque, sesión y equipo actual
// ---------------------------------------------------------------------
async function iniciar() {
  api = await crearApi();
  if (api.demo) await api._sembrar(importarActas);
  yo = await api.perfil().catch(() => null);
  if (yo?.sinPerfil) { await api.salir(); yo = null; }
  if (yo) await cargarContexto();
  window.addEventListener('hashchange', pintar);
  pintar();
  if (yo) setTimeout(() => avisosPorDefecto(), 1200);
}
const leerSesion = (k) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const guardarSesion = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} };
async function cargarContexto() {
  equipos = await api.select('equipos', { order: ['orden', 'nombre'] }).catch(() => []);
  equipo = null;
  if (esDir()) {
    // La dirección elige al entrar con qué equipo trabaja (nunca se mezclan)
    equipo = equipos.find((e) => e.id === leerSesion('bb-equipo-sesion')) || null;
  } else if (yo.rol === 'entrenador') {
    equipo = equipos.find((e) => e.id === yo.equipo_id) || null;
  } else {
    const [j] = yo.jugador_id ? await api.select('jugadores', { eq: { id: yo.jugador_id } }) : [];
    yo.jugador = j || null;
    equipo = equipos.find((e) => e.id === j?.equipo_id) || null;
  }
}
const eqId = () => equipo?.id;
function elegirEquipo(id) {
  equipo = equipos.find((e) => e.id === id) || null;
  guardarSesion('bb-equipo-sesion', equipo?.id || null);
  location.hash = '#/inicio';
  pintar();
}

function pantallaLogin(msg = '') {
  $app.innerHTML = `<div class="login"><div class="login-caja">
    ${escudoHTML()}
    <h1>${esc(CONFIG.NOMBRE_CLUB || CONFIG.NOMBRE_EQUIPO)}</h1>
    <div class="sub">Área privada del club</div>
    <form class="login-form" autocomplete="on">
      ${msg ? `<div class="error">${esc(msg)}</div>` : ''}
      <div class="campo"><label for="u">Usuario</label><input id="u" name="usuario" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>
      <div class="campo"><label for="p">Contraseña</label><input id="p" name="clave" type="password" autocomplete="current-password" required></div>
      <button class="boton" type="submit">Entrar</button>
      ${api.demo ? `<p class="ayuda" style="margin-top:14px">Modo demostración · contraseña <b>demo</b> para todos:<br><b>direccion</b> · <b>athovar</b> (entrenador) · cada jugador con su usuario (ej. <b>mtorres</b>)</p>` : ''}
    </form>
    <div class="login-pie">Temporada ${esc(CONFIG.TEMPORADA)}</div>
  </div></div>`;
  const f = $('form', $app);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const { usuario, clave } = datosForm(f);
    const b = $('button', f); b.disabled = true; b.textContent = 'Entrando…';
    try {
      yo = await api.entrar(usuario, clave);
      if (!yo || yo.sinPerfil) { await api.salir(); yo = null; return pantallaLogin('Tu usuario no tiene acceso todavía. Habla con la dirección.'); }
      guardarSesion('bb-equipo-sesion', null);
      await cargarContexto();
      location.hash = '#/inicio';
      pintar();
      _avisosRevisados = false;
      setTimeout(() => avisosPorDefecto(), 1200);
    } catch (err) { pantallaLogin(err.message); }
  };
  $('#u').focus();
}

/** Pantalla de la dirección para elegir con qué equipo trabajar. */
async function pantallaElegir() {
  equipos = await api.select('equipos', { order: ['orden', 'nombre'] }).catch(() => []);
  const [jug, perfiles] = await Promise.all([api.select('jugadores'), api.select('perfiles')]);
  $app.innerHTML = `<div class="login elegir"><div class="elegir-caja">
    ${escudoHTML()}
    <h1>Hola, ${esc((yo.nombre || yo.usuario).split(' ')[0])}</h1>
    <div class="sub">¿Con qué equipo vas a trabajar?</div>
    <div class="lista-equipos">${equipos.filter((e) => e.activo).map((e) => {
      const ent = perfiles.filter((p) => p.rol === 'entrenador' && p.equipo_id === e.id).map((p) => p.nombre || p.usuario);
      return `<button class="equipo-opcion" data-eq="${esc(e.id)}"><span class="eq-ico">${ICONOS.equipos}</span><span class="eq-txt"><b>${esc(e.nombre)}</b>
        <small>${esc([e.categoria, `${jug.filter((j) => j.equipo_id === e.id && j.activo).length} jugadores`, ent.length ? 'Entrenador: ' + ent.join(', ') : 'Sin entrenador'].filter(Boolean).join(' · '))}</small></span>${ICONOS.der}</button>`;
    }).join('') || '<p class="ayuda" style="color:var(--gris-2)">Todavía no hay equipos.</p>'}</div>
    <div class="elegir-pie"><button class="boton claro" data-club>${ICONOS.organigrama} Organigrama y equipos del club</button>
      <button class="boton-texto" data-salir>Salir</button></div>
  </div></div>`;
  $$('[data-eq]', $app).forEach((b) => (b.onclick = () => elegirEquipo(b.dataset.eq)));
  $('[data-club]', $app).onclick = () => { location.hash = '#/equipos'; pintar(); };
  $('[data-salir]', $app).onclick = async () => { await api.salir(); yo = null; equipo = null; guardarSesion('bb-equipo-sesion', null); location.hash = ''; pantallaLogin(); };
}

// ---------------------------------------------------------------------
//  Marco y navegación
// ---------------------------------------------------------------------
const SECCIONES = [
  { id: 'inicio', txt: 'Inicio', ico: 'inicio' },
  { id: 'planificacion', txt: 'Agenda', ico: 'calendario' },
  { id: 'estadisticas', txt: 'Estadísticas', ico: 'stats' },
  { id: 'entrenamientos', txt: 'Entrenos', ico: 'entreno' },
  { id: 'documentos', txt: 'Documentos', ico: 'docs' },
  { id: 'mi-ficha', txt: 'Mi ficha', ico: 'ficha', solo: 'jugador' },
  { id: 'plantilla', txt: 'Plantilla', ico: 'plantilla', solo: 'staff', grupo: 'Gestión' },
  { id: 'usuarios', txt: 'Usuarios', ico: 'usuarios', solo: 'staff' },
  { id: 'actas', txt: 'Actas', ico: 'actas', solo: 'staff' },
  { id: 'equipos', txt: 'Equipos', ico: 'equipos', solo: 'staff' },
];
const veSeccion = (s) => !s.solo || (s.solo === 'staff' ? esStaff() : yo.rol === s.solo);
const rolTexto = () => (esDir() ? 'Dirección' : yo.rol === 'entrenador' ? 'Entrenador' : 'Jugador');

function marco(activa) {
  const secs = SECCIONES.filter(veSeccion);
  const visibles = 4;
  const nombreEq = `<span class="nombre-equipo">${esc(equipo?.nombre || 'Club')}</span>${esDir() ? '<button class="cambiar-equipo" data-cambiar>Cambiar equipo</button>' : ''}`;
  $app.innerHTML = `<div class="marco">
    <aside class="lateral">
      <div class="marca">${escudoHTML()}<div><strong>${esc(CONFIG.NOMBRE_CLUB)}</strong>${nombreEq}</div></div>
      <nav class="nav">${secs.map((s, i) => `${s.grupo ? `<div class="separador">${esc(s.grupo)}</div>` : ''}<a href="#/${s.id}" class="${s.id === activa ? 'activo' : ''} ${i >= visibles ? 'extra' : ''}">${ICONOS[s.ico]}<span>${esc(s.txt)}</span></a>`).join('')}
        <a href="#" class="mas-movil ${secs.slice(visibles).some((s) => s.id === activa) ? 'activo' : ''}" data-mas>${ICONOS.menu}<span>Más</span></a></nav>
      <div class="usuario-caja">
        <div class="usuario-fila"><div class="avatar">${esc(iniciales(yo.nombre || yo.usuario))}</div>
          <div class="quien"><b title="${esc(yo.nombre || yo.usuario)}">${esc(yo.nombre || yo.usuario)}</b><small>${rolTexto()}</small></div></div>
        <div class="usuario-acciones">
          <button class="boton-icono campana" data-novedades title="Novedades">${ICONOS.campana}<i class="globo oculto"></i><span>Avisos</span></button>
          <button class="boton-icono" data-clave title="Cambiar contraseña">${ICONOS.llave}<span>Clave</span></button>
          <button class="boton-icono" data-salir title="Salir">${ICONOS.salir}<span>Salir</span></button>
        </div>
      </div>
    </aside>
    <main class="principal">
      <div class="barra-movil">${escudoHTML()}<div class="titulo-movil"><strong>${esc(CONFIG.NOMBRE_CLUB)}</strong>${nombreEq}</div>
        <button class="boton-icono campana" data-novedades title="Novedades">${ICONOS.campana}<i class="globo oculto"></i></button>
        <button class="boton-icono" data-salir title="Salir">${ICONOS.salir}</button></div>
      <header class="cabecera" id="cabecera"></header>
      <section class="contenido" id="contenido"><div class="cargando"><div class="spinner oscuro"></div></div></section>
    </main></div>`;
  $$('[data-salir]').forEach((b) => (b.onclick = async () => { await api.salir(); yo = null; equipo = null; guardarSesion('bb-equipo-sesion', null); location.hash = ''; pantallaLogin(); }));
  $$('[data-clave]').forEach((b) => (b.onclick = cambiarClave));
  $$('[data-novedades]').forEach((b) => (b.onclick = abrirNovedades));
  $$('[data-cambiar]').forEach((b) => (b.onclick = () => { equipo = null; guardarSesion('bb-equipo-sesion', null); location.hash = '#/elegir'; pintar(); }));
  $('[data-mas]').onclick = (e) => {
    e.preventDefault();
    modal({
      titulo: 'Más secciones',
      cuerpo: `<div class="menu-mas">${secs.slice(visibles).map((s) => `<a href="#/${s.id}" data-cerrar class="${s.id === activa ? 'activo' : ''}">${ICONOS[s.ico]}<span>${esc(s.txt)}</span></a>`).join('')}
        <a href="#" data-cerrar data-clave2>${ICONOS.llave}<span>Contraseña</span></a></div>`,
      alAbrir: (el) => { $('[data-clave2]', el).onclick = (ev) => { ev.preventDefault(); setTimeout(cambiarClave, 50); }; },
    });
  };
  if (equipo) contarNovedades();
}
function cabecera(antetitulo, titulo, texto = '') {
  $('#cabecera').innerHTML = `<div class="antetitulo">${esc(antetitulo)}</div><h1>${esc(titulo)}</h1>${texto ? `<p>${esc(texto)}</p>` : ''}`;
}

async function pintar() {
  if (!yo) return pantallaLogin();
  const [ruta, ...args] = (location.hash.replace(/^#\/?/, '') || 'inicio').split('/');
  // Dirección sin equipo elegido: pantalla de elección (salvo el organigrama del club)
  if (esDir() && !equipo && ruta !== 'equipos') return pantallaElegir();
  const sec = SECCIONES.find((s) => s.id === ruta && veSeccion(s)) || (ruta === 'partido' ? { id: 'estadisticas' } : SECCIONES[0]);
  marco(sec.id);
  const vistas = { inicio: vInicio, planificacion: vPlanificacion, estadisticas: vEstadisticas, entrenamientos: vEntrenamientos, documentos: vDocumentos, 'mi-ficha': vMiFicha, plantilla: vPlantilla, usuarios: vUsuarios, actas: vActas, equipos: vEquipos };
  try {
    if (!equipo && sec.id !== 'equipos') {
      cabecera('Configuración', 'Sin equipo');
      $('#contenido').innerHTML = `<div class="tarjeta"><div class="vacio">Tu usuario no está vinculado a ningún equipo. Habla con la dirección.</div></div>`;
      return;
    }
    if (ruta === 'partido') await vPartido(Number(args[0]));
    else await vistas[sec.id](args);
  } catch (e) {
    console.error(e);
    $('#contenido').innerHTML = `<div class="tarjeta"><div class="error">No se ha podido cargar: ${esc(e.message)}</div></div>`;
  }
  window.scrollTo(0, 0);
}

function cambiarClave() {
  modal({
    titulo: 'Cambiar mi contraseña',
    cuerpo: `<form id="fclave"><div class="campo"><label>Nueva contraseña</label><input name="a" type="password" minlength="6" autocomplete="new-password" required></div>
      <div class="campo"><label>Repite la contraseña</label><input name="b" type="password" minlength="6" autocomplete="new-password" required></div></form>`,
    pie: `<button class="boton claro" data-cerrar>Cancelar</button><button class="boton" form="fclave">Guardar</button>`,
    alAbrir: (el, cerrar) => {
      $('#fclave', el).onsubmit = async (e) => {
        e.preventDefault(); const { a, b } = datosForm(e.target);
        if (a !== b) return aviso('Las contraseñas no coinciden.', true);
        await intentar(() => api.cambiarClave(a), 'Contraseña cambiada.'); cerrar();
      };
    },
  });
}

// ---------------------------------------------------------------------
//  Datos comunes
// ---------------------------------------------------------------------
const cargarJugadores = () => api.select('jugadores', { eq: { equipo_id: eqId() }, order: ['dorsal', 'nombre'] });
const cargarPartidos = () => api.select('partidos', { eq: { equipo_id: eqId() }, order: 'jornada' });
const cargarEventos = () => api.select('eventos', { eq: { equipo_id: eqId() }, order: ['fecha', 'hora'] });
const cargarFisico = async () => (esStaff() ? api.select('estado_fisico') : []);
const resultadoDe = (p) => {
  const loc = esNuestro(p.local); const gf = loc ? p.goles_local : p.goles_visitante, gc = loc ? p.goles_visitante : p.goles_local;
  return { loc, gf, gc, r: gf > gc ? 'v' : gf === gc ? 'e' : 'd', rival: nombreEquipo(loc ? p.visitante : p.local) };
};
const chipEstado = (f) => (f && f.estado !== 'disponible' ? `<span class="chip estado-${esc(f.estado)}" title="${esc(f.descripcion || '')}">${esc(ESTADOS[f.estado])}</span>` : '');

/** % de asistencia a entrenamientos con lista pasada. */
function asistenciaDe(jugadorId, eventos, asistencias) {
  const conLista = new Set(asistencias.filter((a) => a.presente !== null && a.presente !== undefined).map((a) => a.evento_id));
  const evs = eventos.filter((e) => e.tipo === 'entrenamiento' && e.fecha <= hoyIso() && conLista.has(e.id));
  const presentes = evs.filter((e) => asistencias.some((a) => a.evento_id === e.id && a.jugador_id === jugadorId && a.presente)).length;
  return { total: evs.length, presentes, pct: evs.length ? Math.round((presentes / evs.length) * 100) : null };
}

/** Clasificación a partir de los resultados del grupo. */
function clasificacion(resultados) {
  const t = {};
  const jugados = resultados.filter((r) => r.goles_local != null && r.goles_visitante != null).sort((a, b) => a.jornada - b.jornada);
  for (const r of jugados) {
    for (const [eq, gf, gc] of [[r.local, r.goles_local, r.goles_visitante], [r.visitante, r.goles_visitante, r.goles_local]]) {
      const s = (t[eq] ??= { equipo: eq, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0, pts: 0, forma: [] });
      s.pj++; s.gf += gf; s.gc += gc;
      if (gf > gc) { s.g++; s.pts += 3; s.forma.push('v'); } else if (gf === gc) { s.e++; s.pts++; s.forma.push('e'); } else { s.p++; s.forma.push('d'); }
    }
  }
  return Object.values(t).sort((a, b) => b.pts - a.pts || (b.gf - b.gc) - (a.gf - a.gc) || b.gf - a.gf || a.equipo.localeCompare(b.equipo));
}

// ---------------------------------------------------------------------
//  NOVEDADES (campana) y AVISOS PUSH
// ---------------------------------------------------------------------
const claveVisto = () => `bb-visto-${yo.id}`;
async function novedades() {
  const desde = leerLocal(claveVisto()) || new Date(Date.now() - 7 * 864e5).toISOString();
  const lista = [];
  const [eventos, docs] = await Promise.all([cargarEventos(), api.select('documentos', { order: 'creado desc', limit: 30 })]);
  for (const e of eventos) {
    if (!esStaff() && e.convocatoria && (e.convocados || []).includes(yo.jugador_id) && e.actualizado > desde && e.fecha >= hoyIso())
      lista.push({ t: e.actualizado, ico: 'balon', txt: `Estás convocado: ${e.titulo}`, sub: fechaLarga(e.fecha), href: `#/planificacion/${e.fecha}` });
    else if (e.creado > desde && e.creado_por !== yo.id)
      lista.push({ t: e.creado, ico: e.tipo === 'propio' ? 'entreno' : 'calendario', txt: `${TIPOS[e.tipo]}: ${e.titulo}`, sub: `${fechaLarga(e.fecha)}${e.hora ? ' · ' + hora(e.hora) : ''}`, href: e.tipo === 'propio' ? `#/entrenamientos/propio/${e.id}` : `#/planificacion/${e.fecha}` });
  }
  for (const d of docs) if (d.creado > desde && d.subido_por !== yo.id && (!d.equipo_id || d.equipo_id === eqId())) lista.push({ t: d.creado, ico: 'docs', txt: `${d.alcance === 'jugador' ? 'Documento privado' : 'Nuevo documento'}: ${d.titulo}`, sub: d.categoria || '', href: '#/documentos' });
  const regs = await api.select('registros', { gte: { creado: desde }, order: 'creado desc', limit: 50 });
  const comentarios = await api.select('comentarios', { gte: { creado: desde }, order: 'creado desc', limit: 50 });
  if (esStaff()) {
    const jug = await cargarJugadores();
    for (const r of regs) { const j = jug.find((x) => x.id === r.jugador_id); if (j) lista.push({ t: r.creado, ico: 'entreno', txt: `${j.nombre} ha subido un entreno`, sub: r.titulo, href: `#/entrenamientos/jugador/${j.id}` }); }
  }
  for (const c of comentarios) if (c.autor !== yo.id) lista.push({ t: c.creado, ico: 'entreno', txt: esStaff() ? 'Un jugador ha respondido a un comentario' : 'El cuerpo técnico ha comentado tu entreno', sub: c.texto.slice(0, 80), href: '#/entrenamientos' });
  return lista.sort((a, b) => b.t.localeCompare(a.t));
}
async function contarNovedades() {
  try {
    const n = (await novedades()).length;
    $$('.campana .globo').forEach((g) => { g.textContent = n > 9 ? '9+' : n; g.classList.toggle('oculto', !n); });
  } catch (e) { console.warn(e); }
}
async function abrirNovedades() {
  const lista = await novedades().catch(() => []);
  guardarLocal(claveVisto(), new Date().toISOString());
  $$('.campana .globo').forEach((g) => g.classList.add('oculto'));
  modal({
    titulo: 'Novedades',
    cuerpo: lista.length ? `<ul class="lista-novedades">${lista.map((n) => `<li><a href="${esc(n.href)}" data-cerrar><span class="ico">${ICONOS[n.ico]}</span><span><b>${esc(n.txt)}</b><small>${esc(n.sub)}</small></span></a></li>`).join('')}</ul>`
      : `<div class="vacio">${ICONOS.campana}<div>No hay novedades desde tu última visita.</div></div>`,
  });
}

const pushSoportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const esIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
const instalada = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function b64aBytes(b64) { const p = '='.repeat((4 - (b64.length % 4)) % 4); const s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, (c) => c.charCodeAt(0)); }
async function estadoAvisos() {
  if (api.demo) return 'demo';
  if (esIOS() && !instalada()) return 'ios-instalar';
  if (!pushSoportado()) return 'no-soportado';
  if (Notification.permission === 'denied') return 'bloqueado';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'activo' : 'inactivo';
}
let _clavePush = null;
/** Clave pública de avisos: la da el servidor (la genera él la primera vez). */
async function clavePublicaAvisos() {
  if (_clavePush) return _clavePush;
  try { const r = await api.invocar('avisos', { modo: 'clave' }); if (r?.clave) _clavePush = r.clave; } catch { /* sin servidor: la de config */ }
  return (_clavePush ||= CONFIG.VAPID_PUBLIC_KEY);
}
async function activarAvisos() {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('No has dado permiso para los avisos.');
  const reg = await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  const clave = b64aBytes(await clavePublicaAvisos());
  let sub = await reg.pushManager.getSubscription();
  const misma = sub?.options?.applicationServerKey && new Uint8Array(sub.options.applicationServerKey).every((b, i) => b === clave[i]);
  if (sub && !misma) { await sub.unsubscribe(); sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave });
  const j = sub.toJSON();
  await api.upsert('push_suscripciones', { perfil_id: yo.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, 'endpoint');
}
/** Avisos por defecto: al entrar, se activan solos si ya hay permiso; si no, se pide una vez. */
let _avisosRevisados = false;
async function avisosPorDefecto() {
  if (_avisosRevisados || api.demo || !yo) return;
  _avisosRevisados = true;
  if (leerLocal('bb-avisos-no') === yo.id) return;
  const est = await estadoAvisos().catch(() => 'no-soportado');
  if (est === 'activo' && Notification.permission === 'granted') { activarAvisos().catch(() => {}); return; } // refresca la suscripción
  if (est === 'inactivo' && Notification.permission === 'granted') { activarAvisos().catch(() => {}); return; }
  const preguntar = (titulo, texto, conBoton) => modal({
    titulo, cuerpo: `<p style="margin:0">${texto}</p>`,
    pie: `<button class="boton claro" data-luego>Ahora no</button>${conBoton ? '<button class="boton oro" data-si>Activar avisos</button>' : '<button class="boton oro" data-cerrar>Entendido</button>'}`,
    alAbrir: (el, cerrar) => {
      $('[data-luego]', el).onclick = () => { guardarLocal('bb-avisos-no', yo.id); cerrar(); };
      const si = $('[data-si]', el);
      if (si) si.onclick = async () => { si.disabled = true; try { await activarAvisos(); aviso('Avisos activados en este móvil.'); } catch (e) { aviso(e.message, true); } cerrar(); const c = $('#caja-avisos'); if (c) tarjetaAvisos(c); };
    },
  });
  if (est === 'inactivo') preguntar('Activa los avisos', 'Así te sonará el móvil cuando haya un entrenamiento, una convocatoria, un documento o un comentario nuevo.', true);
  else if (est === 'no-soportado' && esIOS()) preguntar('Actualiza el iPhone para recibir avisos', 'Tu iPhone no permite avisos de esta app. Necesita <b>iOS 16.4 o superior</b> (Ajustes › General › Actualización de software). Después abre la app desde su icono.', false);
  else if (est === 'bloqueado') preguntar('Avisos bloqueados', esIOS() ? 'Están desactivados para esta app. Actívalos en <b>Ajustes › Notificaciones › C.D. Badajoz</b>.' : 'Están bloqueados para esta web. Actívalos en el candado de la barra de direcciones › <b>Notificaciones › Permitir</b>.', false);
  else if (est === 'ios-instalar') preguntar('Instala la app para recibir avisos', 'En iPhone: pulsa <b>Compartir</b> (cuadrado con flecha) › <b>Añadir a pantalla de inicio</b>, y abre la app desde ese icono. Allí te pedirá activar los avisos.', false);
}
async function desactivarAvisos() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await api.delete('push_suscripciones', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
}
async function tarjetaAvisos(cont) {
  const est = await estadoAvisos().catch(() => 'no-soportado');
  const textos = {
    demo: ['Avisos en el móvil', 'En la versión real podrás recibir un aviso cuando haya un entrenamiento nuevo, una convocatoria, un documento o un comentario.', ''],
    'ios-instalar': ['Activa los avisos', 'En iPhone, primero añade la app a la pantalla de inicio (Compartir › Añadir a pantalla de inicio) y ábrela desde ese icono.', ''],
    'no-soportado': ['Avisos no disponibles', 'Este navegador no permite avisos. Prueba con Chrome (Android) o instalando la app en el iPhone.', ''],
    bloqueado: ['Avisos bloqueados', 'Has bloqueado los avisos para esta web. Actívalos en los ajustes del navegador.', ''],
    inactivo: ['Recibe avisos en este móvil', 'Te avisamos de entrenamientos nuevos, convocatorias, documentos y comentarios.', '<button class="boton oro" data-push="on">Activar avisos</button>'],
    activo: ['Avisos activados', 'Este móvil recibe avisos del club.', '<button class="boton claro peq" data-push="off">Desactivar</button>'],
  }[est];
  cont.innerHTML = `<div class="tarjeta avisos-tarjeta"><div class="cab-aviso">${ICONOS.campana}<div><b>${esc(textos[0])}</b><p class="ayuda" style="margin:2px 0 0">${esc(textos[1])}</p></div></div>${textos[2] ? `<div style="margin-top:12px">${textos[2]}</div>` : ''}</div>`;
  $('[data-push]', cont)?.addEventListener('click', async (e) => {
    const on = e.target.dataset.push === 'on'; e.target.disabled = true;
    try { await (on ? activarAvisos() : desactivarAvisos()); guardarLocal('bb-avisos-no', on ? '' : yo.id); aviso(on ? 'Avisos activados.' : 'Avisos desactivados.'); } catch (err) { aviso(err.message, true); }
    tarjetaAvisos(cont);
  });
}

// ---------------------------------------------------------------------
//  INICIO
// ---------------------------------------------------------------------
async function vInicio() {
  const nombre = (yo.nombre || yo.usuario).split(' ')[0];
  cabecera(`${equipo.nombre} · ${equipo.temporada || ''}`, `Hola, ${nombre}`, esStaff() ? 'Resumen del equipo.' : 'Esto es lo próximo y cómo vas esta temporada.');
  const [eventos, partidos, resultados, jugadores, fisico, asistencias] = await Promise.all([
    cargarEventos(), cargarPartidos(), api.select('resultados', { eq: { equipo_id: eqId() } }), cargarJugadores(), cargarFisico(), api.select('asistencias'),
  ]);
  const proximos = eventos.filter((e) => e.fecha >= hoyIso()).slice(0, 4);
  const registros = await cargarRegistrosDe(eventos);
  const ctx = { asistencias, jugadores, fisico, registros };
  const jugados = partidos.filter((p) => p.goles_local != null);
  const ultimo = jugados[jugados.length - 1];
  const tabla = clasificacion(resultados);
  const pos = tabla.findIndex((t) => esNuestro(t.equipo));
  const c = $('#contenido');
  let misStats = '';
  if (!esStaff() && yo.jugador_id) {
    const filas = await api.select('estadisticas', { eq: { equipo_id: eqId(), jugador_id: yo.jugador_id } });
    const t = E.totales(filas); const a = asistenciaDe(yo.jugador_id, eventos, asistencias);
    misStats = `<div class="tarjeta"><h2>Mi temporada<span class="linea"></span><a class="boton claro peq" href="#/estadisticas/jugador/${esc(yo.jugador_id)}">Ver todo</a></h2>
      <div class="kpis compactos">
        <div class="kpi destacado"><div class="valor">${t.jugados}</div><div class="etiqueta">Partidos</div></div>
        <div class="kpi"><div class="valor">${t.minutos}'</div><div class="etiqueta">Minutos</div></div>
        <div class="kpi destacado"><div class="valor">${t.goles}</div><div class="etiqueta">Goles</div></div>
        <div class="kpi"><div class="valor">${a.pct == null ? '—' : a.pct + '%'}</div><div class="etiqueta">Asistencia</div></div>
      </div></div>`;
  }
  let direccion = '';
  if (esStaff()) {
    const sig = eventos.find((e) => e.fecha >= hoyIso() && e.pedir_asistencia && e.tipo !== 'propio');
    const resp = sig ? asistencias.filter((a) => a.evento_id === sig.id) : [];
    const activos = jugadores.filter((j) => j.activo);
    const bajas = fisico.filter((f) => f.estado !== 'disponible' && jugadores.some((j) => j.id === f.jugador_id));
    direccion = `<div class="tarjeta"><h2>${esDir() ? 'Para la dirección' : 'Para el cuerpo técnico'}<span class="linea"></span></h2>
      ${sig ? `<div class="resumen-asist"><div><b>${esc(sig.titulo)}</b><div class="ayuda" style="margin:0">${esc(fechaLarga(sig.fecha))}</div></div>
        <div class="contadores"><span class="c-si">✓ ${resp.filter((r) => r.respuesta === 'si').length}</span><span class="c-no">✗ ${resp.filter((r) => r.respuesta === 'no').length}</span><span class="c-duda">? ${resp.filter((r) => r.respuesta === 'duda').length}</span><span class="c-nr">— ${Math.max(0, activos.length - resp.filter((r) => r.respuesta).length)}</span></div>
        <button class="boton claro peq" data-asist-res="${esc(sig.id)}">${ICONOS.lista} Asistencia</button></div>` : '<p class="ayuda">No hay próximos eventos con asistencia.</p>'}
      <div class="titulo-sec">Lesionados y bajas</div>
      ${bajas.length ? `<ul class="lista-simple">${bajas.map((f) => { const j = jugadores.find((x) => x.id === f.jugador_id); return `<li>${chipEstado(f)}<b>${esc(j.nombre)}</b><span class="ayuda" style="margin:0 0 0 auto">${f.vuelta_prevista ? 'Vuelta ' + esc(fechaCorta(f.vuelta_prevista)) : ''}</span></li>`; }).join('')}</ul>` : '<p class="ayuda" style="margin:0">Toda la plantilla disponible.</p>'}
    </div>`;
  }
  c.innerHTML = `<div class="rejilla dos">
    <div>
      <div class="tarjeta"><h2>Lo próximo<span class="linea"></span><a class="boton claro peq" href="#/planificacion">Agenda</a></h2>
        ${proximos.length ? proximos.map((e) => tarjetaEvento(e, ctx, true)).join('') : `<div class="vacio">${ICONOS.calendario}<div>No hay nada programado.</div></div>`}
      </div>
      ${direccion}${misStats}
    </div>
    <div>
      ${ultimo ? (() => { const r = resultadoDe(ultimo); return `<a class="tarjeta ultimo-partido" href="#/partido/${ultimo.jornada}">
        <div class="antetitulo-osc">Último partido · Jornada ${ultimo.jornada}</div>
        <div class="marcador-mini"><span class="${esNuestro(ultimo.local) ? 'nuestro' : ''}">${esc(nombreEquipo(ultimo.local))}</span><b>${ultimo.goles_local} - ${ultimo.goles_visitante}</b><span class="${esNuestro(ultimo.visitante) ? 'nuestro' : ''}">${esc(nombreEquipo(ultimo.visitante))}</span></div>
        <div class="ayuda" style="text-align:center;margin:0"><span class="chip ${r.r}">${r.r === 'v' ? 'Victoria' : r.r === 'e' ? 'Empate' : 'Derrota'}</span> · ${esc(fechaLarga(ultimo.fecha))} · Ver acta ›</div></a>`; })() : ''}
      ${tabla.length ? `<div class="tarjeta"><h2>Clasificación<span class="linea"></span><a class="boton claro peq" href="#/estadisticas/clasificacion">Completa</a></h2>
        ${pos >= 0 ? `<div class="posicion"><b>${pos + 1}º</b><span>${tabla[pos].pts} puntos · ${tabla[pos].pj} jugados</span></div>` : ''}
        ${tablaClasificacion(tabla.slice(0, 5), true)}</div>` : ''}
      <div id="caja-avisos"></div>
    </div></div>`;
  enlazarEventos(c, eventos, ctx, vInicio);
  $('[data-asist-res]', c)?.addEventListener('click', (e) => abrirAsistencia(eventos.find((x) => x.id === e.currentTarget.dataset.asistRes), jugadores, asistencias, fisico, vInicio));
  tarjetaAvisos($('#caja-avisos', c));
}

// ---------------------------------------------------------------------
//  Tarjeta de evento (Inicio y Planificación) con asistencia, convocatoria y entrenos propios
// ---------------------------------------------------------------------
const TIPOS = { entrenamiento: 'Entrenamiento', propio: 'Entreno propio', partido: 'Partido', otro: 'Aviso' };
/** Para quién es un entreno propio. */
const destinatariosDe = (e, jugadores) => ((e.destinatarios || []).length ? jugadores.filter((j) => e.destinatarios.includes(j.id)) : jugadores.filter((j) => j.activo));
const cargarRegistrosDe = (eventos) => { const ids = eventos.filter((e) => e.tipo === 'propio').map((e) => e.id); return ids.length ? api.select('registros', { inn: { evento_id: ids } }) : Promise.resolve([]); };

function tarjetaEvento(e, ctx, conFecha = false) {
  const { asistencias = [], jugadores = [], registros = [] } = ctx;
  const futuro = e.fecha >= hoyIso();
  let extra = '';
  if (e.tipo === 'propio') {
    const dest = destinatariosDe(e, jugadores);
    if (esStaff()) {
      const hechos = registros.filter((r) => r.evento_id === e.id).length;
      extra = `<div class="propio-estado"><span>${(e.destinatarios || []).length ? `Para ${dest.length} jugador${dest.length === 1 ? '' : 'es'}` : 'Para todo el equipo'}</span>
        <span class="chip ${hechos >= dest.length && dest.length ? 'v' : ''}">${hechos}/${dest.length} registrados</span>
        <a class="boton claro peq" href="#/entrenamientos/propio/${esc(e.id)}">Ver registros</a></div>`;
    } else {
      const mio = registros.find((r) => r.evento_id === e.id && r.jugador_id === yo.jugador_id);
      extra = `<div class="propio-estado">${mio ? '<span class="chip v">✔ Registrado</span>' : '<span class="chip">Pendiente</span>'}
        <a class="boton ${mio ? 'claro' : 'oro'} peq" href="#/entrenamientos/propio/${esc(e.id)}">${mio ? 'Ver / editar' : 'Registrar lo que hice'}</a></div>`;
    }
  }
  if (e.convocatoria) {
    const n = (e.convocados || []).length;
    if (esStaff()) extra += `<div class="convocatoria"><b>Convocatoria publicada</b> · ${n} jugadores${e.hora_quedada ? ` · quedada ${esc(hora(e.hora_quedada))}` : ''}${e.lugar_quedada ? ` en ${esc(e.lugar_quedada)}` : ''}</div>`;
    else {
      const si = (e.convocados || []).includes(yo.jugador_id);
      extra += `<div class="convocatoria ${si ? 'si' : 'no'}">${si ? `<b>✔ Estás convocado</b>${e.hora_quedada ? ` · quedada a las ${esc(hora(e.hora_quedada))}` : ''}${e.lugar_quedada ? ` en ${esc(e.lugar_quedada)}` : ''}` : '<b>No convocado</b> para este partido'}</div>`;
    }
  }
  let asist = '';
  if (e.pedir_asistencia && e.tipo !== 'propio') {
    const resp = asistencias.filter((a) => a.evento_id === e.id);
    if (esStaff()) {
      const activos = jugadores.filter((j) => j.activo).length;
      const pasada = resp.some((a) => a.presente != null);
      asist = `<div class="asist-dir"><div class="contadores"><span class="c-si" title="Van">✓ ${resp.filter((r) => r.respuesta === 'si').length}</span><span class="c-no" title="No van">✗ ${resp.filter((r) => r.respuesta === 'no').length}</span><span class="c-duda" title="Duda">? ${resp.filter((r) => r.respuesta === 'duda').length}</span><span class="c-nr" title="Sin responder">— ${Math.max(0, activos - resp.filter((r) => r.respuesta).length)}</span></div>
        <button class="boton claro peq" data-asist="${esc(e.id)}">${ICONOS.lista} ${pasada ? 'Lista pasada' : futuro ? 'Respuestas' : 'Pasar lista'}</button></div>`;
    } else if (yo.jugador_id) {
      const mia = resp.find((a) => a.jugador_id === yo.jugador_id);
      if (futuro) {
        asist = `<div class="asist-jug"><span>¿Vas a ir?</span>
          ${['si', 'no', 'duda'].map((r) => `<button class="boton-resp ${r} ${mia?.respuesta === r ? 'activo' : ''}" data-resp="${r}" data-ev="${esc(e.id)}">${r === 'si' ? 'Sí' : r === 'no' ? 'No' : 'Duda'}</button>`).join('')}
          ${mia?.motivo ? `<small class="ayuda" style="margin:0;flex-basis:100%">Motivo: ${esc(mia.motivo)}</small>` : ''}</div>`;
      } else if (mia?.presente != null) asist = `<div class="asist-jug"><span class="chip ${mia.presente ? 'v' : 'd'}">${mia.presente ? 'Asististe' : 'No asististe'}</span></div>`;
    }
  }
  return `<div class="evento ${e.tipo}">
    <div class="cab"><div><span class="chip ${e.tipo}">${TIPOS[e.tipo]}</span>${conFecha ? ` <span class="ayuda" style="margin:0">${esc(fechaLarga(e.fecha))}</span>` : ''}
      <h3 style="margin-top:8px">${esc(e.titulo)}</h3>
      <div class="meta">${e.hora ? `${ICONOS.reloj} ${esc(hora(e.hora))}` : ''}${e.lugar ? ` &nbsp;${ICONOS.pin} ${esc(e.lugar)}` : ''}</div></div>
      ${esStaff() && !e.oficial ? `<div class="acciones-ev"><button class="boton-icono" data-editar="${esc(e.id)}" title="Editar">${ICONOS.editar}</button><button class="boton-icono" data-borrar="${esc(e.id)}" title="Borrar">${ICONOS.papelera}</button></div>` : ''}
    </div>
    ${e.notas ? `<div class="notas">${esc(e.notas)}</div>` : ''}${extra}${asist}</div>`;
}
function enlazarEventos(c, eventos, ctx, recargar) {
  const { asistencias, jugadores, fisico } = ctx;
  $$('[data-resp]', c).forEach((b) => (b.onclick = async () => {
    const r = b.dataset.resp; let motivo = null;
    if (r !== 'si') { motivo = await pedirTexto(r === 'no' ? 'No puedo ir' : 'Tengo dudas', 'Motivo (opcional)'); if (motivo === null) return; }
    await intentar(() => api.upsert('asistencias', { evento_id: b.dataset.ev, jugador_id: yo.jugador_id, respuesta: r, motivo: motivo || null }, 'evento_id,jugador_id'), r === 'si' ? '¡Apuntado!' : 'Respuesta guardada.');
    recargar();
  }));
  $$('[data-asist]', c).forEach((b) => (b.onclick = () => abrirAsistencia(eventos.find((x) => x.id === b.dataset.asist), jugadores, asistencias, fisico, recargar)));
  $$('[data-editar]', c).forEach((b) => (b.onclick = () => editarEvento(eventos.find((e) => e.id === b.dataset.editar), jugadores, fisico, recargar)));
  $$('[data-borrar]', c).forEach((b) => (b.onclick = async () => {
    const ev = eventos.find((e) => e.id === b.dataset.borrar);
    if (!(await confirmar(ev?.tipo === 'propio' ? '¿Borrar este entreno propio? Los registros que ya hayan hecho los jugadores se conservan.' : '¿Borrar este evento del calendario?'))) return;
    await intentar(() => api.delete('eventos', { id: b.dataset.borrar }), 'Borrado.'); recargar();
  }));
}

function abrirAsistencia(ev, jugadores, asistencias, fisico, recargar) {
  if (!ev) return;
  const activos = jugadores.filter((j) => j.activo || asistencias.some((a) => a.evento_id === ev.id && a.jugador_id === j.id));
  const de = (id) => asistencias.find((a) => a.evento_id === ev.id && a.jugador_id === id);
  const orden = { si: 0, duda: 1, no: 2 };
  const lista = [...activos].sort((a, b) => (orden[de(a.id)?.respuesta] ?? 3) - (orden[de(b.id)?.respuesta] ?? 3) || a.nombre.localeCompare(b.nombre));
  modal({
    titulo: `Asistencia · ${ev.titulo}`, ancho: true,
    cuerpo: `<p class="ayuda" style="margin-top:0">${esc(fechaLarga(ev.fecha))}. Marca quién vino de verdad: cuenta para el % de asistencia de cada jugador.</p>
      <div class="barra-herr" style="margin-bottom:8px"><span></span><div style="display:flex;gap:6px"><button class="boton claro peq" data-todos="1">Todos presentes</button><button class="boton claro peq" data-todos="0">Quitar todos</button></div></div>
      <ul class="lista-asist">${lista.map((j) => { const a = de(j.id); const f = fisico.find((x) => x.jugador_id === j.id); return `<li>
        <span class="dorsal">${esc(j.dorsal ?? '')}</span><div class="quien"><b>${esc(j.nombre)}</b> ${chipEstado(f)}
          <small>${a?.respuesta ? (a.respuesta === 'si' ? '<span class="c-si">Va</span>' : a.respuesta === 'no' ? '<span class="c-no">No va</span>' : '<span class="c-duda">Duda</span>') : '<span class="ayuda" style="margin:0">Sin responder</span>'}${a?.motivo ? ' · ' + esc(a.motivo) : ''}</small></div>
        <label class="interruptor"><input type="checkbox" data-pres="${esc(j.id)}" ${a?.presente ? 'checked' : ''}><span></span><em>Presente</em></label></li>`; }).join('')}</ul>`,
    pie: `<button class="boton claro" data-cerrar>Cerrar</button><button class="boton" data-guardar>Guardar lista</button>`,
    alAbrir: (el, cerrar) => {
      $$('[data-todos]', el).forEach((b) => (b.onclick = () => $$('[data-pres]', el).forEach((c) => (c.checked = b.dataset.todos === '1'))));
      $('[data-guardar]', el).onclick = async () => {
        const filas = $$('[data-pres]', el).map((c) => { const a = de(c.dataset.pres); return { evento_id: ev.id, jugador_id: c.dataset.pres, respuesta: a?.respuesta ?? null, motivo: a?.motivo ?? null, presente: c.checked }; });
        await intentar(() => api.upsert('asistencias', filas, 'evento_id,jugador_id'), 'Lista guardada.');
        cerrar(); recargar();
      };
    },
  });
}

// ---------------------------------------------------------------------
//  PLANIFICACIÓN
// ---------------------------------------------------------------------
let mesVisto = null, diaSel = null;
async function vPlanificacion(args) {
  cabecera(equipo.nombre, 'Planificación', esStaff() ? 'Pulsa un día para añadir entrenamientos con el equipo, entrenos propios, partidos (con convocatoria) o avisos.' : 'Entrenamientos con el equipo, tus entrenos propios, partidos y avisos.');
  const hoy = new Date();
  if (args?.[0] && /^\d{4}-\d{2}-\d{2}$/.test(args[0])) { diaSel = args[0]; const d = deIso(diaSel); mesVisto = new Date(d.getFullYear(), d.getMonth(), 1); }
  mesVisto = mesVisto || new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  diaSel = diaSel || iso(hoy);
  const [eventos, partidos, jugadores, fisico, asistencias] = await Promise.all([cargarEventos(), cargarPartidos(), cargarJugadores(), cargarFisico(), api.select('asistencias')]);
  const registros = await cargarRegistrosDe(eventos);
  const ctx = { asistencias, jugadores, fisico, registros };
  const delDia = (d) => [
    ...partidos.filter((p) => p.fecha === d && !eventos.some((e) => e.fecha === d && e.tipo === 'partido')).map((p) => ({ id: 'p' + p.jornada, tipo: 'partido', oficial: true, titulo: `J${p.jornada} · ${nombreEquipo(p.local)} – ${nombreEquipo(p.visitante)}`, hora: p.hora, lugar: p.estadio, fecha: p.fecha, p })),
    ...eventos.filter((e) => e.fecha === d),
  ];
  const c = $('#contenido');
  const recargar = () => vPlanificacion([diaSel]);
  const dibujar = () => {
    const y = mesVisto.getFullYear(), m = mesVisto.getMonth();
    const inicio = new Date(y, m, 1 - ((new Date(y, m, 1).getDay() + 6) % 7));
    const celdas = Array.from({ length: 42 }, (_, i) => { const d = new Date(inicio); d.setDate(inicio.getDate() + i); return d; });
    const items = delDia(diaSel);
    c.innerHTML = `<div class="rejilla dos">
      <div class="tarjeta">
        <div class="cal-cab"><button class="boton-icono" data-mes="-1" aria-label="Mes anterior">${ICONOS.izq}</button>
          <h2>${MESES[m]} ${y}</h2><button class="boton-icono" data-mes="1" aria-label="Mes siguiente">${ICONOS.der}</button></div>
        <div class="cal">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<div class="dsem">${d}</div>`).join('')}
          ${celdas.map((d) => {
            const k = iso(d); const ev = delDia(k);
            return `<button class="dia ${d.getMonth() !== m ? 'fuera' : ''} ${k === hoyIso() ? 'hoy' : ''} ${k === diaSel ? 'sel' : ''} ${ev.some((e) => e.tipo === 'partido') ? 'con-partido' : ''}" data-dia="${k}">
              <span class="num">${d.getDate()}</span>
              ${ev.slice(0, 2).map((e) => `<span class="mini ${e.tipo}">${esc(hora(e.hora))} ${esc(e.titulo)}</span>`).join('')}
              ${ev.length > 2 ? `<span class="mini">+${ev.length - 2}</span>` : ''}
              <span class="puntos">${ev.map((e) => `<i class="punto ${e.tipo}"></i>`).join('')}</span></button>`;
          }).join('')}</div>
        <div class="leyenda"><span><i class="punto entrenamiento"></i>Entrenamiento con el equipo</span><span><i class="punto propio"></i>Entreno propio</span><span><i class="punto partido"></i>Partido</span><span><i class="punto otro"></i>Aviso</span></div>
      </div>
      <div class="tarjeta" id="panel-dia" style="scroll-margin-top:70px"><h2>${esc(fechaLarga(diaSel))}<span class="linea"></span>${esStaff() ? `<button class="boton oro peq" data-nuevo>${ICONOS.mas} Añadir</button>` : ''}</h2>
        ${items.length ? items.map((e) => (e.oficial
          ? `<div class="evento partido"><div class="cab"><div><span class="chip partido">Partido oficial</span><h3 style="margin-top:8px">${esc(e.titulo)}</h3><div class="meta">${[hora(e.hora), e.lugar].filter(Boolean).map(esc).join(' · ')}</div></div>
             ${e.p.goles_local != null ? `<a class="boton claro peq" href="#/partido/${e.p.jornada}">Ver acta</a>` : ''}</div>${e.p.goles_local != null ? `<div class="notas"><b>Resultado: ${e.p.goles_local} - ${e.p.goles_visitante}</b></div>` : ''}</div>`
          : tarjetaEvento(e, ctx))).join('')
          : `<div class="vacio">${ICONOS.calendario}<div>No hay nada programado este día.</div></div>`}
      </div></div>`;
    $$('[data-mes]', c).forEach((b) => (b.onclick = () => { mesVisto = new Date(y, m + Number(b.dataset.mes), 1); dibujar(); }));
    $$('[data-dia]', c).forEach((b) => (b.onclick = () => {
      diaSel = b.dataset.dia; dibujar();
      if (window.matchMedia('(max-width: 900px)').matches) $('#panel-dia', c)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
    $('[data-nuevo]', c)?.addEventListener('click', () => editarEvento({ fecha: diaSel, tipo: 'entrenamiento', titulo: 'Entrenamiento', pedir_asistencia: true }, jugadores, fisico, recargar));
    enlazarEventos(c, eventos, ctx, recargar);
  };
  dibujar();
}
function editarEvento(ev, jugadores, fisico, recargar) {
  const nuevo = !ev.id;
  const activos = jugadores.filter((j) => j.activo);
  const conv = new Set(ev.convocados || []);
  const dest = new Set(ev.destinatarios || []);
  const listaJug = (nombre, sel, conEstado) => activos.map((j) => { const f = fisico.find((x) => x.jugador_id === j.id); return `<label class="conv-jug ${conEstado && f && f.estado !== 'disponible' ? 'no-disp' : ''}"><input type="checkbox" name="${nombre}" value="${esc(j.id)}" ${sel.has(j.id) ? 'checked' : ''} data-disp="${!f || f.estado === 'disponible' ? 1 : 0}"><span class="dorsal">${esc(j.dorsal ?? '')}</span><span>${esc(j.nombre)}</span>${conEstado ? chipEstado(f) : ''}</label>`; }).join('');
  modal({
    titulo: nuevo ? (ev.tipo === 'propio' ? 'Nuevo entreno propio' : 'Nuevo evento') : 'Editar', ancho: true,
    cuerpo: `<form id="fev">
      <div class="fila-campos">
        <div class="campo"><label>Tipo</label><select name="tipo">${Object.entries({ entrenamiento: 'Entrenamiento con el equipo', propio: 'Entreno propio (cada jugador lo registra)', partido: 'Partido', otro: 'Otro aviso' }).map(([t, txt]) => `<option value="${t}" ${ev.tipo === t ? 'selected' : ''}>${txt}</option>`).join('')}</select></div>
        <div class="campo"><label>Fecha</label><input type="date" name="fecha" value="${esc(ev.fecha)}" required></div>
        <div class="campo bloque-no-propio"><label>Hora</label><input type="time" name="hora" value="${esc(hora(ev.hora))}"></div>
      </div>
      <div class="campo"><label>Título</label><input name="titulo" value="${esc(ev.titulo)}" required maxlength="120"></div>
      <div class="campo bloque-no-propio"><label>Lugar</label><input name="lugar" value="${esc(ev.lugar)}" maxlength="120"></div>
      <div class="campo"><label id="lbl-notas">Notas para los jugadores</label><textarea name="notas" rows="4" placeholder="Contenido, ejercicios, series, material…">${esc(ev.notas)}</textarea></div>
      <label class="check bloque-no-propio"><input type="checkbox" name="pedir_asistencia" ${ev.pedir_asistencia !== false ? 'checked' : ''}> Pedir a los jugadores que confirmen si van</label>
      <div id="bloque-propio" class="${ev.tipo === 'propio' ? '' : 'oculto'}">
        <div class="titulo-sec">¿Para quién?</div>
        <label class="check"><input type="radio" name="para" value="todos" ${dest.size ? '' : 'checked'}> Todo el equipo</label>
        <label class="check"><input type="radio" name="para" value="algunos" ${dest.size ? 'checked' : ''}> Solo algunos jugadores</label>
        <div id="lista-dest" class="rejilla-conv ${dest.size ? '' : 'oculto'}">${listaJug('dest', dest, false)}</div>
      </div>
      <div id="bloque-conv" class="${ev.tipo === 'partido' ? '' : 'oculto'}">
        <div class="titulo-sec">Convocatoria</div>
        <label class="check"><input type="checkbox" name="convocatoria" ${ev.convocatoria ? 'checked' : ''}> Publicar convocatoria (cada jugador verá si está convocado)</label>
        <div class="fila-campos"><div class="campo"><label>Hora de quedada</label><input type="time" name="hora_quedada" value="${esc(hora(ev.hora_quedada))}"></div>
          <div class="campo"><label>Lugar de quedada</label><input name="lugar_quedada" value="${esc(ev.lugar_quedada)}" maxlength="120"></div></div>
        <div class="barra-herr" style="margin:4px 0 8px"><b><span id="nconv">${conv.size}</span> convocados</b><div style="display:flex;gap:6px"><button type="button" class="boton claro peq" data-conv-todos="1">Todos los disponibles</button><button type="button" class="boton claro peq" data-conv-todos="0">Ninguno</button></div></div>
        <div class="rejilla-conv">${listaJug('conv', conv, true)}</div>
      </div>
    </form>`,
    pie: `<button class="boton claro" data-cerrar>Cancelar</button><button class="boton" form="fev">Guardar</button>`,
    alAbrir: (el, cerrar) => {
      const f = $('#fev', el);
      const contar = () => ($('#nconv', el).textContent = $$('[name=conv]:checked', el).length);
      const segunTipo = () => {
        const t = f.tipo.value;
        $('#bloque-conv', el).classList.toggle('oculto', t !== 'partido');
        $('#bloque-propio', el).classList.toggle('oculto', t !== 'propio');
        $$('.bloque-no-propio', el).forEach((x) => x.classList.toggle('oculto', t === 'propio'));
        $('#lbl-notas', el).textContent = t === 'propio' ? 'Qué tienen que hacer (plan del entreno)' : 'Notas para los jugadores';
      };
      f.tipo.onchange = segunTipo; segunTipo();
      $$('[name=para]', el).forEach((r) => (r.onchange = () => $('#lista-dest', el).classList.toggle('oculto', f.para.value !== 'algunos')));
      $$('[name=conv]', el).forEach((c) => (c.onchange = contar));
      $$('[data-conv-todos]', el).forEach((b) => (b.onclick = () => { $$('[name=conv]', el).forEach((c) => (c.checked = b.dataset.convTodos === '1' && c.dataset.disp === '1')); contar(); }));
      f.onsubmit = async (e) => {
        e.preventDefault();
        const d = datosForm(f); const t = d.tipo;
        const destinatarios = t === 'propio' && f.para.value === 'algunos' ? $$('[name=dest]:checked', el).map((c) => c.value) : [];
        if (t === 'propio' && f.para.value === 'algunos' && !destinatarios.length) return aviso('Elige al menos un jugador.', true);
        const datos = {
          equipo_id: eqId(), tipo: t, fecha: d.fecha, hora: t !== 'propio' && d.hora ? d.hora : null, titulo: d.titulo, lugar: t !== 'propio' ? d.lugar || null : null, notas: d.notas || null,
          destinatarios,
          pedir_asistencia: t !== 'propio' && !!f.pedir_asistencia.checked,
          convocatoria: t === 'partido' && !!f.convocatoria.checked,
          convocados: t === 'partido' ? $$('[name=conv]:checked', el).map((c) => c.value) : [],
          hora_quedada: t === 'partido' && d.hora_quedada ? d.hora_quedada : null,
          lugar_quedada: t === 'partido' ? d.lugar_quedada || null : null,
          actualizado: new Date().toISOString(),
        };
        await intentar(() => (nuevo ? api.insert('eventos', datos) : api.update('eventos', { id: ev.id }, datos)), datos.convocatoria ? 'Convocatoria publicada.' : t === 'propio' ? 'Entreno propio enviado a los jugadores.' : 'Guardado.');
        diaSel = d.fecha; mesVisto = new Date(deIso(d.fecha).getFullYear(), deIso(d.fecha).getMonth(), 1);
        cerrar(); recargar();
      };
    },
  });
}

// ---------------------------------------------------------------------
//  ESTADÍSTICAS
// ---------------------------------------------------------------------
let pestanaStats = null;
async function vEstadisticas(args) {
  const [jugadores, partidos, stats, resultados] = await Promise.all([cargarJugadores(), cargarPartidos(), api.select('estadisticas', { eq: { equipo_id: eqId() } }), api.select('resultados', { eq: { equipo_id: eqId() } })]);
  const jugados = partidos.filter((p) => p.goles_local != null);
  let jugSel = args[0] === 'jugador' ? args[1] : null;
  if (args[0] === 'jugador') pestanaStats = 'jugador';
  else if (args[0] === 'clasificacion') pestanaStats = 'clasificacion';
  else if (args[0] === 'partidos') pestanaStats = 'partidos';
  pestanaStats = pestanaStats || (yo.jugador_id ? 'jugador' : 'partidos');
  if (jugSel && !jugadores.some((x) => x.id === jugSel)) jugSel = null;
  if (!jugSel) jugSel = yo.jugador_id && jugadores.some((j) => j.id === yo.jugador_id) ? yo.jugador_id : null;
  cabecera(equipo.competicion || equipo.nombre, 'Estadísticas', `Datos de las actas oficiales de la FEX · ${jugados.length} jornada${jugados.length === 1 ? '' : 's'} disputada${jugados.length === 1 ? '' : 's'}.`);
  const c = $('#contenido');
  const lista = [...jugadores].sort((a, b) => a.nombre.localeCompare(b.nombre));
  if (!jugSel) jugSel = (lista.find((j) => stats.some((s) => s.jugador_id === j.id)) || lista[0])?.id;

  c.innerHTML = `<div class="pestanas desliza">${[['jugador', 'Por jugador'], ['partidos', 'Partidos'], ['clasificacion', 'Clasificación']].map(([k, t]) => `<button data-p="${k}" class="${pestanaStats === k ? 'activo' : ''}">${t}</button>`).join('')}</div><div id="stats-cuerpo"></div>`;
  $$('[data-p]', c).forEach((b) => (b.onclick = () => { pestanaStats = b.dataset.p; location.hash = pestanaStats === 'jugador' && jugSel ? `#/estadisticas/jugador/${jugSel}` : `#/estadisticas/${pestanaStats}`; }));
  const cuerpo = $('#stats-cuerpo');

  if (pestanaStats === 'clasificacion') {
    const tabla = clasificacion(resultados);
    cuerpo.innerHTML = tabla.length ? `<div class="tarjeta"><h2>Clasificación<span class="linea"></span></h2>${tablaClasificacion(tabla)}
      <p class="ayuda">Calculada con los resultados de todo el grupo publicados por la FEX. En caso de empate a puntos, la FEX aplica además el golaverage particular.</p></div>
      <div class="tarjeta"><h2>Resultados por jornada<span class="linea"></span></h2>${resultadosPorJornada(resultados)}</div>`
      : '<div class="tarjeta"><div class="vacio">Todavía no hay resultados del grupo cargados.</div></div>';
    return;
  }
  if (pestanaStats === 'partidos') {
    const res = jugados.map((p) => ({ p, ...resultadoDe(p) }));
    const t = res.reduce((a, x) => ({ v: a.v + (x.r === 'v'), e: a.e + (x.r === 'e'), d: a.d + (x.r === 'd'), gf: a.gf + x.gf, gc: a.gc + x.gc }), { v: 0, e: 0, d: 0, gf: 0, gc: 0 });
    const ranking = (campo) => jugadores.map((j) => ({ j, t: E.totales(stats.filter((s) => s.jugador_id === j.id)) })).filter((x) => x.t[campo] > 0).sort((a, b) => b.t[campo] - a.t[campo]).slice(0, 5);
    cuerpo.innerHTML = `
      <div class="kpis">
        <div class="kpi destacado"><div class="valor">${t.v * 3 + t.e}</div><div class="etiqueta">Puntos</div></div>
        <div class="kpi"><div class="valor">${res.length}</div><div class="etiqueta">Jugados</div></div>
        <div class="kpi"><div class="valor">${t.v}-${t.e}-${t.d}</div><div class="etiqueta">V · E · D</div></div>
        <div class="kpi"><div class="valor">${t.gf}</div><div class="etiqueta">A favor</div></div>
        <div class="kpi"><div class="valor">${t.gc}</div><div class="etiqueta">En contra</div></div>
      </div>
      <div class="rejilla dos">
        <div class="tarjeta"><h2>Jornadas<span class="linea"></span></h2>
          ${res.length ? `<div class="tabla-wrap"><table class="tabla"><thead><tr><th>J</th><th class="solo-pc">Fecha</th><th>Partido</th><th class="num">Res.</th></tr></thead><tbody>
          ${[...res].reverse().map(({ p, r }) => `<tr class="clic" data-j="${p.jornada}"><td class="jornada">${p.jornada}</td><td class="solo-pc">${esc(fechaCorta(p.fecha))}</td><td>${esc(nombreEquipo(p.local))} <span class="ayuda">vs</span> ${esc(nombreEquipo(p.visitante))}</td><td class="num"><span class="chip ${r}">${p.goles_local}-${p.goles_visitante}</span></td></tr>`).join('')}
          </tbody></table></div>` : '<div class="vacio">Todavía no hay actas cargadas.</div>'}
        </div>
        <div>
          <div class="tarjeta"><h2>Racha<span class="linea"></span></h2><div class="forma">${res.slice(-6).map((x) => `<i class="${x.r}">${x.r.toUpperCase()}</i>`).join('') || '<span class="ayuda">—</span>'}</div></div>
          <div class="tarjeta"><h2>Goleadores<span class="linea"></span></h2>${tablaRanking(ranking('goles'), 'goles')}</div>
          <div class="tarjeta"><h2>Más minutos<span class="linea"></span></h2>${tablaRanking(ranking('minutos'), 'minutos')}</div>
        </div>
      </div>`;
    $$('[data-j]', cuerpo).forEach((tr) => (tr.onclick = () => (location.hash = `#/partido/${tr.dataset.j}`)));
    $$('[data-jug]', cuerpo).forEach((tr) => (tr.onclick = () => { pestanaStats = 'jugador'; location.hash = `#/estadisticas/jugador/${tr.dataset.jug}`; }));
    return;
  }

  // Por jugador
  const j = jugadores.find((x) => x.id === jugSel);
  if (!j) { cuerpo.innerHTML = '<div class="tarjeta"><div class="vacio">No hay jugadores todavía.</div></div>'; return; }
  const filas = stats.filter((s) => s.jugador_id === j.id).sort((a, b) => a.jornada - b.jornada);
  const t = E.totales(filas);
  const verAsist = esStaff() || j.id === yo.jugador_id;
  const [fotos, eventos, asistencias] = await Promise.all([
    j.foto_path ? api.urls('fotos', [j.foto_path]).catch(() => ({})) : {},
    verAsist ? cargarEventos() : [], verAsist ? api.select('asistencias', { eq: { jugador_id: j.id } }) : [],
  ]);
  const asis = verAsist ? asistenciaDe(j.id, eventos, esStaff() ? await api.select('asistencias') : asistencias) : null;
  const totalMin = jugados.reduce((a, p) => a + E.duracion(p.acta || {}), 0) || 1;
  cuerpo.innerHTML = `
    <div class="barra-herr"><div class="selector-jug"><select id="selj" aria-label="Elegir jugador">${lista.map((x) => `<option value="${esc(x.id)}" ${x.id === j.id ? 'selected' : ''}>${x.dorsal ? esc(x.dorsal) + ' · ' : ''}${esc(x.nombre)}${x.id === yo.jugador_id ? ' (yo)' : ''}</option>`).join('')}</select></div></div>
    <div class="perfil-jug"><div class="avatar grande">${fotos[j.foto_path] ? `<img alt="" src="${esc(fotos[j.foto_path])}">` : esc(iniciales(j.nombre))}</div>
      <div><div class="pos">${esc(j.posicion || 'Jugador')}${j.dorsal ? ' · Dorsal ' + esc(j.dorsal) : ''}</div><h2>${esc(j.nombre)}</h2>
      <div class="ayuda" style="color:var(--gris-2)">${t.convocatorias} convocatoria${t.convocatorias === 1 ? '' : 's'} de ${jugados.length}</div></div>
      <div class="dorsal-grande">${esc(j.dorsal || '')}</div></div>
    <div class="kpis">
      <div class="kpi destacado"><div class="valor">${t.jugados}</div><div class="etiqueta">Partidos jugados</div></div>
      <div class="kpi"><div class="valor">${t.titular}</div><div class="etiqueta">Titular</div></div>
      <div class="kpi"><div class="valor">${t.minutos}'</div><div class="etiqueta">Minutos</div></div>
      <div class="kpi destacado"><div class="valor">${t.goles}</div><div class="etiqueta">Goles${t.penaltis ? ` (${t.penaltis} pen.)` : ''}</div></div>
      <div class="kpi"><div class="valor">${t.amarillas}</div><div class="etiqueta"><span class="tarj-icono amarilla"></span> Amarillas</div></div>
      <div class="kpi"><div class="valor">${t.rojas}</div><div class="etiqueta"><span class="tarj-icono roja"></span> Expulsiones</div></div>
      ${asis ? `<div class="kpi"><div class="valor">${asis.pct == null ? '—' : asis.pct + '%'}</div><div class="etiqueta">Asistencia${asis.total ? ` (${asis.presentes}/${asis.total})` : ''}</div></div>` : ''}
    </div>
    <div class="tarjeta"><h2>Evolución<span class="linea"></span><span class="ayuda" style="margin:0">${Math.round((t.minutos / totalMin) * 100)}% de los minutos</span></h2>
      ${graficoEvolucion(jugados, filas)}</div>
    <div class="tarjeta"><h2>Jornada a jornada<span class="linea"></span></h2>
      <div class="tabla-wrap"><table class="tabla"><thead><tr><th>J</th><th>Rival</th><th class="num">Res.</th><th>Papel</th><th class="num">Min</th><th class="num">Goles</th><th class="num">Tarj.</th></tr></thead><tbody>
      ${jugados.map((p) => {
        const f = filas.find((x) => x.jornada === p.jornada); const r = resultadoDe(p);
        const papel = !f ? '<span class="ayuda">No convocado</span>' : f.titular ? `Titular${f.minuto_sale ? ` <span class="ayuda">(sale ${f.minuto_sale}')</span>` : ''}` : f.minutos > 0 ? `Suplente <span class="ayuda">(entra ${f.minuto_entra}')</span>` : '<span class="ayuda">Suplente sin jugar</span>';
        return `<tr class="clic" data-j="${p.jornada}"><td class="jornada">${p.jornada}</td><td>${r.loc ? '' : '<span class="ayuda">en</span> '}${esc(r.rival)}</td><td class="num"><span class="chip ${r.r}">${r.gf}-${r.gc}</span></td><td>${papel}</td>
          <td class="num">${f ? f.minutos + "'" : '—'}</td><td class="num">${f?.goles ? `<b>${f.goles}</b>` : f ? '0' : '—'}</td>
          <td class="num">${f ? ('<span class="tarj-icono amarilla"></span>'.repeat(f.amarillas) + (f.rojas ? '<span class="tarj-icono roja"></span>' : '')) || '—' : '—'}</td></tr>`;
      }).join('') || '<tr><td colspan="7"><div class="vacio">Todavía no hay actas cargadas.</div></td></tr>'}
      </tbody></table></div>
      ${!filas.length && jugados.length ? '<p class="ayuda">Este jugador no aparece en ninguna acta oficial todavía. Las estadísticas se rellenan solas cuando sale convocado.</p>' : ''}
    </div>`;
  $('#selj', cuerpo).onchange = (e) => (location.hash = `#/estadisticas/jugador/${e.target.value}`);
  $$('[data-j]', cuerpo).forEach((tr) => (tr.onclick = () => (location.hash = `#/partido/${tr.dataset.j}`)));
}
function graficoEvolucion(jugados, filas) {
  if (!jugados.length) return '<div class="ayuda">Sin partidos todavía.</div>';
  let acum = 0;
  const cols = jugados.map((p) => {
    const f = filas.find((x) => x.jornada === p.jornada); const dur = E.duracion(p.acta || {});
    const min = f?.minutos || 0; acum += f?.goles || 0;
    return { j: p.jornada, min, pct: Math.round((min / dur) * 100), goles: f?.goles || 0, acum, conv: !!f, tit: f?.titular };
  });
  const maxAcum = Math.max(1, ...cols.map((c) => c.acum));
  return `<div class="grafico" role="img" aria-label="Minutos y goles por jornada">
    ${cols.map((c) => `<div class="col" title="J${c.j}: ${c.min} min · ${c.goles} goles">
      <div class="goles">${'<i></i>'.repeat(Math.min(c.goles, 4))}</div>
      <div class="barra-v"><span class="${c.tit ? 'tit' : c.conv ? 'sup' : ''}" style="height:${Math.max(c.conv ? 3 : 0, c.pct)}%"></span><em style="bottom:${(c.acum / maxAcum) * 100}%" class="${c.acum ? '' : 'oculto'}"></em></div>
      <div class="lbl">J${c.j}</div></div>`).join('')}
  </div>
  <div class="leyenda"><span><i class="cuadro tit"></i>Minutos de titular</span><span><i class="cuadro sup"></i>Minutos de suplente</span><span><i class="balon-l"></i>Goles en la jornada</span><span><i class="punto-acum"></i>Goles acumulados</span></div>`;
}
function tablaRanking(items, campo) {
  if (!items.length) return '<div class="ayuda">—</div>';
  return `<table class="tabla"><tbody>${items.map((x, i) => `<tr class="clic" data-jug="${esc(x.j.id)}"><td style="width:28px"><b>${i + 1}</b></td><td>${esc(x.j.nombre)}</td><td class="num"><b>${x.t[campo]}${campo === 'minutos' ? "'" : ''}</b></td></tr>`).join('')}</tbody></table>`;
}
function tablaClasificacion(tabla, mini = false) {
  return `<div class="tabla-wrap"><table class="tabla clasif"><thead><tr><th>#</th><th>Equipo</th><th class="num">Pts</th><th class="num">PJ</th>${mini ? '' : '<th class="num solo-pc">G</th><th class="num solo-pc">E</th><th class="num solo-pc">P</th><th class="num">GF</th><th class="num">GC</th><th class="num">DG</th><th class="solo-pc">Últimos</th>'}</tr></thead><tbody>
    ${tabla.map((t, i) => `<tr class="${esNuestro(t.equipo) ? 'nuestra' : ''}"><td><b>${i + 1}</b></td><td>${esc(nombreEquipo(t.equipo))}</td><td class="num"><b>${t.pts}</b></td><td class="num">${t.pj}</td>
      ${mini ? '' : `<td class="num solo-pc">${t.g}</td><td class="num solo-pc">${t.e}</td><td class="num solo-pc">${t.p}</td><td class="num">${t.gf}</td><td class="num">${t.gc}</td><td class="num">${t.gf - t.gc > 0 ? '+' : ''}${t.gf - t.gc}</td><td class="solo-pc"><div class="forma peq">${t.forma.slice(-5).map((f) => `<i class="${f}">${f.toUpperCase()}</i>`).join('')}</div></td>`}</tr>`).join('')}
  </tbody></table></div>`;
}
function resultadosPorJornada(resultados) {
  const js = [...new Set(resultados.map((r) => r.jornada))].sort((a, b) => b - a);
  return js.map((j) => `<details ${j === js[0] ? 'open' : ''}><summary>Jornada ${j}</summary><ul class="lista-simple">${resultados.filter((r) => r.jornada === j).map((r) => `<li class="${esNuestro(r.local) || esNuestro(r.visitante) ? 'nuestra' : ''}"><span style="flex:1;text-align:right">${esc(nombreEquipo(r.local))}</span><b class="resultado" style="min-width:56px;text-align:center">${r.goles_local ?? '-'} - ${r.goles_visitante ?? '-'}</b><span style="flex:1">${esc(nombreEquipo(r.visitante))}</span></li>`).join('')}</ul></details>`).join('');
}

// ---------------------------------------------------------------------
//  ACTA DE UN PARTIDO
// ---------------------------------------------------------------------
async function vPartido(jornada) {
  const [p] = await api.select('partidos', { eq: { equipo_id: eqId(), jornada } });
  if (!p || !p.acta) { cabecera('Partido', `Jornada ${jornada}`); $('#contenido').innerHTML = '<div class="tarjeta"><div class="vacio">Acta no disponible.</div></div>'; return; }
  const a = p.acta; const m = E.marcador(a);
  cabecera(`Jornada ${jornada} · ${fechaLarga(p.fecha)}`, 'Acta del partido', `${p.estadio || ''}${p.ciudad ? ' · ' + p.ciudad : ''} · ${E.duracion(a)} minutos jugados`);
  const bloque = (eq) => {
    const tarj = E.tarjetasDetalladas(eq);
    return `<div class="tarjeta"><h2 style="${esNuestro(eq.nombre) ? 'color:#8a6a1f' : ''}">${esc(nombreEquipo(eq.nombre))}<span class="linea"></span></h2>
      <div class="titulo-sec">Titulares</div><ul class="lista-simple">${eq.titulares.map((j) => `<li><span class="dorsal">${esc(j.dorsal)}</span>${esc(E.nombreCorto(j.nombre))} <span class="ayuda solo-pc" style="margin:0 0 0 auto">${esc(j.nombre)}</span></li>`).join('')}</ul>
      <div class="titulo-sec">Suplentes</div><ul class="lista-simple">${eq.suplentes.map((j) => `<li><span class="dorsal">${esc(j.dorsal)}</span>${esc(E.nombreCorto(j.nombre))}</li>`).join('')}</ul>
      ${eq.sustituciones.length ? `<div class="titulo-sec">Cambios</div><ul class="lista-simple">${eq.sustituciones.map((s) => `<li><b style="width:44px">${esc(E.minutoTexto(s.minuto))}</b>${ICONOS.cambio}<span><span style="color:var(--verde)">▲ ${esc(E.nombreCorto(s.entra.nombre))}</span> · <span style="color:var(--rojo)">▼ ${esc(E.nombreCorto(s.sale.nombre))}</span></span></li>`).join('')}</ul>` : ''}
      ${tarj.length ? `<div class="titulo-sec">Tarjetas</div><ul class="lista-simple">${tarj.map((t) => `<li><b style="width:44px">${esc(E.minutoTexto(t.minuto))}</b><span class="tarj-icono ${t.expulsion ? 'roja' : 'amarilla'}"></span>${esc(E.nombreCorto(t.jugador))}${t.expulsion ? ` <span class="chip d">${esc(t.detalle)}</span>` : ''}</li>`).join('')}</ul>` : ''}
      <div class="titulo-sec">Cuerpo técnico</div><ul class="lista-simple">${eq.staff.map((s) => `<li><span class="ayuda" style="margin:0;min-width:110px">${esc(s.cargo)}</span>${esc(s.nombre)}</li>`).join('')}</ul>
    </div>`;
  };
  const [eqL, eqV] = [a.equipos.find((e) => E.mismoNombre(e.nombre, a.local)) || a.equipos[0], a.equipos.find((e) => E.mismoNombre(e.nombre, a.visitante)) || a.equipos[1]];
  $('#contenido').innerHTML = `
    <div class="barra-herr"><a class="boton claro peq" href="#/estadisticas/partidos">${ICONOS.izq} Volver</a>
      <div style="display:flex;gap:6px">${jornada > 1 ? `<a class="boton claro peq" href="#/partido/${jornada - 1}">J${jornada - 1}</a>` : ''}<a class="boton claro peq" href="#/partido/${jornada + 1}">J${jornada + 1}</a></div></div>
    <div class="marcador-acta"><div class="eq ${esNuestro(a.local) ? 'nuestro' : ''}">${esc(nombreEquipo(a.local))}</div><div class="tanteo">${m.gl} - ${m.gv}</div><div class="eq ${esNuestro(a.visitante) ? 'nuestro' : ''}">${esc(nombreEquipo(a.visitante))}</div>
      <div class="info">${esc(fechaCorta(p.fecha))} · ${esc(p.hora || '')} h · Árbitro: ${esc(a.arbitros.find((x) => x.rol === 'Árbitro')?.nombre || '—')}</div></div>
    <div class="tarjeta"><h2>Goles<span class="linea"></span></h2>
      ${m.goles.length ? m.goles.map((g) => `<div class="linea-gol"><span class="min">${esc(E.minutoTexto(g.minuto))}</span>${ICONOS.balon}<div><b>${esc(E.nombreCorto(g.jugador))}</b>${g.tipo === 'penalti' ? ' <span class="chip">Penalti</span>' : g.tipo === 'propia' ? ' <span class="chip d">Propia puerta</span>' : ''}<div class="ayuda" style="margin:0">${esc(nombreEquipo(g.equipo))}</div></div><span class="marc">${esc(g.marcador)}</span></div>`).join('') : '<div class="ayuda">Sin goles.</div>'}
      <div class="titulo-sec">Árbitros</div><ul class="lista-simple">${a.arbitros.map((x) => `<li><span class="ayuda" style="margin:0;min-width:90px">${esc(x.rol)}</span>${esc(x.nombre)}</li>`).join('')}</ul>
    </div>
    <div class="rejilla" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">${bloque(eqL)}${bloque(eqV)}</div>`;
}

// ---------------------------------------------------------------------
//  ENTRENAMIENTOS: entrenos propios (staff los crea, el jugador los registra) + comentarios
// ---------------------------------------------------------------------
async function vEntrenamientos(args) {
  const c = $('#contenido');
  if (!esStaff() && !yo.jugador_id) { cabecera('Entrenos', 'Entrenamientos'); c.innerHTML = '<div class="tarjeta"><div class="vacio">Tu usuario no está vinculado a ningún jugador.</div></div>'; return; }
  const [jugadores, eventos, fisico] = await Promise.all([cargarJugadores(), cargarEventos(), cargarFisico()]);
  const propios = eventos.filter((e) => e.tipo === 'propio').sort((a, b) => b.fecha.localeCompare(a.fecha));
  const ids = esStaff() ? jugadores.map((j) => j.id) : [yo.jugador_id];
  const registros = await api.select('registros', { inn: { jugador_id: ids }, order: ['fecha desc', 'creado desc'], limit: 200 });
  const [urls, comentarios, perfiles] = await Promise.all([
    api.urls('fotos', registros.flatMap((r) => r.fotos || [])).catch(() => ({})),
    registros.length ? api.select('comentarios', { inn: { registro_id: registros.map((r) => r.id) }, order: 'creado' }) : [],
    esStaff() ? api.select('perfiles') : [],
  ]);
  const ctx = { jugadores, registros, urls, comentarios, perfiles };
  const recargar = () => vEntrenamientos(args);
  const verPropio = args[0] === 'propio' ? propios.find((e) => e.id === args[1]) : null;

  if (verPropio) {
    cabecera(`Entreno propio · ${fechaLarga(verPropio.fecha)}`, verPropio.titulo, esStaff() ? 'Plan del entreno y lo que ha registrado cada jugador.' : 'Lo que te ha pedido el cuerpo técnico. Cuando lo hagas, regístralo con fotos.');
    const plan = `<div class="tarjeta plan"><h2>Qué hay que hacer<span class="linea"></span>${esStaff() ? `<button class="boton claro peq" data-editar-ev>${ICONOS.editar} Editar</button>` : ''}</h2>
      <div class="notas" style="margin:0">${esc(verPropio.notas || 'Sin indicaciones.')}</div></div>`;
    if (esStaff()) {
      const dest = destinatariosDe(verPropio, jugadores);
      const regs = registros.filter((r) => r.evento_id === verPropio.id);
      const pendientes = dest.filter((j) => !regs.some((r) => r.jugador_id === j.id));
      c.innerHTML = `<div class="barra-herr"><a class="boton claro peq" href="#/entrenamientos">${ICONOS.izq} Volver</a><span class="chip ${regs.length >= dest.length && dest.length ? 'v' : ''}">${regs.length}/${dest.length} registrados</span></div>
        ${plan}
        <div class="tarjeta"><h2>Registros<span class="linea"></span></h2>${regs.length ? regs.map((r) => registroHTML(r, ctx)).join('') : '<div class="vacio">Nadie lo ha registrado todavía.</div>'}</div>
        ${pendientes.length ? `<div class="tarjeta"><h2>Pendientes<span class="linea"></span></h2><ul class="lista-simple">${pendientes.map((j) => `<li><span class="dorsal">${esc(j.dorsal ?? '')}</span>${esc(j.nombre)}${chipEstado(fisico.find((x) => x.jugador_id === j.id))}</li>`).join('')}</ul></div>` : ''}`;
    } else {
      const mio = registros.find((r) => r.evento_id === verPropio.id);
      c.innerHTML = `<div class="barra-herr"><a class="boton claro peq" href="#/entrenamientos">${ICONOS.izq} Volver</a><span></span></div>${plan}
        ${mio ? `<div class="tarjeta"><h2>Lo que registraste<span class="linea"></span></h2>${registroHTML(mio, ctx)}</div>`
          : `<div class="tarjeta"><div class="vacio">${ICONOS.entreno}<div>Todavía no lo has registrado.</div><button class="boton oro" style="margin-top:12px" data-registrar>${ICONOS.mas} Registrar lo que hice</button></div></div>`}`;
      $('[data-registrar]', c)?.addEventListener('click', () => formRegistro({ evento: verPropio, jugadorId: yo.jugador_id }, recargar));
    }
    $('[data-editar-ev]', c)?.addEventListener('click', () => editarEvento(verPropio, jugadores, fisico, recargar));
    enlazarRegistros(c, ctx, recargar);
    return;
  }

  if (esStaff()) {
    cabecera(equipo.nombre, 'Entrenamientos', 'Crea entrenos propios para todo el equipo o para jugadores concretos. Aparecen en su agenda y cada uno registra lo que ha hecho, con fotos.');
    const filtro = args[0] === 'jugador' ? args[1] : '';
    const regs = registros.filter((r) => !filtro || r.jugador_id === filtro);
    c.innerHTML = `<div class="barra-herr"><span></span><button class="boton oro" data-nuevo>${ICONOS.mas} Nuevo entreno propio</button></div>
      <div class="rejilla dos">
        <div class="tarjeta"><h2>Entrenos propios<span class="linea"></span></h2>
          ${propios.length ? propios.map((e) => { const dest = destinatariosDe(e, jugadores); const hechos = registros.filter((r) => r.evento_id === e.id).length; return `<a class="fila-propio" href="#/entrenamientos/propio/${esc(e.id)}">
            <div class="fecha-caja"><b>${deIso(e.fecha).getDate()}</b><small>${MESES[deIso(e.fecha).getMonth()].slice(0, 3)}</small></div>
            <div style="flex:1;min-width:0"><b>${esc(e.titulo)}</b><small>${(e.destinatarios || []).length ? `Para ${dest.length} jugador${dest.length === 1 ? '' : 'es'}` : 'Todo el equipo'}</small></div>
            <span class="chip ${hechos >= dest.length && dest.length ? 'v' : ''}">${hechos}/${dest.length}</span></a>`; }).join('') : `<div class="vacio">${ICONOS.entreno}<div>Aún no has creado entrenos propios.</div></div>`}
        </div>
        <div class="tarjeta"><h2>Últimos registros<span class="linea"></span></h2>
          <div class="selector-jug" style="margin-bottom:10px"><select id="filj"><option value="">Todos los jugadores</option>${jugadores.map((j) => `<option value="${esc(j.id)}" ${j.id === filtro ? 'selected' : ''}>${esc(j.nombre)}</option>`).join('')}</select></div>
          ${regs.length ? regs.slice(0, 30).map((r) => registroHTML(r, ctx)).join('') : '<div class="vacio">Sin registros.</div>'}
        </div></div>`;
    $('[data-nuevo]', c).onclick = () => editarEvento({ fecha: hoyIso(), tipo: 'propio', titulo: '', pedir_asistencia: false }, jugadores, fisico, recargar);
    $('#filj', c).onchange = (e) => (location.hash = e.target.value ? `#/entrenamientos/jugador/${e.target.value}` : '#/entrenamientos');
    enlazarRegistros(c, ctx, recargar);
    return;
  }

  // Jugador
  cabecera('Mi diario de trabajo', 'Entrenamientos', 'Tus entrenos propios: lo que te pide el cuerpo técnico y lo que haces por tu cuenta.');
  const pendientes = propios.filter((e) => !registros.some((r) => r.evento_id === e.id));
  c.innerHTML = `<div class="barra-herr"><span></span><button class="boton claro" data-libre>${ICONOS.mas} Registrar entreno por mi cuenta</button></div>
    ${pendientes.length ? `<div class="tarjeta"><h2>Pendientes de registrar<span class="linea"></span></h2>${pendientes.map((e) => `<a class="fila-propio" href="#/entrenamientos/propio/${esc(e.id)}">
      <div class="fecha-caja"><b>${deIso(e.fecha).getDate()}</b><small>${MESES[deIso(e.fecha).getMonth()].slice(0, 3)}</small></div>
      <div style="flex:1;min-width:0"><b>${esc(e.titulo)}</b><small>${esc((e.notas || '').slice(0, 80))}</small></div><span class="boton oro peq">Registrar</span></a>`).join('')}</div>` : ''}
    <div class="tarjeta"><h2>Mis registros<span class="linea"></span></h2>${registros.length ? registros.map((r) => registroHTML(r, ctx)).join('') : `<div class="vacio">${ICONOS.entreno}<div>Todavía no hay registros.</div></div>`}</div>`;
  $('[data-libre]', c).onclick = () => formRegistro({ jugadorId: yo.jugador_id }, recargar);
  enlazarRegistros(c, ctx, recargar);
}

function registroHTML(r, { jugadores, urls, comentarios, perfiles }) {
  const coms = comentarios.filter((x) => x.registro_id === r.id);
  const nombreJ = jugadores.find((j) => j.id === r.jugador_id)?.nombre || 'Jugador';
  const autorDe = (id) => (id === yo.id ? 'Tú' : esStaff() ? perfiles.find((p) => p.id === id)?.nombre || 'Jugador' : (perfiles.find((p) => p.id === id)?.rol === 'entrenador' ? 'Entrenador' : 'Cuerpo técnico'));
  const puedeEditar = esStaff() || r.jugador_id === yo.jugador_id;
  return `<article class="registro">
    <div class="cab"><div><h3>${esc(r.titulo)}</h3><div class="meta">${esc(fechaLarga(r.fecha))}${esStaff() ? ' · <b>' + esc(nombreJ) + '</b>' : ''}${r.evento_id ? ' · <span class="chip propio">Entreno propio</span>' : ''}</div></div>
      ${puedeEditar ? `<div class="acciones-ev"><button class="boton-icono" data-editar-reg="${esc(r.id)}" title="Editar">${ICONOS.editar}</button><button class="boton-icono" data-borrar-reg="${esc(r.id)}" title="Borrar">${ICONOS.papelera}</button></div>` : ''}</div>
    ${r.descripcion ? `<p>${esc(r.descripcion)}</p>` : ''}
    ${(r.fotos || []).length ? `<div class="galeria">${r.fotos.map((f) => (urls[f] ? `<button data-foto="${esc(urls[f])}"><img loading="lazy" alt="Foto del entrenamiento" src="${esc(urls[f])}"></button>` : '')).join('')}</div>` : ''}
    <div class="comentarios">${coms.map((k) => `<div class="comentario ${k.autor === yo.id ? 'mio' : ''}"><b>${esc(autorDe(k.autor))}</b><span>${esc(k.texto)}</span><small>${esc(fechaCorta(String(k.creado).slice(0, 10)))}${k.autor === yo.id || esStaff() ? ` · <a href="#" data-borrar-com="${esc(k.id)}">borrar</a>` : ''}</small></div>`).join('')}
      <form class="nuevo-com" data-reg="${esc(r.id)}"><input name="texto" placeholder="${esStaff() ? 'Escribe un comentario al jugador…' : 'Responder al cuerpo técnico…'}" maxlength="2000" required><button class="boton-icono" aria-label="Enviar">${ICONOS.enviar}</button></form>
    </div></article>`;
}
function enlazarRegistros(c, ctx, recargar) {
  $$('[data-foto]', c).forEach((b) => (b.onclick = () => visor(b.dataset.foto)));
  $$('.nuevo-com', c).forEach((f) => (f.onsubmit = async (e) => {
    e.preventDefault(); const texto = f.texto.value.trim(); if (!texto) return;
    f.querySelector('button').disabled = true;
    await intentar(() => api.insert('comentarios', { registro_id: f.dataset.reg, texto, autor: yo.id }), 'Comentario enviado.').finally(() => (f.querySelector('button').disabled = false));
    recargar();
  }));
  $$('[data-borrar-com]', c).forEach((a) => (a.onclick = async (e) => { e.preventDefault(); await intentar(() => api.delete('comentarios', { id: a.dataset.borrarCom })); recargar(); }));
  $$('[data-editar-reg]', c).forEach((b) => (b.onclick = () => { const r = ctx.registros.find((x) => x.id === b.dataset.editarReg); formRegistro({ registro: r, jugadorId: r.jugador_id, urls: ctx.urls }, recargar); }));
  $$('[data-borrar-reg]', c).forEach((b) => (b.onclick = async () => {
    const r = ctx.registros.find((x) => x.id === b.dataset.borrarReg);
    if (!(await confirmar('¿Borrar este registro y sus fotos?'))) return;
    await intentar(async () => { await api.delete('registros', { id: r.id }); await api.borrarArchivos('fotos', r.fotos || []).catch(() => {}); }, 'Registro borrado.');
    recargar();
  }));
}

/** Formulario para registrar (o editar) un entreno: libre o enlazado a un entreno propio. */
function formRegistro({ registro, evento, jugadorId, urls = {} }, alTerminar) {
  const nuevo = !registro;
  let archivos = [];
  let fotosActuales = [...(registro?.fotos || [])];
  const quitadas = [];
  modal({
    titulo: nuevo ? (evento ? `Registrar: ${evento.titulo}` : 'Registrar entreno por mi cuenta') : 'Editar registro',
    cuerpo: `<form id="freg">
      ${evento?.notas ? `<div class="plan-mini"><b>Plan:</b> ${esc(evento.notas)}</div>` : ''}
      <div class="fila-campos"><div class="campo"><label>Fecha</label><input type="date" name="fecha" value="${esc(registro?.fecha || evento?.fecha || hoyIso())}" required></div>
        <div class="campo"><label>Título</label><input name="titulo" value="${esc(registro?.titulo || evento?.titulo || '')}" placeholder="Ej.: Gimnasio + carrera continua" required maxlength="120"></div></div>
      <div class="campo"><label>¿Qué has hecho?</label><textarea name="descripcion" rows="5" placeholder="Ejercicios, series, tiempos, sensaciones…">${esc(registro?.descripcion)}</textarea></div>
      <div class="campo"><label>Fotos</label>
        <div class="previas" id="actuales"></div>
        <div class="subida" id="zona">${ICONOS.subir}<div><b>Añade fotos del entrenamiento</b></div><div class="ayuda">Puedes subir varias (máx. 10)</div>
          <div class="botones-foto">
            <label class="boton oro">${ICONOS.galeria}<span>Galería</span><input type="file" accept="image/*" multiple hidden id="ffotos"></label>
            <label class="boton claro">${ICONOS.camara}<span>Cámara</span><input type="file" accept="image/*" capture="environment" hidden id="fcamara"></label>
          </div></div>
        <div class="previas" id="previas"></div></div>
    </form>`,
    pie: `<button class="boton claro" data-cerrar>Cancelar</button><button class="boton" form="freg" id="guardar">Guardar</button>`,
    alAbrir: (el, cerrar) => {
      const pintarActuales = () => {
        $('#actuales', el).innerHTML = fotosActuales.map((f, i) => `<div class="previa">${urls[f] ? `<img alt="" src="${esc(urls[f])}">` : '<div class="sin-foto"></div>'}<button type="button" data-quitar-act="${i}" aria-label="Quitar foto">×</button></div>`).join('');
        $$('[data-quitar-act]', el).forEach((b) => (b.onclick = () => { quitadas.push(...fotosActuales.splice(Number(b.dataset.quitarAct), 1)); pintarActuales(); }));
      };
      const pintarPrevias = () => {
        $('#previas', el).innerHTML = archivos.map((f, i) => `<div class="previa"><img alt="" src="${URL.createObjectURL(f)}"><button type="button" data-quitar="${i}" aria-label="Quitar foto">×</button></div>`).join('');
        $$('[data-quitar]', el).forEach((b) => (b.onclick = () => { archivos.splice(Number(b.dataset.quitar), 1); pintarPrevias(); }));
      };
      pintarActuales();
      const anadir = (lista) => { archivos = [...archivos, ...[...lista].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))].slice(0, 10 - fotosActuales.length); pintarPrevias(); };
      $('#ffotos', el).onchange = (e) => { anadir(e.target.files); e.target.value = ''; };
      $('#fcamara', el).onchange = (e) => { anadir(e.target.files); e.target.value = ''; };
      const z = $('#zona', el);
      z.ondragover = (e) => { e.preventDefault(); z.classList.add('encima'); };
      z.ondragleave = () => z.classList.remove('encima');
      z.ondrop = (e) => { e.preventDefault(); z.classList.remove('encima'); anadir(e.dataTransfer.files); };
      $('#freg', el).onsubmit = async (e) => {
        e.preventDefault();
        const d = datosForm(e.target);
        const b = $('#guardar', el); b.disabled = true; b.textContent = 'Guardando…';
        try {
          const nuevas = [];
          for (const [i, f] of archivos.entries()) {
            b.textContent = `Subiendo ${i + 1}/${archivos.length}…`;
            nuevas.push(await api.subir('fotos', `registros/${jugadorId}/${uuid()}.jpg`, await comprimir(f)));
          }
          const datos = { fecha: d.fecha, titulo: d.titulo, descripcion: d.descripcion || null, fotos: [...fotosActuales, ...nuevas] };
          if (nuevo) await api.insert('registros', { ...datos, jugador_id: jugadorId, evento_id: evento?.id || null });
          else await api.update('registros', { id: registro.id }, datos);
          if (quitadas.length) api.borrarArchivos('fotos', quitadas).catch(() => {});
          aviso(nuevo ? 'Entreno registrado.' : 'Registro actualizado.'); cerrar(); alTerminar();
        } catch (err) { aviso(err.message, true); b.disabled = false; b.textContent = 'Guardar'; }
      };
    },
  });
}
async function comprimir(file, max = 1200) {
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const cv = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.72));
    return blob ? new File([blob], 'foto.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}

// ---------------------------------------------------------------------
//  DOCUMENTOS: generales (club / equipo) e individuales privados jugador ↔ cuerpo técnico
// ---------------------------------------------------------------------
let pestanaDocs = 'generales', filtroDocJug = '';
async function vDocumentos() {
  const [todos, jugadores, perfiles] = await Promise.all([api.select('documentos', { order: 'creado desc' }), cargarJugadores(), esStaff() ? api.select('perfiles') : []]);
  _perfilJugador = new Map(perfiles.filter((p) => p.rol === 'jugador').map((p) => [p.id, p.jugador_id]));
  const generales = todos.filter((d) => d.alcance === 'club' || (d.alcance === 'equipo' && d.equipo_id === eqId()));
  const privados = todos.filter((d) => d.alcance === 'jugador' && d.equipo_id === eqId());
  const nombreJ = (id) => jugadores.find((j) => j.id === id)?.nombre || '';
  const c = $('#contenido');
  if (esStaff()) cabecera(equipo.nombre, 'Documentos', 'Envía documentos a todo el club, a todo el equipo o a jugadores concretos. Lo que te envía cada jugador solo lo veis él y el cuerpo técnico.');
  else cabecera('Tus documentos', 'Documentos', 'Los generales del club y del equipo, y tus documentos privados con el cuerpo técnico.');
  const recibidos = esStaff() ? privados.filter((d) => recibidosDeJugador(d, jugadores)) : [];
  const dibujar = () => {
    let lista;
    if (pestanaDocs === 'generales') lista = generales;
    else if (pestanaDocs === 'recibidos') lista = recibidos.filter((d) => !filtroDocJug || d.jugador_id === filtroDocJug);
    else lista = privados.filter((d) => (esStaff() ? !recibidosDeJugador(d, jugadores) : true) && (!filtroDocJug || d.jugador_id === filtroDocJug));
    const pest = esStaff()
      ? [['generales', 'Para todos'], ['privados', 'Enviados a jugadores'], ['recibidos', `Recibidos de jugadores${recibidos.length ? ` (${recibidos.length})` : ''}`]]
      : [['generales', 'Club y equipo'], ['privados', 'Privados']];
    c.innerHTML = `<div class="barra-herr">
      <div class="pestanas desliza" style="margin:0">${pest.map(([k, t]) => `<button data-pd="${k}" class="${pestanaDocs === k ? 'activo' : ''}">${esc(t)}</button>`).join('')}</div>
      <button class="boton oro" data-subir>${ICONOS.mas} ${esStaff() ? 'Enviar documento' : 'Enviar al cuerpo técnico'}</button></div>
      ${esStaff() && pestanaDocs !== 'generales' ? `<div class="selector-jug" style="margin-bottom:12px"><select id="fdj"><option value="">Todos los jugadores</option>${jugadores.map((j) => `<option value="${esc(j.id)}" ${j.id === filtroDocJug ? 'selected' : ''}>${esc(j.nombre)}</option>`).join('')}</select></div>` : ''}
      ${!esStaff() && pestanaDocs === 'privados' ? '<p class="ayuda" style="margin-top:0">Solo los ves tú y el cuerpo técnico de tu equipo.</p>' : ''}
      <div class="tarjeta">${lista.length ? lista.map((d) => {
        const ext = (d.nombre_archivo || d.path).split('.').pop().slice(0, 4).toUpperCase();
        const etiqueta = d.alcance === 'club' ? 'Todo el club' : d.alcance === 'equipo' ? 'Todo el equipo' : esStaff() ? (recibidosDeJugador(d, jugadores) ? `De ${nombreJ(d.jugador_id)}` : `Para ${nombreJ(d.jugador_id)}`) : (d.subido_por === yo.id ? 'Enviado por ti' : 'Del cuerpo técnico');
        return `<div class="doc"><div class="ico">${esc(ext)}</div><div class="info"><b>${esc(d.titulo)}</b>
          <small><span class="chip ${d.alcance === 'jugador' ? 'privado' : ''}">${esc(etiqueta)}</span> ${[d.categoria, fechaCorta(String(d.creado).slice(0, 10)), d.tamano ? tamano(d.tamano) : ''].filter(Boolean).map(esc).join(' · ')}</small>
          ${d.descripcion ? `<div class="ayuda" style="margin:2px 0 0">${esc(d.descripcion)}</div>` : ''}</div>
          <div class="acciones"><button class="boton claro peq" data-bajar="${esc(d.id)}">${ICONOS.bajar}<span>Abrir</span></button>
          ${puedeBorrarDoc(d) ? `<button class="boton-icono" data-borrar="${esc(d.id)}" title="Borrar">${ICONOS.papelera}</button>` : ''}</div></div>`;
      }).join('') : `<div class="vacio">${ICONOS.docs}<div>No hay documentos aquí.</div></div>`}</div>`;
    $$('[data-pd]', c).forEach((b) => (b.onclick = () => { pestanaDocs = b.dataset.pd; dibujar(); }));
    $('#fdj', c)?.addEventListener('change', (e) => { filtroDocJug = e.target.value; dibujar(); });
    $$('[data-bajar]', c).forEach((b) => (b.onclick = async () => {
      const d = todos.find((x) => x.id === b.dataset.bajar);
      const url = await intentar(() => api.descargar('documentos', d.path, d.nombre_archivo));
      if (url) window.open(url, '_blank', 'noopener');
    }));
    $$('[data-borrar]', c).forEach((b) => (b.onclick = async () => {
      const d = todos.find((x) => x.id === b.dataset.borrar);
      if (!(await confirmar(`¿Borrar "${d.titulo}"?`))) return;
      await intentar(async () => { await api.delete('documentos', { id: d.id }); if (!todos.some((x) => x.id !== d.id && x.path === d.path)) await api.borrarArchivos('documentos', [d.path]).catch(() => {}); }, 'Documento borrado.');
      vDocumentos();
    }));
    $('[data-subir]', c).onclick = () => enviarDocumento(jugadores, [...new Set(todos.map((d) => d.categoria).filter(Boolean))]);
  };
  dibujar();
}
// Para saber si un documento privado lo envió el propio jugador
let _perfilJugador = new Map();
function recibidosDeJugador(d) { return d.alcance === 'jugador' && _perfilJugador.get(d.subido_por) === d.jugador_id; }
const puedeBorrarDoc = (d) => d.subido_por === yo.id || esDir() || (esStaff() && d.alcance !== 'club');

function enviarDocumento(jugadores, cats) {
  const activos = jugadores.filter((j) => j.activo);
  modal({
    titulo: esStaff() ? 'Enviar documento' : 'Enviar documento al cuerpo técnico',
    cuerpo: `<form id="fdoc">
      <div class="campo"><label>Archivo</label><input type="file" name="archivo" required></div>
      <div class="campo"><label>Título</label><input name="titulo" required maxlength="140"></div>
      ${esStaff() ? `<div class="titulo-sec">¿Para quién?</div>
        ${esDir() ? '<label class="check"><input type="radio" name="para" value="club"> Todos los equipos del club</label>' : ''}
        <label class="check"><input type="radio" name="para" value="equipo" checked> Todos los jugadores de ${esc(equipo.nombre)}</label>
        <label class="check"><input type="radio" name="para" value="jugadores"> Jugadores concretos (privado para cada uno)</label>
        <div id="lista-dest" class="rejilla-conv oculto">${activos.map((j) => `<label class="conv-jug"><input type="checkbox" name="dest" value="${esc(j.id)}"><span class="dorsal">${esc(j.dorsal ?? '')}</span><span>${esc(j.nombre)}</span></label>`).join('')}</div>`
        : '<p class="ayuda" style="margin-top:0">Solo lo verán tú y el cuerpo técnico de tu equipo (justificantes, certificados, autorizaciones…).</p>'}
      <div class="fila-campos" style="margin-top:12px"><div class="campo"><label>Categoría</label><input name="categoria" list="lcats" placeholder="Ej.: Normativa, Justificantes…" maxlength="40"><datalist id="lcats">${['Normativa', 'Convocatorias', 'Entrenamiento', 'Autorizaciones', 'Justificantes', 'Calendario', ...cats].filter((v, i, a) => a.indexOf(v) === i).map((k) => `<option value="${esc(k)}">`).join('')}</datalist></div></div>
      <div class="campo"><label>Descripción (opcional)</label><textarea name="descripcion" rows="3"></textarea></div>
      <p class="ayuda">Tamaño máximo por archivo: 50 MB.</p>
    </form>`,
    pie: `<button class="boton claro" data-cerrar>Cancelar</button><button class="boton" form="fdoc" id="gdoc">Enviar</button>`,
    alAbrir: (el, cerrar) => {
      const f = $('#fdoc', el);
      const inp = f.archivo, tit = f.titulo;
      inp.onchange = () => { if (inp.files[0] && !tit.value) tit.value = inp.files[0].name.replace(/\.[^.]+$/, ''); };
      $$('[name=para]', el).forEach((r) => (r.onchange = () => $('#lista-dest', el).classList.toggle('oculto', f.para.value !== 'jugadores')));
      f.onsubmit = async (e) => {
        e.preventDefault();
        const archivo = inp.files[0]; if (!archivo) return;
        if (archivo.size > 50 * 1048576) return aviso('El archivo supera los 50 MB.', true);
        const d = datosForm(f);
        const para = esStaff() ? f.para.value : 'yo';
        const dest = para === 'jugadores' ? $$('[name=dest]:checked', el).map((x) => x.value) : [];
        if (para === 'jugadores' && !dest.length) return aviso('Elige al menos un jugador.', true);
        const b = $('#gdoc', el); b.disabled = true; b.textContent = 'Enviando…';
        const base = { titulo: d.titulo, categoria: d.categoria || null, descripcion: d.descripcion || null, nombre_archivo: archivo.name, mime: archivo.type || null, tamano: archivo.size, subido_por: yo.id };
        const nombre = `${uuid()}-${limpiarNombre(archivo.name)}`;
        try {
          if (para === 'club') {
            const path = await api.subir('documentos', `club/${nombre}`, archivo);
            await api.insert('documentos', { ...base, alcance: 'club', path });
          } else if (para === 'equipo') {
            const path = await api.subir('documentos', `equipo/${eqId()}/${nombre}`, archivo);
            await api.insert('documentos', { ...base, alcance: 'equipo', equipo_id: eqId(), path });
          } else {
            const lista = para === 'yo' ? [yo.jugador_id] : dest;
            for (const [i, jid] of lista.entries()) {
              b.textContent = `Enviando ${i + 1}/${lista.length}…`;
              const path = await api.subir('documentos', `jugador/${jid}/${nombre}`, archivo);
              await api.insert('documentos', { ...base, alcance: 'jugador', equipo_id: eqId(), jugador_id: jid, path });
            }
          }
          aviso('Documento enviado.'); cerrar();
          pestanaDocs = para === 'club' || para === 'equipo' ? 'generales' : 'privados';
          vDocumentos();
        } catch (err) { aviso(err.message, true); b.disabled = false; b.textContent = 'Enviar'; }
      };
    },
  });
}

// ---------------------------------------------------------------------
//  FICHAS, PLANTILLA y ESTADO FÍSICO
// ---------------------------------------------------------------------
const CAMPOS_FICHA = [
  ['fecha_nacimiento', 'Fecha de nacimiento', 'date'], ['telefono', 'Teléfono', 'tel'], ['email', 'Correo', 'email'],
  ['direccion_postal', 'Dirección', 'text'], ['contacto_emergencia', 'Contacto de emergencia', 'text'], ['pierna_dominante', 'Pierna dominante', 'text'],
  ['altura_cm', 'Altura (cm)', 'number'], ['peso_kg', 'Peso (kg)', 'number'], ['talla_ropa', 'Talla de ropa', 'text'],
  ['notas_medicas', 'Notas médicas / alergias', 'area'], ['notas', 'Notas de la dirección', 'area'],
];
function fichaLectura(j, f, foto) {
  const valor = (k, tipo) => { const v = f?.[k]; if (v == null || v === '') return '<span class="ayuda" style="margin:0">—</span>'; return tipo === 'date' ? esc(fechaCorta(v)) : esc(v); };
  return `<div class="perfil-jug"><div class="avatar grande">${foto ? `<img alt="" src="${esc(foto)}">` : esc(iniciales(j.nombre))}</div>
      <div><div class="pos">${esc(j.posicion || 'Jugador')}${j.dorsal ? ' · Dorsal ' + esc(j.dorsal) : ''}</div><h2>${esc(j.nombre)}</h2><div class="ayuda" style="color:var(--gris-2)">${esc(equipo?.nombre || '')}</div></div>
      <div class="dorsal-grande">${esc(j.dorsal || '')}</div></div>
    <div class="tarjeta"><h2>Datos personales<span class="linea"></span></h2>
      <table class="tabla"><tbody>${CAMPOS_FICHA.map(([k, t, tipo]) => `<tr><td style="width:40%;color:var(--gris-4)">${esc(t)}</td><td style="white-space:pre-wrap">${valor(k, tipo)}</td></tr>`).join('')}</tbody></table></div>`;
}
async function vMiFicha() {
  cabecera('Tus datos en el club', 'Mi ficha', 'Si algún dato no es correcto, díselo a la dirección para que lo cambie.');
  const c = $('#contenido');
  const j = yo.jugador;
  if (!j) { c.innerHTML = '<div class="tarjeta"><div class="vacio">Tu usuario no está vinculado a ningún jugador.</div></div>'; return; }
  const [[f], u] = await Promise.all([api.select('fichas', { eq: { jugador_id: j.id } }), j.foto_path ? api.urls('fotos', [j.foto_path]).catch(() => ({})) : {}]);
  c.innerHTML = fichaLectura(j, f, u[j.foto_path]) + `<a class="boton claro" href="#/estadisticas/jugador/${esc(j.id)}">${ICONOS.stats} Ver mis estadísticas</a>`;
}
async function vPlantilla() {
  cabecera(equipo.nombre, 'Plantilla', 'Fichas de los jugadores y su estado físico. Pulsa una para ver o editar.');
  const [jugadores, stats, fisico, eventos, asistencias] = await Promise.all([cargarJugadores(), api.select('estadisticas', { eq: { equipo_id: eqId() } }), cargarFisico(), cargarEventos(), api.select('asistencias')]);
  const fotos = await api.urls('fotos', jugadores.map((j) => j.foto_path).filter(Boolean)).catch(() => ({}));
  const c = $('#contenido');
  let ver = 'activos';
  const dibujar = () => {
    const lista = jugadores.filter((j) => (ver === 'activos' ? j.activo : ver === 'bajas' ? fisico.some((f) => f.jugador_id === j.id && f.estado !== 'disponible') : true));
    c.innerHTML = `<div class="barra-herr"><div class="pestanas desliza" style="margin:0"><button data-v="activos" class="${ver === 'activos' ? 'activo' : ''}">Activos</button><button data-v="bajas" class="${ver === 'bajas' ? 'activo' : ''}">Lesionados</button><button data-v="todos" class="${ver === 'todos' ? 'activo' : ''}">Todos (${jugadores.length})</button></div>
      <button class="boton oro" data-nuevo>${ICONOS.mas} Nuevo jugador</button></div>
      <div class="plantilla">${lista.map((j) => { const t = E.totales(stats.filter((s) => s.jugador_id === j.id)); const f = fisico.find((x) => x.jugador_id === j.id); const a = asistenciaDe(j.id, eventos, asistencias); return `<button class="carta-jug ${j.activo ? '' : 'inactivo'}" data-id="${esc(j.id)}">
        <div class="foto">${fotos[j.foto_path] ? `<img alt="" loading="lazy" src="${esc(fotos[j.foto_path])}">` : esc(iniciales(j.nombre))}${j.dorsal ? `<span class="dor">${esc(j.dorsal)}</span>` : ''}${f && f.estado !== 'disponible' ? `<span class="estado-foto">${chipEstado(f)}</span>` : ''}</div>
        <div class="pie"><b>${esc(j.nombre)}</b><small>${esc(j.posicion || 'Sin posición')} · ${t.jugados} PJ · ${t.goles} goles${a.pct != null ? ` · ${a.pct}% asist.` : ''}</small></div></button>`; }).join('') || '<div class="vacio">No hay jugadores.</div>'}</div>`;
    $$('[data-v]', c).forEach((b) => (b.onclick = () => { ver = b.dataset.v; dibujar(); }));
    $('[data-nuevo]', c).onclick = () => editarJugador({ activo: true });
    $$('[data-id]', c).forEach((b) => (b.onclick = () => editarJugador(jugadores.find((j) => j.id === b.dataset.id), fisico.find((f) => f.jugador_id === b.dataset.id))));
  };
  dibujar();
}
async function editarJugador(j, fis) {
  const nuevo = !j.id;
  const [f] = nuevo ? [{}] : await api.select('fichas', { eq: { jugador_id: j.id } });
  const fotoUrl = j.foto_path ? (await api.urls('fotos', [j.foto_path]).catch(() => ({})))[j.foto_path] : null;
  const campo = ([k, t, tipo]) => tipo === 'area'
    ? `<div class="campo" style="grid-column:1/-1"><label>${esc(t)}</label><textarea name="f_${k}" rows="3">${esc(f?.[k])}</textarea></div>`
    : `<div class="campo"><label>${esc(t)}</label><input type="${tipo}" ${tipo === 'number' ? 'step="any"' : ''} name="f_${k}" value="${esc(f?.[k])}"></div>`;
  modal({
    titulo: nuevo ? 'Nuevo jugador' : j.nombre, ancho: true,
    cuerpo: `<form id="fjug">
      <div style="display:flex;gap:16px;align-items:center;margin-bottom:16px;flex-wrap:wrap"><div class="avatar grande" id="prevfoto">${fotoUrl ? `<img alt="" src="${esc(fotoUrl)}">` : esc(iniciales(j.nombre || '?'))}</div>
        <div class="botones-foto" style="margin:0"><label class="boton claro peq">${ICONOS.galeria}<span>Galería</span><input type="file" accept="image/*" hidden name="foto"></label>
        <label class="boton claro peq">${ICONOS.camara}<span>Cámara</span><input type="file" accept="image/*" capture="user" hidden name="fotocam"></label></div></div>
      <div class="fila-campos">
        <div class="campo"><label>Nombre para mostrar</label><input name="nombre" value="${esc(j.nombre)}" required></div>
        <div class="campo"><label>Dorsal</label><input type="number" name="dorsal" min="0" max="99" value="${esc(j.dorsal)}"></div>
        <div class="campo"><label>Posición</label><select name="posicion">${['', 'Portero', 'Defensa', 'Centrocampista', 'Delantero'].map((p) => `<option ${j.posicion === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
        <div class="campo"><label>Situación</label><select name="activo"><option value="1" ${j.activo !== false ? 'selected' : ''}>En la plantilla</option><option value="0" ${j.activo === false ? 'selected' : ''}>Ya no está</option></select></div>
      </div>
      <div class="campo"><label>Nombre en las actas de la FEX</label><input name="nombre_fex" value="${esc(j.nombre_fex)}" placeholder="APELLIDO APELLIDO, NOMBRE"><div class="ayuda">Tal cual aparece en el acta. Sirve para asignarle sus estadísticas automáticamente.</div></div>
      <div class="titulo-sec">Estado físico (solo lo ve la dirección)</div>
      <div class="fila-campos">
        <div class="campo"><label>Estado</label><select name="fis_estado">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${(fis?.estado || 'disponible') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="campo"><label>Desde</label><input type="date" name="fis_desde" value="${esc(fis?.desde)}"></div>
        <div class="campo"><label>Vuelta prevista</label><input type="date" name="fis_vuelta" value="${esc(fis?.vuelta_prevista)}"></div>
        <div class="campo" style="grid-column:1/-1"><label>Descripción (lesión, sanción…)</label><input name="fis_desc" value="${esc(fis?.descripcion)}" maxlength="200"></div>
      </div>
      <div class="titulo-sec">Ficha personal (la ven la dirección y el propio jugador)</div>
      <div class="fila-campos">${CAMPOS_FICHA.map(campo).join('')}</div>
    </form>`,
    pie: `${nuevo ? '' : '<button class="boton peligro izq" data-borrar>Eliminar</button>'}<button class="boton claro" data-cerrar>Cancelar</button><button class="boton" form="fjug" id="gjug">Guardar</button>`,
    alAbrir: (el, cerrar) => {
      let fotoNueva = null;
      for (const inp of [$('[name=foto]', el), $('[name=fotocam]', el)]) {
        inp.onchange = () => { if (inp.files[0]) { fotoNueva = inp.files[0]; $('#prevfoto', el).innerHTML = `<img alt="" src="${URL.createObjectURL(fotoNueva)}">`; } };
      }
      $('[data-borrar]', el)?.addEventListener('click', async () => {
        if (!(await confirmar(`¿Eliminar a ${j.nombre}? Se borrarán también sus estadísticas y registros. Si solo se va del equipo, mejor cambia "Situación" a "Ya no está".`, 'Eliminar'))) return;
        await intentar(() => api.delete('jugadores', { id: j.id }), 'Jugador eliminado.'); cerrar(); vPlantilla();
      });
      $('#fjug', el).onsubmit = async (e) => {
        e.preventDefault();
        const d = datosForm(e.target); const b = $('#gjug', el); b.disabled = true;
        try {
          const datosJ = { nombre: d.nombre, dorsal: d.dorsal ? Number(d.dorsal) : null, posicion: d.posicion || null, activo: d.activo === '1', nombre_fex: d.nombre_fex ? d.nombre_fex.toUpperCase() : null };
          let id = j.id;
          if (nuevo) id = (await api.insert('jugadores', { ...datosJ, equipo_id: eqId() }))[0].id; else await api.update('jugadores', { id }, datosJ);
          if (fotoNueva) {
            const path = await api.subir('fotos', `jugadores/${id}/${uuid()}.jpg`, await comprimir(fotoNueva, 800));
            await api.update('jugadores', { id }, { foto_path: path });
            if (j.foto_path) api.borrarArchivos('fotos', [j.foto_path]).catch(() => {});
          }
          const ficha = { jugador_id: id, actualizado: new Date().toISOString() };
          for (const [k, , tipo] of CAMPOS_FICHA) { const v = d['f_' + k]; ficha[k] = v === '' || v == null ? null : tipo === 'number' ? Number(v) : v; }
          await api.upsert('fichas', ficha, 'jugador_id');
          await api.upsert('estado_fisico', { jugador_id: id, estado: d.fis_estado, desde: d.fis_desde || null, vuelta_prevista: d.fis_vuelta || null, descripcion: d.fis_desc || null, actualizado: new Date().toISOString() }, 'jugador_id');
          aviso('Ficha guardada.'); cerrar(); vPlantilla();
        } catch (err) { aviso(err.message, true); b.disabled = false; }
      };
    },
  });
}

// ---------------------------------------------------------------------
//  USUARIOS del equipo (dirección y entrenador)
// ---------------------------------------------------------------------
async function vUsuarios() {
  cabecera(equipo.nombre, 'Usuarios', esDir() ? 'Usuarios y contraseñas de los jugadores y del entrenador de este equipo.' : 'Usuarios y contraseñas de los jugadores de tu equipo.');
  const [perfiles, jugadores] = await Promise.all([api.select('perfiles', { order: ['rol', 'usuario'] }), cargarJugadores()]);
  const idsJug = new Set(jugadores.map((j) => j.id));
  const delEquipo = perfiles.filter((p) => (p.rol === 'jugador' && idsJug.has(p.jugador_id)) || (p.rol === 'entrenador' && p.equipo_id === eqId()));
  const c = $('#contenido');
  const nombreJ = (id) => jugadores.find((x) => x.id === id)?.nombre || '';
  const puedeGestionar = (p) => esDir() || p.rol === 'jugador';
  c.innerHTML = `<div class="barra-herr"><span class="ayuda">${delEquipo.length} usuario${delEquipo.length === 1 ? '' : 's'} en este equipo</span>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="boton oro" data-nuevo>${ICONOS.mas} Nuevo usuario</button></div></div>
    <div class="tarjeta"><div class="tabla-wrap"><table class="tabla"><thead><tr><th>Usuario</th><th class="solo-pc">Nombre</th><th>Rol</th><th class="solo-pc">Jugador vinculado</th><th></th></tr></thead><tbody>
      ${delEquipo.map((p) => `<tr><td><b>${esc(p.usuario)}</b><div class="ayuda solo-movil" style="margin:0">${esc(p.nombre || '')}</div></td><td class="solo-pc">${esc(p.nombre)}</td>
        <td><span class="chip ${p.rol === 'entrenador' ? 'partido' : ''}">${p.rol === 'entrenador' ? 'Entrenador' : 'Jugador'}</span></td><td class="solo-pc">${esc(nombreJ(p.jugador_id)) || '<span class="ayuda" style="margin:0">—</span>'}</td>
        <td style="text-align:right;white-space:nowrap">${puedeGestionar(p) && p.id !== yo.id ? `<button class="boton-icono" data-clave-u="${esc(p.id)}" title="Poner contraseña nueva">${ICONOS.llave}</button><button class="boton-icono" data-editar="${esc(p.id)}" title="Editar">${ICONOS.editar}</button><button class="boton-icono" data-quitar="${esc(p.id)}" title="Quitar acceso">${ICONOS.papelera}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5"><div class="vacio">Todavía no hay usuarios en este equipo.</div></td></tr>'}
    </tbody></table></div>
    <p class="ayuda">Con la llave pones una contraseña nueva a quien la haya olvidado. ${esDir() ? 'Los usuarios de dirección se gestionan en Equipos › Organigrama.' : ''}</p></div>`;
  $('[data-nuevo]', c).onclick = () => editarUsuario(null, jugadores, delEquipo, vUsuarios);
  $$('[data-editar]', c).forEach((b) => (b.onclick = () => editarUsuario(delEquipo.find((p) => p.id === b.dataset.editar), jugadores, delEquipo, vUsuarios)));
  $$('[data-clave-u]', c).forEach((b) => (b.onclick = () => nuevaClave(delEquipo.find((x) => x.id === b.dataset.claveU))));
  $$('[data-quitar]', c).forEach((b) => (b.onclick = async () => {
    const p = delEquipo.find((x) => x.id === b.dataset.quitar);
    if (!(await confirmar(`¿Quitar el acceso a "${p.usuario}"? No podrá volver a entrar.`, 'Quitar acceso'))) return;
    await intentar(() => api.delete('perfiles', { id: p.id }), 'Acceso retirado.'); vUsuarios();
  }));
}
function nuevaClave(p) {
  modal({
    titulo: `Contraseña nueva para ${p.usuario}`,
    cuerpo: `<form id="fcu"><div class="campo"><label>Nueva contraseña</label><input name="c" minlength="6" required autocomplete="new-password"><div class="ayuda">Díselo; luego puede cambiarla desde la app.</div></div></form>`,
    pie: `<button class="boton claro" data-cerrar>Cancelar</button><button class="boton" form="fcu">Guardar</button>`,
    alAbrir: (el, cerrar) => { $('#fcu', el).onsubmit = async (e) => { e.preventDefault(); await intentar(() => api.rpc('admin_cambiar_clave', { p_usuario: p.id, p_clave: e.target.c.value }), 'Contraseña cambiada.'); cerrar(); }; },
  });
}
/** Alta / edición de un usuario. opciones.rolFijo: 'entrenador' | 'direccion' para el organigrama. */
function editarUsuario(p, jugadores, perfiles, recargar, opciones = {}) {
  const nuevo = !p;
  const rolFijo = opciones.rolFijo || (p && p.rol !== 'jugador' ? p.rol : null);
  const equipoDestino = opciones.equipoId || p?.equipo_id || eqId();
  const libres = jugadores.filter((j) => !perfiles.some((x) => x.jugador_id === j.id && x.id !== p?.id));
  const puedeEntrenador = esDir() && !rolFijo;
  modal({
    titulo: nuevo ? (rolFijo === 'entrenador' ? 'Nuevo entrenador' : rolFijo === 'direccion' ? 'Nuevo usuario de dirección' : 'Nuevo usuario') : `Usuario ${p.usuario}`,
    cuerpo: `<form id="fus">
      ${nuevo ? `<div class="fila-campos"><div class="campo"><label>Usuario</label><input name="usuario" required autocapitalize="none" pattern="[a-zA-Z0-9._\\-]{3,30}" placeholder="ej.: dcalles"><div class="ayuda">Sin espacios ni tildes (3-30 caracteres).</div></div>
        <div class="campo"><label>Contraseña</label><input name="clave" required minlength="6" autocomplete="new-password"><div class="ayuda">Mínimo 6. Luego puede cambiarla.</div></div></div>` : ''}
      <div class="campo"><label>Nombre</label><input name="nombre" value="${esc(p?.nombre)}" required></div>
      ${rolFijo ? `<input type="hidden" name="rol" value="${rolFijo}">` : `<div class="fila-campos">
        <div class="campo"><label>Rol</label><select name="rol"><option value="jugador" ${p?.rol !== 'entrenador' ? 'selected' : ''}>Jugador</option>${puedeEntrenador ? `<option value="entrenador" ${p?.rol === 'entrenador' ? 'selected' : ''}>Entrenador de ${esc(equipo?.nombre || 'este equipo')}</option>` : ''}</select></div>
        <div class="campo" id="campo-jug"><label>Jugador vinculado</label><select name="jugador_id"><option value="">— Elige —</option>${libres.map((j) => `<option value="${esc(j.id)}" ${p?.jugador_id === j.id ? 'selected' : ''}>${esc(j.nombre)}</option>`).join('')}</select></div></div>`}
    </form>`,
    pie: `<button class="boton claro" data-cerrar>Cancelar</button><button class="boton" form="fus">${nuevo ? 'Crear usuario' : 'Guardar'}</button>`,
    alAbrir: (el, cerrar) => {
      const f = $('#fus', el);
      const selRol = f.rol, campoJ = $('#campo-jug', el);
      const segunRol = () => campoJ && campoJ.classList.toggle('oculto', selRol.value !== 'jugador');
      if (selRol.tagName === 'SELECT') { selRol.onchange = segunRol; segunRol(); }
      if (f.jugador_id) f.jugador_id.onchange = () => { if (!f.nombre.value) f.nombre.value = jugadores.find((j) => j.id === f.jugador_id.value)?.nombre || ''; };
      f.onsubmit = async (e) => {
        e.preventDefault(); const d = datosForm(f);
        if (nuevo && !usuarioValido(d.usuario)) return aviso('Usuario no válido: usa letras, números, punto o guion.', true);
        if (d.rol === 'jugador' && !d.jugador_id) return aviso('Vincula el usuario a un jugador de la plantilla.', true);
        const datos = { nombre: d.nombre, rol: d.rol, jugador_id: d.rol === 'jugador' ? d.jugador_id : null, equipo_id: d.rol === 'entrenador' ? equipoDestino : null };
        await intentar(() => (nuevo ? api.crearUsuario({ ...datos, usuario: d.usuario, clave: d.clave }) : api.update('perfiles', { id: p.id }, datos)), nuevo ? `Usuario creado: ${d.usuario.toLowerCase()}` : 'Guardado.');
        cerrar(); recargar();
      };
    },
  });
}

// ---------------------------------------------------------------------
//  EQUIPOS y ORGANIGRAMA
// ---------------------------------------------------------------------
async function vEquipos() {
  equipos = await api.select('equipos', { order: ['orden', 'nombre'] });
  const [jug, perfiles] = await Promise.all([api.select('jugadores'), api.select('perfiles', { order: 'nombre' })]);
  const c = $('#contenido');
  const entrenadoresDe = (id) => perfiles.filter((p) => p.rol === 'entrenador' && p.equipo_id === id);
  const nodoEquipo = (e, completo) => {
    const ents = entrenadoresDe(e.id); const n = jug.filter((j) => j.equipo_id === e.id && j.activo).length;
    return `<div class="org-nodo equipo ${e.activo ? '' : 'inactivo'} ${e.id === eqId() ? 'actual' : ''}">
      <div class="org-cab">${ICONOS.equipos}<div><b>${esc(e.nombre)}</b><small>${esc([e.categoria, e.competicion].filter(Boolean).join(' · ') || 'Sin competición')}</small></div></div>
      <div class="org-rama"><div class="titulo-sec" style="margin-top:0">Entrenador</div>
        ${ents.length ? ents.map((p) => `<div class="org-persona"><span class="avatar peq">${esc(iniciales(p.nombre || p.usuario))}</span><span><b>${esc(p.nombre || p.usuario)}</b><small>usuario: ${esc(p.usuario)}</small></span>
          ${esDir() ? `<span class="acciones-ev"><button class="boton-icono" data-clave-p="${esc(p.id)}" title="Contraseña nueva">${ICONOS.llave}</button><button class="boton-icono" data-editar-p="${esc(p.id)}" title="Editar">${ICONOS.editar}</button><button class="boton-icono" data-quitar-p="${esc(p.id)}" title="Quitar acceso">${ICONOS.papelera}</button></span>` : ''}</div>`).join('')
          : '<p class="ayuda" style="margin:0 0 6px">Sin entrenador asignado.</p>'}
        <div class="titulo-sec">Plantilla</div><p style="margin:0"><b>${n}</b> jugadores activos</p>
        ${completo ? posicionesHTML(jug.filter((j) => j.equipo_id === e.id && j.activo)) : ''}
      </div>
      <div class="org-acciones">
        ${esDir() ? `<button class="boton oro peq" data-asignar="${esc(e.id)}">${ICONOS.mas} Asignar entrenador</button>` : ''}
        ${esDir() && e.id !== eqId() ? `<button class="boton claro peq" data-trabajar="${esc(e.id)}">Trabajar con este equipo</button>` : ''}
        <button class="boton-icono" data-editar-eq="${esc(e.id)}" title="Editar equipo">${ICONOS.editar}</button>
      </div></div>`;
  };
  if (esDir()) {
    cabecera(CONFIG.NOMBRE_CLUB, 'Organigrama', 'Estructura del club: dirección, equipos y sus entrenadores. Desde aquí asignas a cada entrenador su equipo, con su usuario y contraseña.');
    const dir = perfiles.filter((p) => p.rol === 'direccion');
    c.innerHTML = `<div class="barra-herr">${equipo ? `<a class="boton claro peq" href="#/inicio">${ICONOS.izq} Volver a ${esc(equipo.nombre)}</a>` : `<button class="boton claro peq" data-elegir>${ICONOS.izq} Elegir equipo</button>`}<button class="boton oro" data-nuevo>${ICONOS.mas} Nuevo equipo</button></div>
      <div class="organigrama">
        <div class="org-nodo club">${escudoHTML()}<div><b>${esc(CONFIG.NOMBRE_CLUB)}</b><small>Temporada ${esc(CONFIG.TEMPORADA)} · ${equipos.length} equipo${equipos.length === 1 ? '' : 's'}</small></div></div>
        <div class="org-linea"></div>
        <div class="org-nodo direccion"><div class="org-cab">${ICONOS.usuarios}<div><b>Dirección</b><small>Acceso a todos los equipos</small></div></div>
          ${dir.map((p) => `<div class="org-persona"><span class="avatar peq">${esc(iniciales(p.nombre || p.usuario))}</span><span><b>${esc(p.nombre || p.usuario)}${p.id === yo.id ? ' (tú)' : ''}</b><small>usuario: ${esc(p.usuario)}</small></span>
            ${p.id !== yo.id ? `<span class="acciones-ev"><button class="boton-icono" data-clave-p="${esc(p.id)}" title="Contraseña nueva">${ICONOS.llave}</button><button class="boton-icono" data-quitar-p="${esc(p.id)}" title="Quitar acceso">${ICONOS.papelera}</button></span>` : ''}</div>`).join('')}
          <button class="boton claro peq" data-nuevo-dir style="margin-top:8px">${ICONOS.mas} Añadir usuario de dirección</button></div>
        <div class="org-linea"></div>
        <div class="org-equipos">${equipos.map((e) => nodoEquipo(e, false)).join('') || '<div class="vacio">No hay equipos.</div>'}</div>
      </div>
      <div class="tarjeta" style="margin-top:22px"><h2>Espacio de fotos<span class="linea"></span></h2>
        <p class="ayuda" style="margin-top:0">Para no llenar el almacén, borra las fotos de los registros de entrenos antiguos de <b>todos los equipos</b>. Los registros (título, descripción y comentarios), las fichas, las actas y las estadísticas se quedan.</p>
        <div class="fila-campos"><div class="campo"><label>Borrar fotos de entrenos anteriores a</label><input type="date" id="fecha-limpieza" value="${esc(inicioTemporada())}"></div></div>
        <div class="acciones-fila"><button class="boton claro" data-contar-fotos>Ver cuántas hay</button><button class="boton peligro" data-limpiar-fotos>Borrar fotos</button></div>
        <div id="res-limpieza" class="ayuda"></div>
      </div>`;
  } else {
    cabecera(equipo.nombre, 'Mi equipo', 'Organigrama de tu equipo.');
    c.innerHTML = `<div class="organigrama">
      <div class="org-nodo club">${escudoHTML()}<div><b>${esc(CONFIG.NOMBRE_CLUB)}</b><small>Temporada ${esc(equipo.temporada || CONFIG.TEMPORADA)}</small></div></div>
      <div class="org-linea"></div>
      <div class="org-equipos uno">${nodoEquipo(equipo, true)}</div></div>`;
  }
  const recargar = async () => { equipos = await api.select('equipos', { order: ['orden', 'nombre'] }); if (equipo) equipo = equipos.find((e) => e.id === equipo.id) || null; pintar(); };
  $('[data-elegir]', c)?.addEventListener('click', () => { location.hash = '#/elegir'; pintar(); });
  $('[data-nuevo]', c)?.addEventListener('click', () => editarEquipo({ activo: true, temporada: CONFIG.TEMPORADA, orden: equipos.length + 1 }));
  const fotosAntiguas = async () => {
    const limite = $('#fecha-limpieza', c).value;
    if (!limite) throw new Error('Elige una fecha.');
    const regs = (await api.select('registros')).filter((r) => r.fecha < limite && (r.fotos || []).length);
    return { limite, regs, n: regs.reduce((t, r) => t + r.fotos.length, 0) };
  };
  $('[data-contar-fotos]', c)?.addEventListener('click', async () => {
    const { regs, n } = await intentar(fotosAntiguas);
    $('#res-limpieza', c).textContent = n ? `${n} foto${n === 1 ? '' : 's'} en ${regs.length} registro${regs.length === 1 ? '' : 's'} (unos ${Math.max(1, Math.round(n * 0.14))} MB).` : 'No hay fotos de entrenos anteriores a esa fecha.';
  });
  $('[data-limpiar-fotos]', c)?.addEventListener('click', async () => {
    const { limite, regs, n } = await intentar(fotosAntiguas);
    if (!n) { $('#res-limpieza', c).textContent = 'No hay fotos de entrenos anteriores a esa fecha.'; return; }
    if (!(await confirmar(`¿Borrar ${n} foto${n === 1 ? '' : 's'} de entrenos anteriores al ${fechaCorta(limite)}, de todos los equipos? No se puede deshacer.`, 'Borrar fotos'))) return;
    const b = $('[data-limpiar-fotos]', c); b.disabled = true;
    await intentar(async () => {
      const rutas = regs.flatMap((r) => r.fotos);
      for (let i = 0; i < rutas.length; i += 100) {
        await api.borrarArchivos('fotos', rutas.slice(i, i + 100));
        $('#res-limpieza', c).textContent = `Borrando… ${Math.min(i + 100, rutas.length)} de ${rutas.length}`;
      }
      for (const r of regs) await api.update('registros', { id: r.id }, { fotos: [] });
    }, `Fotos borradas: ${n}.`);
    $('#res-limpieza', c).textContent = `Hecho: ${n} foto${n === 1 ? "" : "s"} borrada${n === 1 ? "" : "s"}.`; b.disabled = false;
  });
  $('[data-nuevo-dir]', c)?.addEventListener('click', () => editarUsuario(null, [], perfiles, recargar, { rolFijo: 'direccion' }));
  $$('[data-editar-eq]', c).forEach((b) => (b.onclick = () => editarEquipo(equipos.find((e) => e.id === b.dataset.editarEq))));
  $$('[data-trabajar]', c).forEach((b) => (b.onclick = () => elegirEquipo(b.dataset.trabajar)));
  $$('[data-clave-p]', c).forEach((b) => (b.onclick = () => nuevaClave(perfiles.find((p) => p.id === b.dataset.claveP))));
  $$('[data-editar-p]', c).forEach((b) => (b.onclick = () => { const p = perfiles.find((x) => x.id === b.dataset.editarP); editarUsuario(p, [], perfiles, recargar, { rolFijo: 'entrenador', equipoId: p.equipo_id }); }));
  $$('[data-quitar-p]', c).forEach((b) => (b.onclick = async () => {
    const p = perfiles.find((x) => x.id === b.dataset.quitarP);
    if (!(await confirmar(`¿Quitar el acceso a "${p.usuario}"? No podrá volver a entrar.`, 'Quitar acceso'))) return;
    await intentar(() => api.delete('perfiles', { id: p.id }), 'Acceso retirado.'); recargar();
  }));
  $$('[data-asignar]', c).forEach((b) => (b.onclick = () => asignarEntrenador(equipos.find((e) => e.id === b.dataset.asignar), perfiles, recargar)));
}
function posicionesHTML(jugadores) {
  const grupos = ['Portero', 'Defensa', 'Centrocampista', 'Delantero', ''];
  return `<div class="org-posiciones">${grupos.map((g) => { const l = jugadores.filter((j) => (j.posicion || '') === g); return l.length ? `<div><div class="titulo-sec">${esc(g ? g + 's' : 'Sin posición')}</div>${l.map((j) => `<span class="chip">${j.dorsal ? esc(j.dorsal) + ' · ' : ''}${esc(j.nombre)}</span>`).join(' ')}</div>` : ''; }).join('')}</div>`;
}
function asignarEntrenador(e, perfiles, recargar) {
  const otros = perfiles.filter((p) => p.rol === 'entrenador' && p.equipo_id !== e.id);
  modal({
    titulo: `Entrenador de ${e.nombre}`,
    cuerpo: `<p class="ayuda" style="margin-top:0">El entrenador entra con su usuario y contraseña y solo ve y gestiona <b>${esc(e.nombre)}</b>.</p>
      <button class="boton oro" data-crear style="width:100%">${ICONOS.mas} Crear usuario de entrenador nuevo</button>
      ${otros.length ? `<div class="titulo-sec">O mover un entrenador que ya existe</div><ul class="lista-simple">${otros.map((p) => `<li><b style="flex:1">${esc(p.nombre || p.usuario)}</b><span class="ayuda" style="margin:0">${esc(equipos.find((x) => x.id === p.equipo_id)?.nombre || 'sin equipo')}</span><button class="boton claro peq" data-mover="${esc(p.id)}">Asignar aquí</button></li>`).join('')}</ul>` : ''}`,
    alAbrir: (el, cerrar) => {
      $('[data-crear]', el).onclick = () => { cerrar(); editarUsuario(null, [], perfiles, recargar, { rolFijo: 'entrenador', equipoId: e.id }); };
      $$('[data-mover]', el).forEach((b) => (b.onclick = async () => { await intentar(() => api.update('perfiles', { id: b.dataset.mover }, { equipo_id: e.id }), 'Entrenador asignado.'); cerrar(); recargar(); }));
    },
  });
}
function editarEquipo(e) {
  const nuevo = !e.id;
  const campo = (k, t, ayuda = '', tipo = 'text') => `<div class="campo"><label>${esc(t)}</label><input type="${tipo}" name="${k}" value="${esc(e[k])}">${ayuda ? `<div class="ayuda">${esc(ayuda)}</div>` : ''}</div>`;
  modal({
    titulo: nuevo ? 'Nuevo equipo' : e.nombre,
    cuerpo: `<form id="feq">
      <div class="campo"><label>Nombre</label><input name="nombre" value="${esc(e.nombre)}" required placeholder="Nombre del equipo"></div>
      <div class="fila-campos">${campo('categoria', 'Categoría')}${campo('temporada', 'Temporada')}${campo('orden', 'Orden', '', 'number')}</div>
      ${campo('competicion', 'Competición', 'Ej.: Liga Alma · Primera División Extremeña · Grupo 5')}
      <div class="titulo-sec">Datos para leer las actas de la FEX</div>
      ${campo('nombre_en_actas', 'Nombre en las actas', 'Texto con el que aparece el equipo en las actas, ej.: BADAJOZ B')}
      <div class="fila-campos">${campo('fex_competicion', 'Código competición')}${campo('fex_grupo', 'Código grupo')}${campo('fex_temporada', 'Código temporada')}</div>
      <p class="ayuda" style="margin-top:0">Los códigos salen en la dirección de la página de resultados de la FEX (CodCompeticion, CodGrupo, CodTemporada).</p>
      <div class="titulo-sec">Carga automática</div>
      <label class="check"><input type="checkbox" name="fex_carga_auto" ${e.fex_carga_auto ? 'checked' : ''}> Cargar las actas solas desde la FEX cada lunes</label>
      <div class="campo"><label>Correos para el Excel (opcional)</label><input name="correos_informe" value="${esc((e.correos_informe || []).join(', '))}" placeholder="correo1@ejemplo.com, correo2@ejemplo.com"><div class="ayuda">Déjalo vacío si no hace falta. Si pones alguno, recibe el Excel con todas las actas cada vez que entra una nueva.</div></div>
      ${e.fex_ultima_carga || e.fex_ultimo_error ? `<p class="ayuda">${e.fex_ultima_carga ? `Última comprobación automática: ${esc(new Date(e.fex_ultima_carga).toLocaleString('es-ES'))}.` : ''} ${e.fex_ultimo_error ? `<b>Último error:</b> ${esc(e.fex_ultimo_error)}` : ''}</p>` : ''}
      ${esDir() ? `<label class="check"><input type="checkbox" name="activo" ${e.activo !== false ? 'checked' : ''}> Equipo activo</label>` : ''}
    </form>`,
    pie: `${nuevo || !esDir() ? '' : '<button class="boton peligro izq" data-borrar>Eliminar</button>'}<button class="boton claro" data-cerrar>Cancelar</button><button class="boton" form="feq">Guardar</button>`,
    alAbrir: (el, cerrar) => {
      $('[data-borrar]', el)?.addEventListener('click', async () => {
        if (!(await confirmar(`¿Eliminar "${e.nombre}" con TODOS sus jugadores, partidos, eventos y estadísticas? No se puede deshacer.`, 'Eliminar equipo'))) return;
        await intentar(() => api.delete('equipos', { id: e.id }), 'Equipo eliminado.');
        if (e.id === eqId()) { equipo = null; guardarSesion('bb-equipo-sesion', null); }
        cerrar(); equipos = await api.select('equipos', { order: ['orden', 'nombre'] }); pintar();
      });
      $('#feq', el).onsubmit = async (ev) => {
        ev.preventDefault(); const d = datosForm(ev.target);
        const datos = { nombre: d.nombre, categoria: d.categoria || null, temporada: d.temporada || CONFIG.TEMPORADA, orden: Number(d.orden) || 0, competicion: d.competicion || null, nombre_en_actas: d.nombre_en_actas ? d.nombre_en_actas.toUpperCase() : null, fex_competicion: d.fex_competicion || null, fex_grupo: d.fex_grupo || null, fex_temporada: d.fex_temporada || null, fex_carga_auto: !!ev.target.fex_carga_auto.checked, correos_informe: String(d.correos_informe || '').split(/[,;\s]+/).map((x) => x.trim()).filter((x) => /.+@.+\..+/.test(x)) };
        if (esDir()) datos.activo = !!ev.target.activo.checked;
        await intentar(() => (nuevo ? api.insert('equipos', datos) : api.update('equipos', { id: e.id }, datos)), 'Equipo guardado.');
        cerrar();
        equipos = await api.select('equipos', { order: ['orden', 'nombre'] });
        if (equipo) equipo = equipos.find((x) => x.id === equipo.id) || null;
        pintar();
      };
    },
  });
}

// ---------------------------------------------------------------------
//  ACTAS (dirección) e importación
// ---------------------------------------------------------------------
async function vActas() {
  cabecera(equipo.nombre, 'Actas', equipo.fex_carga_auto ? 'Las actas se cargan solas cada lunes desde la FEX. También puedes cargarlas a mano.' : 'Carga aquí las actas. Activa la carga automática de los lunes en Equipos › editar.');
  const [partidos, resultados] = await Promise.all([cargarPartidos(), api.select('resultados', { eq: { equipo_id: eqId() } })]);
  const c = $('#contenido');
  const esBadajozB = (equipo.nombre_en_actas || '') === 'BADAJOZ B';
  c.innerHTML = `<div class="rejilla dos">
    <div class="tarjeta"><h2>Actas cargadas<span class="linea"></span></h2>
      ${partidos.length ? `<table class="tabla"><thead><tr><th>J</th><th>Partido</th><th class="num">Res.</th><th class="solo-pc">Actualizado</th></tr></thead><tbody>${partidos.map((p) => `<tr class="clic" data-j="${p.jornada}"><td class="jornada">${p.jornada}</td><td>${esc(nombreEquipo(p.local))} – ${esc(nombreEquipo(p.visitante))}</td><td class="num"><span class="resultado">${p.goles_local ?? '-'} - ${p.goles_visitante ?? '-'}</span></td><td class="ayuda solo-pc">${esc(fechaCorta(String(p.actualizado).slice(0, 10)))}</td></tr>`).join('')}</tbody></table>` : '<div class="vacio">Todavía no hay actas.</div>'}
      <p class="ayuda">Resultados del grupo cargados: ${resultados.length} partidos (para la clasificación).</p>
    </div>
    <div>
      <div class="tarjeta"><h2>Cargar actas<span class="linea"></span></h2>
        ${esBadajozB ? `<p class="ayuda" style="margin-top:0">Jornadas 1 a 10 de la temporada 2026-2027 y resultados de todo el grupo, incluidos con la app.</p>
        <button class="boton oro" data-iniciales>Cargar jornadas 1 a 10</button>` : '<p class="ayuda" style="margin-top:0">Para este equipo, carga un archivo de actas o espera a la carga automática.</p>'}
        <div class="titulo-sec">Acta en PDF</div>
        <p class="ayuda" style="margin-top:0">Sube el PDF de la ficha del partido de la FEX (botón «Generar PDF»). La app lo lee y carga alineaciones, goles, cambios y tarjetas. Puedes elegir varios a la vez.</p>
        <label class="boton oro">${ICONOS.subir.replace('width="26" height="26"', 'width="18" height="18"')} Subir acta en PDF<input type="file" accept="application/pdf,.pdf" multiple hidden id="fpdf"></label>
        <div class="titulo-sec">Desde un archivo de datos</div>
        <p class="ayuda" style="margin-top:0">Archivo JSON con formato <code>actas-fex-v1</code> (el que genera la tarea automática).</p>
        <label class="boton claro">Elegir archivo…<input type="file" accept=".json,application/json" hidden id="fjson"></label>
        <div id="resimp" class="ayuda"></div>
      </div>
      <div class="tarjeta"><h2>Carga automática<span class="linea"></span></h2>
        <p class="ayuda" style="margin-top:0">${equipo.fex_carga_auto ? 'Activada: cada lunes se busca el acta nueva en la FEX.' : 'Desactivada (actívala en Equipos › editar equipo).'}${(equipo.correos_informe || []).length ? ` Además se manda el Excel a <b>${esc(equipo.correos_informe.join(', '))}</b>.` : ''}</p>
        ${equipo.fex_ultimo_error ? `<p class="ayuda"><b>Último aviso de la carga automática:</b> ${esc(equipo.fex_ultimo_error)}</p>` : ''}
        <div class="acciones-fila"><button class="boton oro" data-buscar-fex>Buscar acta nueva en la FEX</button>${(equipo.correos_informe || []).length ? '<button class="boton claro" data-enviar-informe>Enviar Excel por correo</button>' : ''}</div>
      </div>
    </div></div>`;
  const tras = async (datos) => {
    const r = await intentar(() => importarActas(datos, eqId()));
    $('#resimp', c).textContent = `Cargadas ${r.partidos} jornadas y ${r.resultados} resultados · ${r.nuevos} jugadores nuevos en la plantilla.`;
    aviso('Actas cargadas.');
    if ((equipo.correos_informe || []).length) await enviarInforme(c, 'informe');
    setTimeout(vActas, 2500);
  };
  $('[data-enviar-informe]', c)?.addEventListener('click', () => enviarInforme(c, 'informe', true));
  $('[data-buscar-fex]', c).onclick = () => enviarInforme(c, 'cargar', true);
  $$('[data-j]', c).forEach((tr) => (tr.onclick = () => (location.hash = `#/partido/${tr.dataset.j}`)));
  $('[data-iniciales]', c)?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Cargando…';
    try { const r = await fetch('datos/actas_2026-27.json', { cache: 'no-store' }); await tras(await r.json()); } finally { b.disabled = false; b.textContent = 'Cargar jornadas 1 a 10'; }
  });
  $('#fjson', c).onchange = async (e) => { const f = e.target.files[0]; if (f) await tras(JSON.parse(await f.text())); };
  $('#fpdf', c).onchange = async (e) => {
    const archivos = [...e.target.files]; e.target.value = '';
    if (!archivos.length) return;
    $('#resimp', c).textContent = 'Leyendo PDF…';
    const leidos = [], errores = [];
    for (const f of archivos) { try { leidos.push(await leerActaPdf(f)); } catch (err) { console.error(err); errores.push(`${f.name}: ${err.message}`); } }
    $('#resimp', c).textContent = '';
    if (!leidos.length) return aviso(errores[0] || 'No se pudo leer el PDF.', true);
    revisarPdf(leidos, errores, tras);
  };
}

/** Llama a la función del servidor "actas": modo 'informe' (manda el Excel) o 'cargar' (busca en la FEX y, si hay acta nueva, la manda). */
async function enviarInforme(c, modo, avisarSiVacio = false) {
  if (!(equipo.correos_informe || []).length && modo === 'informe') { if (avisarSiVacio) aviso('Añade primero los correos del informe en Equipos › editar equipo.', true); return; }
  const r$ = $('#resimp', c); const antes = r$?.textContent || '';
  if (r$) r$.textContent = (antes ? antes + ' · ' : '') + (modo === 'cargar' ? 'Buscando en la FEX…' : 'Enviando el informe por correo…');
  try {
    const r = await api.invocar('actas', { modo, equipo_id: eqId() });
    if (modo === 'cargar' && !r.nuevas?.length) { aviso('No hay actas nuevas en la FEX todavía.'); if (r$) r$.textContent = antes; return; }
    const txt = `${r.nuevas?.length ? `Cargada${r.nuevas.length > 1 ? 's' : ''} la${r.nuevas.length > 1 ? 's' : ''} jornada${r.nuevas.length > 1 ? 's' : ''} ${r.nuevas.join(', ')}. ` : ''}${r.correo?.length ? `Excel enviado a ${r.correo.join(', ')}.` : ''}${r.demo ? ' (Modo demo: no se envía nada de verdad.)' : ''}`;
    if (r$) r$.textContent = (antes ? antes + ' · ' : '') + txt;
    aviso(txt);
    if (modo === 'cargar') setTimeout(vActas, 2500);
  } catch (err) {
    if (r$) r$.textContent = antes;
    aviso(err.message || 'No se pudo completar.', true);
  }
}

/** Vista previa de las actas leídas de PDF antes de cargarlas. */
function revisarPdf(partidos, errores, tras) {
  const ajenos = partidos.filter((p) => !esNuestro(p.local) && !esNuestro(p.visitante));
  modal({
    titulo: partidos.length === 1 ? 'Acta leída del PDF' : `${partidos.length} actas leídas`, ancho: true,
    cuerpo: `${errores.length ? `<div class="error">${errores.map(esc).join('<br>')}</div>` : ''}
      ${ajenos.length ? `<div class="error">Ojo: ${ajenos.map((p) => `la jornada ${p.jornada}`).join(', ')} no parece de ${esc(equipo.nombre)} (no aparece "${esc(enActas())}"). Revisa que estás en el equipo correcto.</div>` : ''}
      ${partidos.sort((a, b) => a.jornada - b.jornada).map((p) => { const m = E.marcador(p); const nuestro = p.equipos.find((e) => esNuestro(e.nombre)); return `<div class="tarjeta" style="box-shadow:none;border:1px solid var(--gris-1)">
        <div class="marcador-mini" style="margin:0 0 8px"><span class="${esNuestro(p.local) ? 'nuestro-claro' : ''}">${esc(nombreEquipo(p.local))}</span><b>${m.gl} - ${m.gv}</b><span class="${esNuestro(p.visitante) ? 'nuestro-claro' : ''}">${esc(nombreEquipo(p.visitante))}</span></div>
        <p class="ayuda" style="text-align:center;margin:0 0 8px">Jornada ${p.jornada} · ${esc(fechaLarga(p.fecha))} · ${esc(p.hora || '')} h · ${esc(p.estadio || '')}</p>
        <ul class="lista-simple">
          <li><b style="min-width:110px">Goles</b><span>${m.goles.map((g) => `${esc(E.minutoTexto(g.minuto))} ${esc(E.nombreCorto(g.jugador))}${g.tipo === 'propia' ? ' (p.p.)' : ''}`).join(' · ') || '—'}</span></li>
          ${nuestro ? `<li><b style="min-width:110px">${esc(nombreEquipo(nuestro.nombre))}</b><span>${nuestro.titulares.length} titulares · ${nuestro.suplentes.length} suplentes · ${nuestro.sustituciones.length} cambios · ${nuestro.tarjetas.filter((t) => t.tipo === 'amarilla').length} amarillas · ${nuestro.tarjetas.filter((t) => t.tipo === 'roja').length} rojas</span></li>` : ''}
          <li><b style="min-width:110px">Árbitro</b><span>${esc(p.arbitros.find((a) => a.rol === 'Árbitro')?.nombre || '—')}</span></li>
        </ul></div>`; }).join('')}
      <p class="ayuda">Si esa jornada ya estaba cargada, se sustituye por la del PDF. El PDF no indica si un gol fue de penalti.</p>`,
    pie: `<button class="boton claro" data-cerrar>Cancelar</button><button class="boton oro" data-cargar>Cargar en la app</button>`,
    alAbrir: (el, cerrar) => { $('[data-cargar]', el).onclick = async () => { cerrar(); await tras({ formato: 'actas-fex-v1', equipo: equipo.nombre_en_actas, fuente: 'PDF de la FEX', partidos }); }; },
  });
}

/**
 * Importa actas (formato actas-fex-v1) en un equipo: partidos, estadísticas
 * por jugador, jugadores nuevos y resultados del grupo.
 * También disponible como window.BadajozApp.importarActas(datos) para la tarea automática.
 */
async function importarActas(datos, equipoId) {
  if (!datos || datos.formato !== 'actas-fex-v1' || !Array.isArray(datos.partidos)) throw new Error('El archivo no tiene el formato de actas esperado.');
  if (!equipoId) throw new Error('Elige primero un equipo.');
  const eq = (await api.select('equipos', { eq: { id: equipoId } }))[0] || equipo;
  const clave = (eq?.nombre_en_actas || datos.equipo || CONFIG.EQUIPO_EN_ACTAS).toUpperCase();
  let jugadores = await api.select('jugadores', { eq: { equipo_id: equipoId } });
  let nuevos = 0;
  for (const p of datos.partidos) {
    const m = E.marcador(p);
    await api.upsert('partidos', {
      equipo_id: equipoId, jornada: p.jornada, fecha: p.fecha, hora: p.hora, local: p.local, visitante: p.visitante,
      goles_local: m.gl, goles_visitante: m.gv, estadio: p.estadio || null, ciudad: p.ciudad || null, acta: p, actualizado: new Date().toISOString(),
    }, 'equipo_id,jornada');
    const filas = E.estadisticasPartido(p, clave);
    const faltan = filas.filter((f) => !jugadores.some((j) => E.mismoNombre(j.nombre_fex, f.nombre_fex)));
    if (faltan.length) {
      const creados = await api.insert('jugadores', faltan.map((f) => ({ equipo_id: equipoId, nombre: E.nombreCorto(f.nombre_fex), nombre_fex: f.nombre_fex, dorsal: f.dorsal, activo: true })));
      jugadores = [...jugadores, ...creados]; nuevos += creados.length;
    }
    await api.delete('estadisticas', { equipo_id: equipoId, jornada: p.jornada });
    if (filas.length) await api.insert('estadisticas', filas.map(({ nombre_fex, ...f }) => ({ ...f, equipo_id: equipoId, jornada: p.jornada, jugador_id: jugadores.find((j) => E.mismoNombre(j.nombre_fex, nombre_fex)).id })));
  }
  const res = Array.isArray(datos.resultados) ? [...datos.resultados] : [];
  for (const p of datos.partidos) {
    if (!res.some((r) => r.jornada === p.jornada && E.mismoNombre(r.local, p.local))) { const m = E.marcador(p); res.push({ jornada: p.jornada, fecha: p.fecha, local: p.local, visitante: p.visitante, goles_local: m.gl, goles_visitante: m.gv }); }
  }
  if (res.length) await api.upsert('resultados', res.map((r) => ({ equipo_id: equipoId, jornada: r.jornada, fecha: r.fecha || null, local: r.local, visitante: r.visitante, goles_local: r.goles_local ?? null, goles_visitante: r.goles_visitante ?? null })), 'equipo_id,jornada,local');
  return { partidos: datos.partidos.length, resultados: res.length, nuevos };
}
window.BadajozApp = {
  equipos: () => equipos.map((e) => ({ id: e.id, nombre: e.nombre, nombre_en_actas: e.nombre_en_actas })),
  importarActas: async (datos, equipoId) => {
    if (!esStaff()) throw new Error('Solo la dirección puede importar actas.');
    const id = equipoId || equipos.find((e) => (e.nombre_en_actas || '').toUpperCase() === String(datos?.equipo || '').toUpperCase().replace(/^C\.D\.\s*/, ''))?.id || eqId();
    const r = await importarActas(datos, id); pintar(); return r;
  },
};

iniciar();
