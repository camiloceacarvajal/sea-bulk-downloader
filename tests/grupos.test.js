/* Pruebas de src/shared/grouping.js (grupos temáticos y carpetas). */
(function (global) {
  'use strict';

  const T = global.SEA_TEST;
  const SEA = global.SEA;
  const BASE = 'https://infofirma.sea.gob.cl/DocumentosSEA/MostrarDocumento?docId=demo';

  function documento(categoria, nombre) {
    return {
      id: 'id-' + (nombre || categoria.join('-')),
      nombre: nombre || 'Archivo',
      url: 'https://seia.sea.gob.cl/archivos/' + (nombre || 'a') + '.zip',
      extension: 'zip',
      grupoExtension: 'geoespacial',
      categoria: categoria,
      categoriaTexto: categoria.join(' > '),
      seleccionado: true,
      estado: SEA.ESTADOS.DETECTADO
    };
  }

  T.registrar('un contenedor genérico cede su lugar a la sección temática', function () {
    const documentos = [
      documento(['Antecedentes Generales del proyecto', 'Georreferenciación de las partes, obras y acciones del proyecto'], 'Acopio'),
      documento(['Antecedentes Generales del proyecto', 'Georreferenciación del área de influencia del proyecto', 'Medio físico'], 'Ruido'),
      documento(['Antecedentes Generales del proyecto', 'Georreferenciación de las líneas de base del proyecto'], 'Calicatas')
    ];
    SEA.grouping.calcularGrupos(documentos);

    T.igual(documentos[0].grupo[0], 'Georreferenciación de las partes, obras y acciones del proyecto');
    T.igual(documentos[1].grupo[0], 'Georreferenciación del área de influencia del proyecto');
    T.igual(documentos[2].grupo[0], 'Georreferenciación de las líneas de base del proyecto');
    T.igual(documentos[1].contenedor, 'Antecedentes Generales del proyecto');
    T.igualProfundo(documentos[1].grupo, ['Georreferenciación del área de influencia del proyecto', 'Medio físico']);
    T.igual(documentos[1].categoria.length, 3, 'la categoría original se conserva');
  });

  T.registrar('una raíz con archivos propios no se colapsa', function () {
    const documentos = [
      documento(['Resumen ejecutivo'], 'Resumen'),
      documento(['Resumen ejecutivo', 'Anexos'], 'Anexo 1'),
      documento(['Resumen ejecutivo', 'Otros'], 'Anexo 2')
    ];
    SEA.grouping.calcularGrupos(documentos);
    documentos.forEach(function (item) {
      T.igual(item.grupo[0], 'Resumen ejecutivo');
      T.igual(item.contenedor, '');
    });
  });

  T.registrar('una raíz con una sola sección conserva su nombre', function () {
    const documentos = [
      documento(['Capítulos EIA', 'Línea de Base'], 'Hidrología'),
      documento(['Capítulos EIA', 'Línea de Base'], 'Flora')
    ];
    SEA.grouping.calcularGrupos(documentos);
    T.igualProfundo(documentos[0].grupo, ['Capítulos EIA', 'Línea de Base']);
  });

  T.registrar('los documentos sin categoría quedan en su propio grupo', function () {
    const documentos = [documento([SEA.CATEGORIA_SIN_NOMBRE], 'Suelto')];
    SEA.grouping.calcularGrupos(documentos);
    T.igual(documentos[0].grupoTexto, SEA.CATEGORIA_SIN_NOMBRE);
  });

  T.registrar('el expediente real se separa por tema y no por contenedor', async function () {
    const html = await T.cargarFixture('fixture-11-expediente-real.html');
    const resultado = SEA.extractor.extraerDocumentosSEA({ doc: T.analizarHTML(html), baseUrl: BASE });

    const raices = [];
    resultado.documentos.forEach(function (item) {
      const raiz = SEA.grouping.obtenerGrupoRaiz(item);
      if (raices.indexOf(raiz) === -1) raices.push(raiz);
    });

    T.afirmar(raices.indexOf('Antecedentes Generales del proyecto') === -1,
      'el contenedor no debe aparecer como grupo: ' + JSON.stringify(raices));
    T.afirmar(raices.indexOf('Capítulos EIA') === -1, 'el segundo contenedor tampoco');
    T.afirmar(raices.indexOf('Georreferenciación de las partes, obras y acciones del proyecto') !== -1);
    T.afirmar(raices.indexOf('Georreferenciación del área de influencia del proyecto') !== -1);
    T.afirmar(raices.indexOf('Línea de Base') !== -1);
    T.afirmar(raices.indexOf('Plan de cumplimiento de la legislación ambiental aplicable') !== -1);
    T.igual(raices.length, 6, 'seis grupos temáticos: ' + JSON.stringify(raices));
  });

  T.registrar('las carpetas de descarga siguen el grupo temático', async function () {
    const html = await T.cargarFixture('fixture-11-expediente-real.html');
    const resultado = SEA.extractor.extraerDocumentosSEA({ doc: T.analizarHTML(html), baseUrl: BASE });
    SEA.downloadQueue.asignarDestinos(resultado.documentos, 'Parque Híbrido Las Quintas', SEA.CONFIG_DEFECTO);

    const fauna = resultado.documentos.find(function (item) {
      return item.nombre.indexOf('fauna vertebrada') !== -1;
    });
    T.contiene(fauna.filenameDestino, 'SEA_Parque_Hibrido_Las_Quintas/');
    T.contiene(fauna.filenameDestino, '_Georreferenciacion_del_area_de_influencia_del_proyecto/');
    T.afirmar(fauna.filenameDestino.indexOf('Antecedentes_Generales') === -1,
      'el contenedor no debe crear carpeta: ' + fauna.filenameDestino);

    const acopio = resultado.documentos.find(function (item) { return item.nombre === 'Acopio temporal'; });
    T.contiene(acopio.filenameDestino,
      '_Georreferenciacion_de_las_partes_obras_y_acciones_del_proyecto/001_Acopio_temporal.zip');
    T.afirmar(acopio.filenameDestino.length <= SEA.LIMITES.LARGO_MAXIMO_RUTA, 'ruta dentro del límite');
  });

  T.registrar('promueve siempre los tres grupos GEO clave de una DIA aunque haya contenedores anidados', function () {
    const documentos = [
      documento([
        'Salmones Blumar S.A.',
        'Antecedentes Generales del proyecto',
        'Representación cartográfica en Datum WGS84 de las partes, obras y acciones del proyecto'
      ], 'Equipamiento_Pnts'),
      documento([
        'Salmones Blumar S.A.',
        'Antecedentes Generales del proyecto',
        'Georreferenciación de las Áreas de influencia del proyecto',
        'Ecosistemas terrestres',
        'Plantas'
      ], 'Área de influencia de flora'),
      documento([
        'Salmones Blumar S.A.',
        'Antecedentes Generales del proyecto',
        'Georreferenciación de la caracterización de la DIA',
        'Ecosistemas terrestres',
        'Animales silvestres'
      ], 'Estaciones de muestreo de fauna terrestre'),
      documento([
        'Antecedentes Generales del proyecto'
      ], 'Documento directo')
    ];

    SEA.grouping.calcularGrupos(documentos);

    T.igualProfundo(documentos[0].grupo, [
      'Representación cartográfica en Datum WGS84 de las partes, obras y acciones del proyecto'
    ]);
    T.igualProfundo(documentos[1].grupo, [
      'Georreferenciación de las Áreas de influencia del proyecto',
      'Ecosistemas terrestres',
      'Plantas'
    ]);
    T.igualProfundo(documentos[2].grupo, [
      'Georreferenciación de la caracterización de la DIA',
      'Ecosistemas terrestres',
      'Animales silvestres'
    ]);
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
