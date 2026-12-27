'use strict';
const criarApp = require('../src/service/app');
const config = require('../src/service/config');
const discoTv = require('../src/service/storage/tv-disk');
const fakeTizen = require('./fake-tizen');

function novaTv() {
  const tv = fakeTizen();
  global.tizen = tv;
  return tv;
}

async function subir(t, extra = {}) {
  const tv = novaTv();
  const servidor = criarApp(discoTv('usb'), { ...config, CHAVE_ADMIN: 'admin', ...extra });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  t.after(() => new Promise((ok) => { servidor.closeAllConnections(); servidor.close(ok); }));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  const chamar = (metodo, rota, token, body) =>
    fetch(base + rota, { method: metodo, headers: { Authorization: `Bearer ${token}` }, body });
  const usuario = async (nome) =>
    (await (await chamar('POST', '/usuarios', 'admin', JSON.stringify({ nome }))).json()).token;
  return { tv, base, chamar, usuario };
}

module.exports = { novaTv, subir };
