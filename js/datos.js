// =====================================================================
//  Capa de datos: Supabase (real) o modo demostración (en memoria).
// =====================================================================
import { CONFIG } from './config.js';

const configurado = !CONFIG.SUPABASE_URL.includes('TU-PROYECTO') && !CONFIG.SUPABASE_ANON_KEY.includes('PEGA-AQUI');
export const MODO_DEMO = !configurado || new URLSearchParams(location.search).has('demo');

const emailDe = (usuario) => `${String(usuario).trim().toLowerCase()}@${CONFIG.DOMINIO_USUARIOS}`;
export const usuarioValido = (u) => /^[a-z0-9._-]{3,30}$/.test(String(u || '').trim().toLowerCase());

function traducir(e) {
  const m = String(e?.message || e);
  const tabla = [
    [/Invalid login credentials/i, 'Usuario o contraseña incorrectos.'],
    [/Password should be at least/i, 'La contraseña debe tener al menos 6 caracteres.'],
    [/User already registered/i, 'Ese nombre de usuario ya existe.'],
    [/row-level security/i, 'No tienes permiso para hacer esto.'],
    [/duplicate key/i, 'Ya existe un registro con esos datos.'],
    [/Email not confirmed/i, 'La cuenta no está confirmada. Desactiva "Confirm email" en Supabase (ver guía).'],
    [/Signups not allowed/i, 'El alta de usuarios está desactivada en Supabase. Actívala (ver guía).'],
    [/Failed to fetch|NetworkError|Load failed/i, 'No hay conexión con el servidor.'],
  ];
  for (const [re, txt] of tabla) if (re.test(m)) return new Error(txt);
  return new Error(m);
}

// ---------------------------------------------------------------------
//  SUPABASE
// ---------------------------------------------------------------------
async function crearApiSupabase() {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.49.1');
  const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  const ok = ({ data, error }) => { if (error) throw traducir(error); return data; };
  const aplicar = (q, { eq, inn, order, limit, gte, lte } = {}) => {
    for (const [k, v] of Object.entries(eq || {})) q = v === null ? q.is(k, null) : q.eq(k, v);
    for (const [k, v] of Object.entries(inn || {})) q = q.in(k, v.length ? v : ['00000000-0000-0000-0000-000000000000']);
    for (const [k, v] of Object.entries(gte || {})) q = q.gte(k, v);
    for (const [k, v] of Object.entries(lte || {})) q = q.lte(k, v);
    for (const o of [].concat(order || [])) { const [c, dir] = o.split(' '); q = q.order(c, { ascending: dir !== 'desc' }); }
    if (limit) q = q.limit(limit);
    return q;
  };
  return {
    demo: false,
    async entrar(usuario, clave) { ok(await sb.auth.signInWithPassword({ email: emailDe(usuario), password: clave })); return this.perfil(); },
    async salir() { await sb.auth.signOut(); },
    async perfil() {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return null;
      const { data } = await sb.from('perfiles').select('*').eq('id', user.id).maybeSingle();
      return data ? { ...data } : { sinPerfil: true };
    },
    async cambiarClave(nueva) { ok(await sb.auth.updateUser({ password: nueva })); },
    async crearUsuario({ usuario, clave, nombre, rol, jugador_id, equipo_id }) {
      const tmp = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'bb-alta-temporal' },
      });
      const r = ok(await tmp.auth.signUp({ email: emailDe(usuario), password: clave }));
      if (!r.user) throw new Error('No se pudo crear el usuario.');
      if (r.user.identities && r.user.identities.length === 0) throw new Error('Ese nombre de usuario ya existe.');
      ok(await sb.from('perfiles').insert({ id: r.user.id, usuario: usuario.toLowerCase(), nombre, rol, jugador_id: rol === 'jugador' ? jugador_id || null : null, equipo_id: rol === 'entrenador' ? equipo_id : null }));
      return r.user.id;
    },
    async rpc(nombre, args) { return ok(await sb.rpc(nombre, args)); },
    /** Llama a una función del servidor (Edge Function) con la sesión del usuario. */
    async invocar(nombre, cuerpo) {
      const { data, error } = await sb.functions.invoke(nombre, { body: cuerpo });
      if (error) {
        let msg = error.message;
        try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* sin detalle */ }
        throw new Error(msg || 'Error en el servidor');
      }
      if (data?.error) throw new Error(data.error);
      return data;
    },
    async select(t, o) { return ok(await aplicar(sb.from(t).select('*'), o)); },
    async insert(t, filas) { return ok(await sb.from(t).insert(filas).select()); },
    async update(t, eq, cambios) { return ok(await aplicar(sb.from(t).update(cambios), { eq }).select()); },
    async upsert(t, filas, onConflict) { return ok(await sb.from(t).upsert(filas, { onConflict }).select()); },
    async delete(t, eq) { return ok(await aplicar(sb.from(t).delete(), { eq })); },
    async subir(bucket, path, archivo) { ok(await sb.storage.from(bucket).upload(path, archivo, { upsert: false, contentType: archivo.type || undefined })); return path; },
    async urls(bucket, paths) {
      if (!paths.length) return {};
      const data = ok(await sb.storage.from(bucket).createSignedUrls(paths, 3600));
      return Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
    },
    async descargar(bucket, path, nombre) { return ok(await sb.storage.from(bucket).createSignedUrl(path, 300, { download: nombre || true })).signedUrl; },
    async borrarArchivos(bucket, paths) { if (paths.length) ok(await sb.storage.from(bucket).remove(paths)); },
  };
}

// ---------------------------------------------------------------------
//  MODO DEMOSTRACIÓN (en memoria; imita los permisos de la base de datos)
// ---------------------------------------------------------------------
function crearApiDemo() {
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
  const T = ['equipos', 'perfiles', 'jugadores', 'fichas', 'estado_fisico', 'eventos', 'asistencias', 'partidos', 'estadisticas', 'resultados', 'registros', 'comentarios', 'documentos', 'push_suscripciones'];
  const db = Object.fromEntries(T.map((t) => [t, []]));
  const claves = {};
  const archivos = {};
  const pk = { partidos: ['equipo_id', 'jornada'], estadisticas: ['equipo_id', 'jornada', 'jugador_id'], resultados: ['equipo_id', 'jornada', 'local'], fichas: ['jugador_id'], estado_fisico: ['jugador_id'], asistencias: ['evento_id', 'jugador_id'] };
  let yo = null;
  const dir = () => yo?.rol === 'direccion';
  const eqJug = (id) => db.jugadores.find((j) => j.id === id)?.equipo_id;
  const miEquipo = () => yo?.equipo_id || eqJug(yo?.jugador_id);
  const staff = (eq) => !!yo && (dir() || (yo.rol === 'entrenador' && yo.equipo_id === eq && !!eq));
  const regDe = (rid) => db.registros.find((r) => r.id === rid);

  const puedeLeer = (t, f) => {
    if (!yo) return false;
    if (dir()) return true;
    switch (t) {
      case 'equipos': return f.id === miEquipo();
      case 'jugadores': case 'partidos': case 'estadisticas': case 'resultados': return staff(f.equipo_id) || f.equipo_id === miEquipo();
      case 'eventos': return staff(f.equipo_id) || (f.equipo_id === miEquipo() && (f.tipo !== 'propio' || !(f.destinatarios || []).length || f.destinatarios.includes(yo.jugador_id)));
      case 'fichas': case 'asistencias': case 'registros': return staff(eqJug(f.jugador_id)) || f.jugador_id === yo.jugador_id;
      case 'estado_fisico': return staff(eqJug(f.jugador_id));
      case 'perfiles': return f.id === yo.id || (yo.rol === 'entrenador' && ((f.rol === 'jugador' && staff(eqJug(f.jugador_id))) || (f.rol === 'entrenador' && f.equipo_id === miEquipo())));
      case 'comentarios': { const r = regDe(f.registro_id); return !!r && (staff(eqJug(r.jugador_id)) || r.jugador_id === yo.jugador_id); }
      case 'documentos': return f.alcance === 'club' || (f.alcance === 'equipo' && (staff(f.equipo_id) || f.equipo_id === miEquipo())) || (f.alcance === 'jugador' && (staff(f.equipo_id) || f.jugador_id === yo.jugador_id));
      case 'push_suscripciones': return f.perfil_id === yo.id;
      default: return false;
    }
  };
  const puedeEscribir = (t, f, op) => {
    if (!yo) return false;
    if (dir()) return true;
    switch (t) {
      case 'equipos': return op === 'update' && staff(f.id);
      case 'jugadores': case 'eventos': case 'partidos': case 'estadisticas': case 'resultados': return staff(f.equipo_id);
      case 'fichas': case 'estado_fisico': return staff(eqJug(f.jugador_id));
      case 'perfiles': return yo.rol === 'entrenador' && f.rol === 'jugador' && !!f.jugador_id && staff(eqJug(f.jugador_id));
      case 'asistencias': return staff(eqJug(f.jugador_id)) || (op !== 'delete' && f.jugador_id === yo.jugador_id && db.eventos.some((e) => e.id === f.evento_id && e.equipo_id === miEquipo()));
      case 'registros': return staff(eqJug(f.jugador_id)) || f.jugador_id === yo.jugador_id;
      case 'comentarios': { const r = regDe(f.registro_id); if (op === 'delete') return f.autor === yo.id || (!!r && staff(eqJug(r.jugador_id))); return f.autor === yo.id && !!r && (staff(eqJug(r.jugador_id)) || r.jugador_id === yo.jugador_id); }
      case 'documentos':
        if (op === 'delete') return f.subido_por === yo.id || (f.alcance !== 'club' && staff(f.equipo_id));
        if (op !== 'insert') return false;
        return (f.alcance === 'equipo' && staff(f.equipo_id)) || (f.alcance === 'jugador' && f.equipo_id === eqJug(f.jugador_id) && (staff(f.equipo_id) || f.jugador_id === yo.jugador_id));
      case 'push_suscripciones': return f.perfil_id === yo.id;
      default: return false;
    }
  };
  const prohibido = () => { throw new Error('No tienes permiso para hacer esto.'); };
  const coincide = (f, { eq, inn, gte, lte } = {}) => Object.entries(eq || {}).every(([k, v]) => (f[k] ?? null) === v)
    && Object.entries(inn || {}).every(([k, v]) => v.includes(f[k]))
    && Object.entries(gte || {}).every(([k, v]) => f[k] >= v) && Object.entries(lte || {}).every(([k, v]) => f[k] <= v);
  const ordenar = (r, order) => {
    for (const o of [].concat(order || []).reverse()) {
      const [c, d] = o.split(' ');
      r = [...r].sort((a, b) => ((a[c] ?? '') > (b[c] ?? '') ? 1 : (a[c] ?? '') < (b[c] ?? '') ? -1 : 0) * (d === 'desc' ? -1 : 1));
    }
    return r;
  };
  const ahora = () => new Date().toISOString();
  const completar = (t, f) => {
    const b = {};
    if (!pk[t] && !f.id) b.id = uid();
    if (['eventos', 'registros', 'comentarios', 'documentos', 'jugadores', 'equipos', 'perfiles', 'push_suscripciones'].includes(t)) b.creado = ahora();
    if (t === 'eventos') Object.assign(b, { convocados: [], destinatarios: [], convocatoria: false, pedir_asistencia: true, actualizado: ahora(), creado_por: yo?.id });
    if (t === 'registros') Object.assign(b, { autor: yo?.id, fotos: [] });
    if (t === 'comentarios') b.autor = yo?.id;
    if (t === 'documentos') b.subido_por = yo?.id;
    if (t === 'push_suscripciones') b.perfil_id = yo?.id;
    const n = { ...b, ...f };
    if (t === 'asistencias' && !staff(eqJug(n.jugador_id))) n.presente = null;
    return n;
  };
  const claveDe = (t, f) => (pk[t] || ['id']).map((k) => f[k]).join('|');

  return {
    demo: true,
    async entrar(usuario, clave) {
      const c = claves[String(usuario).toLowerCase()];
      if (!c || c.clave !== clave) throw new Error('Usuario o contraseña incorrectos.');
      yo = db.perfiles.find((p) => p.id === c.id);
      try { sessionStorage.setItem('bb-demo', usuario.toLowerCase()); } catch {}
      return { ...yo };
    },
    async salir() { yo = null; try { sessionStorage.removeItem('bb-demo'); } catch {} },
    async perfil() {
      let u = null; try { u = sessionStorage.getItem('bb-demo'); } catch {}
      if (u && claves[u]) yo = db.perfiles.find((p) => p.id === claves[u].id);
      return yo ? { ...yo } : null;
    },
    async cambiarClave(nueva) { claves[yo.usuario].clave = nueva; },
    async crearUsuario({ usuario, clave, nombre, rol, jugador_id, equipo_id }) {
      if (!puedeEscribir('perfiles', { rol, jugador_id }, 'insert')) prohibido();
      usuario = usuario.toLowerCase();
      if (claves[usuario]) throw new Error('Ese nombre de usuario ya existe.');
      const id = uid();
      db.perfiles.push({ id, usuario, nombre, rol, equipo_id: rol === 'entrenador' ? equipo_id : null, jugador_id: rol === 'jugador' ? jugador_id || null : null, creado: ahora() });
      claves[usuario] = { clave, id };
      return id;
    },
    async rpc(nombre, args) {
      if (nombre === 'admin_cambiar_clave') {
        const p = db.perfiles.find((x) => x.id === args.p_usuario); if (!p) throw new Error('Ese usuario no existe en la app.');
        if (!(dir() || (yo?.rol === 'entrenador' && p.rol === 'jugador' && staff(eqJug(p.jugador_id))))) prohibido();
        if (!args.p_clave || args.p_clave.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
        claves[p.usuario].clave = args.p_clave; return null;
      }
      throw new Error('Función desconocida');
    },
    async invocar(nombre, cuerpo) {
      if (nombre !== 'actas') throw new Error('Función desconocida');
      const eq = db.equipos.find((e) => e.id === cuerpo.equipo_id);
      if (!eq || !staff(eq.id)) prohibido();
      await new Promise((r) => setTimeout(r, 600));
      if (cuerpo.modo === 'cargar') return { ok: true, nuevas: [], correo: null, demo: true };
      return { ok: true, nuevas: [], correo: eq.correos_informe || [], demo: true };
    },
    async select(t, o = {}) {
      const r = db[t].filter((f) => puedeLeer(t, f) && coincide(f, o));
      return (o.limit ? ordenar(r, o.order).slice(0, o.limit) : ordenar(r, o.order)).map((f) => structuredClone(f));
    },
    async insert(t, filas) {
      const out = [];
      for (const f of [].concat(filas)) {
        const n = completar(t, f);
        if (!puedeEscribir(t, n, 'insert')) prohibido();
        if (db[t].some((x) => claveDe(t, x) === claveDe(t, n))) throw new Error('Ya existe un registro con esos datos.');
        db[t].push(n); out.push(structuredClone(n));
      }
      return out;
    },
    async update(t, eq, cambios) {
      const obj = db[t].filter((f) => coincide(f, { eq }) && puedeLeer(t, f));
      for (const f of obj) {
        if (!puedeEscribir(t, f, 'update')) prohibido();
        const c = { ...cambios }; if (t === 'asistencias' && !staff(eqJug(f.jugador_id))) delete c.presente;
        Object.assign(f, c);
      }
      return obj.map((f) => structuredClone(f));
    },
    async upsert(t, filas) {
      const out = [];
      for (const f of [].concat(filas)) {
        const i = db[t].findIndex((x) => claveDe(t, x) === claveDe(t, f));
        if (i >= 0) {
          if (!puedeEscribir(t, db[t][i], 'update')) prohibido();
          const c = { ...f }; if (t === 'asistencias' && !staff(eqJug(f.jugador_id))) c.presente = db[t][i].presente;
          Object.assign(db[t][i], c); out.push(structuredClone(db[t][i]));
        } else {
          const n = completar(t, f); if (!puedeEscribir(t, n, 'insert')) prohibido();
          db[t].push(n); out.push(structuredClone(n));
        }
      }
      return out;
    },
    async delete(t, eq) {
      const borrar = db[t].filter((f) => coincide(f, { eq }) && puedeLeer(t, f));
      for (const f of borrar) if (!puedeEscribir(t, f, 'delete')) prohibido();
      db[t] = db[t].filter((f) => !borrar.includes(f));
      // borrados en cascada básicos
      const ids = new Set(borrar.map((f) => f.id));
      if (t === 'jugadores') for (const x of ['estadisticas', 'fichas', 'estado_fisico', 'asistencias', 'registros']) db[x] = db[x].filter((f) => !ids.has(f.jugador_id));
      if (t === 'eventos') db.asistencias = db.asistencias.filter((f) => !ids.has(f.evento_id));
      if (t === 'registros') db.comentarios = db.comentarios.filter((f) => !ids.has(f.registro_id));
      if (t === 'equipos') for (const x of ['jugadores', 'eventos', 'partidos', 'estadisticas', 'resultados', 'documentos']) db[x] = db[x].filter((f) => !ids.has(f.equipo_id));
      if (t === 'perfiles') db.comentarios = db.comentarios.filter((f) => !ids.has(f.autor));
    },
    async subir(bucket, path, archivo) { archivos[bucket + '/' + path] = URL.createObjectURL(archivo); return path; },
    async urls(bucket, paths) { return Object.fromEntries(paths.filter((p) => archivos[bucket + '/' + p]).map((p) => [p, archivos[bucket + '/' + p]])); },
    async descargar(bucket, path) { return archivos[bucket + '/' + path]; },
    async borrarArchivos(bucket, paths) { paths.forEach((p) => delete archivos[bucket + '/' + p]); },

    // Datos iniciales de la demo: solo lo real (equipo, actas, plantilla y usuarios)
    async _sembrar(importarActas) {
      const idDir = uid();
      db.perfiles.push({ id: idDir, usuario: 'direccion', nombre: 'Dirección deportiva', rol: 'direccion', equipo_id: null, jugador_id: null, creado: ahora() });
      claves.direccion = { clave: 'demo', id: idDir };
      yo = db.perfiles[0];
      const eq = uid();
      db.equipos.push(
        { id: eq, nombre: CONFIG.NOMBRE_EQUIPO, categoria: 'Senior', temporada: CONFIG.TEMPORADA, competicion: CONFIG.COMPETICION, nombre_en_actas: CONFIG.EQUIPO_EN_ACTAS, fex_competicion: '22923449', fex_grupo: '22923451', fex_temporada: '22', fex_carga_auto: true, correos_informe: [], orden: 1, activo: true, creado: ahora() },
      );
      try { const r = await fetch('datos/actas_2026-27.json'); if (r.ok) await importarActas(await r.json(), eq); } catch (e) { console.warn('Demo sin actas', e); }
      // Usuarios reales: entrenador y un usuario por jugador del Badajoz B (en la demo, contraseña "demo")
      const USUARIOS = {"TORRES CORTES, MIGUEL ANGEL": "mtorres", "FEIJOO MAGNO, ANER": "afeijoo", "ROCO BERMEJO, JAIME": "jroco", "CORVO MORENO, ANTONIO": "acorvo", "DELGADO GONZALEZ, CARLOS": "cdelgado", "SANCHEZ VIVAS, SERGIO": "ssanchez", "GARCIA MEJIAS, RAFAEL": "rgarcia", "GASPERINI, GUSTAVO FRANCISCO": "ggasperini", "GALAPERO BERMEJO, MARTIN": "mgalapero", "TAMUDO SILVA, RAUL": "rtamudo", "RAMOS SANTOS, RUBEN": "rramos", "CALLES DIAZ, DAVID": "dcalles", "MENDEZ GIL, ADRIAN": "amendez", "MAIA DA CUNHA, CARLOS MATHEUS": "cmaia", "MUGA UTRERO, FRANCISCO": "fmuga", "SANCHEZ USURELU, DAVID": "dsanchez", "MORALES ROLDÁN, IVAN": "imorales", "MATITO CALDERON, DANIEL": "dmatito", "OCAÑA FALERO, JAVIER": "jocana", "ANTUNEZ MADRIGAL, FRANCISCO": "fantunez", "CARDENAS TITOS, ADRIÁN FELIPE": "acardenas", "EXPOSITO SANCHEZ, MIGUEL": "mexposito", "GONZALEZ CALVO, JUAN JOSE": "jgonzalez", "GORDILLO CALZADO, JUAN JOSE": "jgordillo", "OLLERO GÓMEZ, PABLO": "pollero", "RODRÍGUEZ VAQUERA, ANGEL": "arodriguez", "RUBIO SOTO, RUBEN": "rrubio", "SUAREZ GARCIA, JAVIER": "jsuarez", "MANSILLA, AQUILES VALENTIN": "amansilla", "CORONA SHTURMAN, ILAN": "icorona", "LOZANO GARCIA, IKER": "ilozano", "SABALA DE LOS SANTOS, LUIS ALBERTO": "lsabala"};
      const usuario = (u, n, rol, extra) => { const id = uid(); db.perfiles.push({ id, usuario: u, nombre: n, rol, equipo_id: null, jugador_id: null, creado: ahora(), ...extra }); claves[u] = { clave: 'demo', id }; return id; };
      usuario('athovar', 'Álvaro Thovar de la Concepción', 'entrenador', { equipo_id: eq });
      for (const j of db.jugadores.filter((x) => x.equipo_id === eq)) {
        const u = USUARIOS[j.nombre_fex];
        if (u && !claves[u]) usuario(u, j.nombre, 'jugador', { jugador_id: j.id });
        if (!db.fichas.some((x) => x.jugador_id === j.id)) db.fichas.push({ jugador_id: j.id });
      }
      yo = null;
    },
  };
}

export async function crearApi() {
  return MODO_DEMO ? crearApiDemo() : crearApiSupabase();
}
