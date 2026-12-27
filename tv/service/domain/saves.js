'use strict';

/* Um save por emulador e jogo. */
var validar = require('./validation');

function criarSaves(indice, versoes) {
  var todos = indice.dados.saves;   /* "usuario/emulador/jogo" -> versões */

  function chave(usuario, emulador, jogo) {
    return usuario + '/' + validar.slug(emulador, 'emulador') + '/' + validar.slug(jogo, 'jogo');
  }

  return {
    listar: function (usuario, emulador, jogo) {
      return versoes.listar(todos, chave(usuario, emulador, jogo));
    },
    iniciarEnvio: function (usuario, emulador, jogo) {
      return versoes.iniciarEnvio(todos, chave(usuario, emulador, jogo), {});
    },
    abrir: function (usuario, emulador, jogo, versao) {
      return versoes.abrir(todos, chave(usuario, emulador, jogo), versao);
    }
  };
}

module.exports = criarSaves;
