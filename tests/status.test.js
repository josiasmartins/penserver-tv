'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { subir } = require('./helpers');

test('cada cenário devolve o status e a mensagem corretos', async (t) => {
  const { base, chamar, usuario } = await subir(t);
  const ana = await usuario('ana');
  const esperar = async (metodo, rota, token, status, mensagem, cabecalhos = {}) => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const r = await fetch(base + rota, { method: metodo, headers, body: metodo === 'PUT' ? 'x' : undefined });
    const caso = `${metodo} ${rota}`;
    assert.strictEqual(r.status, status, caso);
    assert.deepStrictEqual(await r.json(), { erro: mensagem }, caso);
    for (const [nome, valor] of Object.entries(cabecalhos)) assert.strictEqual(r.headers.get(nome), valor, caso);
  };
  const bearer = { 'www-authenticate': 'Bearer' };

  await esperar('GET', '/nada', null, 404, 'rota não encontrada');
  await esperar('GET', '/saves/mgba', ana, 404, 'rota não encontrada');
  await esperar('GET', '/usuarios', ana, 405, 'método não permitido', { allow: 'POST' });
  await esperar('DELETE', '/arquivos', ana, 405, 'método não permitido', { allow: 'GET, PUT' });
  await esperar('PUT', '/arquivos/versoes?caminho=a', ana, 405, 'método não permitido', { allow: 'GET' });
  await esperar('PUT', '/saves/mgba/zelda/1', ana, 405, 'método não permitido', { allow: 'GET' });
  await esperar('GET', '/arquivos', null, 401, 'informe o token', bearer);
  await esperar('GET', '/arquivos', 'errado', 401, 'token inválido', bearer);
  await esperar('POST', '/usuarios', null, 401, 'informe a chave de administrador', bearer);
  await esperar('POST', '/usuarios', ana, 401, 'chave de administrador inválida', bearer);
  await esperar('GET', '/arquivos/versoes', ana, 400, 'informe o caminho');
  await esperar('PUT', '/arquivos', ana, 400, 'informe o caminho');
  await esperar('GET', '/arquivos?caminho=nao', ana, 404, 'arquivo não encontrado');
  await esperar('GET', '/arquivos/versoes?caminho=nao', ana, 404, 'arquivo não encontrado');
  await chamar('PUT', '/arquivos?caminho=a', ana, 'x');
  await esperar('GET', '/arquivos?caminho=a&versao=1', ana, 404, 'versão não encontrada');
  await esperar('GET', '/saves/mgba/zelda/1', ana, 404, 'versão não encontrada');
});
