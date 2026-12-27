'use strict';

/* Monta a aplicação a partir de um disco (TV ou PC). */
var criarIndice = require('./storage/index-store');
var criarUsuarios = require('./domain/users');
var criarSaves = require('./domain/saves');
var criarServidor = require('./http/server');

function criarApp(disco, config) {
  var indice = criarIndice(disco);
  return criarServidor({
    config: config,
    usuarios: criarUsuarios(indice),
    saves: criarSaves(indice, disco)
  });
}

module.exports = criarApp;
