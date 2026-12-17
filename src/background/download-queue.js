/**
 * SEA Bulk Downloader — Cola de descargas con concurrencia limitada.
 *
 * El estado vive en el service worker y se persiste en chrome.storage.local
 * para sobrevivir al cierre del popup y al reciclado del service worker.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});
  const normalize = SEA.normalize;
  const ESTADOS = SEA.ESTADOS;

  let estado = estadoVacio();
  let rehidratado = false;
  let alCambiar = function () {};

  function estadoVacio() {
    return {
      activa: false,
      cancelada: false,
      concurrenciaMaxima: SEA.CONFIG_DEFECTO.concurrenciaMaxima,
      proyecto: '',
      carpetaRaiz: '',
      pagina: null,
      orden: [],
      documentos: {},
      pendientes: [],
      enCurso: [],
      completados: [],
      fallidos: [],
      cancelados: [],
      porDownloadId: {},
      saveAs: false,
      bloqueo: '',
      diagnosticoPendiente: false,
      sugerencias: 0,
      destinoPrevisto: '',
      rutaReal: '',
      iniciadaEn: null,
      actualizadaEn: null
    };
  }

  /** Carga el estado persistido la primera vez que se necesita. */
  async function asegurarEstado() {
    if (rehidratado) return estado;
    rehidratado = true;
    const guardado = await SEA.storage.leerEstadoCola();
    if (guardado && guardado.orden) estado = Object.assign(estadoVacio(), guardado);
    return estado;
  }

  async function persistir() {
    estado.actualizadaEn = new Date().toISOString();
    await SEA.storage.guardarEstadoCola(estado);
    try {
      alCambiar(obtenerEstadoCola());
    } catch (error) {
      /* el popup puede estar cerrado */
    }
  }

  // ---------------------------------------------------------------- destinos

  /** Carpeta raíz propuesta: SEA_<PROYECTO_NORMALIZADO>. */
  function construirCarpetaRaiz(proyecto, config) {
    return normalize.construirCarpetaRaiz(proyecto, config);
  }

  /**
   * Carpeta del documento: el primer nivel es el grupo temático numerado y los
   * siguientes son sus subgrupos, con un largo más corto para no agotar la ruta.
   */
  function construirCarpetaCategoria(categoria, indiceCategoria, config) {
    if (config && config.usarSubcarpetasPorCategoria === false) return '';
    const niveles = (categoria && categoria.length ? categoria : [SEA.CATEGORIA_SIN_NOMBRE])
      .slice(0, SEA.LIMITES.NIVELES_MAXIMOS_CARPETA)
      .map(function (nivel, indice) {
        return normalize.normalizarNombreCarpeta(
          nivel,
          indice === 0 ? SEA.LIMITES.LARGO_MAXIMO_SEGMENTO : SEA.LIMITES.LARGO_MAXIMO_SUBCARPETA
        );
      });

    niveles[0] = String(indiceCategoria).padStart(2, '0') + '_' + niveles[0];
    return niveles.join('/');
  }

  /**
   * Asigna `filenameDestino` a cada documento respetando categorías,
   * numeración secuencial y longitud máxima de ruta.
   */
  function asignarDestinos(documentos, proyecto, config) {
    const carpetaRaiz = construirCarpetaRaiz(proyecto, config);
    const indicesCategoria = new Map();
    const contadores = new Map();

    documentos.forEach(function (documento) {
      // Las carpetas siguen el grupo temático, no la categoría cruda: en el SEA
      // el primer nivel suele ser un contenedor administrativo.
      const grupo = SEA.grouping.obtenerGrupo(documento);
      // El número de carpeta corresponde al grupo temático: todos sus subgrupos
      // cuelgan de la misma carpeta numerada.
      const claveGrupo = SEA.grouping.obtenerGrupoRaiz(documento);
      const claveSubgrupo = SEA.grouping.obtenerGrupoTexto(documento) || SEA.CATEGORIA_SIN_NOMBRE;
      if (!indicesCategoria.has(claveGrupo)) indicesCategoria.set(claveGrupo, indicesCategoria.size + 1);
      const indiceCategoria = indicesCategoria.get(claveGrupo);

      // La numeración de archivos se reinicia en cada carpeta final.
      const consecutivo = (contadores.get(claveSubgrupo) || 0) + 1;
      contadores.set(claveSubgrupo, consecutivo);

      const prefijo = (config && config.prefijoSecuencial === false)
        ? ''
        : normalize.prefijoSecuencial(consecutivo);

      const nombreArchivo = prefijo + normalize.normalizarNombreArchivo(documento.nombre, documento.extension);
      const carpeta = construirCarpetaCategoria(grupo, indiceCategoria, config);
      const ruta = [carpetaRaiz, carpeta, nombreArchivo].filter(Boolean).join('/');

      documento.filenameDestino = normalize.limitarLongitudRuta(ruta, SEA.LIMITES.LARGO_MAXIMO_RUTA);
      documento.extensionDesconocida = !documento.extension;
    });

    return { carpetaRaiz: carpetaRaiz, documentos: documentos };
  }

  // -------------------------------------------------------------------- cola

  /** Prepara una cola nueva a partir de los documentos seleccionados. */
  async function crearCola(documentos, configuracion) {
    await asegurarEstado();
    const config = Object.assign({}, SEA.CONFIG_DEFECTO, configuracion || {});
    const proyecto = (configuracion && configuracion.proyecto) || '';
    const lista = (documentos || []).map(function (documento) {
      return Object.assign({}, documento, {
        estado: ESTADOS.EN_COLA,
        error: '',
        downloadId: null,
        fechaDescarga: ''
      });
    });

    const asignacion = asignarDestinos(lista, proyecto, config);

    // Incluir automáticamente la ficha técnica PROYECTO.txt en la raíz del expediente
    if (configuracion && configuracion.pagina && SEA.csvExport && typeof SEA.csvExport.exportarProyectoTxt === 'function') {
      const contenidoTxt = SEA.csvExport.exportarProyectoTxt(configuracion.pagina);
      if (contenidoTxt) {
        const itemTxt = {
          id: 'doc-proyecto-txt-' + Date.now(),
          nombre: 'PROYECTO.txt',
          extension: 'txt',
          grupoExtension: 'documentos',
          url: 'data:text/plain;charset=utf-8,' + encodeURIComponent(contenidoTxt),
          categoria: ['00_Ficha_Proyecto'],
          categoriaTexto: 'Ficha del Proyecto',
          filenameDestino: asignacion.carpetaRaiz + '/PROYECTO.txt',
          seleccionado: true,
          estado: ESTADOS.EN_COLA,
          error: '',
          downloadId: null,
          fechaDescarga: ''
        };
        lista.unshift(itemTxt);
      }
    }

    estado = estadoVacio();
    estado.activa = lista.length > 0;
    estado.concurrenciaMaxima = Math.min(
      SEA.LIMITES.CONCURRENCIA_MAXIMA,
      Math.max(SEA.LIMITES.CONCURRENCIA_MINIMA, Number(config.concurrenciaMaxima) || 3)
    );
    estado.proyecto = proyecto;
    estado.carpetaRaiz = asignacion.carpetaRaiz;
    estado.pagina = (configuracion && configuracion.pagina) || null;
    estado.saveAs = config.saveAs === true;
    estado.diagnosticoPendiente = true;
    estado.iniciadaEn = new Date().toISOString();

    lista.forEach(function (documento) {
      estado.documentos[documento.id] = documento;
      estado.orden.push(documento.id);
      estado.pendientes.push(documento.id);
    });

    await persistir();
    return obtenerEstadoCola();
  }

  /** Inicia el procesamiento respetando la concurrencia máxima. */
  async function iniciarCola() {
    await asegurarEstado();
    estado.cancelada = false;
    estado.activa = estado.pendientes.length > 0 || estado.enCurso.length > 0;
    await procesarSiguiente();
    return obtenerEstadoCola();
  }

  /** Lanza tantas descargas como permita la concurrencia configurada. */
  async function procesarSiguiente() {
    await asegurarEstado();

    while (!estado.cancelada
      && !estado.bloqueo
      && estado.enCurso.length < estado.concurrenciaMaxima
      && estado.pendientes.length > 0) {
      const id = estado.pendientes.shift();
      const documento = estado.documentos[id];
      if (!documento) continue;

      documento.estado = ESTADOS.DESCARGANDO;
      estado.enCurso.push(id);

      try {
        const downloadId = await chrome.downloads.download({
          url: documento.url,
          filename: documento.filenameDestino,
          conflictAction: 'uniquify',
          saveAs: estado.saveAs === true
        });
        documento.downloadId = downloadId;
        estado.porDownloadId[String(downloadId)] = id;

        if (estado.diagnosticoPendiente) {
          estado.diagnosticoPendiente = false;
          programarDiagnostico(downloadId);
        }

        await verificarEstadoDescarga(downloadId);
      } catch (error) {
        registrarResultado(id, ESTADOS.FALLIDO, (error && error.message) ? error.message : String(error));
      }
    }

    if (!estado.pendientes.length && !estado.enCurso.length) estado.activa = false;
    await persistir();
  }

  /**
   * Revisa la primera descarga del lote para detectar si el navegador está
   * exigiendo una confirmación por archivo. Si es así detiene la cola: es
   * preferible un aviso a 150 cuadros de diálogo encadenados.
   */
  function programarDiagnostico(downloadId) {
    setTimeout(function () {
      revisarConfirmacionManual(downloadId).catch(function () { /* sin cola */ });
    }, SEA.LIMITES.MS_DIAGNOSTICO_DESCARGA);
  }

  function detectarBloqueo(item) {
    if (!item) return '';
    // Sin nombre de archivo asignado = el navegador aún espera al usuario.
    if (item.state === 'in_progress' && !item.filename) return SEA.BLOQUEOS.CONFIRMACION_DESTINO;
    if (item.danger && item.danger !== 'safe' && item.danger !== 'accepted') {
      return SEA.BLOQUEOS.ADVERTENCIA_SEGURIDAD;
    }
    return '';
  }

  async function revisarConfirmacionManual(downloadId) {
    const resultados = await chrome.downloads.search({ id: downloadId });
    const bloqueo = detectarBloqueo(resultados && resultados[0]);
    if (!bloqueo || estado.bloqueo) return;

    estado.bloqueo = bloqueo;
    await persistir();
  }

  /** Cuenta las rutas impuestas desde onDeterminingFilename (diagnóstico). */
  function registrarSugerencia(destino) {
    estado.sugerencias = (estado.sugerencias || 0) + 1;
    if (!estado.destinoPrevisto) estado.destinoPrevisto = destino;
  }

  /**
   * Compara dónde pidió la extensión guardar el archivo con dónde quedó.
   * Si la carpeta raíz no aparece en la ruta real, el navegador (o alguna otra
   * extensión de descargas) impuso su propio destino y la cola se detiene.
   */
  function verificarRutaDestino(documento, rutaReal) {
    if (!rutaReal || !documento || !documento.filenameDestino) return;

    const real = String(rutaReal).replace(/\\/g, '/');
    if (!estado.rutaReal) estado.rutaReal = rutaReal;
    if (!estado.destinoPrevisto) estado.destinoPrevisto = documento.filenameDestino;

    const raiz = estado.carpetaRaiz;
    if (!raiz || estado.bloqueo) return;
    if (real.indexOf('/' + raiz + '/') === -1) {
      estado.bloqueo = SEA.BLOQUEOS.RUTA_IGNORADA;
    }
  }

  /** Reanuda la cola después de que el usuario corrigió la causa del bloqueo. */
  async function reanudarCola() {
    await asegurarEstado();
    estado.bloqueo = '';
    estado.cancelada = false;
    estado.diagnosticoPendiente = false;
    estado.activa = estado.pendientes.length > 0 || estado.enCurso.length > 0;
    await procesarSiguiente();
    return obtenerEstadoCola();
  }

  /**
   * Cierra la carrera entre download() y onChanged: si la descarga ya terminó
   * antes de registrar el id, el evento no llega y hay que consultarla.
   */
  async function verificarEstadoDescarga(downloadId) {
    try {
      const resultados = await chrome.downloads.search({ id: downloadId });
      const item = resultados && resultados[0];
      if (!item) return;
      if (item.state === 'complete') {
        registrarResultado(estado.porDownloadId[String(downloadId)], ESTADOS.COMPLETADO, '', item.filename);
      } else if (item.state === 'interrupted') {
        registrarResultado(estado.porDownloadId[String(downloadId)], ESTADOS.FALLIDO, item.error || 'interrumpida');
      }
    } catch (error) {
      /* la descarga sigue en curso */
    }
  }

  function quitarDe(lista, id) {
    const indice = lista.indexOf(id);
    if (indice !== -1) lista.splice(indice, 1);
  }

  /** Marca un documento como completado, fallido o cancelado. */
  function registrarResultado(id, nuevoEstado, error, rutaFinal) {
    if (!id) return false;
    const documento = estado.documentos[id];
    if (!documento) return false;
    if (documento.estado === nuevoEstado) return false;
    if (documento.estado === ESTADOS.COMPLETADO || documento.estado === ESTADOS.FALLIDO) return false;

    quitarDe(estado.enCurso, id);
    quitarDe(estado.pendientes, id);
    documento.estado = nuevoEstado;

    if (nuevoEstado === ESTADOS.COMPLETADO) {
      documento.fechaDescarga = new Date().toISOString();
      if (rutaFinal) {
        documento.rutaFinal = rutaFinal;
        verificarRutaDestino(documento, rutaFinal);
      }
      estado.completados.push(id);
    } else if (nuevoEstado === ESTADOS.FALLIDO) {
      documento.error = error || 'Error desconocido';
      estado.fallidos.push(id);
    } else if (nuevoEstado === ESTADOS.CANCELADO) {
      estado.cancelados.push(id);
    }
    return true;
  }

  /** Procesa un evento chrome.downloads.onChanged. */
  async function manejarCambioDescarga(delta) {
    await asegurarEstado();
    const id = estado.porDownloadId[String(delta.id)];
    if (!id) return;

    let cambio = false;
    if (delta.state && delta.state.current === 'complete') {
      cambio = registrarResultado(id, ESTADOS.COMPLETADO, '', delta.filename ? delta.filename.current : '');
    } else if (delta.state && delta.state.current === 'interrupted') {
      const motivo = delta.error ? delta.error.current : 'interrumpida';
      cambio = motivo === 'USER_CANCELED'
        ? registrarResultado(id, ESTADOS.CANCELADO, motivo)
        : registrarResultado(id, ESTADOS.FALLIDO, motivo);
    } else if (delta.filename && delta.filename.current) {
      const documento = estado.documentos[id];
      if (documento) {
        documento.rutaFinal = delta.filename.current;
        verificarRutaDestino(documento, delta.filename.current);
        cambio = true;
      }
    }

    if (cambio) await procesarSiguiente();
  }

  /** Cancela lo que aún no ha comenzado; las descargas en curso continúan. */
  async function cancelarPendientes() {
    await asegurarEstado();
    estado.cancelada = true;
    const pendientes = estado.pendientes.slice();
    estado.pendientes = [];
    pendientes.forEach(function (id) { registrarResultado(id, ESTADOS.CANCELADO, 'Cancelada por el usuario'); });
    if (!estado.enCurso.length) estado.activa = false;
    await persistir();
    return obtenerEstadoCola();
  }

  async function limpiarCola() {
    await asegurarEstado();
    estado = estadoVacio();
    await persistir();
    return obtenerEstadoCola();
  }

  /**
   * Busca el documento asociado a una descarga que aún no conoce su id,
   * usado por onDeterminingFilename para completar extensiones desconocidas.
   */
  function buscarPorUrl(url) {
    const normalizada = normalize.normalizarUrl(url);
    for (let i = 0; i < estado.orden.length; i++) {
      const documento = estado.documentos[estado.orden[i]];
      if (!documento) continue;
      if (documento.urlNormalizada === normalizada || documento.url === url) return documento;
    }
    return null;
  }

  /** Estado serializable para el popup y el inventario. */
  function obtenerEstadoCola() {
    const documentos = estado.orden.map(function (id) { return estado.documentos[id]; }).filter(Boolean);
    return {
      activa: estado.activa,
      cancelada: estado.cancelada,
      bloqueo: estado.bloqueo,
      concurrenciaMaxima: estado.concurrenciaMaxima,
      proyecto: estado.proyecto,
      carpetaRaiz: estado.carpetaRaiz,
      pagina: estado.pagina,
      total: documentos.length,
      pendientes: estado.pendientes.length,
      enCurso: estado.enCurso.length,
      completados: estado.completados.length,
      fallidos: estado.fallidos.length,
      cancelados: estado.cancelados.length,
      sugerencias: estado.sugerencias || 0,
      destinoPrevisto: estado.destinoPrevisto || '',
      rutaReal: estado.rutaReal || '',
      iniciadaEn: estado.iniciadaEn,
      actualizadaEn: estado.actualizadaEn,
      documentos: documentos
    };
  }

  SEA.downloadQueue = {
    crearCola: crearCola,
    iniciarCola: iniciarCola,
    procesarSiguiente: procesarSiguiente,
    cancelarPendientes: cancelarPendientes,
    reanudarCola: reanudarCola,
    detectarBloqueo: detectarBloqueo,
    registrarSugerencia: registrarSugerencia,
    verificarRutaDestino: verificarRutaDestino,
    limpiarCola: limpiarCola,
    obtenerEstadoCola: obtenerEstadoCola,
    manejarCambioDescarga: manejarCambioDescarga,
    asegurarEstado: asegurarEstado,
    buscarPorUrl: buscarPorUrl,
    asignarDestinos: asignarDestinos,
    construirCarpetaRaiz: construirCarpetaRaiz,
    construirCarpetaCategoria: construirCarpetaCategoria,
    registrarObservador: function (callback) { alCambiar = callback || function () {}; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
