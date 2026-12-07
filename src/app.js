// =============================================================================
// app.js — Conecta el motor léxico con las vistas en la página provisional
// -----------------------------------------------------------------------------
// Muestra cómo cualquier interfaz (incluida la de Carlos) usa el contrato:
//   1. Crear un Analizador con el texto del editor.
//   2. Pedirle eventos (por carácter, por token o todos).
//   3. Pasar cada evento a las vistas con actualizar(evento).
// =============================================================================

import { Analizador } from './lexico/escaner.js';
import { AUTOMATAS } from './lexico/afd.js';
import { VistaDiagrama } from './vistas/diagrama.js';
import { VistaTablaDelta } from './vistas/tabla-delta.js';
import { VistaTraza, describirEvento } from './vistas/traza.js';
import { VistaTokens, VistaErrores } from './vistas/resultados.js';
import { VistaCinta } from './vistas/cinta.js';
import { VistaEditor } from './vistas/editor.js';
import { VistaDron } from './vistas/dron.js';
import { accionManual } from './dron/manual.js';
import { leerPotencia, rangoPotencia } from './dron/potencia-codigo.js';
import { DemoEjecucion, ARCHIVO_DEMO, mismoProgramaQueLaDemo } from './dron/demo.js'; // QUITAR-DEMO: importar aquí el intérprete de Juan

const $ = (id) => document.getElementById(id);

const estado = $('estado');
const botones = {
  caracter: $('btn-caracter'),
  token: $('btn-token'),
  reproducir: $('btn-reproducir'),
  todo: $('btn-todo'),
  reiniciar: $('btn-reiniciar'),
};

const vistas = {
  editor: new VistaEditor($('editor'), {
    alCambiar: alCambiarCodigo,
    alBloqueado: () => {
      estado.textContent = 'El editor está bloqueado mientras se analiza. Usa «Reiniciar» para volver a escribir.';
    },
  }),
  diagrama: new VistaDiagrama($('diagrama')),
  delta: new VistaTablaDelta($('delta')),
  cinta: new VistaCinta($('cinta')),
  traza: new VistaTraza($('vista-traza')),
  tokens: new VistaTokens($('vista-tokens')),
  errores: new VistaErrores($('vista-errores'), (error) => vistas.editor.irA(error)),
};

let analizador = null;
let codigoCambio = true;
let temporizador = null;

// ---------------------------------------------------------------------------
// Ciclo del análisis
// ---------------------------------------------------------------------------

/** Crea un analizador nuevo si el código cambió o si ya había terminado. */
function preparar({ forzar = false } = {}) {
  if (!forzar && !codigoCambio && analizador && !analizador.terminado) return;
  detenerReproduccion();
  analizador = new Analizador(vistas.editor.texto);
  codigoCambio = false;
  vistas.traza.reiniciar();
  vistas.tokens.reiniciar();
  vistas.errores.reiniciar();
  vistas.cinta.fijarFuente(vistas.editor.texto);
  vistas.diagrama.limpiar();
  vistas.delta.limpiar();
  actualizarContadores([], []);
  habilitarPasos(true);
}

/** Envía una tanda de eventos a las vistas (la traza recibe todos; el resto, el último). */
function aplicar(eventos) {
  if (!eventos.length) return;
  vistas.traza.agregar(eventos);
  const e = eventos.at(-1);
  vistas.editor.modoAnalisis();
  vistas.editor.actualizar(e);
  vistas.diagrama.actualizar(e);
  vistas.delta.actualizar(e);
  vistas.cinta.actualizar(e);
  vistas.tokens.actualizar(e.tokens);
  vistas.errores.actualizar(e.errores);
  actualizarContadores(e.tokens, e.errores);
  if (e.afd) marcarAFD(e.afd);
  estado.textContent = `Paso ${e.paso}, línea ${e.posicion.linea}, columna ${e.posicion.columna}: ${describirEvento(e)}`;
  if (analizador.terminado) {
    habilitarPasos(false);
    detenerReproduccion();
    vistas.editor.modoEdicion();
  }
}

function pasoCaracter() {
  preparar();
  const e = analizador.pasoCaracter();
  if (e) aplicar([e]);
}

function pasoToken() {
  preparar();
  aplicar(analizador.pasoToken());
}

function analizarTodo() {
  preparar({ forzar: analizador?.terminado });
  aplicar(analizador.ejecutarTodo());
}

function reiniciar() {
  preparar({ forzar: true });
  vistas.editor.mostrarSinAnalizar(); // todo en gris: el análisis empieza de cero
  vistas.cinta.limpiar();
  estado.textContent = 'Listo para analizar.';
}

// ---------------------------------------------------------------------------
// Reproducción automática
// ---------------------------------------------------------------------------

/** Velocidad 1–10 → milisegundos por paso (≈800 ms a ≈40 ms). */
const intervalo = () => {
  const v = Number($('velocidad').value);
  return Math.round(1000 / (1 + (v * v) / 4));
};

function reproducir() {
  if (temporizador) return detenerReproduccion();
  preparar();
  botones.reproducir.textContent = 'Pausar';
  botones.reproducir.setAttribute('aria-pressed', 'true');
  const tic = () => {
    pasoCaracter();
    if (analizador.terminado) return detenerReproduccion();
    temporizador = setTimeout(tic, intervalo());
  };
  tic();
}

function detenerReproduccion() {
  clearTimeout(temporizador);
  temporizador = null;
  botones.reproducir.textContent = 'Reproducir';
  botones.reproducir.setAttribute('aria-pressed', 'false');
}

function habilitarPasos(activo) {
  botones.caracter.disabled = !activo;
  botones.token.disabled = !activo;
  botones.reproducir.disabled = !activo;
}

// ---------------------------------------------------------------------------
// Editor y contadores
// ---------------------------------------------------------------------------

/** El usuario editó el código (solo puede hacerlo fuera del análisis). */
function alCambiarCodigo() {
  codigoCambio = true;
  detenerReproduccion();
  habilitarPasos(true);
  // Los paneles eran del código anterior: sus líneas y columnas ya no sirven.
  vistas.tokens.reiniciar();
  vistas.errores.reiniciar();
  actualizarContadores([], []);
  estado.textContent = 'El código cambió: el siguiente paso empieza el análisis desde el principio.';
  // El programa empezó con la potencia que decía el código; si esta edición la
  // cambia (a mano o con el deslizador), se detiene y la siguiente ejecución usa
  // la nueva. Las demás ediciones no lo detienen.
  if (programaEnCurso() && leerPotencia(vistas.editor.texto) !== potenciaDelCodigo) detenerEjecucion();
  actualizarAvisoErrores();
  actualizarMarcaEditor(); // QUITAR-DEMO: si el código ya no es el de la demo, se deja de marcar la línea
  sincronizarDeslizador();
}

function actualizarContadores(tokens, errores) {
  $('n-tokens').textContent = tokens.length;
  $('n-errores').textContent = errores.length;
  $('n-errores').classList.toggle('hay', errores.length > 0);
}

// ---------------------------------------------------------------------------
// Selector de AFD y pestañas
// ---------------------------------------------------------------------------

const selector = $('afd-selector');
for (const afd of AUTOMATAS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.afd = afd.id;
  b.textContent = afd.nombre;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => {
    vistas.diagrama.mostrar(afd);
    vistas.delta.mostrar(afd);
    marcarAFD(afd.id);
  });
  selector.appendChild(b);
}

function marcarAFD(id) {
  for (const b of selector.children) b.setAttribute('aria-pressed', String(b.dataset.afd === id));
}

// Las pestañas se consultan al hacer clic (no al cargar), porque «Dron» se
// agrega y se quita después.
function seleccionarPestana(tab) {
  for (const t of document.querySelectorAll('[role="tab"]')) {
    const activa = t === tab;
    t.setAttribute('aria-selected', String(activa));
    $(t.getAttribute('aria-controls')).hidden = !activa;
  }
}

document.querySelector('[role="tablist"]').addEventListener('click', (ev) => {
  const tab = ev.target.closest('[role="tab"]');
  if (tab) seleccionarPestana(tab);
});

// ---------------------------------------------------------------------------
// Simulador del dron: pestaña oculta por defecto y ejecución por pasos
// ---------------------------------------------------------------------------

const INTERVALO_EJECUCION_MS = 900;

// Cuando exista el intérprete de Juan, crear aquí la fuente con él (misma
// interfaz: paso(), terminado, reiniciar(), esDemo = false) y cambiar el import.
const fuenteEjecucion = new DemoEjecucion(); // QUITAR-DEMO: usar aquí el intérprete de Juan
const vistaDron = new VistaDron($('dron'));
$('dron-aviso').hidden = !fuenteEjecucion.esDemo;
let temporizadorDron = null;
// Marca propia de fin: tras 'fin_ejecucion' o 'error_ejecucion' el siguiente
// «Ejecutar» o «Paso» empieza de nuevo, aunque la fuente no marque terminado.
let ejecucionTerminada = false;

// ---- Línea en ejecución marcada en el editor --------------------------------
// QUITAR-DEMO — PROVISIONAL: la demo solo recorre el programa de la Actividad
// 4.1, así que la línea se marca en el editor SOLO si su código es ese mismo; si
// se modifica, se deja de marcar y se muestra un aviso. Cuando el intérprete de
// Juan funcione con cualquier código, marcar SIEMPRE evento.linea: borrar
// textoDemo, codigoEsElDeLaDemo() y el aviso #dron-aviso-editor.
let textoDemo = null; // QUITAR-DEMO
let ultimoEventoEjecucion = null;

fetch(ARCHIVO_DEMO) // QUITAR-DEMO
  .then((r) => (r.ok ? r.text() : null))
  .then((texto) => { textoDemo = texto; actualizarMarcaEditor(); })
  .catch(() => {});

function codigoEsElDeLaDemo() { // QUITAR-DEMO
  return !fuenteEjecucion.esDemo || mismoProgramaQueLaDemo(vistas.editor.texto, textoDemo);
}

/** Pone o quita la banda de la línea en ejecución según el último evento. */
function actualizarMarcaEditor() {
  const coincide = codigoEsElDeLaDemo();
  $('dron-aviso-editor').hidden = coincide || textoDemo === null;
  const e = ultimoEventoEjecucion;
  if (!coincide || !e || e.tipo === 'fin_ejecucion') {
    vistas.editor.quitarMarcaEjecucion();
    return;
  }
  vistas.editor.marcarEjecucion(e.linea, { error: e.tipo === 'error_ejecucion' });
}

const botonesDron = {
  ejecutar: $('btn-dron-ejecutar'),
  paso: $('btn-dron-paso'),
  detener: $('btn-dron-detener'),
};

function mostrarPestanaDron() {
  $('pestana-dron').hidden = false;
  $('btn-agregar-dron').hidden = true;
  seleccionarPestana($('tab-dron'));
}

function ocultarPestanaDron() {
  pausarEjecucion();
  $('pestana-dron').hidden = true;
  $('btn-agregar-dron').hidden = false;
  seleccionarPestana($('tab-automata'));
}

/** Al empezar un programa: escena limpia (sin restos del control manual) y la demo toma la potencia del editor. */
function prepararFuente() {
  fuenteEjecucion.potencia = leerPotencia(vistas.editor.texto) ?? 6; // QUITAR-DEMO: el intérprete lee el código
  fuenteEjecucion.reiniciar();
  vistaDron.reiniciar();
}

/** Avanza una instrucción. Devuelve false si ya no hay más. */
function pasoEjecucion() {
  if (!ultimoEventoEjecucion) prepararFuente();
  const e = fuenteEjecucion.paso();
  if (!e) { ejecucionTerminada = true; pausarEjecucion(); actualizarControlesManuales(); return false; }
  vistaDron.actualizar(e);
  ultimoEventoEjecucion = e;
  variablesEscena = e.variables ?? variablesEscena;
  actualizarMarcaEditor();
  const fin = e.tipo === 'error_ejecucion' || e.tipo === 'fin_ejecucion';
  if (fin) { ejecucionTerminada = true; pausarEjecucion(); }
  actualizarControlesManuales();
  return !fin;
}

function marcarBotonEjecutar(corriendo) {
  botonesDron.ejecutar.textContent = corriendo ? '⏸ Pausar' : '▶ Ejecutar';
  botonesDron.ejecutar.setAttribute('aria-pressed', String(corriendo));
}

function reanudarEjecucion() {
  clearTimeout(temporizadorDron); // nunca dos temporizadores a la vez
  if (ejecucionTerminada || fuenteEjecucion.terminado) volverAlInicio();
  marcarBotonEjecutar(true);
  const tic = () => {
    temporizadorDron = null;
    if (pasoEjecucion()) temporizadorDron = setTimeout(tic, INTERVALO_EJECUCION_MS);
  };
  tic();
}

function pausarEjecucion() {
  clearTimeout(temporizadorDron);
  temporizadorDron = null;
  marcarBotonEjecutar(false);
}

function volverAlInicio() {
  fuenteEjecucion.reiniciar();
  vistaDron.reiniciar();
  ejecucionTerminada = false;
  ultimoEventoEjecucion = null;
  variablesEscena = {}; // «Detener» también recarga la batería del control manual
  actualizarMarcaEditor();
  actualizarControlesManuales();
}

function detenerEjecucion() {
  pausarEjecucion();
  volverAlInicio();
}

function ejecutarDesdeInicio() {
  mostrarPestanaDron();
  detenerEjecucion();
  reanudarEjecucion();
}

function alternarEjecucion() {
  if (temporizadorDron) pausarEjecucion();
  else reanudarEjecucion();
}

function pasoManualEjecucion() {
  pausarEjecucion();
  if (ejecucionTerminada || fuenteEjecucion.terminado) volverAlInicio();
  pasoEjecucion();
}

// ---------------------------------------------------------------------------
// Control manual del dron y deslizador de potencia
// ---------------------------------------------------------------------------

const deslizador = $('dron-potencia');
let variablesEscena = {}; // lo que muestra la escena: de ahí parte el control manual
let potenciaDelCodigo = null; // la «ENTERO potencia = N;» del código antes de la última edición
let pasoManual = 0;

/** Hay un programa empezado y sin terminar (corriendo o en pausa). */
function programaEnCurso() {
  return ultimoEventoEjecucion !== null && !ejecucionTerminada;
}

/** Botones manuales: desactivados con un programa en curso o sin batería. */
function actualizarControlesManuales() {
  const ocupado = programaEnCurso();
  const bateria = variablesEscena?.bateria?.valor;
  const sinBateria = typeof bateria === 'number' && bateria <= 0;
  for (const b of $('dron-manual-botones').querySelectorAll('button')) b.disabled = ocupado || sinBateria;
  const nota = $('dron-manual-nota');
  nota.textContent = ocupado
    ? 'Hay un programa en curso: usa «⏹ Detener» para manejar el dron a mano.'
    : sinBateria ? 'Batería agotada: usa «⏹ Detener» para recargar.' : '';
  nota.classList.toggle('dron-manual-nota-error', !ocupado && sinBateria);
}

function accionManualDron(nombre) {
  if (programaEnCurso()) return;
  pasoManual += 1;
  const e = accionManual(nombre, Number(deslizador.value), variablesEscena, pasoManual);
  vistaDron.actualizar(e);
  variablesEscena = e.variables;
  actualizarControlesManuales();
}

/**
 * Aviso en la pestaña Dron si el código tiene errores léxicos: un programa así
 * no se podría ejecutar (hoy se ve igual la demostración).
 */
function actualizarAvisoErrores() {
  const n = new Analizador(vistas.editor.texto).ejecutarTodo().at(-1)?.errores.length ?? 0;
  const aviso = $('dron-aviso-errores');
  aviso.hidden = n === 0;
  aviso.querySelector('strong').textContent = n === 1 ? '1 error léxico' : `${n} errores léxicos`;
}

/** El deslizador refleja la «ENTERO potencia = N;» del código (o se desactiva). */
function sincronizarDeslizador() {
  const p = leerPotencia(vistas.editor.texto);
  potenciaDelCodigo = p;
  deslizador.disabled = p === null;
  if (p !== null) deslizador.value = String(Math.min(10, Math.max(0, p)));
  $('dron-potencia-valor').textContent = p === null ? '—' : String(p);
  $('dron-potencia-nota').hidden = p !== null;
}

/**
 * Mover el deslizador reescribe la potencia en el código como una edición
 * (Ctrl+Z la deshace). alCambiarCodigo reinicia el análisis léxico y, si hay
 * un programa en curso, lo detiene.
 */
function alMoverDeslizador() {
  const rango = rangoPotencia(vistas.editor.texto);
  if (!rango) { sincronizarDeslizador(); return; }
  vistas.editor.reemplazarRango(rango.desde, rango.hasta, String(Number(deslizador.value)));
  vistas.editor.modoEdicion();
}

// ---------------------------------------------------------------------------
// Ejemplos
// ---------------------------------------------------------------------------

async function cargarEjemplo(nombre) {
  try {
    const respuesta = await fetch(`ejemplos/${nombre}`);
    if (!respuesta.ok) throw new Error(respuesta.statusText);
    vistas.editor.texto = (await respuesta.text()).replace(/\r\n/g, '\n');
    codigoCambio = true;
    reiniciar();
    vistas.editor.modoEdicion(); // un ejemplo recién cargado se ve coloreado
    actualizarMarcaEditor(); // QUITAR-DEMO: ¿el ejemplo cargado es el programa de la demo?
    sincronizarDeslizador();
    actualizarAvisoErrores();
  } catch {
    estado.textContent = `No se pudo cargar ejemplos/${nombre}. Abre el proyecto con un servidor local.`;
  }
}

// ---------------------------------------------------------------------------
// Eventos de la página
// ---------------------------------------------------------------------------

botones.caracter.addEventListener('click', pasoCaracter);
botones.token.addEventListener('click', pasoToken);
botones.reproducir.addEventListener('click', reproducir);
botones.todo.addEventListener('click', analizarTodo);
botones.reiniciar.addEventListener('click', reiniciar);
$('ejemplo').addEventListener('change', (ev) => cargarEjemplo(ev.target.value));
$('btn-ejecutar').addEventListener('click', ejecutarDesdeInicio);
// El foco va a lo que aparece: «+ Dron» lleva a la pestaña y «–» devuelve a
// «+ Dron» (si no, se quedaría en un botón oculto y el teclado perdería su lugar).
$('btn-agregar-dron').addEventListener('click', () => { mostrarPestanaDron(); $('tab-dron').focus(); });
$('btn-quitar-dron').addEventListener('click', () => { ocultarPestanaDron(); $('btn-agregar-dron').focus(); });
botonesDron.ejecutar.addEventListener('click', alternarEjecucion);
botonesDron.paso.addEventListener('click', pasoManualEjecucion);
botonesDron.detener.addEventListener('click', detenerEjecucion);
$('dron-manual-botones').addEventListener('click', (ev) => {
  const boton = ev.target.closest('button[data-accion]');
  if (boton && !boton.disabled) accionManualDron(boton.dataset.accion);
});
deslizador.addEventListener('input', alMoverDeslizador);

// Atajos: → paso por carácter, ↓ paso por token. Funcionan fuera de los campos
// de texto y también dentro del editor mientras está bloqueado por el análisis.
document.addEventListener('keydown', (ev) => {
  const campo = ev.target.closest('textarea, input, select');
  if (campo && !(campo.tagName === 'TEXTAREA' && campo.readOnly)) return;
  if (ev.key === 'ArrowRight' && !botones.caracter.disabled) { ev.preventDefault(); pasoCaracter(); }
  if (ev.key === 'ArrowDown' && !botones.token.disabled) { ev.preventDefault(); pasoToken(); }
});

$('aviso-servidor')?.remove();
vistas.diagrama.mostrar(AUTOMATAS[0]);
vistas.delta.mostrar(AUTOMATAS[0]);
marcarAFD(AUTOMATAS[0].id);
actualizarControlesManuales();
cargarEjemplo($('ejemplo').value);
