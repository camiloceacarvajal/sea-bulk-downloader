/**
 * SEA Bulk Downloader — Indicador de progreso de la cola de descargas.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});
  SEA.ui = SEA.ui || {};

  function elemento(etiqueta, clase, texto) {
    const nodo = document.createElement(etiqueta);
    if (clase) nodo.className = clase;
    if (texto !== undefined) nodo.textContent = texto;
    return nodo;
  }

  function dato(contenedor, etiqueta, valor) {
    const bloque = elemento('div');
    bloque.appendChild(elemento('span', 'etiqueta', etiqueta + ': '));
    bloque.appendChild(elemento('strong', null, String(valor)));
    contenedor.appendChild(bloque);
  }

  /**
   * @param {HTMLElement} contenedor
   * @param {Object} estado Estado devuelto por el service worker.
   */
  function renderizarProgreso(contenedor, estado) {
    contenedor.textContent = '';
    if (!estado || !estado.total) {
      contenedor.appendChild(elemento('p', 'ayuda', 'No hay descargas registradas.'));
      return;
    }

    const terminados = estado.completados + estado.fallidos + estado.cancelados;
    contenedor.appendChild(elemento('p', 'linea',
      'Descargando: ' + Math.min(terminados + estado.enCurso, estado.total) + ' / ' + estado.total));

    const barra = elemento('div', 'barra');
    const relleno = elemento('div');
    relleno.style.width = Math.round((terminados / estado.total) * 100) + '%';
    barra.appendChild(relleno);
    contenedor.appendChild(barra);

    const tabla = elemento('div', 'tabla-progreso');
    dato(tabla, 'Completados', estado.completados);
    dato(tabla, 'En curso', estado.enCurso);
    dato(tabla, 'Pendientes', estado.pendientes);
    dato(tabla, 'Fallidos', estado.fallidos);
    if (estado.cancelados) dato(tabla, 'Cancelados', estado.cancelados);
    contenedor.appendChild(tabla);

    if (estado.carpetaRaiz) {
      contenedor.appendChild(elemento('p', 'ayuda', 'Carpeta: ' + estado.carpetaRaiz + '/'));
    }

    // Diagnóstico: qué ruta pidió la extensión y dónde quedó realmente.
    if (estado.destinoPrevisto || estado.rutaReal) {
      const detalle = elemento('details', 'diagnostico');
      const resumen = document.createElement('summary');
      resumen.textContent = 'Diagnóstico de rutas';
      detalle.appendChild(resumen);
      if (estado.destinoPrevisto) {
        detalle.appendChild(elemento('p', 'ayuda', 'Destino previsto: ' + estado.destinoPrevisto));
      }
      if (estado.rutaReal) {
        detalle.appendChild(elemento('p', 'ayuda', 'Guardado en: ' + estado.rutaReal));
      }
      detalle.appendChild(elemento('p', 'ayuda',
        'Rutas impuestas por la extensión: ' + (estado.sugerencias || 0) + ' de ' + estado.total));
      contenedor.appendChild(detalle);
    }

    const fallidos = (estado.documentos || []).filter(function (documento) {
      return documento.estado === SEA.ESTADOS.FALLIDO;
    });

    if (fallidos.length) {
      const lista = elemento('ul', 'lista-fallidos');
      fallidos.slice(0, 12).forEach(function (documento) {
        lista.appendChild(elemento('li', null, documento.nombre + ' — ' + (documento.error || 'error')));
      });
      if (fallidos.length > 12) {
        lista.appendChild(elemento('li', null, 'y ' + (fallidos.length - 12) + ' más…'));
      }
      contenedor.appendChild(lista);
    }
  }

  SEA.ui.renderizarProgreso = renderizarProgreso;
})(typeof globalThis !== 'undefined' ? globalThis : self);
