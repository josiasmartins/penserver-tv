'use strict';
const test = require('node:test');
const assert = require('node:assert');
const criarVersoes = require('../src/service/domain/versions');

function preparar(escrever) {
  const disco = { escritor: () => ({ escrever, fechar() {} }), remover() {} };
  return criarVersoes({ salvar() {} }, disco, 10).iniciarEnvio({}, 'a', {});
}

test('gravação: pedaços pequenos da rede viram poucos blocos no pendrive', () => {
  const blocos = [];
  const envio = preparar((b) => blocos.push(Buffer.from(b)));
  const pedaco = Buffer.alloc(16384, 7);
  for (let i = 0; i < 100; i++) envio.escrever(pedaco);
  const versao = envio.concluir();
  assert.strictEqual(blocos.length, 7);
  assert.strictEqual(Buffer.concat(blocos).length, versao.tamanho);
});

test('gravação: falha na última escrita não deixa o envio registrado', () => {
  const envio = preparar(() => { throw new Error('pendrive cheio'); });
  envio.escrever(Buffer.from('x'));
  assert.throws(() => envio.concluir(), /pendrive cheio/);
});

test('gravação: envio que termina exatamente num bloco não grava bloco vazio', () => {
  const tamanhos = [];
  const envio = preparar((b) => tamanhos.push(b.length));
  envio.escrever(Buffer.alloc(262144, 1));
  envio.concluir();
  assert.deepStrictEqual(tamanhos, [262144]);
});
