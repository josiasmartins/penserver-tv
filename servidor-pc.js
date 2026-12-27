'use strict';
/* A mesma API no computador: PENDRIVE=E:\ CHAVE_ADMIN=... npm start */
const criarApp = require('./tv/service/app');
const config = require('./tv/service/config');
const discoPc = require('./pc-disk');

function iniciar({ PENDRIVE, CHAVE_ADMIN, PORTA = config.PORTA }) {
  if (!PENDRIVE || !CHAVE_ADMIN) throw new Error('Defina PENDRIVE e CHAVE_ADMIN');
  return criarApp(discoPc(PENDRIVE), { ...config, CHAVE_ADMIN })
    .listen(PORTA, () => console.log(`API na porta ${PORTA}`));
}

module.exports = iniciar;
/* node:coverage ignore next */
if (require.main === module) iniciar(process.env);
