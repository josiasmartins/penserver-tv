'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { EventEmitter, once } = require('node:events');
const io = require('../tv/service/http/io');
const config = require('../tv/service/config');
const iniciarPc = require('../servidor-pc');
const { novaTv, subir } = require('./helpers');

function respostaFalsa(aceita = true) {
  const res = new EventEmitter();
  Object.assign(res, { destruida: false, terminada: false, writeHead() {}, write: () => aceita,
    end() { this.terminada = true; }, destroy() { this.destruida = true; } });
  return res;
}
const arquivoCom = (blocos) => {
  const leitor = { fechado: 0, ler: () => Buffer.from(blocos.shift() || ''), fechar() { this.fechado += 1; } };
  return leitor;
};

test('envio de arquivo: incompleto e cliente lento', () => {
  const curto = arquivoCom([]);
  const res = respostaFalsa();
  io.enviar(res, { tamanho: 4, leitor: curto }, 2);
  assert.ok(res.destruida);
  assert.strictEqual(curto.fechado, 1);

  const lento = arquivoCom(['ab', 'cd']);
  const res2 = respostaFalsa(false);
  io.enviar(res2, { tamanho: 4, leitor: lento }, 2);
  assert.ok(!res2.terminada);
  res2.emit('drain');
  res2.emit('close');
  assert.ok(res2.terminada);
  assert.strictEqual(lento.fechado, 1);
});

test('recebimento: blocos além do limite são ignorados e erros são repassados', () => {
  const rodar = (aoBloco, eventos) => {
    const req = Object.assign(new EventEmitter(), { headers: {} });
    const fins = [];
    io.receber(req, 3, aoBloco, (e) => fins.push(e && e.message));
    eventos(req);
    return fins;
  };
  assert.deepStrictEqual(rodar(() => {}, (r) => { r.emit('data', Buffer.from('abcd')); r.emit('data', Buffer.from('e')); r.emit('end'); }), ['arquivo grande demais']);
  assert.deepStrictEqual(rodar(() => { throw new Error('disco'); }, (r) => r.emit('data', Buffer.from('a'))), ['disco']);
  assert.deepStrictEqual(rodar(() => {}, (r) => r.emit('error', new Error('rede'))), ['rede']);
});

test('API: chave vazia, falha depois do cabeçalho e rota sem token', async (t) => {
  const semChave = await subir(t, { CHAVE_ADMIN: '' });
  assert.strictEqual((await semChave.chamar('GET', '/x', '')).status, 503);

  const { tv, base, chamar, usuario } = await subir(t);
  assert.strictEqual((await fetch(base + '/saves/a/b')).status, 401);
  assert.strictEqual((await chamar('POST', '/usuarios', 'admin', '{}')).status, 400);
  const ana = await usuario('ana');
  const salvo = await (await chamar('PUT', '/saves/a/b?x=1', ana, 'abc')).json();
  t.mock.method(tv.filesystem, 'openFile', () => ({ readData: () => new Uint8Array(0), close() {} }));
  await assert.rejects(async () => (await chamar('GET', `/saves/a/b/${salvo.versao}`, ana)).arrayBuffer());
});

test('serviço: falha ao montar a aplicação é registrada', (t) => {
  const tv = novaTv();
  tv.arquivos.set('usb/index.json', Buffer.from('{'));
  const log = t.mock.method(console, 'log', () => {});
  const servico = require('../tv/service/service');
  servico.onStart();
  assert.strictEqual(log.mock.calls[0].arguments[0], 'índice corrompido');
  servico.onExit();
});

test('servidor do PC: exige configuração e responde', async (t) => {
  assert.throws(() => iniciarPc({}), /Defina/);
  assert.throws(() => iniciarPc({ PENDRIVE: '.' }), /Defina/);
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'saves-'));
  t.mock.method(console, 'log', () => {});
  const porta = config.PORTA;
  config.PORTA = 0;
  t.after(() => { config.PORTA = porta; fs.rmSync(pasta, { recursive: true }); });
  for (const env of [{ PORTA: 0 }, {}]) {
    const servidor = iniciarPc({ PENDRIVE: pasta, CHAVE_ADMIN: 'k', ...env });
    await once(servidor, 'listening');
    const status = await new Promise((ok) => http.get(`http://127.0.0.1:${servidor.address().port}/x`, (r) => { r.resume(); ok(r.statusCode); }));
    assert.strictEqual(status, 401);
    servidor.closeAllConnections();
    servidor.close();
  }
});
