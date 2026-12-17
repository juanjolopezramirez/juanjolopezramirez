# Piezas de terceros que van dentro de la web

Lo que se baja con la web y no es nuestro. Las versiones exactas están en `package.json` y
`package-lock.json` (cada una con su huella de integridad).

## mediabunny 1.61.4 — MPL-2.0

- Para qué: armar el archivo MP4 de las animaciones de «Brand Assets» (portal → Developer-Mode).
  Solo se baja cuando alguien pide un video: va en su propio archivo (`/_astro/src.*.js`).
- Autor: Vanilagy. Código fuente: https://github.com/Vanilagy/mediabunny (la versión 1.61.4 también
  está en https://www.npmjs.com/package/mediabunny/v/1.61.4).
- Licencia: Mozilla Public License 2.0 — https://www.mozilla.org/MPL/2.0/
- Se usa **sin modificar**. Si algún día se cambia un archivo suyo, ese archivo cambiado tiene que
  publicarse también bajo MPL-2.0.

## Taller de libros (solo en el panel, nunca para quien lee la web)

- `@tiptap/*` 3.32.2 y ProseMirror (MIT): el editor, con exponentes y subíndices. https://github.com/ueberdosis/tiptap
- `@tiptap/extension-table` 3.32.2 (MIT): las tablas (filas, columnas, unir y dividir celdas, con `prosemirror-tables` por dentro). Una sola
  dependencia: fila, celda y encabezado vienen en el mismo paquete. https://tiptap.dev/docs/editor/extensions/nodes/table
- `pdfjs-dist` 6.4.299 (Apache-2.0): leer los PDF de diseño. Sus archivos de apoyo se copian a
  `public/vendor/` con `tools/copiar-pdfjs.mjs`. https://github.com/mozilla/pdf.js

- `mathlive` 0.111.1 (MIT): escribir fórmulas. Solo se baja al abrir una. https://mathlive.io
- `katex` 0.19.1 (MIT): dibujar fórmulas en la hoja y el PDF. https://katex.org

## Otros

- `@supabase/supabase-js` (MIT), `page-flip` (MIT) y `astro` (MIT): ver sus licencias en
  `node_modules/<paquete>/LICENSE`.

## La paloma del Espíritu Santo — Twemoji, CC BY 4.0

- Para qué: el dibujo del Espíritu Santo en «¿Quién habla?» (lector) y en la burbuja del Taller. Está en `src/data/trazosVoz.js`.
- Autor: Twitter, Inc. y otros colaboradores. https://github.com/jdecked/twemoji
- Licencia: https://creativecommons.org/licenses/by/4.0/ — el aviso también se publica en `public/biblia/licencia-paloma.txt`.
- Cambios: sin la rama de olivo, de un solo color, más pequeña y con las alas separadas para que aletee.

## Las Biblias del lector (`public/biblia/<versión>/`) — datos, no código

Las baja `tools/biblia.mjs` de eBible.org (formato VPL, con huella fija) y se sirven partidas por libro. Cada carpeta lleva su `indice.json` con
la licencia y, la que lo pide, un `LICENCIA.txt`.

- **Biblica® Open Nueva Biblia Viva™ (ONBV)** — © 2006, 2008 Biblica, Inc. — CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0
  El aviso exacto de Biblica, el enlace a su obra original (https://www.biblica.com y https://open.bible) y lo que este sitio cambió están en
  `public/biblia/onbv/LICENCIA.txt`. Tiene que verse junto a cada pasaje que se lea en esta versión, y quien la copie debe repartirla bajo la
  misma licencia. No se le puede poner ningún candado técnico.
- **La Biblia en Español Sencillo 2026 (BES)** — dominio público (AudioBiblia.org, vía eBible.org). La edición 2018 era CC BY 4.0: aquí solo la de 2026.
- **Santa Biblia — Reina-Valera 1909** y **World English Bible** — dominio público. «World English Bible» es marca de eBible.org: el nombre solo
  vale si el texto no se cambia (aquí no se cambia).
