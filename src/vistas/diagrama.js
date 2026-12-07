// =============================================================================
// diagrama.js — Diagrama de estados en vivo (SVG)
// -----------------------------------------------------------------------------
// Dibuja el AFD a partir de sus datos (estados con coordenadas + δ) y lo
// ilumina con cada evento del escáner:
//   ámbar  -> estado activo y última transición usada
//   verde  -> el AFD se detuvo en un estado de aceptación (token)
//   rojo   -> el AFD se detuvo en un estado de error
// Uso:  const d = new VistaDiagrama(div);  d.mostrar(afd);  d.actualizar(evento);
// =============================================================================

import { aristas, etiquetaArista, obtenerAFD } from '../lexico/afd.js';
import { TOKENS } from '../lexico/tokens.js';

const NS = 'http://www.w3.org/2000/svg';
const R = 26;          // radio de los estados
const MARGEN = 70;     // espacio alrededor del diagrama

function nodo(tag, atributos = {}, padre = null, texto = null) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  if (texto !== null) e.textContent = texto;
  if (padre) padre.appendChild(e);
  return e;
}

export class VistaDiagrama {
  constructor(contenedor) {
    this.contenedor = contenedor;
    this.afd = null;
    this.estados = new Map();  // estado -> <g>
    this.flechas = new Map();  // 'q0->q1' -> <g>
    this.pies = new Map();     // estado -> { texto, titulo, original }
  }

  /** Dibuja un AFD (solo si cambió). */
  mostrar(afd) {
    if (!afd || this.afd === afd) return;
    this.afd = afd;
    this.estados.clear();
    this.flechas.clear();
    this.pies.clear();
    this.contenedor.replaceChildren(this.#dibujar(afd));
  }

  /** Quita todo el resaltado. */
  limpiar() {
    for (const g of this.estados.values()) g.classList.remove('activo', 'acepto', 'fallo');
    for (const g of this.flechas.values()) g.classList.remove('activa');
    for (const p of this.pies.values()) this.#ponerPie(p, p.original);
  }

  /** Aplica un evento del escáner (ver src/contrato.js). */
  actualizar(evento) {
    this.limpiar();
    if (!evento?.afd) return;
    this.mostrar(obtenerAFD(evento.afd));
    const estado = this.estados.get(evento.estadoActual);
    if (evento.tipo === 'transicion') {
      estado?.classList.add('activo');
      this.flechas.get(`${evento.estadoAnterior}->${evento.estadoActual}`)?.classList.add('activa');
    } else if (evento.tipo === 'token') {
      estado?.classList.add('acepto');
      // El AFD de identificadores acepta T02, pero al aceptar se consulta la tabla
      // de reservadas: si el token real es otro (T01), se muestra ese en el pie.
      const pie = this.pies.get(evento.estadoActual);
      if (pie && evento.token && evento.token.codigo !== pie.original.codigo) {
        this.#ponerPie(pie, { codigo: evento.token.codigo, etiqueta: evento.token.clasificacion.toLowerCase() });
      }
    } else if (evento.tipo === 'error') {
      estado?.classList.add('fallo');
    }
  }

  /** Cambia el texto del pie de un estado de aceptación (y su tooltip). */
  #ponerPie(pie, { codigo, etiqueta }) {
    pie.texto.firstChild.nodeValue = `${codigo} ${etiqueta}`;
    pie.titulo.textContent = `${codigo}: ${TOKENS[codigo].clasificacion}`;
  }

  #dibujar(afd) {
    const puntos = Object.values(afd.estados);
    const minX = Math.min(...puntos.map((p) => p.x)) - MARGEN - 30;
    const minY = Math.min(...puntos.map((p) => p.y)) - MARGEN - 20;
    const maxX = Math.max(...puntos.map((p) => p.x)) + MARGEN;
    const maxY = Math.max(...puntos.map((p) => p.y)) + MARGEN;

    const svg = nodo('svg', {
      class: 'diagrama-afd',
      viewBox: `${minX} ${minY} ${maxX - minX} ${maxY - minY}`,
      role: 'img',
      'aria-label': `Diagrama de estados del AFD ${afd.nombre}`,
    });

    const defs = nodo('defs', {}, svg);
    for (const [id, clase] of [['punta', 'punta'], ['punta-activa', 'punta activa']]) {
      const m = nodo('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
      nodo('path', { d: 'M0,0 L10,5 L0,10 z', class: clase }, m);
    }

    // Flecha de entrada al estado inicial.
    const q0 = afd.estados[afd.inicial];
    nodo('path', { d: `M${q0.x - R - 40},${q0.y} L${q0.x - R - 2},${q0.y}`, class: 'arista-inicio', 'marker-end': 'url(#punta)' }, svg);

    // Aristas (debajo de los estados).
    const capaAristas = nodo('g', { class: 'aristas' }, svg);
    for (const a of aristas(afd)) {
      const g = nodo('g', { class: 'arista' }, capaAristas);
      const o = afd.estados[a.origen];
      const d = afd.estados[a.destino];
      let lx;
      let ly;
      if (a.origen === a.destino) {
        // Bucle sobre el estado.
        nodo('path', {
          d: `M${o.x - 12},${o.y - R + 3} C${o.x - 34},${o.y - R - 52} ${o.x + 34},${o.y - R - 52} ${o.x + 12},${o.y - R + 3}`,
          'marker-end': 'url(#punta)',
        }, g);
        lx = o.x;
        ly = o.y - R - 46;
      } else {
        const dx = d.x - o.x;
        const dy = d.y - o.y;
        const largo = Math.hypot(dx, dy);
        const ux = dx / largo;
        const uy = dy / largo;
        nodo('path', {
          d: `M${o.x + ux * R},${o.y + uy * R} L${d.x - ux * (R + 2)},${d.y - uy * (R + 2)}`,
          'marker-end': 'url(#punta)',
        }, g);
        // Etiqueta a mitad del camino, desplazada hacia arriba de la línea.
        let nx = -uy;
        let ny = ux;
        if (ny > 0) { nx = -nx; ny = -ny; }
        lx = o.x + dx * 0.5 + nx * 11;
        ly = o.y + dy * 0.5 + ny * 11;
      }
      nodo('text', { x: lx, y: ly, class: 'etiqueta-arista', 'text-anchor': 'middle' }, g, etiquetaArista(afd, a));
      this.flechas.set(`${a.origen}->${a.destino}`, g);
    }

    // Estados.
    const capaEstados = nodo('g', { class: 'estados' }, svg);
    for (const [q, info] of Object.entries(afd.estados)) {
      const clases = ['estado'];
      if (info.acepta) clases.push('aceptacion');
      if (info.error) clases.push('de-error');
      const g = nodo('g', { class: clases.join(' ') }, capaEstados);
      nodo('circle', { cx: info.x, cy: info.y, r: R, class: 'borde' }, g);
      if (info.acepta) nodo('circle', { cx: info.x, cy: info.y, r: R - 5, class: 'interior' }, g);
      nodo('text', { x: info.x, y: info.y + 5, class: 'nombre-estado', 'text-anchor': 'middle' }, g, q);
      const codigo = info.acepta ?? info.error;
      const pie = codigo ? `${codigo} ${info.etiqueta}` : info.etiqueta;
      const texto = nodo('text', { x: info.x, y: info.y + R + 16, class: 'pie-estado', 'text-anchor': 'middle' }, g, pie);
      if (info.acepta) {
        const titulo = nodo('title', {}, texto, `${info.acepta}: ${TOKENS[info.acepta].clasificacion}`);
        this.pies.set(q, { texto, titulo, original: { codigo: info.acepta, etiqueta: info.etiqueta } });
      }
      this.estados.set(q, g);
    }
    return svg;
  }
}
