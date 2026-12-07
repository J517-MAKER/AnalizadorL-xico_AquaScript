// =============================================================================
// interprete.js — Compila y ejecuta programas AquaScript paso a paso
// -----------------------------------------------------------------------------
//   compilar(fuente)  léxico → sintáctico → semántico; reúne todos los errores
//   Interprete        fuente de ejecución para el simulador del dron, con la
//                     interfaz acordada (docs/contrato-json.md, sección 4):
//                     paso(), terminado, reiniciar(), esDemo = false
//
// Emite un evento por declaración, asignación, acción del dron, condición
// evaluada de SI/MIENTRAS y MOSTRAR, y un 'fin_ejecucion' al final. Las
// acciones del dron NO cambian variables: son órdenes con efecto visual
// (contrato, sección 5.1). Un error de ejecución detiene el programa.
// =============================================================================

import { analizar } from '../lexico/escaner.js';
import { parsear } from './parser.js';
import { verificar } from './semantico.js';
import { crearDiagnostico } from './diagnosticos.js';
import { TIPO_EJECUCION } from '../contrato.js';

/** Límite de instrucciones por ejecución (protege contra ciclos infinitos). */
export const MAXIMO_PASOS = 5000;
/** Rango válido del argumento de cada acción del dron. */
export const RANGOS_ACCION = Object.freeze({
  DESCENDER: { min: 0, max: 10, unidad: 'potencia' },
  AVANZAR: { min: 0, max: 10, unidad: 'potencia' },
  ESCANEAR: { min: 0, max: 360, unidad: 'grados' },
});

const ordenar = (a, b) => a.linea - b.linea || a.columna - b.columna;

/**
 * Analiza un programa completo. Si hay errores léxicos no se intenta el análisis
 * sintáctico (daría errores en cascada); si hay errores de sintaxis, tampoco el
 * semántico.
 */
export function compilar(fuente) {
  const lexico = analizar(fuente);
  const resultado = {
    tokens: lexico.tokens,
    programa: null,
    lexicos: lexico.errores,
    sintacticos: [],
    semanticos: [],
    errores: [],
  };
  if (resultado.lexicos.length === 0) {
    const { programa, errores } = parsear(lexico.tokensSintacticos, fuente);
    resultado.programa = programa;
    resultado.sintacticos = errores;
    if (errores.length === 0) resultado.semanticos = verificar(programa);
  }
  resultado.errores = [...resultado.lexicos, ...resultado.sintacticos, ...resultado.semanticos].sort(ordenar);
  return resultado;
}

// ----------------------------------------------------------------- valores

/** Redondeo para que 0.1 + 0.2 no muestre 0.30000000000000004. */
const redondear = (x) => Math.round(x * 1e10) / 1e10;

/** Texto de un valor para MOSTRAR y concatenaciones: los REAL enteros llevan «.0». */
export function formatear({ tipo, valor }) {
  if (tipo === 'REAL') return Number.isInteger(valor) ? `${valor}.0` : String(valor);
  return String(valor);
}

const VALOR_INICIAL = { ENTERO: 0, REAL: 0, CADENA: '' };

class ErrorEjecucion extends Error {
  constructor(codigo, nodo, mensaje, lexema = '') {
    super(mensaje);
    this.diagnostico = crearDiagnostico(codigo, { linea: nodo.linea, columna: nodo.columna ?? 1, lexema, mensaje });
    this.linea = nodo.linea;
  }
}

// ----------------------------------------------------------------- ejecución

/** Generador de eventos de ejecución (sin numerar) para un AST ya verificado. */
function* ejecutar(programa) {
  const variables = new Map(); // nombre -> { tipo, valor }
  let pasos = 0;

  const instantanea = () => Object.fromEntries([...variables].map(([n, v]) => [n, { tipo: v.tipo, valor: v.valor }]));
  const evento = (tipo, linea, instruccion, extra = {}) => ({
    tipo, linea, instruccion,
    accion: null, condicion: null, salida: null, error: null,
    ...extra,
    variables: instantanea(),
  });

  function evaluar(e) {
    switch (e.tipo) {
      case 'Literal':
        return { tipo: e.tipoDato, valor: e.valor };
      case 'Variable': {
        const v = variables.get(e.nombre);
        if (!v) throw new ErrorEjecucion('X04', e, `la variable «${e.nombre}» no tiene valor: su declaración no se ejecutó`, e.nombre);
        return { tipo: v.tipo, valor: v.valor };
      }
      case 'Negacion': {
        const v = evaluar(e.expresion);
        return { tipo: v.tipo, valor: -v.valor };
      }
      case 'Binaria': {
        const a = evaluar(e.izquierda);
        const b = evaluar(e.derecha);
        if (e.operador === '+' && (a.tipo === 'CADENA' || b.tipo === 'CADENA')) {
          return { tipo: 'CADENA', valor: formatear(a) + formatear(b) };
        }
        const tipo = e.operador === '/' || a.tipo === 'REAL' || b.tipo === 'REAL' ? 'REAL' : 'ENTERO';
        let valor;
        switch (e.operador) {
          case '+': valor = a.valor + b.valor; break;
          case '-': valor = a.valor - b.valor; break;
          case '*': valor = a.valor * b.valor; break;
          case '/':
            if (b.valor === 0) throw new ErrorEjecucion('X01', e, 'división entre cero', '/');
            valor = a.valor / b.valor;
            break;
          default: valor = NaN;
        }
        return { tipo, valor: tipo === 'REAL' ? redondear(valor) : valor };
      }
      default:
        return { tipo: 'ENTERO', valor: 0 };
    }
  }

  function comparar(c) {
    const a = evaluar(c.izquierda).valor;
    const b = evaluar(c.derecha).valor;
    switch (c.operador) {
      case '<': return a < b;
      case '>': return a > b;
      case '<=': return a <= b;
      case '>=': return a >= b;
      case '==': return a === b;
      case '!=': return a !== b;
      default: return false;
    }
  }

  function contarPaso(nodo) {
    pasos += 1;
    if (pasos > MAXIMO_PASOS) {
      throw new ErrorEjecucion('X03', nodo, `se ejecutaron más de ${MAXIMO_PASOS} instrucciones; el programa parece no terminar`);
    }
  }

  function* bloque(sentencias) {
    for (const s of sentencias) yield* sentencia(s);
  }

  function* sentencia(s) {
    contarPaso(s);
    switch (s.tipo) {
      case 'Declaracion': {
        const v = s.valor ? evaluar(s.valor) : { valor: VALOR_INICIAL[s.tipoDato] };
        // Una declaración dentro de un MIENTRAS se vuelve a ejecutar en cada vuelta: reinicia el valor.
        variables.set(s.nombre, { tipo: s.tipoDato, valor: v.valor });
        yield evento(TIPO_EJECUCION.INSTRUCCION, s.linea, s.texto);
        break;
      }
      case 'Asignacion': {
        const v = evaluar(s.valor);
        variables.get(s.nombre).valor = v.valor;
        yield evento(TIPO_EJECUCION.INSTRUCCION, s.linea, s.texto);
        break;
      }
      case 'Accion': {
        const argumentos = [];
        if (s.argumento) {
          const { valor } = evaluar(s.argumento);
          const rango = RANGOS_ACCION[s.nombre];
          if (valor < rango.min || valor > rango.max) {
            throw new ErrorEjecucion('X02', s,
              `${s.nombre} recibió ${valor}; la ${rango.unidad} debe estar entre ${rango.min} y ${rango.max}`, s.nombre);
          }
          argumentos.push(valor);
        }
        yield evento(TIPO_EJECUCION.INSTRUCCION, s.linea, s.texto, { accion: { nombre: s.nombre, argumentos } });
        break;
      }
      case 'Mostrar': {
        const salida = formatear(evaluar(s.valor));
        yield evento(TIPO_EJECUCION.SALIDA, s.linea, s.texto, { salida });
        break;
      }
      case 'Si': {
        const valor = comparar(s.condicion);
        yield evento(TIPO_EJECUCION.INSTRUCCION, s.linea, s.texto, { condicion: { texto: s.condicion.texto, valor } });
        if (valor) yield* bloque(s.entonces);
        else if (s.sino) yield* bloque(s.sino);
        break;
      }
      case 'Mientras': {
        for (;;) {
          const valor = comparar(s.condicion);
          yield evento(TIPO_EJECUCION.INSTRUCCION, s.linea, s.texto, { condicion: { texto: s.condicion.texto, valor } });
          if (!valor) break;
          yield* bloque(s.cuerpo);
          contarPaso(s);
        }
        break;
      }
      default:
        break;
    }
  }

  try {
    yield* bloque(programa.sentencias);
    yield evento(TIPO_EJECUCION.FIN, programa.lineaFin, 'FIN');
  } catch (e) {
    if (!(e instanceof ErrorEjecucion)) throw e;
    yield evento(TIPO_EJECUCION.ERROR, e.linea, e.diagnostico.mensaje, {
      error: { linea: e.linea, descripcion: e.diagnostico.mensaje, codigo: e.diagnostico.codigo, sugerencia: e.diagnostico.sugerencia },
    });
  }
}

/** Un solo evento de error cuando el programa no compila. */
function* noCompila(errores) {
  const primero = errores[0];
  const total = errores.length === 1 ? 'un error' : `${errores.length} errores`;
  const descripcion = `no se puede ejecutar: el código tiene ${total}. El primero: ${primero.codigo} ${primero.tipo}, ${primero.descripcion.replace(/^Línea \d+, columna \d+: /, '')}`;
  yield {
    tipo: TIPO_EJECUCION.ERROR, linea: primero.linea, instruccion: descripcion,
    accion: null, condicion: null, salida: null,
    error: { linea: primero.linea, descripcion, codigo: primero.codigo, sugerencia: 'Pulsa «Analizar todo» y revisa la pestaña «Errores».' },
    variables: {},
  };
}

/**
 * Fuente de ejecución para el simulador. Uso:
 *   const interprete = new Interprete();
 *   interprete.cargar(textoDelEditor);   // compila
 *   let e; while ((e = interprete.paso())) vistaDron.actualizar(e);
 */
export class Interprete {
  constructor(fuente = '') {
    this.esDemo = false;
    this.cargar(fuente);
  }

  /** Compila un código nuevo y vuelve al inicio. */
  cargar(fuente) {
    this.fuente = fuente;
    this.compilacion = compilar(fuente);
    this.reiniciar();
    return this;
  }

  get errores() {
    return this.compilacion.errores;
  }

  reiniciar() {
    const { errores, programa } = this.compilacion;
    this.generador = errores.length ? noCompila(errores) : ejecutar(programa);
    this.contador = 0;
    this.terminado = false;
  }

  /** @returns {import('../contrato.js').EventoEjecucion|null} */
  paso() {
    if (this.terminado) return null;
    const { value, done } = this.generador.next();
    if (done) { this.terminado = true; return null; }
    this.contador += 1;
    if (value.tipo === TIPO_EJECUCION.FIN || value.tipo === TIPO_EJECUCION.ERROR) this.terminado = true;
    return { paso: this.contador, ...value };
  }

  /** Ejecuta todo de golpe (pruebas y consola). */
  ejecutarTodo() {
    const eventos = [];
    let e;
    while ((e = this.paso())) eventos.push(e);
    return eventos;
  }
}
