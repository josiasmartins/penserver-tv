'use strict';
const fs = require('node:fs');
const path = require('node:path');

function discoPc(raiz) {
  const caminho = (nome) => path.join(raiz, nome);
  return {
    existe: (nome) => fs.existsSync(caminho(nome)),
    ler: (nome) => fs.readFileSync(caminho(nome)),
    gravar: (nome, conteudo) => fs.writeFileSync(caminho(nome), conteudo),
    remover: (nome) => fs.unlinkSync(caminho(nome)),
    escritor(nome) {
      const fd = fs.openSync(caminho(nome), 'w');
      return { escrever: (b) => fs.writeFileSync(fd, b), fechar: () => fs.closeSync(fd) };
    },
    leitor(nome) {
      const fd = fs.openSync(caminho(nome), 'r');
      return {
        ler(maximo) {
          const bloco = Buffer.allocUnsafe(maximo);
          return bloco.subarray(0, fs.readSync(fd, bloco, 0, maximo, null));
        },
        fechar: () => fs.closeSync(fd)
      };
    }
  };
}

module.exports = discoPc;
