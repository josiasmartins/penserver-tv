'use strict';

var http = require('http');
var erro = require('../errors');
var io = require('./io');
var cripto = require('../domain/crypto');

var ROTA_SAVES = /^\/saves\/([^\/]+)\/([^\/]+)(?:\/([^\/]+))?$/;

function criarServidor(deps) {
  var config = deps.config;
  var usuarios = deps.usuarios;
  var saves = deps.saves;
  var hashAdmin = cripto.sha256(config.CHAVE_ADMIN || '');

  function falhar(res, e) {
    if (!e.status) console.log(e.message);
    io.json(res, e.status || 500, { erro: e.status ? e.message : 'falha no armazenamento' });
  }

  /* Executa uma etapa e transforma exceções em resposta HTTP. */
  function proteger(res, acao) {
    try { acao(); } catch (e) { falhar(res, e); }
  }

  function criarUsuario(req, res, token) {
    if (cripto.sha256(token) !== hashAdmin) throw erro(401, 'chave de administrador inválida');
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
        io.json(res, 201, envio.concluir());
      });
    });
  }

  function rotear(req, res) {
    if (!config.CHAVE_ADMIN || config.CHAVE_ADMIN === config.CHAVE_PADRAO) {
      throw erro(503, 'defina a chave de administrador');
    }
    var token = (req.headers.authorization || '').replace(/^Bearer /, '');
    var url = req.url.split('?')[0];

    if (url === '/usuarios' && req.method === 'POST') return criarUsuario(req, res, token);

    var usuario = usuarios.autenticar(token);
    var rota = ROTA_SAVES.exec(url);
    if (!rota) throw erro(404, 'rota não encontrada');
    var emulador = rota[1], jogo = rota[2], versao = rota[3];

    if (req.method === 'PUT' && !versao) return enviarSave(req, res, saves.iniciarEnvio(usuario, emulador, jogo));
    if (req.method === 'GET' && !versao) return io.json(res, 200, saves.listar(usuario, emulador, jogo));
    if (req.method === 'GET') return io.enviar(res, saves.abrir(usuario, emulador, jogo, versao), config.BLOCO);
    throw erro(405, 'método não permitido');
  }

  return http.createServer(function (req, res) {
    proteger(res, function () { rotear(req, res); });
  });
}

module.exports = criarServidor;
