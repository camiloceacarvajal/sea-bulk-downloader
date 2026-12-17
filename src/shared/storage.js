/**
 * SEA Bulk Downloader — Acceso a chrome.storage.local.
 * Sólo se almacena configuración, inventarios y estado de cola: nunca archivos.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});
  const CLAVES = SEA.CLAVES_STORAGE;

  function disponible() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  }

  async function leer(clave, valorPorDefecto) {
    if (!disponible()) return valorPorDefecto;
    try {
      const datos = await chrome.storage.local.get(clave);
      return Object.prototype.hasOwnProperty.call(datos, clave) ? datos[clave] : valorPorDefecto;
    } catch (error) {
      return valorPorDefecto;
    }
  }

  async function escribir(clave, valor) {
    if (!disponible()) return false;
    try {
      const paquete = {};
      paquete[clave] = valor;
      await chrome.storage.local.set(paquete);
      return true;
    } catch (error) {
      return false;
    }
  }

  async function obtenerConfig() {
    const guardada = await leer(CLAVES.CONFIG, {});
    return Object.assign({}, SEA.CONFIG_DEFECTO, guardada || {});
  }

  async function guardarConfig(parcial) {
    const actual = await obtenerConfig();
    const nueva = Object.assign({}, actual, parcial || {});
    nueva.concurrenciaMaxima = Math.min(
      SEA.LIMITES.CONCURRENCIA_MAXIMA,
      Math.max(SEA.LIMITES.CONCURRENCIA_MINIMA, Number(nueva.concurrenciaMaxima) || 3)
    );
    await escribir(CLAVES.CONFIG, nueva);
    return nueva;
  }

  async function guardarUltimoEscaneo(pagina, documentos) {
    return escribir(CLAVES.ULTIMO_ESCANEO, {
      pagina: pagina,
      documentos: documentos,
      guardadoEn: new Date().toISOString()
    });
  }

  function leerUltimoEscaneo() {
    return leer(CLAVES.ULTIMO_ESCANEO, null);
  }

  function guardarEstadoCola(estado) {
    return escribir(CLAVES.ESTADO_COLA, estado);
  }

  function leerEstadoCola() {
    return leer(CLAVES.ESTADO_COLA, null);
  }

  async function agregarHistorial(entrada) {
    const historial = await leer(CLAVES.HISTORIAL, []);
    const lista = Array.isArray(historial) ? historial : [];
    lista.unshift(entrada);
    return escribir(CLAVES.HISTORIAL, lista.slice(0, SEA.LIMITES.MAXIMO_HISTORIAL));
  }

  function leerHistorial() {
    return leer(CLAVES.HISTORIAL, []);
  }

  SEA.storage = {
    leer: leer,
    escribir: escribir,
    obtenerConfig: obtenerConfig,
    guardarConfig: guardarConfig,
    guardarUltimoEscaneo: guardarUltimoEscaneo,
    leerUltimoEscaneo: leerUltimoEscaneo,
    guardarEstadoCola: guardarEstadoCola,
    leerEstadoCola: leerEstadoCola,
    agregarHistorial: agregarHistorial,
    leerHistorial: leerHistorial
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
