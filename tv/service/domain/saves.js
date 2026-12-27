'use strict';

var erro = require('../errors');
var cripto = require('./crypto');
var validar = require('./validation');

function criarSaves(indice, disco) {
  var todos = indice.dados.saves;   /* "usuario/emulador/jogo" -> versões */

  function chave(usuario, emulador, jogo) {
    return usuario + '/' + validar.slug(emulador, 'emulador') + '/' + validar.slug(jogo, 'jogo');
  }
  function arquivoDe(versao) { return 'save-' + versao + '.bin'; }

  function listar(usuario, emulador, jogo) {
    return (todos[chave(usuario, emulador, jogo)] || []).slice().reverse();
  }

  /* Recebe o save em blocos, sem manter o arquivo inteiro na memória. */
  function iniciarEnvio(usuario, emulador, jogo) {
    var id = chave(usuario, emulador, jogo);
    var versao = Date.now() + '-' + cripto.aleatorio(4);
    var hash = cripto.novoHash();
    var escritor = disco.escritor(arquivoDe(versao));
    var tamanho = 0;
    var aberto = true;

    function fechar() {
      if (!aberto) return;
      aberto = false;
      escritor.fechar();
    }
    function cancelar() {
      fechar();
      disco.remover(arquivoDe(versao));
    }

    return {
      escrever: function (bloco) {
        escritor.escrever(bloco);
        hash.update(bloco);
        tamanho += bloco.length;
      },
      cancelar: cancelar,
      concluir: function () {
        if (!tamanho) {
          cancelar();
          throw erro(400, 'arquivo vazio');
        }
        fechar();
        var save = { versao: versao, tamanho: tamanho, sha256: hash.digest('hex') };
        (todos[id] = todos[id] || []).push(save);
        indice.salvar();
        return save;
      }
    };
  }

  function abrir(usuario, emulador, jogo, versao) {
    var achado = listar(usuario, emulador, jogo).filter(function (s) { return s.versao === versao; })[0];
    if (!achado) throw erro(404, 'versão não encontrada');
    return { tamanho: achado.tamanho, leitor: disco.leitor(arquivoDe(achado.versao)) };
  }

  return { listar: listar, iniciarEnvio: iniciarEnvio, abrir: abrir };
}

module.exports = criarSaves;
