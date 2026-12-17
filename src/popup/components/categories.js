/**
 * SEA Bulk Downloader — Selección por categoría de primer nivel.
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

  /**
   * Grupo temático de primer nivel. No es necesariamente la primera categoría:
   * si ésta es un contenedor genérico, se usa la sección que cuelga de ella
   * (ver src/shared/grouping.js).
   */
  function categoriaRaiz(documento) {
    return SEA.grouping.obtenerGrupoRaiz(documento);
  }

  function resumirPorCategoria(documentos) {
    const mapa = new Map();
    documentos.forEach(function (documento) {
      const clave = categoriaRaiz(documento);
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          clave: clave,
          contenedor: documento.contenedor || '',
          total: 0,
          seleccionados: 0
        });
      }
      const grupo = mapa.get(clave);
      grupo.total++;
      if (documento.seleccionado) grupo.seleccionados++;
    });
    return Array.from(mapa.values());
  }

  /**
   * @param {HTMLElement} contenedor
   * @param {Array} documentos
   * @param {(clave: string, marcado: boolean) => void} alAlternar
   */
  function renderizarCategorias(contenedor, documentos, alAlternar) {
    contenedor.textContent = '';
    const grupos = resumirPorCategoria(documentos);

    if (!grupos.length) {
      contenedor.appendChild(elemento('p', 'ayuda', 'Sin categorías detectadas.'));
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

      const nombre = elemento('span', 'nombre', grupo.clave);
      nombre.title = grupo.contenedor ? grupo.contenedor + ' > ' + grupo.clave : grupo.clave;

      fila.appendChild(casilla);
      fila.appendChild(nombre);
      fila.appendChild(elemento('span', 'conteo', grupo.seleccionados + ' / ' + grupo.total));
      contenedor.appendChild(fila);
    });
  }

  SEA.ui.categoriaRaiz = categoriaRaiz;
  SEA.ui.resumirPorCategoria = resumirPorCategoria;
  SEA.ui.renderizarCategorias = renderizarCategorias;
})(typeof globalThis !== 'undefined' ? globalThis : self);
