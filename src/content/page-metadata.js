/**
 * SEA Bulk Downloader — Metadatos de la página del expediente.
 * Selectores tolerantes: el SEA no usa una plantilla única.
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});
  const normalize = SEA.normalize;

  const TIPOS_DOCUMENTO = [
    { patron: /estudio de impacto ambiental/i, tipo: 'EIA' },
    { patron: /declaraci[oó]n de impacto ambiental/i, tipo: 'DIA' },
    { patron: /\badenda\b/i, tipo: 'Adenda' },
    { patron: /resoluci[oó]n de calificaci[oó]n ambiental|\brca\b/i, tipo: 'RCA' },
    { patron: /\bicsara\b|informe consolidado de solicitud/i, tipo: 'ICSARA' },
    { patron: /\bice\b|informe consolidado de evaluaci[oó]n/i, tipo: 'ICE' },
    { patron: /\boficio\b/i, tipo: 'Oficio' }
  ];

  function texto(elemento) {
    return elemento ? normalize.limpiarTexto(elemento.textContent) : '';
  }

  /**
   * Busca el valor asociado a una etiqueta en negrita, patrón habitual del SEA:
   * <li><b>Nombre del Proyecto</b><br />Parque Híbrido ...</li>
   */
  function valorDeEtiqueta(doc, patron, multilinea) {
    const etiquetas = doc.querySelectorAll('b, strong, th, dt');
    for (let i = 0; i < etiquetas.length; i++) {
      const etiqueta = etiquetas[i];
      const nombreEtiqueta = texto(etiqueta);
      if (!patron.test(nombreEtiqueta)) continue;

      const contenedor = etiqueta.parentElement;
      if (contenedor) {
        // Si el contenedor tiene elementos de lista <li>, extraerlos individualmente
        const subLis = contenedor.querySelectorAll('li');
        if (subLis.length) {
          const items = [];
          for (let j = 0; j < subLis.length; j++) {
            const tLi = texto(subLis[j]);
            if (tLi && !tLi.startsWith('*')) {
              items.push(tLi);
            }
          }
          if (items.length) return items.join('\n');
        }

        const completo = texto(contenedor);
        let valor = completo.slice(completo.indexOf(nombreEtiqueta) + nombreEtiqueta.length)
          .replace(/^[:\s-]+/, '')
          .trim();
        // Limpiar notas al pie tipo "* TP: Tipología..."
        valor = valor.replace(/\s*\*\s*TP:.*$/is, '').trim();
        if (valor) return multilinea ? valor : valor.split('\n')[0].trim();
      }

      let siguiente = etiqueta.nextSibling;
      const partes = [];
      while (siguiente) {
        if (siguiente.tagName && /^(b|strong|h[1-6])$/i.test(siguiente.tagName)) break;
        const val = normalize.limpiarTexto(siguiente.textContent || '');
        if (val && !val.startsWith('* TP:')) partes.push(val);
        siguiente = siguiente.nextSibling;
      }
      if (partes.length) {
        const unido = partes.join(' ');
        return multilinea ? unido : unido.split('\n')[0].trim();
      }
    }
    return '';
  }

  function primerTextoDeSelectores(doc, selectores) {
    for (let i = 0; i < selectores.length; i++) {
      const elemento = doc.querySelector(selectores[i]);
      const valor = texto(elemento);
      if (valor) return valor;
    }
    return '';
  }

  function detectarTipoDocumento(candidatos) {
    for (let i = 0; i < candidatos.length; i++) {
      const valor = candidatos[i] || '';
      for (let j = 0; j < TIPOS_DOCUMENTO.length; j++) {
        if (TIPOS_DOCUMENTO[j].patron.test(valor)) return TIPOS_DOCUMENTO[j].tipo;
      }
    }
    return '';
  }

  /**
   * Detecta proyecto, título y metadatos completos de la página abierta.
   * @param {Document} [doc]
   * @param {string} [url]
   * @returns {Object}
   */
  function obtenerMetadatosPagina(doc, url) {
    const documento = doc || global.document;
    const direccion = url || (documento && documento.location ? documento.location.href : '');

    const encabezado1 = primerTextoDeSelectores(documento, ['h1']);
    const encabezado2 = primerTextoDeSelectores(documento, ['h2']);
    const porClase = primerTextoDeSelectores(documento, [
      '.titulo', '.title', '.nombre-proyecto', '#nombreProyecto', '.nombreProyecto'
    ]);

    let proyecto = valorDeEtiqueta(documento, /^nombre del proyecto/i);
    if (!proyecto) proyecto = porClase;
    if (!proyecto) proyecto = encabezado2;
    if (!proyecto) proyecto = encabezado1;
    if (!proyecto) proyecto = normalize.limpiarTexto(documento && documento.title);
    proyecto = String(proyecto || '').replace(/^["“”'«»\s]+|["“”'«»\s]+$/g, '');

    const tituloPagina = normalize.limpiarTexto(documento && documento.title)
      || encabezado1
      || SEA.PROYECTO_SIN_NOMBRE;

    const tipoDoc = detectarTipoDocumento([encabezado1, tituloPagina, encabezado2, direccion]);

    // Titular y Representante Legal (h3 en InfoFirma o etiquetas en SEIA)
    let titular = '';
    let repLegal = '';
    const h3 = documento.querySelector('h3');
    if (h3) {
      const txtH3 = texto(h3);
      const mRep = txtH3.match(/(.+?)\s+Rep\.?\s*Legal:\s*(.+)/i);
      if (mRep) {
        titular = normalize.limpiarTexto(mRep[1]);
        repLegal = normalize.limpiarTexto(mRep[2]);
      } else if (!/antecedentes\s+generales/i.test(txtH3)) {
        titular = txtH3;
      }
    }
    if (!titular) titular = valorDeEtiqueta(documento, /^(?:titular|proponente)/i);
    if (!repLegal) repLegal = valorDeEtiqueta(documento, /^(?:representante\s+legal|rep\.?\s*legal)/i);

    // Razón de ingreso
    let razonIngreso = '';
    const h2s = documento.querySelectorAll('h2');
    for (let i = 0; i < h2s.length; i++) {
      const t = texto(h2s[i]);
      const mRazon = t.match(/raz[oó]n de ingreso:\s*(.+)/i);
      if (mRazon) {
        razonIngreso = normalize.limpiarTexto(mRazon[1]);
        break;
      }
    }
    if (!razonIngreso) razonIngreso = valorDeEtiqueta(documento, /^raz[oó]n de ingreso/i);

    // Fecha de ingreso al sistema electrónico
    let fechaIngreso = '';
    const filasTabla = documento.querySelectorAll('tr');
    for (let i = 0; i < filasTabla.length; i++) {
      const tds = filasTabla[i].querySelectorAll('td');
      // Debe ser una fila clave-valor directa (exactamente 2 celdas)
      if (tds.length === 2) {
        const lbl = texto(tds[0]).toLowerCase();
        if (lbl.includes('ingreso al sistema') && !/\d{4}/.test(lbl)) {
          fechaIngreso = texto(tds[1]);
          break;
        }
      }
    }
    if (!fechaIngreso) {
      const cuerpoTexto = (documento.body && (documento.body.innerText || documento.body.textContent)) || documento.textContent || '';
      const mFec = cuerpoTexto.match(/Fecha de Ingreso al sistema electr[oó]nico:\s*([^\r\n<]+)/i);
      if (mFec && /\d/.test(mFec[1])) {
        fechaIngreso = normalize.limpiarTexto(mFec[1]);
      }
    }
    if (!fechaIngreso) fechaIngreso = valorDeEtiqueta(documento, /^fecha de ingreso/i);

    const region = valorDeEtiqueta(documento, /^regi[oó]n/i);
    const comunas = valorDeEtiqueta(documento, /^comunas?/i);
    const tipologiaProyecto = valorDeEtiqueta(documento, /^tipolog[ií]a de proyecto/i, true);
    const tipologiaObras = valorDeEtiqueta(documento, /^tipolog[ií]as de las partes/i, true);

    const objetivo = valorDeEtiqueta(documento, /^objetivo/i, true);

    // Descripción
    let descripcionRaw = valorDeEtiqueta(documento, /^descripci[oó]n/i, true);
    let descripcionParrafos = [];
    if (descripcionRaw) {
      const mSplit = descripcionRaw.split(/(?=\bEl Proyecto se emplaza en\b|\bEl área donde se emplaza\b)/i);
      descripcionParrafos = mSplit.map(function (p) { return normalize.limpiarTexto(p); }).filter(Boolean);
    }

    return {
      url: direccion,
      tituloPagina: tituloPagina,
      proyecto: proyecto || SEA.PROYECTO_SIN_NOMBRE,
      tipoDocumento: tipoDoc,
      tipoEvaluacion: tipoDoc === 'EIA' ? 'EIA' : 'DIA',
      titular: titular,
      repLegal: repLegal,
      razonIngreso: razonIngreso,
      fechaIngreso: fechaIngreso,
      region: region,
      comunas: comunas,
      tipologiaProyecto: tipologiaProyecto,
      tipologiaObras: tipologiaObras,
      descripcion: descripcionParrafos,
      objetivo: objetivo,
      fechaEscaneo: new Date().toISOString()
    };
  }

  SEA.pageMetadata = {
    obtenerMetadatosPagina: obtenerMetadatosPagina,
    valorDeEtiqueta: valorDeEtiqueta,
    detectarTipoDocumento: detectarTipoDocumento
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
