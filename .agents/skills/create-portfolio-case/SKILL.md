---
name: create-portfolio-case
description: Crear o actualizar casos de éxito bilingües del portfolio, generar portadas en perspectiva con profundidad de campo y preparar capturas y logos de cliente. Usar cuando el usuario entregue imágenes o información de un proyecto para crear o actualizar una entrada de `src/data/projects.json` a partir de `docs/case-template.json`.
---

# Crear un caso de portfolio

Convertir la información y las imágenes entregadas por el usuario en un caso completo, bilingüe y listo para producción. Trabajar dentro del repositorio actual y tratar `docs/case-template.json` como contrato editorial.

## 1. Inspeccionar antes de editar

1. Localizar la raíz que contiene `docs/case-template.json`.
2. Leer completos:
   - `docs/case-template.json`.
   - `src/content.config.ts`.
   - `src/data/projects.json`.
   - `CLAUDE.md`, si existe.
3. Inspeccionar las imágenes y logos entregados; obtener formato, dimensiones y peso.
4. Revisar `ProjectCard.astro` y `ProjectDetail.astro` solo si el schema o la presentación no están claros.

No modificar la plantilla. Usarla para construir la entrada real, pero tomar `src/content.config.ts` como autoridad para campos opcionales más nuevos que todavía no estén documentados en la plantilla.

## 2. Elegir el espacio del caso

- Contar los casos destacados y respetar el presupuesto de la grilla documentado por el proyecto.
- No borrar un caso real para abrir espacio.
- Los tres casos actuales son `secondary` y cierran una fila de tres columnas en desktop. Si sumar otro caso rompe la composición solicitada, pedir una decisión antes de cambiar tiers u orden.
- Crear un `id` único, descriptivo y en kebab-case.

## 3. Redactar el contenido

- Completar todos los textos visibles como pares `{ es, en }`.
- Escribir primero una versión española natural y concisa; traducirla al inglés sin literalidad torpe.
- Mantener `summary` en una oración apta para la tarjeta.
- Organizar el detalle, cuando la información lo permita, en:
  1. problema o punto de partida;
  2. solución o implementación;
  3. trazabilidad, proceso o decisiones relevantes;
  4. resultado.
- Elegir `axis` únicamente entre `engineering`, `motion` y `ops`, según el trabajo predominante.
- Usar `roles` para las disciplinas realmente ejercidas.
- Incluir en `facts` rol, stack, alcance, flujo o duración solo cuando estén respaldados por la información recibida.
- Usar métricas únicamente si el usuario dio el dato. No inventar porcentajes, ahorros, tiempos ni resultados.
- Si un dato imprescindible como el año no puede inferirse con seguridad, pedirlo. Resolver por criterio editorial cualquier detalle no crítico.

## 4. Preparar las imágenes

- Usar la imagen principal como base del `poster`. Para una portada nueva a partir de una captura plana, aplicar perspectiva y profundidad de campo con la herramienta local `scripts/render-cover.mjs`. Si la imagen ya tiene el efecto o el usuario quiere conservar el encuadre original, usar `scripts/optimize-image.mjs`.
- Incorporar las imágenes restantes en `detail.gallery`, en el orden entregado, con su encuadre recto y nítido para que se pueda leer el trabajo.
- Escribir `alt` descriptivo en español e inglés. Añadir `caption` solo cuando aporte contexto; no repetir el título.
- Dejar dos capturas normales como pareja para que compartan fila cuando haya espacio. Una captura única ya ocupa el ancho disponible. Reservar `wide: true` para una pieza de una galería con varias capturas que necesite las dos columnas para leerse bien.
- Generar nombres en kebab-case dentro de `public/media/`, con el cliente y la función de la imagen.
- Conservar los originales en `procesar/` y publicar el poster y cada captura raster como WebP de 1920×1080.

### Portada en perspectiva

```powershell
node .agents/skills/create-portfolio-case/scripts/render-cover.mjs 'procesar/casos/cliente/captura.png' 'public/media/cliente-portada.webp' --zoom=0.56
```

La herramienta inclina la captura en perspectiva y desenfoca de forma gradual a ambos lados del foco según la profundidad del plano. Exporta directamente el WebP canónico de 1920×1080. Partir de `--zoom=0.56` para que la página se reconozca incluso con el recorte de tarjeta. Los bordes negros del plano pueden quedar a la vista. Para iterar, renderizar a un archivo de prueba con otro nombre y revisar el resultado antes de exportar la portada definitiva. Usar `--help` para ver los rangos y valores iniciales.

- Probar `--roll=12` o cambiar el signo de `--yaw` para variar la dirección de la diagonal. Bajar la magnitud de `--pitch` cuando el ángulo recorte demasiado.
- Ajustar `--center-x`, `--center-y` y `--zoom` para componer alrededor del fragmento principal. Revisar el encuadre con el recorte y el degradado que aplica la tarjeta. Dejar el fragmento reconocible en la parte que se ve por encima del texto.
- Mover `--focus` entre 0 (cerca) y 1 (lejos) hasta que ese fragmento quede nítido. Ampliar `--focus-width` o bajar `--blur` si se pierde demasiado detalle.

### Optimización y tamaños de tarjeta

Usar el optimizador para las capturas de galería y las portadas que ya llegan encuadradas:

```powershell
node .agents/skills/create-portfolio-case/scripts/optimize-image.mjs <entrada> <salida.webp>
```

El optimizador limita el ancho a 1920 px y usa calidad 82 de forma predeterminada. Si la fuente no está en 16:9, resolver el encuadre antes y comprobar las dimensiones de salida, porque el sitio asume 1920×1080.

- Para cada WebP canónico publicado, generar también las dos variantes que consume la grilla. No agregar estos campos al schema: `ProjectCard.astro` deriva sus URLs automáticamente.

```powershell
node .agents/skills/create-portfolio-case/scripts/optimize-image.mjs public/media/nombre.webp public/media/nombre-card-640.webp --width 640
node .agents/skills/create-portfolio-case/scripts/optimize-image.mjs public/media/nombre.webp public/media/nombre-card-960.webp --width 960
```

- La tarjeta también rota las capturas de `detail.gallery`. Para sostener el efecto en toda la rotación, renderizar cada captura plana a un WebP temporal con `render-cover.mjs` y usar ese resultado como entrada para sus dos variantes `-card`. El WebP canónico de cada captura se publica en plano para la ficha del caso.
- Al reemplazar WebP publicados con los mismos nombres, añadir o actualizar `?v=…` en las URLs afectadas. La tarjeta conserva esa versión al derivar los `srcset`. Para comprobar los archivos físicos, usar la ruta hasta `.webp`.

### Logos de cliente

- Si el usuario entrega uno o más logos y el schema expone `detail.clientLogos`, incorporarlos allí; no relegarlos a la galería.
- Conservar SVG como vector y publicarlo en `public/media/logos/` con un nombre kebab-case. Convertir a WebP únicamente los logos raster.
- Cada entrada usa `{ "src": "/media/logos/cliente.svg", "alt": "Nombre del cliente" }`. `alt` es un nombre propio sin par bilingüe.
- No inventar variantes ni separar un lockup en piezas salvo que los archivos entregados ya las incluyan.
- Omitir `clientLogos` cuando no haya recursos de marca; el schema lo completa como arreglo vacío.

## 5. Integrar el caso

- Actualizar solo la entrada elegida de `src/data/projects.json`.
- Mantener el JSON en UTF-8 y preservar caracteres españoles; comprobar que no aparezcan `?` de reemplazo.
- No añadir `_readme` ni campos ajenos al schema.
- Omitir `video` y `link` si el usuario no los proporcionó.
- Incluir `detail.clientLogos` cuando el usuario haya entregado logos y el schema lo admita.
- Evitar duplicar el poster en la galería salvo que el usuario lo pida.
- No cambiar componentes, estilos o rutas salvo que el nuevo contenido lo exija realmente.

## 6. Validar

1. Parsear `src/data/projects.json` y confirmar que el nuevo `id`, el poster, la galería, cada par `*-card-640.webp` / `*-card-960.webp` y cada `clientLogos[].src` existen.
2. Ejecutar `npm run test`.
3. Ejecutar `npm run check`.
4. Ejecutar `npm run build`.
5. Confirmar en `dist/index.html` que aparecen el `data-case`, las rutas WebP y los textos con Unicode correcto.
6. Revisar `git diff --check` y el diff del caso; no mezclar cambios ajenos.

Entregar un resumen breve con el slug creado o reemplazado, las imágenes y logos publicados, la reducción de peso y el estado de las validaciones.
