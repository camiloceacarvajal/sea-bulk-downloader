/**
 * SEA Bulk Downloader — Filtros por tipo de archivo.
 * Cada casilla marca o desmarca la selección de todos los archivos del grupo.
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

  /** Agrupa los documentos por grupo de extensión conservando el orden fijo. */
  function resumirPorGrupo(documentos) {
    const mapa = new Map();
    documentos.forEach(function (documento) {
      const clave = documento.grupoExtension || 'otro';
      if (!mapa.has(clave)) mapa.set(clave, { clave: clave, total: 0, seleccionados: 0, extensiones: new Set() });
      const grupo = mapa.get(clave);
      grupo.total++;
      if (documento.seleccionado) grupo.seleccionados++;
      if (documento.extension) grupo.extensiones.add(documento.extension);
    });

    const orden = SEA.ORDEN_GRUPOS.concat(['otro']);
    return Array.from(mapa.values()).sort(function (a, b) {
      return orden.indexOf(a.clave) - orden.indexOf(b.clave);
    });
  }

  /**
   * @param {HTMLElement} contenedor
   * @param {Array} documentos
   * @param {(clave: string, marcado: boolean) => void} alAlternar
   */
  function renderizarFiltrosTipo(contenedor, documentos, alAlternar) {
    contenedor.textContent = '';
    const grupos = resumirPorGrupo(documentos);

    if (!grupos.length) {
      contenedor.appendChild(elemento('p', 'ayuda', 'Sin archivos detectados.'));
      return;
    }

    grupos.forEach(function (grupo) {
      const fila = elemento('label', 'fila-filtro');

      const casilla = document.createElement('input');
      casilla.type = 'checkbox';
      casilla.checked = grupo.seleccionados === grupo.total && grupo.total > 0;
      casilla.indeterminate = grupo.seleccionados > 0 && grupo.seleccionados < grupo.total;
      casilla.addEventListener('change', function () {
        alAlternar(grupo.clave, casilla.checked);
      });

      const extensiones = Array.from(grupo.extensiones).sort().join(', ');
      const etiqueta = SEA.ETIQUETAS_GRUPO[grupo.clave] || grupo.clave;

      const nombre = elemento('span', 'nombre', etiqueta);
      if (extensiones) nombre.title = extensiones;

      fila.appendChild(casilla);
      fila.appendChild(nombre);
      fila.appendChild(elemento('span', 'conteo', grupo.seleccionados + ' / ' + grupo.total));
      contenedor.appendChild(fila);
    });
  }

  SEA.ui.resumirPorGrupo = resumirPorGrupo;
  SEA.ui.renderizarFiltrosTipo = renderizarFiltrosTipo;
})(typeof globalThis !== 'undefined' ? globalThis : self);
