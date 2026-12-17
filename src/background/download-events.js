/**
 * SEA Bulk Downloader — Eventos de la API de descargas.
 * Sólo interviene en las descargas creadas por la extensión.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});

  /**
   * Destino definitivo de una descarga nuestra.
   *
   * El `filename` que se pasa a downloads.download() puede perderse: si otra
   * extensión de descargas responde a onDeterminingFilename, la última
   * sugerencia gana y los archivos terminan planos en la carpeta de descargas
   * con el nombre del servidor. Por eso volvemos a imponer aquí la ruta, que
   * es el momento en que el navegador decide el nombre real.
   */
  function resolverDestino(item) {
    const documento = SEA.downloadQueue.buscarPorUrl(item.finalUrl || item.url);
    if (documento && documento.filenameDestino) {
      let destino = documento.filenameDestino;

      // URLs sin extensión (documento.php?idDocumento=…): la toma del nombre que
      // el navegador dedujo desde las cabeceras HTTP.
      if (!/\.[a-zA-Z0-9]{1,8}$/.test(destino)) {
        const coincidencia = String(item.filename || '').match(/\.([a-zA-Z0-9]{1,8})$/);
        if (coincidencia) destino += '.' + coincidencia[1].toLowerCase();
      }

      return destino;
    }

    // Exportaciones directas desde el popup (PROYECTO.txt, inventarios CSV/JSON):
    // Si la descarga fue lanzada por esta extensión y trae un nombre con extensión válida,
    // aseguramos que Chrome use ese nombre y no el UUID del blob.
    const extensionId = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id;
    if (extensionId && item.byExtensionId === extensionId) {
      if (item.filename && (/PROYECTO\.txt$/i.test(item.filename) || /inventario_SEA_/i.test(item.filename))) {
        return item.filename;
      }
    }

    return null;
  }

  function registrarEventos() {
    if (!chrome.downloads) return;

    chrome.downloads.onChanged.addListener(function (delta) {
      SEA.downloadQueue.manejarCambioDescarga(delta).catch(function () { /* sin cola activa */ });
    });

    if (chrome.downloads.onDeterminingFilename) {
      chrome.downloads.onDeterminingFilename.addListener(function (item, suggest) {
        // Comprobación síncrona: si la descarga no es nuestra, no interferimos.
        const destino = resolverDestino(item);
        if (!destino) return false;

        SEA.downloadQueue.registrarSugerencia(destino);
        suggest({ filename: destino, conflictAction: 'uniquify' });
        return true;
      });
    }
  }

  SEA.downloadEvents = {
    registrarEventos: registrarEventos,
    resolverDestino: resolverDestino
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
