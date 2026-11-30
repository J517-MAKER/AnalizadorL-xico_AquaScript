// =============================================================================
// resultados.js — Tabla de tokens y panel de errores léxicos
// =============================================================================

/** Tabla de tokens: línea, columna, lexema, código, clasificación y patrón. */
export class VistaTokens {
  constructor(contenedor) {
    this.contenedor = contenedor;
    this.reiniciar();
  }

  reiniciar() {
    const tabla = document.createElement('table');
    tabla.className = 'tabla-tokens';
    tabla.innerHTML = `<thead><tr>
      <th scope="col">#</th><th scope="col">Lín</th><th scope="col">Col</th><th scope="col">Lexema</th>
      <th scope="col">Token</th><th scope="col">Clasificación</th><th scope="col">Patrón</th>
    </tr></thead>`;
    this.cuerpo = tabla.createTBody();
    this.vacio = document.createElement('p');
    this.vacio.className = 'vacio';
    this.vacio.textContent = 'Todavía no hay tokens. Avanza el análisis para ver cómo se van reconociendo.';
    this.contenedor.replaceChildren(this.vacio, tabla);
    this.mostrados = 0;
  }

  /** Recibe la lista acumulada de tokens del evento y agrega solo los nuevos. */
  actualizar(tokens) {
    if (tokens.length < this.mostrados) this.reiniciar();
    this.vacio.hidden = tokens.length > 0;
    const fragmento = document.createDocumentFragment();
    for (let i = this.mostrados; i < tokens.length; i++) {
      const t = tokens[i];
      const tr = document.createElement('tr');
      tr.className = `tok-${t.codigo}${t.descartado ? ' descartado' : ''}`;
      for (const [valor, clase] of [
        [i + 1, 'num'], [t.linea, 'num'], [t.columna, 'num'], [t.lexema, 'lexema'],
        [t.codigo, 'codigo'], [t.clasificacion + (t.descartado ? ' (descartado)' : ''), ''], [t.patron, 'patron'],
      ]) {
        const td = document.createElement('td');
        td.textContent = valor;
        if (clase) td.className = clase;
        tr.appendChild(td);
      }
      fragmento.appendChild(tr);
    }
    this.cuerpo.appendChild(fragmento);
    if (tokens.length > this.mostrados) this.cuerpo.lastElementChild.scrollIntoView({ block: 'nearest' });
    this.mostrados = tokens.length;
  }
}

/** Panel de errores: cada error es un botón que lleva a su línea en el editor. */
export class VistaErrores {
  /** @param {(error: object) => void} alSeleccionar */
  constructor(contenedor, alSeleccionar = () => {}) {
    this.contenedor = contenedor;
    this.alSeleccionar = alSeleccionar;
    this.reiniciar();
  }

  reiniciar() {
    this.lista = document.createElement('ol');
    this.lista.className = 'lista-errores';
    this.vacio = document.createElement('p');
    this.vacio.className = 'vacio';
    this.vacio.textContent = 'Sin errores léxicos hasta este punto.';
    this.contenedor.replaceChildren(this.vacio, this.lista);
    this.mostrados = 0;
  }

  actualizar(errores) {
    if (errores.length < this.mostrados) this.reiniciar();
    this.vacio.hidden = errores.length > 0;
    for (let i = this.mostrados; i < errores.length; i++) {
      const e = errores[i];
      const li = document.createElement('li');
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'error-lexico';
      boton.innerHTML = `
        <span class="error-codigo"></span>
        <span class="error-tipo"></span>
        <span class="error-donde"></span>
        <code class="error-lexema"></code>
        <span class="error-sugerencia"></span>`;
      boton.querySelector('.error-codigo').textContent = e.codigo;
      boton.querySelector('.error-tipo').textContent = e.tipo;
      boton.querySelector('.error-donde').textContent = `Línea ${e.linea}, columna ${e.columna}`;
      boton.querySelector('.error-lexema').textContent = e.lexema;
      boton.querySelector('.error-sugerencia').textContent = e.sugerencia;
      boton.title = 'Ir a la línea en el editor';
      boton.addEventListener('click', () => this.alSeleccionar(e));
      li.appendChild(boton);
      this.lista.appendChild(li);
    }
    this.mostrados = errores.length;
  }
}
