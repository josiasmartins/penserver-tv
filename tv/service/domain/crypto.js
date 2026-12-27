'use strict';

var crypto = require('crypto');

function sha256(texto) { return crypto.createHash('sha256').update(texto).digest('hex'); }
function aleatorio(bytes) { return crypto.randomBytes(bytes).toString('hex'); }
function novoHash() { return crypto.createHash('sha256'); }

module.exports = { sha256: sha256, aleatorio: aleatorio, novoHash: novoHash };
