#!/usr/bin/env node
/**
 * Servidor estático mínimo para abrir tests/test-runner.html en el navegador.
 *
 *   node tests/servidor-pruebas.js
 *   -> http://localhost:8731/tests/test-runner.html
 *
 * Sólo sirve archivos del proyecto y sólo escucha en localhost.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const PUERTO = Number(process.env.PUERTO || 8731);

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png'
};

http.createServer(function (peticion, respuesta) {
  const relativa = decodeURIComponent(peticion.url.split('?')[0]).replace(/^\/+/, '');
  const absoluta = path.resolve(RAIZ, relativa);

  if (!absoluta.startsWith(RAIZ)) {
    respuesta.writeHead(403).end('Ruta fuera del proyecto');
    return;
  }

  fs.readFile(absoluta, function (error, contenido) {
    if (error) {
      respuesta.writeHead(404).end('No encontrado: ' + relativa);
      return;
    }
    respuesta.writeHead(200, { 'Content-Type': TIPOS[path.extname(absoluta)] || 'application/octet-stream' });
    respuesta.end(contenido);
  });
}).listen(PUERTO, '127.0.0.1', function () {
  console.log('Pruebas en http://localhost:' + PUERTO + '/tests/test-runner.html');
});
