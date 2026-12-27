'use strict';
/* DOM mínimo para testar a tela sem navegador. */
function elemento(tag) {
  let texto = '';
  return {
    tag, className: '', children: [], style: {},
    appendChild(filho) { this.children.push(filho); },
    get textContent() { return texto; },
    set textContent(valor) { texto = String(valor); this.children = []; }
  };
}
function fakeDom() {
  const ids = {};
  const teclas = {};
  return {
    body: elemento('body'),
    createElement: elemento,
    getElementById: (id) => (ids[id] = ids[id] || elemento('div')),
    addEventListener: (nome, funcao) => { teclas[nome] = funcao; },
    apertar: (keyCode) => teclas.keydown({ keyCode })
  };
}
/* Controle do servidor visto pela tela: responde como o serviço. */
function fakeServidor() {
  const servidor = {
    ligado: true,
    falhas: 0,
    pedidos: [],
    fetch(url, { method }) {
      servidor.pedidos.push(method + ' ' + url.replace('http://127.0.0.1:8099', ''));
      if (servidor.falhas-- > 0) return Promise.reject(new Error('fora do ar'));
      if (method === 'POST') servidor.ligado = /\/ligar$/.test(url);
      return Promise.resolve({ json: () => Promise.resolve({ ligado: servidor.ligado }) });
    }
  };
  return servidor;
}
/* Todo o texto de um elemento e dos seus filhos. */
function textoDe(e) {
  return e.children.length ? e.children.map(textoDe).join(' | ') : e.textContent;
}
module.exports = fakeDom;
module.exports.textoDe = textoDe;
module.exports.fakeServidor = fakeServidor;
