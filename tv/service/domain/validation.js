'use strict';

var erro = require('../errors');
var SLUG = /^[a-z0-9-]{1,80}$/;

function slug(valor, campo) {
  if (typeof valor !== 'string' || !SLUG.test(valor)) {
    throw erro(400, campo + ': use a-z, 0-9 e hífen');
  }
  return valor;
}

module.exports = { slug: slug };
