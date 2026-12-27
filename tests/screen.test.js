'use strict';
const test = require('node:test');
const assert = require('node:assert');
const records = require('../tv/js/records');
const reader = require('../tv/js/reader');
const { start, TECLAS } = require('../tv/js/main');
const fakeDom = require('./fake-dom');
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

function abrir(indice = INDICE, launch = (c, id, ok) => ok()) {
  const tv = tvCom(indice);
  const estado = { saiu: false };
  tv.ApplicationControl = function () {};
  tv.application = {
    launchAppControl: launch,
    getCurrentApplication: () => ({ exit: () => { estado.saiu = true; } })
  };
  const doc = fakeDom();
  start(doc, { tizen: tv, webapis: { network: { getIp: () => '10.0.0.2' } } });
  const texto = (id) => doc.getElementById(id).textContent;
  const usuarios = () => doc.getElementById('usuarios').children.map((li) => li.textContent + li.className);
  const linhas = () => doc.getElementById('registros').children.length;
  return { tv, doc, estado, texto, usuarios, linhas };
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

test('tela: navegação, páginas, atualização e saída', () => {
  const app = abrir();
  assert.strictEqual(app.texto('endereco'), 'http://10.0.0.2:8099');
  assert.strictEqual(app.texto('estado'), 'Serviço iniciado');
  assert.deepStrictEqual(app.usuarios(), ['ana (12)foco', 'bia (0)']);
  assert.strictEqual(app.linhas(), 10);

  app.doc.apertar(TECLAS.DIREITA);
  app.doc.apertar(TECLAS.DIREITA);
  assert.strictEqual(app.linhas(), 2);
  assert.match(app.texto('resumo'), /página 2 de 2/);
  app.doc.apertar(TECLAS.ESQUERDA);
  assert.strictEqual(app.linhas(), 10);

  app.doc.apertar(TECLAS.BAIXO);
  app.doc.apertar(TECLAS.BAIXO);
  assert.deepStrictEqual(app.usuarios(), ['ana (12)', 'bia (0)foco']);
  assert.strictEqual(app.linhas(), 0);
  app.doc.apertar(TECLAS.CIMA);
  assert.strictEqual(app.linhas(), 10);

  app.tv.arquivos.set('usb/index.json', Buffer.from('{"usuarios":{"caio":"h"},"saves":{}}'));
  app.doc.apertar(TECLAS.OK);
  assert.deepStrictEqual(app.usuarios(), ['caio (0)foco']);
  app.doc.apertar(999);
  app.doc.apertar(TECLAS.VOLTAR);
  assert.strictEqual(app.estado.saiu, true);
});

test('tela: sem usuários e com erros', () => {
  const vazio = abrir(null);
  vazio.doc.apertar(TECLAS.BAIXO);
  assert.strictEqual(vazio.texto('resumo'), 'Nenhum usuário');

  const semServico = abrir(INDICE, (c, id, ok, falha) => falha(new Error('x')));
  assert.strictEqual(semServico.texto('estado'), 'Erro ao iniciar: x');
  const excecao = abrir(INDICE, () => { throw new Error('y'); });
  assert.strictEqual(excecao.texto('estado'), 'Erro: y');

  vazio.tv.filesystem.listStorages = (ok) => ok([]);
  vazio.doc.apertar(TECLAS.OK);
  assert.match(vazio.texto('erro'), /pendrive não encontrado/);
});

test('tela: a partir do Tizen 9 carrega o módulo wrt:service, com o modo antigo de reserva', () => {
  let classico = 0;
  const abrirCom = (userAgent) => {
    const tv = tvCom(INDICE);
    tv.ApplicationControl = function () {};
    tv.application = { launchAppControl: (c, id, ok) => { classico += 1; ok(); } };
    const doc = fakeDom();
    start(doc, { tizen: tv, navigator: { userAgent }, webapis: { network: { getIp: () => 'ip' } } });
    return doc.body.children;
  };

  assert.strictEqual(abrirCom('(SMART-TV; LINUX; Tizen 8.0)').length, 0);
  assert.strictEqual(classico, 1);

  const [script] = abrirCom('(SMART-TV; LINUX; Tizen 9.0)');
  assert.deepStrictEqual([script.tag, script.type, script.src], ['script', 'module', 'js/wrt-service.js']);
  assert.strictEqual(classico, 1);
  script.onerror();
  assert.strictEqual(classico, 2);
});

test('tela: sem endereço de rede, o serviço é iniciado mesmo assim', () => {
  const tv = tvCom(INDICE);
  tv.ApplicationControl = function () {};
  tv.application = { launchAppControl: (c, id, ok) => ok() };
  const doc = fakeDom();
  let erro;
  const mostrar = doc.getElementById('erro');
  Object.defineProperty(mostrar, 'textContent', { set: (v) => { erro = erro || v; }, get: () => erro });
  start(doc, { tizen: tv, webapis: { network: { getIp: () => { throw new Error('sem rede'); } } } });
  assert.strictEqual(erro, 'Erro ao ler o endereço: sem rede');
  assert.strictEqual(doc.getElementById('estado').textContent, 'Serviço iniciado');
});
