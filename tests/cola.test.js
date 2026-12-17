/* Pruebas de src/background/download-queue.js con una API chrome.downloads falsa. */
(function (global) {
  'use strict';

  const T = global.SEA_TEST;
  const SEA = global.SEA;
  const cola = SEA.downloadQueue;

  function documentos(cantidad) {
    const lista = [];
    for (let i = 1; i <= cantidad; i++) {
      lista.push({
        id: 'doc-' + i,
        nombre: 'Archivo ' + i,
        url: 'https://seia.sea.gob.cl/archivos/archivo' + i + '.zip',
        urlNormalizada: 'https://seia.sea.gob.cl/archivos/archivo' + i + '.zip',
        extension: 'zip',
        grupoExtension: 'geoespacial',
        categoria: ['Cartografía'],
        categoriaTexto: 'Cartografía',
        seleccionado: true,
        estado: SEA.ESTADOS.DETECTADO
      });
    }
    return lista;
  }

  /** Instala un chrome.downloads falso y devuelve el registro de llamadas. */
  function instalarChromeFalso(respuestaBusqueda, urlQueFalla) {
    const registro = { descargas: [], siguienteId: 0 };
    global.chrome = {
      downloads: {
        download: function (opciones) {
          if (urlQueFalla && opciones.url.indexOf(urlQueFalla) !== -1) {
            return Promise.reject(new Error('URL inválida'));
          }
          registro.descargas.push(opciones);
          registro.siguienteId++;
          return Promise.resolve(registro.siguienteId);
        },
        search: function (consulta) {
          return Promise.resolve([Object.assign({ id: consulta.id }, respuestaBusqueda)]);
        }
      }
    };
    if (!global.chrome.downloads) throw new Error('No se pudo instalar el chrome falso');
    return registro;
  }

  const EN_CURSO = { state: 'in_progress', filename: 'C:\\Descargas\\archivo.zip', danger: 'safe' };
  const esperar = function (ms) { return new Promise(function (r) { global.setTimeout(r, ms); }); };

  T.registrar('la cola respeta la concurrencia máxima', async function () {
    const registro = instalarChromeFalso(EN_CURSO);
    await cola.crearCola(documentos(5), { proyecto: 'Proyecto X', concurrenciaMaxima: 2 });
    const estado = await cola.iniciarCola();

    T.igual(registro.descargas.length, 2, 'sólo dos descargas simultáneas');
    T.igual(estado.enCurso, 2);
    T.igual(estado.pendientes, 3);
    T.igual(registro.descargas[0].conflictAction, 'uniquify');
    T.igual(registro.descargas[0].saveAs, false, 'nunca se pide el cuadro de guardar');
  });

  T.registrar('al completarse una descarga se lanza la siguiente', async function () {
    const registro = instalarChromeFalso(EN_CURSO);
    await cola.crearCola(documentos(5), { proyecto: 'Proyecto X', concurrenciaMaxima: 2 });
    await cola.iniciarCola();

    await cola.manejarCambioDescarga({
      id: 1,
      state: { current: 'complete' },
      filename: { current: 'C:\\Users\\ccea\\Downloads\\SEA_Proyecto_X\\01_Cartografia\\001_Archivo_1.zip' }
    });
    T.igual(registro.descargas.length, 3, 'entra una nueva descarga');

    const estado = cola.obtenerEstadoCola();
    T.igual(estado.completados, 1);
    T.igual(estado.enCurso, 2);
  });

  T.registrar('un archivo fallido no detiene la cola', async function () {
    const registro = instalarChromeFalso(EN_CURSO, 'archivo2.zip');
    await cola.crearCola(documentos(4), { proyecto: 'Proyecto X', concurrenciaMaxima: 2 });
    const estado = await cola.iniciarCola();

    T.igual(estado.fallidos, 1, 'el segundo archivo falla');
    T.igual(estado.enCurso, 2, 'la cola sigue con los siguientes');
    T.afirmar(registro.descargas.length >= 2, 'se siguieron lanzando descargas');
  });

  T.registrar('la extensión reimpone su ruta en onDeterminingFilename', async function () {
    instalarChromeFalso(EN_CURSO);
    await cola.crearCola(documentos(2), { proyecto: 'Proyecto X', concurrenciaMaxima: 2 });
    await cola.iniciarCola();

    const documento = cola.obtenerEstadoCola().documentos[0];
    const destino = SEA.downloadEvents.resolverDestino({
      url: documento.url,
      filename: 'C:\\Descargas\\archivo1.zip'
    });
    T.igual(destino, documento.filenameDestino, 'debe sugerir la ruta completa de la extensión');

    T.igual(SEA.downloadEvents.resolverDestino({ url: 'https://otro.sitio/x.zip', filename: 'x.zip' }), null,
      'no interviene en descargas ajenas');
  });

  T.registrar('completa la extensión cuando la URL no la declara', async function () {
    instalarChromeFalso(EN_CURSO);
    const lista = documentos(1);
    lista[0].url = 'https://seia.sea.gob.cl/documentos/documento.php?idDocumento=99';
    lista[0].urlNormalizada = lista[0].url;
    lista[0].extension = '';
    await cola.crearCola(lista, { proyecto: 'Proyecto X' });
    await cola.iniciarCola();

    const destino = SEA.downloadEvents.resolverDestino({
      url: lista[0].url,
      filename: 'C:\\Descargas\\certificado.pdf'
    });
    T.afirmar(/\.pdf$/.test(destino), 'debe heredar la extensión del navegador: ' + destino);
  });

  T.registrar('detecta cuando el navegador ignoró la carpeta de destino', async function () {
    instalarChromeFalso(EN_CURSO);
    await cola.crearCola(documentos(4), { proyecto: 'Proyecto X', concurrenciaMaxima: 1 });
    await cola.iniciarCola();

    await cola.manejarCambioDescarga({
      id: 1,
      state: { current: 'complete' },
      filename: { current: 'C:\\Users\\ccea\\Downloads\\39c_archivo1.zip' }
    });

    const estado = cola.obtenerEstadoCola();
    T.igual(estado.bloqueo, SEA.BLOQUEOS.RUTA_IGNORADA, 'la cola debe detenerse');
    T.contiene(estado.rutaReal, '39c_archivo1.zip');
    T.contiene(estado.destinoPrevisto, 'SEA_Proyecto_X/');
  });

  T.registrar('no marca bloqueo cuando la ruta sí se respetó', async function () {
    instalarChromeFalso(EN_CURSO);
    await cola.crearCola(documentos(3), { proyecto: 'Proyecto X', concurrenciaMaxima: 1 });
    await cola.iniciarCola();

    await cola.manejarCambioDescarga({
      id: 1,
      state: { current: 'complete' },
      filename: { current: 'C:\\Users\\ccea\\Downloads\\SEA_Proyecto_X\\01_Cartografia\\001_Archivo_1.zip' }
    });

    T.igual(cola.obtenerEstadoCola().bloqueo, '', 'sin bloqueo');
  });

  T.registrar('detectarBloqueo reconoce la confirmación y la advertencia', function () {
    T.igual(cola.detectarBloqueo({ state: 'in_progress', filename: '' }),
      SEA.BLOQUEOS.CONFIRMACION_DESTINO);
    T.igual(cola.detectarBloqueo({ state: 'in_progress', filename: 'a.zip', danger: 'uncommon' }),
      SEA.BLOQUEOS.ADVERTENCIA_SEGURIDAD);
    T.igual(cola.detectarBloqueo({ state: 'in_progress', filename: 'a.zip', danger: 'safe' }), '');
    T.igual(cola.detectarBloqueo({ state: 'complete', filename: 'a.zip', danger: 'accepted' }), '');
  });

  T.registrar('la cola se detiene si el navegador pide confirmar cada archivo', async function () {
    const original = SEA.LIMITES.MS_DIAGNOSTICO_DESCARGA;
    SEA.LIMITES.MS_DIAGNOSTICO_DESCARGA = 5;
    try {
      const registro = instalarChromeFalso({ state: 'in_progress', filename: '', danger: 'safe' });
      await cola.crearCola(documentos(6), { proyecto: 'Proyecto X', concurrenciaMaxima: 2 });
      await cola.iniciarCola();
      T.igual(registro.descargas.length, 2);

      await esperar(40);
      T.igual(cola.obtenerEstadoCola().bloqueo, SEA.BLOQUEOS.CONFIRMACION_DESTINO);

      // Aunque termine una descarga, no se lanzan más mientras dure el bloqueo.
      await cola.manejarCambioDescarga({ id: 1, state: { current: 'complete' }, filename: { current: 'a.zip' } });
      T.igual(registro.descargas.length, 2, 'la cola quedó detenida');

      instalarChromeFalso(EN_CURSO).descargas.length = 0;
      const estado = await cola.reanudarCola();
      T.igual(estado.bloqueo, '', 'el bloqueo se limpia al reanudar');
      T.afirmar(estado.enCurso > 0, 'la cola vuelve a trabajar');
    } finally {
      SEA.LIMITES.MS_DIAGNOSTICO_DESCARGA = original;
    }
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
