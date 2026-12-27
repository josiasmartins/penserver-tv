'use strict';

/* Erro esperado, com o status HTTP que o cliente deve receber. */
function erro(status, mensagem, cabecalhos) {
  var e = new Error(mensagem);
  e.status = status;
  e.cabecalhos = cabecalhos;
  return e;
}

module.exports = erro;
