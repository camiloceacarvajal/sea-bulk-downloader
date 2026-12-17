/* Pruebas de src/content/extractor.js sobre los fixtures HTML. */
(function (global) {
  'use strict';

  const T = global.SEA_TEST;
  const SEA = global.SEA;

  const BASE = 'https://infofirma.sea.gob.cl/DocumentosSEA/MostrarDocumento?docId=2026/07/08/demo';

  async function extraer(fixture, baseUrl) {
    const html = await T.cargarFixture(fixture);
    const doc = T.analizarHTML(html);
    return SEA.extractor.extraerDocumentosSEA({ doc: doc, baseUrl: baseUrl || BASE });
  }

  function porNombre(documentos, fragmento) {
    return documentos.find(function (documento) {
      return documento.nombre.indexOf(fragmento) !== -1;
    });
  }

  T.registrar('detecta todos los ZIP de una lista simple sin duplicar', async function () {
    const resultado = await extraer('fixture-01-lista-simple.html');
    T.igual(resultado.documentos.length, 3, 'deben detectarse 3 archivos');
    resultado.documentos.forEach(function (documento) {
      T.igual(documento.extension, 'zip');
      T.igual(documento.grupoExtension, 'geoespacial');
    });
  });

  T.registrar('conserva la categoría del encabezado que precede a la lista', async function () {
    const resultado = await extraer('fixture-01-lista-simple.html');
    T.igualProfundo(
      resultado.documentos[0].categoria,
      ['Georreferenciación de las partes, obras y acciones del proyecto']
    );
  });

  T.registrar('conserva la jerarquía de listas anidadas', async function () {
    const resultado = await extraer('fixture-02-lista-anidada.html');
    T.igual(resultado.documentos.length, 3);

    const flora = porNombre(resultado.documentos, 'AI Flora');
    T.igualProfundo(flora.categoria, [
      'Antecedentes Generales del proyecto',
      'Georreferenciación del área de influencia del proyecto'
    ]);

    const plataforma = porNombre(resultado.documentos, 'Plataforma');
    T.igual(
      plataforma.categoriaTexto,
      'Antecedentes Generales del proyecto > Georreferenciación de las partes, obras y acciones del proyecto'
    );
  });

  T.registrar('mantiene los nombres con tildes en el inventario', async function () {
    const resultado = await extraer('fixture-03-acentos.html');
    const quiropteros = porNombre(resultado.documentos, 'Quirópteros');
    T.afirmar(!!quiropteros, 'debe detectar el capítulo de quirópteros');
    T.igual(quiropteros.extension, 'pdf');
    T.contiene(
      SEA.normalize.normalizarNombreArchivo(quiropteros.nombre, quiropteros.extension),
      'Quiropteros.pdf'
    );
  });

  T.registrar('detecta archivos con parámetros en la URL y endpoints del SEA', async function () {
    const resultado = await extraer('fixture-04-query-string.html');
    T.igual(resultado.documentos.length, 3);

    const paisaje = porNombre(resultado.documentos, 'Paisaje');
    T.igual(paisaje.extension, 'zip');

    const certificado = porNombre(resultado.documentos, 'Certificado');
    T.igual(certificado.extension, '', 'el endpoint no declara extensión');
    T.igual(certificado.grupoExtension, 'otro');

    const informe = porNombre(resultado.documentos, 'Informe final');
    T.igual(informe.extension, 'pdf', 'la extensión viene en la query');
  });

  T.registrar('elimina duplicados por URL normalizada', async function () {
    const resultado = await extraer('fixture-05-duplicados.html');
    T.igual(resultado.documentos.length, 2, 'las tres variantes del capítulo 1 son el mismo archivo');
  });

  T.registrar('no detecta archivos en una página sin descargas', async function () {
    const resultado = await extraer('fixture-06-sin-archivos.html');
    T.igual(resultado.documentos.length, 0);
    T.igual(resultado.pagina.tipoDocumento, 'DIA');
  });

  T.registrar('clasifica correctamente una lista con tipos mixtos', async function () {
    const resultado = await extraer('fixture-07-mixto.html');
    const grupos = {};
    resultado.documentos.forEach(function (documento) {
      grupos[documento.grupoExtension] = (grupos[documento.grupoExtension] || 0) + 1;
    });
    T.igual(resultado.documentos.length, 6);
    T.igual(grupos.documento, 2, 'pdf y xlsx');
    T.igual(grupos.geoespacial, 2, 'zip y kml');
    T.igual(grupos.imagen, 1);
    T.igual(grupos.comprimido, 1);
    T.igualProfundo(resultado.documentos[0].categoria,
      ['Capítulos EIA', 'Predicción y evaluación del impacto ambiental']);
  });

  T.registrar('resuelve enlaces relativos contra la URL de la página', async function () {
    const resultado = await extraer('fixture-08-relativos.html',
      'https://seia.sea.gob.cl/documentos/expediente.php?id=1');
    T.igual(resultado.documentos.length, 3);
    resultado.documentos.forEach(function (documento) {
      T.contiene(documento.url, 'https://seia.sea.gob.cl/', 'la URL debe quedar absoluta');
    });
    T.igual(
      porNombre(resultado.documentos, 'Resumen Ejecutivo').url,
      'https://seia.sea.gob.cl/archivos/2026/07/07/Resumen_Ejecutivo.pdf'
    );
  });

  T.registrar('usa "Sin categoría" cuando no hay títulos ni encabezados', async function () {
    const resultado = await extraer('fixture-09-sin-categoria.html');
    T.igual(resultado.documentos.length, 3, 'incluye enlaces en tabla y en párrafo');
    resultado.documentos.forEach(function (documento) {
      T.igual(documento.categoriaTexto, SEA.CATEGORIA_SIN_NOMBRE);
    });
  });

  T.registrar('genera nombres de archivo seguros desde textos con caracteres inválidos', async function () {
    const resultado = await extraer('fixture-10-caracteres-invalidos.html');
    T.igual(resultado.documentos.length, 2);
    resultado.documentos.forEach(function (documento) {
      const nombre = SEA.normalize.normalizarNombreArchivo(documento.nombre, documento.extension);
      T.afirmar(!/[<>:"/\\|?*]/.test(nombre), 'nombre inseguro: ' + nombre);
    });
  });

  T.registrar('extrae la jerarquía contenida en el texto del enlace', async function () {
    const resultado = await extraer('fixture-11-expediente-real.html');
    const fauna = porNombre(resultado.documentos, 'fauna vertebrada');
    T.igual(fauna.nombre, 'Área de influencia de fauna vertebrada');
    T.igualProfundo(fauna.categoria, [
      'Antecedentes Generales del proyecto',
      'Georreferenciación del área de influencia del proyecto',
      'Ecosistemas terrestres',
      'Animales silvestres'
    ]);
    T.igual(fauna.nombreOriginal.indexOf('Ecosistemas terrestres'), 0, 'conserva el texto original');
  });

  T.registrar('procesa el expediente real completo', async function () {
    const resultado = await extraer('fixture-11-expediente-real.html');
    T.igual(resultado.documentos.length, 11, 'se detectan todos los enlaces descargables');
    T.igual(resultado.pagina.tipoDocumento, 'EIA');
    T.contiene(resultado.pagina.proyecto, 'Parque Híbrido Eólico');

    const pas = porNombre(resultado.documentos, 'Permiso Ambiental Sectorial 138');
    T.igualProfundo(pas.categoria, ['Capítulos EIA', 'Plan de cumplimiento de la legislación ambiental aplicable']);

    const certificado = porNombre(resultado.documentos, 'Certificado de recepción');
    T.contiene(certificado.categoriaTexto, 'Archivos de Gran Tamaño');

    const literal = porNombre(resultado.documentos, 'Centrales generadoras');
    T.igualProfundo(literal.categoria, ['Antecedentes Generales del proyecto', 'Tipología de Proyecto:']);
  });

  T.registrar('permite desactivar la jerarquía del texto del enlace', async function () {
    const html = await T.cargarFixture('fixture-11-expediente-real.html');
    const resultado = SEA.extractor.extraerDocumentosSEA({
      doc: T.analizarHTML(html),
      baseUrl: BASE,
      usarJerarquiaDelTextoDelEnlace: false
    });
    const fauna = porNombre(resultado.documentos, 'fauna vertebrada');
    T.contiene(fauna.nombre, 'Ecosistemas terrestres >');
    T.igual(fauna.categoria.length, 2, 'sólo la jerarquía de listas');
  });

  T.registrar('separa secciones hermanas en HTML de DIA con li sin cerrar y desambigua capas repetidas', function () {
    const html = [
      '<html><body>',
      '<h1 align=center>Declaración de Impacto Ambiental</h1>',
      '<h2 align=center>"AMPLIACION PISCICULTURA PUYEHUE"</h2>',
      '<h3 align=center>Salmones Blumar S.A.<br /> Rep. Legal: Nombre de Ejemplo</h3>',
      '<ul><li><b>Antecedentes Generales del proyecto</b><ul>',
      '<li><b>Representación cartográfica en Datum WGS84 de las partes, obras y acciones del proyecto</b><ul>',
      '<li><a href="https://seia.sea.gob.cl/archivos/Equipamiento_Pnts.zip">Equipamiento_Pnts</a></li>',
      '</ul></li>',
      '<li><b>Georreferenciación de las Áreas de influencia del proyecto</b><ul>',
      '<li><a href="https://seia.sea.gob.cl/archivos/AI_Flora_Poly.zip">Ecosistemas terrestres &gt; Plantas &gt; Área de influencia de flora - AI_Flora_Poly.zip</a></li>',
      '</ul></li>',
      '<li><b>Georreferenciación de la caracterización de la DIA</b><ul>',
      '<li><a href="https://seia.sea.gob.cl/archivos/Estaciones_Fauna_Pnts.zip">Ecosistemas terrestres &gt; Animales silvestres &gt; Estaciones de muestreo de fauna terrestre - Estaciones_Fauna_Pnts.zip</a></li>',
      '<li><a href="https://seia.sea.gob.cl/archivos/Lineas_Sherman_Lin.zip">Ecosistemas terrestres &gt; Animales silvestres &gt; Estaciones de muestreo de fauna terrestre - Lineas_Sherman_Lin.zip</a></li>',
      '</ul></li>',
      '</ul>',
      '<b>Resumen ejecutivo</b><ul>',
      '<li><a href="https://seia.sea.gob.cl/archivos/B___RESUMEN_EJECUTIVO.pdf">B - RESUMEN EJECUTIVO</a></li>',
      '</ul>',
      '<b>Anexos</b><ul>',
      '<li><a href="https://seia.sea.gob.cl/archivos/A01___LEGALES.zip">A01 - LEGALES</a></li>',
      '</ul>',
      '</ul></body></html>'
    ].join('\n');

    const resultado = SEA.extractor.extraerDocumentosSEA({ doc: T.analizarHTML(html), baseUrl: BASE });
    T.igual(resultado.documentos.length, 6);

    resultado.documentos.forEach(function (doc) {
      T.afirmar(doc.categoriaTexto.indexOf('Salmones Blumar') === -1,
        'no debe capturar el h3 de portada como categoría: ' + doc.categoriaTexto);
    });

    const obras = porNombre(resultado.documentos, 'Equipamiento_Pnts');
    T.igual(obras.grupo[0], 'Representación cartográfica en Datum WGS84 de las partes, obras y acciones del proyecto');

    const ai = porNombre(resultado.documentos, 'Área de influencia de flora');
    T.igualProfundo(ai.grupo, ['Georreferenciación de las Áreas de influencia del proyecto', 'Ecosistemas terrestres', 'Plantas']);

    const sherman = porNombre(resultado.documentos, 'Lineas_Sherman_Lin');
    T.afirmar(!!sherman, 'debe conservar el nombre técnico cuando hay colisión');
    T.igual(sherman.grupo[0], 'Georreferenciación de la caracterización de la DIA');

    const anexo = porNombre(resultado.documentos, 'A01 - LEGALES');
    T.igualProfundo(anexo.grupo, ['Anexos']);
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
