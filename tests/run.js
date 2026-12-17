#!/usr/bin/env node
/**
 * SEA Bulk Downloader — Ejecutor de pruebas para Node (sin dependencias).
 *
 *   node tests/run.js
 *
 * Carga los archivos de src/ en un contexto aislado, usa el DOM mínimo de
 * tests/mini-dom.js y ejecuta todas las pruebas registradas.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { webcrypto } = require('crypto');

const RAIZ = path.resolve(__dirname, '..');
const FIXTURES = path.join(__dirname, 'fixtures');

const ARCHIVOS_FUENTE = [
  'src/shared/constants.js',
  'src/shared/normalize.js',
  'src/config/perfiles.js',
  'src/shared/profiles.js',
  'src/shared/classifier.js',
  'src/shared/grouping.js',
  'src/shared/storage.js',
  'src/shared/csv-export.js',
  'src/content/page-metadata.js',
  'src/content/extractor.js',
  'src/background/download-queue.js',
  'src/background/download-events.js'
];

const ARCHIVOS_PRUEBA = [
  'tests/normalize.test.js',
  'tests/classifier.test.js',
  'tests/inventario.test.js',
  'tests/extractor.test.js',
  'tests/grupos.test.js',
  'tests/cola.test.js'
];

const contexto = vm.createContext({
  console: console,
  URL: URL,
  URLSearchParams: URLSearchParams,
  crypto: webcrypto,
  setTimeout: setTimeout,
  clearTimeout: clearTimeout,
  TextEncoder: TextEncoder
});

function cargar(relativo) {
  const absoluto = path.join(RAIZ, relativo);
  const codigo = fs.readFileSync(absoluto, 'utf8');
  vm.runInContext(codigo, contexto, { filename: absoluto });
}

cargar('tests/mini-dom.js');
cargar('tests/harness.js');
ARCHIVOS_FUENTE.forEach(cargar);

contexto.__leerFixture = function (nombre) {
  return fs.readFileSync(path.join(FIXTURES, nombre), 'utf8');
};

vm.runInContext(
  'SEA_TEST.configurar({'
  + '  cargarFixture: function (nombre) { return __leerFixture(nombre); },'
  + '  analizarHTML: function (html) { return SEA_MINI_DOM.analizarHTML(html); }'
  + '});',
  contexto
);

ARCHIVOS_PRUEBA.forEach(cargar);

const ESC = String.fromCharCode(27);
const VERDE = ESC + '[32m';
const ROJO = ESC + '[31m';
const GRIS = ESC + '[90m';
const FIN = ESC + '[0m';

(async function () {
  console.log(GRIS + 'SEA Bulk Downloader — pruebas unitarias' + FIN + '\n');

  const informe = await contexto.SEA_TEST.ejecutar(function (detalle) {
    if (detalle.ok) {
      console.log('  ' + VERDE + 'OK' + FIN + '  ' + detalle.nombre);
    } else {
      console.log('  ' + ROJO + 'FALLA' + FIN + '  ' + detalle.nombre);
      console.log('        ' + ROJO + detalle.error + FIN);
    }
  });

  console.log('\n' + (informe.fallidas ? ROJO : VERDE)
    + informe.exitosas + '/' + informe.total + ' pruebas exitosas' + FIN);

  process.exit(informe.fallidas ? 1 : 0);
})();
