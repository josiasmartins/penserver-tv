'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const http = require('node:http');
const { subir } = require('./helpers');

test('criação de usuários', async (t) => {
  const { chamar } = await subir(t);
  const criar = (corpo, chave = 'admin') => chamar('POST', '/usuarios', chave, corpo).then((r) => r.status);
  assert.strictEqual(await criar('{"nome":"ana"}', 'errada'), 401);
  assert.strictEqual(await criar('{"nome":"ana"}'), 201);
  assert.strictEqual(await criar('{"nome":"ana"}'), 409);
  assert.strictEqual(await criar('{'), 400);
  assert.strictEqual(await criar('null'), 400);
  assert.strictEqual(await criar('x'.repeat(5000)), 413);
});

test('save grande volta idêntico e é isolado por usuário', async (t) => {
  const { tv, chamar, usuario } = await subir(t);
  const ana = await usuario('ana');
  const bia = await usuario('bia');
  const conteudo = crypto.randomBytes(3 * 1024 * 1024 + 7);
  const salvo = await (await chamar('PUT', '/saves/pcsx2/jogo', ana, conteudo)).json();
  assert.strictEqual(salvo.sha256, crypto.createHash('sha256').update(conteudo).digest('hex'));

  const baixado = await chamar('GET', `/saves/pcsx2/jogo/${salvo.versao}`, ana);
  assert.ok(Buffer.from(await baixado.arrayBuffer()).equals(conteudo));
  assert.deepStrictEqual(await (await chamar('GET', '/saves/pcsx2/jogo', ana)).json(), [salvo]);
  assert.deepStrictEqual(await (await chamar('GET', '/saves/pcsx2/jogo', bia)).json(), []);
  assert.strictEqual((await chamar('GET', `/saves/pcsx2/jogo/${salvo.versao}`, bia)).status, 404);
  assert.strictEqual(tv.abertos.size, 0);
});

test('erros da API', async (t) => {
  const { tv, chamar, usuario } = await subir(t, { TAMANHO_MAXIMO: 10 });
  const ana = await usuario('ana');
  const status = async (metodo, rota, token, corpo) => (await chamar(metodo, rota, token, corpo)).status;
  assert.strictEqual(await status('GET', '/saves/a/b', 'x'), 401);
  assert.strictEqual(await status('GET', '/outra', ana), 404);
  assert.strictEqual(await status('GET', '/saves/A/b', ana), 400);
  assert.strictEqual(await status('DELETE', '/saves/a/b', ana), 405);
  assert.strictEqual(await status('PUT', '/saves/a/b', ana, ''), 400);
  assert.strictEqual(await status('PUT', '/saves/a/b', ana, 'x'.repeat(11)), 413);
  assert.ok(![...tv.arquivos.keys()].some((k) => k.endsWith('.bin')));

  tv.filesystem.openFile = () => { throw new Error('pendrive removido'); };
  assert.strictEqual(await status('PUT', '/saves/a/b', ana, 'x'), 500);
});

test('envio interrompido não deixa arquivo parcial', async (t) => {
  const { tv, base, usuario } = await subir(t);
  const ana = await usuario('ana');
  const req = http.request(`${base}/saves/a/b`, {
    method: 'PUT', headers: { Authorization: `Bearer ${ana}`, 'Content-Length': 100 }
  });
  req.on('error', () => {});
  req.write('parte');
  const temParcial = () => [...tv.arquivos.keys()].some((k) => k.endsWith('.bin'));
  const esperar = async (condicao) => { while (!condicao()) await new Promise((ok) => setTimeout(ok, 5)); };
  await esperar(temParcial);
  req.destroy();
  await esperar(() => !temParcial());
  assert.strictEqual(tv.abertos.size, 0);
});

test('chave padrão bloqueia a API', async (t) => {
  const { chamar } = await subir(t, { CHAVE_ADMIN: 'troque-esta-chave' });
  assert.strictEqual((await chamar('POST', '/usuarios', 'troque-esta-chave', '{}')).status, 503);
});
