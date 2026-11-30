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
| Vistas: diagrama de estados, tabla δ, traza, tokens y errores | ⏳ |
| Parser descendente e intérprete | ⏳ |
| Editor y simulador del dron (Carlos) | ⏳ |

## Estructura

```
src/
  contrato.js            Tipos de evento y forma del JSON de estado
  lexico/
    tokens.js            18 reservadas, tokens T01–T12, errores E01–E06
    clases.js            Clasificación de caracteres
    afd.js               Los 4 AFD (δ, estados, coordenadas para SVG)
    escaner.js           Escáner paso a paso (generador) + clase Analizador
ejemplos/                Programas .aqua de prueba
pruebas/                 Pruebas automatizadas (node:test)
herramientas/demo.js     Ejecuta el analizador en consola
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

Para la interfaz (cuando esté lista), los módulos ES requieren abrir el proyecto con un servidor local, por ejemplo la extensión *Live Server* de VS Code o `npx serve .`.

## Documentación

- [Especificación léxica revisada](docs/especificacion-lexica.md)
- [Contrato JSON con el front-end](docs/contrato-json.md)
