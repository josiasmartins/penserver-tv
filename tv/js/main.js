/* Tela do app: inicia o serviço, carrega os dados e trata o controle remoto. */
(function (root) {
  'use strict';
  var isNode = typeof module !== 'undefined';
  /* node:coverage ignore next 4 */  // caminho do navegador, testado em browser.test.js
  var records = isNode ? require('./records') : root.Saves.records;
  var reader = isNode ? require('./reader') : root.Saves.reader;
  var info = isNode ? require('./info') : root.Saves.info;
  var pages = isNode ? require('./pages') : root.Saves.pages;
  var TECLAS = { OK: 13, ESQUERDA: 37, CIMA: 38, DIREITA: 39, BAIXO: 40, VOLTAR: 10009 };
  var ABAS = { INICIO: 0, SAVES: 1, ARMAZENAMENTO: 2, HARDWARE: 3, MONITOR: 4, SOBRE: 5 };
  var CONTROLE = 'http://127.0.0.1:8099/servidor';
  var AMOSTRAS = 30;
  var INTERVALO = 2000;
  var VALIDADE = 5000;   /* navegar no menu não relê o pendrive antes disso */

  function limitar(valor, maximo) { return Math.max(0, Math.min(valor, maximo)); }

  function start(doc, env) {
    var estado = {
      aba: ABAS.INICIO, dentro: false, ligado: true, endereco: null, versao: null,
      usuarios: [], usuario: 0, paginaSaves: 0,
      unidades: [], hardware: null, amostra: null, historicoCpu: [], historicoMemoria: []
    };
    var relogio = null;
    var lidoEm = 0;

    function mostrar(id, texto) { doc.getElementById(id).textContent = texto; }
    function desenhar() { pages.desenhar(doc, estado); }

    function atualizar(forcar) {
      if (!forcar && Date.now() - lidoEm < VALIDADE) return;
      reader.ler(env.tizen.filesystem, function (indice) {
        lidoEm = Date.now();
        estado.usuarios = records.agrupar(indice);
        estado.usuario = limitar(estado.usuario, estado.usuarios.length - 1);
        estado.paginaSaves = 0;
        mostrar('erro', '');
        desenhar();
      }, function (e) { mostrar('erro', 'Erro ao ler os dados: ' + e.message); });
    }

    function amostrar() {
      info.uso(env, function (amostra) {
        var ram = amostra.memoria;
        estado.amostra = amostra;
        estado.historicoCpu = estado.historicoCpu.concat(amostra.cpu || 0).slice(-AMOSTRAS);
        estado.historicoMemoria = estado.historicoMemoria.concat(ram ? 1 - ram.livre / ram.total : 0).slice(-AMOSTRAS);
        if (estado.aba === ABAS.MONITOR) desenhar();
      });
    }

    /* Carrega o que a página aberta precisa; o monitor só mede enquanto está aberto. */
    function carregar() {
      if (relogio !== null) env.clearInterval(relogio);
      relogio = null;
      if (estado.aba === ABAS.MONITOR) {
        amostrar();
        relogio = env.setInterval(amostrar, INTERVALO);
      } else if (estado.aba === ABAS.HARDWARE && !estado.hardware) {
        info.hardware(env, function (dados) { estado.hardware = dados; desenhar(); });
      } else if (estado.aba === ABAS.ARMAZENAMENTO) {
        info.armazenamento(env, function (unidades) { estado.unidades = unidades; desenhar(); });
      }
      desenhar();
      if (estado.aba <= ABAS.ARMAZENAMENTO) atualizar(false);
    }

    /* O serviço demora um pouco a subir: por isso as novas tentativas. */
    function controlar(rota, metodo, tentativas) {
      env.fetch(CONTROLE + rota, { method: metodo })
        .then(function (resposta) { return resposta.json(); })
        .then(function (dados) {
          if (typeof dados.ligado !== 'boolean') {
            return mostrar('erro', 'O servidor recusou: ' + dados.erro + '. Após atualizar o app, tire a TV da tomada');
          }
          estado.ligado = dados.ligado;
          mostrar('estado', dados.ligado ? 'Servidor ligado' : 'Servidor desligado');
          mostrar('erro', '');
          desenhar();
        })
        .catch(function (e) {
          if (tentativas > 1) return env.setTimeout(function () { controlar(rota, metodo, tentativas - 1); }, 1000);
          mostrar('erro', 'Erro ao falar com o servidor: ' + e.message);
        });
    }

    function trocarAba(passo) {
      var aba = limitar(estado.aba + passo, pages.NOMES.length - 1);
      if (aba === estado.aba) return;
      estado.aba = aba;
      carregar();
    }

    function entrar() {
      estado.dentro = estado.aba === ABAS.INICIO || (estado.aba === ABAS.SAVES && estado.usuarios.length > 0);
      desenhar();
    }

    function voltar() {
      estado.dentro = false;
      desenhar();
    }

    function moverSaves(passoUsuario, passoPagina) {
      var usuario = limitar(estado.usuario + passoUsuario, estado.usuarios.length - 1);
      if (usuario !== estado.usuario) estado.paginaSaves = 0;
      estado.usuario = usuario;
      var atual = estado.usuarios[usuario];
      var total = atual ? atual.registros.length : 0;
      estado.paginaSaves = limitar(estado.paginaSaves + passoPagina, records.paginas(total) - 1);
      desenhar();
    }

    function noMenu(tecla) {
      if (tecla === TECLAS.CIMA) return trocarAba(-1);
      if (tecla === TECLAS.BAIXO) return trocarAba(1);
      if (tecla === TECLAS.DIREITA) return entrar();
      if (tecla === TECLAS.OK) {
        lidoEm = 0;
        estado.hardware = null;
        carregar();
        return entrar();
      }
      if (tecla === TECLAS.VOLTAR) env.tizen.application.getCurrentApplication().exit();
    }

    function naPagina(tecla) {
      if (tecla === TECLAS.VOLTAR) return voltar();
      if (estado.aba === ABAS.INICIO) {
        if (tecla === TECLAS.ESQUERDA) return voltar();
        if (tecla === TECLAS.OK) controlar(estado.ligado ? '/desligar' : '/ligar', 'POST', 1);
        return;
      }
      if (tecla === TECLAS.ESQUERDA) return estado.paginaSaves ? moverSaves(0, -1) : voltar();
      if (tecla === TECLAS.DIREITA) return moverSaves(0, 1);
      if (tecla === TECLAS.CIMA) return moverSaves(-1, 0);
      if (tecla === TECLAS.BAIXO) return moverSaves(1, 0);
      if (tecla === TECLAS.OK) atualizar(true);
    }

    doc.addEventListener('keydown', function (e) { (estado.dentro ? naPagina : noMenu)(e.keyCode); });

    /* Até o Tizen 8. */
    function iniciarClassico() {
      try {
        env.tizen.application.launchAppControl(
          new env.tizen.ApplicationControl('http://tizen.org/appcontrol/operation/pick'),
          'PenSrv0001.PenServerService',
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
      estado.endereco = 'http://' + env.webapis.network.getIp() + ':8099';
      mostrar('endereco', estado.endereco);
    } catch (e) {
      mostrar('erro', 'Erro ao ler o endereço: ' + e.message);
    }
    try { estado.versao = env.tizen.application.getAppInfo().version; } catch (e) { /* fica sem versão */ }
    iniciarServico();
    controlar('', 'GET', 10);
    carregar();
  }

  /* node:coverage ignore next 2 */  // caminho do navegador, testado em browser.test.js
  if (isNode) module.exports = { start: start, TECLAS: TECLAS };
  else start(root.document, root);
}(this));
