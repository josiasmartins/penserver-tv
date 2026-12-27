/* Lê hardware, armazenamento e uso da TV. O que a TV não informar vira null. */
(function (root) {
  'use strict';

  function tentar(funcao) {
    try {
      var valor = funcao();
      return valor === undefined || valor === '' ? null : valor;
    } catch (e) {
      return null;
    }
  }

  function propriedade(env, id, pronto) {
    try {
      env.tizen.systeminfo.getPropertyValue(id, pronto, function () { pronto(null); });
    } catch (e) {
      pronto(null);
    }
  }

  function propriedades(env, ids, pronto) {
    var valores = {};
    var faltam = ids.length;
    ids.forEach(function (id) {
      propriedade(env, id, function (valor) {
        valores[id] = valor || {};
        faltam -= 1;
        if (!faltam) pronto(valores);
      });
    });
  }

  function memoria(env) {
    var total = tentar(function () { return env.tizen.systeminfo.getTotalMemory(); });
    var livre = tentar(function () { return env.tizen.systeminfo.getAvailableMemory(); });
    return total && livre !== null ? { total: total, livre: livre } : null;
  }

  function hardware(env, pronto) {
    function capacidade(nome) {
      return tentar(function () { return env.tizen.systeminfo.getCapability('http://tizen.org/' + nome); });
    }
    function produto(metodo) { return tentar(function () { return env.webapis.productinfo[metodo](); }); }
    var ids = ['BUILD', 'DISPLAY', 'NETWORK', 'WIFI_NETWORK', 'ETHERNET_NETWORK'];
    propriedades(env, ids, function (p) {
      var tela = p.DISPLAY;
      var ram = memoria(env);
      pronto({
        modelo: produto('getRealModel') || p.BUILD.model,
        fabricante: p.BUILD.manufacturer,
        firmware: produto('getFirmware') || p.BUILD.buildVersion,
        tizen: capacidade('feature/platform.version'),
        arquitetura: capacidade('feature/platform.core.cpu.arch'),
        nucleos: tentar(function () { return env.navigator.hardwareConcurrency; }),
        memoria: ram && ram.total,
        resolucao: tela.resolutionWidth ? tela.resolutionWidth + ' × ' + tela.resolutionHeight : null,
        rede: p.NETWORK.networkType,
        ip: p.ETHERNET_NETWORK.ipAddress || p.WIFI_NETWORK.ipAddress,
        sinal: p.WIFI_NETWORK.signalStrength
      });
    });
  }

  function armazenamento(env, pronto) {
    propriedade(env, 'STORAGE', function (dados) {
      pronto(((dados && dados.units) || []).filter(function (u) { return u.capacity > 0; }));
    });
  }

  /* Uma amostra para o monitor: processador (0 a 1) e memória. */
  function uso(env, pronto) {
    propriedade(env, 'CPU', function (cpu) {
      pronto({ cpu: cpu && typeof cpu.load === 'number' ? cpu.load : null, memoria: memoria(env) });
    });
  }

  var api = { hardware: hardware, armazenamento: armazenamento, uso: uso };
  /* node:coverage ignore next 2 */  // caminho do navegador, testado em browser.test.js
  if (typeof module !== 'undefined') module.exports = api;
  else (root.Saves = root.Saves || {}).info = api;
}(this));
