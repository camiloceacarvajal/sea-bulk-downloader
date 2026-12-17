/**
 * SEA Bulk Downloader — Extractor de documentos desde el DOM del SEA.
 *
 * Reconoce tres formas de jerarquía presentes en los expedientes:
 *   1. Listas anidadas:  <li><b>Categoría</b><ul><li><a>archivo</a></li></ul></li>
 *   2. Encabezados:      <h3>Capítulos EIA</h3><h4>Línea de Base</h4><ul>...</ul>
 *   3. Texto del enlace: "Medio físico > Atmósfera > ... - AI Ruido Fauna.zip"
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});
  const normalize = SEA.normalize;
  const classifier = SEA.classifier;

  /** Encabezados por debajo de este nivel se ignoran (h1/h2 son títulos de página). */
  const NIVEL_MINIMO_ENCABEZADO = 3;
  const LARGO_MAXIMO_CATEGORIA = 450;

  function texto(elemento) {
    return elemento ? normalize.limpiarTexto(elemento.textContent) : '';
  }

  function generarId() {
    const cripto = global.crypto;
    if (cripto && typeof cripto.randomUUID === 'function') return cripto.randomUUID();
    return 'doc-' + Math.random().toString(36).slice(2) + '-' + Date.now().toString(36);
  }

  function nivelEncabezado(elemento) {
    const etiqueta = (elemento.tagName || '').toLowerCase();
    const coincidencia = etiqueta.match(/^h([1-6])$/);
    if (coincidencia) return Number(coincidencia[1]);
    return 0;
  }

  /** Descarta textos booleanos del formulario SEA ("Sí:", "No") que no son categorías. */
  function esTituloDescartable(titulo) {
    if (!titulo || titulo.length > LARGO_MAXIMO_CATEGORIA) return true;
    if (/^(?:s[ií]|no)\s*:?$/i.test(titulo)) return true;
    return false;
  }

  /**
   * Descarta encabezados centrados de portada (titular / representante legal)
   * como `<h3 align=center>Titular<br>Rep. Legal: ...</h3>` en InfoFirma.
   */
  function esEncabezadoPortada(elemento, titulo) {
    if (!elemento || !titulo) return true;
    const alineacion = String((elemento.getAttribute && elemento.getAttribute('align')) || '').toLowerCase();
    if (alineacion === 'center') return true;
    if (/\b(?:rep\.?\s*legal|representante\s+legal)\b/i.test(titulo)) return true;
    return false;
  }

  /**
   * Reconstruye la ruta de encabezados que precede a un elemento.
   * Devuelve los títulos ordenados de más general a más específico.
   */
  function obtenerContextoEncabezados(elemento) {
    const encontrados = [];
    let nivelMinimo = 99;
    let actual = elemento;

    while (actual && actual.parentElement) {
      let hermano = actual.previousElementSibling;
      let primerHermanoUtil = true;

      while (hermano) {
        const etiqueta = (hermano.tagName || '').toLowerCase();
        if (etiqueta === 'br') { hermano = hermano.previousElementSibling; continue; }

        const nivel = nivelEncabezado(hermano);
        if (nivel >= NIVEL_MINIMO_ENCABEZADO && nivel < nivelMinimo) {
          const titulo = texto(hermano);
          if (!esTituloDescartable(titulo) && !esEncabezadoPortada(hermano, titulo)) {
            encontrados.push({ nivel: nivel, titulo: titulo });
            nivelMinimo = nivel;
          }
        } else if (primerHermanoUtil && (etiqueta === 'b' || etiqueta === 'strong') && nivelMinimo === 99) {
          // Título "falso" del SEA: <b>Archivos de Gran Tamaño</b><ul>...</ul>
          // Se trata como un h4 para que un h3 anterior siga siendo su sección.
          const titulo = texto(hermano);
          if (!esTituloDescartable(titulo)) {
            encontrados.push({ nivel: 4, titulo: titulo });
            nivelMinimo = 4;
          }
        }

        primerHermanoUtil = false;
        hermano = hermano.previousElementSibling;
      }

      actual = actual.parentElement;
      if ((actual.tagName || '').toLowerCase() === 'body') break;
    }

    return encontrados
      .sort(function (a, b) { return a.nivel - b.nivel; })
      .map(function (item) { return item.titulo; });
  }

  /** Título de categoría de un <li>: negritas, encabezados o texto directo. */
  function obtenerTituloCategoria(li) {
    const selectores = [':scope > b', ':scope > strong', ':scope > h1', ':scope > h2',
      ':scope > h3', ':scope > h4', ':scope > h5', ':scope > h6'];

    for (let i = 0; i < selectores.length; i++) {
      const elemento = li.querySelector(selectores[i]);
      if (elemento && !elemento.querySelector('a[href]')) {
        const titulo = texto(elemento);
        if (!esTituloDescartable(titulo) && !esEncabezadoPortada(elemento, titulo)) return titulo;
      }
    }

    let acumulado = '';
    const hijos = li.childNodes || [];
    for (let i = 0; i < hijos.length; i++) {
      if (hijos[i].nodeType === 3) acumulado += ' ' + (hijos[i].nodeValue || '');
    }
    const directo = normalize.limpiarTexto(acumulado);
    if (!esTituloDescartable(directo) && directo.length <= 120) return directo;

    return '';
  }

  function estaEnSublista(anchor, li) {
    let nodo = anchor.parentElement;
    while (nodo && nodo !== li) {
      const etiqueta = (nodo.tagName || '').toLowerCase();
      if (etiqueta === 'ul' || etiqueta === 'ol') return true;
      nodo = nodo.parentElement;
    }
    return false;
  }

  /** Enlaces que pertenecen a este <li> y no a una sublista suya. */
  function enlacesDirectos(li) {
    const todos = li.querySelectorAll('a[href]');
    const resultado = [];
    for (let i = 0; i < todos.length; i++) {
      if (!estaEnSublista(todos[i], li)) resultado.push(todos[i]);
    }
    return resultado;
  }

  /**
   * Separa el texto de un enlace en categorías y nombre.
   * "Medio físico > Atmósfera > Área de influencia de ruido - AI Ruido.zip"
   *   -> { nombre: "Área de influencia de ruido", categorias: ["Medio físico", "Atmósfera"] }
   */
  function interpretarTextoEnlace(textoEnlace, usarJerarquia) {
    const limpio = normalize.limpiarTexto(textoEnlace);
    if (!limpio) return { nombre: '', categorias: [] };
    if (!usarJerarquia) return { nombre: limpio, categorias: [] };

    const partes = limpio.split(/\s*>\s*/).map(function (parte) { return parte.trim(); })
      .filter(function (parte) { return parte.length > 0; });

    if (partes.length < 2) return { nombre: quitarNombreDeArchivo(limpio), categorias: [] };

    const hoja = partes.pop();
    const categorias = [];
    partes.forEach(function (parte) {
      if (parte.length > LARGO_MAXIMO_CATEGORIA) return;
      if (categorias.length && normalize.normalizarTexto(categorias[categorias.length - 1]).toLowerCase()
        === normalize.normalizarTexto(parte).toLowerCase()) {
        return;
      }
      categorias.push(parte);
    });
    return { nombre: quitarNombreDeArchivo(hoja), categorias: categorias };
  }

  /**
   * "Área de influencia de flora - area_influencia_flora.zip" -> "Área de influencia de flora".
   * Sólo recorta cuando lo que sigue al guion es efectivamente un nombre de archivo.
   */
  function quitarNombreDeArchivo(valor) {
    const coincidencia = valor.match(/^(.*\S)\s+-\s+(\S.*)$/);
    if (!coincidencia) return valor;
    const cola = coincidencia[2].match(/\.([a-zA-Z0-9]{1,8})$/);
    if (cola && normalize.esExtensionConocida(cola[1])) return coincidencia[1].trim();
    return valor;
  }

  function nombreDesdeUrl(url) {
    try {
      const objetivo = new URL(url, 'https://seia.sea.gob.cl/');
      const segmentos = normalize.decodificarSeguro(objetivo.pathname).split('/').filter(Boolean);
      return segmentos.length ? segmentos[segmentos.length - 1] : objetivo.hostname;
    } catch (error) {
      return String(url || '');
    }
  }

  /** Construye un DocumentoSEA a partir de un enlace, o null si no aplica. */
  function construirDocumento(anchor, ruta, contexto) {
    const href = anchor.getAttribute('href');
    if (!href) return null;

    let url;
    try {
      url = new URL(href, contexto.baseUrl || undefined).href;
    } catch (error) {
      return null;
    }

    const textoEnlace = texto(anchor) || normalize.limpiarTexto(anchor.getAttribute('title'));
    const tieneAtributoDownload = anchor.hasAttribute && anchor.hasAttribute('download');

    if (!classifier.esArchivoDescargable(url, textoEnlace, { tieneAtributoDownload: tieneAtributoDownload })) {
      return null;
    }

    const extension = normalize.extraerExtension(url, textoEnlace);
    const interpretacion = interpretarTextoEnlace(textoEnlace, contexto.usarJerarquiaDelTextoDelEnlace);
    const categoria = ruta.concat(interpretacion.categorias);
    const nombre = interpretacion.nombre || nombreDesdeUrl(url);

    const documento = {
      id: generarId(),
      nombre: nombre,
      nombreOriginal: textoEnlace || nombre,
      url: url,
      urlNormalizada: normalize.normalizarUrl(url, contexto.baseUrl),
      extension: extension,
      grupoExtension: classifier.clasificarExtension(extension),
      categoria: categoria.length ? categoria : [SEA.CATEGORIA_SIN_NOMBRE],
      categoriaTexto: '',
      textoContexto: normalize.limpiarTexto(anchor.getAttribute('title')) || '',
      seleccionado: true,
      perfilCoincidente: [],
      estado: SEA.ESTADOS.DETECTADO,
      fechaDeteccion: new Date().toISOString()
    };

    documento.categoriaTexto = documento.categoria.join(' > ');
    documento.perfilCoincidente = SEA.profiles.detectarPerfiles(documento);
    documento.esProbableSIG = classifier.esProbableSIG(documento);
    return documento;
  }

  function agregarDocumento(anchor, ruta, contexto) {
    const documento = construirDocumento(anchor, ruta, contexto);
    if (!documento) return;
    if (contexto.vistos.has(documento.urlNormalizada)) return;
    contexto.vistos.set(documento.urlNormalizada, documento);
    contexto.salida.push(documento);
  }

  /**
   * Extrae el nombre técnico sin extensión desde el sufijo "- archivo.ext" del
   * texto original del enlace o, en su defecto, desde la URL.
   */
  function extraerIdentificadorTecnico(documento) {
    const original = normalize.limpiarTexto(documento.nombreOriginal || '');
    if (original) {
      const partes = original.split(/\s*>\s*/);
      const hoja = partes[partes.length - 1] || '';
      const coincidencia = hoja.match(/^(.*\S)\s+-\s+(\S.*)$/);
      if (coincidencia) {
        const sinExt = coincidencia[2].replace(/\.([a-zA-Z0-9]{1,8})$/, '').trim();
        if (sinExt) return sinExt;
      }
    }
    const desdeUrl = nombreDesdeUrl(documento.url || '');
    return desdeUrl.replace(/\.([a-zA-Z0-9]{1,8})$/, '').trim();
  }

  /**
   * Cuando varios enlaces dentro de la misma categoría comparten exactamente
   * el mismo nombre descriptivo (por ejemplo 5 capas bajo "Estaciones de
   * muestreo de fauna terrestre - <Capa>.zip"), reincorpora el identificador
   * técnico del archivo para que no colisionen con el mismo nombre.
   */
  function desambiguarNombres(documentos) {
    const porClave = new Map();
    (documentos || []).forEach(function (doc) {
      const clave = (doc.categoriaTexto || '') + '||' + normalize.normalizarTexto(doc.nombre).toLowerCase();
      if (!porClave.has(clave)) porClave.set(clave, []);
      porClave.get(clave).push(doc);
    });

    porClave.forEach(function (grupo) {
      if (grupo.length < 2) return;
      grupo.forEach(function (doc) {
        const tecnico = extraerIdentificadorTecnico(doc);
        if (!tecnico) return;
        const nombreNorm = normalize.normalizarTexto(doc.nombre).toLowerCase();
        const tecnicoNorm = normalize.normalizarTexto(tecnico).toLowerCase();
        if (tecnicoNorm && nombreNorm.indexOf(tecnicoNorm) === -1) {
          doc.nombre = doc.nombre + ' - ' + tecnico;
        }
      });
    });
  }

  /**
   * Recorre una lista conservando la ruta de categorías acumulada.
   * Soporta el HTML mal cerrado del SEA donde un mismo `<li>` inicial contiene
   * múltiples secciones hermanas (`<b>Resumen ejecutivo</b><ul>...</ul>`,
   * `<h4>...</h4><ul>...</ul>`, `<b>Anexos</b><ul>...</ul>`) sin `</li>` intermedios.
   */
  function recorrerLista(lista, ruta, contexto) {
    const items = lista.querySelectorAll(':scope > li');

    for (let i = 0; i < items.length; i++) {
      const li = items[i];
      const tituloInicial = obtenerTituloCategoria(li);
      const rutaInicial = tituloInicial ? ruta.concat([tituloInicial]) : ruta;

      const enlaces = enlacesDirectos(li);
      for (let j = 0; j < enlaces.length; j++) {
        agregarDocumento(enlaces[j], rutaInicial, contexto);
      }

      const hijos = li.children || [];
      let yaVioSublista = false;
      let tituloSeccionHermana = '';

      for (let k = 0; k < hijos.length; k++) {
        const hijo = hijos[k];
        const etiqueta = (hijo.tagName || '').toLowerCase();

        if (etiqueta === 'ul' || etiqueta === 'ol') {
          let rutaSublista = rutaInicial;
          if (yaVioSublista && tituloSeccionHermana) {
            rutaSublista = ruta.concat([tituloSeccionHermana]);
          }
          yaVioSublista = true;
          tituloSeccionHermana = '';
          recorrerLista(hijo, rutaSublista, contexto);
        } else if (yaVioSublista && (etiqueta === 'b' || etiqueta === 'strong' || /^h[1-6]$/.test(etiqueta))) {
          if (!hijo.querySelector('a[href]')) {
            const candidato = texto(hijo);
            if (!esTituloDescartable(candidato) && !esEncabezadoPortada(hijo, candidato)) {
              tituloSeccionHermana = candidato;
            }
          }
        }
      }
    }

    return contexto.salida;
  }

  function esListaRaiz(lista) {
    const padre = lista.parentElement;
    if (!padre) return true;
    if (!padre.closest) return true;
    return !padre.closest('ul, ol');
  }

  /**
   * Punto de entrada: recorre el documento y devuelve la página y sus archivos.
   * @param {{doc?: Document, baseUrl?: string, usarJerarquiaDelTextoDelEnlace?: boolean}} [opciones]
   */
  function extraerDocumentosSEA(opciones) {
    const config = opciones || {};
    const doc = config.doc || global.document;
    const baseUrl = config.baseUrl
      || (doc && doc.location ? doc.location.href : '')
      || (global.location ? global.location.href : '');

    const contexto = {
      doc: doc,
      baseUrl: baseUrl,
      usarJerarquiaDelTextoDelEnlace: config.usarJerarquiaDelTextoDelEnlace !== false,
      vistos: new Map(),
      salida: []
    };

    // 1. Listas raíz, con el contexto de encabezados que las precede.
    const listas = doc.querySelectorAll('ul, ol');
    for (let i = 0; i < listas.length; i++) {
      const lista = listas[i];
      if (!esListaRaiz(lista)) continue;
      recorrerLista(lista, obtenerContextoEncabezados(lista), contexto);
    }

    // 2. Enlaces fuera de listas (tablas, párrafos, bloques sueltos).
    //    Los ya capturados en el paso 1 se descartan por URL normalizada.
    const enlaces = doc.querySelectorAll('a[href]');
    for (let j = 0; j < enlaces.length; j++) {
      agregarDocumento(enlaces[j], obtenerContextoEncabezados(enlaces[j]), contexto);
    }

    // 3. Desambiguar nombres idénticos en la misma categoría y promover grupos temáticos.
    desambiguarNombres(contexto.salida);
    SEA.grouping.calcularGrupos(contexto.salida);

    const pagina = SEA.pageMetadata.obtenerMetadatosPagina(doc, baseUrl);
    pagina.totalArchivos = contexto.salida.length;
    pagina.totalSeleccionados = contexto.salida.filter(function (item) { return item.seleccionado; }).length;
    pagina.versionExtractor = SEA.VERSION_EXTRACTOR;

    return { pagina: pagina, documentos: contexto.salida };
  }

  SEA.extractor = {
    extraerDocumentosSEA: extraerDocumentosSEA,
    recorrerLista: recorrerLista,
    obtenerTituloCategoria: obtenerTituloCategoria,
    obtenerContextoEncabezados: obtenerContextoEncabezados,
    interpretarTextoEnlace: interpretarTextoEnlace,
    enlacesDirectos: enlacesDirectos
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
