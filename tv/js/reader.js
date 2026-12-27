/* Lê o índice direto do pendrive (somente leitura). */
(function (root) {
  'use strict';

  function lerArquivo(fs, caminho) {
    var arquivo = fs.openFile(caminho, 'r');
    try { return JSON.parse(arquivo.readString()); } finally { arquivo.close(); }
  }

  function lerDoDisco(fs, raiz) {
    var nomes = ['index.json', 'index.bak'];
    var existe = false;
    for (var i = 0; i < nomes.length; i++) {
      if (!fs.pathExists(raiz + '/' + nomes[i])) continue;
      existe = true;
      try { return lerArquivo(fs, raiz + '/' + nomes[i]); } catch (e) { /* tenta a cópia */ }
    }
    if (existe) throw new Error('índice corrompido');
    return { usuarios: {}, saves: {} };
  }

  function ler(fs, sucesso, falha) {
    fs.listStorages(function (discos) {
      var pendrive = discos.filter(function (d) { return d.type === 'EXTERNAL' && d.state === 'MOUNTED'; })[0];
      var indice;
      if (!pendrive) return falha(new Error('pendrive não encontrado'));
      try { indice = lerDoDisco(fs, pendrive.label); } catch (e) { return falha(e); }
      sucesso(indice);
    }, falha);
  }

  var api = { ler: ler };
  /* node:coverage ignore next 2 */  // caminho do navegador, testado em browser.test.js
  if (typeof module !== 'undefined') module.exports = api;
  else (root.Saves = root.Saves || {}).reader = api;
}(this));
