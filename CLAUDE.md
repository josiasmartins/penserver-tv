# Contexto do projeto (continuação de uma conversa no chat)

Responder em português do Brasil.
Sempre mostrar a raiz do projeto (árvore de arquivos) para acompanhar os arquivos em tempo real.

## O que é
PenServer TV: servidor de saves na TV Samsung QLED 43" (modelo QN43QEF1AGXZD, linha 2025, provavelmente Tizen 9), gravando em um pendrive de 32 GB.
A API é consumida de fora da TV. Os dados são separados por usuário (há endpoint para criar usuário).
Deve atender os saves dos emuladores do Aurora (github.com/josiasmartins/aurora-launcher).

O servidor e a API rodam somente na TV. O usuário não roda nada no PC como servidor, apenas consome a API.

## Exigências
Código muito organizado, boas práticas, alto desempenho e testes automatizados de todas as funcionalidades.
README em inglês. `npm run coverage` exige 100% (Node 22.8+).

## Situação
- O código do servidor fica em src/service; `npm run build` gera tv/service/service.js (arquivo único, exigência do Tizen 9).
- Validado na TV real (Tizen 10): instalação, porta 8099, serviço em segundo plano e escrita no pendrive. O ID do serviço só aceita um ponto.
- Pendente: pendrive conectado depois do início do serviço não é detectado.
- Publicado em github.com/josiasmartins/penserver-tv (público), com as releases v1.0.0 e v1.1.0 (API por arquivo, para o Aurora).
- Trocar `CHAVE_ADMIN` em tv/service/service.js (na cópia de instalação) antes de instalar, sem enviar a chave real ao GitHub.
- Em aberto: acesso só em casa ou também pela internet; integração com o Aurora (falta o lado do aurora-launcher: destino PenServer).
