// =============================================================================
// dron-calculos.js — Cálculos de la escena del dron (sin navegador)
// -----------------------------------------------------------------------------
// Traduce las variables del programa y las acciones del dron a números y textos
// que la escena (VistaDron) solo tiene que pintar. Reglas (contrato, 5.1):
//   - las barras muestran VARIABLES del programa: bateria, profundidad,
//     potencia, mision; si no existen, se muestra «—»;
//   - la altura del dron sigue a la variable profundidad (escala 0–80 m);
//   - los límites solo cambian el color: batería ≤ 25 % → rojo ('alerta');
//     profundidad ≥ 60 m → ámbar ('aviso'), porque no es un error.
// =============================================================================

/** Coordenadas del dibujo (viewBox de la escena). */
export const VISTA = Object.freeze({ ancho: 640, alto: 400, superficieY: 40, fondoY: 360 });

/** Escala y límites indicativos. */
export const ESCALA = Object.freeze({ profundidadMax: 80, limiteProfundidad: 60, limiteBateria: 25 });

const SIN_DATO = '—';
const esNumero = (x) => typeof x === 'number' && Number.isFinite(x);
const acotar = (x, min, max) => Math.min(max, Math.max(min, x));
const valorDe = (variables, nombre) => variables?.[nombre]?.valor;

/** Profundidad en metros → coordenada Y del dron en la escena. */
export function profundidadAY(metros) {
  const { superficieY, fondoY } = VISTA;
  if (!esNumero(metros)) return superficieY;
  return superficieY + (acotar(metros, 0, ESCALA.profundidadMax) / ESCALA.profundidadMax) * (fondoY - superficieY);
}

/** Qué tan oscura se ve el agua (0 = superficie, 1 = fondo de la escala). */
export function oscuridadAgua(metros) {
  return esNumero(metros) ? acotar(metros / ESCALA.profundidadMax, 0, 1) : 0;
}

/** Datos del panel (barras y textos) a partir de las variables del programa. */
export function datosPanel(variables) {
  const bateria = valorDe(variables, 'bateria');
  const profundidad = valorDe(variables, 'profundidad');
  const potencia = valorDe(variables, 'potencia');
  const mision = valorDe(variables, 'mision');
  const sinDato = { texto: SIN_DATO, porcentaje: 0, estado: 'sin-dato' };
  return {
    bateria: esNumero(bateria)
      ? { texto: `${bateria} %`, porcentaje: acotar(bateria, 0, 100), estado: bateria > ESCALA.limiteBateria ? 'bien' : 'alerta' }
      : sinDato,
    profundidad: esNumero(profundidad)
      ? {
          texto: `${profundidad} m`,
          porcentaje: acotar((profundidad / ESCALA.profundidadMax) * 100, 0, 100),
          estado: profundidad < ESCALA.limiteProfundidad ? 'normal' : 'aviso',
        }
      : { ...sinDato },
    potencia: { texto: potencia === undefined ? SIN_DATO : String(potencia) },
    mision: { texto: mision === undefined ? SIN_DATO : String(mision) },
  };
}

/** Ángulo del barrido del sonar, acotado a 0–360. */
export function anguloSonar(grados) {
  return esNumero(grados) ? acotar(grados, 0, 360) : 0;
}

/** Intensidad visual (0–1) de una acción según su argumento (potencia). */
export function intensidadAccion(nombre, argumentos = []) {
  const [arg] = argumentos;
  switch (nombre) {
    case 'DESCENDER':
    case 'AVANZAR':
      return esNumero(arg) ? acotar(arg / 10, 0, 1) : 0;
    case 'ESCANEAR':
      return anguloSonar(arg) / 360;
    default: // ASCENDER, FLOTAR
      return 0.5;
  }
}

/** Texto de la línea «instrucción en curso». */
export function textoInstruccion(evento) {
  switch (evento.tipo) {
    case 'fin_ejecucion':
      return 'Programa terminado';
    case 'error_ejecucion': {
      const linea = evento.error?.linea ?? evento.linea;
      return `${linea == null ? 'Manual' : `Línea ${linea}`}: ${evento.error?.descripcion ?? 'error de ejecución'}`;
    }
    default: {
      // linea null = acción del control manual (botones de la pestaña Dron)
      const resultado = evento.condicion ? ` → ${evento.condicion.valor ? 'verdadero' : 'falso'}` : '';
      return `${evento.linea == null ? 'Manual' : `Línea ${evento.linea}`}: ${evento.instruccion}${resultado}`;
    }
  }
}
