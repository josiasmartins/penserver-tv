/* Teste de carga do PenServer na TV.
   node scripts/load-test.js <ip>                         só consultas sem senha
   node scripts/load-test.js <ip> --arquivos <service.js>  também envia e baixa arquivos,
   lendo a chave de administrador da cópia instalada (ela nunca é exibida). */
'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const { performance } = require('node:perf_hooks');

const [ip, modo, instalado] = process.argv.slice(2);
if (!ip) throw new Error('informe o IP da TV');
const BASE = `http://${ip}:8099`;
const MB = 1048576;

async function pedir(rota, opcoes = {}) {
  const inicio = performance.now();
  try {
    const r = await fetch(BASE + rota, { ...opcoes, signal: AbortSignal.timeout(opcoes.prazo || 10000) });
    const corpo = Buffer.from(await r.arrayBuffer());
    return { status: r.status, corpo, ms: performance.now() - inicio };
  } catch (e) {
    return { status: 0, corpo: Buffer.alloc(0), ms: performance.now() - inicio, erro: e.cause?.code || e.name };
  }
}

/* Mantém "simultaneos" pedidos em andamento durante "segundos". */
async function rodada(simultaneos, segundos, fazer) {
  const tempos = [];
  let falhas = 0;
  const inicio = performance.now();
  const fim = inicio + segundos * 1000;
  await Promise.all(Array.from({ length: simultaneos }, async () => {
    while (performance.now() < fim) {
      const r = await fazer();
      if (r.status === 200) tempos.push(r.ms); else falhas += 1;
    }
  }));
  tempos.sort((a, b) => a - b);
  const em = (p) => Math.round(tempos[Math.floor((tempos.length - 1) * p)] || 0);
  return {
    simultaneos, porSegundo: Math.round(tempos.length / ((performance.now() - inicio) / 1000)),
    medianaMs: em(0.5), p95Ms: em(0.95), falhas
  };
}

/* Todos os pedidos saem no mesmo instante. Para quando mais de 5% falharem. */
async function rajadas(titulo, quantidades, fazer) {
  console.log('\n' + titulo);
  for (const n of quantidades) {
    const inicio = performance.now();
    const respostas = await Promise.all(Array.from({ length: n }, fazer));
    const segundos = (performance.now() - inicio) / 1000;
    const erros = {};
    for (const r of respostas) {
      const motivo = r.status === 200 ? null : r.erro || r.status;
      if (motivo) erros[motivo] = (erros[motivo] || 0) + 1;
    }
    const falhas = Object.values(erros).reduce((a, b) => a + b, 0);
    console.log(JSON.stringify({
      deUmaVez: n, ok: n - falhas, falhas, erros, totalSegundos: Number(segundos.toFixed(1)),
      maisLentoMs: Math.round(respostas.reduce((m, r) => Math.max(m, r.ms), 0))
    }));
    if (falhas > n * 0.05) break;
    await new Promise((ok) => setTimeout(ok, 3000));
  }
}

async function consultas() {
  await rajadas('Rajadas de consultas', [100, 500, 1000, 2000], () => pedir('/servidor', { prazo: 30000 }));
  console.log('\nConsultas simultâneas (10 s cada)');
  const linhas = [];
  for (const n of [1, 5, 10, 25, 50, 100]) {
    const linha = await rodada(n, 10, () => pedir('/servidor'));
    linhas.push(linha);
    console.log(JSON.stringify(linha));
    if (linha.falhas > linha.porSegundo) break;
  }
  return linhas;
}

async function arquivos() {
  const chave = /CHAVE_ADMIN: '(.*)'/.exec(fs.readFileSync(instalado, 'utf8'))[1];
  const novo = await pedir('/usuarios', {
    method: 'POST', headers: { authorization: `Bearer ${chave}` },
    body: JSON.stringify({ nome: `carga${Date.now() % 1e7}` })
  });
  if (novo.status !== 201) throw new Error(`não criou o usuário de teste: ${novo.status} ${novo.corpo}`);
  const headers = { authorization: `Bearer ${JSON.parse(novo.corpo).token}` };

  console.log('\nEnvio e download');
  for (const tamanho of [1, 10, 50, 128]) {
    const dados = crypto.randomBytes(tamanho * MB);
    const rota = `/arquivos?caminho=carga%2F${tamanho}mb.bin`;
    const envio = await pedir(rota, { method: 'PUT', headers, body: dados, prazo: 600000 });
    const baixado = await pedir(rota, { headers, prazo: 600000 });
    const velocidade = (r) => (tamanho / (r.ms / 1000)).toFixed(1) + ' MB/s';
    console.log(JSON.stringify({
      MB: tamanho,
      envio: envio.status === 201 ? velocidade(envio) : `falhou ${envio.status} ${envio.erro || ''}`,
      download: baixado.status === 200 ? velocidade(baixado) : `falhou ${baixado.status} ${baixado.erro || ''}`,
      integro: baixado.corpo.equals(dados)
    }));
    if (envio.status !== 201) break;
  }

  await rajadas('Rajadas de listagem (lê o índice)', [100, 500, 1000, 2000],
    () => pedir('/arquivos', { headers, prazo: 60000 }));
  await rajadas('Rajadas de download de 1 MB', [10, 50, 100, 200, 500],
    () => pedir('/arquivos?caminho=carga%2F1mb.bin', { headers, prazo: 120000 }));

  console.log('\nDownloads simultâneos de 1 MB (15 s cada)');
  for (const n of [1, 3, 5, 10]) {
    console.log(JSON.stringify(await rodada(n, 15, () => pedir('/arquivos?caminho=carga%2F1mb.bin', { headers, prazo: 60000 }))));
  }
}

(async () => {
  if (modo === '--arquivos') await arquivos();
  else await consultas();
  const depois = await pedir('/servidor');
  console.log(depois.status === 200 ? '\nServidor continua respondendo.' : '\nServidor parou de responder.');
})();
