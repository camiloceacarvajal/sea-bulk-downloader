# SEA Bulk Downloader: detalles técnicos

[← Volver a la portada](../README.md)

Extensión para Chrome, Brave y Edge que detecta, clasifica, inventaria y descarga
en lote los archivos públicos enlazados en expedientes del **Servicio de
Evaluación Ambiental de Chile (SEA)**.

- **Versión:** 0.3.5
- **Manifest:** V3
- **Sin servidor, sin cuenta de usuario, sin servicios externos.**
- **Interfaz en español**, con modo claro y oscuro según el navegador.

---

## 1. Qué resuelve

Un EIA puede tener más de 150 enlaces repartidos en listas anidadas: ZIP de
cartografía, PDF de capítulos, planillas, certificados. Descargarlos a mano
significa abrir cada enlace, confirmar cada descarga y reconstruir después la
estructura temática.

La extensión hace el recorrido completo:

```text
Abrir página SEA
  -> Escanear enlaces
  -> Detectar archivos y su categoría
  -> Filtrar / seleccionar (por tipo, categoría o perfil)
  -> Descargar en lote ordenado en carpetas
  -> Exportar inventario CSV / JSON
```

---

## 2. Instalación (carga descomprimida)

1. Descargue o clone esta carpeta (`sea-bulk-downloader/`).
2. Abra `chrome://extensions` (o `brave://extensions`, `edge://extensions`).
3. Active **Modo de desarrollador**.
4. Pulse **Cargar descomprimida** y seleccione la carpeta `sea-bulk-downloader`.
5. Fije el icono en la barra de herramientas.

No requiere Python, Node ni compilación: Node sólo se usa para correr las
pruebas.

---

## 3. Uso

1. Abra una página de expediente en `seia.sea.gob.cl` o `infofirma.sea.gob.cl`.
2. Pulse el icono de la extensión.
3. **Escanear archivos de esta página**.
4. Ajuste la selección:
   - **Perfil**: Todo, Sólo ZIP SIG, Obras del proyecto, Áreas de influencia,
     Biodiversidad, Medio físico, Territorial, Jurídico-administrativo.
   - **Tipos de archivo**: marca o desmarca todo un grupo (geoespacial,
     documentos, imágenes, comprimidos, otros).
   - **Grupos temáticos**: una casilla por sección real del expediente
     (Georreferenciación de obras, Área de influencia, Línea de Base, PAS, …).
     Cada grupo será una carpeta.
   - **Detalle por subgrupo**: casilla archivo por archivo, agrupada por la
     ruta completa dentro del grupo.
   - **Buscador**: filtra la lista por nombre o categoría (ignora tildes).
5. **Exportar CSV / JSON** si sólo necesita el inventario.
6. **Descargar N archivos**. El botón siempre indica cuántos archivos se
   descargarán.

Durante la descarga se muestra el avance, los fallos y un botón
**Cancelar pendientes** (las descargas ya iniciadas continúan). El estado vive
en el service worker: puede cerrar el popup sin detener la cola.

---

## 4. Estructura de carpetas resultante

Una carpeta numerada por **grupo temático**, con subcarpetas por subgrupo:

```text
Descargas/
└── SEA_Parque_Hibrido_Eolico_Solar_y_Almacenamiento_de_Energia_Las_Quintas/
    ├── 04_Georreferenciacion_de_las_partes_obras_y_acciones_del_proyecto/
    │   ├── 001_Acopio_temporal.zip
    │   ├── 002_Aerogeneradores.zip
    │   └── 003_Baja_tension_PV.zip
    ├── 05_Georreferenciacion_del_area_de_influencia_del_proyecto/
    │   ├── Ecosistemas_terrestres/
    │   │   ├── Animales_silvestres/001_Area_de_influencia_de_fauna_vertebrada.zip
    │   │   └── Plantas/001_Area_de_influencia_de_flora.zip
    │   └── Medio_fisico/
    │       └── Atmosfera/002_Area_de_influencia_de_niveles_de_ruido_receptores_humanos.zip
    ├── 06_Georreferenciacion_de_las_lineas_de_base_del_proyecto/
    ├── 15_Linea_de_Base/
    │   ├── 001_Capitulo_3.1.3.1._Hidrologia.pdf
    │   └── 002_Capitulo_3.2.1._Flora_y_Vegetacion.zip
    ├── 21_Plan_de_cumplimiento_de_la_legislacion_ambiental_aplicable/
    └── 00_Inventario/
        ├── inventario_SEA_<proyecto>_<fecha>.csv
        └── inventario_SEA_<proyecto>_<fecha>.json
```

Reglas de nombres:

- Se eliminan tildes y los caracteres prohibidos (`< > : " / \ | ? *`), además
  de paréntesis y otros caracteres ruidosos.
- Los espacios se convierten en `_` y los guiones bajos repetidos se colapsan.
- La carpeta numerada corresponde al **grupo temático**; sus subgrupos son
  subcarpetas sin numerar (hasta 3 niveles).
- Cada archivo lleva un prefijo secuencial que se reinicia en cada carpeta
  final (`001_`, `002_`, …).
- La ruta relativa se limita a 210 caracteres: primero se recortan los
  subgrupos, después el nombre del archivo y sólo al final el grupo; la
  extensión nunca se pierde.
- Ante un archivo existente se usa `conflictAction: "uniquify"`: **nunca se
  sobrescribe**.

Las carpetas usan hasta 3 niveles de categoría. Puede desactivar las
subcarpetas o el prefijo desde **Opciones de descarga**.

---

## 5. Cómo se detecta la jerarquía

Los expedientes del SEA mezclan tres formas de organizar los enlaces, y la
extensión reconoce las tres:

1. **Listas anidadas**

   ```html
   <li><b>Georreferenciación de las partes, obras y acciones</b>
     <ul><li><a href="...Aerogenerador.zip">Aerogeneradores</a></li></ul>
   </li>
   ```

2. **Encabezados previos a la lista** (`h3` a `h6`, y `<b>` usado como título):

   ```html
   <h3>Capítulos EIA</h3><h4>Línea de Base</h4><ul>…</ul>
   ```

   `h1` y `h2` se ignoran porque en el SEA son el título de la página y el
   nombre del proyecto.

3. **Jerarquía dentro del texto del enlace** (frecuente en las áreas de
   influencia y líneas de base):

   ```text
   Medio físico > Atmósfera > Niveles de ruido > Área de influencia … - AI Ruido.zip
   ```

   Se convierte en categorías `Medio físico > Atmósfera > Niveles de ruido` y
   nombre `Área de influencia …`. Esta lectura puede desactivarse con la opción
   **Usar la jerarquía del texto del enlace**.

Los enlaces que no están dentro de listas (tablas, párrafos) también se
detectan y reciben la categoría del encabezado más cercano, o `Sin categoría`.
Los duplicados se eliminan por URL normalizada (colapsa `//` y descarta el
ancla `#`).

### Grupos temáticos: contenedores que no deben ser carpetas

En el SEA la primera categoría casi nunca es un tema: es un contenedor
administrativo. En un EIA real, 85 archivos cuelgan de *Antecedentes Generales
del proyecto* y 75 de *Capítulos EIA*. Usar ese nivel como carpeta deja todo
mezclado.

[`src/shared/grouping.js`](../src/shared/grouping.js) detecta esos contenedores
con una regla simple: **una categoría raíz es contenedor si no tiene archivos
propios y agrupa dos o más secciones distintas**. Cuando lo es, cede su lugar a
la sección que cuelga de ella, que pasa a ser el grupo temático.

En el expediente de ejemplo, los 162 archivos quedan en 27 grupos reales
—*Georreferenciación de las partes, obras y acciones del proyecto* (26),
*Georreferenciación del área de influencia del proyecto* (24),
*Georreferenciación de las líneas de base del proyecto* (30), *Línea de Base*
(36), *Plan de cumplimiento de la legislación ambiental aplicable* (12),
*Resumen ejecutivo*, *Apéndice*, …— en lugar de dos cajones genéricos.

Ese grupo es lo que se ve en el popup (**Grupos temáticos**), lo que ordena las
carpetas y lo que se exporta en la columna `grupo_tematico`. La categoría
original nunca se pierde: sigue completa en la columna `categoria`.

---

## 6. Qué se considera un archivo descargable

- Extensiones conocidas en la URL: `zip, kml, kmz, geojson, gpkg, shp, gpx,
  pdf, doc(x), xls(x), csv, ppt(x), odt, txt, xml, json, jpg, png, tif, webp,
  rar, 7z, …`
- Extensión declarada en la query (`?file=Informe.pdf`) o en el texto del
  enlace (`AI Ruido Humanos.zip`).
- Enlaces con atributo `download`.
- Endpoints de descarga del SEA sin extensión, como
  `documentos/documento.php?idDocumento=…` o `getXmlFile?docId=…`. Se marcan
  como *sin extensión* y el navegador completa la extensión real a partir de
  las cabeceras HTTP.

Se descartan `javascript:`, `mailto:`, anclas internas y páginas de navegación
(`.php`, `.aspx`, … no cuentan como extensión de archivo).

---

## 7. Inventario

`Exportar CSV` genera un archivo UTF-8 **con BOM** y delimitador `;` (se abre
directo en Excel en español). Incluye **todos** los archivos detectados, estén
o no seleccionados, y su estado final si ya se descargaron:

```text
id;proyecto;titulo_pagina;url_pagina;categoria;grupo_tematico;nombre;extension;
grupo_extension;url_archivo;seleccionado;estado;archivo_destino;download_id;
error;fecha_deteccion;fecha_descarga
```

`Exportar JSON` agrega totales por estado y los metadatos de la página.
Durante o después de una descarga, use **Exportar CSV con estado** para dejar
registrado qué se descargó y qué falló.

---

## 8. Perfiles temáticos

Las reglas están en [`src/config/perfiles.js`](../src/config/perfiles.js) y son
editables sin tocar el resto del código: cada perfil declara `extensiones`,
`palabras`, `patrones` (regex) y `excluir`. Las comparaciones se hacen en
minúsculas y sin tildes (`"area de influencia"`, no `"Área"`).

Después de editar el archivo, pulse **Actualizar** en `chrome://extensions`.

---

## 9. Pruebas

```bash
node tests/run.js
```

63 pruebas sin dependencias externas: normalización de nombres y URLs,
clasificación por extensión, perfiles, grupos temáticos, inventario CSV/JSON,
asignación de rutas de descarga, cola de descargas (concurrencia, fallos y
detección de confirmaciones del navegador) y extracción sobre 11 fixtures HTML (listas simples y
anidadas, tildes, query strings, duplicados, páginas sin archivos, tipos
mixtos, enlaces relativos, categorías ausentes, caracteres inválidos y un
extracto real de un EIA con `<li>` sin cerrar).

En Node se usa el DOM mínimo de `tests/mini-dom.js`. Para ejecutar la misma
batería con el DOM real del navegador:

```bash
node tests/servidor-pruebas.js
```

y abrir `http://localhost:8731/tests/test-runner.html`.

### Validación con una página real

El extractor se contrastó contra un EIA real de `infofirma.sea.gob.cl`
(Parque Híbrido Las Quintas): 165 enlaces únicos en la página, **162
detectados** y 3 descartados correctamente (modal de firma, `javascript:` y la
propia página). Sin duplicados y sin falsos positivos.

---

## 10. Solución de problemas

### El navegador pide confirmar **cada** archivo

La extensión siempre llama a `chrome.downloads.download()` con `saveAs: false`:
nunca pide ese cuadro. Cuando aparece, viene de una decisión del navegador que
ninguna extensión puede omitir por código.

**Qué hace la extensión:** revisa la primera descarga del lote ~1,8 s después de
lanzarla. Si el navegador la dejó esperando, **detiene la cola** (no lanza los
149 archivos restantes) y muestra en el popup la causa concreta y los pasos para
corregirla, con un botón **Ya lo corregí, reanudar**. Distingue dos casos:

| Causa | Señal | Solución |
|---|---|---|
| `confirmacion_destino` | La descarga queda sin nombre de archivo asignado | Apagar la preferencia de destino (abajo) |
| `advertencia_seguridad` | La descarga queda con `danger` distinto de `safe` | Botón **Conservar archivos marcados** (usa `downloads.acceptDanger`) |
| `ruta_ignorada` | El archivo terminado no está dentro de `SEA_<proyecto>/` | Desactivar otro gestor de descargas; ver **Diagnóstico de rutas** |

### Los archivos quedan todos juntos, con el nombre del servidor

Significa que el `filename` propuesto por la extensión no se aplicó. Dos causas
posibles, ambas ajenas al código:

1. **Otro gestor de descargas** (IDM, Chrono, Free Download Manager…) también
   escucha `onDeterminingFilename`; cuando dos extensiones sugieren nombre,
   gana la última instalada.
2. **El cuadro «Guardar como»**: al elegir la carpeta a mano se descarta la
   ruta relativa propuesta.

La extensión se defiende de la primera imponiendo su ruta desde
`onDeterminingFilename` (no sólo en `downloads.download()`), verifica la ruta
del primer archivo terminado y detiene la cola si no quedó donde correspondía.
El panel **Diagnóstico de rutas** muestra el destino previsto, la ruta real y
cuántas rutas alcanzó a imponer.

Para el primer caso, apague:

> *Preguntar dónde se guardará cada archivo antes de descargarlo*

Desactívela una vez y las 150 descargas irán directas a la carpeta de descargas
(dentro de las subcarpetas `SEA_<proyecto>/…` que crea la extensión):

| Navegador | Ruta |
|---|---|
| Chrome | `chrome://settings/downloads` |
| Brave | `brave://settings/downloads` |
| Edge | `edge://settings/downloads` → *Preguntarme qué hacer con cada descarga* |

El popup muestra un aviso con un botón que abre esa página directamente; puede
ocultarlo con **Entendido, no mostrar**.

Si necesita que el expediente quede fuera de la carpeta de descargas
habitual, cambie primero la **ubicación** de descargas en esa misma página de
configuración, o use el campo **Carpeta raíz** de la extensión para agrupar
todo bajo un nombre propio.

### "Recargue la página e intente de nuevo" al escanear

Ocurre cuando la pestaña se cargó antes de instalar o actualizar la extensión.
El popup reinyecta el content script automáticamente; si aun así falla, recargue
la página del SEA (F5).

---

## 11. Seguridad y uso responsable

- Sólo actúa en `*.sea.gob.cl` y sólo cuando el usuario pulsa **Escanear**.
- No pide ni almacena usuario o contraseña, no captura formularios y no envía
  URLs ni documentos a ningún servidor externo.
- No evade CAPTCHA, bloqueos ni controles de acceso: descarga únicamente lo que
  ya está enlazado públicamente y el usuario seleccionó.
- No carga código remoto ni usa `eval()`.
- Máximo 3 descargas simultáneas por defecto (configurable entre 1 y 5) para no
  cargar innecesariamente el portal.
- `chrome.storage.local` guarda sólo configuración, último inventario, estado
  de cola e historial; nunca archivos.

Permisos solicitados: `activeTab`, `downloads`, `storage`, `scripting` y los
dominios del SEA.

---

## 12. Diferencias respecto de la especificación original

| Punto | Especificación | Implementación | Motivo |
|---|---|---|---|
| Service worker | `"type": "module"` | script clásico con `importScripts()` | Permite compartir exactamente los mismos archivos entre content script, popup y service worker sin duplicar código ni depender de `import()` dinámico en el content script. |
| `content_scripts` | 3 archivos | 8 archivos (incluye `shared/` y `config/`) | El extractor necesita `normalize`, `classifier` y los perfiles. |
| Permisos | sin `scripting` | agrega `scripting` | Reinyecta el content script si la pestaña se cargó antes de instalar la extensión, evitando el error "recargue la página". |
| Normalización | ejemplo `Area_influencia_fauna_AI_Fauna.zip` | `Area_de_influencia_de_fauna_AI_Fauna.zip` | Las reglas declaradas no eliminan palabras; borrarlas ("de") haría los nombres ambiguos. |
| Jerarquía | listas `ul/li` | además encabezados `h3`–`h6`, `<b>` como título y jerarquía del texto del enlace | Sin esto, 100+ archivos del expediente real quedaban en una sola categoría con nombres de 120 caracteres. |
| Grupo de `zip` | geoespacial y comprimido | geoespacial (con marca `esProbableSIG`) | Un archivo pertenece a un solo grupo en la interfaz; en el SEA los ZIP son mayoritariamente cartografía. |
| Carpeta principal | primera categoría | grupo temático (`grouping.js`) | La primera categoría del SEA es un contenedor administrativo: dejaba 85 archivos de temas distintos en una sola carpeta. |

---

## 13. Roadmap

- **0.2.0** — Guardar perfiles personalizados, estimación de tamaño por
  cabeceras HTTP, "Copiar URLs", historial navegable, reintentar fallidos.
- **0.3.0** — Recorrer varias páginas del mismo expediente y consolidar un
  único inventario, con confirmación explícita antes de una descarga masiva.
- **1.0.0** — Aplicación local opcional en Python: descompresión de ZIP,
  detección de CRS y geometría, GeoPackage índice y proyecto QGIS por
  expediente.

---

## 14. Licencia

MIT. El texto está en [`LICENSE`](../LICENSE).
