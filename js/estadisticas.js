// Cálculo de estadísticas a partir de un acta de la FEX (formato actas-fex-v1).
// Sin dependencias: se usa en la app y en las pruebas.

export const DURACION = 90;

/**
 * Minuto efectivo: "66'" -> 66 · "90'+3" -> 93 (descuento de la 2ª parte) · "45'+2" -> 45
 * (el descuento de la 1ª parte no se suma para no descuadrar la 2ª parte).
 */
export function minuto(txt) {
  if (txt == null) return null;
  const m = String(txt).match(/(\d+)[^\d+]*(?:\+\s*(\d+))?/);
  if (!m) return null;
  const base = parseInt(m[1], 10), extra = m[2] ? parseInt(m[2], 10) : 0;
  return base >= DURACION ? base + extra : base;
}

/** Duración real del partido: 90 + el mayor descuento de la 2ª parte que aparezca en el acta. */
export function duracion(p) {
  const mins = [
    ...(p.goles || []).map((g) => g.minuto),
    ...(p.equipos || []).flatMap((e) => [...(e.sustituciones || []).map((s) => s.minuto), ...(e.tarjetas || []).map((t) => t.minuto)]),
  ].map(minuto).filter((x) => x != null);
  return Math.max(DURACION, ...mins);
}

/** Texto bonito del minuto: "90+3'" */
export function minutoTexto(txt) {
  const s = String(txt || '').replace(/[()']/g, '');
  return s ? s + "'" : '';
}

/** "CALLES DIAZ, DAVID" -> "David Calles" */
export function nombreCorto(fex) {
  if (!fex) return '';
  const [ap, nom] = fex.split(',').map((s) => (s || '').trim());
  const cap = (s) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (a, b, c) => b + c.toUpperCase());
  if (!nom) return cap(ap);
  const primerApellido = ap.split(/\s+/)[0];
  return cap(nom.split(/\s+/)[0] + ' ' + primerApellido);
}

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
export const mismoNombre = (a, b) => norm(a) === norm(b);

function jugadoresDe(eq) {
  return [...(eq.titulares || []), ...(eq.suplentes || [])];
}

/** Devuelve { gl, gv, goles:[{...gol, equipo, marcador}] } */
export function marcador(p) {
  const [eqL, eqV] = [p.equipos.find((e) => mismoNombre(e.nombre, p.local)), p.equipos.find((e) => mismoNombre(e.nombre, p.visitante))];
  let gl = 0, gv = 0;
  const goles = (p.goles || []).map((g) => {
    const enL = eqL && jugadoresDe(eqL).some((j) => mismoNombre(j.nombre, g.jugador));
    const enV = eqV && jugadoresDe(eqV).some((j) => mismoNombre(j.nombre, g.jugador));
    let lado = enL ? 'L' : enV ? 'V' : null;
    if (g.tipo === 'propia' && lado) lado = lado === 'L' ? 'V' : 'L';
    if (lado === 'L') gl++; else if (lado === 'V') gv++;
    return { ...g, equipo: lado === 'L' ? p.local : lado === 'V' ? p.visitante : '', lado, marcador: `${gl} - ${gv}` };
  });
  return { gl, gv, goles };
}

/** Marca la 2ª amarilla de un mismo jugador como expulsión. */
export function tarjetasDetalladas(eq) {
  const vistas = {};
  return (eq.tarjetas || []).map((t) => {
    if (t.tipo === 'amarilla') {
      const k = norm(t.jugador);
      vistas[k] = (vistas[k] || 0) + 1;
      return { ...t, detalle: vistas[k] === 1 ? 'Amarilla' : '2ª amarilla (expulsión)', expulsion: vistas[k] > 1 };
    }
    return { ...t, detalle: 'Roja', expulsion: true };
  });
}

/** Estadísticas por jugador del equipo indicado en un partido. */
export function estadisticasPartido(p, nombreEquipo) {
  const eq = p.equipos.find((e) => norm(e.nombre).includes(norm(nombreEquipo)));
  if (!eq) return [];
  const { goles } = marcador(p);
  const tarjetas = tarjetasDetalladas(eq);
  const fin = duracion(p);
  const fila = (j, titular) => {
    const n = j.nombre;
    const entraSub = (eq.sustituciones || []).find((s) => mismoNombre(s.entra.nombre, n));
    const saleSub = (eq.sustituciones || []).find((s) => mismoNombre(s.sale.nombre, n));
    const susTarj = tarjetas.filter((t) => mismoNombre(t.jugador, n));
    const expulsion = susTarj.find((t) => t.expulsion);
    let entra = titular ? 0 : entraSub ? minuto(entraSub.minuto) : null;
    let sale = null;
    if (entra != null) {
      sale = fin;
      if (saleSub) sale = Math.min(sale, minuto(saleSub.minuto));
      if (expulsion) sale = Math.min(sale, minuto(expulsion.minuto));
      if (sale < entra) sale = entra;
    }
    const misGoles = goles.filter((g) => g.tipo !== 'propia' && mismoNombre(g.jugador, n));
    return {
      nombre_fex: n,
      dorsal: j.dorsal,
      titular,
      minuto_entra: titular ? null : entra,
      minuto_sale: entra != null && sale < fin ? sale : null,
      minutos: entra != null ? sale - entra : 0,
      goles: misGoles.length,
      penaltis: misGoles.filter((g) => g.tipo === 'penalti').length,
      amarillas: susTarj.filter((t) => t.tipo === 'amarilla').length,
      rojas: susTarj.filter((t) => t.expulsion).length,
    };
  };
  return [...(eq.titulares || []).map((j) => fila(j, true)), ...(eq.suplentes || []).map((j) => fila(j, false))];
}

/** Suma de temporada a partir de filas de estadisticas (una por jornada). */
export function totales(filas) {
  const t = { convocatorias: 0, jugados: 0, titular: 0, minutos: 0, goles: 0, penaltis: 0, amarillas: 0, rojas: 0 };
  for (const f of filas) {
    t.convocatorias++;
    if (f.minutos > 0) t.jugados++;
    if (f.titular) t.titular++;
    t.minutos += f.minutos || 0;
    t.goles += f.goles || 0;
    t.penaltis += f.penaltis || 0;
    t.amarillas += f.amarillas || 0;
    t.rojas += f.rojas || 0;
  }
  return t;
}
