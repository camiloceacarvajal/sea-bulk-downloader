/**
 * SEA Bulk Downloader — Normalización de texto, nombres de archivo y URLs.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});

  /** Caracteres prohibidos en Windows/Linux/macOS, más los de control. */
  const CARACTERES_INVALIDOS = new RegExp('[<>:"/\\\\|?*\\u0000-\\u001F]', 'g');
  /** Caracteres válidos pero ruidosos para nombres de archivo. */
  const CARACTERES_RUIDOSOS = new RegExp('[()\\[\\]{}\'"`´,;!¡¿°ª+&%$#@~^=]', 'g');
  /** Marcas diacríticas resultantes de normalizar en NFD. */
  const DIACRITICOS = new RegExp('[\\u0300-\\u036f]', 'g');
  /** Espacios especiales (no separable, ancho cero, BOM). */
  const ESPACIOS_ESPECIALES = new RegExp('[\\u00a0\\u200b\\ufeff]', 'g');

  function decodificarSeguro(cadena) {
    try {
      return decodeURIComponent(cadena);
    } catch (error) {
      return cadena;
    }
  }

  /**
   * Colapsa espacios y recorta CONSERVANDO las tildes. Se usa para todo el
   * texto visible: nombres, categorías e inventarios.
   */
  function limpiarTexto(texto) {
    return String(texto === null || texto === undefined ? '' : texto)
      .replace(ESPACIOS_ESPECIALES, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Igual que limpiarTexto pero además quita tildes. Se usa para comparar
   * (búsquedas, perfiles) y para construir nombres de archivo.
   */
  function normalizarTexto(texto) {
    return limpiarTexto(texto).normalize('NFD').replace(DIACRITICOS, '');
  }

  /** Identificador estable en minúsculas, apto para claves y comparaciones. */
  function crearSlug(texto) {
    return normalizarTexto(texto)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'sin-nombre';
  }

  function esExtensionConocida(extension) {
    const ext = String(extension || '').toLowerCase();
    if (!ext) return false;
    if (ext === 'zip') return true;
    return SEA.ORDEN_GRUPOS.some(function (grupo) {
      return SEA.EXTENSIONES_SOPORTADAS[grupo].indexOf(ext) !== -1;
    });
  }

  /** Devuelve la última extensión conocida encontrada en una cadena. */
  function extensionConocidaEnCadena(cadena) {
    const texto = decodificarSeguro(String(cadena || '')).toLowerCase();
    const coincidencias = texto.match(/\.([a-z0-9]{1,8})(?=[^a-z0-9]|$)/g);
    if (!coincidencias) return '';
    for (let i = coincidencias.length - 1; i >= 0; i--) {
      const extension = coincidencias[i].slice(1);
      if (esExtensionConocida(extension)) return extension;
    }
    return '';
  }

  /**
   * Extrae la extensión de un archivo a partir de la URL y, como respaldo, del
   * texto visible del enlace. Devuelve cadena vacía cuando no se puede inferir.
   */
  function extraerExtension(url, texto) {
    const cadenaUrl = String(url || '');
    let ruta = cadenaUrl;
    let consulta = '';

    try {
      const objetivo = new URL(cadenaUrl, 'https://seia.sea.gob.cl/');
      ruta = objetivo.pathname;
      consulta = objetivo.search;
    } catch (error) {
      const posicion = cadenaUrl.indexOf('?');
      if (posicion !== -1) {
        ruta = cadenaUrl.slice(0, posicion);
        consulta = cadenaUrl.slice(posicion);
      }
    }

    // 1. Extensión al final del último segmento de la ruta.
    const segmentos = decodificarSeguro(ruta).split('/');
    const ultimo = segmentos[segmentos.length - 1] || '';
    const directa = ultimo.match(/\.([a-zA-Z0-9]{1,8})$/);
    if (directa) {
      const extension = directa[1].toLowerCase();
      if (SEA.EXTENSIONES_NO_ARCHIVO.indexOf(extension) === -1) return extension;
    }

    // 2. Extensión conocida en la query (?file=informe.pdf, ?descarga=capa.zip).
    const enConsulta = extensionConocidaEnCadena(consulta);
    if (enConsulta) return enConsulta;

    // 3. Extensión conocida dentro del texto visible del enlace.
    const enTexto = extensionConocidaEnCadena(texto);
    if (enTexto) return enTexto;

    return '';
  }

  /**
   * URL canónica usada sólo para deduplicar. Conserva la query porque en el SEA
   * distingue documentos (documento.php?idDocumento=...), pero colapsa las
   * barras duplicadas que el portal genera (seia.sea.gob.cl//archivos/...).
   */
  function normalizarUrl(url, base) {
    const cadena = String(url || '').trim();
    if (!cadena) return '';
    try {
      const objetivo = new URL(cadena, base || undefined);
      objetivo.hash = '';
      objetivo.hostname = objetivo.hostname.toLowerCase();
      objetivo.pathname = objetivo.pathname.replace(/\/{2,}/g, '/');
      let resultado = objetivo.toString();
      if (resultado.endsWith('/') && objetivo.pathname !== '/') {
        resultado = resultado.slice(0, -1);
      }
      return resultado;
    } catch (error) {
      return cadena;
    }
  }

  /**
   * Convierte un texto en un nombre de archivo seguro.
   * "Baja tensión (PV)" + "zip" -> "Baja_tension_PV.zip"
   */
  function normalizarNombreArchivo(nombre, extension) {
    const ext = String(extension || '').toLowerCase().replace(/^\./, '');
    let base = String(nombre === null || nombre === undefined ? '' : nombre);

    if (ext) {
      const sufijo = new RegExp('\\.' + ext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
      base = base.replace(sufijo, '');
    }

    base = normalizarTexto(base)
      .replace(/\s*[-–—]+\s*/g, '_')
      .replace(CARACTERES_INVALIDOS, '')
      .replace(CARACTERES_RUIDOSOS, '')
      .replace(/\s+/g, '_')
      .replace(/_{2,}/g, '_')
      .replace(/^[_.\s]+|[_.\s]+$/g, '');

    if (!base) base = 'archivo';
    return ext ? base + '.' + ext : base;
  }

  /** Igual que normalizarNombreArchivo pero para carpetas (sin extensión). */
  function normalizarNombreCarpeta(nombre, largoMaximo) {
    const limite = largoMaximo || SEA.LIMITES.LARGO_MAXIMO_SEGMENTO;
    let carpeta = normalizarNombreArchivo(nombre, '').replace(/\.+$/g, '');
    if (carpeta.length > limite) {
      carpeta = carpeta.slice(0, limite).replace(/[_.\s]+$/g, '');
    }
    return carpeta || 'Sin_categoria';
  }

  /** Carpeta raíz propuesta para el expediente: SEA_<PROYECTO_NORMALIZADO>. */
  function construirCarpetaRaiz(proyecto, config) {
    const personalizada = (config && config.carpetaRaizPersonalizada) || '';
    if (personalizada) return normalizarNombreCarpeta(personalizada, 80);
    return 'SEA_' + normalizarNombreCarpeta(proyecto || SEA.PROYECTO_SIN_NOMBRE, 70);
  }

  /** Prefijo secuencial de tres dígitos: 1 -> "001_". */
  function prefijoSecuencial(indice) {
    const numero = Number(indice) || 0;
    return String(numero).padStart(3, '0') + '_';
  }

  function recortarSegmento(texto, tope) {
    if (texto.length <= tope) return texto;
    return texto.slice(0, tope).replace(/[_.\s]+$/g, '');
  }

  /**
   * Recorta una ruta relativa para no exceder el límite del sistema de archivos.
   * Orden de sacrificio: primero el nombre del archivo (para no alterar los
   * nombres de carpeta entre archivos de una misma categoría) y sólo si aún
   * excede el límite se recortan las subcarpetas o el grupo temático.
   */
  function limitarLongitudRuta(ruta, maximo) {
    const limite = maximo || SEA.LIMITES.LARGO_MAXIMO_RUTA;
    const partes = String(ruta || '').split('/').filter(Boolean);
    if (!partes.length) return '';

    const unir = function () { return partes.join('/'); };
    if (unir().length <= limite) return unir();

    // 1. Nombre del archivo primero, conservando siempre la extensión y evitando
    //    que dos archivos de la misma categoría trunquen distinto su carpeta.
    const indiceArchivo = partes.length - 1;
    if (unir().length > limite) {
      const archivo = partes[indiceArchivo];
      const punto = archivo.lastIndexOf('.');
      const extension = punto > 0 ? archivo.slice(punto) : '';
      const base = punto > 0 ? archivo.slice(0, punto) : archivo;
      const disponible = base.length - (unir().length - limite);
      const topeArchivo = Math.max(12, disponible);
      if (topeArchivo < base.length) {
        partes[indiceArchivo] = recortarSegmento(base, topeArchivo) + extension;
      }
    }

    if (unir().length <= limite) return unir();

    // 2. Subcarpetas intermedias (entre la carpeta de grupo y el archivo).
    [40, 28, 16].forEach(function (tope) {
      for (let i = 2; i < partes.length - 1 && unir().length > limite; i++) {
        partes[i] = recortarSegmento(partes[i], tope);
      }
    });

    // 3. Carpeta del grupo temático.
    if (unir().length > limite && partes.length > 2) {
      const disponible = partes[1].length - (unir().length - limite);
      partes[1] = recortarSegmento(partes[1], Math.max(24, disponible));
    }

    // 4. Último recurso: eliminar subgrupos y recortar el archivo al mínimo.
    while (partes.length > 3 && unir().length > limite) {
      partes.splice(2, 1);
    }

    if (unir().length > limite) {
      const archivoFinal = partes[partes.length - 1];
      const puntoFinal = archivoFinal.lastIndexOf('.');
      const extFinal = puntoFinal > 0 ? archivoFinal.slice(puntoFinal) : '';
      const baseFinal = puntoFinal > 0 ? archivoFinal.slice(0, puntoFinal) : archivoFinal;
      const disponible = Math.max(8, limite - (unir().length - archivoFinal.length) - extFinal.length);
      partes[partes.length - 1] = recortarSegmento(baseFinal, disponible) + extFinal;
    }

    return unir();
  }

  SEA.normalize = {
    limpiarTexto: limpiarTexto,
    normalizarTexto: normalizarTexto,
    crearSlug: crearSlug,
    normalizarNombreArchivo: normalizarNombreArchivo,
    normalizarNombreCarpeta: normalizarNombreCarpeta,
    construirCarpetaRaiz: construirCarpetaRaiz,
    extraerExtension: extraerExtension,
    esExtensionConocida: esExtensionConocida,
    normalizarUrl: normalizarUrl,
    prefijoSecuencial: prefijoSecuencial,
    limitarLongitudRuta: limitarLongitudRuta,
    decodificarSeguro: decodificarSeguro
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
