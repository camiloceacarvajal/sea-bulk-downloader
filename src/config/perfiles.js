/**
 * SEA Bulk Downloader — Reglas de perfiles temáticos.
 *
 * ARCHIVO EDITABLE: agregue, quite o ajuste palabras clave según el tipo de
 * expediente que revise. Después de editar, recargue la extensión en
 * chrome://extensions (botón "Actualizar").
 *
 * Cada perfil puede definir:
 *   - extensiones: lista de extensiones que activan el perfil.
 *   - palabras:    subcadenas buscadas en categoría + nombre + URL.
 *   - patrones:    expresiones regulares (como texto) para casos con límites
 *                  de palabra, por ejemplo "\\bai\\b" para la sigla AI.
 *   - excluir:     subcadenas que descartan la coincidencia.
 *
 * Las comparaciones se hacen sin tildes y en minúsculas, por lo que las
 * palabras clave deben escribirse así: "area de influencia", no "Área".
 */
(function (global) {
  'use strict';

  const SEA = (global.SEA = global.SEA || {});

  SEA.PERFILES = [
    {
      id: 'todo',
      nombre: 'Todo en la página',
      descripcion: 'Selecciona todos los archivos detectados.',
      seleccionaTodo: true
    },
    {
      id: 'zip-sig',
      nombre: 'Sólo ZIP SIG',
      descripcion: 'ZIP, KML, KMZ, GeoJSON, GPKG, SHP y GPX.',
      extensiones: ['zip', 'kml', 'kmz', 'geojson', 'gpkg', 'shp', 'gpx']
    },
    {
      id: 'obras',
      nombre: 'Obras del proyecto',
      descripcion: 'Partes, obras y acciones del proyecto.',
      palabras: [
        'partes, obras y acciones', 'obras y acciones', 'representacion cartografica',
        'obra', 'proyecto', 'aerogenerador', 'panel', 'camino', 'linea alta tension',
        'alta tension', 'media tension', 'baja tension', 'subestacion', 'bess', 'faena',
        'plataforma', 'acopio', 'botadero', 'talud', 'cerco', 'franja de seguridad',
        'centros de transformacion', 'sobreancho', 'torre', 'equipamiento', 'estanque',
        'limite predial', 'vertices predial', 'piscicultura', 'acueducto'
      ],
      excluir: ['area de influencia', 'area influencia']
    },
    {
      id: 'area-influencia',
      nombre: 'Áreas de influencia',
      descripcion: 'Archivos del área de influencia del proyecto.',
      palabras: ['area de influencia', 'area influencia', 'areas de influencia'],
      patrones: ['\\bai[ _-]']
    },
    {
      id: 'biodiversidad',
      nombre: 'Biodiversidad',
      descripcion: 'Flora, fauna, ecosistemas y áreas protegidas.',
      palabras: [
        'flora', 'fauna', 'vegetacion', 'vegetacional', 'ecosistema', 'biodiversidad',
        'hongo', 'liquen', 'quiroptero', 'murcielago', 'ave', 'condor',
        'area protegida', 'areas protegidas', 'sitio prioritario', 'sitios prioritarios',
        'humedal', 'plantas', 'animales silvestres', 'funga', 'transito aereo'
      ]
    },
    {
      id: 'medio-fisico',
      nombre: 'Medio físico',
      descripcion: 'Agua, suelo, aire, ruido, riesgos y geología.',
      palabras: [
        'agua', 'hidrologia', 'hidrogeologia', 'hidrosfera', 'recursos hidricos',
        'suelo', 'calicata', 'erosi', 'aire', 'atmosfera', 'emision', 'gei',
        'ruido', 'acustic', 'vibracion', 'riesgo', 'geomorfolog', 'geolog',
        'litosfera', 'clima', 'meteorolog', 'luminosidad', 'campos electromagneticos',
        'cem', 'medio fisico'
      ]
    },
    {
      id: 'territorial',
      nombre: 'Territorial',
      descripcion: 'Paisaje, turismo, medio humano y patrimonio.',
      palabras: [
        'paisaje', 'paisajistico', 'turismo', 'turistico', 'medio humano',
        'uso del territorio', 'uso territorio', 'planificacion territorial',
        'patrimonio', 'arqueolog', 'paleontolog', 'antropolog', 'indigena',
        'sitios de significacion', 'efemeride', 'bienestar social', 'atractivos'
      ]
    },
    {
      id: 'juridico',
      nombre: 'Jurídico-administrativo',
      descripcion: 'RCA, EIA, DIA, ICE, ICSARA, Adendas, PAS y oficios.',
      palabras: [
        'rca', 'eia', 'dia', 'ice', 'icsara', 'adenda', 'oficio', 'resolucion',
        'pas ', 'permiso ambiental sectorial', 'observacion', 'legislacion',
        'articulo 11', 'antecedentes legales', 'ficha resumen', 'certificado',
        'participacion ciudadana', 'compromisos ambientales'
      ]
    }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : self);
