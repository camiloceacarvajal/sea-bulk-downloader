/**
 * SEA Bulk Downloader — Exportación de inventarios CSV y JSON.
 * CSV en UTF-8 con BOM y delimitador ";" para abrir directo en Excel (es-CL).
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});
  const normalize = SEA.normalize;

  const BOM = String.fromCharCode(0xFEFF);
  const DELIMITADOR = ';';

  SEA.COLUMNAS_INVENTARIO = [
    'id', 'proyecto', 'titulo_pagina', 'url_pagina', 'categoria', 'grupo_tematico',
    'nombre', 'extension', 'grupo_extension', 'url_archivo', 'seleccionado', 'estado',
    'archivo_destino', 'download_id', 'error', 'fecha_deteccion', 'fecha_descarga'
  ];

  function escaparCampo(valor) {
    const texto = valor === null || valor === undefined ? '' : String(valor);
    const necesitaComillas = texto.indexOf(DELIMITADOR) !== -1
      || texto.indexOf('"') !== -1
      || /[\r\n]/.test(texto)
      || texto !== texto.trim();
    if (!necesitaComillas) return texto;
    return '"' + texto.replace(/"/g, '""') + '"';
  }

  function filaDeDocumento(documento, pagina) {
    return [
      documento.id,
      pagina && pagina.proyecto ? pagina.proyecto : '',
      pagina && pagina.tituloPagina ? pagina.tituloPagina : '',
      pagina && pagina.url ? pagina.url : '',
      documento.categoriaTexto || (documento.categoria || []).join(' > '),
      SEA.grouping.obtenerGrupoTexto(documento),
      documento.nombre,
      documento.extension,
      documento.grupoExtension,
      documento.url,
      documento.seleccionado ? 'si' : 'no',
      documento.estado,
      documento.filenameDestino || '',
      documento.downloadId === undefined || documento.downloadId === null ? '' : documento.downloadId,
      documento.error || '',
      documento.fechaDeteccion || '',
      documento.fechaDescarga || ''
    ];
  }

  /** Devuelve el contenido completo del CSV (incluye BOM). */
  function exportarCSV(documentos, pagina) {
    const lineas = [SEA.COLUMNAS_INVENTARIO.join(DELIMITADOR)];
    (documentos || []).forEach(function (documento) {
      lineas.push(filaDeDocumento(documento, pagina).map(escaparCampo).join(DELIMITADOR));
    });
    return BOM + lineas.join('\r\n') + '\r\n';
  }

  /** Devuelve el contenido del inventario JSON con formato legible. */
  function exportarJSON(documentos, pagina) {
    return JSON.stringify({
      generadoPor: 'SEA Bulk Downloader ' + SEA.VERSION_EXTRACTOR,
      generadoEn: new Date().toISOString(),
      pagina: pagina || null,
      totales: resumirEstados(documentos || []),
      documentos: documentos || []
    }, null, 2);
  }

  function resumirEstados(documentos) {
    const totales = { total: documentos.length, seleccionados: 0 };
    documentos.forEach(function (documento) {
      if (documento.seleccionado) totales.seleccionados++;
      totales[documento.estado] = (totales[documento.estado] || 0) + 1;
    });
    return totales;
  }

  /** Nombre sugerido para el archivo de inventario. */
  function nombreArchivoInventario(pagina, extension) {
    const proyecto = normalize.normalizarNombreCarpeta(
      (pagina && pagina.proyecto) || SEA.PROYECTO_SIN_NOMBRE, 40
    );
    const fecha = new Date().toISOString().slice(0, 10);
    return 'inventario_SEA_' + proyecto + '_' + fecha + '.' + extension;
  }

  /**
   * Genera el archivo PROYECTO.txt con estructura lógica clara y humana,
   * ideal para ser editado en el bloc de notas y consumido directamente por la Minuta.
   */
  function exportarProyectoTxt(pagina) {
    if (!pagina) return '';
    const lineas = [];
    const a = function (t) { lineas.push(t); };

    a('================================================================================');
    a('FICHA TÉCNICA DEL PROYECTO SEIA — MINISTERIO DE BIENES NACIONALES');
    a('================================================================================\n');

    a('TIPO DE EVALUACIÓN:');
    a(pagina.tipoEvaluacion || pagina.tipoDocumento || 'DIA');
    a('');

    a('NOMBRE DEL PROYECTO:');
    a(pagina.proyecto || '');
    a('');

    a('TITULAR:');
    a(pagina.titular || '');
    a('');

    a('REPRESENTANTE LEGAL:');
    a(pagina.repLegal || '');
    a('');

    a('RAZÓN DE INGRESO:');
    a(pagina.razonIngreso || '');
    a('');

    a('FECHA DE INGRESO:');
    a(pagina.fechaIngreso || '');
    a('');

    a('REGIÓN:');
    a(pagina.region || '');
    a('');

    a('COMUNAS:');
    a(pagina.comunas || '');
    a('');

    a('TIPOLOGÍA DE PROYECTO:');
    a(pagina.tipologiaProyecto || '');
    a('');

    a('TIPOLOGÍA DE PARTES, OBRAS Y ACCIONES:');
    a(pagina.tipologiaObras || '');
    a('');

    a('OBJETIVO:');
    a(pagina.objetivo || '');
    a('');

    a('DESCRIPCIÓN:');
    if (Array.isArray(pagina.descripcion) && pagina.descripcion.length) {
      pagina.descripcion.forEach(function (p) {
        a(p);
        a('');
      });
    } else if (pagina.descripcion) {
      a(pagina.descripcion);
      a('');
    } else {
      a('');
    }

    a('ENLACE OFICIAL:');
    a(pagina.url || pagina.enlaceOficial || '');
    a('');

    return lineas.join('\n');
  }

  SEA.csvExport = {
    exportarCSV: exportarCSV,
    exportarJSON: exportarJSON,
    exportarProyectoTxt: exportarProyectoTxt,
    escaparCampo: escaparCampo,
    filaDeDocumento: filaDeDocumento,
    nombreArchivoInventario: nombreArchivoInventario,
    resumirEstados: resumirEstados,
    DELIMITADOR: DELIMITADOR,
    BOM: BOM
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
