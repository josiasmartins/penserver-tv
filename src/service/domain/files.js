'use strict';

/* Arquivos por caminho (pastas de save, memory cards, savestates). */
var erro = require('../errors');
var validar = require('./validation');

function criarArquivos(indice, versoes) {
  /* "usuario/caminho" -> versões. Índices criados pela 1.0.0 ainda não têm esta seção. */
  var todos = indice.dados.arquivos = indice.dados.arquivos || {};

  function chave(usuario, caminho) { return usuario + '/' + validar.caminho(caminho); }

  /* Data de modificação no cliente, em milissegundos. */
  function data(modificado) {
    if (modificado === undefined) return Date.now();
    if (!/^\d{1,15}$/.test(modificado)) throw erro(400, 'modificado: use milissegundos');
    return Number(modificado);
  }

  return {
    /* A versão atual de cada arquivo do usuário. */
    listar: function (usuario) {
      var prefixo = usuario + '/';
      return Object.keys(todos)
        .filter(function (id) { return id.indexOf(prefixo) === 0; })
        .sort()
        .map(function (id) {
          return Object.assign({ caminho: id.slice(prefixo.length) }, versoes.listar(todos, id)[0]);
        });
    },
    historico: function (usuario, caminho) {
      return versoes.listar(todos, chave(usuario, caminho));
    },
    iniciarEnvio: function (usuario, caminho, modificado) {
      return versoes.iniciarEnvio(todos, chave(usuario, caminho), { modificado: data(modificado) });
    },
    abrir: function (usuario, caminho, versao) {
      return versoes.abrir(todos, chave(usuario, caminho), versao);
    }
  };
}

module.exports = criarArquivos;
