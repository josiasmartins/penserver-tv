'use strict';

/* Arquivos versionados no disco: envio em blocos, sem repetir conteúdo e com limite de versões. */
var erro = require('../errors');
var cripto = require('./crypto');

/* Juntar os pedaços da rede reduz o número de gravações no pendrive, que são lentas e bloqueiam o serviço. */
var BLOCO_ESCRITA = 262144;

function criarVersoes(indice, disco, maximo) {
  function arquivoDe(versao) { return 'save-' + versao + '.bin'; }

  /* Uma falha ao apagar não pode derrubar um envio que já foi registrado. */
  function descartar(antigas) {
    antigas.forEach(function (antiga) {
      try { disco.remover(arquivoDe(antiga.versao)); } catch (e) { console.log(e.message); }
    });
  }

  /* "mapa" é uma seção do índice e "id" a chave dentro dela. "extras" são campos gravados na versão. */
  function iniciarEnvio(mapa, id, extras) {
    var versao = Date.now() + '-' + cripto.aleatorio(4);
    var hash = cripto.novoHash();
    var escritor = disco.escritor(arquivoDe(versao));
    var tamanho = 0;
    var aberto = true;
    var pendentes = [];
    var acumulado = 0;

    function descarregar() {
      if (!acumulado) return;
      escritor.escrever(pendentes.length === 1 ? pendentes[0] : Buffer.concat(pendentes, acumulado));
      pendentes = [];
      acumulado = 0;
    }

    function fechar() {
      if (!aberto) return;
      aberto = false;
      escritor.fechar();
    }
    function cancelar() {
      fechar();
      disco.remover(arquivoDe(versao));
    }

    /* Conteúdo igual ao atual: fica a versão existente, só com os dados extras atualizados. */
    function repetida(atual) {
      cancelar();
      var mudou = Object.keys(extras).filter(function (campo) { return atual[campo] !== extras[campo]; });
      mudou.forEach(function (campo) { atual[campo] = extras[campo]; });
      if (mudou.length) indice.salvar();
      return atual;
    }

    var envio = {
      novo: false,
      escrever: function (bloco) {
        hash.update(bloco);
        tamanho += bloco.length;
        pendentes.push(bloco);
        acumulado += bloco.length;
        if (acumulado >= BLOCO_ESCRITA) descarregar();
      },
      cancelar: cancelar,
      concluir: function () {
        if (!tamanho) {
          cancelar();
          throw erro(400, 'arquivo vazio');
        }
        try {
          descarregar();
        } catch (e) {
          cancelar();
          throw e;
        }
        fechar();
        var sha256 = hash.digest('hex');
        var lista = mapa[id] || [];
        var atual = lista[lista.length - 1];
        if (atual && atual.sha256 === sha256) return repetida(atual);

        var nova = Object.assign({ versao: versao, tamanho: tamanho, sha256: sha256 }, extras);
        lista.push(nova);
        mapa[id] = lista;
        var antigas = lista.splice(0, Math.max(0, lista.length - maximo));
        indice.salvar();
        descartar(antigas);
        envio.novo = true;
        return nova;
      }
    };
    return envio;
  }

  /* Da mais nova para a mais antiga. */
  function listar(mapa, id) {
    return (mapa[id] || []).slice().reverse();
  }

  function atual(mapa, id) {
    var lista = mapa[id] || [];
    return lista[lista.length - 1];
  }

  /* Sem "versao", abre a mais nova. */
  function abrir(mapa, id, versao) {
    var achada = versao ? listar(mapa, id).filter(function (v) { return v.versao === versao; })[0] : atual(mapa, id);
    if (!achada) throw erro(404, 'versão não encontrada');
    return { tamanho: achada.tamanho, leitor: disco.leitor(arquivoDe(achada.versao)) };
  }

  return { iniciarEnvio: iniciarEnvio, listar: listar, atual: atual, abrir: abrir };
}

module.exports = criarVersoes;
