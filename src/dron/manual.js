// =============================================================================
// manual.js — Control manual del dron (botones de la pestaña Dron)
// -----------------------------------------------------------------------------
// Cada botón produce un evento con la misma forma que los del intérprete
// (EventoEjecucion, contrato sección 4), con linea: null, así VistaDron lo
// pinta igual. A diferencia de un programa, aquí la acción SÍ cambia el estado:
//   DESCENDER(p)  baja p metros (tope: el fondo, 80 m)
//   ASCENDER()    sube p metros (tope: la superficie)
//   AVANZAR(p)    mueve el fondo        FLOTAR()  se mece
//   ESCANEAR(90)  barrido del sonar
// Batería: DESCENDER/ASCENDER/AVANZAR gastan 0.5 × p %, FLOTAR 0.5 %,
// ESCANEAR 1 %. Con 0 % la acción no se hace (evento de error).
// =============================================================================

import { TIPO_EJECUCION } from '../contrato.js';
import { ESCALA } from '../vistas/dron-calculos.js';

export const GASTO_BATERIA = Object.freeze({ porPotencia: 0.5, FLOTAR: 0.5, ESCANEAR: 1 });
const GRADOS_ESCANEO = 90;
const BATERIA_LLENA = 100;
const SIN_BATERIA = 'Batería agotada: usa «Detener» para recargar.';

const numero = (variables, nombre, defecto) => {
  const valor = variables?.[nombre]?.valor;
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : defecto;
};
const redondear = (x) => Math.round(x * 10) / 10;

/**
 * Evento de una acción manual a partir del estado que se ve en la escena.
 * @param {string} nombre      DESCENDER | ASCENDER | AVANZAR | FLOTAR | ESCANEAR
 * @param {number} potencia    valor del deslizador
 * @param {Object} variables   variables del último evento mostrado ({} = estado inicial)
 * @param {number} paso
 * @returns {import('../contrato.js').EventoEjecucion}
 */
export function accionManual(nombre, potencia, variables, paso) {
  const p = Math.max(0, Math.trunc(potencia) || 0);
  let profundidad = numero(variables, 'profundidad', 0);
  const bateria = numero(variables, 'bateria', BATERIA_LLENA);
  const mision = variables?.mision?.valor ?? 'Control manual';
  const estado = (prof, bat) => ({
    potencia: { tipo: 'ENTERO', valor: p },
    profundidad: { tipo: variables?.profundidad?.tipo ?? 'ENTERO', valor: prof },
    bateria: { tipo: 'REAL', valor: bat },
    mision: { tipo: 'CADENA', valor: mision },
  });
  const base = { paso, linea: null, condicion: null, salida: null };

  if (bateria <= 0) {
    return {
      ...base, tipo: TIPO_EJECUCION.ERROR, instruccion: nombre, accion: null,
      variables: estado(profundidad, 0), error: { linea: null, descripcion: SIN_BATERIA },
    };
  }

  let argumentos = [];
  let gasto = GASTO_BATERIA.porPotencia * p;
  switch (nombre) {
    case 'DESCENDER':
      argumentos = [p];
      profundidad = Math.min(ESCALA.profundidadMax, profundidad + p);
      break;
    case 'ASCENDER':
      profundidad = Math.max(0, profundidad - p);
      break;
    case 'AVANZAR':
      argumentos = [p];
      break;
    case 'FLOTAR':
      gasto = GASTO_BATERIA.FLOTAR;
      break;
    case 'ESCANEAR':
      argumentos = [GRADOS_ESCANEO];
      gasto = GASTO_BATERIA.ESCANEAR;
      break;
    default:
      throw new Error(`Acción desconocida: ${nombre}`);
  }

  return {
    ...base,
    tipo: TIPO_EJECUCION.INSTRUCCION,
    instruccion: `${nombre}(${argumentos.join(', ')})`,
    accion: { nombre, argumentos },
    variables: estado(profundidad, Math.max(0, redondear(bateria - gasto))),
    error: null,
  };
}
