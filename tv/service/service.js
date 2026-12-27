/* GERADO por "npm run build" a partir de src/service. */
(function (nativo, hospedeiro) {
'use strict';
var modulos = {};

modulos['config.js'] = function (module, require) {
'use strict';

module.exports = {
  CHAVE_ADMIN: 'troque-esta-chave',
  CHAVE_PADRAO: 'troque-esta-chave',
  PORTA: 8099,
  TAMANHO_MAXIMO: 128 * 1024 * 1024,
  VERSOES: 10,
  TAMANHO_MAXIMO_JSON: 4 * 1024,
  BLOCO: 256 * 1024,
  /* Na TV testada, 2.000 pedidos de uma vez passaram e 5.000 derrubaram o serviço. O excesso recebe 503. */
  MAXIMO_CONEXOES: 2000,
  RESERVA_CONEXOES: 200
};
};

modulos['app.js'] = function (module, require) {
'use strict';

/* Monta a aplicação a partir de um disco (TV ou PC). */
var criarIndice = require('./storage/index-store');
var criarUsuarios = require('./domain/users');
var criarVersoes = require('./domain/versions');
var criarSaves = require('./domain/saves');
var criarArquivos = require('./domain/files');
var criarServidor = require('./http/server');

function criarApp(disco, config) {
  var indice = criarIndice(disco);
  var versoes = criarVersoes(indice, disco, config.VERSOES);
  return criarServidor({
    config: config,
    usuarios: criarUsuarios(indice),
    saves: criarSaves(indice, versoes),
    arquivos: criarArquivos(indice, versoes)
  });
}

module.exports = criarApp;
};

modulos['domain/crypto.js'] = function (module, require) {
'use strict';

var crypto = require('crypto');

function sha256(texto) { return crypto.createHash('sha256').update(texto).digest('hex'); }
function aleatorio(bytes) { return crypto.randomBytes(bytes).toString('hex'); }
function novoHash() { return crypto.createHash('sha256'); }

module.exports = { sha256: sha256, aleatorio: aleatorio, novoHash: novoHash };
};

modulos['domain/files.js'] = function (module, require) {
'use strict';

/* Arquivos por caminho (pastas de save, memory cards, savestates). */
var erro = require('../errors');
var validar = require('./validation');

function criarArquivos(indice, versoes) {
  /* "usuario/caminho" -> versões. Índices criados pela 1.0.0 ainda não têm esta seção. */
  var todos = indice.dados.arquivos = indice.dados.arquivos || {};

  function chave(usuario, caminho) {
    if (caminho === undefined) throw erro(400, 'informe o caminho');
    return usuario + '/' + validar.caminho(caminho);
  }

  function existente(usuario, caminho) {
    var id = chave(usuario, caminho);
    if (!versoes.atual(todos, id)) throw erro(404, 'arquivo não encontrado');
    return id;
  }

  /* Data de modificação no cliente, em milissegundos. */
  function data(modificado) {
    if (modificado === undefined) return Date.now();
    if (!/^\d{1,15}$/.test(modificado)) throw erro(400, 'modificado: use milissegundos');
    return Number(modificado);
  }

  return {
    /* A versão atual de cada arquivo do usuário. */
    listar: function (usuario) {
      var prefixo = usuario + '/';
      return Object.keys(todos)
        .filter(function (id) { return id.indexOf(prefixo) === 0; })
        .sort()
        .map(function (id) {
          return Object.assign({ caminho: id.slice(prefixo.length) }, versoes.atual(todos, id));
        });
    },
    historico: function (usuario, caminho) {
      return versoes.listar(todos, existente(usuario, caminho));
    },
    iniciarEnvio: function (usuario, caminho, modificado) {
      return versoes.iniciarEnvio(todos, chave(usuario, caminho), { modificado: data(modificado) });
    },
    abrir: function (usuario, caminho, versao) {
      return versoes.abrir(todos, existente(usuario, caminho), versao);
    }
  };
}

module.exports = criarArquivos;
};

modulos['domain/saves.js'] = function (module, require) {
'use strict';

/* Um save por emulador e jogo. */
var validar = require('./validation');

function criarSaves(indice, versoes) {
  var todos = indice.dados.saves;   /* "usuario/emulador/jogo" -> versões */

  function chave(usuario, emulador, jogo) {
    return usuario + '/' + validar.slug(emulador, 'emulador') + '/' + validar.slug(jogo, 'jogo');
  }

  return {
    listar: function (usuario, emulador, jogo) {
      return versoes.listar(todos, chave(usuario, emulador, jogo));
    },
    iniciarEnvio: function (usuario, emulador, jogo) {
      return versoes.iniciarEnvio(todos, chave(usuario, emulador, jogo), {});
    },
    abrir: function (usuario, emulador, jogo, versao) {
      return versoes.abrir(todos, chave(usuario, emulador, jogo), versao);
    }
  };
}

module.exports = criarSaves;
};

modulos['domain/users.js'] = function (module, require) {
'use strict';

var erro = require('../errors');
var cripto = require('./crypto');
var validar = require('./validation');

function criarUsuarios(indice) {
  var usuarios = indice.dados.usuarios;   /* nome -> hash do token */
  var porHash = Object.create(null);      /* hash -> nome */
  Object.keys(usuarios).forEach(function (nome) { porHash[usuarios[nome]] = nome; });

  return {
    criar: function (nome) {
      validar.slug(nome, 'nome');
      if (Object.prototype.hasOwnProperty.call(usuarios, nome)) throw erro(409, 'usuário já existe');
      var token = cripto.aleatorio(24);
      var hash = cripto.sha256(token);
      usuarios[nome] = hash;
      indice.salvar();
      porHash[hash] = nome;
      return { usuario: nome, token: token };
    },
    autenticar: function (token) {
      var nome = porHash[cripto.sha256(token)];
      if (!nome) throw erro(401, 'token inválido', { 'WWW-Authenticate': 'Bearer' });
      return nome;
    }
  };
}

module.exports = criarUsuarios;
};

modulos['domain/validation.js'] = function (module, require) {
'use strict';

var erro = require('../errors');
var SLUG = /^[a-z0-9-]{1,80}$/;
/* Proibidos em nomes de arquivo no Windows. */
var PROIBIDO = /[\\:*?"<>|\x00-\x1f]/;

function slug(valor, campo) {
  if (typeof valor !== 'string' || !SLUG.test(valor)) {
    throw erro(400, campo + ': use a-z, 0-9 e hífen');
  }
  return valor;
}

/* Caminho relativo com "/", que o cliente pode gravar no disco sem sair da pasta. */
function caminho(valor) {
  var valido = typeof valor === 'string' && valor.length <= 512 && !PROIBIDO.test(valor) &&
    valor.split('/').every(function (parte) { return parte !== '' && parte !== '.' && parte !== '..'; });
  if (!valido) throw erro(400, 'caminho inválido');
  return valor;
}

module.exports = { slug: slug, caminho: caminho };
};

modulos['domain/versions.js'] = function (module, require) {
'use strict';

/* Arquivos versionados no disco: envio em blocos, sem repetir conteúdo e com limite de versões. */
var erro = require('../errors');
var cripto = require('./crypto');

/* Juntar os pedaços da rede reduz o número de gravações no pendrive, que são lentas e bloqueiam o serviço. */
var BLOCO_ESCRITA = 262144;

function criarVersoes(indice, disco, maximo) {
  function arquivoDe(versao) { return 'save-' + versao + '.bin'; }

  /* Uma falha ao apagar não pode derrubar um envio que já foi registrado. */
  function descartar(antigas) {
    antigas.forEach(function (antiga) {
      try { disco.remover(arquivoDe(antiga.versao)); } catch (e) { console.log(e.message); }
    });
  }

  /* "mapa" é uma seção do índice e "id" a chave dentro dela. "extras" são campos gravados na versão. */
  function iniciarEnvio(mapa, id, extras) {
    var versao = Date.now() + '-' + cripto.aleatorio(4);
    var hash = cripto.novoHash();
    var escritor = disco.escritor(arquivoDe(versao));
    var tamanho = 0;
    var aberto = true;
    var pendentes = [];
    var acumulado = 0;

    function descarregar() {
      if (!acumulado) return;
      escritor.escrever(pendentes.length === 1 ? pendentes[0] : Buffer.concat(pendentes, acumulado));
      pendentes = [];
      acumulado = 0;
    }

    function fechar() {
      if (!aberto) return;
      aberto = false;
      escritor.fechar();
    }
    function cancelar() {
      fechar();
      disco.remover(arquivoDe(versao));
    }

    /* Conteúdo igual ao atual: fica a versão existente, só com os dados extras atualizados. */
    function repetida(atual) {
      cancelar();
      var mudou = Object.keys(extras).filter(function (campo) { return atual[campo] !== extras[campo]; });
      mudou.forEach(function (campo) { atual[campo] = extras[campo]; });
      if (mudou.length) indice.salvar();
      return atual;
    }

    var envio = {
      novo: false,
      escrever: function (bloco) {
        hash.update(bloco);
        tamanho += bloco.length;
        pendentes.push(bloco);
        acumulado += bloco.length;
        if (acumulado >= BLOCO_ESCRITA) descarregar();
      },
      cancelar: cancelar,
      concluir: function () {
        if (!tamanho) {
          cancelar();
          throw erro(400, 'arquivo vazio');
        }
        try {
          descarregar();
        } catch (e) {
          cancelar();
          throw e;
        }
        fechar();
        var sha256 = hash.digest('hex');
        var lista = mapa[id] || [];
        var atual = lista[lista.length - 1];
        if (atual && atual.sha256 === sha256) return repetida(atual);

        var nova = Object.assign({ versao: versao, tamanho: tamanho, sha256: sha256 }, extras);
        lista.push(nova);
        mapa[id] = lista;
        var antigas = lista.splice(0, Math.max(0, lista.length - maximo));
        indice.salvar();
        descartar(antigas);
        envio.novo = true;
        return nova;
      }
    };
    return envio;
  }

  /* Da mais nova para a mais antiga. */
  function listar(mapa, id) {
    return (mapa[id] || []).slice().reverse();
  }

  function atual(mapa, id) {
    var lista = mapa[id] || [];
    return lista[lista.length - 1];
  }

  /* Sem "versao", abre a mais nova. */
  function abrir(mapa, id, versao) {
    var achada = versao ? listar(mapa, id).filter(function (v) { return v.versao === versao; })[0] : atual(mapa, id);
    if (!achada) throw erro(404, 'versão não encontrada');
    return { tamanho: achada.tamanho, leitor: disco.leitor(arquivoDe(achada.versao)) };
  }

  return { iniciarEnvio: iniciarEnvio, listar: listar, atual: atual, abrir: abrir };
}

module.exports = criarVersoes;
};

modulos['errors.js'] = function (module, require) {
'use strict';

/* Erro esperado, com o status HTTP que o cliente deve receber. */
function erro(status, mensagem, cabecalhos) {
  var e = new Error(mensagem);
  e.status = status;
  e.cabecalhos = cabecalhos;
  return e;
}

module.exports = erro;
};

modulos['http/io.js'] = function (module, require) {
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
};

modulos['http/local.js'] = function (module, require) {
'use strict';

/* Verdadeiro só para pedidos feitos de dentro da própria TV: pelo endereço interno,
   ou quando origem e destino são o mesmo endereço (a TV chamando a si mesma pela rede). */
function ehLocal(origem, destino) {
  return /^(::1|(::ffff:)?127\.0\.0\.1)$/.test(origem) || (!!origem && origem === destino);
}

module.exports = ehLocal;
};

modulos['http/server.js'] = function (module, require) {
'use strict';

var http = require('http');
var querystring = require('querystring');
var erro = require('../errors');
var io = require('./io');
var cripto = require('../domain/crypto');

var ROTA_SAVES = /^\/saves\/([^\/]+)\/([^\/]+)(?:\/([^\/]+))?$/;

/* Métodos aceitos por rota; devolve null quando a rota não existe. */
function metodosDe(url) {
  if (url === '/usuarios') return ['POST'];
  if (url === '/arquivos') return ['GET', 'PUT'];
  if (url === '/arquivos/versoes') return ['GET'];
  var rota = ROTA_SAVES.exec(url);
  if (!rota) return null;
  return rota[3] ? ['GET'] : ['GET', 'PUT'];
}

function criarServidor(deps) {
  var config = deps.config;
  var usuarios = deps.usuarios;
  var saves = deps.saves;
  var arquivos = deps.arquivos;
  var hashAdmin = cripto.sha256(config.CHAVE_ADMIN || '');

  function falhar(res, e) {
    if (!e.status) console.log(e.message);
    io.json(res, e.status || 500, { erro: e.status ? e.message : 'falha no armazenamento' }, e.cabecalhos);
  }

  /* Executa uma etapa e transforma exceções em resposta HTTP. */
  function proteger(res, acao) {
    try { acao(); } catch (e) { falhar(res, e); }
  }

  function naoAutorizado(mensagem) { return erro(401, mensagem, { 'WWW-Authenticate': 'Bearer' }); }

  function criarUsuario(req, res, token) {
    if (!token) throw naoAutorizado('informe a chave de administrador');
    if (cripto.sha256(token) !== hashAdmin) throw naoAutorizado('chave de administrador inválida');
    var blocos = [];
    io.receber(req, config.TAMANHO_MAXIMO_JSON, function (b) { blocos.push(b); }, function (falha) {
      proteger(res, function () {
        if (falha) throw falha;
        var corpo;
        try { corpo = JSON.parse(Buffer.concat(blocos).toString('utf8')); } catch (e) { throw erro(400, 'JSON inválido'); }
        io.json(res, 201, usuarios.criar(corpo && corpo.nome));
      });
    });
  }

  function enviarSave(req, res, envio) {
    io.receber(req, config.TAMANHO_MAXIMO, envio.escrever, function (falha) {
      proteger(res, function () {
        if (falha) {
          envio.cancelar();
          throw falha;
        }
        var versao = envio.concluir();
        io.json(res, envio.novo ? 201 : 200, versao);
      });
    });
  }

  function rotearArquivos(req, res, usuario, rota, query) {
    var caminho = query.caminho;
    if (req.method === 'PUT') return enviarSave(req, res, arquivos.iniciarEnvio(usuario, caminho, query.modificado));
    if (rota === '/arquivos/versoes') return io.json(res, 200, arquivos.historico(usuario, caminho));
    if (caminho === undefined) return io.json(res, 200, arquivos.listar(usuario));
    return io.enviar(res, arquivos.abrir(usuario, caminho, query.versao), config.BLOCO);
  }

  function rotear(req, res) {
    if (!config.CHAVE_ADMIN || config.CHAVE_ADMIN === config.CHAVE_PADRAO) {
      throw erro(503, 'defina a chave de administrador');
    }
    var partes = req.url.split('?');
    var url = partes[0];
    var metodos = metodosDe(url);
    if (!metodos) throw erro(404, 'rota não encontrada');
    if (metodos.indexOf(req.method) < 0) throw erro(405, 'método não permitido', { Allow: metodos.join(', ') });

    var token = (req.headers.authorization || '').replace(/^Bearer /, '');
    if (url === '/usuarios') return criarUsuario(req, res, token);
    if (!token) throw naoAutorizado('informe o token');
    var usuario = usuarios.autenticar(token);
    if (url === '/arquivos' || url === '/arquivos/versoes') {
      return rotearArquivos(req, res, usuario, url, querystring.parse(partes.slice(1).join('?')));
    }
    var rota = ROTA_SAVES.exec(url);
    var emulador = rota[1], jogo = rota[2], versao = rota[3];

    if (req.method === 'PUT') return enviarSave(req, res, saves.iniciarEnvio(usuario, emulador, jogo));
    if (!versao) return io.json(res, 200, saves.listar(usuario, emulador, jogo));
    return io.enviar(res, saves.abrir(usuario, emulador, jogo, versao), config.BLOCO);
  }

  return http.createServer(function (req, res) {
    proteger(res, function () { rotear(req, res); });
  });
}

module.exports = criarServidor;
};

modulos['service.js'] = function (module, require) {
'use strict';

/* Ponto de entrada do serviço em segundo plano da TV. */
var http = require('http');
var config = require('./config');
var criarApp = require('./app');
var discoTv = require('./storage/tv-disk');
var ehLocal = require('./http/local');

var servidor = null;
var app = null;
var motivo = null;
var esperando = [];
var ligado = true;
var abertas = 0;

/* Procura o pendrive e monta a aplicação; quem chega durante a busca aguarda a mesma resposta. */
function procurar(depois) {
  if (esperando.push(depois) > 1) return;
  try {
    tizen.filesystem.listStorages(montar, falhar);
  } catch (e) {
    falhar(e);
  }
}

function montar(discos) {
  var pendrive = discos.filter(function (d) { return d.type === 'EXTERNAL' && d.state === 'MOUNTED'; })[0];
  if (!pendrive) return concluir('pendrive não encontrado');
  try {
    app = criarApp(discoTv(pendrive.label), config);
    concluir(null);
  } catch (e) {
    falhar(e);
  }
}

function falhar(e) { concluir(e.message); }

function concluir(falha) {
  motivo = falha;
  if (falha) console.log(falha);
  esperando.splice(0).forEach(function (depois) { depois(); });
}

function responder(res, status, corpo, cabecalhos) {
  var todos = { 'Content-Type': 'application/json; charset=utf-8' };
  for (var nome in cabecalhos) todos[nome] = cabecalhos[nome];
  res.writeHead(status, todos);
  res.end(JSON.stringify(corpo));
}

/* Estado da API (leitura livre); ligar e desligar só o app na própria TV (endereço local). */
function controlar(req, res) {
  var rota = /^\/servidor(?:\/(ligar|desligar))?$/.exec(req.url);
  if (!rota) return false;
  var metodo = rota[1] ? 'POST' : 'GET';
  if (req.method !== metodo) {
    responder(res, 405, { erro: 'método não permitido' }, { Allow: metodo });
    return true;
  }
  if (rota[1]) {
    var origem = req.socket.remoteAddress;
    if (!ehLocal(origem, req.socket.localAddress)) {
      responder(res, 403, { erro: 'só o app na TV liga e desliga (pedido de ' + origem + ')' },
        { 'Access-Control-Allow-Origin': '*' });
      return true;
    }
    ligado = rota[1] === 'ligar';
  }
  responder(res, 200, { ligado: ligado }, { 'Access-Control-Allow-Origin': '*' });
  return true;
}

/* Sem pendrive ou sem acesso a ele, procura de novo a cada pedido e responde o motivo. */
function atender(req, res) {
  if (controlar(req, res)) return;
  if (abertas > config.MAXIMO_CONEXOES) {
    return responder(res, 503, { erro: 'servidor ocupado, tente de novo' }, { 'Retry-After': '5', Connection: 'close' });
  }
  if (!ligado) return responder(res, 503, { erro: 'servidor desligado' });
  if (app) return app.emit('request', req, res);
  procurar(function () {
    if (app) return app.emit('request', req, res);
    responder(res, 503, { erro: motivo });
  });
}

function escutar() {
  servidor = http.createServer(atender);
  /* Acima do limite responde 503; a reserva é o teto, além do qual a conexão é derrubada. */
  servidor.maxConnections = config.MAXIMO_CONEXOES + config.RESERVA_CONEXOES;
  servidor.on('connection', function (conexao) {
    abertas += 1;
    conexao.on('close', function () { abertas -= 1; });
  });
  servidor.on('error', function (e) {
    console.log(e.message);
    servidor = null;
  });
  servidor.listen(config.PORTA, '0.0.0.0');
}

function parar() {
  if (servidor) servidor.close();
  servidor = null;
  app = null;
  esperando = [];
  ligado = true;
}

module.exports.onStart = function () {
  if (!servidor) escutar();
  if (!app) procurar(function () {});
};
module.exports.onRequest = function () {};
module.exports.onExit = parar;
};

modulos['storage/index-store.js'] = function (module, require) {
'use strict';

/* Índice em memória (leitura O(1)), gravado no disco a cada alteração.
   A cópia index.bak cobre uma gravação interrompida. */
var ARQUIVOS = ['index.json', 'index.bak'];

function vazio() { return { usuarios: {}, saves: {} }; }

function ler(disco) {
  var existe = false;
  for (var i = 0; i < ARQUIVOS.length; i++) {
    if (!disco.existe(ARQUIVOS[i])) continue;
    existe = true;
    try {
      return JSON.parse(disco.ler(ARQUIVOS[i]).toString('utf8'));
    } catch (e) { /* tenta a próxima cópia */ }
  }
  /* Nunca substitui um índice ilegível por um vazio. */
  if (existe) throw new Error('índice corrompido');
  return vazio();
}

function criarIndice(disco) {
  var dados = ler(disco);
  return {
    dados: dados,
    salvar: function () {
      var conteudo = Buffer.from(JSON.stringify(dados));
      ARQUIVOS.forEach(function (nome) { disco.gravar(nome, conteudo); });
    }
  };
}

module.exports = criarIndice;
};

modulos['storage/tv-disk.js'] = function (module, require) {
'use strict';

/* Adaptador do pendrive usando a API de arquivos do Tizen. */
function discoTv(raiz) {
  function caminho(nome) { return raiz + '/' + nome; }
  function abrir(nome, modo) { return tizen.filesystem.openFile(caminho(nome), modo); }

  function escritor(nome) {
    var arquivo = abrir(nome, 'w');
    return {
      escrever: function (bloco) { arquivo.writeData(new Uint8Array(bloco)); },
      fechar: function () { arquivo.close(); }
    };
  }

  function leitor(nome) {
    var arquivo = abrir(nome, 'r');
    return {
      ler: function (maximo) { return Buffer.from(arquivo.readData(maximo)); },
      fechar: function () { arquivo.close(); }
    };
  }

  return {
    existe: function (nome) { return tizen.filesystem.pathExists(caminho(nome)); },
    ler: function (nome) {
      var arquivo = abrir(nome, 'r');
      try { return Buffer.from(arquivo.readData()); } finally { arquivo.close(); }
    },
    gravar: function (nome, conteudo) {
      var arquivo = escritor(nome);
      try { arquivo.escrever(conteudo); } finally { arquivo.fechar(); }
    },
    remover: function (nome) { tizen.filesystem.deleteFile(caminho(nome)); },
    escritor: escritor,
    leitor: leitor
  };
}

module.exports = discoTv;
};

  var cache = {};
  function resolver(origem, pedido) {
    var partes = origem.split('/').slice(0, -1);
    pedido.split('/').forEach(function (parte) {
      if (parte === '..') partes.pop();
      else if (parte !== '.') partes.push(parte);
    });
    return partes.join('/') + '.js';
  }
  function carregar(id) {
    if (!cache[id]) {
      cache[id] = { exports: {} };
      modulos[id](cache[id], function (pedido) {
        return pedido.charAt(0) === '.' ? carregar(resolver(id, pedido)) : nativo(pedido);
      });
    }
    return cache[id].exports;
  }

  var api = carregar('service.js');
  if (hospedeiro) {
    Object.keys(api).forEach(function (nome) { hospedeiro.exports[nome] = api[nome]; });
  }
  /* No Tizen 9 o servidor precisa subir assim que o arquivo carrega. */
  api.onStart();
}(require, typeof module !== 'undefined' ? module : null));
