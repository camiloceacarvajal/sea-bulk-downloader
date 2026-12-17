![SEA Bulk Downloader: baja un expediente ambiental completo, ordenado en carpetas](docs/portada.png)

# SEA Bulk Downloader

**Extensión para Chrome, Brave y Edge que baja de una vez los archivos públicos de un expediente del Servicio de Evaluación Ambiental (SEA) de Chile, ordenados en carpetas.**

[**⬇ Descargar**](https://github.com/camiloceacarvajal/sea-bulk-downloader/archive/refs/heads/main.zip) · [Instalar](#instalar) · [Cómo se usa](#cómo-se-usa) · [Problemas frecuentes](#problemas-frecuentes) · [Detalles técnicos](docs/DETALLES.md)

## Qué resuelve

Un Estudio de Impacto Ambiental puede traer más de 150 archivos: cartografía, capítulos, planillas, certificados.

| A mano | Con la extensión |
|---|---|
| Abrir enlace por enlace | Un botón para bajarlos todos |
| Todo mezclado en Descargas | Una carpeta por tema, con los archivos numerados |
| Separar la cartografía a ojo | El perfil **Sólo ZIP SIG** la selecciona |
| Anotar en una planilla qué se bajó | Inventario en CSV, listo para Excel |
| Copiar los datos del proyecto uno por uno | Ficha `PROYECTO.txt` con titular, región, comunas y más |

## Instalar

1. [**Descargue el ZIP**](https://github.com/camiloceacarvajal/sea-bulk-downloader/archive/refs/heads/main.zip) y descomprímalo en una carpeta que no vaya a borrar.
2. Escriba `chrome://extensions` en la barra de direcciones (`brave://extensions` o `edge://extensions`, según su navegador).
3. Encienda **Modo de desarrollador**.
4. Pulse **Cargar descomprimida** y elija la carpeta `sea-bulk-downloader-main`.

> **Antes de empezar:** en la configuración de descargas del navegador, apague **«Preguntar dónde se guardará cada archivo antes de descargarlo»**. Si queda encendido, el navegador preguntará por cada archivo.

## Cómo se usa

<img src="docs/panel.png" width="380" align="right" alt="Panel de la extensión con 17 archivos encontrados y 10 seleccionados">

1. Abra un expediente en `seia.sea.gob.cl` o `infofirma.sea.gob.cl`.
2. Pulse el icono de la extensión y luego **Escanear archivos**.
3. Elija qué bajar: por **perfil**, por **tipo de archivo** o por **grupo temático**.
4. Pulse **Descargar**. Puede cerrar el panel: la descarga sigue.

Los archivos quedan en su carpeta de descargas:

```text
SEA_Nombre_del_proyecto/
├── 00_Inventario/
├── 01_Georreferenciacion_de_las_partes…/
│   ├── 001_Acopio_temporal.zip
│   └── 002_Caminos_internos.zip
└── 02_Georreferenciacion_del_area…/
    └── Medio_fisico/Atmosfera/
        └── 001_Area_de_influencia_de_ruido.zip
```

El **inventario** se guarda al pulsar **Exportar CSV**.

<sub>El proyecto de las imágenes es inventado.</sub>

<br clear="right">

## Perfiles listos

| Perfil | Qué selecciona |
|---|---|
| **Sólo ZIP SIG** | Cartografía: ZIP, KML, KMZ, GeoJSON, GPKG, SHP, GPX |
| **Obras del proyecto** | Partes, obras y acciones |
| **Áreas de influencia** | Todo lo rotulado como área de influencia |
| **Biodiversidad** | Flora, fauna, ecosistemas, áreas protegidas |
| **Medio físico** | Agua, suelo, aire, ruido, geología |
| **Territorial** | Paisaje, turismo, medio humano, patrimonio |
| **Jurídico-administrativo** | RCA, ICSARA, Adendas, PAS, oficios |

Se pueden ajustar en [`src/config/perfiles.js`](src/config/perfiles.js).

## Problemas frecuentes

<details>
<summary><b>El navegador pregunta dónde guardar cada archivo</b></summary>

Apague esa opción en `chrome://settings/downloads` (o `brave://`, `edge://`). La extensión detiene la cola y le muestra los pasos; después pulse **Ya lo corregí, reanudar**.
</details>

<details>
<summary><b>Los archivos quedan todos juntos, sin carpetas</b></summary>

Suele haber otro gestor de descargas activo, como IDM, Chrono o Free Download Manager. Desactívelo y vuelva a intentar.
</details>

<details>
<summary><b>Dice que recargue la página</b></summary>

La página estaba abierta antes de instalar la extensión. Recárguela con F5 y escanee de nuevo.
</details>

## Privacidad y buen uso

- Solo funciona en páginas del SEA y solo baja archivos que ya son públicos.
- No pide usuario ni contraseña, y no envía nada a otros servidores.
- Baja 3 archivos a la vez, para no sobrecargar el portal. Se puede ajustar entre 1 y 5.

## Para quien programa

JavaScript sin dependencias, Manifest V3, 63 pruebas (`node tests/run.js`). Cómo reconoce los temas, reglas de nombres e inventario: [docs/DETALLES.md](docs/DETALLES.md).

## Licencia

[MIT](LICENSE). Herramienta independiente; no es un producto oficial del SEA.
