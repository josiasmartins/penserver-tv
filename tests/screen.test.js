'use strict';
const test = require('node:test');
const assert = require('node:assert');
const records = require('../tv/js/records');
const reader = require('../tv/js/reader');
const { start, TECLAS } = require('../tv/js/main');
const fakeDom = require('./fake-dom');
const { fakeServidor, textoDe } = fakeDom;
const { novaTv } = require('./helpers');

const save = (i) => ({ versao: `${1000 + i}-x`, tamanho: 100 });
const INDICE = {
  usuarios: { bia: 'hash-b', ana: 'hash-a' },
  saves: { 'ana/mgba/jogo': Array.from({ length: 12 }, (_, i) => save(i)), 'fantasma/a/b': [save(1)] }
};

function tvCom(indice) {
  const tv = novaTv();
  if (indice) tv.arquivos.set('usb/index.json', Buffer.from(JSON.stringify(indice)));
  return tv;
}

function abrir(indice = INDICE, launch = (c, id, ok) => ok(), extra = {}) {
  const tv = tvCom(indice);
  const estado = { saiu: false };
  tv.ApplicationControl = function () {};
  tv.application = {
    launchAppControl: launch,
    getCurrentApplication: () => ({ exit: () => { estado.saiu = true; } })
  };
  const doc = fakeDom();
  const servidor = fakeServidor();
  const env = { tizen: tv, fetch: servidor.fetch, webapis: { network: { getIp: () => '10.0.0.2' } }, ...extra };
  start(doc, env);
  const texto = (id) => textoDe(doc.getElementById(id));
  const conteudo = () => texto('conteudo');
  const achar = (e, filtro) => [e, ...e.children.flatMap((f) => achar(f, filtro))].filter(filtro);
  const porTag = (tag) => achar(doc.getElementById('conteudo'), (e) => e.tag === tag);
  const usuarios = () => porTag('li').map((li) => li.textContent + li.className);
  const botao = () => achar(doc.getElementById('conteudo'), (e) => /^botao/.test(e.className))[0];
  const menu = () => doc.getElementById('menu').children.map((li) => li.className);
  const apertar = (...teclas) => teclas.forEach((t) => doc.apertar(TECLAS[t] || t));
  return { tv, doc, env, servidor, estado, texto, conteudo, porTag, usuarios, botao, menu, apertar };
}

test('agrupa por usuário, ordena por data e não expõe o hash', () => {
  const grupos = records.agrupar(INDICE);
  assert.deepStrictEqual(grupos.map((g) => g.nome), ['ana', 'bia']);
  assert.strictEqual(grupos[0].registros[0].data, 1011);
  assert.ok(!JSON.stringify(grupos).includes('hash'));
});

test('formata tamanhos e calcula páginas', () => {
  assert.strictEqual(records.tamanho(10), '10 B');
  assert.strictEqual(records.tamanho(2048), '2.0 KB');
  assert.strictEqual(records.tamanho(3 * 1048576), '3.0 MB');
  assert.strictEqual(records.paginas(0), 1);
  assert.strictEqual(records.paginas(11), 2);
});

test('leitura: vazio, cópia, corrompido, sem pendrive e erro da TV', () => {
  const ler = (tv) => {
    let resultado;
    reader.ler(tv.filesystem, (i) => { resultado = i; }, (e) => { resultado = e.message; });
    return resultado;
  };
  const tv = tvCom();
  assert.deepStrictEqual(ler(tv), { usuarios: {}, saves: {} });
  tv.arquivos.set('usb/index.json', Buffer.from('{'));
  tv.arquivos.set('usb/index.bak', Buffer.from('{"usuarios":{},"saves":{"a":[]}}'));
  assert.deepStrictEqual(ler(tv).saves, { a: [] });
  tv.arquivos.set('usb/index.bak', Buffer.from('{'));
  assert.strictEqual(ler(tv), 'índice corrompido');
  assert.strictEqual(tv.abertos.size, 0);
  tv.filesystem.listStorages = (ok) => ok([]);
  assert.strictEqual(ler(tv), 'pendrive não encontrado');
  tv.filesystem.listStorages = (ok, falha) => falha(new Error('falha'));
  assert.strictEqual(ler(tv), 'falha');
});

const assentar = () => new Promise((ok) => setImmediate(ok));

test('tela: menu troca de página, entra, volta e sai', () => {
  const app = abrir();
  assert.strictEqual(app.texto('endereco'), 'http://10.0.0.2:8099');
  assert.strictEqual(app.texto('estado'), 'Serviço iniciado');
  assert.deepStrictEqual(app.menu(), ['foco', '', '', '', '', '']);
  assert.match(app.conteudo(), /Usuários \| 2 \| Versões gravadas \| 12 \| Espaço usado \| 1\.2 KB/);

  app.apertar('CIMA', 'BAIXO');
  assert.deepStrictEqual(app.menu(), ['', 'foco', '', '', '', '']);
  app.apertar('DIREITA');
  assert.deepStrictEqual(app.menu()[1], 'ativo');
  app.apertar('VOLTAR', 999, 'VOLTAR');
  assert.strictEqual(app.estado.saiu, true);
});

test('tela: saves com usuários, páginas e atualização', () => {
  const app = abrir();
  app.apertar('BAIXO', 'OK');
  assert.deepStrictEqual(app.usuarios(), ['ana (12)foco', 'bia (0)']);
  assert.strictEqual(app.porTag('tr').length, 10);
  app.apertar('DIREITA', 'DIREITA');
  assert.strictEqual(app.porTag('tr').length, 2);
  assert.match(app.conteudo(), /página 2 de 2/);
  app.apertar('ESQUERDA');
  assert.strictEqual(app.porTag('tr').length, 10);
  app.apertar('BAIXO', 'BAIXO');
  assert.deepStrictEqual(app.usuarios(), ['ana (12)', 'bia (0)foco']);
  assert.strictEqual(app.porTag('tr').length, 0);
  app.apertar('CIMA');
  assert.strictEqual(app.porTag('tr').length, 10);
  app.apertar('ESQUERDA');
  assert.deepStrictEqual(app.usuarios(), ['ana (12)ativo', 'bia (0)']);

  app.apertar('DIREITA');
  app.tv.arquivos.set('usb/index.json', Buffer.from('{"usuarios":{"caio":"h"},"saves":{}}'));
  app.apertar('OK', 999);
  assert.deepStrictEqual(app.usuarios(), ['caio (0)foco']);
  app.tv.arquivos.set('usb/index.json', Buffer.from('{"usuarios":{},"saves":{}}'));
  app.apertar('OK', 'BAIXO', 'DIREITA');
  assert.match(app.conteudo(), /Nenhum usuário/);
});

test('tela: sem usuários e com erros', () => {
  const vazio = abrir(null);
  assert.match(vazio.conteudo(), /nenhuma/);
  vazio.apertar('BAIXO', 'DIREITA');
  assert.strictEqual(vazio.menu()[1], 'foco');
  assert.match(vazio.conteudo(), /Nenhum usuário/);

  const semServico = abrir(INDICE, (c, id, ok, falha) => falha(new Error('x')));
  assert.strictEqual(semServico.texto('estado'), 'Erro ao iniciar: x');
  const excecao = abrir(INDICE, () => { throw new Error('y'); });
  assert.strictEqual(excecao.texto('estado'), 'Erro: y');

  vazio.tv.filesystem.listStorages = (ok) => ok([]);
  vazio.apertar('OK');
  assert.match(vazio.texto('erro'), /pendrive não encontrado/);
});

test('tela: a partir do Tizen 9 carrega o módulo wrt:service, com o modo antigo de reserva', () => {
  let classico = 0;
  const abrirCom = (userAgent) => abrir(INDICE, (c, id, ok) => { classico += 1; ok(); }, { navigator: { userAgent } })
    .doc.body.children;

  assert.strictEqual(abrirCom('(SMART-TV; LINUX; Tizen 8.0)').length, 0);
  assert.strictEqual(classico, 1);

  const [script] = abrirCom('(SMART-TV; LINUX; Tizen 9.0)');
  assert.deepStrictEqual([script.tag, script.type, script.src], ['script', 'module', 'js/wrt-service.js']);
  assert.strictEqual(classico, 1);
  script.onerror();
  assert.strictEqual(classico, 2);
});

test('tela: sem endereço de rede, o serviço é iniciado mesmo assim', () => {
  const app = abrir(INDICE, undefined, { webapis: { network: { getIp: () => { throw new Error('sem rede'); } } } });
  assert.strictEqual(app.texto('estado'), 'Serviço iniciado');
  assert.match(app.conteudo(), /Endereço da API \| não disponível/);
});

test('tela: serviço antigo na memória é avisado, sem marcar como desligado', async () => {
  const fetch = () => Promise.resolve({ json: () => Promise.resolve({ erro: 'token inválido' }) });
  const app = abrir(INDICE, undefined, { fetch });
  await assentar();
  assert.match(app.texto('erro'), /O servidor recusou: token inválido/);
  assert.strictEqual(app.botao().textContent, 'Desligar servidor');
});

test('tela: o botão desliga e liga o servidor', async () => {
  const esperas = [];
  const servidor = fakeServidor();
  servidor.falhas = 1;
  const app = abrir(INDICE, undefined, { fetch: servidor.fetch, setTimeout: (funcao) => esperas.push(funcao) });
  const estado = () => [app.botao().textContent, app.botao().className, app.texto('estado')];

  await assentar();
  assert.strictEqual(esperas.length, 1);
  esperas.pop()();
  await assentar();
  assert.deepStrictEqual(estado(), ['Desligar servidor', 'botao', 'Servidor ligado']);

  app.apertar('OK', 'BAIXO', 'OK');
  await assentar();
  assert.deepStrictEqual(estado(), ['Ligar servidor', 'botao foco desligado', 'Servidor desligado']);
  assert.match(app.conteudo(), /Desligado/);
  app.apertar('OK');
  await assentar();
  assert.deepStrictEqual(estado(), ['Desligar servidor', 'botao foco', 'Servidor ligado']);
  assert.deepStrictEqual(servidor.pedidos.slice(-2), ['POST /servidor/desligar', 'POST /servidor/ligar']);

  servidor.falhas = 1;
  app.apertar('OK');
  await assentar();
  assert.strictEqual(app.texto('erro'), 'Erro ao falar com o servidor: fora do ar');
  app.apertar('ESQUERDA');
  assert.strictEqual(app.botao().className, 'botao');
});
