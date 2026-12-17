/**
 * SEA Bulk Downloader — Grupos temáticos.
 *
 * En los expedientes del SEA la primera categoría suele ser un contenedor
 * administrativo ("Antecedentes Generales del proyecto", "Capítulos EIA") que
 * agrupa secciones muy distintas entre sí. Usarlo como carpeta deja 85
 * archivos mezclados bajo un mismo nombre.
 *
 * Este módulo detecta esos contenedores y promueve la sección temática real
 * ("Georreferenciación del área de influencia del proyecto", "Línea de Base",
 * "Plan de cumplimiento de la legislación ambiental aplicable", …) como grupo
 * principal: es lo que se ve en el popup y lo que ordena las carpetas.
 *
 * La categoría original nunca se pierde: queda en `categoria` /
 * `categoriaTexto` y en el inventario exportado.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});

  /** Un contenedor debe agrupar al menos esta cantidad de secciones distintas. */
  const MINIMO_SECCIONES_CONTENEDOR = 2;

  /**
   * Patrones de las secciones geoespaciales clave del SEA (DIA y EIA) que
   * SIEMPRE deben promoverse como grupo temático de primer nivel, conservando
   * intactas todas las subcategorías que cuelgan dentro de ellas:
   *   - Representación cartográfica en Datum WGS84 de las partes, obras y acciones del proyecto
   *   - Georreferenciación de las partes, obras y acciones del proyecto
   *   - Georreferenciación de las Áreas de influencia del proyecto
   *   - Georreferenciación del área de influencia del proyecto
   *   - Georreferenciación de la caracterización de la DIA
   *   - Georreferenciación de las líneas de base del proyecto
   */
  const PATRONES_GEO_RELEVANTES = [
    /(?:georreferenciacion|representacion\s+cartografica)[\s\S]*\bpartes,?\s*obras\s+y\s+acciones\b/,
    /\bgeorreferenciacion\b[\s\S]*\bareas?\s+de\s+influencia\b/,
    /\bgeorreferenciacion\b[\s\S]*\b(?:caracterizacion\s+de\s+la\s+dia|caracterizacion\s+ambiental|lineas?\s+de\s+base)\b/
  ];

  /** Contenedores administrativos conocidos del SEA. */
  const PATRONES_CONTENEDOR_SEA = [
    /^antecedentes\s+generales(?:\s+del\s+proyecto)?$/,
    /^capitulos?\s+(?:eia|dia)$/
  ];

  function textoComparacion(valor) {
    if (SEA.normalize && typeof SEA.normalize.normalizarTexto === 'function') {
      return SEA.normalize.normalizarTexto(valor).toLowerCase();
    }
    return String(valor || '').toLowerCase().trim();
  }

  /** Determina si una categoría corresponde a uno de los grupos GEO principales del SEA. */
  function esSeccionGeoespacialRelevante(nombre) {
    const limpio = textoComparacion(nombre);
    if (!limpio) return false;
    return PATRONES_GEO_RELEVANTES.some(function (patron) {
      return patron.test(limpio);
    });
  }

  /** Determina si el nombre corresponde a un contenedor administrativo conocido del SEA. */
  function esContenedorAdministrativo(nombre) {
    const limpio = textoComparacion(nombre);
    if (!limpio) return false;
    return PATRONES_CONTENEDOR_SEA.some(function (patron) {
      return patron.test(limpio);
    });
  }

  /** Busca el índice del primer segmento geoespacial relevante dentro de una ruta. */
  function indiceSeccionGeoespacial(ruta) {
    if (!ruta || !ruta.length) return -1;
    for (let i = 0; i < ruta.length; i++) {
      if (esSeccionGeoespacialRelevante(ruta[i])) return i;
    }
    return -1;
  }

  function rutaCategoria(documento) {
    const categoria = documento && documento.categoria;
    return (categoria && categoria.length) ? categoria : [SEA.CATEGORIA_SIN_NOMBRE];
  }

  /** Resume, por cada categoría raíz, cuántas secciones y archivos propios tiene. */
  function analizarRaices(documentos) {
    const raices = new Map();
    (documentos || []).forEach(function (documento) {
      const ruta = rutaCategoria(documento);
      const raiz = ruta[0];
      if (!raices.has(raiz)) raices.set(raiz, { secciones: new Set(), directos: 0, total: 0 });
      const info = raices.get(raiz);
      info.total++;
      if (ruta.length > 1) info.secciones.add(ruta[1]);
      else info.directos++;
    });
    return raices;
  }

  /**
   * Es contenedor genérico si no tiene archivos colgando directamente de él y
   * agrupa dos o más secciones. La condición de "sin archivos propios" evita
   * descartar una categoría que sí es temática por sí misma.
   */
  function esContenedorGenerico(info) {
    return info.directos === 0 && info.secciones.size >= MINIMO_SECCIONES_CONTENEDOR;
  }

  /**
   * Asigna `grupo` (array), `grupoTexto` y `contenedor` a cada documento.
   * Se ejecuta una sola vez sobre el conjunto completo del escaneo, para que
   * las carpetas no cambien según lo que el usuario seleccione después.
   */
  function calcularGrupos(documentos) {
    const raices = analizarRaices(documentos);
    const contenedores = new Set();
    raices.forEach(function (info, raiz) {
      if (esContenedorGenerico(info) || (esContenedorAdministrativo(raiz) && info.secciones.size >= MINIMO_SECCIONES_CONTENEDOR)) {
        contenedores.add(raiz);
      }
    });

    (documentos || []).forEach(function (documento) {
      const ruta = rutaCategoria(documento);
      const idxGeo = indiceSeccionGeoespacial(ruta);

      if (idxGeo > 0) {
        documento.grupo = ruta.slice(idxGeo);
        documento.grupoTexto = documento.grupo.join(' > ');
        documento.contenedor = ruta.slice(0, idxGeo).join(' > ');
        return;
      }

      const esContenedor = contenedores.has(ruta[0]) && ruta.length > 1;
      const grupo = esContenedor ? ruta.slice(1) : ruta.slice();

      documento.grupo = grupo;
      documento.grupoTexto = grupo.join(' > ');
      documento.contenedor = esContenedor ? ruta[0] : '';
    });

    return documentos;
  }

  /** Ruta de grupo de un documento, con respaldo para escaneos antiguos. */
  function obtenerGrupo(documento) {
    if (documento && documento.grupo && documento.grupo.length) return documento.grupo;
    return rutaCategoria(documento);
  }

  function obtenerGrupoTexto(documento) {
    if (documento && documento.grupoTexto) return documento.grupoTexto;
    return obtenerGrupo(documento).join(' > ');
  }

  /** Grupo de primer nivel: es el que se ofrece como filtro en el popup. */
  function obtenerGrupoRaiz(documento) {
    return obtenerGrupo(documento)[0] || SEA.CATEGORIA_SIN_NOMBRE;
  }

  SEA.grouping = {
    calcularGrupos: calcularGrupos,
    analizarRaices: analizarRaices,
    esContenedorGenerico: esContenedorGenerico,
    esSeccionGeoespacialRelevante: esSeccionGeoespacialRelevante,
    obtenerGrupo: obtenerGrupo,
    obtenerGrupoTexto: obtenerGrupoTexto,
    obtenerGrupoRaiz: obtenerGrupoRaiz
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
