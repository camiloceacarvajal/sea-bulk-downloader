/**
 * SEA Bulk Downloader — DOM mínimo para pruebas en Node.
 *
 * Implementa sólo lo que usa el extractor: parseo tolerante de HTML (con
 * etiquetas <li> sin cerrar, como en el SEA), textContent, recorrido de
 * hermanos y un subconjunto de selectores CSS (tag, .clase, #id, [attr],
 * listas separadas por coma y ":scope > X").
 *
 * En el navegador se usa DOMParser: este archivo es sólo un respaldo.
 */
(function (global) {
  'use strict';

  const VACIOS = ['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'area',
    'base', 'col', 'embed', 'param', 'track', 'wbr'];

  /** Etiquetas que se cierran solas al abrirse otra del mismo tipo. */
  const CIERRE_IMPLICITO = {
    li: ['li'],
    p: ['p'],
    td: ['td', 'th'],
    th: ['td', 'th'],
    tr: ['tr'],
    option: ['option'],
    dt: ['dt', 'dd'],
    dd: ['dt', 'dd']
  };

  function NodoTexto(valor) {
    this.nodeType = 3;
    this.nodeValue = valor;
    this.parentElement = null;
  }
  Object.defineProperty(NodoTexto.prototype, 'textContent', {
    get: function () { return this.nodeValue; }
  });

  function Elemento(etiqueta, atributos) {
    this.nodeType = 1;
    this.tagName = String(etiqueta).toUpperCase();
    this.attributes = atributos || {};
    this.childNodes = [];
    this.parentElement = null;
  }

  Object.defineProperty(Elemento.prototype, 'children', {
    get: function () {
      return this.childNodes.filter(function (nodo) { return nodo.nodeType === 1; });
    }
  });

  Object.defineProperty(Elemento.prototype, 'textContent', {
    get: function () {
      return this.childNodes.map(function (nodo) { return nodo.textContent; }).join('');
    }
  });

  Object.defineProperty(Elemento.prototype, 'previousElementSibling', {
    get: function () {
      if (!this.parentElement) return null;
      const hermanos = this.parentElement.children;
      const indice = hermanos.indexOf(this);
      return indice > 0 ? hermanos[indice - 1] : null;
    }
  });

  Object.defineProperty(Elemento.prototype, 'nextSibling', {
    get: function () {
      if (!this.parentElement) return null;
      const hermanos = this.parentElement.childNodes;
      const indice = hermanos.indexOf(this);
      return indice >= 0 && indice < hermanos.length - 1 ? hermanos[indice + 1] : null;
    }
  });

  Object.defineProperty(NodoTexto.prototype, 'nextSibling', {
    get: function () {
      if (!this.parentElement) return null;
      const hermanos = this.parentElement.childNodes;
      const indice = hermanos.indexOf(this);
      return indice >= 0 && indice < hermanos.length - 1 ? hermanos[indice + 1] : null;
    }
  });

  Elemento.prototype.getAttribute = function (nombre) {
    const valor = this.attributes[String(nombre).toLowerCase()];
    return valor === undefined ? null : valor;
  };

  Elemento.prototype.hasAttribute = function (nombre) {
    return Object.prototype.hasOwnProperty.call(this.attributes, String(nombre).toLowerCase());
  };

  // ------------------------------------------------------------- selectores

  function compilar(selector) {
    const compuesto = { tag: '', id: '', clases: [], atributos: [] };
    const partes = selector.trim().match(/([a-zA-Z][a-zA-Z0-9]*)|(\.[^.#[\]]+)|(#[^.#[\]]+)|(\[[^\]]+\])/g) || [];
    partes.forEach(function (parte) {
      if (parte.startsWith('.')) compuesto.clases.push(parte.slice(1));
      else if (parte.startsWith('#')) compuesto.id = parte.slice(1);
      else if (parte.startsWith('[')) compuesto.atributos.push(parte.slice(1, -1).split('=')[0].trim());
      else compuesto.tag = parte.toUpperCase();
    });
    return compuesto;
  }

  function coincide(elemento, compuesto) {
    if (elemento.nodeType !== 1) return false;
    if (compuesto.tag && elemento.tagName !== compuesto.tag) return false;
    if (compuesto.id && elemento.getAttribute('id') !== compuesto.id) return false;

    const clases = String(elemento.getAttribute('class') || '').split(/\s+/);
    for (let i = 0; i < compuesto.clases.length; i++) {
      if (clases.indexOf(compuesto.clases[i]) === -1) return false;
    }
    for (let j = 0; j < compuesto.atributos.length; j++) {
      if (!elemento.hasAttribute(compuesto.atributos[j])) return false;
    }
    return true;
  }

  function analizarLista(selector) {
    return String(selector).split(',').map(function (parte) {
      const limpio = parte.trim();
      if (limpio.indexOf(':scope') === 0) {
        return { directo: true, compuesto: compilar(limpio.replace(/^:scope\s*>\s*/, '')) };
      }
      return { directo: false, compuesto: compilar(limpio) };
    });
  }

  function recorrer(elemento, visitar) {
    elemento.childNodes.forEach(function (hijo) {
      if (hijo.nodeType !== 1) return;
      visitar(hijo);
      recorrer(hijo, visitar);
    });
  }

  Elemento.prototype.querySelectorAll = function (selector) {
    const partes = analizarLista(selector);
    const soloDirectos = partes.every(function (parte) { return parte.directo; });
    const resultado = [];

    const probar = function (elemento) {
      for (let i = 0; i < partes.length; i++) {
        if (coincide(elemento, partes[i].compuesto)) { resultado.push(elemento); return; }
      }
    };

    if (soloDirectos) this.children.forEach(probar);
    else recorrer(this, probar);

    return resultado;
  };

  Elemento.prototype.querySelector = function (selector) {
    return this.querySelectorAll(selector)[0] || null;
  };

  Elemento.prototype.matches = function (selector) {
    return analizarLista(selector).some(function (parte) {
      return coincide(this, parte.compuesto);
    }, this);
  };

  Elemento.prototype.closest = function (selector) {
    let nodo = this;
    while (nodo) {
      if (nodo.matches && nodo.matches(selector)) return nodo;
      nodo = nodo.parentElement;
    }
    return null;
  };

  // ---------------------------------------------------------------- parseo

  function decodificarEntidades(texto) {
    return String(texto)
      .replace(/&nbsp;/g, ' ')
      .replace(/&aacute;/g, 'á').replace(/&eacute;/g, 'é').replace(/&iacute;/g, 'í')
      .replace(/&oacute;/g, 'ó').replace(/&uacute;/g, 'ú').replace(/&ntilde;/g, 'ñ')
      .replace(/&Aacute;/g, 'Á').replace(/&Eacute;/g, 'É').replace(/&Iacute;/g, 'Í')
      .replace(/&Oacute;/g, 'Ó').replace(/&Uacute;/g, 'Ú').replace(/&Ntilde;/g, 'Ñ')
      .replace(/&ldquo;|&rdquo;/g, '"').replace(/&rsquo;|&lsquo;/g, "'")
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#(\d+);/g, function (todo, codigo) {
        return String.fromCharCode(Number(codigo));
      });
  }

  function leerAtributos(cadena) {
    const atributos = {};
    const patron = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    let coincidencia = patron.exec(cadena);
    while (coincidencia) {
      const nombre = coincidencia[1].toLowerCase();
      const valor = coincidencia[2] !== undefined ? coincidencia[2]
        : coincidencia[3] !== undefined ? coincidencia[3]
          : coincidencia[4] !== undefined ? coincidencia[4] : '';
      atributos[nombre] = decodificarEntidades(valor);
      coincidencia = patron.exec(cadena);
    }
    return atributos;
  }

  function agregar(padre, hijo) {
    hijo.parentElement = padre;
    padre.childNodes.push(hijo);
  }

  /** Analiza HTML y devuelve un documento mínimo compatible con el extractor. */
  function analizarHTML(html) {
    const raiz = new Elemento('body', {});
    const pila = [raiz];
    let titulo = '';

    const texto = String(html)
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<!DOCTYPE[^>]*>/gi, '')
      .replace(/<\?[\s\S]*?\?>/g, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '');

    const patron = /<\/?([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
    let indice = 0;
    let coincidencia = patron.exec(texto);

    const cima = function () { return pila[pila.length - 1]; };

    while (coincidencia) {
      if (coincidencia.index > indice) {
        const contenido = texto.slice(indice, coincidencia.index);
        if (contenido.trim()) agregar(cima(), new NodoTexto(decodificarEntidades(contenido)));
      }
      indice = patron.lastIndex;

      const etiqueta = coincidencia[1].toLowerCase();
      const esCierre = coincidencia[0][1] === '/';

      if (etiqueta === 'title' && !esCierre) {
        const fin = texto.indexOf('</title>', indice);
        titulo = decodificarEntidades(texto.slice(indice, fin === -1 ? indice : fin)).trim();
      }

      if (esCierre) {
        for (let i = pila.length - 1; i > 0; i--) {
          if (pila[i].tagName === etiqueta.toUpperCase()) { pila.length = i; break; }
        }
      } else if (VACIOS.indexOf(etiqueta) !== -1) {
        agregar(cima(), new Elemento(etiqueta, leerAtributos(coincidencia[2])));
      } else {
        const implicito = CIERRE_IMPLICITO[etiqueta];
        if (implicito) {
          for (let i = pila.length - 1; i > 0; i--) {
            if (implicito.indexOf(pila[i].tagName.toLowerCase()) !== -1) { pila.length = i; break; }
            if (['UL', 'OL', 'TABLE', 'DIV', 'BODY'].indexOf(pila[i].tagName) !== -1) break;
          }
        }
        const elemento = new Elemento(etiqueta, leerAtributos(coincidencia[2]));
        agregar(cima(), elemento);
        pila.push(elemento);
      }

      coincidencia = patron.exec(texto);
    }

    if (indice < texto.length && texto.slice(indice).trim()) {
      agregar(cima(), new NodoTexto(decodificarEntidades(texto.slice(indice))));
    }

    return {
      nodeType: 9,
      title: titulo,
      body: raiz,
      documentElement: raiz,
      querySelector: function (selector) { return raiz.querySelector(selector); },
      querySelectorAll: function (selector) { return raiz.querySelectorAll(selector); }
    };
  }

  global.SEA_MINI_DOM = { analizarHTML: analizarHTML, Elemento: Elemento, NodoTexto: NodoTexto };
})(typeof globalThis !== 'undefined' ? globalThis : self);
