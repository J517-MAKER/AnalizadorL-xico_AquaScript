// =============================================================================
// tramos.js — Lógica del resaltado del editor (sin DOM, se prueba en Node)
// -----------------------------------------------------------------------------
// Convierte el código fuente, los tokens y errores del motor, y la posición de
// lectura del paso a paso, en una lista de "tramos": pedazos consecutivos del
// texto con las clases CSS que el editor les pone.
//   - Clases de categoría: tk-reservada + tk-<grupo>, tk-identificador, ...
//   - Clases del paso a paso: no-leido, en-lexema, cursor
// La concatenación de los tramos no sintéticos es exactamente el texto.
// =============================================================================

import { grupoDeReservada } from '../lexico/tokens.js';

/**
 * @typedef {Object} Tramo
 * @property {number} desde          Índice del primer carácter en la fuente
 * @property {string} texto          Texto del tramo
 * @property {string[]} clases       Clases CSS
 * @property {string|null} titulo    Texto del tooltip (p. ej. 'T07 · Operador relacional')
 * @property {boolean} sintetico     true si no pertenece a la fuente (cursor en \n o EOF)
 */

const CLASE_POR_CODIGO = {
  T02: 'tk-identificador',
  T03: 'tk-numero',
  T04: 'tk-numero',
  T05: 'tk-cadena',
  T06: 'tk-operador',
  T07: 'tk-operador',
  T08: 'tk-operador',
  T09: 'tk-delimitador',
  T10: 'tk-delimitador',
  T11: 'tk-delimitador',
  T12: 'tk-comentario',
};

/** Clases CSS de un token según su código (y su grupo, si es palabra reservada). */
export function claseDeToken(token) {
  if (token.codigo === 'T01') return ['tk-reservada', `tk-${grupoDeReservada(token.lexema)}`];
  return [CLASE_POR_CODIGO[token.codigo]];
}

/**
 * Qué parte del código ya se leyó en un evento del paso a paso.
 * Misma interpretación que la cinta (src/vistas/cinta.js): en 'transicion' el
 * carácter ya es parte del lexema; en 'token' y 'error' de un AFD, el carácter
 * de la posición es la anticipación que no se consumió.
 * @returns {{ leidoHasta: number, lexema: {desde:number,hasta:number}|null, cursor: number } | null}
 */
export function estadoLectura(evento) {
  const indice = evento.posicion.indice;
  switch (evento.tipo) {
    case 'inicio':
      return { leidoHasta: 0, lexema: null, cursor: 0 };
    case 'espacio':
      return { leidoHasta: indice + 1, lexema: null, cursor: indice };
    case 'transicion':
      return {
        leidoHasta: indice + 1,
        lexema: { desde: indice + 1 - evento.lexemaParcial.length, hasta: indice + 1 },
        cursor: indice,
      };
    case 'error':
      // E01 (ningún AFD): el carácter inválido se descarta, o sea, se consume.
      if (evento.afd === null) return { leidoHasta: indice + 1, lexema: null, cursor: indice };
      return { leidoHasta: indice, lexema: null, cursor: indice };
    case 'token':
      return { leidoHasta: indice, lexema: null, cursor: indice };
    default: // 'fin'
      return null;
  }
}

/** Índices donde empieza cada línea (línea 1 en la posición 0). */
function iniciosDeLinea(fuente) {
  const inicios = [0];
  for (let i = 0; i < fuente.length; i++) if (fuente[i] === '\n') inicios.push(i + 1);
  return inicios;
}

/**
 * Divide el código en tramos con sus clases CSS.
 * @param {string} fuente
 * @param {{ tokens: object[], errores: object[], lectura?: ReturnType<typeof estadoLectura> }} datos
 * @returns {Tramo[]}
 */
export function calcularTramos(fuente, { tokens, errores, lectura = null }) {
  const n = fuente.length;
  const categoria = new Array(n).fill(null); // { clases, titulo } por carácter
  const inicios = iniciosDeLinea(fuente);
  const marcar = (item, clases, titulo) => {
    const desde = inicios[item.linea - 1] + item.columna - 1;
    const hasta = Math.min(n, desde + item.lexema.length);
    for (let i = desde; i < hasta; i++) categoria[i] = { clases, titulo };
  };
  for (const t of tokens) marcar(t, claseDeToken(t), `${t.codigo} · ${t.clasificacion}`);
  for (const e of errores) marcar(e, ['tk-error'], `${e.codigo} · ${e.tipo}`);

  // Clases y título finales de cada carácter.
  const clasesDe = (i) => {
    const clases = [...(categoria[i]?.clases ?? [])];
    if (lectura) {
      if (lectura.lexema && i >= lectura.lexema.desde && i < lectura.lexema.hasta) {
        // El cursor puede partir el lexema en dos tramos; inicio y fin marcan
        // dónde van los bordes laterales para que se vea un solo recuadro.
        clases.push('en-lexema');
        if (i === lectura.lexema.desde) clases.push('lexema-inicio');
        if (i === lectura.lexema.hasta - 1) clases.push('lexema-fin');
      }
      if (i === lectura.cursor) clases.push('cursor');
      if (i >= lectura.leidoHasta) clases.push('no-leido');
    }
    return clases;
  };

  const tramos = [];
  // cursor: null = sin cursor (código sin analizar, p. ej. tras «Reiniciar»).
  const hayCursor = lectura && lectura.cursor !== null;
  const cursorFuera = hayCursor && (lectura.cursor >= n || fuente[lectura.cursor] === '\n');
  let actual = null;
  for (let i = 0; i < n; i++) {
    if (cursorFuera && i === lectura.cursor) {
      tramos.push({ desde: i, texto: ' ', clases: ['cursor'], titulo: null, sintetico: true });
      actual = null;
    }
    const clases = clasesDe(i);
    const titulo = categoria[i]?.titulo ?? null;
    if (actual && actual.titulo === titulo && actual.clases.join(' ') === clases.join(' ')) {
      actual.texto += fuente[i];
    } else {
      actual = { desde: i, texto: fuente[i], clases, titulo, sintetico: false };
      tramos.push(actual);
    }
  }
  if (cursorFuera && lectura.cursor >= n) {
    tramos.push({ desde: n, texto: ' ', clases: ['cursor'], titulo: null, sintetico: true });
  }
  return tramos;
}
