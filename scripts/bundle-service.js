'use strict';
/* Junta src/service em tv/service/service.js: o Tizen 9 só roda serviço de um arquivo. */
const fs = require('node:fs');
const path = require('node:path');

const ORIGEM = path.join(__dirname, '..', 'src', 'service');
const DESTINO = path.join(__dirname, '..', 'tv', 'service', 'service.js');
const ENTRADA = 'service.js';

/* Módulos alcançados pela entrada. A configuração vem primeiro, para ser fácil de editar. */
function coletar() {
  const modulos = new Map();
  (function visitar(id) {
    if (modulos.has(id)) return;
    const codigo = fs.readFileSync(path.join(ORIGEM, id), 'utf8').replace(/\r\n/g, '\n');
    modulos.set(id, codigo);
    for (const [, pedido] of codigo.matchAll(/require\('(\.[^']+)'\)/g)) {
      visitar(path.posix.join(path.posix.dirname(id), pedido) + '.js');
    }
  }(ENTRADA));
  const ids = [...modulos.keys()].sort((a, b) => (b === 'config.js') - (a === 'config.js') || a.localeCompare(b));
  return ids.map((id) => [id, modulos.get(id)]);
}

const CARREGADOR = `
  var cache = {};
  function resolver(origem, pedido) {
    var partes = origem.split('/').slice(0, -1);
    pedido.split('/').forEach(function (parte) {
      if (parte === '..') partes.pop();
      else if (parte !== '.') partes.push(parte);
    });
    return partes.join('/') + '.js';
  }
  function carregar(id) {
    if (!cache[id]) {
      cache[id] = { exports: {} };
      modulos[id](cache[id], function (pedido) {
        return pedido.charAt(0) === '.' ? carregar(resolver(id, pedido)) : nativo(pedido);
      });
    }
    return cache[id].exports;
  }

  var api = carregar('${ENTRADA}');
  if (hospedeiro) {
    Object.keys(api).forEach(function (nome) { hospedeiro.exports[nome] = api[nome]; });
  }
  /* No Tizen 9 o servidor precisa subir assim que o arquivo carrega. */
  api.onStart();
`;

function gerar() {
  const corpo = coletar()
    .map(([id, codigo]) => `modulos['${id}'] = function (module, require) {\n${codigo}};\n`)
    .join('\n');
  return '/* GERADO por "npm run build" a partir de src/service. */\n' +
    "(function (nativo, hospedeiro) {\n'use strict';\nvar modulos = {};\n\n" +
    corpo + CARREGADOR +
    "}(require, typeof module !== 'undefined' ? module : null));\n";
}

module.exports = { gerar, DESTINO };
/* node:coverage ignore next */
if (require.main === module) fs.writeFileSync(DESTINO, gerar());
