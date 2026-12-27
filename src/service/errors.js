'use strict';

/* Erro esperado, com o status HTTP que o cliente deve receber. */
function erro(status, mensagem) {
  var e = new Error(mensagem);
  e.status = status;
  return e;
}

module.exports = erro;
