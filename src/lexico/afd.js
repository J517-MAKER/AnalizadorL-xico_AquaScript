// =============================================================================
// afd.js — Los 4 autómatas finitos deterministas (AFD) de AquaScript, como DATOS
// -----------------------------------------------------------------------------
// Cada AFD es la quíntupla M = (Q, Σ, δ, q0, F) escrita como objeto:
//   Q  -> estados          (con coordenadas x, y para dibujarlos en SVG)
//   Σ  -> alfabeto         (clases de caracteres = columnas de la tabla δ)
//   δ  -> delta            (delta[estado][clase] = estado destino)
//   q0 -> inicial
//   F  -> estados con `acepta: 'Txx'`
// Además, algunos estados tienen `error: 'Exx'`: si el autómata se detiene en
// ellos (no hay transición para el siguiente carácter), se reporta ese error.
//
// El MISMO objeto lo usan el escáner (para reconocer), el visualizador (para
// dibujar el diagrama) y la tabla δ (para mostrar la matriz). Así el código,
// el diagrama y la documentación no pueden contradecirse.
//
// Regla de coincidencia más larga: el escáner sigue avanzando mientras exista
// transición; solo decide (token o error) cuando ya no puede avanzar.
// =============================================================================

import { esLetra, esDigito, esFinDeLinea } from './clases.js';
import { PALABRAS_RESERVADAS } from './tokens.js';

/** Clase comodín para cualquier carácter no contemplado en el alfabeto del AFD. */
export const OTRO = 'otro';

// -----------------------------------------------------------------------------
// AFD 1 — Identificadores y palabras reservadas (T02 / T01)
//   q0 --letra|_--> q1 ;  q1 --letra|dígito|_--> q1 ;  F = {q1}
// -----------------------------------------------------------------------------
export const AFD_IDENTIFICADOR = {
  id: 'identificador',
  nombre: 'Identificador / Palabra reservada',
  expresion: '[A-Za-z_][A-Za-z0-9_]*',
  alfabeto: [
    { clase: 'L', etiqueta: 'letra' },
    { clase: 'D', etiqueta: 'dígito' },
    { clase: '_', etiqueta: '_' },
  ],
  clasificar(c) {
    if (esLetra(c)) return 'L';
    if (esDigito(c)) return 'D';
    if (c === '_') return '_';
    return OTRO;
  },
  inicial: 'q0',
  estados: {
    q0: { x: 120, y: 160, etiqueta: 'inicio' },
    q1: { x: 380, y: 160, etiqueta: 'identificador', acepta: 'T02' },
  },
  delta: {
    q0: { L: 'q1', _: 'q1' },
    q1: { L: 'q1', D: 'q1', _: 'q1' },
  },
  /**
   * El AFD no distingue reservadas de identificadores: al aceptar el lexema
   * se busca en la tabla de las 18 palabras reservadas.
   */
  postproceso(codigo, lexema) {
    return PALABRAS_RESERVADAS.has(lexema) ? 'T01' : codigo;
  },
};

// -----------------------------------------------------------------------------
// AFD 2 — Números (T03 entero / T04 real) con sus estados de error
//   q1 acepta entero, q3 acepta real.
//   q2: se leyó "45." sin decimales            -> E02
//   q4: dígitos seguidos de letras ("8abc")    -> E04 (absorbe el lexema)
//   q5: segundo punto decimal ("3.4.5")        -> E05 (absorbe el lexema)
// -----------------------------------------------------------------------------
export const AFD_NUMERO = {
  id: 'numero',
  nombre: 'Número (entero / real)',
  expresion: '[0-9]+  |  [0-9]+\\.[0-9]+',
  alfabeto: [
    { clase: 'D', etiqueta: 'dígito' },
    { clase: '.', etiqueta: '.' },
    { clase: 'L', etiqueta: 'letra | _' },
  ],
  clasificar(c) {
    if (esDigito(c)) return 'D';
    if (c === '.') return '.';
    if (esLetra(c) || c === '_') return 'L';
    return OTRO;
  },
  inicial: 'q0',
  estados: {
    q0: { x: 70, y: 150, etiqueta: 'inicio' },
    q1: { x: 220, y: 150, etiqueta: 'entero', acepta: 'T03' },
    q2: { x: 380, y: 150, etiqueta: 'punto sin decimales', error: 'E02' },
    q3: { x: 540, y: 150, etiqueta: 'real', acepta: 'T04' },
    q4: { x: 380, y: 360, etiqueta: 'inicia con dígito', error: 'E04' },
    q5: { x: 690, y: 150, etiqueta: 'varios puntos', error: 'E05' },
  },
  delta: {
    q0: { D: 'q1' },
    q1: { D: 'q1', '.': 'q2', L: 'q4' },
    q2: { D: 'q3' },
    q3: { D: 'q3', '.': 'q5', L: 'q4' },
    q4: { D: 'q4', L: 'q4' },
    q5: { D: 'q5', '.': 'q5', L: 'q5' },
  },
};

// -----------------------------------------------------------------------------
// AFD 3 — Cadenas de caracteres (T05)
//   q0 --"--> q1 ; q1 --cualquier--> q1 ; q1 --"--> q2 ; F = {q2}
//   q1 al llegar a fin de línea o archivo -> E03
// Dentro de la cadena SÍ se permiten acentos, ñ y cualquier símbolo.
// -----------------------------------------------------------------------------
export const AFD_CADENA = {
  id: 'cadena',
  nombre: 'Cadena de caracteres',
  expresion: '"[^"\\n]*"',
  alfabeto: [
    { clase: '"', etiqueta: '"' },
    { clase: 'C', etiqueta: 'cualquier otro' },
    { clase: 'NL', etiqueta: 'fin de línea' },
  ],
  clasificar(c) {
    if (c === '"') return '"';
    if (esFinDeLinea(c)) return 'NL';
    return 'C';
  },
  inicial: 'q0',
  estados: {
    q0: { x: 100, y: 160, etiqueta: 'inicio' },
    q1: { x: 330, y: 160, etiqueta: 'dentro de la cadena', error: 'E03' },
    q2: { x: 560, y: 160, etiqueta: 'cadena', acepta: 'T05' },
  },
  delta: {
    q0: { '"': 'q1' },
    q1: { C: 'q1', '"': 'q2' },
    q2: {},
  },
};

// -----------------------------------------------------------------------------
// AFD 4 — Operadores, delimitadores y comentarios (T06–T12) + errores E06
//   Los operadores que comparten prefijo (<, <=, =, ==, !, !=, /, //) se
//   resuelven por coincidencia más larga: el AFD avanza si puede.
// -----------------------------------------------------------------------------
const CLASES_OPERADOR = ['+-*', '/', '<>', '=', '!', '(', ')', ';', '&|', 'NL', OTRO];

export const AFD_OPERADOR = {
  id: 'operador',
  nombre: 'Operadores, delimitadores y comentarios',
  expresion: '[+\\-*/] | <=|>=|==|!=|<|> | = | ( | ) | ; | //[^\\n]*',
  alfabeto: [
    { clase: '+-*', etiqueta: '+ - *' },
    { clase: '/', etiqueta: '/' },
    { clase: '<>', etiqueta: '< >' },
    { clase: '=', etiqueta: '=' },
    { clase: '!', etiqueta: '!' },
    { clase: '(', etiqueta: '(' },
    { clase: ')', etiqueta: ')' },
    { clase: ';', etiqueta: ';' },
    { clase: '&|', etiqueta: '& |' },
    { clase: 'NL', etiqueta: 'fin de línea' },
  ],
  clasificar(c) {
    if (esFinDeLinea(c)) return 'NL';
    if (c === '+' || c === '-' || c === '*') return '+-*';
    if (c === '<' || c === '>') return '<>';
    if (c === '&' || c === '|') return '&|';
    if (['/', '=', '!', '(', ')', ';'].includes(c)) return c;
    return OTRO;
  },
  inicial: 'q0',
  estados: {
    q0: { x: 90, y: 250, etiqueta: 'inicio' },
    q1: { x: 330, y: 40, etiqueta: '+ - *', acepta: 'T06' },
    q2: { x: 330, y: 115, etiqueta: '/', acepta: 'T06' },
    q3: { x: 580, y: 115, etiqueta: 'comentario', acepta: 'T12' },
    q4: { x: 330, y: 190, etiqueta: '< >', acepta: 'T07' },
    q5: { x: 580, y: 265, etiqueta: 'relacional doble', acepta: 'T07' },
    q6: { x: 330, y: 265, etiqueta: '=', acepta: 'T08' },
    q7: { x: 330, y: 340, etiqueta: '!', error: 'E06' },
    q8: { x: 90, y: 480, etiqueta: '(', acepta: 'T09' },
    q9: { x: 220, y: 480, etiqueta: ')', acepta: 'T10' },
    q10: { x: 350, y: 480, etiqueta: ';', acepta: 'T11' },
    q11: { x: 480, y: 480, etiqueta: '& |', error: 'E06' },
  },
  delta: {
    q0: { '+-*': 'q1', '/': 'q2', '<>': 'q4', '=': 'q6', '!': 'q7', '(': 'q8', ')': 'q9', ';': 'q10', '&|': 'q11' },
    q1: {},
    q2: { '/': 'q3' },
    // El comentario consume todo hasta el fin de línea.
    q3: Object.fromEntries(CLASES_OPERADOR.filter((k) => k !== 'NL').map((k) => [k, 'q3'])),
    q4: { '=': 'q5' },
    q5: {},
    q6: { '=': 'q5' },
    q7: { '=': 'q5' },
    q8: {},
    q9: {},
    q10: {},
    // Absorbe '&&', '||' o '&|' completos para reportar un solo error E06.
    q11: { '&|': 'q11' },
  },
};

/** Los 4 AFD en el orden en que el selector los consulta. */
export const AUTOMATAS = [AFD_IDENTIFICADOR, AFD_NUMERO, AFD_CADENA, AFD_OPERADOR];

/** Busca un AFD por su id ('identificador', 'numero', 'cadena', 'operador'). */
export function obtenerAFD(id) {
  return AUTOMATAS.find((a) => a.id === id) ?? null;
}

/**
 * Aplica δ(estado, c). Devuelve la clase del carácter y el estado destino
 * (null si la transición no está definida).
 */
export function transicion(afd, estado, c) {
  const clase = afd.clasificar(c);
  const destino = afd.delta[estado]?.[clase] ?? null;
  return { clase, destino };
}

/**
 * Selector de autómata: el primer carácter del lexema decide qué AFD se activa
 * (análisis predictivo de un carácter). Devuelve null si ningún AFD lo acepta,
 * lo que produce el error E01.
 */
export function seleccionarAFD(c) {
  return AUTOMATAS.find((afd) => transicion(afd, afd.inicial, c).destino !== null) ?? null;
}

/**
 * Tabla de transiciones lista para mostrarse: filas = estados, columnas =
 * alfabeto, celdas = destino o '—'. La usan la vista de δ y la documentación.
 */
export function tablaDelta(afd) {
  // Si algún estado transita con la clase comodín (p. ej. el comentario),
  // se agrega la columna 'otro' para que la tabla muestre δ completa.
  const usaOtro = Object.values(afd.delta).some((salidas) => OTRO in salidas);
  const alfabeto = usaOtro ? [...afd.alfabeto, { clase: OTRO, etiqueta: 'otro' }] : afd.alfabeto;
  const filas = Object.keys(afd.estados).map((estado) => ({
    estado,
    ...afd.estados[estado],
    celdas: alfabeto.map((s) => afd.delta[estado]?.[s.clase] ?? null),
  }));
  return { columnas: alfabeto, filas };
}

/** Texto de una arista del diagrama; resume las que cubren casi todo el alfabeto. */
export function etiquetaArista(afd, arista) {
  if (!arista.clases.includes(OTRO)) return arista.etiquetas.join(', ');
  const faltan = afd.alfabeto.filter((s) => !arista.clases.includes(s.clase)).map((s) => s.etiqueta);
  return faltan.length ? `todo excepto ${faltan.join(', ')}` : 'cualquier carácter';
}

/**
 * Lista de aristas para dibujar el diagrama: agrupa en una sola flecha las
 * clases que van del mismo origen al mismo destino.
 */
export function aristas(afd) {
  const etiquetaDe = Object.fromEntries(afd.alfabeto.map((s) => [s.clase, s.etiqueta]));
  const mapa = new Map();
  for (const [origen, salidas] of Object.entries(afd.delta)) {
    for (const [clase, destino] of Object.entries(salidas)) {
      const clave = `${origen}->${destino}`;
      if (!mapa.has(clave)) mapa.set(clave, { origen, destino, clases: [], etiquetas: [] });
      const arista = mapa.get(clave);
      arista.clases.push(clase);
      arista.etiquetas.push(etiquetaDe[clase] ?? clase);
    }
  }
  return [...mapa.values()];
}
