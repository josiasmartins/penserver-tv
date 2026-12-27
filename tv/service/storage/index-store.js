'use strict';

/* Índice em memória (leitura O(1)), gravado no disco a cada alteração.
   A cópia index.bak cobre uma gravação interrompida. */
var ARQUIVOS = ['index.json', 'index.bak'];

function vazio() { return { usuarios: {}, saves: {} }; }

function ler(disco) {
  var existe = false;
  for (var i = 0; i < ARQUIVOS.length; i++) {
    if (!disco.existe(ARQUIVOS[i])) continue;
    existe = true;
    try {
      return JSON.parse(disco.ler(ARQUIVOS[i]).toString('utf8'));
    } catch (e) { /* tenta a próxima cópia */ }
  }
  /* Nunca substitui um índice ilegível por um vazio. */
  if (existe) throw new Error('índice corrompido');
  return vazio();
}

function criarIndice(disco) {
  var dados = ler(disco);
  return {
    dados: dados,
    salvar: function () {
      var conteudo = Buffer.from(JSON.stringify(dados));
      ARQUIVOS.forEach(function (nome) { disco.gravar(nome, conteudo); });
    }
  };
}

module.exports = criarIndice;
