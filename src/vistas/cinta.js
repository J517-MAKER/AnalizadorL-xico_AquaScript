// =============================================================================
// cinta.js — Cinta de lectura: la línea actual con el cabezal del escáner
// -----------------------------------------------------------------------------
// Muestra la línea que se está leyendo, carácter por carácter:
//   - el lexema en construcción queda subrayado
//   - el carácter que se acaba de leer (o el de anticipación) lleva el cabezal
// =============================================================================

import { mostrarCaracter } from '../lexico/clases.js';

export class VistaCinta {
  constructor(contenedor) {
    this.contenedor = contenedor;
    this.fuente = '';
    this.contenedor.classList.add('cinta');
    this.limpiar();
  }

  fijarFuente(fuente) {
    this.fuente = fuente;
    this.limpiar();
  }

  limpiar() {
    const vacio = document.createElement('p');
    vacio.className = 'cinta-vacia';
    vacio.textContent = 'El cabezal de lectura aparecerá aquí al avanzar el análisis.';
    this.contenedor.replaceChildren(vacio);
  }

  actualizar(evento) {
    if (!evento || evento.tipo === 'inicio' || evento.tipo === 'fin') {
      if (evento?.tipo === 'fin') this.limpiar();
      return;
    }
    const indice = evento.posicion.indice;
    // En 'transicion' el carácter ya forma parte del lexema; en 'token'/'error'
    // el carácter de la posición es la anticipación que no se consumió.
    const consumido = evento.tipo === 'transicion';
    const finLexema = consumido ? indice + 1 : indice;
    const inicioLexema = finLexema - (evento.lexemaParcial?.length ?? 0);

    const fuente = this.fuente;
    const inicioLinea = indice === 0 ? 0 : fuente.lastIndexOf('\n', indice - 1) + 1;
    const finLineaBruto = fuente.indexOf('\n', inicioLinea);
    const finLinea = finLineaBruto === -1 ? fuente.length : finLineaBruto;

    const fila = document.createElement('div');
    fila.className = 'cinta-fila';
    const numero = document.createElement('span');
    numero.className = 'cinta-linea';
    numero.textContent = evento.posicion.linea;
    fila.appendChild(numero);

    let cabezal = null;
    // Se dibuja hasta el salto de línea incluido, para que el cabezal pueda
    // posarse sobre '\n' o sobre el fin del archivo.
    for (let i = inicioLinea; i <= finLinea; i++) {
      const c = fuente[i];
      const celda = document.createElement('span');
      celda.className = 'cinta-celda';
      if (c === undefined || c === '\n' || c === '\r' || c === ' ' || c === '\t') {
        celda.classList.add('invisible');
        celda.textContent = c === undefined ? 'EOF' : mostrarCaracter(c);
      } else {
        celda.textContent = c;
      }
      if (i >= inicioLexema && i < finLexema) celda.classList.add('en-lexema');
      if (i === indice) {
        celda.classList.add('cabezal', `cabezal-${evento.tipo}`);
        cabezal = celda;
      }
      fila.appendChild(celda);
    }
    this.contenedor.replaceChildren(fila);
    cabezal?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
}
