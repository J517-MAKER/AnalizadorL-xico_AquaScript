# Simulador del dron (escena 2.5D) — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar una pestaña «Dron», oculta por defecto, con una escena 2.5D en SVG que reacciona a eventos de ejecución, alimentada por ahora por una demostración provisional del programa 4.1.

**Architecture:** Una fuente de eventos provisional (`src/dron/demo.js`) calcula los eventos de ejecución del programa 4.1 con la forma del contrato (sección 4 más el campo `accion`). Funciones puras (`src/vistas/dron-calculos.js`) traducen variables y acciones a posiciones, porcentajes y textos. `VistaDron` (`src/vistas/dron.js`) dibuja la escena y se actualiza con `actualizar(evento)`, como las demás vistas. `src/app.js` maneja la pestaña agregable, los controles de ejecución y el aviso de demo.

**Tech Stack:** JavaScript con módulos ES nativos, SVG y CSS (animaciones). Sin librerías ni compilación. Pruebas con `node:test` (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-06-simulador-dron-design.md`

## Global Constraints

- Sin librerías, sin CDN de código, sin paso de compilación. Debe funcionar sin internet.
- No se modifica nada de `src/lexico/` ni el comportamiento del análisis léxico, del editor o de las vistas de Juan.
- `src/contrato.js`: solo se **agregan** `TIPO_EJECUCION` y el typedef `EventoEjecucion`; no se toca lo léxico.
- Toda clase CSS nueva empieza con `dron-` (más `.pestana-dron`, `.agregar-pestana`), bajo `estilos/vistas.css`, salvo las reglas de la fila de pestañas, que van en `estilos/app.css`.
- Toda la demostración vive en `src/dron/demo.js`, con el encabezado «PROVISIONAL — QUITAR cuando exista el intérprete de Juan». La única línea de `app.js` que la crea lleva el comentario `// QUITAR-DEMO`.
- Texto del aviso, exacto: «**Demostración:** el intérprete aún no existe; se muestra la ejecución de ejemplo del programa de la Actividad 4.1 (no el código del editor).»
- Escala 0–80 m, límite de profundidad 60 m, límite de batería 25 %. 900 ms por instrucción; cada animación dura como máximo 700 ms.
- Textos de interfaz y comentarios en español, con el estilo de encabezado de los archivos existentes.
- **No hacer commits:** Carlos los hace él mismo. Los pasos «Commit» de este plan se omiten.

## Review Focus

1. **«▶ Ejecutar» pulsado varias veces o durante la reproducción:** debe reiniciar limpio, sin dos temporizadores a la vez (no se acelera ni duplica eventos). (Tarea 3, revisión en navegador, punto 4.)
2. **«–» mientras corre:** pausa. Al volver con «+ Dron», el estado sigue ahí y se puede reanudar con Ejecutar/Paso. (Tarea 3, punto 3.)
3. **Análisis léxico y ejecución a la vez:** son independientes. → y ↓ siguen siendo solo del análisis léxico, y «Reiniciar» del léxico no detiene al dron. (Tarea 3, punto 6.)
4. **Evento `error_ejecucion` del futuro intérprete:** detiene la reproducción y lo muestra en rojo. Un programa sin `bateria` muestra «—». (Tarea 2: pruebas de `datosPanel`; Tarea 3, punto 7.)
5. **Pantalla angosta (800 px) y «reducir movimiento»:** la escena escala sin desbordar y las animaciones decorativas se apagan. (Tarea 3, punto 8.)

---

### Task 1: Eventos de ejecución y demostración provisional

**Files:**
- Modify: `src/contrato.js` (agregar al final)
- Create: `src/dron/demo.js`
- Test: `pruebas/demo.test.js`

**Interfaces:**
- Produces:
  - `TIPO_EJECUCION = Object.freeze({ INSTRUCCION: 'instruccion', SALIDA: 'salida', ERROR: 'error_ejecucion', FIN: 'fin_ejecucion' })` en `src/contrato.js`, más el typedef `EventoEjecucion`: `{ paso: number, tipo: string, linea: number, instruccion: string, accion: {nombre: string, argumentos: any[]}|null, condicion: {texto: string, valor: boolean}|null, variables: Object<string,{tipo: string, valor: any}>, salida: string|null, error: {linea: number, descripcion: string}|null }`.
  - `class DemoEjecucion` en `src/dron/demo.js`: `esDemo = true`, `terminado: boolean`, `paso(): EventoEjecucion|null`, `reiniciar(): void`.

Secuencia exacta que calcula la demo (de `ejemplos/programa_4_1.aqua`). El ciclo y las variables se calculan en JS; los eventos no se escriben uno por uno.

| Línea | tipo | instruccion | accion / condicion / salida |
|---|---|---|---|
| 4 | instruccion | `ENTERO potencia = 6` | — |
| 5 | instruccion | `ENTERO profundidad = 40` | — |
| 6 | instruccion | `REAL bateria = 92.5` | — |
| 7 | instruccion | `CADENA mision = "Inspeccion arrecife"` | — |
| 9 | salida | `MOSTRAR("Mision: " + mision)` | salida `Mision: Inspeccion arrecife` |
| 10 | salida | `MOSTRAR("Iniciando exploracion")` | salida `Iniciando exploracion` |
| 12 | instruccion | `SI (bateria > 25)` | condicion `{ texto: 'bateria > 25', valor: true }` |
| 13 | instruccion | `DESCENDER(potencia)` | accion `{ nombre: 'DESCENDER', argumentos: [6] }` |
| 14 | instruccion | `profundidad = profundidad + 5` | — |
| 20 | instruccion | `MIENTRAS (profundidad < 60)` | condicion valor `true` ×8 y luego `false` |
| 21 | instruccion | `ESCANEAR(90)` | accion `ESCANEAR` `[90]` |
| 22 | instruccion | `AVANZAR(potencia)` | accion `AVANZAR` `[6]` |
| 23 | instruccion | `profundidad = profundidad + 2` | — |
| 26 | instruccion | `bateria = bateria - 12.5` | — |
| 28 | instruccion | `SI (bateria <= 25)` | condicion `{ texto: 'bateria <= 25', valor: false }` |
| 33 | fin_ejecucion | `FIN` | — |

Los tipos de las variables son `potencia` y `profundidad` → `ENTERO`, `bateria` → `REAL` y `mision` → `CADENA`. Cada evento lleva una **copia** de las variables declaradas hasta ese momento (después de ejecutar la instrucción). En total son **45 eventos**, numerados del 1 al 45.

- [ ] **Step 1: Escribir las pruebas que fallan** en `pruebas/demo.test.js`. Usa `const todos = (d) => { const r = []; let e; while ((e = d.paso())) r.push(e); return r; }`.

```js
test('45 eventos numerados y luego null', () => {
  const d = new DemoEjecucion(); const ev = todos(d);
  assert.equal(ev.length, 45);
  assert.deepEqual(ev.map((e) => e.paso), Array.from({ length: 45 }, (_, i) => i + 1));
  assert.equal(d.paso(), null); assert.equal(d.terminado, true); assert.equal(d.esDemo, true);
});
test('primer evento: declaración de potencia', () => {
  const [e] = todos(new DemoEjecucion());
  assert.equal(e.tipo, 'instruccion'); assert.equal(e.linea, 4);
  assert.deepEqual(e.variables, { potencia: { tipo: 'ENTERO', valor: 6 } });
});
test('salidas de MOSTRAR', () => {
  const s = todos(new DemoEjecucion()).filter((e) => e.tipo === 'salida').map((e) => [e.linea, e.salida]);
  assert.deepEqual(s, [[9, 'Mision: Inspeccion arrecife'], [10, 'Iniciando exploracion']]);
});
test('acciones con argumentos evaluados', () => {
  const a = todos(new DemoEjecucion()).filter((e) => e.accion).map((e) => [e.linea, e.accion.nombre, e.accion.argumentos]);
  assert.equal(a.length, 17);
  assert.deepEqual(a[0], [13, 'DESCENDER', [6]]);
  assert.deepEqual(a.slice(1, 3), [[21, 'ESCANEAR', [90]], [22, 'AVANZAR', [6]]]);
});
test('condiciones: SI verdadero, 8 vueltas, SI falso', () => {
  const c = todos(new DemoEjecucion()).filter((e) => e.condicion).map((e) => [e.linea, e.condicion.valor]);
  assert.deepEqual(c, [[12, true], ...Array(8).fill([20, true]), [20, false], [28, false]]);
});
test('fin con los valores finales', () => {
  const e = todos(new DemoEjecucion()).at(-1);
  assert.equal(e.tipo, 'fin_ejecucion'); assert.equal(e.linea, 33);
  assert.equal(e.variables.profundidad.valor, 61); assert.equal(e.variables.bateria.valor, 80);
});
test('cada evento tiene su propia copia de las variables', () => {
  const ev = todos(new DemoEjecucion());
  ev[4].variables.potencia.valor = 999;
  assert.equal(ev[5].variables.potencia.valor, 6);
});
test('reiniciar vuelve al principio', () => {
  const d = new DemoEjecucion(); todos(d); d.reiniciar();
  assert.equal(d.terminado, false);
  const e = d.paso(); assert.equal(e.paso, 1); assert.equal(e.linea, 4);
});
test('TIPO_EJECUCION del contrato', () => {
  assert.deepEqual({ ...TIPO_EJECUCION }, { INSTRUCCION: 'instruccion', SALIDA: 'salida', ERROR: 'error_ejecucion', FIN: 'fin_ejecucion' });
});
```

Todos los eventos que no son de error llevan `error: null`; los que no son `salida`, `salida: null`; los que no son acciones, `accion: null`; y los que no son condiciones, `condicion: null`. Agrega una prueba que lo verifique recorriendo los 45 eventos.

- [ ] **Step 2: Verificar que fallan**

Run: `npm test`
Expected: FAIL en `pruebas/demo.test.js` (no existe el módulo); las 50 pruebas anteriores siguen pasando.

- [ ] **Step 3: Implementar**
  - En `src/contrato.js`: `TIPO_EJECUCION` y el typedef, con un comentario que remita a `docs/contrato-json.md` sección 4.
  - En `src/dron/demo.js`: `DemoEjecucion`, que envuelve un generador `function*` que recorre el programa con variables JS reales. El encabezado debe decir que es PROVISIONAL, que hay que QUITARLO cuando exista el intérprete de Juan, y enumerar los 4 pasos de la sección «Demostración» del spec.

- [ ] **Step 4: Verificar que pasan**

Run: `npm test`
Expected: PASS, 0 fallos.

- [ ] **Step 5: Commit** — omitido (Carlos hace los commits).

---

### Task 2: Cálculos de la escena (lógica pura)

**Files:**
- Create: `src/vistas/dron-calculos.js`
- Test: `pruebas/dron.test.js`

**Interfaces:**
- Produces (todas puras, sin DOM):
  - `VISTA = { ancho: 640, alto: 400, superficieY: 40, fondoY: 360 }`
  - `ESCALA = { profundidadMax: 80, limiteProfundidad: 60, limiteBateria: 25 }`
  - `profundidadAY(metros: number|undefined) -> number`: `superficieY + clamp(m, 0, 80) / 80 * (fondoY - superficieY)`; si no es número, devuelve `superficieY`.
  - `oscuridadAgua(metros) -> number` en 0..1: `clamp(m / 80, 0, 1)`; si no es número, 0.
  - `datosPanel(variables: Object) -> { bateria: {texto, porcentaje, estado}, profundidad: {texto, porcentaje, estado}, potencia: {texto}, mision: {texto} }`
  - `intensidadAccion(nombre: string, argumentos: any[]) -> number` en 0..1
  - `anguloSonar(grados) -> number` en 0..360
  - `textoInstruccion(evento: EventoEjecucion) -> string`

- [ ] **Step 1: Escribir las pruebas que fallan** en `pruebas/dron.test.js`:

```js
test('profundidad → posición vertical', () => {
  assert.equal(profundidadAY(0), 40); assert.equal(profundidadAY(40), 200);
  assert.equal(profundidadAY(60), 280); assert.equal(profundidadAY(80), 360);
  assert.equal(profundidadAY(100), 360); assert.equal(profundidadAY(-5), 40);
  assert.equal(profundidadAY(undefined), 40);
});
test('oscuridad del agua', () => {
  assert.equal(oscuridadAgua(0), 0); assert.equal(oscuridadAgua(40), 0.5);
  assert.equal(oscuridadAgua(120), 1); assert.equal(oscuridadAgua(undefined), 0);
});
const v = (o) => Object.fromEntries(Object.entries(o).map(([k, [tipo, valor]]) => [k, { tipo, valor }]));
test('panel: batería', () => {
  assert.deepEqual(datosPanel(v({ bateria: ['REAL', 92.5] })).bateria, { texto: '92.5 %', porcentaje: 92.5, estado: 'bien' });
  assert.equal(datosPanel(v({ bateria: ['REAL', 25] })).bateria.estado, 'alerta');
  assert.equal(datosPanel(v({ bateria: ['REAL', 120] })).bateria.porcentaje, 100);
  assert.equal(datosPanel(v({ bateria: ['REAL', -3] })).bateria.porcentaje, 0);
});
test('panel: profundidad', () => {
  assert.deepEqual(datosPanel(v({ profundidad: ['ENTERO', 45] })).profundidad, { texto: '45 m', porcentaje: 56.25, estado: 'normal' });
  assert.equal(datosPanel(v({ profundidad: ['ENTERO', 60] })).profundidad.estado, 'alerta');
  assert.deepEqual(datosPanel(v({ profundidad: ['ENTERO', 100] })).profundidad, { texto: '100 m', porcentaje: 100, estado: 'alerta' });
});
test('panel: variables que faltan muestran —', () => {
  const p = datosPanel({});
  assert.deepEqual(p.bateria, { texto: '—', porcentaje: 0, estado: 'sin-dato' });
  assert.deepEqual(p.profundidad, { texto: '—', porcentaje: 0, estado: 'sin-dato' });
  assert.equal(p.potencia.texto, '—'); assert.equal(p.mision.texto, '—');
});
test('panel: potencia y misión', () => {
  const p = datosPanel(v({ potencia: ['ENTERO', 6], mision: ['CADENA', 'Inspeccion arrecife'] }));
  assert.equal(p.potencia.texto, '6'); assert.equal(p.mision.texto, 'Inspeccion arrecife');
});
test('intensidad de las acciones', () => {
  assert.equal(intensidadAccion('DESCENDER', [6]), 0.6);
  assert.equal(intensidadAccion('AVANZAR', [15]), 1);
  assert.equal(intensidadAccion('AVANZAR', [-2]), 0);
  assert.equal(intensidadAccion('AVANZAR', ['seis']), 0);
  assert.equal(intensidadAccion('ASCENDER', []), 0.5);
  assert.equal(intensidadAccion('FLOTAR', []), 0.5);
});
test('ángulo del sonar acotado', () => {
  assert.equal(anguloSonar(90), 90); assert.equal(anguloSonar(500), 360);
  assert.equal(anguloSonar(-10), 0); assert.equal(anguloSonar('x'), 0);
});
test('texto de la instrucción en curso', () => {
  const base = { variables: {}, accion: null, condicion: null, salida: null, error: null };
  assert.equal(textoInstruccion({ ...base, tipo: 'instruccion', linea: 21, instruccion: 'ESCANEAR(90)' }), 'Línea 21: ESCANEAR(90)');
  assert.equal(textoInstruccion({ ...base, tipo: 'instruccion', linea: 20, instruccion: 'MIENTRAS (profundidad < 60)', condicion: { texto: 'profundidad < 60', valor: false } }), 'Línea 20: MIENTRAS (profundidad < 60) → falso');
  assert.equal(textoInstruccion({ ...base, tipo: 'salida', linea: 9, instruccion: 'MOSTRAR("Mision: " + mision)' }), 'Línea 9: MOSTRAR("Mision: " + mision)');
  assert.equal(textoInstruccion({ ...base, tipo: 'error_ejecucion', linea: 7, instruccion: 'x = 1 / 0', error: { linea: 7, descripcion: 'división entre cero' } }), 'Línea 7: división entre cero');
  assert.equal(textoInstruccion({ ...base, tipo: 'fin_ejecucion', linea: 33, instruccion: 'FIN' }), 'Programa terminado');
});
```

Reglas fijadas:
- Estado de la batería: `'bien'` si es > 25 y `'alerta'` si es ≤ 25.
- Estado de la profundidad: `'normal'` si es < 60 y `'alerta'` si es ≥ 60. En ambos, `'sin-dato'` si la variable falta o no es número.
- Los números se muestran con `String(valor)`.
- `intensidadAccion`: para `DESCENDER` y `AVANZAR`, `clamp(arg / 10, 0, 1)`, y 0 si el argumento no es número. Para `ASCENDER` y `FLOTAR`, 0.5. Para `ESCANEAR`, `anguloSonar(arg) / 360`.

- [ ] **Step 2: Verificar que fallan** — `npm test` → FAIL en `pruebas/dron.test.js`; las demás pasan.
- [ ] **Step 3: Implementar `src/vistas/dron-calculos.js`** con las firmas y reglas de arriba.
- [ ] **Step 4: Verificar que pasan** — `npm test` → PASS, 0 fallos.
- [ ] **Step 5: Commit** — omitido.

---

### Task 3: VistaDron, pestaña «Dron» y controles de ejecución

**Files:**
- Create: `src/vistas/dron.js`
- Modify: `estilos/vistas.css` (al final, sección «Simulador del dron»), `estilos/app.css` (fila de pestañas: `.agregar-pestana`, `.pestana-dron`)
- Modify: `index.html` (líneas 45–50: botón; 60–64: pestañas; después de la 81: panel)
- Modify: `src/app.js` (pestañas con delegación y ejecución)
- Modify: `README.md`, `docs/contrato-json.md` (secciones 4, 5.1 y nueva «Pendiente para Juan»)

**Interfaces:**
- Consumes: `DemoEjecucion` (Tarea 1) y las funciones de `dron-calculos.js` (Tarea 2).
- Produces:
  - `new VistaDron(contenedor)`: construye dentro del contenedor el SVG de la escena (viewBox `0 0 640 400`), el panel de datos, la línea de instrucción y la terminal.
  - `actualizar(evento: EventoEjecucion): void`
  - `reiniciar(): void`: dron en la superficie, panel con «—», terminal e instrucción vacías y capas en su posición inicial.

**Marcado (`index.html`):**
- En `.controles`, después de «Reiniciar»: `<button type="button" id="btn-ejecutar" class="principal">▶ Ejecutar</button>`.
- En el `role="tablist"`, después de `tab-errores`:
  - `<span class="pestana-dron" id="pestana-dron" hidden>`, que contiene `<button type="button" role="tab" id="tab-dron" aria-controls="vista-dron" aria-selected="false">Dron</button>` y `<button type="button" id="btn-quitar-dron" class="quitar-pestana" aria-label="Ocultar la pestaña Dron" title="Ocultar">–</button>`.
  - Después: `<button type="button" id="btn-agregar-dron" class="agregar-pestana">+ Dron</button>`.
- Panel nuevo: `<div class="vista" role="tabpanel" id="vista-dron" aria-labelledby="tab-dron" hidden>`, con:
  - `<p class="dron-aviso" id="dron-aviso" hidden>`, con el texto exacto del aviso.
  - `<div id="dron"></div>`.
  - `<div class="dron-controles" role="group" aria-label="Controles de la ejecución">`, con los botones `btn-dron-ejecutar` («▶ Ejecutar»), `btn-dron-paso` («Paso») y `btn-dron-detener` («⏹ Detener»).

**Comportamiento en `app.js`:**
- **Pestañas:** un solo listener de `click` en el tablist que actúa sobre `ev.target.closest('[role="tab"]')`. Al activar una pestaña, consulta las pestañas en ese momento (`querySelectorAll('[role="tab"]')`) y no usa una lista guardada al inicio.
- **`mostrarPestanaDron()`:** quita `hidden` de `#pestana-dron`, oculta `#btn-agregar-dron` y selecciona `tab-dron`.
- **`ocultarPestanaDron()`:** pausa la ejecución, oculta `#pestana-dron`, muestra «+ Dron» y selecciona `tab-automata`.
- **Fuente:** `const fuenteEjecucion = new DemoEjecucion(); // QUITAR-DEMO: usar aquí el intérprete de Juan`. Después, `$('dron-aviso').hidden = !fuenteEjecucion.esDemo`.
- **`ejecutarDesdeInicio()`** (lo usa `#btn-ejecutar`): llama `mostrarPestanaDron()`, después `detenerEjecucion()` y luego `reanudarEjecucion()`.
- **`#btn-dron-ejecutar`:** alterna entre pausar y reanudar; si la fuente ya terminó, empieza desde el inicio. El texto cambia entre «▶ Ejecutar» y «⏸ Pausar», con `aria-pressed`.
- **`pasoEjecucion()`:** toma un evento, lo pasa a `vistaDron.actualizar` y detiene el temporizador si el `tipo` es `error_ejecucion` o `fin_ejecucion`.
- **`detenerEjecucion()`:** limpia el temporizador, llama `fuenteEjecucion.reiniciar()` y `vistaDron.reiniciar()`, y restaura el botón.
- **Temporizador:** usa un `setTimeout` encadenado a `INTERVALO_EJECUCION_MS = 900`. Hay un solo temporizador a la vez (se limpia antes de crear otro). Es independiente del temporizador del análisis léxico.

**`VistaDron.actualizar(evento)`:**
- **Panel:** se arma con `datosPanel(evento.variables)`. Las barras usan `width: porcentaje%`, con las clases de estado `dron-bien`, `dron-alerta` y `dron-sin-dato`.
- **Dron y agua:** el grupo del dron se traslada a `profundidadAY(profundidad)` con una transición CSS de 600 ms. La capa de oscuridad usa `opacity: oscuridadAgua(...) * 0.6`.
- **Acciones:** si `evento.accion` existe, reinicia la animación de la acción (quitar clase, forzar reflow, poner clase) con `--intensidad` y `--angulo`. En `AVANZAR`, las capas suman un desplazamiento proporcional a la intensidad: la cercana se mueve 3 veces más que la lejana y la media 2 veces.
- **Salidas:** en `salida`, agrega una línea a la terminal y la desplaza al final.
- **Errores:** en `error_ejecucion`, agrega una línea roja «Línea N: descripción» y pone la instrucción en rojo (`dron-instruccion-error`).
- **Fin:** en `fin_ejecucion`, agrega «— Programa terminado —».
- **Línea de instrucción:** siempre muestra `textoInstruccion(evento)`.

**CSS:**
- Las animaciones decorativas (rayos, algas, flotación) van en `@media (prefers-reduced-motion: no-preference)`.
- La escena tiene `width: 100%` y `height: auto`.

- [ ] **Step 1: Implementar `src/vistas/dron.js` y los estilos**, con el encabezado al estilo de `diagrama.js`. Todos los nodos SVG se crean con `document.createElementNS`.
- [ ] **Step 2: Cambiar `index.html` y `src/app.js`** según lo de arriba.
- [ ] **Step 3: Pruebas automáticas siguen verdes** — `npm test` → PASS, 0 fallos.
- [ ] **Step 4: Revisión en el navegador** (`http://127.0.0.1:8765/index.html`, Chrome sin ventana, con eventos reales de mouse y teclado):
  1. Al cargar no hay pestaña Dron y se ve «+ Dron». No hay errores de consola ni de red.
  2. «+ Dron» agrega la pestaña y la selecciona, «+ Dron» desaparece y el aviso de demostración es visible con el texto exacto.
  3. «–» oculta la pestaña, selecciona Autómata y pausa. Con «+ Dron» vuelve con el mismo estado, y «Paso» continúa desde donde quedó.
  4. «▶ Ejecutar», el principal, abre la pestaña y corre hasta el final: 45 eventos, la terminal con 2 líneas más «— Programa terminado —», y el dron a 61 m (más abajo de la línea de 60 m). Pulsarlo de nuevo a mitad reinicia, sin duplicar el ritmo (se mide el tiempo entre pasos: unos 900 ms).
  5. «Paso», «⏸ Pausar» y «⏹ Detener» funcionan. Con Detener, la terminal se vacía y el dron vuelve a la superficie.
  6. A mitad de la ejecución, «Paso: carácter», → y ↓ siguen avanzando el análisis léxico. «Reiniciar» del léxico no detiene al dron.
  7. Con un evento falso `error_ejecucion` (llamando a `vistaDron.actualizar` desde la consola), aparece una línea roja y la instrucción en rojo. Con un evento sin variables, las barras muestran «—».
  8. A 800 px de ancho no hay desborde horizontal y la escena escala. Con `prefers-reduced-motion: reduce` emulado, no hay animaciones decorativas activas.
  9. Las capturas de la escena en `DESCENDER`, `ESCANEAR` y `AVANZAR` se ven bien.
  10. Todo lo anterior del proyecto sigue funcionando: las comprobaciones del editor y la verificación completa de la página.
- [ ] **Step 5: Documentación**
  - En `README.md`: la fila «Simulador del dron (Carlos)» pasa a ✅ (con demostración provisional), se agregan los archivos nuevos a la estructura y una sección corta «Pendiente para Juan» con los 4 pasos para quitar la demo.
  - En `docs/contrato-json.md`: en la sección 4, los campos `paso`, `accion` y `condicion`, con `MOSTRAR` como un solo evento `salida`. En la sección 5.1, el objeto `dron` se reemplaza por el campo `accion` (propuesta de Carlos, pendiente de acuerdo). Y la sección «Pendiente para Juan».
- [ ] **Step 6: Commit** — omitido.
