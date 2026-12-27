'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const fakeDom = require('./fake-dom');
const { novaTv } = require('./helpers');

/* Carrega os scripts como a TV faz: sem "module", na ordem do index.html. */
test('a tela funciona carregada como no navegador', () => {
  const TV = path.join(__dirname, '..', 'tv');
  const html = fs.readFileSync(path.join(TV, 'index.html'), 'utf8');
  const tv = novaTv();
  tv.arquivos.set('usb/index.json', Buffer.from('{"usuarios":{"ana":"h"},"saves":{}}'));
  tv.ApplicationControl = function () {};
  tv.application = { launchAppControl: (c, id, ok) => ok() };
  const document = fakeDom();
  const janela = vm.createContext({ document, tizen: tv, webapis: { network: { getIp: () => 'ip' } } });
  for (const [, script] of html.matchAll(/src="(js\/[^"]+)"/g)) {
    vm.runInContext(fs.readFileSync(path.join(TV, script), 'utf8'), janela);
  }
  assert.strictEqual(document.getElementById('usuarios').children[0].textContent, 'ana (0)');
  assert.strictEqual(document.getElementById('estado').textContent, 'Serviço iniciado');
});
