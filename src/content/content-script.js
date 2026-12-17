/**
 * SEA Bulk Downloader — Content script.
 * Sólo responde solicitudes del popup: no modifica la página ni envía datos
 * a ningún servicio externo.
 */
(function (global) {
  'use strict';

  const SEA = global.SEA;
  if (!SEA || !SEA.extractor) return;

  // Al recargar la extensión en chrome://extensions, el listener previo queda huérfano.
  // Siempre permitimos registrar el listener para que el popup pueda comunicarse.
  chrome.runtime.onMessage.addListener(function (mensaje, remitente, responder) {
    if (!mensaje || !mensaje.tipo) return false;

    if (mensaje.tipo === SEA.MENSAJES.PING) {
      responder({ ok: true, version: SEA.VERSION_EXTRACTOR });
      return false;
    }

    if (mensaje.tipo === SEA.MENSAJES.ESCANEAR_PAGINA) {
      try {
        const opciones = mensaje.opciones || {};
        const resultado = SEA.extractor.extraerDocumentosSEA({
          usarJerarquiaDelTextoDelEnlace: opciones.usarJerarquiaDelTextoDelEnlace !== false
        });
        responder({
          tipo: SEA.MENSAJES.RESULTADO_ESCANEO,
          ok: true,
          pagina: resultado.pagina,
          documentos: resultado.documentos
        });
      } catch (error) {
        responder({
          tipo: SEA.MENSAJES.RESULTADO_ESCANEO,
          ok: false,
          error: (error && error.message) ? error.message : String(error)
        });
      }
      return false;
    }

    return false;
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
