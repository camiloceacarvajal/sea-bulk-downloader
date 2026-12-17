/**
 * SEA Bulk Downloader — Evaluación de perfiles temáticos.
 * Las reglas viven en src/config/perfiles.js para poder editarlas sin tocar
 * esta lógica.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});
  const normalize = SEA.normalize;

  /** Texto sobre el que se buscan las palabras clave de cada perfil. */
  function construirTextoBusqueda(documento) {
    const partes = [
      documento.categoriaTexto || (documento.categoria || []).join(' > '),
      documento.nombre || '',
      documento.nombreOriginal || '',
      documento.textoContexto || '',
      normalize.decodificarSeguro(documento.url || '').replace(/[/_\-.]+/g, ' ')
    ];
    return normalize.normalizarTexto(partes.join(' ')).toLowerCase();
  }

  function coincidePerfil(perfil, documento, textoBusqueda) {
    if (perfil.seleccionaTodo) return true;

    if (perfil.excluir && perfil.excluir.some(function (palabra) {
      return textoBusqueda.indexOf(palabra) !== -1;
    })) {
      return false;
    }

    if (perfil.extensiones && perfil.extensiones.indexOf(documento.extension) !== -1) {
      return true;
    }

    if (perfil.palabras && perfil.palabras.some(function (palabra) {
      return textoBusqueda.indexOf(palabra) !== -1;
    })) {
      return true;
    }

    if (perfil.patrones && perfil.patrones.some(function (patron) {
      try {
        return new RegExp(patron, 'i').test(textoBusqueda);
      } catch (error) {
        return false;
      }
    })) {
      return true;
    }

    return false;
  }

  /** Devuelve los identificadores de perfiles que coinciden con el documento. */
  function detectarPerfiles(documento) {
    const textoBusqueda = construirTextoBusqueda(documento);
    return SEA.PERFILES
      .filter(function (perfil) {
        return !perfil.seleccionaTodo && coincidePerfil(perfil, documento, textoBusqueda);
      })
      .map(function (perfil) { return perfil.id; });
  }

  /** Marca `seleccionado` en cada documento según el perfil indicado. */
  function aplicarPerfil(documentos, perfilId) {
    const perfil = SEA.PERFILES.find(function (item) { return item.id === perfilId; });
    if (!perfil) return documentos;

    documentos.forEach(function (documento) {
      if (perfil.seleccionaTodo) {
        documento.seleccionado = true;
        return;
      }
      const perfiles = documento.perfilCoincidente || detectarPerfiles(documento);
      documento.seleccionado = perfiles.indexOf(perfilId) !== -1;
    });
    return documentos;
  }

  function listarPerfiles() {
    return SEA.PERFILES.map(function (perfil) {
      return { id: perfil.id, nombre: perfil.nombre, descripcion: perfil.descripcion };
    });
  }

  SEA.profiles = {
    detectarPerfiles: detectarPerfiles,
    aplicarPerfil: aplicarPerfil,
    listarPerfiles: listarPerfiles,
    construirTextoBusqueda: construirTextoBusqueda
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
