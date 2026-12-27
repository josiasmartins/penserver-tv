'use strict';

module.exports = {
  CHAVE_ADMIN: 'troque-esta-chave',
  CHAVE_PADRAO: 'troque-esta-chave',
  PORTA: 8099,
  TAMANHO_MAXIMO: 128 * 1024 * 1024,
  VERSOES: 10,
  TAMANHO_MAXIMO_JSON: 4 * 1024,
  BLOCO: 256 * 1024,
  /* Na TV testada, 2.000 pedidos de uma vez passaram e 5.000 derrubaram o serviço. O excesso recebe 503. */
  MAXIMO_CONEXOES: 2000,
  RESERVA_CONEXOES: 200
};
