/* Pruebas de src/shared/normalize.js */
(function (global) {
  'use strict';

  const T = global.SEA_TEST;
  const N = global.SEA.normalize;

  T.registrar('normalizarTexto elimina tildes y colapsa espacios', function () {
    T.igual(N.normalizarTexto('  Área   de  influencia\n'), 'Area de influencia');
    T.igual(N.normalizarTexto('Georreferenciación'), 'Georreferenciacion');
  });

  T.registrar('normalizarNombreArchivo elimina caracteres inválidos', function () {
    T.igual(
      N.normalizarNombreArchivo('PAS 138: obras hidráulicas / cauces <revisión> ¿2026?', 'zip'),
      'PAS_138_obras_hidraulicas_cauces_revision_2026.zip'
    );
    T.igual(N.normalizarNombreArchivo('anexo\\adjunto|final*', 'pdf'), 'anexoadjuntofinal.pdf');
  });

  T.registrar('normalizarNombreArchivo elimina tildes y paréntesis', function () {
    T.igual(N.normalizarNombreArchivo('Baja tensión (PV)', 'zip'), 'Baja_tension_PV.zip');
    T.igual(N.normalizarNombreArchivo('Área de influencia - AI Fauna', 'zip'), 'Area_de_influencia_AI_Fauna.zip');
  });

  T.registrar('normalizarNombreArchivo no duplica la extensión ni deja nombres vacíos', function () {
    T.igual(N.normalizarNombreArchivo('Paisaje.zip', 'zip'), 'Paisaje.zip');
    T.igual(N.normalizarNombreArchivo('   ', 'pdf'), 'archivo.pdf');
  });

  T.registrar('extraerExtension reconoce URL con query string', function () {
    T.igual(N.extraerExtension('https://seia.sea.gob.cl/archivos/Paisaje.zip?download=1', 'Paisaje'), 'zip');
    T.igual(N.extraerExtension('https://seia.sea.gob.cl/descargarArchivo?id=9&file=Informe.pdf', 'Informe'), 'pdf');
  });

  T.registrar('extraerExtension ignora extensiones de páginas web', function () {
    T.igual(N.extraerExtension('https://seia.sea.gob.cl/documentos/documento.php?idDocumento=21', 'Certificado'), '');
    T.igual(N.extraerExtension('https://infofirma.sea.gob.cl/DocumentosSEA/MostrarDocumento?docId=2026/07/08/ab', ''), '');
  });

  T.registrar('extraerExtension usa el texto del enlace como respaldo', function () {
    T.igual(N.extraerExtension('https://seia.sea.gob.cl/getFile?id=77', 'AI Ruido Humanos.zip'), 'zip');
  });

  T.registrar('normalizarUrl colapsa barras duplicadas y quita el ancla', function () {
    T.igual(
      N.normalizarUrl('https://seia.sea.gob.cl//archivos/2026/07/07/Cap1.pdf#seccion2'),
      'https://seia.sea.gob.cl/archivos/2026/07/07/Cap1.pdf'
    );
    T.igual(
      N.normalizarUrl('/archivos/Zoit.zip', 'https://seia.sea.gob.cl/documentos/expediente.php'),
      'https://seia.sea.gob.cl/archivos/Zoit.zip'
    );
  });

  T.registrar('normalizarNombreCarpeta recorta a la longitud máxima', function () {
    const larga = 'Elementos naturales y artificiales que componen el patrimonio cultural, '
      + 'arqueológico, paleontológico y arquitectónico de la zona de estudio';
    const carpeta = N.normalizarNombreCarpeta(larga);
    T.afirmar(carpeta.length <= global.SEA.LIMITES.LARGO_MAXIMO_SEGMENTO,
      'la carpeta debe respetar el largo máximo: ' + carpeta.length);
    T.afirmar(carpeta.indexOf('Elementos_naturales') === 0, 'debe conservar el inicio del nombre');
  });

  T.registrar('construirCarpetaRaiz usa el prefijo SEA_', function () {
    T.igual(
      N.construirCarpetaRaiz('Parque Híbrido Las Quintas', {}),
      'SEA_Parque_Hibrido_Las_Quintas'
    );
    T.igual(N.construirCarpetaRaiz('Cualquiera', { carpetaRaizPersonalizada: 'Mis descargas SEA' }), 'Mis_descargas_SEA');
  });

  T.registrar('prefijoSecuencial usa tres dígitos', function () {
    T.igual(N.prefijoSecuencial(1), '001_');
    T.igual(N.prefijoSecuencial(42), '042_');
  });

  T.registrar('limitarLongitudRuta conserva la extensión y no fragmenta la carpeta entre archivos', function () {
    const larga = 'SEA_Proyecto/01_Categoria_muy_larga_con_mucho_texto_de_relleno/'
      + '001_' + 'A'.repeat(200) + '.zip';
    const recortada = N.limitarLongitudRuta(larga, 120);
    T.afirmar(recortada.length <= 120, 'debe respetar el límite: ' + recortada.length);
    T.afirmar(/\.zip$/.test(recortada), 'debe terminar en .zip');

    const corto = N.limitarLongitudRuta(
      'SEA_Proyecto/01_Georreferenciacion_de_las_Areas_de_influencia/Medio_fisico/001_Corto.zip',
      140
    );
    const largo = N.limitarLongitudRuta(
      'SEA_Proyecto/01_Georreferenciacion_de_las_Areas_de_influencia/Medio_fisico/002_' + 'B'.repeat(120) + '.zip',
      140
    );
    T.igual(
      corto.split('/').slice(0, -1).join('/'),
      largo.split('/').slice(0, -1).join('/'),
      'dos archivos de la misma categoría deben compartir exactamente la misma ruta de carpetas'
    );
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
