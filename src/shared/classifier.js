/**
 * SEA Bulk Downloader — Clasificación de archivos detectados.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});
  const normalize = SEA.normalize;

  /** Palabras que sugieren contenido cartográfico aunque venga en ZIP. */
  const PALABRAS_SIG = [
    'georreferenciacion', 'georreferenciado', 'representacion cartografica',
    'caracterizacion de la dia', 'area de influencia', 'area influencia',
    'areas de influencia', 'capa', 'capas', 'shape', 'shapefile', 'cartograf',
    'kmz', 'kml', 'geojson', 'coordenada', 'poligono', 'linea base', 'lineas de base',
    'muestreo', 'estaciones', 'parcelas', 'transecto', 'cuenca visual', 'limite predial'
  ];

  /**
   * Devuelve el grupo de una extensión: geoespacial, documento, imagen,
   * comprimido u "otro". El orden de SEA.ORDEN_GRUPOS resuelve las extensiones
   * que pertenecen a más de un grupo (por ejemplo zip).
   */
  function clasificarExtension(extension) {
    const ext = String(extension || '').toLowerCase().replace(/^\./, '');
    if (!ext) return 'otro';
    for (let i = 0; i < SEA.ORDEN_GRUPOS.length; i++) {
      const grupo = SEA.ORDEN_GRUPOS[i];
      if (SEA.EXTENSIONES_SOPORTADAS[grupo].indexOf(ext) !== -1) return grupo;
    }
    return 'otro';
  }

  function esEndpointDescargaSEA(url) {
    const cadena = String(url || '').toLowerCase();
    return SEA.ENDPOINTS_DESCARGA_SEA.some(function (fragmento) {
      return cadena.indexOf(fragmento) !== -1;
    });
  }

  /**
   * Determina si un enlace apunta a un archivo descargable.
   * @param {string} url
   * @param {string} texto  Texto visible del enlace.
   * @param {{tieneAtributoDownload?: boolean}} [opciones]
   */
  function esArchivoDescargable(url, texto, opciones) {
    const config = opciones || {};
    const cadena = String(url || '').trim();
    if (!cadena || cadena.startsWith('#')) return false;

    const enMinusculas = cadena.toLowerCase();
    if (SEA.PROTOCOLOS_EXCLUIDOS.some(function (protocolo) {
      return enMinusculas.startsWith(protocolo);
    })) {
      return false;
    }

    const extension = normalize.extraerExtension(cadena, texto);
    if (normalize.esExtensionConocida(extension)) return true;
    if (config.tieneAtributoDownload) return true;
    if (esEndpointDescargaSEA(enMinusculas)) return true;

    return false;
  }

  /** Heurística para distinguir cartografía de otros ZIP del expediente. */
  function esProbableSIG(documento) {
    const extension = String(documento.extension || '').toLowerCase();
    if (['kml', 'kmz', 'geojson', 'gpkg', 'shp', 'gpx'].indexOf(extension) !== -1) return true;
    if (extension !== 'zip') return false;

    const texto = SEA.profiles.construirTextoBusqueda(documento);
    return PALABRAS_SIG.some(function (palabra) { return texto.indexOf(palabra) !== -1; });
  }

  /** Documentos administrativos del expediente (resoluciones, oficios, etc.). */
  function esDocumentoAdministrativo(documento) {
    const perfiles = documento.perfilCoincidente || SEA.profiles.detectarPerfiles(documento);
    return perfiles.indexOf('juridico') !== -1;
  }

  SEA.classifier = {
    clasificarExtension: clasificarExtension,
    esArchivoDescargable: esArchivoDescargable,
    esEndpointDescargaSEA: esEndpointDescargaSEA,
    esProbableSIG: esProbableSIG,
    esDocumentoAdministrativo: esDocumentoAdministrativo,
    detectarPerfiles: function (documento) { return SEA.profiles.detectarPerfiles(documento); }
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
