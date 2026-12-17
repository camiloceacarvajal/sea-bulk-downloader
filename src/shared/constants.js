/**
 * SEA Bulk Downloader — Constantes compartidas.
 *
 * Todos los módulos se cargan como scripts clásicos (content script, popup y
 * service worker vía importScripts) y publican su API en el espacio de nombres
 * global `SEA`. Esto evita duplicar lógica entre contextos y permite cargar los
 * mismos archivos desde las pruebas en Node.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});

  /** Versión del extractor: se registra en cada inventario para trazabilidad. */
  SEA.VERSION_EXTRACTOR = '0.3.5';

  /** Extensiones reconocidas, agrupadas por naturaleza del archivo. */
  SEA.EXTENSIONES_SOPORTADAS = {
    geoespacial: ['zip', 'kml', 'kmz', 'geojson', 'gpkg', 'shp', 'gpx', 'dwg', 'dxf'],
    documento: ['pdf', 'doc', 'docx', 'odt', 'rtf', 'xls', 'xlsx', 'ods', 'csv', 'txt', 'ppt', 'pptx', 'xml', 'json'],
    imagen: ['jpg', 'jpeg', 'png', 'tif', 'tiff', 'webp', 'gif', 'bmp'],
    comprimido: ['rar', '7z', 'gz', 'tar']
  };

  /**
   * Orden de resolución de grupos. `zip` aparece en geoespacial y comprimido:
   * en el SEA la inmensa mayoría de los ZIP son capas cartográficas, por lo que
   * gana el primer grupo de esta lista.
   */
  SEA.ORDEN_GRUPOS = ['geoespacial', 'documento', 'imagen', 'comprimido'];

  /** Etiquetas en español para la interfaz. */
  SEA.ETIQUETAS_GRUPO = {
    geoespacial: 'Geoespacial / ZIP',
    documento: 'Documentos (PDF, Office)',
    imagen: 'Imágenes',
    comprimido: 'Comprimidos (RAR, 7z)',
    otro: 'Otros / sin extensión'
  };

  /**
   * Extensiones que corresponden a páginas web dinámicas, no a archivos.
   * `documento.php?idDocumento=123` no es un archivo `.php` descargable.
   */
  SEA.EXTENSIONES_NO_ARCHIVO = ['php', 'html', 'htm', 'asp', 'aspx', 'jsp', 'jspx', 'do', 'cgi', 'action'];

  /**
   * Rutas del SEA que entregan un archivo aunque la URL no tenga extensión.
   * Se comparan en minúsculas contra la URL completa.
   */
  SEA.ENDPOINTS_DESCARGA_SEA = [
    '/archivos/',
    '/documentos/documento.php',
    'getxmlfile',
    'descargararchivo',
    'descargar_archivo'
  ];

  /** Protocolos que nunca se consideran descargables. */
  SEA.PROTOCOLOS_EXCLUIDOS = ['javascript:', 'mailto:', 'tel:', 'data:', 'blob:', 'about:'];

  /** Tipos de mensaje intercambiados entre popup, content script y service worker. */
  SEA.MENSAJES = {
    PING: 'SEA_PING',
    ESCANEAR_PAGINA: 'SEA_ESCANEAR_PAGINA',
    RESULTADO_ESCANEO: 'SEA_RESULTADO_ESCANEO',
    INICIAR_DESCARGAS: 'SEA_INICIAR_DESCARGAS',
    ESTADO_COLA: 'SEA_ESTADO_COLA',
    CONSULTAR_ESTADO_COLA: 'SEA_CONSULTAR_ESTADO_COLA',
    CANCELAR_PENDIENTES: 'SEA_CANCELAR_PENDIENTES',
    REANUDAR_COLA: 'SEA_REANUDAR_COLA',
    LIMPIAR_COLA: 'SEA_LIMPIAR_COLA'
  };

  /**
   * Motivos por los que la cola se detiene sola. Ambos son decisiones del
   * navegador sobre las que la extensión no tiene control: en vez de lanzar
   * 150 descargas que quedarán esperando un clic, se frena y se avisa.
   */
  SEA.BLOQUEOS = {
    /** El navegador abre el cuadro "Guardar como" en cada archivo. */
    CONFIRMACION_DESTINO: 'confirmacion_destino',
    /** Safe Browsing marcó el archivo y exige conservarlo manualmente. */
    ADVERTENCIA_SEGURIDAD: 'advertencia_seguridad',
    /** El archivo no quedó en la carpeta que la extensión pidió. */
    RUTA_IGNORADA: 'ruta_ignorada'
  };

  /** Claves usadas en chrome.storage.local. */
  SEA.CLAVES_STORAGE = {
    CONFIG: 'sea_config',
    ULTIMO_ESCANEO: 'sea_ultimo_escaneo',
    ESTADO_COLA: 'sea_estado_cola',
    HISTORIAL: 'sea_historial'
  };

  /**
   * Páginas de configuración de descargas de cada navegador. Se usan para
   * guiar al usuario cuando el navegador pide confirmar cada archivo: esa
   * preferencia es del navegador y ninguna extensión puede desactivarla.
   */
  SEA.URLS_CONFIG_DESCARGAS = {
    chrome: 'chrome://settings/downloads',
    brave: 'brave://settings/downloads',
    edge: 'edge://settings/downloads'
  };

  /** Configuración por defecto (editable desde el popup). */
  SEA.CONFIG_DEFECTO = {
    concurrenciaMaxima: 3,
    avisoDescargasOculto: false,
    carpetaRaizPersonalizada: '',
    usarSubcarpetasPorCategoria: true,
    usarJerarquiaDelTextoDelEnlace: true,
    prefijoSecuencial: true,
    saveAs: false
  };

  SEA.LIMITES = {
    CONCURRENCIA_MINIMA: 1,
    CONCURRENCIA_MAXIMA: 5,
    LARGO_MAXIMO_RUTA: 225,
    LARGO_MAXIMO_SEGMENTO: 95,
    LARGO_MAXIMO_SUBCARPETA: 45,
    NIVELES_MAXIMOS_CARPETA: 3,
    MAXIMO_HISTORIAL: 20,
    /** Espera antes de revisar si la primera descarga quedó esperando al usuario. */
    MS_DIAGNOSTICO_DESCARGA: 1800
  };

  SEA.CATEGORIA_SIN_NOMBRE = 'Sin categoría';
  SEA.PROYECTO_SIN_NOMBRE = 'Expediente_SEA';

  /** Estados posibles de un documento dentro del flujo. */
  SEA.ESTADOS = {
    DETECTADO: 'detectado',
    EN_COLA: 'en_cola',
    DESCARGANDO: 'descargando',
    COMPLETADO: 'completado',
    FALLIDO: 'fallido',
    CANCELADO: 'cancelado'
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
