/* Desenha o menu e a página aberta. */
(function (root) {
  'use strict';
  var isNode = typeof module !== 'undefined';
  /* node:coverage ignore next 2 */  // caminho do navegador, testado em browser.test.js
  var records = isNode ? require('./records') : root.Saves.records;
  var ui = isNode ? require('./widgets') : root.Saves.widgets;
  var NOMES = ['Início', 'Saves', 'Armazenamento', 'Hardware', 'Monitor', 'Sobre'];
  var SEM = 'não disponível';

  function ou(valor, sufixo) { return valor == null ? SEM : valor + (sufixo || ''); }
  function bytes(valor) {
    if (valor == null) return SEM;
    return valor >= 1073741824 ? (valor / 1073741824).toFixed(1) + ' GB' : records.tamanho(valor);
  }
  function porcento(valor) { return Math.round(valor * 100) + '%'; }
  function data(valor) { return new Date(valor).toLocaleString('pt-BR'); }

  function inicio(doc, e) {
    var total = records.resumo(e.usuarios);
    var classe = 'botao' + (e.dentro ? ' foco' : '') + (e.ligado ? '' : ' desligado');
    return [
      ui.cartao(doc, 'Servidor', [
        ui.criar(doc, 'p', e.ligado ? 'Ligado' : 'Desligado', 'destaque' + (e.ligado ? '' : ' alerta')),
        ui.linha(doc, 'Endereço da API', ou(e.endereco)),
        ui.criar(doc, 'div', e.ligado ? 'Desligar servidor' : 'Ligar servidor', classe)
      ]),
      ui.cartao(doc, 'Resumo', [
        ui.linha(doc, 'Usuários', total.usuarios),
        ui.linha(doc, 'Versões gravadas', total.registros),
        ui.linha(doc, 'Espaço usado', bytes(total.bytes)),
        ui.linha(doc, 'Última gravação', total.ultimo ? data(total.ultimo) : 'nenhuma')
      ])
    ];
  }

  function saves(doc, e) {
    if (!e.usuarios.length) return [ui.criar(doc, 'p', 'Nenhum usuário', 'vazio')];
    /* Janela de usuários que sempre contém o selecionado. */
    var primeiroUsuario = Math.floor(e.usuario / records.POR_PAGINA) * records.POR_PAGINA;
    var lista = ui.juntar(ui.criar(doc, 'ul', '', 'usuarios'),
      e.usuarios.slice(primeiroUsuario, primeiroUsuario + records.POR_PAGINA).map(function (u, i) {
        var foco = e.dentro && primeiroUsuario + i === e.usuario;
        var marcado = primeiroUsuario + i === e.usuario ? 'ativo' : '';
        return ui.criar(doc, 'li', u.nome + ' (' + u.registros.length + ')', foco ? 'foco' : marcado);
      }));
    var itens = e.usuarios[e.usuario].registros;
    var primeiro = e.paginaSaves * records.POR_PAGINA;
    var corpo = ui.juntar(ui.criar(doc, 'tbody', ''),
      itens.slice(primeiro, primeiro + records.POR_PAGINA).map(function (r) {
        return ui.juntar(ui.criar(doc, 'tr', ''), [r.emulador, r.jogo, data(r.data), records.tamanho(r.tamanho)]
          .map(function (texto) { return ui.criar(doc, 'td', texto); }));
      }));
    var resumo = itens.length + ' registro(s) · página ' + (e.paginaSaves + 1) + ' de ' + records.paginas(itens.length);
    return [lista, ui.juntar(ui.criar(doc, 'div', '', 'registros'), [
      ui.criar(doc, 'p', resumo, 'resumo'), ui.juntar(ui.criar(doc, 'table', ''), [corpo])
    ])];
  }

  function armazenamento(doc, e) {
    var total = records.resumo(e.usuarios);
    var porUsuario = e.usuarios.map(function (u) {
      var usado = records.resumo([u]).bytes;
      return ui.juntar(ui.criar(doc, 'div', ''), [
        ui.linha(doc, u.nome, bytes(usado)), ui.barra(doc, total.bytes ? usado / total.bytes : 0)
      ]);
    });
    var unidades = e.unidades.map(function (u) {
      var usado = u.capacity - u.availableCapacity;
      return ui.juntar(ui.criar(doc, 'div', ''), [
        ui.linha(doc, u.type, bytes(u.availableCapacity) + ' livres de ' + bytes(u.capacity)),
        ui.barra(doc, usado / u.capacity)
      ]);
    });
    if (!unidades.length) unidades = [ui.criar(doc, 'p', 'A TV não informou a capacidade dos discos', 'vazio')];
    return [
      ui.cartao(doc, 'Discos informados pela TV', unidades),
      ui.cartao(doc, 'Usado pelo PenServer no pendrive: ' + bytes(total.bytes), porUsuario)
    ];
  }

  function hardware(doc, e) {
    var h = e.hardware;
    if (!h) return [ui.criar(doc, 'p', 'Lendo o hardware...', 'vazio')];
    function cartao(titulo, linhas) {
      return ui.cartao(doc, titulo, linhas.map(function (l) { return ui.linha(doc, l[0], l[1]); }));
    }
    return [
      cartao('TV', [['Modelo', ou(h.modelo)], ['Fabricante', ou(h.fabricante)],
        ['Firmware', ou(h.firmware)], ['Tizen', ou(h.tizen)]]),
      cartao('Processamento', [['Arquitetura', ou(h.arquitetura)], ['Núcleos', ou(h.nucleos)],
        ['Memória total', bytes(h.memoria)]]),
      cartao('Tela e rede', [['Resolução', ou(h.resolucao)], ['Conexão', ou(h.rede)], ['IP', ou(h.ip)],
        ['Sinal do Wi-Fi', ou(h.sinal == null ? null : porcento(h.sinal))]])
    ];
  }

  function monitor(doc, e) {
    var atual = e.amostra || { cpu: null, memoria: null };
    var ram = atual.memoria;
    var usada = ram ? ram.total - ram.livre : 0;
    return [
      ui.cartao(doc, 'Processador', [
        ui.criar(doc, 'p', atual.cpu === null ? SEM : porcento(atual.cpu), 'destaque'),
        ui.grafico(doc, e.historicoCpu)
      ]),
      ui.cartao(doc, 'Memória', [
        ui.criar(doc, 'p', ram ? porcento(usada / ram.total) : SEM, 'destaque'),
        ui.linha(doc, 'Em uso', ram ? bytes(usada) + ' de ' + bytes(ram.total) : SEM),
        ui.grafico(doc, e.historicoMemoria)
      ])
    ];
  }

  function sobre(doc, e) {
    return [
      ui.cartao(doc, 'PenServer TV', [
        ui.criar(doc, 'p', 'Servidor de saves na TV, gravando no pendrive, com cópias separadas por usuário.'),
        ui.linha(doc, 'Versão', ou(e.versao)),
        ui.linha(doc, 'Versões guardadas por arquivo', 10),
        ui.linha(doc, 'Tamanho máximo por envio', '128 MB')
      ]),
      ui.cartao(doc, 'Projeto', [
        ui.linha(doc, 'Código', 'github.com/josiasmartins/penserver-tv'),
        ui.linha(doc, 'Feito para', 'aurora-launcher'),
        ui.criar(doc, 'p', 'A API usa HTTP simples: use somente na rede de casa.')
      ])
    ];
  }

  var PAGINAS = [inicio, saves, armazenamento, hardware, monitor, sobre];

  function desenhar(doc, estado) {
    var menu = doc.getElementById('menu');
    var conteudo = doc.getElementById('conteudo');
    menu.textContent = '';
    conteudo.textContent = '';
    ui.juntar(menu, NOMES.map(function (nome, i) {
      var classe = i !== estado.aba ? '' : estado.dentro ? 'ativo' : 'foco';
      return ui.criar(doc, 'li', nome, classe);
    }));
    conteudo.className = 'pagina-' + estado.aba;
    ui.juntar(conteudo, PAGINAS[estado.aba](doc, estado));
  }

  var api = { NOMES: NOMES, desenhar: desenhar };
  /* node:coverage ignore next 2 */  // caminho do navegador, testado em browser.test.js
  if (isNode) module.exports = api;
  else (root.Saves = root.Saves || {}).pages = api;
}(this));
