# Diseño: editor con resaltado y análisis en vivo

Fecha: 2026-12-06 · Responsable: Carlos · Estado: aprobado

## Propósito

Que en la exposición se **vea el análisis léxico mientras ocurre** dentro del propio código, sincronizado con el diagrama de estados, la tabla δ y la traza (vistas de Juan). El editor deja de ser solo un lugar para escribir y pasa a "contar" el análisis.

## Metas

- Resaltado de sintaxis en vivo al escribir, calculado con el motor real (`analizar()`), no con un resaltador genérico.
- Visualización del paso a paso: texto no leído en gris, cursor de lectura, lexema en construcción, coloreado al aceptar un token y subrayado al detectar un error.
- Integrarse con el contrato JSON existente (`actualizar(evento)`), igual que las demás vistas.

## No metas

- Resaltar la línea en ejecución (llega con el intérprete).
- Autocompletado, plegado de código, búsqueda, temas oscuros.

## Anti-metas

- Romper la regla del proyecto de **no usar librerías ni compilación**.
- Depender de internet durante la exposición.
- Perder el comportamiento nativo de escritura: deshacer, selección, copiar y pegar.

## Enfoques considerados

| Enfoque | Ventajas | Desventajas | Decisión |
|---|---|---|---|
| **A. Capa `<pre>` detrás de un `<textarea>` transparente** | Sin dependencias; conserva todo lo nativo del `<textarea>` | Hay que mantener ambas capas alineadas (fuente, tamaño, scroll) | **Elegido por Carlos** |
| B. `<div contenteditable>` con `<span>` | Una sola capa | Se pierde el cursor al recolorear, el deshacer falla y pegar mete formato | Descartado |
| C. CodeMirror 6 | Editor robusto | Rompe la regla de "sin dependencias"; requiere CDN e internet | Descartado |

## Comportamiento (acordado con Carlos)

**Al escribir (fuera del análisis):** el código se ve coloreado en vivo según los tokens del motor. Los errores léxicos tienen subrayado ondulado rojo.

**En el paso a paso** (paso por carácter, por token o reproducción):
- El código aún no leído se ve **gris tenue**.
- Un **cursor de lectura** marca el carácter actual (`evento.posicion`).
- El **lexema en construcción** (`lexemaParcial`) aparece en un recuadro que crece carácter por carácter.
- Al aceptarse un token (`tipo: 'token'`), el lexema toma su **color de categoría**.
- Al detectarse un error (`tipo: 'error'`), el lexema queda con **subrayado ondulado rojo** y se marca su número de línea.
- Los comentarios (T12) se ven en **gris cursiva**: reconocidos pero descartados.
- Al terminar (`tipo: 'fin'`), todo queda coloreado.

**Bloqueo:** mientras hay un análisis en curso, el editor está en solo lectura. Para volver a editar se usa «Reiniciar». (Hoy, editar reinicia el análisis sin aviso; en una exposición eso confunde.)

**Tooltip:** al pasar el mouse sobre un lexema reconocido se muestra su código y clasificación, p. ej. `T07 · Operador relacional`.

**Se conserva** lo que ya hace la página provisional: números de línea con marca de error, clic en un error para ir a su línea y Tab que inserta 4 espacios.

## Decisiones tomadas por Claude (Carlos puede corregirlas)

- **Colores de estado:** cursor y lexema en construcción en **ámbar** (`--activo`, `--activo-suave`), el mismo color del estado activo en el diagrama, para que el público asocie editor y diagrama. Error en `--error`.
- **Colores por categoría:** reservadas por grupo (`grupoDeReservada()`: estructura, tipos, control, acciones); identificadores, números, cadenas y operadores con tonos propios, con buen contraste sobre el fondo claro actual. Se definen como variables CSS en `:root`.
- **Alineación de capas:** ambas capas usan la misma `--fuente-codigo`, tamaño, interlineado y relleno; `white-space: pre` sin ajuste de línea; el scroll del `<textarea>` se copia a la capa. Si JetBrains Mono no carga (sin internet), ambas caen a la misma fuente de respaldo y siguen alineadas.
- **Estructura del código:**
  - Nuevo módulo `src/vistas/editor.js` con la clase `VistaEditor` (`actualizar(evento)`, más métodos para modo edición/análisis).
  - La conversión "texto + tokens + errores → tramos con clase CSS" va en una función pura, separada del DOM, para poder probarla en Node.
  - Estilos en `estilos/vistas.css`, junto a las demás vistas.
  - `src/app.js` reemplaza su manejo directo del `<textarea>` por la vista.

## Pruebas

- La función pura de tramos se prueba con `node:test` en `pruebas/`, como el resto del proyecto (casos: programa de la 4.1, errores léxicos, comentarios, cadenas con acentos, finales de línea `\r\n`, estado parcial a mitad del análisis).
- La parte visual (alineación, animación, bloqueo) se revisa en el navegador con Carlos.

## Queda a criterio de quien implemente

- Paleta exacta de tonos (respetando contraste y la semántica ámbar/verde/rojo).
- Estrategia de rendimiento del recoloreado al escribir (p. ej., recolorear en cada `input`; los programas son pequeños).
