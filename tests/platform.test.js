'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const config = require('../src/service/config');
const { novaTv } = require('./helpers');

const TV = path.join(__dirname, '..', 'tv');
const ler = (arquivo) => fs.readFileSync(path.join(TV, arquivo), 'utf8');

test('serviço: inicia uma vez, responde e encerra', async (t) => {
  const tv = novaTv();
  const listar = t.mock.method(tv.filesystem, 'listStorages');
  const porta = config.PORTA;
  config.PORTA = 0;
  t.after(() => { config.PORTA = porta; });
  const servico = require('../src/service/service');
  servico.onStart();
  servico.onStart();
  servico.onRequest();
  assert.strictEqual(listar.mock.callCount(), 1);
  servico.onExit();
  servico.onExit();
});

test('pacote: arquivos e identificadores conferem', () => {
  const xml = ler('config.xml');
  // Tizen 10 rejects a service ID with more than one dot (install failed[118, -4])
  assert.match(xml, /<tizen:service id="PenSrv0001\.[A-Za-z0-9]+">/);
  assert.ok(xml.includes('PenSrv0001.PenServerService'));
  assert.ok(ler('js/main.js').includes('PenSrv0001.PenServerService'));
  assert.ok(ler('js/wrt-service.js').includes("new Service('PenSrv0001.PenServerService')"));
  const paginas = [...ler('index.html').matchAll(/(?:src|href)="(?!\$)([^"]+)"/g)].map((m) => m[1]);
  for (const arquivo of ['index.html', 'icon.png', 'service/service.js', 'js/wrt-service.js', ...paginas]) {
    assert.ok(fs.existsSync(path.join(TV, arquivo)), arquivo);
  }
});
