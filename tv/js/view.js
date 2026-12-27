/* Desenha a lista de usuários e a página de registros. */
(function (root) {
  'use strict';
  /* node:coverage ignore next 1 */  // caminho do navegador, testado em browser.test.js
  var records = typeof module !== 'undefined' ? require('./records') : root.Saves.records;

  function criar(doc, tag, texto, classe) {
    var elemento = doc.createElement(tag);
    elemento.textContent = texto;
    elemento.className = classe || '';
    return elemento;
  }

  function desenhar(doc, estado) {
    var lista = doc.getElementById('usuarios');
    var tabela = doc.getElementById('registros');
    lista.textContent = '';
    tabela.textContent = '';

    /* Mostra uma janela de usuários que sempre contém o selecionado. */
    var inicio = Math.floor(estado.usuario / records.POR_PAGINA) * records.POR_PAGINA;
    estado.usuarios.slice(inicio, inicio + records.POR_PAGINA).forEach(function (u, i) {
      var classe = inicio + i === estado.usuario ? 'foco' : '';
      lista.appendChild(criar(doc, 'li', u.nome + ' (' + u.registros.length + ')', classe));
    });

    var atual = estado.usuarios[estado.usuario];
    var itens = atual ? atual.registros : [];
    var primeiro = estado.pagina * records.POR_PAGINA;
    itens.slice(primeiro, primeiro + records.POR_PAGINA).forEach(function (r) {
      var linha = criar(doc, 'tr', '');
      [r.emulador, r.jogo, new Date(r.data).toLocaleString('pt-BR'), records.tamanho(r.tamanho)]
        .forEach(function (texto) { linha.appendChild(criar(doc, 'td', texto)); });
      tabela.appendChild(linha);
    });

    var resumo = 'Nenhum usuário';
    if (atual) {
      resumo = itens.length + ' registro(s) · página ' + (estado.pagina + 1) + ' de ' + records.paginas(itens.length);
    }
    doc.getElementById('resumo').textContent = resumo;
  }

  var api = { desenhar: desenhar };
  /* node:coverage ignore next 2 */  // caminho do navegador, testado em browser.test.js
  if (typeof module !== 'undefined') module.exports = api;
  else (root.Saves = root.Saves || {}).view = api;
}(this));
