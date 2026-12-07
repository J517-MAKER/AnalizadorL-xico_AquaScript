// =============================================================================
// parser.js — Analizador sintáctico descendente recursivo de AquaScript
// -----------------------------------------------------------------------------
// Recibe los tokens del analizador léxico (sin comentarios) y construye el
// árbol sintáctico (AST). Cada función corresponde a una regla de la gramática
// de docs/gramatica.md:
//
//   programa     → INICIO sentencias FIN
//   sentencia    → declaracion | asignacion | accion | mostrar | si | mientras
//   declaracion  → tipo IDENT [ = expresion ] ;
//   asignacion   → IDENT = expresion ;
//   accion       → (DESCENDER|AVANZAR|ESCANEAR) ( expresion ) ;
//                | (ASCENDER|FLOTAR) ( ) ;
//   mostrar      → MOSTRAR ( expresion ) ;
//   si           → SI ( condicion ) ENTONCES sentencias [ SINO sentencias ] FIN_SI
//   mientras     → MIENTRAS ( condicion ) HACER sentencias FIN_MIENTRAS
//   condicion    → expresion OPREL expresion
//   expresion    → termino { (+|-) termino }
//   termino      → factor { (*|/) factor }
//   factor       → - factor | ( expresion ) | ENTERO | REAL | CADENA | IDENT
//
// Recuperación de errores (modo pánico): al encontrar un error se registra y
// se saltan tokens hasta un ';' o el inicio de otra instrucción, para reportar
// todos los errores de sintaxis en una sola pasada.
// =============================================================================

import { crearDiagnostico } from './diagnosticos.js';

const TIPOS_DATO = new Set(['ENTERO', 'REAL', 'CADENA']);
const ACCIONES_CON_ARGUMENTO = new Set(['DESCENDER', 'AVANZAR', 'ESCANEAR']);
const ACCIONES_SIN_ARGUMENTO = new Set(['ASCENDER', 'FLOTAR']);
/** Palabras que inician una sentencia: puntos seguros para recuperarse de un error. */
const INICIA_SENTENCIA = new Set([...TIPOS_DATO, ...ACCIONES_CON_ARGUMENTO, ...ACCIONES_SIN_ARGUMENTO, 'MOSTRAR', 'SI', 'MIENTRAS']);
/** Palabras que cierran un bloque. */
const CIERRA_BLOQUE = new Set(['SINO', 'FIN_SI', 'FIN_MIENTRAS', 'FIN']);

/** Excepción interna para salir de una regla y recuperarse en la sentencia. */
class ErrorDeSintaxis extends Error {
  constructor(diagnostico) {
    super(diagnostico.descripcion);
    this.diagnostico = diagnostico;
  }
}

/**
 * Analiza los tokens y devuelve el AST y los errores de sintaxis.
 * @param {object[]} tokens  Tokens sin descartados (analizar(fuente).tokensSintacticos)
 * @param {string} fuente    Código fuente, para guardar el texto de cada instrucción
 * @returns {{ programa: object|null, errores: object[] }}
 */
export function parsear(tokens, fuente = '') {
  return new Parser(tokens, fuente).programa();
}

class Parser {
  constructor(tokens, fuente) {
    this.tokens = tokens;
    this.i = 0;
    this.errores = [];
    this.fuente = fuente;
    // Índice donde empieza cada línea, para recortar el texto de las instrucciones.
    this.iniciosLinea = [0];
    for (let k = 0; k < fuente.length; k++) if (fuente[k] === '\n') this.iniciosLinea.push(k + 1);
  }

  // ---------------------------------------------------------------- utilidades

  get actual() {
    return this.tokens[this.i] ?? null;
  }

  get anterior() {
    return this.tokens[this.i - 1] ?? null;
  }

  es(codigo, lexema) {
    const t = this.actual;
    return t !== null && t.codigo === codigo && (lexema === undefined || t.lexema === lexema);
  }

  esReservada(palabra) {
    return this.es('T01', palabra);
  }

  /** Describe el token actual para los mensajes de error. */
  encontrado() {
    const t = this.actual;
    return t ? `«${t.lexema}»` : 'el fin del archivo';
  }

  /** Crea el diagnóstico en la posición del token actual (o al final del último). */
  diagnostico(codigo, mensaje, token = this.actual) {
    if (token) return crearDiagnostico(codigo, { linea: token.linea, columna: token.columna, lexema: token.lexema, mensaje });
    const ultimo = this.tokens.at(-1);
    const linea = ultimo?.linea ?? 1;
    const columna = ultimo ? ultimo.columna + ultimo.lexema.length : 1;
    return crearDiagnostico(codigo, { linea, columna, lexema: '', mensaje });
  }

  /** Lanza un error «se esperaba X». */
  esperaba(descripcion, codigo = 'S01') {
    throw new ErrorDeSintaxis(this.diagnostico(codigo, `se esperaba ${descripcion} y se encontró ${this.encontrado()}`));
  }

  /** Consume un token del tipo indicado o lanza un error. */
  consumir(codigo, lexema, descripcion, codigoError = 'S01') {
    if (this.es(codigo, lexema)) return this.tokens[this.i++];
    return this.esperaba(descripcion, codigoError);
  }

  consumirReservada(palabra, codigoError = 'S01') {
    return this.consumir('T01', palabra, palabra, codigoError);
  }

  /** El punto y coma faltante se reporta al final del token anterior (donde debía ir). */
  consumirPuntoYComa() {
    if (this.es('T11')) return this.tokens[this.i++];
    const previo = this.anterior;
    const d = previo
      ? crearDiagnostico('S02', {
          linea: previo.linea,
          columna: previo.columna + previo.lexema.length,
          lexema: previo.lexema,
          mensaje: `falta «;» después de «${previo.lexema}»`,
        })
      : this.diagnostico('S02', 'falta «;»');
    throw new ErrorDeSintaxis(d);
  }

  indice(token) {
    return this.iniciosLinea[token.linea - 1] + token.columna - 1;
  }

  /** Texto original desde el token `desde` hasta el token `hasta` (incluido). */
  texto(desde, hasta) {
    if (!this.fuente || !desde || !hasta) return '';
    return this.fuente.slice(this.indice(desde), this.indice(hasta) + hasta.lexema.length);
  }

  /** Salta tokens hasta un punto seguro (después de ';' o antes de una palabra de inicio/cierre). */
  sincronizar() {
    while (this.actual) {
      if (this.es('T11')) { this.i++; return; }
      if (this.actual.codigo === 'T01' && (INICIA_SENTENCIA.has(this.actual.lexema) || CIERRA_BLOQUE.has(this.actual.lexema))) return;
      this.i++;
    }
  }

  // ------------------------------------------------------------------- reglas

  programa() {
    let primero = this.actual;
    if (this.esReservada('INICIO')) {
      this.i++;
    } else {
      this.errores.push(this.diagnostico('S04', `el programa debe empezar con INICIO y empieza con ${this.encontrado()}`));
      primero = null;
    }
    const sentencias = this.sentencias(['FIN']);
    let lineaFin = this.anterior?.linea ?? 1;
    if (this.esReservada('FIN')) {
      lineaFin = this.actual.linea;
      this.i++;
      if (this.actual) this.errores.push(this.diagnostico('S04', `no puede haber nada después de FIN y se encontró ${this.encontrado()}`));
    } else {
      this.errores.push(this.diagnostico('S04', `el programa debe terminar con FIN y se encontró ${this.encontrado()}`));
    }
    return { programa: { tipo: 'Programa', sentencias, lineaInicio: primero?.linea ?? 1, lineaFin }, errores: this.errores };
  }

  /** Lee sentencias hasta encontrar una de las palabras de cierre (o el fin del archivo). */
  sentencias(cierres) {
    const lista = [];
    while (this.actual && !(this.actual.codigo === 'T01' && cierres.includes(this.actual.lexema))) {
      const inicio = this.i;
      try {
        lista.push(this.sentencia(cierres));
      } catch (e) {
        if (!(e instanceof ErrorDeSintaxis)) throw e;
        this.errores.push(e.diagnostico);
        this.sincronizar();
        if (this.i === inicio) this.i++; // siempre avanzar al menos un token
      }
    }
    return lista;
  }

  sentencia(cierres) {
    const t = this.actual;
    if (t.codigo === 'T01') {
      if (TIPOS_DATO.has(t.lexema)) return this.declaracion();
      if (ACCIONES_CON_ARGUMENTO.has(t.lexema) || ACCIONES_SIN_ARGUMENTO.has(t.lexema)) return this.accion();
      if (t.lexema === 'MOSTRAR') return this.mostrar();
      if (t.lexema === 'SI') return this.si(cierres);
      if (t.lexema === 'MIENTRAS') return this.mientras(cierres);
      if (CIERRA_BLOQUE.has(t.lexema)) this.esperaba(`una instrucción o ${cierres.filter((c) => c !== 'FIN').join(' / ') || 'FIN'}`);
    }
    if (t.codigo === 'T02') return this.asignacion();
    return this.esperaba('una instrucción (declaración, asignación, acción del dron, MOSTRAR, SI o MIENTRAS)');
  }

  declaracion() {
    const tipoTok = this.tokens[this.i++];
    const nombre = this.consumir('T02', undefined, `el nombre de la variable después de ${tipoTok.lexema}`);
    let valor = null;
    if (this.es('T08')) {
      this.i++;
      valor = this.expresion();
    }
    const fin = this.anterior;
    this.consumirPuntoYComa();
    return {
      tipo: 'Declaracion', tipoDato: tipoTok.lexema, nombre: nombre.lexema,
      valor, linea: tipoTok.linea, columna: nombre.columna, texto: this.texto(tipoTok, fin),
    };
  }

  asignacion() {
    const nombre = this.tokens[this.i++];
    this.consumir('T08', undefined, `«=» después de «${nombre.lexema}»`);
    const valor = this.expresion();
    const fin = this.anterior;
    this.consumirPuntoYComa();
    return { tipo: 'Asignacion', nombre: nombre.lexema, valor, linea: nombre.linea, columna: nombre.columna, texto: this.texto(nombre, fin) };
  }

  accion() {
    const accion = this.tokens[this.i++];
    this.consumir('T09', undefined, `«(» después de ${accion.lexema}`);
    let argumento = null;
    if (ACCIONES_CON_ARGUMENTO.has(accion.lexema)) {
      argumento = this.expresion();
    } else if (!this.es('T10')) {
      this.esperaba(`«)»: ${accion.lexema} no recibe argumentos`);
    }
    const cierre = this.consumir('T10', undefined, `«)» para cerrar ${accion.lexema}(`);
    this.consumirPuntoYComa();
    return { tipo: 'Accion', nombre: accion.lexema, argumento, linea: accion.linea, columna: accion.columna, texto: this.texto(accion, cierre) };
  }

  mostrar() {
    const palabra = this.tokens[this.i++];
    this.consumir('T09', undefined, '«(» después de MOSTRAR');
    const valor = this.expresion();
    const cierre = this.consumir('T10', undefined, '«)» para cerrar MOSTRAR(');
    this.consumirPuntoYComa();
    return { tipo: 'Mostrar', valor, linea: palabra.linea, columna: palabra.columna, texto: this.texto(palabra, cierre) };
  }

  /** Encabezado común de SI y MIENTRAS: PALABRA ( condicion ) */
  encabezado(palabra) {
    const inicio = this.tokens[this.i++];
    this.consumir('T09', undefined, `«(» después de ${palabra}: la condición va entre paréntesis`);
    const condicion = this.condicion();
    const cierre = this.consumir('T10', undefined, '«)» para cerrar la condición');
    return { inicio, condicion, texto: this.texto(inicio, cierre) };
  }

  si(cierresExternos) {
    const { inicio, condicion, texto } = this.encabezado('SI');
    this.consumirReservada('ENTONCES');
    // FIN también cierra, para que un FIN_SI olvidado se reporte una sola vez.
    const entonces = this.sentencias(['SINO', 'FIN_SI', ...cierresExternos]);
    let sino = null;
    if (this.esReservada('SINO')) {
      this.i++;
      sino = this.sentencias(['FIN_SI', ...cierresExternos]);
    }
    if (!this.esReservada('FIN_SI')) this.esperaba(`FIN_SI para cerrar el SI de la línea ${inicio.linea}`, 'S03');
    this.i++;
    return { tipo: 'Si', condicion, entonces, sino, linea: inicio.linea, columna: inicio.columna, texto };
  }

  mientras(cierresExternos) {
    const { inicio, condicion, texto } = this.encabezado('MIENTRAS');
    this.consumirReservada('HACER');
    const cuerpo = this.sentencias(['FIN_MIENTRAS', ...cierresExternos]);
    if (!this.esReservada('FIN_MIENTRAS')) this.esperaba(`FIN_MIENTRAS para cerrar el MIENTRAS de la línea ${inicio.linea}`, 'S03');
    this.i++;
    return { tipo: 'Mientras', condicion, cuerpo, linea: inicio.linea, columna: inicio.columna, texto };
  }

  condicion() {
    const primero = this.actual;
    const izquierda = this.expresion();
    if (!this.es('T07')) this.esperaba('un operador relacional (<, >, <=, >=, ==, !=)');
    const operador = this.tokens[this.i++];
    const derecha = this.expresion();
    return {
      tipo: 'Condicion', operador: operador.lexema, izquierda, derecha,
      linea: operador.linea, columna: operador.columna, texto: this.texto(primero, this.anterior),
    };
  }

  expresion() {
    let nodo = this.termino();
    while (this.es('T06', '+') || this.es('T06', '-')) {
      const op = this.tokens[this.i++];
      nodo = { tipo: 'Binaria', operador: op.lexema, izquierda: nodo, derecha: this.termino(), linea: op.linea, columna: op.columna };
    }
    return nodo;
  }

  termino() {
    let nodo = this.factor();
    while (this.es('T06', '*') || this.es('T06', '/')) {
      const op = this.tokens[this.i++];
      nodo = { tipo: 'Binaria', operador: op.lexema, izquierda: nodo, derecha: this.factor(), linea: op.linea, columna: op.columna };
    }
    return nodo;
  }

  factor() {
    const t = this.actual;
    if (!t) return this.esperaba('una expresión (número, cadena, variable o paréntesis)');
    if (this.es('T06', '-')) {
      this.i++;
      return { tipo: 'Negacion', expresion: this.factor(), linea: t.linea, columna: t.columna };
    }
    if (this.es('T09')) {
      this.i++;
      const dentro = this.expresion();
      this.consumir('T10', undefined, '«)» para cerrar el paréntesis');
      return dentro;
    }
    this.i++;
    switch (t.codigo) {
      case 'T03': return { tipo: 'Literal', tipoDato: 'ENTERO', valor: Number.parseInt(t.lexema, 10), linea: t.linea, columna: t.columna };
      case 'T04': return { tipo: 'Literal', tipoDato: 'REAL', valor: Number.parseFloat(t.lexema), linea: t.linea, columna: t.columna };
      case 'T05': return { tipo: 'Literal', tipoDato: 'CADENA', valor: t.lexema.slice(1, -1), linea: t.linea, columna: t.columna };
      case 'T02': return { tipo: 'Variable', nombre: t.lexema, linea: t.linea, columna: t.columna };
      default:
        this.i--;
        return this.esperaba('una expresión (número, cadena, variable o paréntesis)');
    }
  }
}
