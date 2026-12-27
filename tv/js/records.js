/* Transforma o índice em uma lista para a tela (sem DOM e sem Tizen). */
(function (root) {
  'use strict';
  var POR_PAGINA = 10;

  function registro(chave, save) {
    var partes = chave.split('/');
    return {
      usuario: partes[0], emulador: partes[1], jogo: partes[2],
      data: Number(save.versao.split('-')[0]), tamanho: save.tamanho
    };
  }

  /* Chave "usuario/console/resto/do/caminho": o console vai na primeira coluna. */
  function registroDeArquivo(chave, versao) {
    var item = registro(chave, versao);
    var partes = chave.split('/');
    item.jogo = partes.slice(2).join('/');
    return item;
  }

  /* Só os nomes e os saves: o hash dos tokens nunca vai para a tela. */
  function agrupar(indice) {
    var porUsuario = Object.create(null);
    Object.keys(indice.usuarios).forEach(function (nome) { porUsuario[nome] = []; });
    function juntar(mapa, converter) {
      Object.keys(mapa).forEach(function (chave) {
        mapa[chave].forEach(function (versao) {
          var item = converter(chave, versao);
          if (porUsuario[item.usuario]) porUsuario[item.usuario].push(item);
        });
      });
    }
    juntar(indice.saves, registro);
    juntar(indice.arquivos || {}, registroDeArquivo);
    return Object.keys(porUsuario).sort().map(function (nome) {
      return { nome: nome, registros: porUsuario[nome].sort(function (a, b) { return b.data - a.data; }) };
    });
  }

  function paginas(total) { return Math.max(1, Math.ceil(total / POR_PAGINA)); }

  function tamanho(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
  }

  var api = { POR_PAGINA: POR_PAGINA, agrupar: agrupar, paginas: paginas, tamanho: tamanho };
  /* node:coverage ignore next 2 */  // caminho do navegador, testado em browser.test.js
  if (typeof module !== 'undefined') module.exports = api;
  else (root.Saves = root.Saves || {}).records = api;
}(this));
