/* Pruebas de src/shared/csv-export.js y de la asignación de rutas de descarga. */
(function (global) {
  'use strict';

  const T = global.SEA_TEST;
  const SEA = global.SEA;

  function documento(parcial) {
    return Object.assign({
      id: 'id-1',
      nombre: 'Archivo',
      url: 'https://seia.sea.gob.cl/archivos/a.zip',
      urlNormalizada: 'https://seia.sea.gob.cl/archivos/a.zip',
      extension: 'zip',
      grupoExtension: 'geoespacial',
      categoria: ['Categoría'],
      categoriaTexto: 'Categoría',
      seleccionado: true,
      estado: SEA.ESTADOS.DETECTADO,
      fechaDeteccion: '2026-07-28T12:00:00.000Z'
    }, parcial);
  }

  const pagina = {
    url: 'https://infofirma.sea.gob.cl/DocumentosSEA/MostrarDocumento?docId=1',
    tituloPagina: 'Documento - EIA',
    proyecto: 'Parque Híbrido Las Quintas'
  };

  T.registrar('el CSV incluye BOM, cabecera y delimitador punto y coma', function () {
    const csv = SEA.csvExport.exportarCSV([documento({})], pagina);
    T.igual(csv.charCodeAt(0), 0xFEFF, 'debe comenzar con BOM');
    T.contiene(csv, SEA.COLUMNAS_INVENTARIO.join(';'));
    T.igual(SEA.COLUMNAS_INVENTARIO.length, 17);
    T.contiene(csv, 'grupo_tematico');
  });

  T.registrar('el CSV escapa comillas, saltos de línea y punto y coma', function () {
    T.igual(SEA.csvExport.escaparCampo('Flora; Fauna'), '"Flora; Fauna"');
    T.igual(SEA.csvExport.escaparCampo('Dice "hola"'), '"Dice ""hola"""');
    T.igual(SEA.csvExport.escaparCampo('linea1\nlinea2'), '"linea1\nlinea2"');
    T.igual(SEA.csvExport.escaparCampo('simple'), 'simple');
  });

  T.registrar('el inventario incluye archivos no seleccionados y fallidos', function () {
    const documentos = [
      documento({ id: 'a', nombre: 'Flora', seleccionado: true, estado: SEA.ESTADOS.COMPLETADO }),
      documento({ id: 'b', nombre: 'Fauna', seleccionado: false, estado: SEA.ESTADOS.DETECTADO }),
      documento({ id: 'c', nombre: 'Ruido', seleccionado: true, estado: SEA.ESTADOS.FALLIDO, error: 'SERVER_FAILED' })
    ];
    const csv = SEA.csvExport.exportarCSV(documentos, pagina);
    const lineas = csv.trim().split('\r\n');
    T.igual(lineas.length, 4, 'cabecera + 3 documentos');
    T.contiene(csv, 'SERVER_FAILED');
    T.contiene(csv, ';no;');
  });

  T.registrar('el JSON de inventario resume los totales por estado', function () {
    const json = JSON.parse(SEA.csvExport.exportarJSON([
      documento({ id: 'a', estado: SEA.ESTADOS.COMPLETADO }),
      documento({ id: 'b', estado: SEA.ESTADOS.FALLIDO, seleccionado: false })
    ], pagina));
    T.igual(json.totales.total, 2);
    T.igual(json.totales.seleccionados, 1);
    T.igual(json.totales.completado, 1);
    T.igual(json.documentos.length, 2);
    T.igual(json.pagina.proyecto, 'Parque Híbrido Las Quintas');
  });

  T.registrar('nombreArchivoInventario usa el proyecto normalizado', function () {
    const nombre = SEA.csvExport.nombreArchivoInventario(pagina, 'csv');
    T.contiene(nombre, 'inventario_SEA_Parque_Hibrido_Las_Quintas');
    T.afirmar(/\.csv$/.test(nombre), 'debe terminar en .csv');
  });

  T.registrar('exportarProyectoTxt genera la ficha técnica estructurada para la Minuta', function () {
    const datosPagina = {
      proyecto: 'Ampliación Piscicultura Puyehue',
      tipoDocumento: 'DIA',
      tipoEvaluacion: 'DIA',
      titular: 'Salmones Blumar S.A.',
      repLegal: 'Nombre de Ejemplo',
      razonIngreso: 'Modificación de proyecto',
      fechaIngreso: '21 de octubre de 2026',
      region: 'Los Lagos',
      comunas: 'Puyehue',
      tipologiaProyecto: 'n.5',
      tipologiaObras: 'a.7',
      objetivo: 'Ampliación de piscicultura',
      descripcion: ['Párrafo 1 de prueba', 'Párrafo 2 de prueba'],
      url: 'https://infofirma.sea.gob.cl/test'
    };
    const txt = SEA.csvExport.exportarProyectoTxt(datosPagina);
    T.contiene(txt, 'TIPO DE EVALUACIÓN:\nDIA');
    T.contiene(txt, 'NOMBRE DEL PROYECTO:\nAmpliación Piscicultura Puyehue');
    T.contiene(txt, 'TITULAR:\nSalmones Blumar S.A.');
    T.contiene(txt, 'Párrafo 1 de prueba');
    T.contiene(txt, 'Párrafo 2 de prueba');
    T.contiene(txt, 'https://infofirma.sea.gob.cl/test');
  });

  T.registrar('asignarDestinos numera carpetas y archivos por categoría', function () {
    const documentos = [
      documento({ id: '1', nombre: 'Acopio temporal', categoria: ['Georreferenciación de obras'], categoriaTexto: 'Georreferenciación de obras' }),
      documento({ id: '2', nombre: 'Aerogeneradores', categoria: ['Georreferenciación de obras'], categoriaTexto: 'Georreferenciación de obras' }),
      documento({ id: '3', nombre: 'AI Flora', categoria: ['Área de influencia'], categoriaTexto: 'Área de influencia' })
    ];
    SEA.downloadQueue.asignarDestinos(documentos, 'Parque Híbrido Las Quintas', SEA.CONFIG_DEFECTO);

    T.igual(documentos[0].filenameDestino,
      'SEA_Parque_Hibrido_Las_Quintas/01_Georreferenciacion_de_obras/001_Acopio_temporal.zip');
    T.igual(documentos[1].filenameDestino,
      'SEA_Parque_Hibrido_Las_Quintas/01_Georreferenciacion_de_obras/002_Aerogeneradores.zip');
    T.igual(documentos[2].filenameDestino,
      'SEA_Parque_Hibrido_Las_Quintas/02_Area_de_influencia/001_AI_Flora.zip');
  });

  T.registrar('asignarDestinos respeta las subcategorías y el límite de niveles', function () {
    const documentos = [documento({
      nombre: 'Área de influencia de ruido',
      categoria: ['Georreferenciación del área de influencia', 'Medio físico', 'Atmósfera', 'Niveles de ruido'],
      categoriaTexto: 'Georreferenciación del área de influencia > Medio físico > Atmósfera > Niveles de ruido'
    })];
    SEA.downloadQueue.asignarDestinos(documentos, 'Proyecto X', SEA.CONFIG_DEFECTO);
    const partes = documentos[0].filenameDestino.split('/');
    T.igual(partes.length, 5, 'raíz + 3 niveles de categoría + archivo');
    T.igual(partes[0], 'SEA_Proyecto_X');
    T.igual(partes[1], '01_Georreferenciacion_del_area_de_influencia');
    T.igual(partes[4], '001_Area_de_influencia_de_ruido.zip');
  });

  T.registrar('asignarDestinos permite desactivar subcarpetas y prefijos', function () {
    const documentos = [documento({ nombre: 'Flora' })];
    SEA.downloadQueue.asignarDestinos(documentos, 'Proyecto X', {
      usarSubcarpetasPorCategoria: false,
      prefijoSecuencial: false
    });
    T.igual(documentos[0].filenameDestino, 'SEA_Proyecto_X/Flora.zip');
  });

  T.registrar('asignarDestinos marca los archivos sin extensión conocida', function () {
    const documentos = [documento({ nombre: 'Certificado de recepción', extension: '', grupoExtension: 'otro' })];
    SEA.downloadQueue.asignarDestinos(documentos, 'Proyecto X', SEA.CONFIG_DEFECTO);
    T.igual(documentos[0].extensionDesconocida, true);
    T.contiene(documentos[0].filenameDestino, '001_Certificado_de_recepcion');
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
