// =============================================================================
// dron.js — Simulador del dron submarino (escena 2.5D en SVG)
// -----------------------------------------------------------------------------
// Pinta lo que pasa al ejecutar un programa AquaScript, leyendo SOLO eventos de
// ejecución (contrato, sección 4). No sabe si vienen de la demostración o del
// intérprete de Juan.
//   - altura del dron  = variable profundidad (regla 0–80 m, límite 60 m)
//   - barras           = variables bateria, profundidad, potencia, mision
//   - evento.accion    = efecto visual (burbujas, avance de las capas, sonar…)
//   - salida / error   = líneas en la terminal
// Uso:  const d = new VistaDron(div);  d.actualizar(evento);  d.reiniciar();
// =============================================================================

import {
  VISTA, ESCALA, profundidadAY, oscuridadAgua, datosPanel, intensidadAccion, anguloSonar, textoInstruccion,
} from './dron-calculos.js';

const NS = 'http://www.w3.org/2000/svg';
const DRON_X = 300;          // posición horizontal fija del dron
const RADIO_SONAR = 130;
const AVANCE = { lejana: 20, media: 40, cercana: 60 }; // px por AVANZAR a intensidad 1

function nodo(tag, atributos = {}, padre = null, texto = null) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  if (texto !== null) e.textContent = texto;
  if (padre) padre.appendChild(e);
  return e;
}

function html(tag, clase, padre, texto = null) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== null) e.textContent = texto;
  padre.appendChild(e);
  return e;
}

/** Vuelve a disparar una animación CSS quitando y poniendo la clase. */
function reanimar(elemento, clase) {
  elemento.classList.remove(clase);
  elemento.getBoundingClientRect(); // fuerza a recalcular estilos
  elemento.classList.add(clase);
}

/** Sector circular de `grados` centrado hacia la derecha (para el sonar). */
function sector(radio, grados) {
  if (grados >= 360) return `M ${-radio} 0 A ${radio} ${radio} 0 1 1 ${radio} 0 A ${radio} ${radio} 0 1 1 ${-radio} 0 Z`;
  const a = ((grados / 2) * Math.PI) / 180;
  const x = (radio * Math.cos(a)).toFixed(1);
  const y = (radio * Math.sin(a)).toFixed(1);
  return `M 0 0 L ${x} ${-y} A ${radio} ${radio} 0 ${grados > 180 ? 1 : 0} 1 ${x} ${y} Z`;
}

export class VistaDron {
  constructor(contenedor) {
    this.contenedor = contenedor;
    contenedor.classList.add('dron-simulador');
    contenedor.replaceChildren();
    this.desplazamiento = { lejana: 0, media: 0, cercana: 0 };
    this.#construirEscena();
    this.#construirPanel();
    this.reiniciar();
  }

  // -------------------------------------------------------------------------
  // Construcción
  // -------------------------------------------------------------------------

  #construirEscena() {
    const { ancho, alto, superficieY } = VISTA;
    const svg = nodo('svg', {
      class: 'dron-escena', viewBox: `0 0 ${ancho} ${alto}`, role: 'img',
      'aria-label': 'Escena del dron submarino',
    }, this.contenedor);
    this.svg = svg;

    const defs = nodo('defs', {}, svg);
    const agua = nodo('linearGradient', { id: 'dron-grad-agua', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    nodo('stop', { offset: '0', 'stop-color': '#6fbcd6' }, agua);
    nodo('stop', { offset: '0.55', 'stop-color': '#1f6f93' }, agua);
    nodo('stop', { offset: '1', 'stop-color': '#0a2c46' }, agua);
    const luz = nodo('linearGradient', { id: 'dron-grad-luz', x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
    nodo('stop', { offset: '0', 'stop-color': '#fff6cf', 'stop-opacity': '0.85' }, luz);
    nodo('stop', { offset: '1', 'stop-color': '#fff6cf', 'stop-opacity': '0' }, luz);

    // Cielo y agua
    nodo('rect', { x: 0, y: 0, width: ancho, height: superficieY, class: 'dron-cielo' }, svg);
    nodo('rect', { x: 0, y: superficieY, width: ancho, height: alto - superficieY, fill: 'url(#dron-grad-agua)' }, svg);

    // Rayos de sol
    const rayos = nodo('g', { class: 'dron-rayos' }, svg);
    for (const [x, w] of [[90, 40], [230, 26], [400, 46], [540, 30]]) {
      nodo('polygon', { points: `${x},${superficieY} ${x + w},${superficieY} ${x + w * 2.4},${alto} ${x + w * 0.8},${alto}` }, rayos);
    }

    // Capas parallax (cada una dibujada dos veces para poder repetirse)
    this.capas = {
      lejana: this.#capa('dron-capa-lejana', (g, base) => {
        for (let i = 0; i < 5; i += 1) {
          const x = base + i * 130 + 20;
          const h = 50 + ((i * 37) % 45);
          nodo('path', { d: `M ${x} ${alto} Q ${x + 30} ${alto - h} ${x + 70} ${alto - h * 0.8} T ${x + 140} ${alto} Z` }, g);
        }
      }),
      media: this.#capa('dron-capa-media', (g, base) => {
        for (let i = 0; i < 9; i += 1) {
          const x = base + i * 72 + 18;
          const h = 45 + ((i * 29) % 40);
          nodo('path', {
            class: 'dron-alga', style: `animation-delay: ${-(i % 4) * 0.7}s`,
            d: `M ${x} ${alto - 10} q -12 ${-h / 3} 0 ${-h * 0.66} q 10 ${-h / 6} 0 ${-h * 0.34}`,
          }, g);
        }
      }),
    };

    // Suelo
    nodo('path', { class: 'dron-suelo', d: `M 0 ${alto - 14} Q 160 ${alto - 24} 320 ${alto - 14} T 640 ${alto - 14} V ${alto} H 0 Z` }, svg);

    // Oscuridad que crece con la profundidad
    this.oscuridad = nodo('rect', { class: 'dron-oscuridad', x: 0, y: superficieY, width: ancho, height: alto - superficieY }, svg);

    // Sombra del dron sobre el suelo
    this.sombra = nodo('ellipse', { class: 'dron-sombra', cx: DRON_X, cy: alto - 12, rx: 46, ry: 5 }, svg);

    const yLimite = profundidadAY(ESCALA.limiteProfundidad);
    nodo('line', { class: 'dron-limite', x1: 84, y1: yLimite, x2: ancho, y2: yLimite }, svg);
    nodo('text', { class: 'dron-limite-texto', x: ancho - 8, y: yLimite - 6, 'text-anchor': 'end' }, svg, `límite ${ESCALA.limiteProfundidad} m`);

    // Superficie (olas)
    nodo('path', { class: 'dron-superficie', d: `M 0 ${superficieY} q 20 -5 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0 t 40 0` }, svg);

    // Regla de metros (encima de la superficie y del límite, para que se lea)
    const regla = nodo('g', { class: 'dron-regla' }, svg);
    nodo('line', { x1: 34, y1: profundidadAY(0), x2: 34, y2: profundidadAY(ESCALA.profundidadMax) }, regla);
    for (let m = 0; m <= ESCALA.profundidadMax; m += 20) {
      const y = profundidadAY(m);
      nodo('line', { x1: 28, y1: y, x2: 40, y2: y }, regla);
      nodo('text', { x: 44, y: y + 4 }, regla, `${m} m`);
    }

    // Dron
    const dron = nodo('g', { class: 'dron-dron' }, svg);
    this.dron = dron;
    const cuerpo = nodo('g', { class: 'dron-cuerpo' }, dron);
    this.cuerpo = cuerpo;
    this.sonar = nodo('g', { class: 'dron-sonar' }, cuerpo);
    this.sonarSector = nodo('path', { class: 'dron-sonar-sector' }, this.sonar);
    this.sonarBarrido = nodo('line', { class: 'dron-sonar-barrido', x1: 0, y1: 0, x2: RADIO_SONAR, y2: 0 }, this.sonar);
    this.foco = nodo('polygon', { class: 'dron-foco', points: '48,-4 190,-46 190,46 48,4', fill: 'url(#dron-grad-luz)' }, cuerpo);
    this.helice = nodo('ellipse', { class: 'dron-helice', cx: -54, cy: 0, rx: 4, ry: 13 }, cuerpo);
    nodo('rect', { class: 'dron-propulsor', x: -11, y: -27, width: 22, height: 9, rx: 3 }, cuerpo);
    nodo('rect', { class: 'dron-propulsor', x: -11, y: 18, width: 22, height: 9, rx: 3 }, cuerpo);
    nodo('ellipse', { class: 'dron-casco', cx: 0, cy: 0, rx: 48, ry: 19 }, cuerpo);
    nodo('ellipse', { class: 'dron-brillo', cx: -6, cy: -9, rx: 30, ry: 5 }, cuerpo);
    nodo('circle', { class: 'dron-cupula', cx: 16, cy: -3, r: 10 }, cuerpo);
    nodo('circle', { class: 'dron-lampara', cx: 46, cy: 0, r: 4 }, cuerpo);
    nodo('rect', { class: 'dron-franja', x: -30, y: 6, width: 40, height: 4, rx: 2 }, cuerpo);
    this.burbujas = nodo('g', { class: 'dron-burbujas' }, dron);

    // Capa cercana (delante del dron)
    this.capas.cercana = this.#capa('dron-capa-cercana', (g, base) => {
      for (let i = 0; i < 3; i += 1) {
        const x = base + i * 230 + 40;
        nodo('path', { d: `M ${x} ${alto} Q ${x + 25} ${alto - 38} ${x + 60} ${alto - 30} Q ${x + 90} ${alto - 44} ${x + 120} ${alto} Z` }, g);
      }
    });
  }

  /**
   * Crea una capa parallax con su dibujo repetido tres veces a lo ancho (una a
   * cada lado): las figuras que se salen por un borde reaparecen por el otro,
   * así el dibujo se repite exacto y el salto de #avanzar no se nota.
   */
  #capa(clase, dibujar) {
    const g = nodo('g', { class: `dron-capa ${clase}` }, this.svg);
    dibujar(g, -VISTA.ancho);
    dibujar(g, 0);
    dibujar(g, VISTA.ancho);
    return g;
  }

  #construirPanel() {
    const panel = html('div', 'dron-panel', this.contenedor);
    const barra = (titulo) => {
      const caja = html('div', 'dron-dato', panel);
      html('span', 'dron-dato-titulo', caja, titulo);
      const valor = html('span', 'dron-dato-valor', caja);
      const pista = html('span', 'dron-barra', caja);
      const relleno = html('span', 'dron-barra-relleno', pista);
      return { valor, relleno };
    };
    const texto = (titulo) => {
      const caja = html('div', 'dron-dato', panel);
      html('span', 'dron-dato-titulo', caja, titulo);
      return { valor: html('span', 'dron-dato-valor', caja) };
    };
    this.datos = {
      bateria: barra('Batería'),
      profundidad: barra('Profundidad'),
      potencia: texto('Potencia'),
      mision: texto('Misión'),
    };
    this.instruccion = html('p', 'dron-instruccion', this.contenedor);
    this.instruccion.setAttribute('aria-live', 'polite');
    this.terminal = html('div', 'dron-terminal', this.contenedor);
    this.terminal.setAttribute('role', 'log');
    this.terminal.setAttribute('aria-label', 'Terminal del dron');
  }

  // -------------------------------------------------------------------------
  // API pública
  // -------------------------------------------------------------------------

  /** Estado inicial: dron en la superficie, sin datos y terminal vacía. */
  reiniciar() {
    this.#pintarPanel({});
    this.#moverDron(undefined);
    for (const nombre of Object.keys(this.capas)) {
      this.desplazamiento[nombre] = 0;
      this.#moverCapa(nombre, false);
    }
    this.burbujas.replaceChildren();
    this.cuerpo.classList.remove('dron-flotando');
    this.helice.classList.remove('dron-girando');
    this.sonar.classList.remove('dron-escaneando');
    this.instruccion.className = 'dron-instruccion';
    this.instruccion.textContent = 'Pulsa «▶ Ejecutar» para ver la ejecución.';
    this.terminal.replaceChildren();
  }

  /** @param {import('../contrato.js').EventoEjecucion} evento */
  actualizar(evento) {
    this.#pintarPanel(evento.variables);
    this.#moverDron(evento.variables?.profundidad?.valor);
    if (evento.accion) this.#animarAccion(evento.accion);

    this.instruccion.textContent = `▶ ${textoInstruccion(evento)}`;
    this.instruccion.className = 'dron-instruccion';
    if (evento.tipo === 'salida') this.#escribir(evento.salida ?? '');
    if (evento.tipo === 'error_ejecucion') {
      this.instruccion.classList.add('dron-instruccion-error');
      this.#escribir(textoInstruccion(evento), 'dron-linea-error');
    }
    if (evento.tipo === 'fin_ejecucion') {
      this.instruccion.classList.add('dron-instruccion-fin');
      this.#escribir('— Programa terminado —', 'dron-linea-fin');
    }
  }

  // -------------------------------------------------------------------------
  // Detalles
  // -------------------------------------------------------------------------

  #pintarPanel(variables) {
    const p = datosPanel(variables);
    for (const nombre of ['bateria', 'profundidad']) {
      const { valor, relleno } = this.datos[nombre];
      valor.textContent = p[nombre].texto;
      relleno.style.width = `${p[nombre].porcentaje}%`;
      relleno.className = `dron-barra-relleno dron-estado-${p[nombre].estado}`;
    }
    this.datos.potencia.valor.textContent = p.potencia.texto;
    this.datos.mision.valor.textContent = p.mision.texto;
    this.datos.mision.valor.title = p.mision.texto; // el texto completo si no cabe
  }

  #moverDron(profundidad) {
    const y = profundidadAY(profundidad);
    const oscuro = oscuridadAgua(profundidad);
    this.dron.style.transform = `translate(${DRON_X}px, ${y}px)`;
    this.oscuridad.style.opacity = String(oscuro * 0.6);
    this.foco.style.opacity = String(0.25 + oscuro * 0.65);
    this.sombra.style.opacity = String(0.1 + oscuro * 0.4);
  }

  #moverCapa(nombre, animar = true) {
    const capa = this.capas[nombre];
    capa.style.transition = animar ? '' : 'none';
    capa.style.transform = `translateX(${-this.desplazamiento[nombre]}px)`;
  }

  #animarAccion({ nombre, argumentos = [] }) {
    const intensidad = intensidadAccion(nombre, argumentos);
    switch (nombre) {
      case 'DESCENDER':
        this.#soltarBurbujas(0, -26, 0, -1, intensidad);
        break;
      case 'ASCENDER':
        this.#soltarBurbujas(0, 26, 0, 1, intensidad);
        break;
      case 'AVANZAR':
        this.#avanzar(intensidad);
        reanimar(this.helice, 'dron-girando');
        this.#soltarBurbujas(-58, 0, -1, 0, intensidad);
        break;
      case 'FLOTAR': {
        reanimar(this.cuerpo, 'dron-flotando');
        // Al terminar, vuelve el vaivén suave de siempre.
        const fin = (ev) => {
          if (ev.target !== this.cuerpo) return;
          this.cuerpo.classList.remove('dron-flotando');
          this.cuerpo.removeEventListener('animationend', fin);
        };
        this.cuerpo.addEventListener('animationend', fin);
        break;
      }
      case 'ESCANEAR': {
        const grados = anguloSonar(argumentos[0]);
        this.sonarSector.setAttribute('d', grados > 0 ? sector(RADIO_SONAR, grados) : '');
        this.sonar.style.setProperty('--angulo', String(grados));
        reanimar(this.sonar, 'dron-escaneando');
        break;
      }
      default:
        break;
    }
  }

  /** Desplaza las capas: la cercana 3 veces más que la lejana. */
  #avanzar(intensidad) {
    if (intensidad <= 0) return;
    for (const nombre of Object.keys(this.capas)) {
      // Si este avance pasaría de un ancho completo, antes se salta atrás un
      // ancho sin animación (el dibujo está repetido, así que no se nota).
      if (this.desplazamiento[nombre] + AVANCE[nombre] * intensidad > VISTA.ancho) {
        this.desplazamiento[nombre] -= VISTA.ancho;
        this.#moverCapa(nombre, false);
        this.capas[nombre].getBoundingClientRect();
      }
      this.desplazamiento[nombre] += AVANCE[nombre] * intensidad;
      this.#moverCapa(nombre, true);
    }
  }

  /** Burbujas que salen de (x, y) del dron en la dirección (dx, dy). */
  #soltarBurbujas(x, y, dx, dy, intensidad) {
    if (intensidad <= 0) return;
    const cantidad = Math.round(3 + intensidad * 9);
    for (let i = 0; i < cantidad; i += 1) {
      const azar = (i * 0.618) % 1; // reparto fijo, sin Math.random
      const b = nodo('circle', {
        class: 'dron-burbuja',
        cx: x + (dx === 0 ? (azar - 0.5) * 18 : 0),
        cy: y + (dy === 0 ? (azar - 0.5) * 14 : 0),
        r: (1.5 + azar * 2.5).toFixed(1),
      }, this.burbujas);
      const alcance = 30 + intensidad * 50;
      b.style.setProperty('--dx', `${dx * alcance + (azar - 0.5) * 16}px`);
      b.style.setProperty('--dy', `${dy * alcance - (dy === 0 ? 20 * azar : 0)}px`);
      b.style.animationDelay = `${Math.round(azar * 200)}ms`;
      b.addEventListener('animationend', () => b.remove(), { once: true });
      setTimeout(() => b.remove(), 1200); // por si no hay animaciones
    }
  }

  #escribir(texto, clase = '') {
    html('div', `dron-linea ${clase}`.trim(), this.terminal, texto);
    this.terminal.scrollTop = this.terminal.scrollHeight;
  }
}
