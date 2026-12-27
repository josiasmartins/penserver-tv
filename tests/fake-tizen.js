'use strict';
/* Sistema de arquivos do Tizen em memória. */
function fakeTizen() {
  const arquivos = new Map();
  const abertos = new Set();
  const filesystem = {
    pathExists: (c) => arquivos.has(c),
    deleteFile: (c) => arquivos.delete(c),
    openFile(c, modo) {
      if (modo === 'w') arquivos.set(c, Buffer.alloc(0));
      let posicao = 0;
      const handle = {
        readData(n) {
          const dados = arquivos.get(c).subarray(posicao, n === undefined ? undefined : posicao + n);
          posicao += dados.length;
          return new Uint8Array(dados);
        },
        readString() { return arquivos.get(c).toString('utf8'); },
        writeData: (d) => arquivos.set(c, Buffer.concat([arquivos.get(c), Buffer.from(d)])),
        close: () => abertos.delete(handle)
      };
      abertos.add(handle);
      return handle;
    },
    listStorages: (ok) => ok([{ type: 'EXTERNAL', state: 'MOUNTED', label: 'usb' }])
  };
  return { arquivos, abertos, filesystem };
}
module.exports = fakeTizen;
