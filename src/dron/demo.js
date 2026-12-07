// =============================================================================
// demo.js — Demostración de ejecución del programa de la Actividad 4.1
// -----------------------------------------------------------------------------
// ⚠ PROVISIONAL — QUITAR cuando exista el intérprete de Juan.
//
// El parser y el intérprete son trabajo de Juan (Actividad 5). Mientras no
// existan, «Ejecutar» reproduce esta demostración: los eventos de ejecución de
// ejemplos/programa_4_1.aqua, calculados con variables reales, con la forma del
// contrato (docs/contrato-json.md, sección 4). NO ejecuta el código del editor.
//
// Cómo quitarla:
//   1. Borrar este archivo y su prueba pruebas/demo.test.js.
//   2. En src/app.js, cambiar las DOS líneas marcadas «// QUITAR-DEMO» (el
//      import y la que crea la fuente) para usar el intérprete de Juan (misma
//      interfaz: paso(), terminado, reiniciar(), esDemo = false). Si solo se
//      borra este archivo, el import roto deja toda la página sin cargar.
//      Además, en prepararFuente() borrar la línea «QUITAR-DEMO» que le pasa la
//      potencia a la demo (el intérprete la lee del código).
//   3. Habilitar «Ejecutar» solo si el análisis léxico (y sintáctico) terminó
//      sin errores.
//   4. Marca de la línea en el editor: hoy solo se marca si el código del editor
//      es igual al de ARCHIVO_DEMO (mismoProgramaQueLaDemo). Cuando el intérprete
//      funcione con cualquier código, marcar SIEMPRE evento.linea y quitar esa
//      comparación de src/app.js (líneas «QUITAR-DEMO»).
// El aviso de demostración desaparece solo, porque depende de esDemo.
// =============================================================================

import { TIPO_EJECUCION } from '../contrato.js';
import { sinValorDePotencia } from './potencia-codigo.js';

/** Programa cuyas líneas recorre la demostración. */
export const ARCHIVO_DEMO = 'ejemplos/programa_4_1.aqua';

/**
 * ¿El código del editor es el programa de la demostración? Solo entonces las
 * líneas de los eventos corresponden a lo que se ve en el editor. Ignora el
 * tipo de fin de línea y los saltos de línea sobrantes al final.
 */
export function mismoProgramaQueLaDemo(textoEditor, textoDemo) {
  if (typeof textoEditor !== 'string' || typeof textoDemo !== 'string') return false;
  // El valor de «ENTERO potencia = N;» no cuenta: lo cambia el deslizador.
  const normalizar = (t) => sinValorDePotencia(t.replace(/\r\n/g, '\n').replace(/\n+$/, ''));
  return normalizar(textoDemo) !== '' && normalizar(textoEditor) === normalizar(textoDemo);
}

/** Recorre el programa 4.1 y produce sus eventos (sin numerar). */
function* programa41(potenciaInicial) {
  const vars = {};
  const evento = (tipo, linea, instruccion, extra = {}) => ({
    tipo, linea, instruccion,
    accion: null, condicion: null, salida: null, error: null,
    ...extra,
    variables: structuredClone(vars),
  });
  const declarar = (tipo, nombre, valor, texto, linea) => {
    vars[nombre] = { tipo, valor };
    return evento(TIPO_EJECUCION.INSTRUCCION, linea, `${tipo} ${nombre} = ${texto}`);
  };
  const accion = (linea, nombre, argumento, texto) =>
    evento(TIPO_EJECUCION.INSTRUCCION, linea, `${nombre}(${texto})`,
      { accion: { nombre, argumentos: argumento === undefined ? [] : [argumento] } });
  const condicion = (linea, palabra, texto, valor) =>
    evento(TIPO_EJECUCION.INSTRUCCION, linea, `${palabra} (${texto})`, { condicion: { texto, valor } });
  const mostrar = (linea, texto, salida) =>
    evento(TIPO_EJECUCION.SALIDA, linea, `MOSTRAR(${texto})`, { salida });
  const v = (nombre) => vars[nombre].valor;
  const asignar = (linea, nombre, valor, texto) => {
    vars[nombre].valor = valor;
    return evento(TIPO_EJECUCION.INSTRUCCION, linea, `${nombre} = ${texto}`);
  };

  yield declarar('ENTERO', 'potencia', potenciaInicial, String(potenciaInicial), 4);
  yield declarar('ENTERO', 'profundidad', 40, '40', 5);
  yield declarar('REAL', 'bateria', 92.5, '92.5', 6);
  yield declarar('CADENA', 'mision', 'Inspeccion arrecife', '"Inspeccion arrecife"', 7);

  yield mostrar(9, '"Mision: " + mision', 'Mision: ' + v('mision'));
  yield mostrar(10, '"Iniciando exploracion"', 'Iniciando exploracion');

  const bateriaSuficiente = v('bateria') > 25;
  yield condicion(12, 'SI', 'bateria > 25', bateriaSuficiente);
  if (bateriaSuficiente) {
    yield accion(13, 'DESCENDER', v('potencia'), 'potencia');
    yield asignar(14, 'profundidad', v('profundidad') + 5, 'profundidad + 5');
  } else {
    yield accion(16, 'FLOTAR', undefined, '');
    yield mostrar(17, '"Energia insuficiente"', 'Energia insuficiente');
  }

  for (;;) {
    const sigue = v('profundidad') < 60;
    yield condicion(20, 'MIENTRAS', 'profundidad < 60', sigue);
    if (!sigue) break;
    yield accion(21, 'ESCANEAR', 90, '90');
    yield accion(22, 'AVANZAR', v('potencia'), 'potencia');
    yield asignar(23, 'profundidad', v('profundidad') + 2, 'profundidad + 2');
  }

  yield asignar(26, 'bateria', v('bateria') - 12.5, 'bateria - 12.5');

  const regresar = v('bateria') <= 25;
  yield condicion(28, 'SI', 'bateria <= 25', regresar);
  if (regresar) {
    yield mostrar(29, '"Regresar a superficie"', 'Regresar a superficie');
    yield accion(30, 'ASCENDER', undefined, '');
  }

  yield evento(TIPO_EJECUCION.FIN, 33, 'FIN');
}

/** Fuente de ejecución de demostración: misma interfaz que tendrá el intérprete. */
export class DemoEjecucion {
  /** @param {{ potencia?: number }} opciones  potencia de la línea 4 (la del deslizador) */
  constructor({ potencia = 6 } = {}) {
    this.esDemo = true;
    this.potencia = potencia;
    this.reiniciar();
  }

  reiniciar() {
    this.generador = programa41(this.potencia);
    this.contador = 0;
    this.terminado = false;
  }

  /** @returns {import('../contrato.js').EventoEjecucion|null} */
  paso() {
    if (this.terminado) return null;
    const { value, done } = this.generador.next();
    if (done) { this.terminado = true; return null; }
    this.contador += 1;
    if (value.tipo === TIPO_EJECUCION.FIN) this.terminado = true;
    return { paso: this.contador, ...value };
  }
}
