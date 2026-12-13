// Limpieza del catálogo generado, después de trazar:
//  - Rodeos: a veces el motor de rutas lleva la micro por un tramo y la devuelve al mismo
//    punto (una vuelta en U o un bucle). Si el trazado vuelve a pasar a menos de 25 m de un
//    punto por el que pasó al menos 400 m antes, se corta ese bucle.
//  - Los paraderos que quedaban en el tramo cortado se quitan del recorrido, y los paraderos
//    que ya no usa ningún recorrido se quitan del catálogo.
//  - Nombres de terminales: sin "(hacia el norte)" ni números agregados; si dos terminales
//    distintos se llaman igual, se distinguen por las líneas que llegan a cada uno.
const { distancia } = require('../../ubicacion/geo');

const RADIO_REVISITA_M = 25;
const DISTANCIA_MINIMA_BUCLE_M = 400;
/** Un paradero a más de esto del trazado depurado ya no está en el camino de la micro. */
const MAXIMO_PARADERO_M = 30;

/** Tramo sin paraderos más largo que esto: se buscan paraderos de otras líneas en el camino. */
const TRAMO_MAXIMO_M = 900;
const SEPARACION_MINIMA_M = 350;

const aPunto = ([latitud, longitud]) => ({ latitud, longitud });

/**
 * Quita los bucles del trazado.
 * @param {number[][]} trazado puntos [lat, lng]
 * @returns {{ trazado: number[][], cortados_m: number }}
 */
function quitarBucles(trazado) {
  const salida = [];
  const acumulado = [];
  let cortados = 0;
  for (const par of trazado) {
    const punto = aPunto(par);
    let corte = -1;
    const recorrido = salida.length
      ? acumulado[acumulado.length - 1] + distancia(aPunto(salida[salida.length - 1]), punto)
      : 0;
    for (let j = 0; j < salida.length; j++) {
      if (recorrido - acumulado[j] < DISTANCIA_MINIMA_BUCLE_M) break;
      if (distancia(aPunto(salida[j]), punto) < RADIO_REVISITA_M) {
        corte = j;
        break;
      }
    }
    if (corte >= 0) {
      cortados += recorrido - acumulado[corte];
      salida.length = corte + 1;
      acumulado.length = corte + 1;
      continue; // el punto repetido ya está (es salida[corte])
    }
    salida.push(par);
    acumulado.push(recorrido);
  }
  return { trazado: salida, cortados_m: Math.round(cortados) };
}

/** Metros desde el inicio del trazado hasta la proyección de `punto`, desde `desde` en adelante. */
function proyectar(trazado, acumulado, punto, desde) {
  let mejor = null;
  for (let i = 1; i < trazado.length; i++) {
    if (acumulado[i] < desde) continue;
    const a = aPunto(trazado[i - 1]);
    const b = aPunto(trazado[i]);
    const largo = acumulado[i] - acumulado[i - 1];
    // Se busca el punto más cercano del tramo muestreando (los tramos son cortos).
    const pasos = Math.max(1, Math.ceil(largo / 5));
    for (let k = 0; k <= pasos; k++) {
      const t = k / pasos;
      const q = {
        latitud: a.latitud + (b.latitud - a.latitud) * t,
        longitud: a.longitud + (b.longitud - a.longitud) * t,
      };
      const s = acumulado[i - 1] + largo * t;
      if (s < desde) continue;
      const d = distancia(q, punto);
      if (!mejor || d < mejor.d) mejor = { s, d };
    }
  }
  return mejor;
}

/**
 * Depura un catálogo (lo cambia y lo devuelve) y explica lo que hizo.
 * @param {{ lineas: object[], paraderos: (string|number)[][] }} catalogo
 * @returns {{ catalogo: object, cambios: string[] }}
 */
function depurarCatalogo(catalogo) {
  const cambios = [];
  const coordenadas = new Map(
    catalogo.paraderos.map(([codigo, , lat, lng]) => [codigo, { latitud: lat, longitud: lng }]),
  );

  for (const linea of catalogo.lineas) {
    for (const [sentido, r] of Object.entries(linea.recorridos)) {
      if (!r.trazado || r.trazado.length < 2) continue;
      const { trazado, cortados_m: cortados } = quitarBucles(r.trazado);
      if (cortados === 0) continue;

      const acumulado = [0];
      for (let i = 1; i < trazado.length; i++) {
        acumulado.push(acumulado[i - 1] + distancia(aPunto(trazado[i - 1]), aPunto(trazado[i])));
      }
      // Se conservan los paraderos que siguen en el camino, en orden.
      const conservados = [];
      let desde = 0;
      for (const codigo of r.paraderos) {
        const p = proyectar(trazado, acumulado, coordenadas.get(codigo), desde);
        if (p && p.d <= MAXIMO_PARADERO_M) {
          conservados.push(codigo);
          desde = p.s;
        }
      }
      const quitados = r.paraderos.length - conservados.length;
      r.trazado = trazado;
      r.paraderos = completarTramos(trazado, acumulado, conservados, coordenadas);
      cambios.push(
        `Línea ${linea.codigo} ${sentido}: se quitó un rodeo de ${(cortados / 1000).toFixed(1)} km` +
          (quitados
            ? ` y ${quitados === 1 ? 'el paradero que quedaba' : `${quitados} paraderos que quedaban`} en él.`
            : '.'),
      );
    }
  }

  // Paraderos que ya no usa ningún recorrido.
  const usados = new Set(
    catalogo.lineas.flatMap((l) => Object.values(l.recorridos).flatMap((r) => r.paraderos)),
  );
  const antes = catalogo.paraderos.length;
  catalogo.paraderos = catalogo.paraderos.filter(([codigo]) => usados.has(codigo));
  if (catalogo.paraderos.length < antes) {
    cambios.push(
      `Se quitaron ${antes - catalogo.paraderos.length} paraderos que ya no usa ninguna línea.`,
    );
  }

  renombrarTerminales(catalogo, cambios);
  return { catalogo, cambios };
}

/**
 * Si al cortar un rodeo quedó un tramo largo sin paraderos, se suman paraderos de otras líneas
 * que están en ese mismo camino (a menos de 25 m), separados al menos 350 m.
 */
function completarTramos(trazado, acumulado, codigos, coordenadas) {
  const posicion = new Map();
  let desde = 0;
  for (const codigo of codigos) {
    desde = proyectar(trazado, acumulado, coordenadas.get(codigo), desde).s;
    posicion.set(codigo, desde);
  }
  const candidatos = [];
  for (const [codigo, punto] of coordenadas) {
    if (posicion.has(codigo)) continue;
    const p = proyectar(trazado, acumulado, punto, 0);
    if (p && p.d <= RADIO_REVISITA_M) candidatos.push({ codigo, s: p.s });
  }
  const resultado = [...codigos];
  for (let i = 1; i < codigos.length; i++) {
    const a = posicion.get(codigos[i - 1]);
    const b = posicion.get(codigos[i]);
    if (b - a <= TRAMO_MAXIMO_M) continue;
    let ultimo = a;
    for (const c of candidatos.filter((x) => x.s > a && x.s < b).sort((x, y) => x.s - y.s)) {
      if (c.s - ultimo >= SEPARACION_MINIMA_M && b - c.s >= SEPARACION_MINIMA_M) {
        resultado.push(c.codigo);
        posicion.set(c.codigo, c.s);
        ultimo = c.s;
      }
    }
  }
  return resultado.sort((x, y) => posicion.get(x) - posicion.get(y));
}

/** "Terminal X (hacia el norte) 2" → "Terminal X"; si se repite, se agregan sus líneas. */
function renombrarTerminales(catalogo, cambios) {
  const lineasPorParadero = new Map();
  for (const l of catalogo.lineas) {
    for (const r of Object.values(l.recorridos)) {
      for (const codigo of r.paraderos) {
        if (!lineasPorParadero.has(codigo)) lineasPorParadero.set(codigo, new Set());
        lineasPorParadero.get(codigo).add(l.codigo);
      }
    }
  }
  const terminales = catalogo.paraderos.filter(([, nombre]) => /^Terminal /.test(nombre));
  const base = (nombre) =>
    nombre.replace(/ \(hacia el (norte|sur)\)( \d+)?$/, '').replace(/ \d+$/, '');
  const porNombre = new Map();
  for (const t of terminales) {
    const n = base(t[1]);
    if (!porNombre.has(n)) porNombre.set(n, []);
    porNombre.get(n).push(t);
  }
  let renombrados = 0;
  for (const [nombre, grupo] of porNombre) {
    for (const t of grupo) {
      const lineas = [...(lineasPorParadero.get(t[0]) ?? [])].sort();
      const nuevo =
        grupo.length === 1
          ? nombre
          : `${nombre} (${lineas.length === 1 ? 'línea' : 'líneas'} ${lineas.join(' y ')})`;
      if (nuevo !== t[1]) {
        t[1] = nuevo;
        renombrados += 1;
      }
    }
  }
  // Si una misma línea tiene dos terminales con el mismo nombre (donde termina la ida y donde
  // parte la vuelta, en esquinas distintas), se distinguen como llegada y salida.
  const nombres = new Map();
  for (const t of terminales) nombres.set(t[1], (nombres.get(t[1]) ?? 0) + 1);
  const primeros = new Set(
    catalogo.lineas.flatMap((l) => Object.values(l.recorridos).map((r) => r.paraderos[0])),
  );
  for (const t of terminales) {
    if (nombres.get(t[1]) < 2) continue;
    const rol = primeros.has(t[0]) ? 'salida' : 'llegada';
    t[1] = t[1].endsWith(')') ? `${t[1].slice(0, -1)}, ${rol})` : `${t[1]} (${rol})`;
  }
  if (renombrados) cambios.push(`Se ordenaron los nombres de ${renombrados} terminales.`);
}

module.exports = { depurarCatalogo, quitarBucles };
