'use strict';

/* Monta a aplicação a partir de um disco (TV ou PC). */
var criarIndice = require('./storage/index-store');
var criarUsuarios = require('./domain/users');
var criarVersoes = require('./domain/versions');
var criarSaves = require('./domain/saves');
var criarArquivos = require('./domain/files');
var criarServidor = require('./http/server');

function criarApp(disco, config) {
  var indice = criarIndice(disco);
  var versoes = criarVersoes(indice, disco, config.VERSOES);
  return criarServidor({
    config: config,
    usuarios: criarUsuarios(indice),
    saves: criarSaves(indice, versoes),
    arquivos: criarArquivos(indice, versoes)
  });
}

module.exports = criarApp;
