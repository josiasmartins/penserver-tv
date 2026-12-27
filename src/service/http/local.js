'use strict';

/* Verdadeiro só para pedidos feitos de dentro da própria TV: pelo endereço interno,
   ou quando origem e destino são o mesmo endereço (a TV chamando a si mesma pela rede). */
function ehLocal(origem, destino) {
  return /^(::1|(::ffff:)?127\.0\.0\.1)$/.test(origem) || (!!origem && origem === destino);
}

module.exports = ehLocal;
