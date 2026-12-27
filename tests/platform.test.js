'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const config = require('../tv/service/config');
const { novaTv } = require('./helpers');

const TV = path.join(__dirname, '..', 'tv');
const ler = (arquivo) => fs.readFileSync(path.join(TV, arquivo), 'utf8');

test('serviço: inicia uma vez, responde e encerra', async (t) => {
  const tv = novaTv();
  const listar = t.mock.method(tv.filesystem, 'listStorages');
  const porta = config.PORTA;
  config.PORTA = 0;
  t.after(() => { config.PORTA = porta; });
  const servico = require('../tv/service/service');
  servico.onStart();
  servico.onStart();
  servico.onRequest();
  assert.strictEqual(listar.mock.callCount(), 1);
  servico.onExit();
  servico.onExit();
});

test('serviço: sem pendrive ou com erro, permite tentar de novo', (t) => {
  const tv = novaTv();
  t.mock.method(console, 'log', () => {});
  const servico = require('../tv/service/service');
  tv.filesystem.listStorages = (ok) => ok([]);
  servico.onStart();
  tv.filesystem.listStorages = (ok, falha) => falha(new Error('falha'));
  servico.onStart();
  servico.onStart();
  assert.strictEqual(console.log.mock.callCount(), 3);
});

test('pacote: arquivos e identificadores conferem', () => {
  const xml = ler('config.xml');
  assert.ok(xml.includes('PenSrv0001.PenServerTV.service'));
  assert.ok(ler('js/main.js').includes('PenSrv0001.PenServerTV.service'));
  const paginas = [...ler('index.html').matchAll(/(?:src|href)="(?!\$)([^"]+)"/g)].map((m) => m[1]);
  for (const arquivo of ['index.html', 'icon.png', 'service/service.js', ...paginas]) {
    assert.ok(fs.existsSync(path.join(TV, arquivo)), arquivo);
  }
});
