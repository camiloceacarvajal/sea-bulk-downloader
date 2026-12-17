/**
 * SEA Bulk Downloader — Controlador del popup.
 */
(function (global) {
  'use strict';

  const SEA = global.SEA;
  const MENSAJES = SEA.MENSAJES;

  /** Mismos archivos que declara el manifest, para reinyectar si hace falta. */
  const ARCHIVOS_CONTENIDO = [
    'src/shared/constants.js',
    'src/shared/normalize.js',
    'src/config/perfiles.js',
    'src/shared/profiles.js',
    'src/shared/classifier.js',
    'src/shared/grouping.js',
    'src/content/page-metadata.js',
    'src/content/extractor.js',
    'src/content/content-script.js'
  ];

  const vista = {
    pagina: null,
    documentos: [],
    busqueda: '',
    abiertas: new Set(),
    config: Object.assign({}, SEA.CONFIG_DEFECTO),
    tab: null,
    estadoCola: null,
    temporizador: null
  };

  const $ = function (id) { return document.getElementById(id); };

  // ------------------------------------------------------------------ ayudas

  function mensaje(texto, clase) {
    const pie = $('mensaje-pie');
    pie.textContent = texto || '';
    pie.className = 'pie' + (clase ? ' ' + clase : '');
  }

  /** El diálogo "guardar como" lo controla el navegador, no la extensión. */
  function detectarNavegador() {
    if (navigator.brave) return 'brave';
    if (/\bEdg\//.test(navigator.userAgent)) return 'edge';
    return 'chrome';
  }

  function urlConfiguracionDescargas() {
    return SEA.URLS_CONFIG_DESCARGAS[detectarNavegador()] || SEA.URLS_CONFIG_DESCARGAS.chrome;
  }

  function urlExtensiones() {
    return urlConfiguracionDescargas().replace('settings/downloads', 'extensions');
  }

  async function abrirUrlNavegador(url) {
    try {
      await chrome.tabs.create({ url: url });
      window.close();
    } catch (error) {
      try {
        await navigator.clipboard.writeText(url);
        mensaje('El navegador no permite abrirla desde aquí. Se copió ' + url
          + ': péguela en la barra de direcciones.');
      } catch (errorCopia) {
        mensaje('Abra manualmente ' + url + ' en una pestaña nueva.', 'error');
      }
    }
  }

  function abrirConfiguracionDescargas() {
    return abrirUrlNavegador(urlConfiguracionDescargas());
  }

  function esDominioSEA(url) {
    try {
      return /(^|\.)sea\.gob\.cl$/i.test(new URL(url).hostname);
    } catch (error) {
      return false;
    }
  }

  async function obtenerPestanaActiva() {
    const pestanas = await chrome.tabs.query({ active: true, currentWindow: true });
    return pestanas && pestanas[0] ? pestanas[0] : null;
  }

  function documentosSeleccionados() {
    return vista.documentos.filter(function (documento) { return documento.seleccionado; });
  }

  function documentosVisibles() {
    const busqueda = SEA.normalize.normalizarTexto(vista.busqueda).toLowerCase();
    if (!busqueda) return vista.documentos;
    return vista.documentos.filter(function (documento) {
      const texto = SEA.normalize.normalizarTexto(
        documento.nombre + ' ' + documento.categoriaTexto + ' '
        + SEA.grouping.obtenerGrupoTexto(documento) + ' ' + documento.extension
      ).toLowerCase();
      return texto.indexOf(busqueda) !== -1;
    });
  }

  // --------------------------------------------------------------- renderizado

  function renderizar() {
    const total = vista.documentos.length;
    const seleccionados = documentosSeleccionados().length;

    $('dato-total').textContent = String(total);
    $('dato-seleccionados').textContent = String(seleccionados);
    $('panel-resultados').hidden = total === 0;
    $('aviso-descargas').hidden = total === 0 || vista.config.avisoDescargasOculto === true;

    $('btn-descargar').textContent = seleccionados
      ? 'Descargar ' + seleccionados + (seleccionados === 1 ? ' archivo' : ' archivos')
      : 'Descargar archivos';
    $('btn-descargar').disabled = seleccionados === 0;

    SEA.ui.renderizarFiltrosTipo($('filtros-tipo'), vista.documentos, alternarGrupo);
    SEA.ui.renderizarCategorias($('filtros-categoria'), vista.documentos, alternarCategoriaRaiz);
    SEA.ui.renderizarLista($('lista-archivos'), documentosVisibles(), {
      abiertas: vista.abiertas,
      alAlternarArchivo: alternarArchivo,
      alAlternarCategoria: alternarCategoriaCompleta
    });
  }

  function renderizarPagina() {
    const pagina = vista.pagina;
    $('dato-proyecto').textContent = pagina && pagina.proyecto ? pagina.proyecto : '—';
    $('linea-tipo').hidden = !(pagina && pagina.tipoDocumento);
    if (pagina && pagina.tipoDocumento) $('dato-tipo').textContent = pagina.tipoDocumento;
  }

  // ------------------------------------------------------------- interacción

  function alternarArchivo(id, marcado) {
    const documento = vista.documentos.find(function (item) { return item.id === id; });
    if (documento) documento.seleccionado = marcado;
    renderizar();
  }

  function alternarGrupo(clave, marcado) {
    vista.documentos.forEach(function (documento) {
      if ((documento.grupoExtension || 'otro') === clave) documento.seleccionado = marcado;
    });
    renderizar();
  }

  function alternarCategoriaRaiz(clave, marcado) {
    vista.documentos.forEach(function (documento) {
      if (SEA.ui.categoriaRaiz(documento) === clave) documento.seleccionado = marcado;
    });
    renderizar();
  }

  function alternarCategoriaCompleta(clave, marcado) {
    vista.documentos.forEach(function (documento) {
      if (SEA.grouping.obtenerGrupoTexto(documento) === clave) documento.seleccionado = marcado;
    });
    renderizar();
  }

  function aplicarPerfil(perfilId) {
    SEA.profiles.aplicarPerfil(vista.documentos, perfilId);
    const perfil = SEA.PERFILES.find(function (item) { return item.id === perfilId; });
    $('descripcion-perfil').textContent = perfil ? perfil.descripcion : '';
    renderizar();
  }

  // ----------------------------------------------------------------- escaneo

  async function inyectarContentScript(tabId) {
    await chrome.scripting.executeScript({ target: { tabId: tabId }, files: ARCHIVOS_CONTENIDO });
  }

  async function enviarAlContenido(tabId, carga) {
    try {
      return await chrome.tabs.sendMessage(tabId, carga);
    } catch (error) {
      await inyectarContentScript(tabId);
      return await chrome.tabs.sendMessage(tabId, carga);
    }
  }

  async function escanear() {
    if (!vista.tab) return;
    const boton = $('btn-escanear');
    boton.disabled = true;
    $('estado-escaneo').textContent = 'Estado: escaneando…';
    mensaje('');

    try {
      const respuesta = await enviarAlContenido(vista.tab.id, {
        tipo: MENSAJES.ESCANEAR_PAGINA,
        opciones: { usarJerarquiaDelTextoDelEnlace: vista.config.usarJerarquiaDelTextoDelEnlace }
      });

      if (!respuesta || !respuesta.ok) {
        throw new Error(respuesta && respuesta.error ? respuesta.error : 'Sin respuesta de la página.');
      }

      vista.pagina = respuesta.pagina;
      vista.documentos = respuesta.documentos;
      vista.abiertas = new Set();

      renderizarPagina();
      aplicarPerfil($('selector-perfil').value || 'todo');

      $('estado-escaneo').textContent = 'Estado: ' + vista.documentos.length
        + ' archivo(s) detectado(s) el ' + new Date().toLocaleString('es-CL');

      await SEA.storage.guardarUltimoEscaneo(vista.pagina, vista.documentos);
      if (!vista.documentos.length) {
        mensaje('No se detectaron archivos descargables en esta página.', 'error');
      }
    } catch (error) {
      $('estado-escaneo').textContent = 'Estado: no se pudo escanear';
      mensaje('Error al escanear: ' + (error.message || error) + ' Recargue la página e intente de nuevo.', 'error');
    } finally {
      boton.disabled = false;
    }
  }

  // --------------------------------------------------------------- descargas

  async function iniciarDescargas() {
    const seleccionados = documentosSeleccionados();
    if (!seleccionados.length) return;

    await guardarConfigDesdeFormulario();
    mensaje('Enviando ' + seleccionados.length + ' archivo(s) a la cola…');

    const respuesta = await chrome.runtime.sendMessage({
      tipo: MENSAJES.INICIAR_DESCARGAS,
      proyecto: vista.pagina ? vista.pagina.proyecto : '',
      pagina: vista.pagina,
      documentos: seleccionados
    });

    if (!respuesta || !respuesta.ok) {
      mensaje('No se pudo iniciar la descarga: ' + ((respuesta && respuesta.error) || 'error desconocido'), 'error');
      return;
    }

    mensaje('Descarga iniciada en ' + respuesta.estado.carpetaRaiz + '/', 'exito');
    actualizarProgreso(respuesta.estado);
    iniciarSondeo();
  }

  async function cancelarPendientes() {
    const respuesta = await chrome.runtime.sendMessage({ tipo: MENSAJES.CANCELAR_PENDIENTES });
    if (respuesta && respuesta.ok) {
      actualizarProgreso(respuesta.estado);
      mensaje('Se cancelaron las descargas pendientes.', 'exito');
    }
  }

  /** Refleja en la lista el estado real de cada descarga. */
  function fusionarEstados(estadoCola) {
    if (!estadoCola || !estadoCola.documentos) return;
    const porUrl = new Map();
    estadoCola.documentos.forEach(function (documento) {
      porUrl.set(documento.urlNormalizada || documento.url, documento);
    });

    vista.documentos.forEach(function (documento) {
      const encolado = porUrl.get(documento.urlNormalizada || documento.url);
      if (!encolado) return;
      documento.estado = encolado.estado;
      documento.error = encolado.error;
      documento.downloadId = encolado.downloadId;
      documento.filenameDestino = encolado.filenameDestino;
      documento.fechaDescarga = encolado.fechaDescarga;
    });
  }

  /** Explica por qué se detuvo la cola y qué debe hacer el usuario. */
  function renderizarBloqueo(estadoCola) {
    const contenedor = $('bloqueo-cola');
    const bloqueo = estadoCola ? estadoCola.bloqueo : '';
    contenedor.hidden = !bloqueo;
    $('btn-aceptar-marcados').hidden = bloqueo !== SEA.BLOQUEOS.ADVERTENCIA_SEGURIDAD;
    if (!bloqueo) return;

    const url = urlConfiguracionDescargas();
    const pendientes = estadoCola.pendientes + estadoCola.enCurso;
    const boton = $('btn-config-bloqueo');
    let texto;
    let pasos;

    if (bloqueo === SEA.BLOQUEOS.RUTA_IGNORADA) {
      boton.textContent = 'Abrir extensiones del navegador';
      boton.dataset.url = urlExtensiones();
    } else {
      boton.textContent = 'Abrir configuración de descargas';
      boton.dataset.url = url;
    }

    if (bloqueo === SEA.BLOQUEOS.RUTA_IGNORADA) {
      texto = 'Los archivos no quedaron en la carpeta que pidió la extensión: el navegador '
        + 'u otra extensión de descargas impuso su propio destino. La cola se detuvo con '
        + pendientes + ' archivo(s) sin lanzar.';
      pasos = [
        'Revise en chrome://extensions si tiene otro gestor de descargas activo '
          + '(IDM, Chrono, Free Download Manager, Download Master…) y desactívelo.',
        'Verifique que «Preguntar dónde se guardará cada archivo» esté apagado: '
          + 'al elegir la carpeta a mano se pierde la estructura propuesta.',
        'Abra el «Diagnóstico de rutas» de abajo para comparar el destino previsto con el real.',
        'Vuelva a intentar con «Ya lo corregí, reanudar».'
      ];
    } else if (bloqueo === SEA.BLOQUEOS.CONFIRMACION_DESTINO) {
      texto = 'El navegador está pidiendo confirmar dónde guardar cada archivo. '
        + 'Además de ser inviable con 150 archivos, al elegir la carpeta a mano se pierde '
        + 'la estructura de carpetas por tema. '
        + 'La cola se detuvo con ' + pendientes + ' archivo(s) sin lanzar para no abrirle '
        + 'un cuadro por archivo.';
      pasos = [
        'Abra ' + url + ' (botón de abajo).',
        'Apague el interruptor «Preguntar dónde se guardará cada archivo antes de descargarlo».',
        'Revise que «Ubicación» sea la carpeta donde quiere el expediente.',
        'Cierre el cuadro que quedó abierto y vuelva aquí: «Ya lo corregí, reanudar».'
      ];
    } else {
      texto = 'El navegador marcó las descargas como potencialmente peligrosas y exige '
        + 'conservarlas una por una. La cola se detuvo con ' + pendientes + ' archivo(s) sin lanzar.';
      pasos = [
        'Pulse «Conservar archivos marcados» para aceptar los ya iniciados.',
        'Si se repite, revise la Protección de Navegación segura del navegador.',
        'Luego pulse «Ya lo corregí, reanudar».'
      ];
    }

    $('bloqueo-texto').textContent = texto;
    const lista = $('bloqueo-pasos');
    lista.textContent = '';
    pasos.forEach(function (paso) {
      const item = document.createElement('li');
      item.textContent = paso;
      lista.appendChild(item);
    });
  }

  async function reanudarCola() {
    const respuesta = await chrome.runtime.sendMessage({ tipo: MENSAJES.REANUDAR_COLA });
    if (respuesta && respuesta.ok) {
      actualizarProgreso(respuesta.estado);
      iniciarSondeo();
      mensaje('Cola reanudada.', 'exito');
    }
  }

  /** Acepta las descargas que Safe Browsing dejó en espera. */
  async function conservarArchivosMarcados() {
    const ids = ((vista.estadoCola && vista.estadoCola.documentos) || [])
      .map(function (documento) { return documento.downloadId; })
      .filter(function (id) { return id !== null && id !== undefined; });

    let aceptados = 0;
    for (let i = 0; i < ids.length; i++) {
      const resultados = await chrome.downloads.search({ id: ids[i] });
      const item = resultados && resultados[0];
      if (!item || !item.danger || item.danger === 'safe' || item.danger === 'accepted') continue;
      try {
        await chrome.downloads.acceptDanger(item.id);
        aceptados++;
      } catch (error) {
        /* el usuario puede rechazar la confirmación */
      }
    }
    mensaje('Se aceptaron ' + aceptados + ' descarga(s) marcada(s).', aceptados ? 'exito' : 'error');
  }

  function actualizarProgreso(estadoCola) {
    vista.estadoCola = estadoCola;
    const hayCola = !!(estadoCola && estadoCola.total);
    $('panel-progreso').hidden = !hayCola;
    if (!hayCola) return;

    SEA.ui.renderizarProgreso($('progreso'), estadoCola);
    renderizarBloqueo(estadoCola);
    $('btn-cancelar').disabled = !estadoCola.pendientes;
    fusionarEstados(estadoCola);
    renderizar();

    if (!estadoCola.activa || estadoCola.bloqueo) detenerSondeo();
  }

  function iniciarSondeo() {
    detenerSondeo();
    vista.temporizador = setInterval(async function () {
      const respuesta = await chrome.runtime.sendMessage({ tipo: MENSAJES.CONSULTAR_ESTADO_COLA });
      if (respuesta && respuesta.ok) actualizarProgreso(respuesta.estado);
    }, 1200);
  }

  function detenerSondeo() {
    if (vista.temporizador) clearInterval(vista.temporizador);
    vista.temporizador = null;
  }

  // -------------------------------------------------------------- inventario

  async function exportarInventario(formato, incluirEstado) {
    if (!vista.documentos.length) return;
    if (incluirEstado && vista.estadoCola) fusionarEstados(vista.estadoCola);

    const contenido = formato === 'csv'
      ? SEA.csvExport.exportarCSV(vista.documentos, vista.pagina)
      : SEA.csvExport.exportarJSON(vista.documentos, vista.pagina);

    const tipoMime = formato === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8';
    const blob = new Blob([contenido], { type: tipoMime });
    const url = URL.createObjectURL(blob);

    const carpetaRaiz = SEA.normalize.construirCarpetaRaiz(
      vista.pagina ? vista.pagina.proyecto : '', vista.config
    );
    const nombre = SEA.csvExport.nombreArchivoInventario(vista.pagina, formato);

    try {
      await chrome.downloads.download({
        url: url,
        filename: carpetaRaiz + '/00_Inventario/' + nombre,
        conflictAction: 'uniquify',
        saveAs: false
      });
      mensaje('Inventario exportado: 00_Inventario/' + nombre, 'exito');
    } catch (error) {
      mensaje('No se pudo exportar el inventario: ' + (error.message || error), 'error');
    } finally {
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }
  }

  async function exportarFichaProyectoTxt() {
    if (!vista.pagina) {
      await escanear();
    }
    if (!vista.pagina) {
      mensaje('No se pudieron extraer los antecedentes. Por favor recargue la pestaña de la página (F5) e intente de nuevo.', 'error');
      return;
    }
    const contenido = SEA.csvExport.exportarProyectoTxt(vista.pagina);
    const carpetaRaiz = SEA.normalize.construirCarpetaRaiz(
      vista.pagina ? vista.pagina.proyecto : '', vista.config
    );
    const rutaDestino = (carpetaRaiz ? carpetaRaiz + '/' : '') + 'PROYECTO.txt';

    const blob = new Blob([contenido], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    try {
      // Método garantizado: elemento <a> con atributo download "PROYECTO.txt"
      const a = document.createElement('a');
      a.href = url;
      a.download = 'PROYECTO.txt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      mensaje('Ficha técnica descargada: PROYECTO.txt', 'exito');
    } catch (eAnchor) {
      try {
        await chrome.downloads.download({
          url: url,
          filename: rutaDestino,
          conflictAction: 'uniquify',
          saveAs: false
        });
        mensaje('Ficha técnica exportada: ' + rutaDestino, 'exito');
      } catch (eDown) {
        mensaje('No se pudo descargar PROYECTO.txt: ' + (eDown.message || eDown), 'error');
      }
    } finally {
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }
  }

  // ---------------------------------------------------------- configuración

  function volcarConfigEnFormulario() {
    $('campo-concurrencia').value = vista.config.concurrenciaMaxima;
    $('campo-carpeta').value = vista.config.carpetaRaizPersonalizada || '';
    $('campo-subcarpetas').checked = vista.config.usarSubcarpetasPorCategoria !== false;
    $('campo-jerarquia-texto').checked = vista.config.usarJerarquiaDelTextoDelEnlace !== false;
  }

  async function guardarConfigDesdeFormulario() {
    vista.config = await SEA.storage.guardarConfig({
      concurrenciaMaxima: Number($('campo-concurrencia').value) || 3,
      carpetaRaizPersonalizada: $('campo-carpeta').value.trim(),
      usarSubcarpetasPorCategoria: $('campo-subcarpetas').checked,
      usarJerarquiaDelTextoDelEnlace: $('campo-jerarquia-texto').checked
    });
    volcarConfigEnFormulario();
  }

  function poblarPerfiles() {
    const selector = $('selector-perfil');
    SEA.profiles.listarPerfiles().forEach(function (perfil) {
      const opcion = document.createElement('option');
      opcion.value = perfil.id;
      opcion.textContent = perfil.nombre;
      selector.appendChild(opcion);
    });
    selector.value = 'todo';
    $('descripcion-perfil').textContent = SEA.PERFILES[0].descripcion;
  }

  // ------------------------------------------------------------------ inicio

  function conectarEventos() {
    $('btn-escanear').addEventListener('click', escanear);
    $('btn-descargar').addEventListener('click', iniciarDescargas);
    $('btn-cancelar').addEventListener('click', cancelarPendientes);
    $('btn-cerrar-progreso').addEventListener('click', function () { $('panel-progreso').hidden = true; });
    $('btn-csv').addEventListener('click', function () { exportarInventario('csv', false); });
    $('btn-json').addEventListener('click', function () { exportarInventario('json', false); });
    $('btn-proyecto-txt').addEventListener('click', function () { exportarFichaProyectoTxt(); });
    if ($('btn-proyecto-txt-sec')) {
      $('btn-proyecto-txt-sec').addEventListener('click', function () { exportarFichaProyectoTxt(); });
    }
    $('btn-csv-estado').addEventListener('click', function () { exportarInventario('csv', true); });

    $('btn-seleccionar-todo').addEventListener('click', function () {
      vista.documentos.forEach(function (documento) { documento.seleccionado = true; });
      renderizar();
    });
    $('btn-limpiar').addEventListener('click', function () {
      vista.documentos.forEach(function (documento) { documento.seleccionado = false; });
      renderizar();
    });

    $('btn-config-descargas').addEventListener('click', abrirConfiguracionDescargas);
    $('btn-config-bloqueo').addEventListener('click', function (evento) {
      abrirUrlNavegador(evento.currentTarget.dataset.url || urlConfiguracionDescargas());
    });
    $('btn-reanudar').addEventListener('click', reanudarCola);
    $('btn-aceptar-marcados').addEventListener('click', conservarArchivosMarcados);
    $('btn-ocultar-aviso').addEventListener('click', async function () {
      vista.config = await SEA.storage.guardarConfig({ avisoDescargasOculto: true });
      $('aviso-descargas').hidden = true;
    });

    $('selector-perfil').addEventListener('change', function (evento) {
      aplicarPerfil(evento.target.value);
    });

    $('campo-busqueda').addEventListener('input', function (evento) {
      vista.busqueda = evento.target.value;
      SEA.ui.renderizarLista($('lista-archivos'), documentosVisibles(), {
        abiertas: vista.abiertas,
        alAlternarArchivo: alternarArchivo,
        alAlternarCategoria: alternarCategoriaCompleta
      });
    });

    ['campo-concurrencia', 'campo-carpeta', 'campo-subcarpetas', 'campo-jerarquia-texto'].forEach(function (id) {
      $(id).addEventListener('change', guardarConfigDesdeFormulario);
    });

    chrome.runtime.onMessage.addListener(function (mensajeEntrante) {
      if (mensajeEntrante && mensajeEntrante.tipo === MENSAJES.ESTADO_COLA) {
        actualizarProgreso(mensajeEntrante.estado);
      }
      return false;
    });

    window.addEventListener('unload', detenerSondeo);
  }

  async function inicializar() {
    $('version-extension').textContent = 'v' + chrome.runtime.getManifest().version;
    vista.config = await SEA.storage.obtenerConfig();
    volcarConfigEnFormulario();
    poblarPerfiles();
    conectarEventos();

    vista.tab = await obtenerPestanaActiva();
    const url = vista.tab ? vista.tab.url : '';
    const esSEA = esDominioSEA(url);

    $('dato-sitio').textContent = esSEA ? 'SEA (' + new URL(url).hostname + ')' : 'No es una página del SEA';
    $('btn-escanear').disabled = !esSEA;
    if (!esSEA) {
      mensaje('Abra una página de seia.sea.gob.cl o infofirma.sea.gob.cl para escanear.', 'error');
    }

    const ultimo = await SEA.storage.leerUltimoEscaneo();
    if (ultimo && ultimo.pagina && ultimo.pagina.url === url && Array.isArray(ultimo.documentos)) {
      vista.pagina = ultimo.pagina;
      vista.documentos = ultimo.documentos;
      renderizarPagina();
      renderizar();
      $('estado-escaneo').textContent = 'Estado: escaneo previo con '
        + vista.documentos.length + ' archivo(s). Vuelva a escanear para actualizar.';
    }

    const respuesta = await chrome.runtime.sendMessage({ tipo: MENSAJES.CONSULTAR_ESTADO_COLA });
    if (respuesta && respuesta.ok && respuesta.estado.total) {
      actualizarProgreso(respuesta.estado);
      if (respuesta.estado.activa) iniciarSondeo();
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    inicializar().catch(function (error) {
      mensaje('Error al iniciar el popup: ' + (error.message || error), 'error');
    });
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
