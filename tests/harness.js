/**
 * SEA Bulk Downloader — Micro-arnés de pruebas sin dependencias.
 * Funciona igual en Node (tests/run.js) y en el navegador (test-runner.html).
 */
(function (global) {
  'use strict';

  const pruebas = [];

  function registrar(nombre, funcion) {
    pruebas.push({ nombre: nombre, funcion: funcion });
  }

  function afirmar(condicion, mensaje) {
    if (!condicion) throw new Error(mensaje || 'La afirmación no se cumplió');
  }

  function igual(actual, esperado, mensaje) {
    if (actual !== esperado) {
      throw new Error((mensaje || 'Valores distintos')
        + ' — esperado: ' + JSON.stringify(esperado)
        + ', obtenido: ' + JSON.stringify(actual));
    }
  }

  function igualProfundo(actual, esperado, mensaje) {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(esperado);
    if (a !== b) {
      throw new Error((mensaje || 'Estructuras distintas') + ' — esperado: ' + b + ', obtenido: ' + a);
    }
  }

  function contiene(texto, fragmento, mensaje) {
    if (String(texto).indexOf(fragmento) === -1) {
      throw new Error((mensaje || 'No contiene el fragmento')
        + ' — buscado: ' + JSON.stringify(fragmento)
        + ', en: ' + JSON.stringify(String(texto).slice(0, 200)));
    }
  }

  const entorno = {
    cargarFixture: function () { throw new Error('cargarFixture no configurado'); },
    analizarHTML: function () { throw new Error('analizarHTML no configurado'); }
  };

  function configurar(opciones) {
    Object.assign(entorno, opciones || {});
  }

  async function ejecutar(reportar) {
    const informe = { total: pruebas.length, exitosas: 0, fallidas: 0, detalles: [] };

    for (let i = 0; i < pruebas.length; i++) {
      const prueba = pruebas[i];
      try {
        await prueba.funcion();
        informe.exitosas++;
        informe.detalles.push({ nombre: prueba.nombre, ok: true });
        if (reportar) reportar({ nombre: prueba.nombre, ok: true });
      } catch (error) {
        informe.fallidas++;
        const detalle = { nombre: prueba.nombre, ok: false, error: error.message || String(error) };
        informe.detalles.push(detalle);
        if (reportar) reportar(detalle);
      }
    }

    return informe;
  }

  global.SEA_TEST = {
    registrar: registrar,
    afirmar: afirmar,
    igual: igual,
    igualProfundo: igualProfundo,
    contiene: contiene,
    configurar: configurar,
    ejecutar: ejecutar,
    cargarFixture: function (nombre) { return entorno.cargarFixture(nombre); },
    analizarHTML: function (html) { return entorno.analizarHTML(html); }
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
