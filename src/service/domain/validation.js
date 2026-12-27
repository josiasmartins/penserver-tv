'use strict';

var erro = require('../errors');
var SLUG = /^[a-z0-9-]{1,80}$/;
/* Proibidos em nomes de arquivo no Windows. */
var PROIBIDO = /[\\:*?"<>|\x00-\x1f]/;

function slug(valor, campo) {
  if (typeof valor !== 'string' || !SLUG.test(valor)) {
    throw erro(400, campo + ': use a-z, 0-9 e hífen');
  }
  return valor;
}

/* Caminho relativo com "/", que o cliente pode gravar no disco sem sair da pasta. */
function caminho(valor) {
  var valido = typeof valor === 'string' && valor.length <= 512 && !PROIBIDO.test(valor) &&
    valor.split('/').every(function (parte) { return parte !== '' && parte !== '.' && parte !== '..'; });
  if (!valido) throw erro(400, 'caminho inválido');
  return valor;
}

module.exports = { slug: slug, caminho: caminho };
