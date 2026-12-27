/* Tela do app: inicia o serviço e permite consultar os dados.
   Cima/baixo: usuário. Esquerda/direita: página. OK: atualizar. Voltar: sair. */
(function (root) {
  'use strict';
  var isNode = typeof module !== 'undefined';
  /* node:coverage ignore next 3 */  // caminho do navegador, testado em browser.test.js
  var records = isNode ? require('./records') : root.Saves.records;
  var reader = isNode ? require('./reader') : root.Saves.reader;
  var view = isNode ? require('./view') : root.Saves.view;
  var TECLAS = { OK: 13, ESQUERDA: 37, CIMA: 38, DIREITA: 39, BAIXO: 40, VOLTAR: 10009 };

  function limitar(valor, maximo) { return Math.max(0, Math.min(valor, maximo)); }

  function start(doc, env) {
    var estado = { usuarios: [], usuario: 0, pagina: 0 };

    function mostrar(id, texto) { doc.getElementById(id).textContent = texto; }

    function atualizar() {
      reader.ler(env.tizen.filesystem, function (indice) {
        estado.usuarios = records.agrupar(indice);
        estado.usuario = limitar(estado.usuario, estado.usuarios.length - 1);
        estado.pagina = 0;
        mostrar('erro', '');
        view.desenhar(doc, estado);
      }, function (e) { mostrar('erro', 'Erro ao ler os dados: ' + e.message); });
    }

    function mover(passoUsuario, passoPagina) {
      var usuario = limitar(estado.usuario + passoUsuario, estado.usuarios.length - 1);
      if (usuario !== estado.usuario) estado.pagina = 0;
      estado.usuario = usuario;
      var atual = estado.usuarios[usuario];
      var total = atual ? atual.registros.length : 0;
      estado.pagina = limitar(estado.pagina + passoPagina, records.paginas(total) - 1);
      view.desenhar(doc, estado);
    }

    var acoes = {};
    acoes[TECLAS.CIMA] = function () { mover(-1, 0); };
    acoes[TECLAS.BAIXO] = function () { mover(1, 0); };
    acoes[TECLAS.ESQUERDA] = function () { mover(0, -1); };
    acoes[TECLAS.DIREITA] = function () { mover(0, 1); };
    acoes[TECLAS.OK] = atualizar;
    acoes[TECLAS.VOLTAR] = function () { env.tizen.application.getCurrentApplication().exit(); };
    doc.addEventListener('keydown', function (e) {
      if (acoes[e.keyCode]) acoes[e.keyCode]();
    });

    /* Até o Tizen 8. */
    function iniciarClassico() {
      try {
        env.tizen.application.launchAppControl(
          new env.tizen.ApplicationControl('http://tizen.org/appcontrol/operation/pick'),
          'PenSrv0001.PenServerTV.service',
          function () { mostrar('estado', 'Serviço iniciado'); },
          function (e) { mostrar('estado', 'Erro ao iniciar: ' + e.message); });
      } catch (e) {
        mostrar('estado', 'Erro: ' + e.message);
      }
    }

    function iniciarServico() {
      var versao = /Tizen (\d+)/.exec(env.navigator ? env.navigator.userAgent : '');
      if (!versao || Number(versao[1]) < 9) return iniciarClassico();
      var script = doc.createElement('script');
      script.type = 'module';
      script.src = 'js/wrt-service.js';
      script.onerror = iniciarClassico;
      doc.body.appendChild(script);
    }

    try {
      mostrar('endereco', 'http://' + env.webapis.network.getIp() + ':8099');
    } catch (e) {
      mostrar('erro', 'Erro ao ler o endereço: ' + e.message);
    }
    iniciarServico();
    atualizar();
  }

  /* node:coverage ignore next 2 */  // caminho do navegador, testado em browser.test.js
  if (isNode) module.exports = { start: start, TECLAS: TECLAS };
  else start(root.document, root);
}(this));
