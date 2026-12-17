/**
 * SEA Bulk Downloader — Detalle expandible por categoría completa.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});
  SEA.ui = SEA.ui || {};

  const ETIQUETA_ESTADO = {
    detectado: '',
    en_cola: 'en cola',
    descargando: 'descargando',
    completado: 'descargado',
    fallido: 'falló',
    cancelado: 'cancelado'
  };

  function elemento(etiqueta, clase, texto) {
    const nodo = document.createElement(etiqueta);
    if (clase) nodo.className = clase;
    if (texto !== undefined) nodo.textContent = texto;
    return nodo;
  }

  function agrupar(documentos) {
    const mapa = new Map();
    documentos.forEach(function (documento) {
      const clave = SEA.grouping.obtenerGrupoTexto(documento) || SEA.CATEGORIA_SIN_NOMBRE;
      if (!mapa.has(clave)) mapa.set(clave, []);
      mapa.get(clave).push(documento);
    });
    return mapa;
  }

  /**
   * @param {HTMLElement} contenedor
   * @param {Array} documentos           Documentos ya filtrados por la búsqueda.
   * @param {{alAlternarArchivo: Function, alAlternarCategoria: Function, abiertas: Set}} opciones
   */
  function renderizarLista(contenedor, documentos, opciones) {
    contenedor.textContent = '';

    if (!documentos.length) {
      contenedor.appendChild(elemento('p', 'ayuda', 'Ningún archivo coincide con la búsqueda.'));
      return;
    }

    agrupar(documentos).forEach(function (archivos, clave) {
      const seleccionados = archivos.filter(function (documento) { return documento.seleccionado; }).length;

      const bloque = elemento('details', 'categoria');
      bloque.open = opciones.abiertas.has(clave);
      bloque.addEventListener('toggle', function () {
        if (bloque.open) opciones.abiertas.add(clave);
        else opciones.abiertas.delete(clave);
      });

      const resumen = document.createElement('summary');
      const casilla = document.createElement('input');
      casilla.type = 'checkbox';
      casilla.checked = seleccionados === archivos.length;
      casilla.indeterminate = seleccionados > 0 && seleccionados < archivos.length;
      casilla.addEventListener('click', function (evento) { evento.stopPropagation(); });
      casilla.addEventListener('change', function () {
        opciones.alAlternarCategoria(clave, casilla.checked);
      });

      resumen.appendChild(casilla);
      resumen.appendChild(elemento('span', 'ruta', clave));
      resumen.appendChild(elemento('span', 'conteo', seleccionados + ' / ' + archivos.length));
      bloque.appendChild(resumen);

      archivos.forEach(function (documento) {
        const fila = elemento('label', 'archivo');

        const casillaArchivo = document.createElement('input');
        casillaArchivo.type = 'checkbox';
        casillaArchivo.checked = !!documento.seleccionado;
        casillaArchivo.addEventListener('change', function () {
          opciones.alAlternarArchivo(documento.id, casillaArchivo.checked);
        });

        const nombre = elemento('span', 'nombre', documento.nombre);
        nombre.title = documento.url;

        fila.appendChild(casillaArchivo);
        fila.appendChild(nombre);
        fila.appendChild(elemento('span', 'insignia', documento.extension || 'sin ext.'));

        const textoEstado = ETIQUETA_ESTADO[documento.estado] || '';
        if (textoEstado) {
          const estado = elemento('span', 'estado-archivo estado-' + documento.estado, textoEstado);
          if (documento.error) estado.title = documento.error;
          fila.appendChild(estado);
        }

        bloque.appendChild(fila);
      });

      contenedor.appendChild(bloque);
    });
  }

  SEA.ui.renderizarLista = renderizarLista;
})(typeof globalThis !== 'undefined' ? globalThis : self);
