// =============================================================================
// editor.js — Editor de código con resaltado y análisis en vivo
// -----------------------------------------------------------------------------
// Dos capas alineadas dentro del mismo contenedor:
//   - un <pre> detrás, con el código partido en <span> de colores (tramos.js)
//   - un <textarea> transparente encima, que recibe lo que se escribe
// Así se conserva lo nativo del navegador (deshacer, selección, pegar).
//
// Modo edición: el código se colorea en vivo con analizar().
// Modo análisis: el <textarea> queda en solo lectura y cada evento del
// contrato (actualizar(evento)) muestra lo no leído en gris, el cursor de
// lectura y el lexema en construcción.
//
// Ejecución del dron: marcarEjecucion(linea) pinta una banda sobre la línea que
// se ejecuta (y su número); quitarMarcaEjecucion() la borra. Es independiente
// del coloreado léxico.
// =============================================================================

import { analizar } from '../lexico/escaner.js';
import { calcularTramos, estadoLectura } from './tramos.js';

export class VistaEditor {
  /**
   * @param {HTMLElement} contenedor
   * @param {{ alCambiar?: () => void, alBloqueado?: () => void }} opciones
   *   alCambiar: el usuario editó el texto.
   *   alBloqueado: el usuario intentó escribir mientras el análisis está en curso.
   */
  constructor(contenedor, { alCambiar = () => {}, alBloqueado = () => {} } = {}) {
    this.contenedor = contenedor;
    this.alCambiar = alCambiar;
    this.alBloqueado = alBloqueado;
    this.contenedor.classList.add('editor-codigo');

    this.medianil = document.createElement('pre');
    this.medianil.className = 'editor-medianil';
    this.medianil.setAttribute('aria-hidden', 'true');

    const capas = document.createElement('div');
    capas.className = 'editor-capas';

    this.resaltado = document.createElement('pre');
    this.resaltado.className = 'editor-resaltado';
    this.resaltado.setAttribute('aria-hidden', 'true');

    this.area = document.createElement('textarea');
    this.area.className = 'editor-texto';
    this.area.spellcheck = false;
    this.area.setAttribute('autocomplete', 'off');
    this.area.setAttribute('wrap', 'off');
    this.area.setAttribute('aria-label', 'Código AquaScript');

    // Banda de la línea en ejecución (vive dentro del <pre>, así se desplaza con él).
    this.banda = document.createElement('div');
    this.banda.className = 'editor-ejecucion';
    this.banda.setAttribute('aria-hidden', 'true');
    this.lineaEjecucion = null;
    this.ultimosErrores = [];

    capas.append(this.resaltado, this.area);
    this.contenedor.replaceChildren(this.medianil, capas);

    this.area.addEventListener('input', () => {
      this.colorear();
      this.alCambiar();
    });
    this.area.addEventListener('scroll', () => this.sincronizarScroll());
    this.area.addEventListener('keydown', (ev) => this.teclaEnEditor(ev));
    this.area.addEventListener('paste', () => { if (this.area.readOnly) this.alBloqueado(); });
    this.contenedor.addEventListener('mousemove', (ev) => this.mostrarTitulo(ev));

    this.colorear();
  }

  get texto() {
    return this.area.value;
  }

  set texto(valor) {
    this.area.value = valor;
    this.area.scrollTop = 0;
    this.area.scrollLeft = 0;
    this.colorear();
  }

  /**
   * Reemplaza un tramo del código como si la persona lo hubiera escrito (p. ej.
   * el número que cambia el deslizador de potencia): entra al historial, así
   * Ctrl+Z lo deshace; recolorea y avisa con alCambiar (por el evento input).
   * Conserva el desplazamiento y devuelve el foco a donde estaba.
   */
  reemplazarRango(desde, hasta, texto) {
    const a = this.area;
    const { scrollTop, scrollLeft } = a;
    const foco = document.activeElement;
    const soloLectura = a.readOnly;
    a.readOnly = false;            // insertText no escribe en un campo de solo lectura
    a.focus({ preventScroll: true });
    a.setSelectionRange(desde, hasta);
    const hecho = document.execCommand?.('insertText', false, texto);
    if (!hecho) {                  // navegador sin execCommand: sin deshacer, pero funciona
      a.setRangeText(texto, desde, hasta, 'end');
      a.dispatchEvent(new Event('input'));
    }
    a.readOnly = soloLectura;
    a.scrollTop = scrollTop;
    a.scrollLeft = scrollLeft;
    this.sincronizarScroll();
    if (foco && foco !== a) foco.focus({ preventScroll: true });
  }

  /** Bloquea la escritura mientras el análisis está en curso. */
  modoAnalisis() {
    this.area.readOnly = true;
    this.contenedor.classList.add('analizando');
  }

  /** Vuelve a permitir escribir y colorea todo el código. */
  modoEdicion() {
    this.area.readOnly = false;
    this.contenedor.classList.remove('analizando');
    this.colorear();
  }

  /**
   * Permite escribir, pero muestra todo el código en gris, sin analizar
   * (p. ej. tras «Reiniciar»). Al escribir vuelve el coloreado en vivo.
   */
  mostrarSinAnalizar() {
    this.area.readOnly = false;
    this.contenedor.classList.remove('analizando');
    this.dibujar(calcularTramos(this.texto, {
      tokens: [],
      errores: [],
      lectura: { leidoHasta: 0, lexema: null, cursor: null },
    }), []);
  }

  /** Dibuja un evento del paso a paso (contrato JSON). */
  actualizar(evento) {
    if (!evento) return;
    this.dibujar(calcularTramos(this.texto, {
      tokens: evento.tokens,
      errores: evento.errores,
      lectura: estadoLectura(evento),
    }), evento.errores);
    this.mostrarCursor();
  }

  /** Selecciona en el editor el lexema de un error. */
  irA(error) {
    const lineas = this.texto.split('\n');
    const inicio = lineas.slice(0, error.linea - 1).reduce((s, l) => s + l.length + 1, 0);
    const desde = inicio + error.columna - 1;
    this.area.focus();
    this.area.setSelectionRange(desde, desde + error.lexema.length);
    const alto = parseFloat(getComputedStyle(this.area).lineHeight) || 20;
    this.area.scrollTop = Math.max(0, (error.linea - 4) * alto);
    this.sincronizarScroll();
  }

  /**
   * Marca la línea que se está ejecutando (banda ámbar; roja si es un error)
   * y desplaza el editor para que se vea.
   */
  marcarEjecucion(linea, { error = false } = {}) {
    this.lineaEjecucion = linea;
    this.banda.classList.toggle('con-error', error);
    this.pintarMedianil(this.ultimosErrores);
    this.pintarBanda();
    const { arriba, alto } = this.posicionLinea(linea);
    const a = this.area;
    if (arriba < a.scrollTop || arriba + alto > a.scrollTop + a.clientHeight) {
      a.scrollTop = Math.max(0, arriba - a.clientHeight / 2);
    }
    this.sincronizarScroll();
  }

  /** Quita la marca de la línea en ejecución. */
  quitarMarcaEjecucion() {
    if (this.lineaEjecucion === null) return;
    this.lineaEjecucion = null;
    this.banda.remove();
    this.pintarMedianil(this.ultimosErrores);
  }

  // ---------------------------------------------------------------------------
  // Interno
  // ---------------------------------------------------------------------------

  posicionLinea(linea) {
    const estilo = getComputedStyle(this.resaltado);
    const alto = parseFloat(estilo.lineHeight) || parseFloat(estilo.fontSize) * 1.5 || 20;
    return { arriba: (parseFloat(estilo.paddingTop) || 0) + (linea - 1) * alto, alto };
  }

  pintarBanda() {
    if (this.lineaEjecucion === null) return;
    const { arriba, alto } = this.posicionLinea(this.lineaEjecucion);
    this.banda.style.top = `${arriba}px`;
    this.banda.style.height = `${alto}px`;
    this.resaltado.append(this.banda);
    this.banda.style.width = `${this.resaltado.scrollWidth}px`;
  }

  /** Colorea el código completo con el resultado del analizador. */
  colorear() {
    const { tokens, errores } = analizar(this.texto);
    this.dibujar(calcularTramos(this.texto, { tokens, errores }), errores);
  }

  dibujar(tramos, errores) {
    const fragmento = document.createDocumentFragment();
    for (const t of tramos) {
      if (!t.clases.length && !t.titulo) {
        fragmento.append(t.texto);
        continue;
      }
      const span = document.createElement('span');
      span.textContent = t.texto;
      if (t.clases.length) span.className = t.clases.join(' ');
      if (t.titulo) span.dataset.titulo = t.titulo;
      fragmento.append(span);
    }
    // Un <pre> no da altura a una última línea vacía; el <textarea> sí.
    if (this.texto.endsWith('\n') || this.texto === '') fragmento.append(' ');
    this.resaltado.replaceChildren(fragmento);
    this.ultimosErrores = errores;
    this.pintarBanda();
    this.pintarMedianil(errores);
    this.sincronizarScroll();
  }

  pintarMedianil(errores) {
    const lineas = this.texto.split('\n').length;
    const conError = new Set(errores.map((e) => e.linea));
    const fragmento = document.createDocumentFragment();
    for (let i = 1; i <= lineas; i++) {
      const span = document.createElement('span');
      span.textContent = i;
      if (conError.has(i)) span.className = 'con-error';
      if (i === this.lineaEjecucion) span.classList.add('en-ejecucion');
      fragmento.append(span, '\n');
    }
    this.medianil.replaceChildren(fragmento);
  }

  sincronizarScroll() {
    this.resaltado.scrollTop = this.area.scrollTop;
    this.resaltado.scrollLeft = this.area.scrollLeft;
    this.medianil.scrollTop = this.area.scrollTop;
  }

  /** Desplaza el editor para que el cursor de lectura quede a la vista. */
  mostrarCursor() {
    const cursor = this.resaltado.querySelector('.cursor');
    if (!cursor) return;
    const a = this.area;
    const arriba = cursor.offsetTop;
    const izquierda = cursor.offsetLeft;
    if (arriba < a.scrollTop || arriba + cursor.offsetHeight > a.scrollTop + a.clientHeight) {
      a.scrollTop = arriba - a.clientHeight / 2;
    }
    if (izquierda < a.scrollLeft || izquierda + cursor.offsetWidth > a.scrollLeft + a.clientWidth) {
      a.scrollLeft = izquierda - a.clientWidth / 2;
    }
    this.sincronizarScroll();
  }

  teclaEnEditor(ev) {
    // Con el editor bloqueado, una tecla que escribiría algo avisa por qué no pasa nada.
    const escribiria = ev.key.length === 1 || ['Backspace', 'Delete', 'Enter'].includes(ev.key);
    if (this.area.readOnly && escribiria && !ev.ctrlKey && !ev.metaKey && !ev.altKey) this.alBloqueado();

    // Tab inserta 4 espacios en lugar de salir del editor (Esc + Tab para salir).
    // setRangeText funciona aun en solo lectura, por eso se revisa readOnly.
    if (ev.key === 'Tab' && !ev.shiftKey && !this.area.readOnly) {
      ev.preventDefault();
      this.area.setRangeText('    ', this.area.selectionStart, this.area.selectionEnd, 'end');
      this.area.dispatchEvent(new Event('input'));
    }
    if (ev.key === 'Escape') this.area.blur();
  }

  /** Tooltip con el código del token bajo el mouse (el <pre> está debajo del <textarea>). */
  mostrarTitulo(ev) {
    const span = document.elementsFromPoint(ev.clientX, ev.clientY)
      .find((el) => el.dataset?.titulo && this.resaltado.contains(el));
    const titulo = span?.dataset.titulo ?? '';
    if (this.area.title !== titulo) this.area.title = titulo;
  }
}
