# Backlog — Império de Bolso

Etapas conforme `docs/PROMPT_MESTRE_CODEX.md`. Marque `[x]` só com teste executado.

## Etapa 0 — Fundação
- [x] Inventário do ambiente macOS (Godot, JDK, Android SDK/NDK, Xcode, Node, Docker) — `docs/SETUP.md`
- [x] Monorepo `game/ backend/ shared/contracts/ infrastructure/ docs/ .github/workflows/`
- [x] `AGENTS.md`, `CLAUDE.md`, ADRs 0001–0003, `DECISOES.md`, `OPEN_QUESTIONS.md`
- [x] Docker Compose local (PostgreSQL 17 + API opcional) e Dockerfile da API
- [x] Prettier + typecheck no backend; executor de testes no Godot
- [x] CI GitHub Actions (backend + jogo) — escrito; **roda só após o primeiro push**
- [ ] Branch `develop` no remoto (aguarda autorização de push)
- [ ] Build mínimo instalável Android (APK debug) e iOS (Xcode + iPhone) — ver bloqueios
- [ ] Landing provisória "Em breve" (Next.js)

## Etapa 1 — Primeira fatia jogável
- [x] Prisma: players, wallets, ledger, business_definitions, player_businesses, idempotency
- [x] `POST /auth/guest` (criar/retomar convidado, JWT curto)
- [x] `GET /player/state`, `GET /businesses`
- [x] `POST /businesses/purchase`, `/businesses/upgrade`, `/production/collect`
- [x] Testes: saldo insuficiente, duplicação, concorrência, idempotência, tempo forjado
- [x] Godot: cidade isométrica com 10 lotes, saldo, compra, upgrade, coleta via API
- [x] Arte piloto Higgsfield integrada (carrinho ×3 níveis, grama, asfalto, calçada, árvore, banco, vendedor)
- [x] ~~Arte piloto v1~~ substituída pela direção visual v2 (ADR 0004)
- [x] Mockups da tela (A/B/D escolhidos) e arte da Ilha da Praia (4 negócios × 3 níveis, UI, personagens)
- [x] Cena da Ilha jogável: bolha de coleta, "+N", clientes andando, interface do mockup B
- [x] Aprovação visual da Ilha pelo titular ("até melhor do que imaginei")
- [x] Coleta pela moeda sem abrir painel; menus Construir/Mapa no padrão do jogo
- [x] Fase 2: Cidade-maquete (mockup D) com os 6 negócios + desbloqueio no servidor + Mapa
- [ ] Loja, Perfil e Configurações (hoje "em breve")
- [x] Construir: só o mapa atual e só o que falta construir (pedido do titular)
- [ ] Rate limiting na API (`@fastify/rate-limit`)

## Etapa 2 — MVP gameplay
- [x] Ajudantes (gerentes): contratação, custo no catálogo e liquidação automática
- [x] Ganhos offline até 4h (clamp, carry_ms) + tela "Bem-vindo de volta!"
- [x] Testes de relógio adulterado, falha de rede e retomada
- [x] Tutorial (< 5 min) com seta, deduzido do estado do servidor
- [x] Reconexão automática com aviso; comandos repetem com a mesma chave
- [x] Prédios reagem visualmente ao nível (3 artes por negócio)
- [x] Sons, efeitos e música de fundo (CC0: Kenney + OpenGameArt) com liga/desliga nas Configurações
- [ ] Confirmar com o titular o preço dos ajudantes
- [x] Tela Ajudantes (ver e contratar por mapa) e AFK por mapa (ADR 0006)
- [x] Arte própria dos ajudantes (1 por negócio) e ícone do botão Ajudantes

## Etapa 3 — Retenção
- [x] Missões diárias (3), conquistas simples, ranking semanal (ADR 0007)
- [x] Eventos de analytics (§13) e tabela `analytics_events`
- [x] Painel admin React mínimo (`admin/`), somente leitura, Docker + CI
- [x] Reivindicação de prêmios idempotente + testes de integração
- [ ] Ícones definitivos de Missões, Ranking e Diamante (hoje placeholder em código)
- [ ] Prêmios de fim de semana do ranking; amigos e "batalha de impérios"
- [x] Editar nome do jogador uma vez, com validação e palavras bloqueadas (moderação no admin: futuro)
- [x] Vender o império zera a pontuação da semana e renova as missões não resgatadas (ADR 0027)
- [x] Conta da equipe fora do ranking, ligada no painel admin (ADR 0027)
- [x] Marcar a conta do iPhone de desenvolvimento como equipe no admin de produção (titular, 2026-10-19)

## Etapa 4 — Monetização sandbox
- [x] Loja: **auto-coleta no mapa aberto** (diamantes 24h/7d e Passe VIP — ADR 0008)
- [x] Loja: **coleta antecipada** (15 min grátis com anúncio "Hoje: x/5", 1 h e 4 h com diamantes)
- [x] Passe VIP: recompensa diária de diamantes
- [x] Anúncio recompensado para dobrar o AFK ao voltar (conversa original) — sandbox
- [x] Contratos de anúncios (sessão + SSV assinado) e compras (verificação, recibo, revogação, restauração) com mocks
- [x] StoreKit 2 no iPhone (ADR 0022) — falta o contrato de apps pagos da Apple
- [x] Plugin AdMob no iPhone + anúncios por plataforma (ADR 0023) — falta a conta AdMob da empresa
- [ ] Integrar plugins reais: AdMob no Android, Google Play Billing (bloqueado: contas)
- [x] Verificador Apple (JWS) + App Store Server Notifications V2 (estorno)
- [ ] Verificador Google + RTDN
- [x] Exclusão de conta no jogo e na API (LGPD, ADR 0009)
- [x] Link web de exclusão de conta (landing) — informado na segurança dos dados do Play
- [x] Apple: versão 1.0.0 enviada para revisão (fora da UE)
- [x] Google Play: Produção 1.0.0 enviada para revisão (fora da UE)
- [x] Apple 1.0.1 enviada (build 8, loja paga, login Apple, capturas 6,3" e iPhone Duo, SDK AdMob)
- [x] Pacotes promocionais (ADR 0024) — servidor, 20 produtos na Apple, coluna no jogo
- [x] 1.0.2 enviada (build 10 + 20 pacotes) — aguardando revisão da Apple
- [ ] Ligar anúncios no iPhone (`ADS_PLATFORMS=ios`) quando o AdMob aprovar o app
- [ ] Vincular conta convidada a Google/Apple (`/auth/link`) para recuperar sem o Backup do Android
- [ ] Consentimento (UMP/LGPD), ATT no iOS, app-ads.txt
- [x] ADR do plugin AdMob/IAP para Godot com bloqueio explícito (ADR 0008)
- [x] `POST /purchases/verify`, `GET /store/catalog`

## Etapa 5 — Beta Android
- [ ] Keystore de release (fora do Git), AAB assinado, teste em aparelho real
- [ ] Deploy staging no Dockploy, backups e restauração testada
- [ ] QA, segurança, teste fechado

- [x] Android 1.0.3 na produção (enviada para revisão em 2026-10-24)
- [x] Loja do Google Play no jogo + verificação no servidor (ADR 0028)
- [x] AdMob no Android (app + bloco premiado com SSV)
- [x] Conta de comerciante (titular) e produtos no Play Console (25 ativos, 2026-10-24)
- [ ] Validar a conta bancária do Play Console (depósito de teste)
- [x] Conta de serviço do Google Cloud (chave + convite no Play Console)
- [ ] `GOOGLE_PLAY_SERVICE_ACCOUNT` + `PURCHASES_PLATFORMS=ios,android` no Dokploy (titular)
- [ ] 1.0.5 no teste interno e na produção (revisão do Google; conferir relatório de pré-lançamento)
- [ ] Reembolsos do Google (RTDN / voided purchases)

## Etapa 6 — Versão completa (após validação)
- [x] V1.1 Prestígio "Vender o império" (ADR 0011) e bairros novos (porto, centro — ADR 0010)
- [x] V1.2a Idiomas inglês e espanhol no jogo (ADR 0012)
- [x] Aceleradores de velocidade (ADR 0013) e Turbo na Loja
- [x] Retenção: calendário de 7 dias, baú das missões, ligas semanais, ranking de estrelas,
      evento de fim de semana, missões por fase (ADR 0014)
- [x] Mapas 5–8 com 24 negócios novos (ADR 0016) · iPad habilitado
- [x] Contas vinculadas no servidor + tela (ADR 0015)
- [x] Login com Apple (iOS) no Perfil (ADR 0022)
- [x] Login nativo Google (Android) — ADR 0032 (SHA-1 da Play corrigida em 2026-10-25)
- [x] 20 mapas e 12 negócios por mapa (ADR 0034) · dinheiro sem teto (ADR 0033)
- [x] Publicar servidor + site dos 20 mapas quando a 1.1.0 estiver nas duas lojas
      (`MIN_APP_VERSION_IOS/ANDROID=1.1.0`)
- [x] 1.2.0 (ADR 0035): mapa novo só com o atual no nível máximo, evolução ×3, ajudantes com
      nível, estrelas de evolução, temporada de 20 dias, desafios da semana, anúncios 10/24 h,
      convide amigos, mapa 2D com ilhas ligadas, aba Progresso no painel
- [x] Enviar a 1.2.0 às duas lojas (2026-11-27)
- [x] 1.2.1 (2026-11-28): mapas 21–25, diamante por evolução, evoluções à prova de fechar o jogo, site atualizado
- [x] Painel v4 (2026-11-28): visão geral, jogadores, economia e receita redesenhados
- [x] iOS 1.2.2 (build 21) enviado em 2026-11-29: iPhone sem aviso de consentimento e anúncios
      não personalizados (Apple 5.1.2); anúncio testado no aparelho pelo titular
- [x] `MIN_APP_VERSION_ANDROID` = 1.2.1 (2026-11-29, Android 1.2.1 publicado para todos)
- [x] Apple aprovou a 1.2.2 (2026-11-30, no ar na App Store); `MIN_APP_VERSION_IOS` = 1.2.2
- [x] Eventos de datas comemorativas (ADR 0036): servidor, painel com lembretes, jogo 1.3.0 e arte do Natal
- [x] 1.3.0 aprovada nas duas lojas; `MIN_APP_VERSION_IOS/ANDROID` = 1.3.0
- [ ] Ligar o Natal no painel (titular)
- [ ] Arte das cidades para Carnaval, Páscoa, Festa Junina e Halloween (hoje só efeito animado)
- [x] Lembretes no celular (ADR 0037) no código
- [ ] Testar os lembretes no iPhone e publicar a 1.3.1 nas lojas
- [ ] Compartilhar convite pela folha nativa do celular (hoje copia o texto)
- [ ] V1.2b Passe de temporada e cosméticos
- [ ] Fichas das lojas e políticas em inglês/espanhol (lançamento fora do Brasil)
- [ ] V1.3 Amigos, visitas e compartilhamento (depende de vincular conta Google/Apple)
- [ ] V2.0 Imóveis, cadeias produtivas, corporações e LiveOps
Prestígio, bairros, 50+ negócios, imóveis, eventos, temporadas, passe, cosméticos, social,
idiomas e LiveOps — divididos em versões com critérios de aceite próprios.
