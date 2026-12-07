# AnalizadorL-xico_AquaScript

Se desarrollará un analizador léxico para la exposición de proyectos dentro del Instituto Tecnológico de Nuevo León con la capacidad de mostrar el proceso detrás de los autómatas para resolver un caso en especifico.

**Lenguajes y Autómatas I · Actividad 4.2 · Equipo 1 · Grupo 6AA**
Angel Santiago Moreno Alvarado · Alexander Tiburcio Hilario · Carlos Alexis Rodríguez Sánchez · Juan Alonso Alejandro Díaz

AquaScript es un lenguaje para controlar un dron submarino. Este proyecto es una aplicación web (HTML + JavaScript, sin compilación) que analiza código AquaScript paso a paso, muestra los autómatas finitos en funcionamiento y simula el dron.

## Estado

| Módulo | Estado |
|---|---|
| Especificación léxica revisada (tokens, reservadas, errores) | ✅ |
| 4 AFD como datos + escáner paso a paso | ✅ |
| Contrato JSON back-end → front-end | ✅ propuesta v0.1 |
| Pruebas automatizadas del léxico | ✅ |
| Vistas: diagrama de estados, tabla δ, cinta, traza, tokens y errores | ✅ |
| Página provisional para probar las vistas (`index.html`) | ✅ |
| Parser descendente e intérprete | ⏳ |
| Editor con resaltado y análisis en vivo (Carlos) | ✅ |
| Simulador del dron, escena 2.5D (Carlos) | ✅ con demostración provisional (ver abajo) |

## Estructura

```
index.html               Página provisional (editor con resaltado + vistas del motor)
favicon.svg              Ícono de la pestaña
estilos/                 vistas.css (componentes) y app.css (página provisional)
src/
  app.js                 Conecta el motor con las vistas en la página provisional
  contrato.js            Tipos de evento y forma del JSON de estado
  lexico/
    tokens.js            18 reservadas, tokens T01–T12, errores E01–E06
    clases.js            Clasificación de caracteres
    afd.js               Los 4 AFD (δ, estados, coordenadas para SVG)
    escaner.js           Escáner paso a paso (generador) + clase Analizador
  vistas/                diagrama.js, tabla-delta.js, cinta.js, traza.js, resultados.js,
                         editor.js (editor con resaltado) y tramos.js (su lógica, probada en Node),
                         dron.js (simulador del dron) y dron-calculos.js (su lógica, probada en Node)
  dron/
    demo.js              PROVISIONAL: ejecución de ejemplo del programa 4.1 (se quita con el intérprete)
    manual.js            Botones del control manual (eventos con la forma del contrato)
    potencia-codigo.js   Leer y reescribir «ENTERO potencia = N;» para el deslizador
ejemplos/                Programas .aqua de prueba
pruebas/                 Pruebas automatizadas (node:test)
herramientas/            demo.js (análisis en consola), generar-tablas.js (tablas δ del doc)
docs/
  especificacion-lexica.md   Tabla de tokens, equivalencias con la 4.1, tablas δ
  contrato-json.md           Acuerdo de intercambio con el front-end
```

## Uso

Requiere [Node.js](https://nodejs.org) 20 o superior (solo para pruebas y demo; la aplicación correrá en el navegador).

```bash
npm test                                         # corre todas las pruebas
node herramientas/demo.js ejemplos/programa_4_1.aqua
node herramientas/demo.js ejemplos/errores_lexicos.aqua
```

### Ver la interfaz en el navegador

Los módulos de JavaScript no cargan si `index.html` se abre con doble clic. Usa un servidor local:

- **VS Code:** instala la extensión *Live Server*, clic derecho en `index.html` → *Open with Live Server*.
- **Terminal:** `npx serve .` (o `python -m http.server`) en la carpeta del proyecto y abre la dirección que indique.

Controles: *Paso: carácter* (tecla →), *Paso: token* (tecla ↓), *Reproducir* con velocidad ajustable, *Analizar todo* y *Reiniciar*.

**Simulador del dron:** la pestaña «Dron» está oculta por defecto; aparece con «+ Dron» (y se oculta con «–») o con «▶ Ejecutar», que además corre el programa. Dentro de la pestaña: *Ejecutar/Pausar*, *Paso* (una instrucción) y *Detener*. Mientras se ejecuta, la línea en curso se marca en el editor (por ahora solo si el código es el del programa 4.1; ver abajo).

**Control manual:** botones *Descender*, *Ascender*, *Avanzar*, *Flotar* y *Escanear 90°* para mover el dron sin programa (bajan y suben tantos metros como la potencia y gastan batería; *Detener* recarga). El deslizador **Potencia** (0–10) reescribe la línea `ENTERO potencia = …;` del editor, así la siguiente ejecución usa ese valor sin escribir el código a mano. Con un programa en curso, el control manual se desactiva. Si cambias un AFD en `afd.js`, regenera las tablas de la documentación con `node herramientas/generar-tablas.js`.

### Pendiente para Juan: demostración del dron

El parser y el intérprete aún no existen, así que «Ejecutar» reproduce una **demostración** del programa de la Actividad 4.1 (`src/dron/demo.js`), con un aviso visible en la pestaña Dron. **Se quita cuando el intérprete esté listo:** borrar `src/dron/demo.js` y `pruebas/demo.test.js`, cambiar las dos líneas `// QUITAR-DEMO` de `src/app.js` (el `import` y la que crea la fuente) para usar el intérprete y borrar en `prepararFuente()` la que le pasa la potencia a la demo; si solo se borra el archivo, la página deja de cargar. Además, **hoy la línea en ejecución solo se marca en el editor si el código es exactamente el del programa 4.1** (si se modifica, deja de marcarse y aparece un aviso); **esto debe cambiarse cuando el intérprete funcione con cualquier código**, para marcar siempre la línea. Los pasos completos están en el [contrato, sección 7](docs/contrato-json.md#7-pendiente-para-juan-quitar-la-demostración-del-dron).

## Documentación

- [Especificación léxica revisada](docs/especificacion-lexica.md)
- [Contrato JSON con el front-end](docs/contrato-json.md)
