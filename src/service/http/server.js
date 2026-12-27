'use strict';

var http = require('http');
var querystring = require('querystring');
var erro = require('../errors');
var io = require('./io');
var cripto = require('../domain/crypto');

var ROTA_SAVES = /^\/saves\/([^\/]+)\/([^\/]+)(?:\/([^\/]+))?$/;

/* Métodos aceitos por rota; devolve null quando a rota não existe. */
function metodosDe(url) {
  if (url === '/usuarios') return ['POST'];
  if (url === '/arquivos') return ['GET', 'PUT'];
  if (url === '/arquivos/versoes') return ['GET'];
  var rota = ROTA_SAVES.exec(url);
  if (!rota) return null;
  return rota[3] ? ['GET'] : ['GET', 'PUT'];
}

function criarServidor(deps) {
  var config = deps.config;
  var usuarios = deps.usuarios;
  var saves = deps.saves;
  var arquivos = deps.arquivos;
  var hashAdmin = cripto.sha256(config.CHAVE_ADMIN || '');

  function falhar(res, e) {
    if (!e.status) console.log(e.message);
    io.json(res, e.status || 500, { erro: e.status ? e.message : 'falha no armazenamento' }, e.cabecalhos);
  }

  /* Executa uma etapa e transforma exceções em resposta HTTP. */
  function proteger(res, acao) {
    try { acao(); } catch (e) { falhar(res, e); }
  }

  function naoAutorizado(mensagem) { return erro(401, mensagem, { 'WWW-Authenticate': 'Bearer' }); }

  function criarUsuario(req, res, token) {
    if (!token) throw naoAutorizado('informe a chave de administrador');
    if (cripto.sha256(token) !== hashAdmin) throw naoAutorizado('chave de administrador inválida');
    var blocos = [];
    io.receber(req, config.TAMANHO_MAXIMO_JSON, function (b) { blocos.push(b); }, function (falha) {
      proteger(res, function () {
        if (falha) throw falha;
        var corpo;
        try { corpo = JSON.parse(Buffer.concat(blocos).toString('utf8')); } catch (e) { throw erro(400, 'JSON inválido'); }
        io.json(res, 201, usuarios.criar(corpo && corpo.nome));
      });
    });
  }

  function enviarSave(req, res, envio) {
    io.receber(req, config.TAMANHO_MAXIMO, envio.escrever, function (falha) {
      proteger(res, function () {
        if (falha) {
          envio.cancelar();
          throw falha;
        }
        var versao = envio.concluir();
        io.json(res, envio.novo ? 201 : 200, versao);
      });
    });
  }

  function rotearArquivos(req, res, usuario, rota, query) {
    var caminho = query.caminho;
    if (req.method === 'PUT') return enviarSave(req, res, arquivos.iniciarEnvio(usuario, caminho, query.modificado));
    if (rota === '/arquivos/versoes') return io.json(res, 200, arquivos.historico(usuario, caminho));
    if (caminho === undefined) return io.json(res, 200, arquivos.listar(usuario));
    return io.enviar(res, arquivos.abrir(usuario, caminho, query.versao), config.BLOCO);
  }

  function rotear(req, res) {
    if (!config.CHAVE_ADMIN || config.CHAVE_ADMIN === config.CHAVE_PADRAO) {
      throw erro(503, 'defina a chave de administrador');
    }
    var partes = req.url.split('?');
    var url = partes[0];
    var metodos = metodosDe(url);
    if (!metodos) throw erro(404, 'rota não encontrada');
    if (metodos.indexOf(req.method) < 0) throw erro(405, 'método não permitido', { Allow: metodos.join(', ') });

    var token = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (url === '/usuarios') return criarUsuario(req, res, token);
    if (!token) throw naoAutorizado('informe o token');
    var usuario = usuarios.autenticar(token);
    if (url === '/arquivos' || url === '/arquivos/versoes') {
      return rotearArquivos(req, res, usuario, url, querystring.parse(partes.slice(1).join('?')));
    }
    var rota = ROTA_SAVES.exec(url);
    var emulador = rota[1], jogo = rota[2], versao = rota[3];

    if (req.method === 'PUT') return enviarSave(req, res, saves.iniciarEnvio(usuario, emulador, jogo));
    if (!versao) return io.json(res, 200, saves.listar(usuario, emulador, jogo));
    return io.enviar(res, saves.abrir(usuario, emulador, jogo, versao), config.BLOCO);
  }

  return http.createServer(function (req, res) {
    proteger(res, function () { rotear(req, res); });
  });
}

module.exports = criarServidor;
