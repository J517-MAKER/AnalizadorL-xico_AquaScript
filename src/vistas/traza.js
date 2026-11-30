// =============================================================================
// traza.js — Historial cronológico del recorrido, un renglón por evento
// =============================================================================

import { mostrarCaracter } from '../lexico/clases.js';

const NOMBRE_AFD = { identificador: 'identificador', numero: 'número', cadena: 'cadena', operador: 'operador' };

/** Texto de la columna "Qué pasó" para cada tipo de evento. */
export function describirEvento(e) {
  switch (e.tipo) {
    case 'inicio': return 'Inicio del análisis';
    case 'espacio': return e.caracter === '\n' ? 'Salto de línea: se ignora' : 'Espacio: se ignora';
    case 'transicion': return `${e.estadoAnterior} → ${e.estadoActual}`;
    case 'token': return `Acepta ${e.token.codigo} «${e.token.lexema}»${e.token.descartado ? ' (descartado)' : ''}`;
    case 'error': return `${e.error.codigo} ${e.error.tipo} «${e.error.lexema}»`;
    case 'fin': return `Fin: ${e.tokens.length} tokens, ${e.errores.length} errores`;
    default: return e.tipo;
  }
}

export class VistaTraza {
  constructor(contenedor) {
    this.contenedor = contenedor;
    this.reiniciar();
  }

  reiniciar() {
    const tabla = document.createElement('table');
    tabla.className = 'tabla-traza';
    tabla.innerHTML = `<thead><tr>
      <th scope="col">Paso</th><th scope="col">Lín:col</th><th scope="col">Carácter</th>
      <th scope="col">Clase</th><th scope="col">AFD</th><th scope="col">Qué pasó</th>
    </tr></thead>`;
    this.cuerpo = tabla.createTBody();
    this.contenedor.replaceChildren(tabla);
    this.anterior = null;
  }

  /** Agrega uno o varios eventos al final de la traza. */
  agregar(eventos) {
    const lista = Array.isArray(eventos) ? eventos : [eventos];
    const fragmento = document.createDocumentFragment();
    for (const e of lista) {
      const tr = document.createElement('tr');
      tr.className = `evento-${e.tipo}`;
      const caracter = e.tipo === 'inicio' || e.tipo === 'fin' ? '' : mostrarCaracter(e.caracter ?? undefined);
      const celdas = [
        e.paso,
        `${e.posicion.linea}:${e.posicion.columna}`,
        caracter,
        e.clase ?? '',
        NOMBRE_AFD[e.afd] ?? '',
        describirEvento(e),
      ];
      for (const valor of celdas) {
        const td = document.createElement('td');
        td.textContent = valor;
        tr.appendChild(td);
      }
      fragmento.appendChild(tr);
    }
    this.cuerpo.appendChild(fragmento);
    this.anterior?.classList.remove('ultimo');
    this.anterior = this.cuerpo.lastElementChild;
    this.anterior?.classList.add('ultimo');
    this.anterior?.scrollIntoView({ block: 'nearest' });
  }
}
