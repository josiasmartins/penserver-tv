'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const vm = require('node:vm');
const { once } = require('node:events');
const config = require('../src/service/config');
const { gerar, DESTINO } = require('../scripts/bundle-service');
const { novaTv } = require('./helpers');

const esperar = async (condicao) => { while (!condicao()) await new Promise((ok) => setTimeout(ok, 5)); };

/* Porta livre, para os testes não disputarem a 8099. */
async function portaLivre() {
  const servidor = http.createServer().listen(0);
  await once(servidor, 'listening');
  const { port } = servidor.address();
  await new Promise((ok) => servidor.close(ok));
  return port;
}

async function preparar(t) {
  const porta = await portaLivre();
  const original = config.PORTA;
  config.PORTA = porta;
  const tv = novaTv();
  t.mock.method(console, 'log', () => {});
  const servico = require('../src/service/service');
  t.after(() => { servico.onExit(); config.PORTA = original; });
  const pedir = () => fetch(`http://127.0.0.1:${porta}/x`, { headers: { connection: 'close' } })
    .then(async (r) => ({ status: r.status, ...(await r.json()) }));
  return { tv, servico, pedir, porta };
}

test('serviço: sem pendrive responde o motivo e tenta de novo depois', async (t) => {
  const { tv, servico, pedir } = await preparar(t);
  const discos = tv.filesystem.listStorages;
  tv.filesystem.listStorages = (ok) => ok([]);
  servico.onStart();
  assert.deepStrictEqual(await pedir(), { status: 503, erro: 'pendrive não encontrado' });

  tv.filesystem.listStorages = discos;
  servico.onStart();
  assert.strictEqual((await pedir()).erro, 'defina a chave de administrador');
});

test('serviço: acha o pendrive conectado depois, sem reiniciar', async (t) => {
  const { tv, servico, pedir } = await preparar(t);
  const discos = tv.filesystem.listStorages;
  const buscas = [];
  tv.filesystem.listStorages = (ok) => buscas.push(ok);
  servico.onStart();

  const pedidos = [pedir(), pedir()];
  await new Promise((ok) => setTimeout(ok, 50));
  assert.strictEqual(buscas.length, 1);
  buscas[0]([]);
  for (const resposta of await Promise.all(pedidos)) assert.strictEqual(resposta.status, 503);

  tv.filesystem.listStorages = discos;
  assert.strictEqual((await pedir()).erro, 'defina a chave de administrador');
});

test('serviço: o app na TV liga e desliga a API', async (t) => {
  const { servico, pedir, porta } = await preparar(t);
  const controle = (rota, method = 'GET') => fetch(`http://127.0.0.1:${porta}${rota}`,
    { method, headers: { connection: 'close' } }).then((r) => r.json());
  servico.onStart();
  assert.deepStrictEqual(await controle('/servidor'), { ligado: true });
  assert.deepStrictEqual(await controle('/servidor/desligar', 'POST'), { ligado: false });
  assert.deepStrictEqual(await pedir(), { status: 503, erro: 'servidor desligado' });
  assert.strictEqual((await controle('/servidor/ligar')).erro, 'método não permitido');
  assert.strictEqual((await controle('/servidor', 'POST')).erro, 'método não permitido');
  assert.deepStrictEqual(await controle('/servidor/ligar', 'POST'), { ligado: true });
});

test('serviço: só endereços da própria TV controlam o servidor', () => {
  const ehLocal = require('../src/service/http/local');
  for (const endereco of ['127.0.0.1', '::ffff:127.0.0.1', '::1']) assert.ok(ehLocal(endereco), endereco);
  assert.ok(ehLocal('192.168.1.6', '192.168.1.6'));
  assert.ok(!ehLocal('192.168.1.9', '192.168.1.6'));
  for (const endereco of ['192.168.1.9', '::ffff:10.0.0.1', '127.0.0.10', undefined]) assert.ok(!ehLocal(endereco), endereco);
});

test('serviço: acima do limite responde 503 e, além da reserva, derruba', async (t) => {
  const originais = [config.MAXIMO_CONEXOES, config.RESERVA_CONEXOES];
  t.after(() => { [config.MAXIMO_CONEXOES, config.RESERVA_CONEXOES] = originais; });
  config.MAXIMO_CONEXOES = 1;
  config.RESERVA_CONEXOES = 1;
  const { servico, pedir, porta } = await preparar(t);
  const pausa = () => new Promise((ok) => setTimeout(ok, 50));
  const ocupar = async () => {
    const conexao = require('node:net').connect(porta, '127.0.0.1');
    await once(conexao, 'connect');
    await pausa();
    return conexao;
  };
  servico.onStart();
  await pedir();
  await pausa();

  const primeira = await ocupar();
  assert.deepStrictEqual(await pedir(), { status: 503, erro: 'servidor ocupado, tente de novo' });
  await pausa();
  const segunda = await ocupar();
  await assert.rejects(pedir());
  primeira.destroy();
  segunda.destroy();
  await pausa();
  assert.strictEqual((await pedir()).erro, 'defina a chave de administrador');
});

test('serviço: erro da TV, índice ilegível e Tizen sem acesso a arquivos', async (t) => {
  const { tv, servico, pedir } = await preparar(t);
  tv.filesystem.listStorages = (ok, falha) => falha(new Error('falha da TV'));
  servico.onStart();
  assert.strictEqual((await pedir()).erro, 'falha da TV');

  tv.filesystem.listStorages = (ok) => ok([{ type: 'EXTERNAL', state: 'MOUNTED', label: 'usb' }]);
  tv.arquivos.set('usb/index.json', Buffer.from('{'));
  servico.onStart();
  assert.strictEqual((await pedir()).erro, 'índice corrompido');

  delete global.tizen;
  servico.onStart();
  assert.match((await pedir()).erro, /tizen is not defined/);
});

test('serviço: porta ocupada é registrada', async (t) => {
  const { servico, pedir, porta } = await preparar(t);
  const ocupante = http.createServer().listen(porta, '0.0.0.0');
  await once(ocupante, 'listening');
  t.after(() => ocupante.listening && ocupante.close());
  servico.onStart();
  await esperar(() => console.log.mock.calls.some((c) => /EADDRINUSE/.test(c.arguments[0])));

  await new Promise((ok) => ocupante.close(ok));
  servico.onStart();
  assert.strictEqual((await pedir()).erro, 'defina a chave de administrador');
});

test('pacote: tv/service/service.js está em dia com src/service', () => {
  const gravado = fs.readFileSync(DESTINO, 'utf8').replace(/\r\n/g, '\n');
  assert.ok(gravado === gerar(), 'rode "npm run build"');
});

test('pacote: o arquivo único sobe o servidor ao carregar', async (t) => {
  const porta = await portaLivre();
  const tv = novaTv();
  const codigo = gerar()
    .replace("CHAVE_ADMIN: 'troque-esta-chave'", "CHAVE_ADMIN: 'admin'")
    .replace('PORTA: 8099', `PORTA: ${porta}`);
  const rodar = (hospedeiro) => vm.runInNewContext(codigo,
    { require, module: hospedeiro, tizen: tv, Buffer, console, Uint8Array });

  const hospedeiro = { exports: {} };
  rodar(hospedeiro);
  t.after(() => hospedeiro.exports.onExit());
  assert.deepStrictEqual(Object.keys(hospedeiro.exports).sort(), ['onExit', 'onRequest', 'onStart']);
  const resposta = await fetch(`http://127.0.0.1:${porta}/usuarios`, {
    method: 'POST', headers: { authorization: 'Bearer admin', connection: 'close' }, body: '{"nome":"ana"}'
  });
  assert.strictEqual(resposta.status, 201);
  assert.ok(tv.arquivos.has('usb/index.json'));
});

test('serviço: pedido de fora para desligar é recusado com o motivo', async (t) => {
  const { servico, pedir, porta } = await preparar(t);
  const local = require.resolve('../src/service/http/local');
  require(local);
  t.mock.method(require.cache[local], 'exports', () => false);
  delete require.cache[require.resolve('../src/service/service')];
  const recusador = require('../src/service/service');
  t.after(() => recusador.onExit());
  recusador.onStart();
  const resposta = await fetch(`http://127.0.0.1:${porta}/servidor/desligar`,
    { method: 'POST', headers: { connection: 'close' } });
  assert.strictEqual(resposta.status, 403);
  assert.match((await resposta.json()).erro, /só o app na TV/);
  assert.strictEqual((await pedir()).erro, 'defina a chave de administrador');
  assert.ok(servico);
});
