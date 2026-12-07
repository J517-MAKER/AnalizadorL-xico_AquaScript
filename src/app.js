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
import { Interprete, compilar } from './sintactico/interprete.js';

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
  // Al terminar el léxico se agregan los errores sintácticos y semánticos
  // (solo existen si no hubo errores léxicos: ver compilar()).
  const extra = e.tipo === 'fin' ? erroresDeSintaxis() : [];
  const errores = extra.length ? [...e.errores, ...extra] : e.errores;
  vistas.errores.actualizar(errores);
  actualizarContadores(e.tokens, errores);
  if (e.afd) marcarAFD(e.afd);
  estado.textContent = `Paso ${e.paso}, línea ${e.posicion.linea}, columna ${e.posicion.columna}: ${describirEvento(e)}`;
  if (extra.length) {
    estado.textContent += `. El análisis sintáctico encontró ${extra.length === 1 ? '1 error' : `${extra.length} errores`} (pestaña «Errores»).`;
  } else if (e.tipo === 'fin' && e.errores.length === 0) {
    estado.textContent += '. Sintaxis y tipos correctos: el programa se puede ejecutar.';
  }
  if (analizador.terminado) {
    habilitarPasos(false);
    detenerReproduccion();
    vistas.editor.modoEdicion();
  }
}

/** Errores sintácticos y semánticos del código del editor (vacío si hay errores léxicos). */
function erroresDeSintaxis() {
  const r = compilar(vistas.editor.texto);
  return [...r.sintacticos, ...r.semanticos];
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
  // El intérprete ejecuta el código que había al empezar: cualquier edición
  // (a mano o con el deslizador) detiene el programa en curso, porque sus
  // líneas ya no corresponderían a lo que se ve. La siguiente ejecución usa el código nuevo.
  if (programaEnCurso()) detenerEjecucion();
  actualizarAvisoErrores();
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

// Fuente de ejecución: el intérprete (src/sintactico/interprete.js), con la
// interfaz acordada en el contrato: paso(), terminado, reiniciar(), esDemo.
const fuenteEjecucion = new Interprete();
const vistaDron = new VistaDron($('dron'));
let temporizadorDron = null;
// Marca propia de fin: tras 'fin_ejecucion' o 'error_ejecucion' el siguiente
// «Ejecutar» o «Paso» empieza de nuevo, aunque la fuente no marque terminado.
let ejecucionTerminada = false;

// ---- Línea en ejecución marcada en el editor --------------------------------
let ultimoEventoEjecucion = null;

/** Pone o quita la banda de la línea en ejecución según el último evento. */
function actualizarMarcaEditor() {
  const e = ultimoEventoEjecucion;
  if (!e || e.tipo === 'fin_ejecucion' || e.linea == null) {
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

/** Al empezar un programa: se compila el código actual del editor y la escena queda limpia. */
function prepararFuente() {
  fuenteEjecucion.cargar(vistas.editor.texto);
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
 * Aviso en la pestaña Dron si el código tiene errores léxicos, sintácticos o
 * semánticos: un programa así no se puede ejecutar.
 */
function actualizarAvisoErrores() {
  const n = compilar(vistas.editor.texto).errores.length;
  const aviso = $('dron-aviso-errores');
  aviso.hidden = n === 0;
  aviso.querySelector('strong').textContent = n === 1 ? '1 error' : `${n} errores`;
}

/** El deslizador refleja la «ENTERO potencia = N;» del código (o se desactiva). */
function sincronizarDeslizador() {
  const p = leerPotencia(vistas.editor.texto);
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
    actualizarMarcaEditor();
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
