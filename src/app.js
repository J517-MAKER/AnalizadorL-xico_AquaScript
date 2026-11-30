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

const $ = (id) => document.getElementById(id);

const codigo = $('codigo');
const medianil = $('medianil');
const estado = $('estado');
const botones = {
  caracter: $('btn-caracter'),
  token: $('btn-token'),
  reproducir: $('btn-reproducir'),
  todo: $('btn-todo'),
  reiniciar: $('btn-reiniciar'),
};

const vistas = {
  diagrama: new VistaDiagrama($('diagrama')),
  delta: new VistaTablaDelta($('delta')),
  cinta: new VistaCinta($('cinta')),
  traza: new VistaTraza($('vista-traza')),
  tokens: new VistaTokens($('vista-tokens')),
  errores: new VistaErrores($('vista-errores'), irALinea),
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
  analizador = new Analizador(codigo.value);
  codigoCambio = false;
  vistas.traza.reiniciar();
  vistas.tokens.reiniciar();
  vistas.errores.reiniciar();
  vistas.cinta.fijarFuente(codigo.value);
  vistas.diagrama.limpiar();
  vistas.delta.limpiar();
  actualizarContadores([], []);
  pintarMedianil([]);
  habilitarPasos(true);
}

/** Envía una tanda de eventos a las vistas (la traza recibe todos; el resto, el último). */
function aplicar(eventos) {
  if (!eventos.length) return;
  vistas.traza.agregar(eventos);
  const e = eventos.at(-1);
  vistas.diagrama.actualizar(e);
  vistas.delta.actualizar(e);
  vistas.cinta.actualizar(e);
  vistas.tokens.actualizar(e.tokens);
  vistas.errores.actualizar(e.errores);
  actualizarContadores(e.tokens, e.errores);
  pintarMedianil(e.errores);
  if (e.afd) marcarAFD(e.afd);
  estado.textContent = `Paso ${e.paso}, línea ${e.posicion.linea}, columna ${e.posicion.columna}: ${describirEvento(e)}`;
  if (analizador.terminado) {
    habilitarPasos(false);
    detenerReproduccion();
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
// Editor provisional: números de línea, errores y navegación
// ---------------------------------------------------------------------------

function pintarMedianil(errores) {
  const lineas = codigo.value.split('\n').length;
  const conError = new Set(errores.map((e) => e.linea));
  const fragmento = document.createDocumentFragment();
  for (let i = 1; i <= lineas; i++) {
    const span = document.createElement('span');
    span.textContent = i;
    if (conError.has(i)) span.className = 'con-error';
    fragmento.append(span, '\n');
  }
  medianil.replaceChildren(fragmento);
  medianil.scrollTop = codigo.scrollTop;
}

/** Selecciona en el editor la línea de un error. */
function irALinea(error) {
  const lineas = codigo.value.split('\n');
  const inicio = lineas.slice(0, error.linea - 1).reduce((s, l) => s + l.length + 1, 0);
  const desde = inicio + error.columna - 1;
  codigo.focus();
  codigo.setSelectionRange(desde, desde + error.lexema.length);
  const alto = parseFloat(getComputedStyle(codigo).lineHeight) || 20;
  codigo.scrollTop = Math.max(0, (error.linea - 4) * alto);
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

const pestanas = [...document.querySelectorAll('[role="tab"]')];
for (const tab of pestanas) {
  tab.addEventListener('click', () => {
    for (const t of pestanas) {
      const activa = t === tab;
      t.setAttribute('aria-selected', String(activa));
      $(t.getAttribute('aria-controls')).hidden = !activa;
    }
  });
}

// ---------------------------------------------------------------------------
// Ejemplos
// ---------------------------------------------------------------------------

async function cargarEjemplo(nombre) {
  try {
    const respuesta = await fetch(`ejemplos/${nombre}`);
    if (!respuesta.ok) throw new Error(respuesta.statusText);
    codigo.value = (await respuesta.text()).replace(/\r\n/g, '\n');
    codigoCambio = true;
    reiniciar();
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

codigo.addEventListener('input', () => {
  codigoCambio = true;
  detenerReproduccion();
  habilitarPasos(true);
  pintarMedianil([]);
  estado.textContent = 'El código cambió: el siguiente paso empieza el análisis desde el principio.';
});
codigo.addEventListener('scroll', () => { medianil.scrollTop = codigo.scrollTop; });
codigo.addEventListener('keydown', (ev) => {
  // Tab inserta 4 espacios en lugar de salir del editor (Esc + Tab para salir).
  if (ev.key === 'Tab' && !ev.shiftKey) {
    ev.preventDefault();
    codigo.setRangeText('    ', codigo.selectionStart, codigo.selectionEnd, 'end');
    codigo.dispatchEvent(new Event('input'));
  }
  if (ev.key === 'Escape') codigo.blur();
});

// Atajos fuera del editor: → paso por carácter, ↓ paso por token.
document.addEventListener('keydown', (ev) => {
  if (ev.target.closest('textarea, input, select')) return;
  if (ev.key === 'ArrowRight' && !botones.caracter.disabled) { ev.preventDefault(); pasoCaracter(); }
  if (ev.key === 'ArrowDown' && !botones.token.disabled) { ev.preventDefault(); pasoToken(); }
});

$('aviso-servidor')?.remove();
vistas.diagrama.mostrar(AUTOMATAS[0]);
vistas.delta.mostrar(AUTOMATAS[0]);
marcarAFD(AUTOMATAS[0].id);
cargarEjemplo($('ejemplo').value);
