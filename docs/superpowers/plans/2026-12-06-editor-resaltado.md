# Editor con resaltado y análisis en vivo — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar el `<textarea>` simple de la página por un editor que colorea el código con los tokens del motor y muestra el análisis paso a paso (gris lo no leído, cursor de lectura, lexema en construcción, errores subrayados).

**Architecture:** Una función pura (`src/vistas/tramos.js`) convierte "texto + tokens + errores + posición de lectura" en una lista de tramos con clases CSS; se prueba en Node. Una vista DOM (`src/vistas/editor.js`, clase `VistaEditor`) dibuja esos tramos en un `<pre>` detrás de un `<textarea>` transparente y sigue el mismo patrón `actualizar(evento)` que las demás vistas. `src/app.js` usa la vista en lugar de manejar el `<textarea>` directamente.

**Tech Stack:** JavaScript con módulos ES nativos en el navegador, sin librerías ni compilación; pruebas con `node:test` (`npm test`, Node 20+).

**Spec:** `docs/superpowers/specs/2026-12-06-editor-resaltado-design.md`

## Global Constraints

- Sin librerías, sin CDN de código, sin paso de compilación. Solo HTML, CSS y JS nativos.
- Debe funcionar sin internet (si JetBrains Mono no carga, ambas capas usan la misma fuente de respaldo).
- No se modifica nada de `src/lexico/` ni `src/contrato.js`.
- Conservar lo nativo del `<textarea>`: deshacer, selección, copiar/pegar.
- Colores de estado: cursor y lexema en construcción con `--activo` / `--activo-suave`; error con `--error`.
- Cada color de categoría debe tener contraste ≥ 4.5:1 sobre `#fff`.
- Textos de interfaz y comentarios del código en español, con el estilo de encabezado de los archivos existentes.
- **No hacer commit sin el OK explícito de Carlos.** Cada paso "Commit" se le pregunta antes.

## Review Focus

1. **Texto que termina en `\n` o con líneas muy largas:** el `<pre>` debe mostrar la última línea vacía y el desplazamiento horizontal debe seguir al `<textarea>`; si no, las capas se desalinean. (Revisión manual, Tarea 2, paso 6.)
2. **Tab con el editor bloqueado:** `setRangeText` funciona aunque el `<textarea>` sea `readOnly`; el manejador de Tab debe no hacer nada en modo análisis. (Tarea 2, paso 6.)
3. **Atajos ← → ↓ con el foco dentro del editor bloqueado:** deben avanzar el análisis, porque el usuario no puede escribir ahí. (Tarea 2, paso 6.)
4. **Código pegado con `\r\n`:** las columnas del motor cuentan `\r`; la conversión línea/columna → índice debe coincidir. (Tarea 1, prueba `\r\n`.)
5. **Texto vacío y errores al final del archivo sin salto de línea** (`"Hola` como última línea). (Tarea 1, pruebas de vacío y de E03 al final.)

---

### Task 1: Tramos de resaltado (lógica pura)

**Files:**
- Create: `src/vistas/tramos.js`
- Test: `pruebas/tramos.test.js`

**Interfaces:**
- Consumes: `analizar(fuente)` y `Analizador` de `src/lexico/escaner.js`; `grupoDeReservada(lexema)` de `src/lexico/tokens.js`. Tokens `{ codigo, clasificacion, lexema, linea, columna }` y errores `{ codigo, tipo, lexema, linea, columna }` (línea y columna desde 1; la columna cuenta cada carácter salvo `\n`, incluido `\r`).
- Produces:
  - `claseDeToken(token) -> string[]`
  - `estadoLectura(evento) -> { leidoHasta: number, lexema: { desde: number, hasta: number } | null, cursor: number } | null`
  - `calcularTramos(fuente, { tokens, errores, lectura = null }) -> Tramo[]`
  - `Tramo = { desde: number, texto: string, clases: string[], titulo: string | null, sintetico: boolean }`

Reglas fijadas:

| Token | `claseDeToken` |
|---|---|
| T01 | `['tk-reservada', 'tk-' + grupoDeReservada(lexema)]` → `tk-estructura`, `tk-tipos`, `tk-control`, `tk-acciones` |
| T02 | `['tk-identificador']` |
| T03, T04 | `['tk-numero']` |
| T05 | `['tk-cadena']` |
| T06, T07, T08 | `['tk-operador']` |
| T09, T10, T11 | `['tk-delimitador']` |
| T12 | `['tk-comentario']` |

- Título de un tramo de token: `` `${codigo} · ${clasificacion}` `` (p. ej. `T07 · Operador relacional`). De un error: `` `${codigo} · ${tipo}` `` con clase `tk-error`.
- `estadoLectura` (misma lógica que `src/vistas/cinta.js`):
  - `inicio` → `{ leidoHasta: 0, lexema: null, cursor: 0 }`
  - `espacio` → `{ leidoHasta: indice + 1, lexema: null, cursor: indice }`
  - `transicion` → `{ leidoHasta: indice + 1, lexema: { desde: indice + 1 - lexemaParcial.length, hasta: indice + 1 }, cursor: indice }`
  - `token`, o `error` con `afd` ≠ null → `{ leidoHasta: indice, lexema: null, cursor: indice }` (el carácter de anticipación no se consumió)
  - `error` con `afd === null` (E01) → `{ leidoHasta: indice + 1, lexema: null, cursor: indice }`
  - `fin` → `null` (todo coloreado, sin cursor)
- `calcularTramos`:
  - Cada carácter recibe las clases del token o error que lo cubre (índice = inicio de su línea + columna − 1; largo = `lexema.length`).
  - Con `lectura`: los caracteres con índice ≥ `leidoHasta` llevan `no-leido`; los de `[lexema.desde, lexema.hasta)` llevan `en-lexema`; el de `cursor` lleva `cursor`.
  - Si `cursor` cae en `\n` o en `fuente.length`, se inserta antes de esa posición un tramo `{ texto: ' ', clases: ['cursor'], sintetico: true }`.
  - Se agrupan los caracteres consecutivos con mismas clases y título.
  - La concatenación de los `texto` no sintéticos es exactamente `fuente`.

- [ ] **Step 1: Escribir las pruebas que fallan** en `pruebas/tramos.test.js` (mismo estilo y helper `leer()` que `pruebas/lexico.test.js`):

```js
const texto = (tramos) => tramos.filter((t) => !t.sintetico).map((t) => t.texto).join('');
const tramoDe = (tramos, lexema) => tramos.find((t) => t.texto === lexema);
const colorear = (fuente) => calcularTramos(fuente, analizar(fuente));

test('los tramos reconstruyen el texto exacto', () => {
  for (const f of ['programa_4_1.aqua', 'errores_lexicos.aqua', 'operadores.aqua']) {
    const fuente = leer(f);
    assert.equal(texto(colorear(fuente)), fuente);
  }
});
test('clases por categoría', () => {
  const t = colorear('INICIO ENTERO potencia = 6; REAL b = 92.5; SI (b <= 2) "Hola" // nota');
  assert.deepEqual(tramoDe(t, 'INICIO').clases, ['tk-reservada', 'tk-estructura']);
  assert.deepEqual(tramoDe(t, 'ENTERO').clases, ['tk-reservada', 'tk-tipos']);
  assert.deepEqual(tramoDe(t, 'SI').clases, ['tk-reservada', 'tk-control']);
  assert.deepEqual(tramoDe(t, 'potencia').clases, ['tk-identificador']);
  assert.deepEqual(tramoDe(t, '92.5').clases, ['tk-numero']);
  assert.deepEqual(tramoDe(t, '"Hola"').clases, ['tk-cadena']);
  assert.deepEqual(tramoDe(t, '<=').clases, ['tk-operador']);
  assert.deepEqual(tramoDe(t, ';').clases, ['tk-delimitador']);
  assert.deepEqual(tramoDe(t, '// nota').clases, ['tk-comentario']);
  assert.equal(tramoDe(t, '<=').titulo, 'T07 · Operador relacional');
});
test('acciones del dron', () => {
  assert.deepEqual(tramoDe(colorear('DESCENDER(6);'), 'DESCENDER').clases, ['tk-reservada', 'tk-acciones']);
});
test('errores: clase tk-error y título con código y tipo', () => {
  const t = colorear('x = 3.4.5;');
  assert.deepEqual(tramoDe(t, '3.4.5').clases, ['tk-error']);
  assert.equal(tramoDe(t, '3.4.5').titulo, 'E05 · Número mal formado');
});
test('E03 al final del archivo sin salto de línea', () => {
  const t = colorear('MOSTRAR("Hola');
  assert.equal(tramoDe(t, '"Hola').titulo, 'E03 · Cadena sin cerrar');
});
test('acentos: dentro de cadena es T05, fuera es E01', () => {
  const t = colorear('"Misión" á');
  assert.deepEqual(tramoDe(t, '"Misión"').clases, ['tk-cadena']);
  assert.deepEqual(tramoDe(t, 'á').clases, ['tk-error']);
});
test('finales de línea \\r\\n: índices correctos', () => {
  const t = colorear('ENTERO x;\r\nREAL y;');
  assert.equal(tramoDe(t, 'REAL').desde, 11);
});
test('texto vacío', () => {
  assert.deepEqual(colorear(''), []);
  const t = calcularTramos('', { tokens: [], errores: [], lectura: { leidoHasta: 0, lexema: null, cursor: 0 } });
  assert.deepEqual(t.map((x) => [x.texto, x.clases, x.sintetico]), [[' ', ['cursor'], true]]);
});
```

Pruebas de `estadoLectura` con `new Analizador('x <= 2.5;').ejecutarTodo()`:
- evento `inicio` → `{ leidoHasta: 0, lexema: null, cursor: 0 }`
- `espacio` en índice 1 → `{ leidoHasta: 2, lexema: null, cursor: 1 }`
- primera `transicion` con `lexemaParcial === '<'` → `{ leidoHasta: 3, lexema: { desde: 2, hasta: 3 }, cursor: 2 }`
- `token` con lexema `<=` → `{ leidoHasta: 4, lexema: null, cursor: 4 }`
- `fin` → `null`
- en `'@x'`, el primer `error` → `{ leidoHasta: 1, lexema: null, cursor: 0 }`

Pruebas del análisis parcial:
- `calcularTramos('ab cd', { tokens: [], errores: [], lectura: { leidoHasta: 3, lexema: { desde: 3, hasta: 4 }, cursor: 3 } })`: los caracteres 0–2 no tienen `no-leido`; el tramo `'c'` tiene `['en-lexema', 'cursor', 'no-leido']` en cualquier orden (comparar ordenado); `'d'` tiene `['no-leido']`.
- Cursor sobre `\n`: en `'a\nb'` con `cursor: 1`, hay un tramo sintético `' '` con `cursor` justo antes del tramo que contiene `\n`, y `texto(t) === 'a\nb'`.

- [ ] **Step 2: Verificar que fallan**

Run: `npm test`
Expected: FAIL en `pruebas/tramos.test.js` (no existe `src/vistas/tramos.js`); las 31 pruebas existentes siguen pasando.

- [ ] **Step 3: Implementar `src/vistas/tramos.js`** con las tres funciones y las reglas de arriba. Enfoque: un arreglo de clases y título por carácter, luego agrupar consecutivos iguales. Sin acceso al DOM (debe importarse en Node).

- [ ] **Step 4: Verificar que pasan**

Run: `npm test`
Expected: PASS, 31 pruebas previas más las nuevas, 0 fallos.

- [ ] **Step 5: Commit (con OK de Carlos)**

```bash
git add src/vistas/tramos.js pruebas/tramos.test.js
git commit -m "Editor: cálculo de tramos de resaltado a partir de tokens y eventos"
```

---

### Task 2: VistaEditor montada en la página

**Files:**
- Create: `src/vistas/editor.js`
- Modify: `estilos/vistas.css` (variables `--tk-*` en `:root` y estilos del editor)
- Modify: `estilos/app.css:74-103` (quitar reglas de `.medianil` y `#codigo`; conservar el tamaño del contenedor `.editor`)
- Modify: `index.html:42-45` (el contenedor queda `<div class="editor" id="editor"></div>`; la vista crea su interior)
- Modify: `src/app.js` (usar la vista; ver paso 4)
- Modify: `README.md` (tabla de estado y estructura) y `docs/contrato-json.md` sección 6 (cómo montar `VistaEditor`)

**Interfaces:**
- Consumes: `calcularTramos`, `estadoLectura` (Tarea 1); `analizar` de `src/lexico/escaner.js`.
- Produces:
  - `new VistaEditor(contenedor, { alCambiar = () => {} } = {})`
  - `get texto(): string` / `set texto(valor: string)` (al asignar, recolorea)
  - `modoAnalisis(): void` — `readOnly = true`, clase `analizando` en el contenedor
  - `modoEdicion(): void` — `readOnly = false`, quita `analizando`, recolorea con `analizar(texto)`
  - `actualizar(evento): void` — dibuja con `calcularTramos(texto, { tokens: evento.tokens, errores: evento.errores, lectura: estadoLectura(evento) })`, marca en el medianil las líneas de `evento.errores` y desplaza la vista para que el cursor quede visible
  - `irA(error): void` — selecciona el lexema del error en el `<textarea>` (lógica actual de `irALinea` en `app.js`)

Estructura DOM que crea la vista dentro del contenedor:

```
div.editor  (contenedor recibido)
├── pre.editor-medianil  [aria-hidden]         números de línea, .con-error en líneas con error
└── div.editor-capas                            grid de una sola celda, ambas capas en grid-area 1 / 1
    ├── pre.editor-resaltado [aria-hidden]      <span class="…" data-titulo="…"> por tramo
    └── textarea.editor-texto                   spellcheck=false, autocomplete=off, aria-label="Código AquaScript"
```

- [ ] **Step 1: Estilos en `estilos/vistas.css`**
  - Variables en `:root`: `--tk-estructura`, `--tk-tipos`, `--tk-control`, `--tk-acciones`, `--tk-identificador`, `--tk-numero`, `--tk-cadena`, `--tk-operador`, `--tk-delimitador`, `--tk-comentario`. Tonos a criterio, con contraste ≥ 4.5:1 sobre `#fff`; no usar ámbar ni rojo (reservados para estados).
  - `.tk-reservada` en negrita; `.tk-comentario` en cursiva.
  - `.tk-error`: `text-decoration: underline wavy var(--error)`.
  - `.no-leido`: `opacity: 0.35`.
  - `.en-lexema`: fondo `--activo-suave` con contorno `--activo`.
  - `.cursor`: fondo `--activo`.
  - `.editor-resaltado` y `.editor-texto` con **idénticos** `font-family: var(--fuente-codigo)`, `font-size`, `line-height`, `padding`, `tab-size: 4`, `white-space: pre`, `border: 0`, `margin: 0`; los valores actuales de `#codigo` (0.92rem, 1.5, `0.6rem 0.5rem`).
  - `.editor-texto`: `color: transparent; caret-color: var(--tinta); background: transparent; resize: none; overflow: auto`.
  - `.editor-resaltado`: `overflow: hidden`.
  - `.analizando .editor-texto`: `caret-color: transparent`.
  - Mover aquí las reglas de `.medianil` de `app.css` como `.editor-medianil`.

- [ ] **Step 2: Implementar `src/vistas/editor.js`**, con encabezado como en `cinta.js`. Comportamiento interno:
  - En `input`: recolorear con `analizar(texto)` y llamar `alCambiar()`.
  - En `scroll` del `<textarea>`: copiar `scrollTop` y `scrollLeft` a `.editor-resaltado`, y `scrollTop` al medianil.
  - Si el texto termina en `\n`, agregar un espacio al final del `<pre>` para que la última línea vacía ocupe altura.
  - **Tab:** inserta 4 espacios solo si `!readOnly`; Esc quita el foco (como hoy).
  - **Tooltip:** en `mousemove` sobre el contenedor, usar `document.elementsFromPoint(x, y)` para hallar el `span[data-titulo]` bajo el `<textarea>` y copiar su `data-titulo` a `textarea.title` (vacío si no hay).
  - Números de línea con `.con-error` según los errores del último dibujo.

- [ ] **Step 3: Cambiar `index.html:42-45`** por `<div class="editor" id="editor"></div>` y quitar de `estilos/app.css` las reglas de `.medianil`, `#codigo` y `#codigo:focus-visible` (el foco pasa a `.editor-texto:focus-visible` en `vistas.css`).

- [ ] **Step 4: Conectar en `src/app.js`**
  - Quitar `codigo`, `medianil`, `pintarMedianil`, `irALinea` y los listeners `input`/`scroll`/`keydown` del `<textarea>`.
  - Agregar `vistas.editor = new VistaEditor($('editor'), { alCambiar })`, donde `alCambiar` hace lo que hoy hace el listener `input` (marcar `codigoCambio`, detener la reproducción, habilitar pasos y poner el mensaje de estado).
  - `VistaErrores` recibe `(error) => vistas.editor.irA(error)`.
  - `preparar()` usa `vistas.editor.texto` y llama `vistas.editor.modoAnalisis()`.
  - `aplicar()` llama `vistas.editor.actualizar(e)`; si `analizador.terminado`, después llama `vistas.editor.modoEdicion()`.
  - `reiniciar()` llama `vistas.editor.modoEdicion()`.
  - `cargarEjemplo()` asigna `vistas.editor.texto`.
  - Atajos globales: ignorar la tecla si `ev.target` es `input`, `select` o un `textarea` **sin** `readOnly`.

- [ ] **Step 5: Pruebas automáticas siguen verdes**

Run: `npm test`
Expected: PASS, 0 fallos.

- [ ] **Step 6: Revisión manual en el navegador** (`npx serve .`), junto con Carlos:
  1. Con `programa_4_1.aqua`, los colores corresponden a cada categoría; al escribir al final de la línea más larga y al desplazarse en vertical y horizontal, el texto coloreado y el cursor de escritura siguen alineados.
  2. Agregar una línea vacía al final: sigue alineado.
  3. «Paso: carácter» varias veces: lo no leído en gris, el cursor ámbar avanza, el lexema crece en el recuadro y al aceptarse toma su color.
  4. Durante el análisis no se puede escribir, Tab no inserta espacios, y → / ↓ avanzan aunque el foco esté en el editor.
  5. Con `errores_lexicos.aqua` y «Analizar todo»: subrayado ondulado en los 7 errores y números de línea marcados; clic en un error del panel selecciona su lexema.
  6. El mouse sobre `<=` muestra `T07 · Operador relacional`.
  7. «Reiniciar» y al terminar el análisis: se puede volver a escribir.
  8. Sin conexión (DevTools → Offline, recargar): las capas siguen alineadas.

- [ ] **Step 7: Actualizar documentación**
  - En `README.md`: fila "Editor con resaltado y análisis en vivo (Carlos)" ✅ en la tabla de estado y `editor.js`/`tramos.js` en la estructura.
  - En `docs/contrato-json.md` sección 6: cómo montar `VistaEditor` (constructor con `alCambiar`, `actualizar(evento)`, `modoAnalisis`/`modoEdicion`, `irA`).

- [ ] **Step 8: Commit (con OK de Carlos)**

```bash
git add src/vistas/editor.js estilos/vistas.css estilos/app.css index.html src/app.js README.md docs/contrato-json.md
git commit -m "Editor con resaltado y análisis en vivo sobre el textarea"
```
