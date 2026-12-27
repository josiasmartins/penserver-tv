'use strict';
const test = require('node:test');
const assert = require('node:assert');
const records = require('../tv/js/records');
const config = require('../src/service/config');
const validar = require('../src/service/domain/validation');
const criarApp = require('../src/service/app');
const discoTv = require('../src/service/storage/tv-disk');
const { subir } = require('./helpers');

const CAMINHO = "PlayStation 2/_Compartilhado/pcsx2/memcards/Mcd 001 ção & 'x'+y.ps2";
const rota = (caminho, extra = '') => `/arquivos?caminho=${encodeURIComponent(caminho)}${extra}`;
const salvos = (tv) => [...tv.arquivos.keys()].filter((k) => k.endsWith('.bin')).length;
const texto = async (resposta) => (await resposta).text();
const json = async (resposta) => (await resposta).json();

test('arquivos: envia, lista, baixa e isola por usuário', async (t) => {
  const { tv, chamar, usuario } = await subir(t);
  const ana = await usuario('ana');
  const bia = await usuario('bia');

  const envio = await chamar('PUT', rota(CAMINHO, '&modificado=1000'), ana, 'um');
  assert.strictEqual(envio.status, 201);
  const um = await envio.json();
  assert.strictEqual(um.modificado, 1000);
  const dois = await json(chamar('PUT', rota(CAMINHO, '&modificado=2000'), ana, 'dois'));
  await chamar('PUT', rota('A/a.sav'), ana, 'a');

  const lista = await json(chamar('GET', '/arquivos', ana));
  assert.deepStrictEqual(lista.map((a) => a.caminho), ['A/a.sav', CAMINHO]);
  assert.deepStrictEqual(lista[1], { caminho: CAMINHO, ...dois });
  assert.ok(lista[0].modificado > 2000, 'sem data informada, vale a do servidor');
  assert.deepStrictEqual(await json(chamar('GET', `/arquivos/versoes?caminho=${encodeURIComponent(CAMINHO)}`, ana)), [dois, um]);

  assert.strictEqual(await texto(chamar('GET', rota(CAMINHO), ana)), 'dois');
  assert.strictEqual(await texto(chamar('GET', rota(CAMINHO, `&versao=${um.versao}`), ana)), 'um');
  assert.deepStrictEqual(await json(chamar('GET', '/arquivos', bia)), []);
  assert.strictEqual((await chamar('GET', rota(CAMINHO), bia)).status, 404);
  assert.strictEqual(tv.abertos.size, 0);
});

test('arquivos: conteúdo repetido não cria versão, só atualiza a data', async (t) => {
  const { tv, chamar, usuario } = await subir(t);
  const ana = await usuario('ana');
  const enviar = (data) => chamar('PUT', rota('a', `&modificado=${data}`), ana, 'igual');
  const primeiro = await json(enviar(1));
  const gravar = t.mock.method(tv.filesystem, 'openFile');
  const indiceGravado = () => gravar.mock.calls.some((c) => c.arguments[0] === 'usb/index.json');

  const mesma = await enviar(1);
  assert.strictEqual(mesma.status, 200);
  assert.deepStrictEqual(await mesma.json(), primeiro);
  assert.ok(!indiceGravado(), 'nada mudou, nada é regravado');

  assert.deepStrictEqual(await json(enviar(5)), { ...primeiro, modificado: 5 });
  assert.ok(indiceGravado());
  assert.strictEqual(salvos(tv), 1);
});

test('arquivos: guarda só as últimas versões', async (t) => {
  const { tv, chamar, usuario } = await subir(t);
  assert.strictEqual(config.VERSOES, 10);
  const ana = await usuario('ana');
  const enviadas = [];
  for (let i = 0; i < 12; i++) enviadas.push(await json(chamar('PUT', rota('a'), ana, `v${i}`)));

  const versoes = await json(chamar('GET', '/arquivos/versoes?caminho=a', ana));
  assert.deepStrictEqual(versoes.map((v) => v.versao), enviadas.slice(2).reverse().map((v) => v.versao));
  assert.strictEqual(salvos(tv), 10);
  assert.strictEqual((await chamar('GET', rota('a', `&versao=${enviadas[0].versao}`), ana)).status, 404);

  const log = t.mock.method(console, 'log', () => {});
  t.mock.method(tv.filesystem, 'deleteFile', () => { throw new Error('não apagou'); });
  assert.strictEqual((await chamar('PUT', rota('a'), ana, 'mais um')).status, 201);
  assert.strictEqual(log.mock.calls[0].arguments[0], 'não apagou');
});

test('arquivos: erros', async (t) => {
  const { chamar, usuario } = await subir(t, { TAMANHO_MAXIMO: 5 });
  const ana = await usuario('ana');
  const status = async (metodo, alvo, corpo, token = ana) => (await chamar(metodo, alvo, token, corpo)).status;
  assert.strictEqual(await status('GET', '/arquivos', undefined, 'x'), 401);
  assert.strictEqual(await status('DELETE', rota('a')), 405);
  assert.strictEqual(await status('PUT', '/arquivos/versoes?caminho=a', 'x'), 405);
  assert.strictEqual(await status('GET', '/arquivos/versoes'), 400);
  assert.strictEqual(await status('PUT', '/arquivos', 'x'), 400);
  assert.strictEqual(await status('PUT', rota('../a'), 'x'), 400);
  assert.strictEqual(await status('PUT', '/arquivos?caminho=a&caminho=b', 'x'), 400);
  assert.strictEqual(await status('PUT', rota('a', '&modificado=ontem'), 'x'), 400);
  assert.strictEqual(await status('PUT', rota('a'), ''), 400);
  assert.strictEqual(await status('PUT', rota('a'), 'grande'), 413);
});

test('caminhos aceitos e recusados', () => {
  assert.strictEqual(validar.caminho(CAMINHO), CAMINHO);
  for (const ruim of ['', '/a', 'a/', 'a//b', '.', 'a/../b', 'a\\b', 'C:/a', 'a\u0000', 'a'.repeat(513), undefined, ['a']]) {
    assert.throws(() => validar.caminho(ruim), { status: 400 }, String(ruim));
  }
});

test('arquivos continuam depois de reiniciar', async (t) => {
  const { tv, chamar, usuario } = await subir(t);
  const ana = await usuario('ana');
  await chamar('PUT', rota('a'), ana, 'x');
  const depois = criarApp(discoTv('usb'), { ...config, CHAVE_ADMIN: 'admin' });
  await new Promise((ok) => depois.listen(0, '127.0.0.1', ok));
  t.after(() => new Promise((ok) => { depois.closeAllConnections(); depois.close(ok); }));
  const resposta = await fetch(`http://127.0.0.1:${depois.address().port}${rota('a')}`, {
    headers: { Authorization: `Bearer ${ana}` }
  });
  assert.strictEqual(await resposta.text(), 'x');
  assert.strictEqual(salvos(tv), 1);
});

test('índice da 1.0.0 continua valendo e a tela mostra os arquivos', async (t) => {
  const antigo = { usuarios: { ana: 'h' }, saves: {} };
  assert.deepStrictEqual(records.agrupar(antigo), [{ nome: 'ana', registros: [] }]);

  const versao = { versao: '7-x', tamanho: 3 };
  const [ana] = records.agrupar({
    ...antigo,
    arquivos: { 'ana/Game Boy/Jogo/mgba/Jogo.sav': [versao], 'fantasma/a': [versao] }
  });
  assert.deepStrictEqual(ana.registros, [
    { usuario: 'ana', emulador: 'Game Boy', jogo: 'Jogo/mgba/Jogo.sav', data: 7, tamanho: 3 }
  ]);

  const { tv, chamar } = await subir(t);
  assert.ok(!tv.arquivos.has('usb/index.json'));
  assert.strictEqual((await chamar('POST', '/usuarios', 'admin', '{"nome":"bia"}')).status, 201);
  assert.deepStrictEqual(JSON.parse(tv.arquivos.get('usb/index.json')).arquivos, {});
});
