'use strict';

var erro = require('../errors');

function json(res, status, corpo, cabecalhos) {
  var texto = JSON.stringify(corpo);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(texto)
  }, cabecalhos));
  res.end(texto);
}

/* Entrega o corpo em blocos e respeita o tamanho máximo. */
function receber(req, limite, aoBloco, aoTerminar) {
  var total = 0;
  var encerrado = false;

  function encerrar(falha) {
    if (encerrado) return;
    encerrado = true;
    aoTerminar(falha);
  }

  if (Number(req.headers['content-length']) > limite) {
    req.resume();
    return encerrar(erro(413, 'arquivo grande demais'));
  }
  req.on('data', function (bloco) {
    if (encerrado) return;
    total += bloco.length;
    if (total > limite) return encerrar(erro(413, 'arquivo grande demais'));
    try { aoBloco(bloco); } catch (e) { encerrar(e); }
  });
  req.on('end', function () { encerrar(null); });
  req.on('aborted', function () { encerrar(erro(400, 'envio interrompido')); });
  req.on('error', encerrar);
}

/* Envia o arquivo em blocos, esperando o cliente consumir (backpressure). */
function enviar(res, arquivo, bloco) {
  var restante = arquivo.tamanho;
  var aberto = true;

  function fechar() {
    if (!aberto) return;
    aberto = false;
    arquivo.leitor.fechar();
  }
  function continuar() {
    try {
      while (aberto && restante > 0) {
        var dados = arquivo.leitor.ler(Math.min(bloco, restante));
        if (!dados.length) throw new Error('arquivo incompleto');
        restante -= dados.length;
        if (!res.write(dados) && restante > 0) return res.once('drain', continuar);
      }
      fechar();
      res.end();
    } catch (e) {
      fechar();
      res.destroy();
    }
  }

  res.on('close', fechar);
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': arquivo.tamanho });
  continuar();
}

module.exports = { json: json, receber: receber, enviar: enviar };
