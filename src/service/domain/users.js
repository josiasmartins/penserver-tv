'use strict';

var erro = require('../errors');
var cripto = require('./crypto');
var validar = require('./validation');

function criarUsuarios(indice) {
  var usuarios = indice.dados.usuarios;   /* nome -> hash do token */
  var porHash = Object.create(null);      /* hash -> nome */
  Object.keys(usuarios).forEach(function (nome) { porHash[usuarios[nome]] = nome; });

  return {
    criar: function (nome) {
      validar.slug(nome, 'nome');
      if (Object.prototype.hasOwnProperty.call(usuarios, nome)) throw erro(409, 'usuário já existe');
      var token = cripto.aleatorio(24);
      var hash = cripto.sha256(token);
      usuarios[nome] = hash;
      indice.salvar();
      porHash[hash] = nome;
      return { usuario: nome, token: token };
    },
    autenticar: function (token) {
      var nome = porHash[cripto.sha256(token)];
      if (!nome) throw erro(401, 'token inválido', { 'WWW-Authenticate': 'Bearer' });
      return nome;
    }
  };
}

module.exports = criarUsuarios;
