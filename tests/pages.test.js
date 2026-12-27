'use strict';
const test = require('node:test');
const assert = require('node:assert');
const info = require('../tv/js/info');
const { start, TECLAS } = require('../tv/js/main');
const fakeDom = require('./fake-dom');
const { novaTv } = require('./helpers');

const { textoDe, fakeServidor } = fakeDom;

/* TV que informa (ou não) o hardware, conforme "valores". */
function sistema(valores) {
  return {
    getPropertyValue: (id, ok, falha) => (id in valores ? ok(valores[id]) : falha(new Error(id))),
    getTotalMemory: () => 2 * 1073741824,
    getAvailableMemory: () => 1073741824,
    getCapability: (nome) => (/version/.test(nome) ? '10.0' : 'armv7')
  };
}

const VALORES = {
  BUILD: { model: 'generico', manufacturer: 'Samsung', buildVersion: 'b1' },
  DISPLAY: { resolutionWidth: 1920, resolutionHeight: 1080 },
  NETWORK: { networkType: 'WIFI' },
  WIFI_NETWORK: { ipAddress: '10.0.0.2', signalStrength: 0.8 },
  ETHERNET_NETWORK: {},
  STORAGE: { units: [{ type: 'INTERNAL', capacity: 8 * 1073741824, availableCapacity: 2 * 1073741824 }, { capacity: 0 }] },
  CPU: { load: 0.25 }
};

function abrir(systeminfo, extra = {}) {
  const tv = novaTv();
  tv.arquivos.set('usb/index.json',
    Buffer.from('{"usuarios":{"ana":"h","bia":"h"},"saves":{"ana/a/b":[{"versao":"5000-x","tamanho":2048}]}}'));
  tv.systeminfo = systeminfo;
  global.tizen = tv;
  tv.ApplicationControl = function () {};
  tv.application = { launchAppControl: (c, id, ok) => ok(), getAppInfo: () => ({ version: '1.2.0' }) };
  const relogios = new Map();
  const doc = fakeDom();
  start(doc, {
    tizen: tv, fetch: fakeServidor().fetch, webapis: { network: { getIp: () => 'ip' } },
    setInterval: (funcao) => { relogios.set(funcao, funcao); return funcao; },
    clearInterval: (id) => relogios.delete(id),
    ...extra
  });
  const irPara = (aba) => { for (let i = 0; i < aba; i++) doc.apertar(TECLAS.BAIXO); };
  return { doc, relogios, irPara, conteudo: () => textoDe(doc.getElementById('conteudo')) };
}

test('páginas: armazenamento mostra os discos e o uso por usuário', () => {
  const app = abrir(sistema(VALORES));
  app.irPara(2);
  assert.match(app.conteudo(), /INTERNAL \| 2\.0 GB livres de 8\.0 GB/);
  assert.match(app.conteudo(), /Usado pelo PenServer no pendrive: 2\.0 KB \| ana \| 2\.0 KB/);

  const semDados = abrir(sistema({}));
  semDados.irPara(2);
  assert.match(semDados.conteudo(), /não informou a capacidade/);
});

test('páginas: hardware completo e sem dados', () => {
  const app = abrir(sistema(VALORES), {
    navigator: { userAgent: '', hardwareConcurrency: 4 },
    webapis: { network: { getIp: () => 'ip' }, productinfo: { getRealModel: () => 'QN43', getFirmware: () => 'T-1' } }
  });
  app.irPara(3);
  for (const trecho of ['QN43', 'T-1', '10.0', 'armv7', '4', '2.0 GB', '1920 × 1080', 'WIFI', '10.0.0.2', '80%']) {
    assert.ok(app.conteudo().includes(trecho), trecho);
  }

  const semDados = abrir(undefined);
  semDados.irPara(3);
  assert.match(semDados.conteudo(), /Modelo \| não disponível/);
  assert.match(semDados.conteudo(), /Memória total \| não disponível/);
  assert.match(semDados.conteudo(), /Sinal do Wi-Fi \| não disponível/);
});

test('páginas: hardware avisa enquanto a TV não responde', () => {
  const app = abrir({ ...sistema(VALORES), getPropertyValue: () => {} });
  app.irPara(3);
  assert.match(app.conteudo(), /Lendo o hardware/);
});

test('páginas: monitor mede só enquanto está aberto', () => {
  const app = abrir(sistema(VALORES));
  app.irPara(4);
  assert.match(app.conteudo(), /Processador \| 25%/);
  assert.match(app.conteudo(), /Memória \| 50% \| Em uso \| 1\.0 GB de 2\.0 GB/);
  assert.strictEqual(app.relogios.size, 1);
  const [medir] = app.relogios.values();
  for (let i = 0; i < 40; i++) medir();
  const grafico = app.doc.getElementById('conteudo').children[0].children[2];
  assert.strictEqual(grafico.children.length, 30);
  assert.strictEqual(grafico.children[0].style.height, '25%');

  app.doc.apertar(TECLAS.BAIXO);
  assert.strictEqual(app.relogios.size, 0);
  medir();
  assert.match(app.conteudo(), /Versão \| 1\.2\.0/);
});

test('páginas: monitor sem dados da TV', () => {
  const app = abrir(undefined);
  app.irPara(4);
  assert.match(app.conteudo(), /Processador \| não disponível/);
  assert.match(app.conteudo(), /Em uso \| não disponível/);
});

test('informações: valores vazios contam como ausentes', () => {
  let amostra;
  info.uso({ tizen: { systeminfo: { getPropertyValue: (id, ok) => ok({}), getTotalMemory: () => '' } } },
    (a) => { amostra = a; });
  assert.deepStrictEqual(amostra, { cpu: null, memoria: null });
});

test('páginas: monitor antes da primeira medida e armazenamento vazio', () => {
  const lenta = abrir({ ...sistema(VALORES), getPropertyValue: () => {} });
  lenta.irPara(4);
  assert.match(lenta.conteudo(), /Processador \| não disponível/);

  const app = abrir(sistema(VALORES));
  global.tizen.arquivos.set('usb/index.json', Buffer.from('{"usuarios":{"ana":"h"},"saves":{}}'));
  app.irPara(2);
  app.doc.apertar(TECLAS.OK);
  assert.match(app.conteudo(), /pendrive: 0 B \| ana \| 0 B/);
});

test('páginas: navegar no menu não relê o pendrive a cada passo', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 100000 });
  const app = abrir(sistema(VALORES));
  const abrirArquivo = t.mock.method(global.tizen.filesystem, 'openFile');
  app.irPara(2);
  assert.strictEqual(abrirArquivo.mock.callCount(), 0);
  t.mock.timers.tick(6000);
  app.doc.apertar(TECLAS.CIMA);
  assert.strictEqual(abrirArquivo.mock.callCount(), 1);
});
