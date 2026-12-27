'use strict';

/* Ponto de entrada do serviço em segundo plano da TV. */
var config = require('./config');
var criarApp = require('./app');
var discoTv = require('./storage/tv-disk');

var servidor = null;
var iniciando = false;

function iniciar(discos) {
  iniciando = false;
  var pendrive = discos.filter(function (d) { return d.type === 'EXTERNAL' && d.state === 'MOUNTED'; })[0];
  if (!pendrive) return console.log('pendrive não encontrado');
  try {
    servidor = criarApp(discoTv(pendrive.label), config);
    servidor.listen(config.PORTA, '0.0.0.0');
  } catch (e) {
    servidor = null;
    console.log(e.message);
  }
}

module.exports.onStart = function () {
  if (servidor || iniciando) return;
  iniciando = true;
  tizen.filesystem.listStorages(iniciar, function (e) {
    iniciando = false;
    console.log(e.message);
  });
};
module.exports.onRequest = function () {};
module.exports.onExit = function () {
  if (servidor) servidor.close();
  servidor = null;
};
