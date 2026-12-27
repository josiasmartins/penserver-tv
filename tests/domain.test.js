'use strict';
const test = require('node:test');
const assert = require('node:assert');
const criarIndice = require('../src/service/storage/index-store');
const criarUsuarios = require('../src/service/domain/users');
const criarSaves = require('../src/service/domain/saves');
const criarVersoes = require('../src/service/domain/versions');
const discoTv = require('../src/service/storage/tv-disk');
const validar = require('../src/service/domain/validation');
const { novaTv } = require('./helpers');

test('validação de nomes', () => {
  assert.strictEqual(validar.slug('a-1', 'x'), 'a-1');
  for (const ruim of ['', '..', 'A', 'a/b', 'a'.repeat(81), undefined]) {
    assert.throws(() => validar.slug(ruim, 'x'), { status: 400 });
  }
});

test('usuários persistem entre reinícios e não guardam o token', () => {
  const tv = novaTv();
  const { token } = criarUsuarios(criarIndice(discoTv('usb'))).criar('ana');
  const depois = criarUsuarios(criarIndice(discoTv('usb')));
  assert.strictEqual(depois.autenticar(token), 'ana');
  assert.throws(() => depois.criar('ana'), { status: 409 });
  assert.throws(() => depois.autenticar('x'), { status: 401 });
  assert.ok(!tv.arquivos.get('usb/index.json').toString().includes(token));
});

test('índice: usa a cópia e nunca zera um índice ilegível', () => {
  const tv = novaTv();
  criarUsuarios(criarIndice(discoTv('usb'))).criar('ana');
  tv.arquivos.set('usb/index.json', Buffer.from('{'));
  assert.ok(criarIndice(discoTv('usb')).dados.usuarios.ana);
  tv.arquivos.set('usb/index.bak', Buffer.from('{'));
  assert.throws(() => criarIndice(discoTv('usb')), /corrompido/);
});

test('saves: envio, ordem, cancelamento e arquivo vazio', () => {
  const tv = novaTv();
  const indice = criarIndice(discoTv('usb'));
  const saves = criarSaves(indice, criarVersoes(indice, discoTv('usb'), 10));
  const enviar = (texto) => {
    const envio = saves.iniciarEnvio('ana', 'mgba', 'jogo');
    envio.escrever(Buffer.from(texto));
    return envio.concluir();
  };
  const primeiro = enviar('um');
  const segundo = enviar('dois');
  assert.deepStrictEqual(saves.listar('ana', 'mgba', 'jogo'), [segundo, primeiro]);

  const cancelado = saves.iniciarEnvio('ana', 'mgba', 'jogo');
  cancelado.cancelar();
  cancelado.cancelar();
  assert.throws(() => saves.iniciarEnvio('ana', 'mgba', 'jogo').concluir(), { status: 400 });
  assert.strictEqual([...tv.arquivos.keys()].filter((k) => k.endsWith('.bin')).length, 2);
  assert.throws(() => saves.abrir('ana', 'mgba', 'jogo', 'x'), { status: 404 });
  assert.strictEqual(tv.abertos.size, 0);
});
