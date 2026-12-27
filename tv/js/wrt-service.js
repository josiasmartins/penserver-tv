/* Tizen 9 em diante: o serviço é iniciado pelo módulo wrt:service. */
import { Service } from 'wrt:service';

const estado = document.getElementById('estado');
try {
  new Service('PenSrv0001.PenServerTV.service').start();
  estado.textContent = 'Serviço solicitado';
} catch (e) {
  estado.textContent = 'Erro ao iniciar: ' + e.message;
}
