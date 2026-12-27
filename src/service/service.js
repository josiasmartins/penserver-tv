'use strict';

/* Ponto de entrada do serviço em segundo plano da TV. */
var http = require('http');
var config = require('./config');
var criarApp = require('./app');
var discoTv = require('./storage/tv-disk');

var servidor = null;
var iniciando = false;
var falhou = false;

function escutar(novo) {
  servidor = novo;
  servidor.on('error', function (e) { console.log(e.message); });
  servidor.listen(config.PORTA, '0.0.0.0');
}

/* Sem pendrive ou sem acesso a ele, responde o motivo em vez de ficar mudo. */
function avisar(motivo) {
  iniciando = false;
  falhou = true;
  console.log(motivo);
  escutar(http.createServer(function (req, res) {
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ erro: motivo }));
  }));
}

function iniciar(discos) {
  var pendrive = discos.filter(function (d) { return d.type === 'EXTERNAL' && d.state === 'MOUNTED'; })[0];
  if (!pendrive) return avisar('pendrive não encontrado');
  try {
    escutar(criarApp(discoTv(pendrive.label), config));
    iniciando = false;
  } catch (e) {
    avisar(e.message);
  }
}

function parar() {
  if (servidor) servidor.close();
  servidor = null;
  falhou = false;
}

module.exports.onStart = function () {
  if (iniciando || (servidor && !falhou)) return;
  parar();
  iniciando = true;
  try {
    tizen.filesystem.listStorages(iniciar, function (e) { avisar(e.message); });
  } catch (e) {
    avisar(e.message);
  }
};
module.exports.onRequest = function () {};
module.exports.onExit = parar;
