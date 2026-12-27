/* Peças visuais reutilizadas pelas páginas. */
(function (root) {
  'use strict';

  function criar(doc, tag, texto, classe) {
    var elemento = doc.createElement(tag);
    elemento.textContent = texto;
    elemento.className = classe || '';
    return elemento;
  }

  function juntar(pai, filhos) {
    filhos.forEach(function (filho) { pai.appendChild(filho); });
    return pai;
  }

  function cartao(doc, titulo, filhos) {
    var caixa = criar(doc, 'section', '', 'cartao');
    return juntar(caixa, [criar(doc, 'h2', titulo)].concat(filhos));
  }

  function linha(doc, rotulo, valor) {
    return juntar(criar(doc, 'div', '', 'linha'), [criar(doc, 'span', rotulo), criar(doc, 'b', valor)]);
  }

  function barra(doc, fracao) {
    var fundo = criar(doc, 'div', '', 'barra');
    var cheio = criar(doc, 'i', '');
    cheio.style.width = Math.round(Math.max(0, Math.min(fracao, 1)) * 100) + '%';
    return juntar(fundo, [cheio]);
  }

  /* Colunas de 0 a 1, da amostra mais antiga para a mais nova. */
  function grafico(doc, amostras) {
    return juntar(criar(doc, 'div', '', 'grafico'), amostras.map(function (valor) {
      var coluna = criar(doc, 'i', '');
      coluna.style.height = Math.max(2, Math.round(valor * 100)) + '%';
      return coluna;
    }));
  }

  var api = { criar: criar, juntar: juntar, cartao: cartao, linha: linha, barra: barra, grafico: grafico };
  /* node:coverage ignore next 2 */  // caminho do navegador, testado em browser.test.js
  if (typeof module !== 'undefined') module.exports = api;
  else (root.Saves = root.Saves || {}).widgets = api;
}(this));
