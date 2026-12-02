// =====================================================================
//  Lector del PDF "Ficha del Partido" de la FEX (botón "Generar PDF").
//  Convierte el PDF en el mismo formato que la carga automática
//  (actas-fex-v1), para importarlo en la app.
// =====================================================================

const PDFJS = new URL('../vendor/pdfjs', import.meta.url).href; // pdf.js 3.11.174 incluido en la app
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const sinTildes = (s) => norm(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/**
 * Parsea los textos de la página.
 * @param {Array<{str:string,x:number,y:number}>} items  x desde la izquierda, y desde arriba (línea base)
 * @param {number} ancho  ancho de la página
 * @param {(x:number,y:number)=>('amarilla'|'roja')} [colorTarjeta]  color de la tarjeta junto a un texto
 */
export function parsearActaPdf(items, ancho, colorTarjeta = () => 'amarilla') {
  const col = (x) => (x < ancho * 0.335 ? 'L' : x >= ancho * 0.66 ? 'R' : 'C');
  // Agrupar en filas por columna
  const filas = { L: [], C: [], R: [] };
  for (const it of items.filter((i) => norm(i.str))) {
    const lista = filas[col(it.x)];
    let f = lista.find((r) => Math.abs(r.y - it.y) <= 3.5);
    if (!f) { f = { y: it.y, partes: [] }; lista.push(f); }
    f.partes.push(it);
  }
  for (const k of Object.keys(filas)) {
    filas[k].forEach((f) => { f.partes.sort((a, b) => a.x - b.x); f.x = f.partes[0].x; f.t = norm(f.partes.map((p) => p.str).join(' ')); });
    filas[k].sort((a, b) => a.y - b.y);
  }
  const todo = [...filas.L, ...filas.C, ...filas.R].sort((a, b) => a.y - b.y || a.x - b.x).map((f) => f.t).join('\n');

  // Cabecera
  const jornada = Number((todo.match(/Jornada\s+(\d+)/i) || [])[1]);
  const fm = todo.match(/Fecha:\s*(\d{2})-(\d{2})-(\d{4})/i);
  const hm = todo.match(/Hora:\s*(\d{1,2}:\d{2})/i);
  if (!jornada || !fm) throw new Error('Este PDF no parece una ficha de partido de la FEX (no encuentro jornada y fecha).');
  const competicion = norm((todo.match(/(LIGA[^\n]*|CAMPEONATO[^\n]*)\n?([^\n]*?)\s*Jornada/i) || [])[0]?.replace(/\s*Jornada.*$/i, '').replace(/\n/g, ' '));

  // Columna central: resultado, árbitros, goles, estadio
  const C = filas.C;
  const iArb = C.findIndex((f) => /^ÁRBITROS:?$|^ARBITROS:?$/i.test(f.t));
  const iGol = C.findIndex((f) => /^GOLES$/i.test(f.t));
  const iEst = C.findIndex((f) => /^ESTADIO:/i.test(f.t));
  const arbitros = (iArb >= 0 ? C.slice(iArb + 1, iGol >= 0 ? iGol : undefined) : [])
    .map((f) => f.t.match(/^(Árbitro|Arbitro|Asistente|Cuarto árbitro|Cuarto arbitro|Informador)\s+(.+)$/i))
    .filter(Boolean).map((m) => ({ rol: m[1].replace(/^Arbitro$/i, 'Árbitro'), nombre: norm(m[2]) }));
  const golesTxt = (iGol >= 0 ? C.slice(iGol + 1, iEst >= 0 ? iEst : undefined) : [])
    .map((f) => f.t.match(/^(\d+)\s*-\s*(\d+)\s+(.+?)\s*\(([^)]+)\)$/)).filter(Boolean);
  let estadio = null, ciudad = null;
  if (iEst >= 0) {
    const resto = C.slice(iEst);
    const iCiu = resto.findIndex((f) => /^Ciudad:/i.test(f.t));
    estadio = norm(resto.slice(0, iCiu >= 0 ? iCiu : 1).map((f) => f.t).join(' ').replace(/^ESTADIO:\s*/i, ''));
    if (iCiu >= 0) ciudad = norm(resto[iCiu].t.replace(/^Ciudad:\s*/i, ''));
  }

  // Columnas de cada equipo
  const equipo = (lista) => {
    const etiqueta = (re) => lista.findIndex((f) => re.test(sinTildes(f.t)));
    const iT = etiqueta(/^TITULARES$/), iS = etiqueta(/^SUPLENTES$/), iC = etiqueta(/^CUERPO TECNICO$/), iSu = etiqueta(/^SUSTITUCIONES$/), iTa = etiqueta(/^TARJETAS$/);
    if (iT < 0) throw new Error('No encuentro las alineaciones en el PDF.');
    const tramo = (a, ...siguientes) => { const fin = siguientes.filter((x) => x > a).sort((x, y) => x - y)[0]; return a < 0 ? [] : lista.slice(a + 1, fin ?? undefined); };
    const marcas = [iT, iS, iC, iSu, iTa];
    const nombre = norm(lista.slice(0, iT).filter((f) => !/Fecha:|Temporada|LIGA|CAMPEONATO|Federaci|Ficha del/i.test(f.t)).pop()?.t || '');
    const jug = (f) => { const m = f.t.match(/^(\d+)\s+(.+)$/); return m ? { dorsal: Number(m[1]), nombre: norm(m[2]) } : null; };
    const titulares = tramo(iT, ...marcas).map(jug).filter(Boolean);
    const suplentes = tramo(iS, ...marcas).map(jug).filter(Boolean);
    const staff = [];
    let cargo = null;
    for (const f of tramo(iC, ...marcas)) {
      if (!f.t.includes(',') && f.t === f.t.toUpperCase()) cargo = f.t;
      else if (cargo) { staff.push({ cargo: cargo.charAt(0) + cargo.slice(1).toLowerCase(), nombre: f.t }); cargo = null; }
    }
    const sustituciones = [];
    let entra = null;
    for (const f of tramo(iSu, ...marcas)) {
      const m = f.t.match(/^(\d+)\s+(.+?)(?:\s*\(([^)]+)\))?$/);
      if (!m) continue;
      const p = { dorsal: Number(m[1]), nombre: norm(m[2]) };
      if (!m[3]) entra = p;
      else if (entra) { sustituciones.push({ minuto: m[3], entra, sale: p }); entra = null; }
    }
    const tarjetas = tramo(iTa, ...marcas).map((f) => {
      const m = f.t.match(/^(.+?)\s*\(([^)]+)\)$/);
      return m ? { minuto: m[2], jugador: norm(m[1]), tipo: colorTarjeta(f.x, f.y) } : null;
    }).filter(Boolean);
    return { nombre, titulares, suplentes, staff, sustituciones, tarjetas };
  };
  const local = equipo(filas.L), visitante = equipo(filas.R);
  if (!local.nombre || !visitante.nombre) throw new Error('No encuentro los nombres de los equipos en el PDF.');

  // Goles: el marcador parcial dice qué equipo marca; si el goleador es del otro, es en propia puerta
  const esDe = (eq, n) => [...eq.titulares, ...eq.suplentes].some((j) => sinTildes(j.nombre) === sinTildes(n));
  let gl = 0, gv = 0;
  const goles = golesTxt.map((m) => {
    const [a, b] = [Number(m[1]), Number(m[2])];
    const marcaLocal = a > gl; gl = a; gv = b;
    const jugador = norm(m[3]);
    const propia = marcaLocal ? esDe(visitante, jugador) && !esDe(local, jugador) : esDe(local, jugador) && !esDe(visitante, jugador);
    return { minuto: m[4], jugador, tipo: propia ? 'propia' : 'gol' };
  });

  const [d, mes, y] = [fm[1], fm[2], fm[3]];
  return {
    jornada, fecha: `${y}-${mes}-${d}`, hora: hm ? hm[1].padStart(5, '0') : null,
    competicion, local: local.nombre, visitante: visitante.nombre,
    arbitros, goles, estadio, ciudad, equipos: [local, visitante],
  };
}

let _pdfjs = null;
async function cargarPdfJs() {
  if (_pdfjs) return _pdfjs;
  if (!window.pdfjsLib) {
    await new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = `${PDFJS}/pdf.min.js`; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar el lector de PDF (revisa la conexión).'));
      document.head.appendChild(s);
    });
  }
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.js`;
  _pdfjs = window.pdfjsLib;
  return _pdfjs;
}

/** Lee un archivo PDF y devuelve un partido en formato actas-fex-v1. */
export async function leerActaPdf(archivo) {
  const pdfjs = await cargarPdfJs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const items = tc.items.map((i) => ({ str: i.str, x: i.transform[4], y: vp.height - i.transform[5] }));
  // Dibujar la página para mirar el color de cada tarjeta (amarilla o roja)
  const escala = 2;
  const canvas = document.createElement('canvas');
  const vp2 = page.getViewport({ scale: escala });
  canvas.width = vp2.width; canvas.height = vp2.height;
  const cx = canvas.getContext('2d', { willReadFrequently: true });
  await page.render({ canvasContext: cx, viewport: vp2 }).promise;
  const colorTarjeta = (x, y) => {
    const x0 = Math.max(0, Math.round((x - 22) * escala)), y0 = Math.max(0, Math.round((y - 11) * escala));
    const w = Math.round(20 * escala), h = Math.round(13 * escala);
    const px = cx.getImageData(x0, y0, w, h).data;
    let rojo = 0, amarillo = 0;
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      if (r > 170 && g < 110 && b < 110) rojo++;
      else if (r > 190 && g > 150 && b < 120) amarillo++;
    }
    return rojo > amarillo ? 'roja' : 'amarilla';
  };
  return parsearActaPdf(items, vp.width, colorTarjeta);
}
