'use strict';

/* Adaptador do pendrive usando a API de arquivos do Tizen. */
function discoTv(raiz) {
  function caminho(nome) { return raiz + '/' + nome; }
  function abrir(nome, modo) { return tizen.filesystem.openFile(caminho(nome), modo); }

  function escritor(nome) {
    var arquivo = abrir(nome, 'w');
    return {
      escrever: function (bloco) { arquivo.writeData(new Uint8Array(bloco)); },
      fechar: function () { arquivo.close(); }
    };
  }

  function leitor(nome) {
    var arquivo = abrir(nome, 'r');
    return {
      ler: function (maximo) { return Buffer.from(arquivo.readData(maximo)); },
      fechar: function () { arquivo.close(); }
    };
  }

  return {
    existe: function (nome) { return tizen.filesystem.pathExists(caminho(nome)); },
    ler: function (nome) {
      var arquivo = abrir(nome, 'r');
      try { return Buffer.from(arquivo.readData()); } finally { arquivo.close(); }
    },
    gravar: function (nome, conteudo) {
      var arquivo = escritor(nome);
      try { arquivo.escrever(conteudo); } finally { arquivo.fechar(); }
    },
    remover: function (nome) { tizen.filesystem.deleteFile(caminho(nome)); },
    escritor: escritor,
    leitor: leitor
  };
}

module.exports = discoTv;
