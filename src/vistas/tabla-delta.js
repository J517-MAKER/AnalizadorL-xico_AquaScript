// =============================================================================
// tabla-delta.js — Matriz de transiciones δ con la celda activa resaltada
// -----------------------------------------------------------------------------
// Filas = estados, columnas = clases del alfabeto. En cada evento:
//   transicion -> se resalta la celda δ(estadoAnterior, clase) y la fila destino
//   token/error -> se marca la fila donde se detuvo el AFD y la columna del
//                  carácter de anticipación (celda vacía: no hay transición)
// =============================================================================

import { obtenerAFD, tablaDelta } from '../lexico/afd.js';

export class VistaTablaDelta {
  constructor(contenedor) {
    this.contenedor = contenedor;
    this.afd = null;
    this.celdas = new Map(); // 'q1|D' -> <td>
    this.filas = new Map();  // 'q1' -> <tr>
  }

  mostrar(afd) {
    if (!afd || this.afd === afd) return;
    this.afd = afd;
    this.celdas.clear();
    this.filas.clear();
    const { columnas, filas } = tablaDelta(afd);

    const tabla = document.createElement('table');
    tabla.className = 'tabla-delta';
    const titulo = tabla.createCaption();
    titulo.textContent = `δ — ${afd.nombre}`;

    const cabeza = tabla.createTHead().insertRow();
    const th0 = document.createElement('th');
    th0.textContent = 'Estado';
    th0.scope = 'col';
    cabeza.appendChild(th0);
    for (const c of columnas) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = c.etiqueta;
      cabeza.appendChild(th);
    }
    const thFin = document.createElement('th');
    thFin.scope = 'col';
    thFin.textContent = 'Si se detiene';
    cabeza.appendChild(thFin);

    const cuerpo = tabla.createTBody();
    for (const f of filas) {
      const tr = cuerpo.insertRow();
      if (f.acepta) tr.classList.add('fila-aceptacion');
      if (f.error) tr.classList.add('fila-error');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = (f.estado === afd.inicial ? '→ ' : '') + f.estado;
      th.title = f.etiqueta;
      tr.appendChild(th);
      f.celdas.forEach((destino, i) => {
        const td = tr.insertCell();
        td.textContent = destino ?? '—';
        if (!destino) td.classList.add('vacia');
        this.celdas.set(`${f.estado}|${columnas[i].clase}`, td);
      });
      const fin = tr.insertCell();
      fin.className = 'decision';
      fin.textContent = f.acepta ? `acepta ${f.acepta}` : f.error ? `error ${f.error}` : '—';
      this.filas.set(f.estado, tr);
    }
    this.contenedor.replaceChildren(tabla);
  }

  limpiar() {
    for (const td of this.celdas.values()) td.classList.remove('activa', 'sin-salida');
    for (const tr of this.filas.values()) tr.classList.remove('actual', 'acepto', 'fallo');
  }

  actualizar(evento) {
    this.limpiar();
    if (!evento?.afd) return;
    this.mostrar(obtenerAFD(evento.afd));
    if (evento.tipo === 'transicion') {
      this.celdas.get(`${evento.estadoAnterior}|${evento.clase}`)?.classList.add('activa');
      this.filas.get(evento.estadoActual)?.classList.add('actual');
    } else if (evento.tipo === 'token' || evento.tipo === 'error') {
      this.celdas.get(`${evento.estadoActual}|${evento.clase}`)?.classList.add('sin-salida');
      this.filas.get(evento.estadoActual)?.classList.add(evento.tipo === 'token' ? 'acepto' : 'fallo');
    }
  }
}
