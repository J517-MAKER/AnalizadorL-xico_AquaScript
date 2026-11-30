// =============================================================================
// escaner.js — Motor del analizador léxico (ejecución paso a paso)
// -----------------------------------------------------------------------------
// `escanear(fuente)` es un generador: cada `yield` es UN paso del análisis y
// entrega un evento con la forma descrita en src/contrato.js. El front-end
// avanza el generador con los botones (Siguiente Paso, Ejecutar Todo...).
//
// Algoritmo (Fase 1, Parte B, adaptado a los AFD de afd.js):
//   1. Ignorar espacios y saltos de línea (contando líneas y columnas).
//   2. Elegir el AFD según el primer carácter; si ninguno lo acepta -> E01.
//   3. Avanzar por δ mientras haya transición (coincidencia más larga).
//   4. Sin transición: si el estado acepta -> token; si no -> su error.
//      Tras un error se continúa (modo pánico), para reportar todos en una pasada.
// =============================================================================

import { seleccionarAFD, transicion } from './afd.js';
import { esEspacio, esSaltoLinea } from './clases.js';
import { crearToken, crearError } from './tokens.js';
import { TIPO_EVENTO } from '../contrato.js';

/**
 * Generador del análisis léxico.
 * @param {string} fuente Código fuente AquaScript.
 * @yields {import('../contrato.js').EventoLexico}
 */
export function* escanear(fuente) {
  const tokens = [];
  const errores = [];
  let pos = 0;
  let linea = 1;
  let columna = 1;
  let paso = 0;

  // Mueve el apuntador un carácter, actualizando línea y columna.
  const avanzar = () => {
    if (esSaltoLinea(fuente[pos])) {
      linea += 1;
      columna = 1;
    } else {
      columna += 1;
    }
    pos += 1;
  };

  // Construye el evento con una copia de las listas, para que cada paso de la
  // traza conserve el estado de ese momento.
  const evento = (datos, posicion) => ({
    paso: ++paso,
    posicion,
    caracter: null,
    clase: null,
    afd: null,
    estadoAnterior: null,
    estadoActual: null,
    lexemaParcial: '',
    token: null,
    error: null,
    ...datos,
    tokens: tokens.slice(),
    errores: errores.slice(),
  });

  const posicionActual = () => ({ indice: pos, linea, columna });

  yield evento({ tipo: TIPO_EVENTO.INICIO }, posicionActual());

  while (pos < fuente.length) {
    const c = fuente[pos];

    // 1. Espacios, tabuladores, \r y saltos de línea: no generan token.
    if (esEspacio(c) || esSaltoLinea(c)) {
      const posicion = posicionActual();
      avanzar();
      yield evento({ tipo: TIPO_EVENTO.ESPACIO, caracter: c }, posicion);
      continue;
    }

    // 2. Selector de autómata según el primer carácter.
    const afd = seleccionarAFD(c);
    if (!afd) {
      const posicion = posicionActual();
      const error = crearError('E01', c, linea, columna);
      errores.push(error);
      avanzar(); // modo pánico: se descarta un solo carácter
      yield evento({ tipo: TIPO_EVENTO.ERROR, caracter: c, error }, posicion);
      continue;
    }

    // 3. Recorrer el AFD mientras exista transición.
    const inicio = posicionActual();
    let estado = afd.inicial;
    for (;;) {
      const ch = fuente[pos]; // undefined = fin de archivo
      const { clase, destino } = transicion(afd, estado, ch);

      if (destino !== null) {
        const posicion = posicionActual();
        const anterior = estado;
        estado = destino;
        avanzar();
        yield evento(
          {
            tipo: TIPO_EVENTO.TRANSICION,
            caracter: ch,
            clase,
            afd: afd.id,
            estadoAnterior: anterior,
            estadoActual: estado,
            lexemaParcial: fuente.slice(inicio.indice, pos),
          },
          posicion,
        );
        continue;
      }

      // 4. Sin transición: el lexema termina aquí. Se decide token o error.
      //    `caracter` es el carácter de anticipación que NO se consumió.
      const lexema = fuente.slice(inicio.indice, pos);
      const info = afd.estados[estado];
      const comun = {
        caracter: ch ?? null,
        clase,
        afd: afd.id,
        estadoAnterior: estado,
        estadoActual: estado,
        lexemaParcial: lexema,
      };

      if (info.acepta) {
        const codigo = afd.postproceso ? afd.postproceso(info.acepta, lexema) : info.acepta;
        const token = crearToken(codigo, lexema, inicio.linea, inicio.columna);
        tokens.push(token);
        yield evento({ tipo: TIPO_EVENTO.TOKEN, ...comun, token }, posicionActual());
      } else {
        const error = crearError(info.error, lexema, inicio.linea, inicio.columna);
        errores.push(error);
        yield evento({ tipo: TIPO_EVENTO.ERROR, ...comun, error }, posicionActual());
      }
      break;
    }
  }

  yield evento({ tipo: TIPO_EVENTO.FIN }, posicionActual());
}

/**
 * Ejecuta el análisis completo de una sola vez.
 * @param {string} fuente
 * @returns {{ tokens: object[], errores: object[], tokensSintacticos: object[] }}
 *   `tokensSintacticos` excluye los descartados (comentarios): es lo que recibe el parser.
 */
export function analizar(fuente) {
  let ultimo = null;
  for (const e of escanear(fuente)) ultimo = e;
  return {
    tokens: ultimo.tokens,
    errores: ultimo.errores,
    tokensSintacticos: ultimo.tokens.filter((t) => !t.descartado),
  };
}

/**
 * Controlador para la interfaz: permite avanzar por carácter, por token o
 * todo de golpe, y guarda la traza completa de eventos.
 */
export class Analizador {
  constructor(fuente = '') {
    this.reiniciar(fuente);
  }

  /** Vuelve al inicio, opcionalmente con un nuevo código fuente. */
  reiniciar(fuente = this.fuente) {
    this.fuente = fuente;
    this.generador = escanear(fuente);
    this.traza = [];
    this.ultimo = null;
    this.terminado = false;
    return this;
  }

  /** Avanza un evento (un carácter / una decisión). Devuelve el evento o null si ya terminó. */
  pasoCaracter() {
    if (this.terminado) return null;
    const { value, done } = this.generador.next();
    if (done) {
      this.terminado = true;
      return null;
    }
    this.traza.push(value);
    this.ultimo = value;
    if (value.tipo === TIPO_EVENTO.FIN) this.terminado = true;
    return value;
  }

  /** Avanza hasta producir el siguiente token, error o el fin. Devuelve los eventos recorridos. */
  pasoToken() {
    const recorridos = [];
    let e;
    while ((e = this.pasoCaracter())) {
      recorridos.push(e);
      if (e.tipo === TIPO_EVENTO.TOKEN || e.tipo === TIPO_EVENTO.ERROR || e.tipo === TIPO_EVENTO.FIN) break;
    }
    return recorridos;
  }

  /** Ejecuta todo lo que falte. Devuelve los eventos recorridos. */
  ejecutarTodo() {
    const recorridos = [];
    let e;
    while ((e = this.pasoCaracter())) recorridos.push(e);
    return recorridos;
  }
}
