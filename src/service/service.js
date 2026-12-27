'use strict';

/* Ponto de entrada do serviço em segundo plano da TV. */
var http = require('http');
var config = require('./config');
var criarApp = require('./app');
var discoTv = require('./storage/tv-disk');
var ehLocal = require('./http/local');

var servidor = null;
var app = null;
var motivo = null;
var esperando = [];
var ligado = true;

/* Procura o pendrive e monta a aplicação; quem chega durante a busca aguarda a mesma resposta. */
function procurar(depois) {
  if (esperando.push(depois) > 1) return;
  try {
    tizen.filesystem.listStorages(montar, falhar);
  } catch (e) {
    falhar(e);
  }
}

function montar(discos) {
  var pendrive = discos.filter(function (d) { return d.type === 'EXTERNAL' && d.state === 'MOUNTED'; })[0];
  if (!pendrive) return concluir('pendrive não encontrado');
  try {
    app = criarApp(discoTv(pendrive.label), config);
    concluir(null);
  } catch (e) {
    falhar(e);
  }
}

function falhar(e) { concluir(e.message); }

function concluir(falha) {
  motivo = falha;
  if (falha) console.log(falha);
  esperando.splice(0).forEach(function (depois) { depois(); });
}

function responder(res, status, corpo, cabecalhos) {
  var todos = { 'Content-Type': 'application/json; charset=utf-8' };
  for (var nome in cabecalhos) todos[nome] = cabecalhos[nome];
  res.writeHead(status, todos);
  res.end(JSON.stringify(corpo));
}

/* Estado da API (leitura livre); ligar e desligar só o app na própria TV (endereço local). */
function controlar(req, res) {
  var rota = /^\/servidor(?:\/(ligar|desligar))?$/.exec(req.url);
  if (!rota) return false;
  if (rota[1]) {
    if (req.method !== 'POST') return false;
    var origem = req.socket.remoteAddress;
    if (!ehLocal(origem, req.socket.localAddress)) {
      responder(res, 403, { erro: 'só o app na TV liga e desliga (pedido de ' + origem + ')' },
        { 'Access-Control-Allow-Origin': '*' });
      return true;
    }
    ligado = rota[1] === 'ligar';
  }
  responder(res, 200, { ligado: ligado }, { 'Access-Control-Allow-Origin': '*' });
  return true;
}

/* Sem pendrive ou sem acesso a ele, procura de novo a cada pedido e responde o motivo. */
function atender(req, res) {
  if (controlar(req, res)) return;
  if (!ligado) return responder(res, 503, { erro: 'servidor desligado' });
  if (app) return app.emit('request', req, res);
  procurar(function () {
    if (app) return app.emit('request', req, res);
    responder(res, 503, { erro: motivo });
  });
}

function escutar() {
  servidor = http.createServer(atender);
  servidor.on('error', function (e) {
    console.log(e.message);
    servidor = null;
  });
  servidor.listen(config.PORTA, '0.0.0.0');
}

function parar() {
  if (servidor) servidor.close();
  servidor = null;
  app = null;
  esperando = [];
  ligado = true;
}

module.exports.onStart = function () {
  if (!servidor) escutar();
  if (!app) procurar(function () {});
};
module.exports.onRequest = function () {};
module.exports.onExit = parar;
