/* Pruebas de src/shared/classifier.js y src/shared/profiles.js */
(function (global) {
  'use strict';

  const T = global.SEA_TEST;
  const SEA = global.SEA;
  const C = SEA.classifier;

  function documento(parcial) {
    return Object.assign({
      nombre: '', categoria: [], categoriaTexto: '', url: '', extension: '', grupoExtension: 'otro'
    }, parcial);
  }

  T.registrar('clasificarExtension reconoce zip como geoespacial', function () {
    T.igual(C.clasificarExtension('zip'), 'geoespacial');
    T.igual(C.clasificarExtension('ZIP'), 'geoespacial');
    T.igual(C.clasificarExtension('kmz'), 'geoespacial');
  });

  T.registrar('clasificarExtension distingue documentos, imágenes y comprimidos', function () {
    T.igual(C.clasificarExtension('pdf'), 'documento');
    T.igual(C.clasificarExtension('xlsx'), 'documento');
    T.igual(C.clasificarExtension('jpg'), 'imagen');
    T.igual(C.clasificarExtension('rar'), 'comprimido');
    T.igual(C.clasificarExtension(''), 'otro');
    T.igual(C.clasificarExtension('exe'), 'otro');
  });

  T.registrar('esArchivoDescargable acepta archivos y rechaza navegación', function () {
    T.igual(C.esArchivoDescargable('https://seia.sea.gob.cl/archivos/a/Flora.zip', 'Flora'), true);
    T.igual(C.esArchivoDescargable('https://seia.sea.gob.cl/archivos/a/Cap1.pdf', 'Capítulo 1'), true);
    T.igual(C.esArchivoDescargable('#seccion', 'Ir a la sección'), false);
    T.igual(C.esArchivoDescargable('javascript:printElement()', 'Imprimir'), false);
    T.igual(C.esArchivoDescargable('mailto:contacto@sea.gob.cl', 'Escribir'), false);
    T.igual(C.esArchivoDescargable('https://www.sea.gob.cl/contenido/normativa', 'Normativa'), false);
  });

  T.registrar('esArchivoDescargable acepta endpoints de descarga del SEA', function () {
    T.igual(
      C.esArchivoDescargable('https://seia.sea.gob.cl/documentos/documento.php?idDocumento=2168757356', 'Certificado'),
      true
    );
    T.igual(C.esArchivoDescargable('https://infofirma.sea.gob.cl/DocumentosSEA/getXmlFile?docId=1', 'XML'), true);
  });

  T.registrar('esArchivoDescargable respeta el atributo download', function () {
    T.igual(C.esArchivoDescargable('https://seia.sea.gob.cl/ver/1234', 'Anexo', { tieneAtributoDownload: true }), true);
  });

  T.registrar('los perfiles detectan flora y fauna como biodiversidad', function () {
    const flora = documento({
      nombre: 'Área de influencia de flora',
      categoriaTexto: 'Georreferenciación del área de influencia del proyecto',
      url: 'https://seia.sea.gob.cl/archivos/area_influencia_flora.zip',
      extension: 'zip'
    });
    const perfiles = SEA.profiles.detectarPerfiles(flora);
    T.afirmar(perfiles.indexOf('biodiversidad') !== -1, 'debe coincidir con biodiversidad');
    T.afirmar(perfiles.indexOf('area-influencia') !== -1, 'debe coincidir con áreas de influencia');
    T.afirmar(perfiles.indexOf('zip-sig') !== -1, 'un zip debe coincidir con el perfil SIG');
  });

  T.registrar('los perfiles detectan RCA e ICSARA como jurídico-administrativo', function () {
    const rca = documento({
      nombre: 'Resolución de Calificación Ambiental',
      categoriaTexto: 'Documentos del expediente',
      url: 'https://seia.sea.gob.cl/archivos/RCA_2026.pdf',
      extension: 'pdf'
    });
    T.afirmar(SEA.profiles.detectarPerfiles(rca).indexOf('juridico') !== -1, 'RCA es jurídico-administrativo');

    const icsara = documento({
      nombre: 'ICSARA N°1',
      categoriaTexto: 'Adenda',
      url: 'https://seia.sea.gob.cl/archivos/icsara1.pdf',
      extension: 'pdf'
    });
    T.afirmar(SEA.profiles.detectarPerfiles(icsara).indexOf('juridico') !== -1, 'ICSARA es jurídico-administrativo');
  });

  T.registrar('el perfil de obras excluye las áreas de influencia', function () {
    const obra = documento({
      nombre: 'Aerogeneradores',
      categoriaTexto: 'Georreferenciación de las partes, obras y acciones del proyecto',
      url: 'https://seia.sea.gob.cl/archivos/e5a_Aerogenerador.zip',
      extension: 'zip'
    });
    T.afirmar(SEA.profiles.detectarPerfiles(obra).indexOf('obras') !== -1, 'debe ser obra del proyecto');

    const areaInfluencia = documento({
      nombre: 'Área de influencia de aerogeneradores',
      categoriaTexto: 'Georreferenciación del área de influencia del proyecto',
      url: 'https://seia.sea.gob.cl/archivos/AI_aerogeneradores.zip',
      extension: 'zip'
    });
    T.afirmar(SEA.profiles.detectarPerfiles(areaInfluencia).indexOf('obras') === -1,
      'un área de influencia no debe marcarse como obra');
  });

  T.registrar('aplicarPerfil marca sólo los documentos que coinciden', function () {
    const documentos = [
      documento({ nombre: 'Flora', extension: 'zip', categoriaTexto: 'Área de influencia', url: 'a/flora.zip' }),
      documento({ nombre: 'Capítulo 1', extension: 'pdf', categoriaTexto: 'Capítulos EIA', url: 'a/cap1.pdf' })
    ];
    documentos.forEach(function (item) { item.perfilCoincidente = SEA.profiles.detectarPerfiles(item); });

    SEA.profiles.aplicarPerfil(documentos, 'zip-sig');
    T.igual(documentos[0].seleccionado, true, 'el zip queda seleccionado');
    T.igual(documentos[1].seleccionado, false, 'el pdf queda fuera');

    SEA.profiles.aplicarPerfil(documentos, 'todo');
    T.igual(documentos[1].seleccionado, true, 'el perfil "todo" selecciona todo');
  });

  T.registrar('esProbableSIG distingue cartografía de anexos comprimidos', function () {
    T.igual(C.esProbableSIG(documento({
      extension: 'zip',
      nombre: 'Acopio temporal',
      categoriaTexto: 'Georreferenciación de las partes, obras y acciones del proyecto',
      url: 'a/acopio.zip'
    })), true);
    T.igual(C.esProbableSIG(documento({ extension: 'pdf', nombre: 'Capítulo 1', url: 'a/cap1.pdf' })), false);
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
