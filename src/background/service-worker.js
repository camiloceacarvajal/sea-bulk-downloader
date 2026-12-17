/**
 * SEA Bulk Downloader — Service worker (Manifest V3).
 * Orquesta la cola de descargas y responde al popup.
 */
/* global importScripts */
importScripts(
  '/src/shared/constants.js',
  '/src/shared/normalize.js',
  '/src/config/perfiles.js',
  '/src/shared/profiles.js',
  '/src/shared/classifier.js',
  '/src/shared/grouping.js',
  '/src/shared/storage.js',
  '/src/shared/csv-export.js',
  '/src/background/download-queue.js',
  '/src/background/download-events.js'
);

(function (global) {
  'use strict';

  const SEA = global.SEA;
  const MENSAJES = SEA.MENSAJES;

  /** Reenvía el estado de la cola al popup, si está abierto. */
  SEA.downloadQueue.registrarObservador(function (estado) {
    chrome.runtime.sendMessage({ tipo: MENSAJES.ESTADO_COLA, estado: estado }).catch(function () {
      /* el popup está cerrado: el estado igual quedó en storage */
    });
  });

  SEA.downloadEvents.registrarEventos();

  // onDeterminingFilename es síncrono: el estado debe estar cargado antes de
  // que llegue el primer evento, incluso si el service worker se reinició.
  SEA.downloadQueue.asegurarEstado();

  chrome.runtime.onInstalled.addListener(function () {
    SEA.downloadQueue.asegurarEstado();
  });

  chrome.runtime.onStartup.addListener(function () {
    SEA.downloadQueue.asegurarEstado();
  });

  async function manejarMensaje(mensaje) {
    switch (mensaje.tipo) {
      case MENSAJES.INICIAR_DESCARGAS: {
        const documentos = (mensaje.documentos || []).filter(function (documento) {
          return documento && documento.url;
        });
        if (!documentos.length) {
          return { ok: false, error: 'No hay documentos seleccionados.' };
        }
        const config = await SEA.storage.obtenerConfig();
        await SEA.downloadQueue.crearCola(documentos, Object.assign({}, config, {
          proyecto: mensaje.proyecto || '',
          pagina: mensaje.pagina || null
        }));
        const estado = await SEA.downloadQueue.iniciarCola();
        await SEA.storage.agregarHistorial({
          proyecto: mensaje.proyecto || '',
          urlPagina: mensaje.pagina ? mensaje.pagina.url : '',
          carpetaRaiz: estado.carpetaRaiz,
          total: estado.total,
          fecha: new Date().toISOString()
        });
        return { ok: true, estado: estado };
      }

      case MENSAJES.CONSULTAR_ESTADO_COLA: {
        await SEA.downloadQueue.asegurarEstado();
        return { ok: true, estado: SEA.downloadQueue.obtenerEstadoCola() };
      }

      case MENSAJES.CANCELAR_PENDIENTES: {
        const estado = await SEA.downloadQueue.cancelarPendientes();
        return { ok: true, estado: estado };
      }

      case MENSAJES.REANUDAR_COLA: {
        const estado = await SEA.downloadQueue.reanudarCola();
        return { ok: true, estado: estado };
      }

      case MENSAJES.LIMPIAR_COLA: {
        const estado = await SEA.downloadQueue.limpiarCola();
        return { ok: true, estado: estado };
      }

      default:
        return { ok: false, error: 'Mensaje no reconocido: ' + mensaje.tipo };
    }
  }

  chrome.runtime.onMessage.addListener(function (mensaje, remitente, responder) {
    if (!mensaje || !mensaje.tipo) return false;
    if (mensaje.tipo === MENSAJES.RESULTADO_ESCANEO || mensaje.tipo === MENSAJES.ESTADO_COLA) return false;

    manejarMensaje(mensaje)
      .then(responder)
      .catch(function (error) {
        responder({ ok: false, error: (error && error.message) ? error.message : String(error) });
      });
    return true;
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
