'use strict';
/* DOM mínimo para testar a tela sem navegador. */
function elemento(tag) {
  let texto = '';
  return {
    tag, className: '', children: [],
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
module.exports = fakeDom;
