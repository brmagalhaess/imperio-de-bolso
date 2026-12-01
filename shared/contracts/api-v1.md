# Contrato da API v1

Base: `/api/v1`. JSON UTF-8. Datas em UTC ISO 8601 (`2026-01-01T12:00:00.000Z`).
Implementação: `backend/src/routes/v1.ts`. Testes: `backend/test/api.test.ts`.

## Convenções

- **Valores monetários são strings** (`"coins": "1500"`): saldos são BIGINT e não cabem com
  segurança em `double` (Godot/JS). Contagens pequenas (nível, segundos) são números.
- **Autenticação:** `Authorization: Bearer <accessToken>` em todas as rotas exceto `/auth/guest`.
  Token JWT curto (padrão 1h). Ao receber 401, o cliente reautentica com as credenciais salvas.
- **Comandos econômicos** (`POST` de compra, upgrade, coleta) exigem `Idempotency-Key`
  (8–128 caracteres `[A-Za-z0-9_-]`). Mesmo key + mesmo corpo → mesma resposta, sem reexecutar.
  Mesmo key + corpo diferente → `422 IDEMPOTENCY_KEY_REUSED`. Reenvie a **mesma** chave em
  novas tentativas após falha de rede.
- **Erros:** `{ "error": { "code": "...", "message": "...", "details": { ... } } }`.
  O cliente decide o texto pelo `code`; `message` é apenas referência.
- O servidor ignora campos não documentados no corpo (o cliente não informa tempo nem saldo).

## Endpoints

### `GET /health` (fora do prefixo)
`200 { status: "ok", serverTime }`

### `POST /auth/guest`
Corpo vazio → cria conta convidada (100 moedas). Corpo `{ guestId, guestSecret }` → retoma.
- `201` (nova) / `200` (retomada):
  `{ playerId, guestId, guestSecret?, accessToken, tokenType: "Bearer", expiresIn }`
  — `guestSecret` só vem na criação; o cliente deve guardá-lo.
- `401 INVALID_GUEST_CREDENTIALS`, `400 VALIDATION_ERROR`

### `GET /player/state`
`200 PlayerState`:
```json
{
  "player": { "id": "uuid", "displayName": "Empreendedor 1234", "tutorialCompleted": false },
  "wallet": { "coins": "100", "gems": "0" },
  "businesses": [Business, "... (10)"],
  "districts": [
    { "id": "praia", "unlocked": true, "requires": null },
    { "id": "cidade", "unlocked": false, "requires": "praia" }
  ],
  "serverTime": "ISO"
}
```

`Business`:
```json
{
  "slug": "agua", "name": "Carrinho de Água", "sortOrder": 1, "district": "praia",
  "cost": "100", "cycleSeconds": 10,
  "owned": true, "level": 1, "maxLevel": 100,
  "profitPerCycle": "10", "nextUpgradeCost": "115",
  "cycleStartedAt": "ISO|null", "cycleEndsAt": "ISO|null",
  "ready": false, "secondsRemaining": 7,
  "managed": false, "automatic": false, "managerCost": "150", "pendingAmount": "0"
}
```
Catálogo: 234 negócios em 20 mapas (6 na praia, 12 nos demais — ADR 0034); a lista completa está em
`backend/src/economy/catalog.ts`. `districts` traz os 20 mapas em ordem; um mapa está liberado com
o anterior completo ou quando o jogador já tem negócio nele.

Não comprado: `owned: false`, `level: 0`, `profitPerCycle` do nível 1, `nextUpgradeCost: null`.

### `GET /businesses`
`200 { businesses: Business[], serverTime }`

**Auto-coleta ao vivo:** com auto-coleta ativa (Loja/VIP) e presença recente, comprar, melhorar
e contratar pagam antes os ciclos já completos dos ajudantes do mapa aberto (`production_auto`
no ledger) — o saldo usado é o mesmo que o jogo mostra (ele soma `pendingAmount` e os ciclos
locais dos negócios `automatic` do mapa aberto).

### `POST /businesses/purchase` — `Idempotency-Key`
Corpo `{ businessSlug }`. Debita `cost`, cria o negócio no nível 1 e inicia o primeiro ciclo.
- `201 { purchased, state: PlayerState }`
- `409 INSUFFICIENT_FUNDS { required, available }`, `409 BUSINESS_ALREADY_OWNED`,
  `409 DISTRICT_LOCKED { district, requires }` (falta comprar todos os negócios do distrito
  anterior), `404 BUSINESS_NOT_FOUND`

### `POST /businesses/upgrade` — `Idempotency-Key`
`{ businessSlug, times? }` — `times` (1–100) sobe até N níveis numa transação, parando quando o
saldo acaba (o 1º precisa caber); resposta com `level` e `levels` (quantos entraram).
Corpo `{ businessSlug }`. Custo para o nível n: `round(cost × 1,15^(n−1))`.
- `200 { upgraded, level, state }`
- `409 INSUFFICIENT_FUNDS`, `409 BUSINESS_NOT_OWNED`, `409 MAX_LEVEL_REACHED`, `404`

### `POST /production/collect` — `Idempotency-Key`
Corpo `{ businessSlug? }` — sem slug coleta todos os prontos. Sem gerente, cada negócio
acumula **no máximo 1 ciclo**; a coleta credita `profitPerCycle` e reinicia o ciclo.
- `200 { collected: [{ slug, amount }], total, state }`
- `409 PRODUCTION_NOT_READY { slug, secondsRemaining }`, `409 NOTHING_TO_COLLECT`,
  `409 BUSINESS_NOT_OWNED`, `404`

### `POST /managers/hire` — `Idempotency-Key`
Corpo `{ businessSlug }`. Cobra `managerCost`. No mapa aberto o negócio segue manual e o ajudante
produz quando o jogador sair; fora do mapa já começa a produzir AFK.
- `200 { hired, state }`
- `409 BUSINESS_NOT_OWNED`, `409 MANAGER_ALREADY_HIRED`, `409 INSUFFICIENT_FUNDS`, `404`

### `POST /presence` — `Idempotency-Key`
Corpo `{ district }` (`praia` | `cidade` | `porto` | `centro`). Chamar ao abrir o jogo, ao trocar de mapa e a cada
~15 s. Sem sinal por 45 s o jogador conta como fora do mapa desde o último sinal (ADR 0006).
Ao entrar num mapa, paga o AFK dos negócios com ajudante dele (`clamp(agora − saída, 0, 4h)` +
sobra) e eles voltam ao ciclo manual; o mapa deixado passa a produzir AFK.
- `200 { district, returned, settled: [{ slug, cycles, amount }], total, elapsedSeconds, capped,
  capSeconds, state }` — `returned: false` quando o jogador já estava no mapa.
- `404 DISTRICT_NOT_FOUND`
Negócio com `automatic: true` (AFK ou auto-coleta) não tem bolha; `pendingAmount` é o AFK ainda
não pago (só leitura). `POST /production/collect` nele → `409 MANAGER_ACTIVE`. Melhorar liquida
antes de subir de nível. `player.currentDistrict` e `player.autoCollect` vêm no estado.

### `POST /tutorial/complete`
Sem Idempotency-Key (não mexe em saldo); idempotente. `200 PlayerState` com
`player.tutorialCompleted: true`.

### `GET /missions`
`200 { day, resetsAt, missions: [{ id, template, title, titleTemplate, target, progress, completed,
claimed, rewardCoins, rewardGems }], serverTime }` — 3 missões do dia (Brasília), criadas na 1ª
consulta. Missões por fase do jogador (número de negócios): alvos crescem; "colete" só para quem
tem moeda para tocar; construir/contratar só se der para pagar em até 30 min de renda; no máximo
uma de faturar por dia. Modelos: `collect_times`, `earn_coins`, `earn_big`, `upgrade_times`,
`buy_business`, `hire_helper`, `afk_collect`, `visit_city`, `watch_ads`. `title` vem pronto em pt-BR; `titleTemplate` traz o modelo com `{n}` (ex.: "Fature {n}
moedas"), que o cliente traduz e preenche com `target` no formato do idioma (V1.2).

Textos de catálogo (nomes de negócios, títulos/descrições de conquistas, itens da Loja) seguem em
pt-BR e servem de chave de tradução no cliente (`game/i18n/translations.csv`).

### `POST /missions/claim` — `Idempotency-Key`
Corpo `{ missionId }`. `200 { claimed, missions, state }`. `409 MISSION_NOT_COMPLETED`,
`409 MISSION_ALREADY_CLAIMED`, `404 MISSION_NOT_FOUND` (de outro jogador ou de outro dia).

### `GET /achievements`
`200 { achievements: [{ id, title, description, rewardGems, progress, target, unlocked, claimed }] }`.

### `POST /achievements/claim` — `Idempotency-Key`
Corpo `{ achievementId }`. `200 { claimed, achievements, state }`. `409 ACHIEVEMENT_LOCKED`,
`409 ACHIEVEMENT_ALREADY_CLAIMED`, `404 ACHIEVEMENT_NOT_FOUND`.

### `GET /leaderboard`
`200 { week: { start, end }, entries: [{ rank, displayName, score, isMe }], me, serverTime }` —
faturamento de produção na semana (segunda 00:00 Brasília), top 50; `me` é null se o jogador
não faturou na semana.

### `POST /analytics/events`
Corpo `{ events: [{ name, props? }] }` (1–20). Nomes permitidos: `tutorial_started`,
`tutorial_step`, `tutorial_skipped`, `screen_view`, `crash`. `202 { accepted }`.

### Loja, compras e anúncios (ADR 0008)
- `GET /store/catalog?district=praia` → `{ sandbox, district, items (coleta antecipada com
  `estimateCoins`; anúncio com `usedToday`/`dailyLimit`;
  `dailyLimit` ≥ 1000 = sem limite na prática, o cliente não mostra a contagem), entitlements: { autoCollectUntil, vipUntil,
  vipDailyGems, vipDailyClaimed }, serverTime }`.
- `POST /vip/daily` — `Idempotency-Key`. `{}` → `200 { gems, state }`. `409 VIP_REQUIRED`,
  `409 VIP_DAILY_CLAIMED`.
- `POST /store/buy` — `Idempotency-Key`. `{ itemId, district?, times? }` (`times` 1–50: compra
  até N do mesmo item numa transação, parando nos diamantes; resposta com `times`) (auto-coleta/turbo com
  diamantes) → `200 { bought, autoCollectUntil? | coins?, state }`. `409 INSUFFICIENT_FUNDS`,
  `409 NOTHING_TO_BOOST`, `404 STORE_ITEM_NOT_FOUND`.
- `GET /store/catalog` também traz `offers` (ADR 0024): até 5 pacotes `{ id, productId, title,
  priceBRL, icon, kind: starter|weekly|holiday, gems, autoCollectHours, turboHours, boostHours,
  endsAt|null }` (vazio sem compras na plataforma; some o que já foi comprado nesta vitrine).
- `POST /purchases/verify` — `Idempotency-Key`. `{ store: mock|google|apple, productId,
  purchaseToken, district? }` (pacote: entrega diamantes + auto-coleta + turbo + produção no mapa;
  resposta com `coins` quando há produção na hora) → `201 { receipt, product, gems, state }` (recibo repetido: `200 { duplicate }`).
  `409 PURCHASE_OWNED_BY_OTHER`, `422 PURCHASE_INVALID`, `404 PRODUCT_NOT_FOUND`,
  `403 MOCK_DISABLED`, `501 STORE_NOT_CONFIGURED` (google/apple até as contas existirem).
- `POST /purchases/restore` → `{ purchases, activeSubscriptions }`.
- `POST /ads/start` — `Idempotency-Key`. `{ placement: ad_boost|offline_double, district?,
  platform?: ios|android|other }` → `201 { sessionId, rewardCoins, expiresAt }`.
  `409 AD_DAILY_LIMIT`, `409 AD_NOT_AVAILABLE`, `409 ADS_DISABLED` (anúncios desligados para a
  plataforma — ADR 0023: `ADS_PLATFORMS=ios` liga só no iPhone).
- O catálogo traz `adsEnabled` (por `platform`, como `purchasesEnabled`) e `adsMode`
  (`admob` = anúncio real confirmado pelo SSV; `mock` = anúncio de teste + `/ads/mock-complete`).
  Com AdMob o cliente manda o `sessionId` no `custom_data` do SSV e tenta o `/ads/claim` de novo
  enquanto vier `AD_NOT_VERIFIED` (a confirmação do Google chega em segundos).
- `GET /ads/ssv` (Google, sem login, assinatura ECDSA) → `200 { verified }` · `400 SSV_INVALID`.
- `POST /ads/claim` — `Idempotency-Key`. `{ sessionId }` → `200 { claimed, coins, state }`.
  `409 AD_NOT_VERIFIED`, `409 AD_ALREADY_CLAIMED`.
- Somente modo mock: `POST /ads/mock-complete { sessionId }`, `POST /purchases/mock/refund
  { transactionId }` (simula reembolso da loja).
`player` no estado ganha `autoCollectUntil` e `vipUntil`.

### `POST /player/name`
`{ displayName }` → `200 PlayerState` (`player.canChangeName: false`). Uma vez por conta.
`422 NAME_INVALID`, `422 NAME_NOT_ALLOWED`, `409 NAME_TAKEN`, `409 NAME_ALREADY_CHANGED`.

### `GET /prestige` · `POST /prestige` (ADR 0011)
`GET` → `{ stars, bonusPercent, count, earnedSinceLast, starsToGain, nextBonusPercent, requires,
totalBusinesses, ownedBusinesses, hiredHelpers, requirementMet, available }` — `requires` =
`"imperio_completo"`: negócios e ajudantes dos 8 primeiros mapas, até o Centro Espacial (rev. 2026-10-25, ADR 0034; `totalBusinesses` conta só esses). `POST` (comando, `Idempotency-Key`) vende o império →
`200 { gained, prestige, state }`; `409 PRESTIGE_NOT_AVAILABLE` sem a cidade completa ou sem
estrela a ganhar. `PlayerState.player` ganha `prestigeStars` e `prestigeBonusPercent`; o
`profitPerCycle` dos negócios já vem com o bônus.

### `POST /player/delete`
`{ confirm: "EXCLUIR" }` → `200 { deleted: true }`. Irreversível (ADR 0009): apaga jogador,
carteira, ledger, negócios, missões, conquistas, anúncios e eventos. Recibos/assinaturas ficam
sem dono. Depois disso o token e as credenciais de convidado respondem `401`.
`400 VALIDATION_ERROR` sem a confirmação exata.

`POST /purchases/verify` de uma **assinatura** cujo recibo ficou sem dono (conta excluída) →
`200 { relinked: true, receipt, state }`; recibo de diamantes nessa situação →
`409 PURCHASE_OWNED_BY_OTHER`.

Qualquer rota: `429 RATE_LIMITED` `{ retryAfterSeconds }` acima do limite por IP.

### Admin — `/api/admin/*` (fora do `/api/v1`)
`Authorization: Bearer <ADMIN_TOKEN>`; desligado sem token. Somente leitura:
`GET /overview`, `GET /players?search&limit`, `GET /players/:id`, `GET /events?name&limit`.

### Aceleradores (ADR 0013)
Cada negócio em `PlayerState.businesses[]` traz `cycleSeconds` **efetivo** (pode ter decimais),
`baseCycleSeconds` (catálogo) e `speedPercent` (100 = normal): ajudante +25, marcos de nível
10/25/50/75/100 +50 cada, Passe VIP +50, Turbo +100. `player.turboUntil` (ISO ou null).
Loja: itens `turbo_1h` (10 💎), `turbo_4h` (30 💎), `turbo_24h` (120 💎), `kind: "turbo"`,
em `POST /store/buy` → `200 { bought, turboUntil, state }` (soma tempo se já ativo).

### Retenção (ADR 0014)
- `GET /daily-reward` → `{ day (1–7), claimedToday, rewards: [{ day, coins|null, gems,
  turboMinutes }], serverTime }`. `POST /daily-reward/claim` — `Idempotency-Key` →
  `{ claimed, reward, state }`; `409 DAILY_REWARD_CLAIMED`. Faltar um dia volta ao dia 1.
- `GET /missions` traz `chest: { gems, turboMinutes, progress, target, available, claimed }`.
  `POST /missions/chest` — `Idempotency-Key` → `{ chest, state }`; `409 MISSION_CHEST_LOCKED`,
  `409 MISSION_CHEST_CLAIMED`.
- `GET /event` → `{ active: false }` ou `{ active, id, district, profitMultiplier: 2, endsAt,
  target, progress, prizeGems, completed, claimed }` (sexta 00:00 → segunda 00:00, Brasília;
  a primeira consulta inscreve o jogador e fixa mapa e meta). `POST /event/claim` —
  `Idempotency-Key`; `409 EVENT_NOT_ACTIVE | EVENT_GOAL_NOT_REACHED | EVENT_ALREADY_CLAIMED`.
- `GET /leaderboard` ganha `league: { tier (0–4), name, size, promote, demote, entries, me }`
  (Bronze, Prata, Ouro, Platina, Diamante). `GET /leaderboard/stars` → `{ entries, me }` com
  `score` = estrelas de prestígio.

### Pódio semanal (ADR 0017)
- `GET /leaderboard` traz `prizes: { semana: [100, 60, 30], liga: [30, 20, 10] × (nível+1) }`.
- `GET /rewards/weekly` → `{ pending: [{ week, kind: semana|liga, rank, league|null, gems }] }`
  (confere a semana anterior na primeira visita). `POST /rewards/weekly/claim` `{ week, kind }` —
  `Idempotency-Key` → `{ claimed, state }`; `404 WEEKLY_REWARD_NOT_FOUND`, `409 WEEKLY_REWARD_CLAIMED`.

### Contas vinculadas (ADR 0015)
- `GET /auth/identities` → `{ linked: ["google"|"apple"], available: [...] }`.
- `POST /auth/link` `{ provider: google|apple, idToken }` → mesmo formato. `401
  INVALID_ID_TOKEN`, `409 IDENTITY_IN_USE | ALREADY_LINKED`, `503 LINK_NOT_CONFIGURED`.
- `POST /auth/social` (sem login, limite de autenticação) `{ provider, idToken }` → `{ playerId,
  guestId, guestSecret, accessToken, tokenType, expiresIn }` com segredo novo (o aparelho antigo
  deixa de entrar sozinho). `404 IDENTITY_NOT_FOUND`.

### Ainda não implementados (docs/README.md §11)
`GET /config`; login nativo Google/Apple no jogo (plugins — depende das contas das lojas).

## Denúncia de nome (2026-10-15, ADR 0020)

`POST /players/report` `{ playerId }` → `202 { reported: true }`. Uma denúncia por jogador e alvo;
`422 REPORT_SELF`, `404 PLAYER_NOT_FOUND`. Com 3 denunciantes diferentes o nome escolhido volta a
"Empreendedor NNNN". As linhas do ranking (`/leaderboard`, liga e `/leaderboard/stars`) trazem
`playerId` para isso.

## Loja paga por plataforma e App Store (2026-10-17, ADR 0022)

- `GET /store/catalog?district=…&platform=ios|android|other` — `purchasesEnabled` e os itens em
  dinheiro dependem da plataforma (`PURCHASES_PLATFORMS`); sem `platform` vale só o global.
- `POST /purchases/verify` com `store: "apple"`: `purchaseToken` = `jwsRepresentation` da
  transação StoreKit 2. Erros: `PURCHASE_INVALID` (assinatura/app/produto), `PURCHASE_REVOKED`,
  `PURCHASE_EXPIRED`, `PURCHASE_OWNED_BY_OTHER`; `409 PURCHASES_DISABLED` se a plataforma da loja
  está desligada.
- `POST /purchases/apple/notifications` `{ signedPayload }` — App Store Server Notifications V2
  (sem token). REFUND/REVOKE revogam → `{ type, revoked }`.

### 2026-10-19 — Venda do império e conta da equipe (ADR 0027)

- `GET /leaderboard` (semana e `league`) e o pódio contam só o faturamento depois da última venda
  do império dentro da semana. Novo campo `staff: boolean` (conta da equipe: fica fora de
  `entries`/`me`, da liga e de `GET /leaderboard/stars`; o jogo mostra o aviso).
- `POST /prestige` também troca as missões de hoje não resgatadas (novo `GET /missions`).
- Admin: `POST /api/admin/players/:id/staff` e `/unstaff` → `{ playerId, staff }`;
  `GET /api/admin/players` e `/players/:id` trazem `staff`.

### 2026-10-24 — Compras do Google Play (ADR 0028)

- `POST /purchases/verify` com `store: "google"`: `purchaseToken` = token da compra do Google
  Play. O servidor consulta a Google Play Developer API (conta de serviço). Erros: `PURCHASE_PENDING`
  (pagamento pendente), `PURCHASE_REVOKED` (cancelada), `PURCHASE_EXPIRED` (assinatura vencida),
  `PURCHASE_INVALID`, `STORE_UNAVAILABLE` (503, Google fora — tentar de novo),
  `STORE_NOT_CONFIGURED` (501, sem conta de serviço no servidor).

### 2026-10-24 — Compartilhar posição (ADR 0029)

- `GET /api/v1/share/rank/:playerId?t=semana|liga|estrelas` (sem login): HTML com Open Graph
  (`og:title` com a posição, `og:image` do site) e redirecionamento para o site. 400 se o id não
  for UUID. Conta da equipe: título genérico.
- Prêmios em moedas de `/missions` e `/daily-reward` têm teto no preço do próximo negócio.

### 2026-10-24 — Admin v3 (ADR 0030)

- `GET /api/admin/trends?days=7..90` → `{ days: [{ day, newPlayers, activePlayers, purchases,
  revenueBRL, adViews, prestiges }] }`.
- `GET /api/admin/revenue` → `{ totals, byStore, byProduct, topBuyers, recent }` (`totals` traz
  também `players` e `refundedBRL`; `byStore[]` traz `buyers`; `topBuyers[]` =
  `{ playerId, displayName, revenueBRL, purchases, lastAt }`, até 10).
- `GET /api/admin/economy` → `{ businesses, flows7d: [{ currency, reason, total, earned, spent,
  count }], circulation: { coins, gems }, gemsDaily: [{ day, earned, spent }] }` (14 dias).
- `POST /api/admin/players/:id/gems` `{ amount, note }` + header `Idempotency-Key` → `{ playerId, gems }`.
- `POST /api/admin/purchases/revoke` `{ store, transactionId }` → `{ alreadyRevoked, shortfall }`.
- `GET /api/admin/players/:id/purchases` → `{ purchases: [...] }`.

### 2026-10-24 — Plataforma do jogador

- O jogo manda `X-App-Version` em todas as requisições. `GET /store/catalog?platform=ios|android`
  grava a plataforma e a versão no jogador. Admin: `GET /api/admin/platforms` →
  `{ platforms: [{ platform, players, newToday, new7d, activeToday, active7d, versions }] }`;
  `/players` e `/players/:id` trazem `platform` e `appVersion`.

### 2026-10-24 — Aviso de atualização

- `GET /api/v1/app/version?platform=ios|android` (sem login) → `{ platform, latest, minimum,
  storeUrl }`. `latest` = versão no ar na loja (null se a loja não respondeu); `minimum` = versão
  mínima aceita (null = sem obrigatoriedade).

### Evolução, ajudantes, temporada, desafios e convites (ADR 0035)
- `GET /player/state`: `player.evoStars`; cada negócio traz `evolution` (0–5),
  `nextEvolutionLevel` e `helper { kind: receita|tempo|noturno, level, maxLevel, nextCost,
  profitPercent, speedPoints, offlineHours }`; cada distrito traz `total`, `owned`, `maxed`,
  `stars`, `maxStars`. Um distrito abre quando o anterior está todo no nível máximo.
- `POST /managers/upgrade` — `Idempotency-Key`. `{ businessSlug }` → `200 { upgraded,
  helperLevel, state }`. `409 MANAGER_NOT_HIRED`, `409 MANAGER_MAX_LEVEL`, `409 INSUFFICIENT_FUNDS`.
- `GET /leaderboard/evolution` → `{ entries, me, vip, staff }` (score = estrelas de evolução).
- `GET /leaderboard/season` → `{ season { number, start, end, days }, entries (score = estrelas
  da temporada, coins), me, prizes { tiers [{ upTo, gems }], participationStars,
  participationGems } }`. Prêmio da temporada: `GET /rewards/weekly` com `kind: "temporada"`,
  `week: "T<n>"`; resgate em `POST /rewards/weekly/claim`.
- `GET /missions` → também `challenges { week, resetsAt, items[] }` (desafios da semana, mesmo
  formato das missões; resgate em `POST /missions/claim`).
- `GET /store/catalog`: `ad_boost` com `dailyLimit: 10`, `usedToday` (últimas 24 h) e `nextAt`
  (ISO de quando libera o próximo, ou null).
- `GET /prestige`: `maxedBusinesses` (a venda exige todos no nível máximo).
- `GET /invites` → `{ code, canRedeem, friends, rewarded, claimable, claimableGems, guestGems,
  hostGems, stars, maxRewarded }`. `POST /invites/redeem { code }` → `200 { gems, state }`
  (`400 INVITE_INVALID`, `404 INVITE_NOT_FOUND`, `409 INVITE_ALREADY_USED`, `409 INVITE_SELF`).
  `POST /invites/claim` → `200 { gems, friends, state }` (`409 INVITE_NOTHING_TO_CLAIM`).
- `POST /businesses/upgrade-to` — `Idempotency-Key`. `{ items: [{ businessSlug, level }] }` (1–80)
  → `200 { applied: [{ slug, level, levels }], gemsEarned, state }`. Leva cada negócio comprado
  pelo menos ao nível pedido, enquanto houver saldo (sem erro por saldo; negócio não comprado é
  ignorado). Repetir é seguro: o jogo grava os alvos no aparelho e reenvia ao reabrir.
- `POST /businesses/upgrade` devolve também `gemsEarned` (1 diamante por evolução).
- Mapas 21–25: `egito`, `oeste`, `medieval`, `robos`, `nuvens` (294 negócios no total).

### 2026-12-01 — Eventos de datas comemorativas (ADR 0036)

- `GET /player/state` traz `liveEvent`: `null` ou `{ id, theme, title, tagline, emoji, color,
  effect, profitPercent, startsAt, endsAt, art: null | { baseUrl, maps: [mapa…] } }`. Com `art`,
  o cenário do mapa fica em `<baseUrl>/<mapa>.jpg`. `profitPerCycle` já inclui o bônus.
- `GET /live-event` → `{ active: false, serverTime }` ou o resumo acima + `{ active: true,
  progress, tiers: [{ target, gems, completed, claimed }] ×3, serverTime }` (entra no evento na
  primeira consulta).
- `POST /live-event/claim` (`Idempotency-Key`) → `{ claimed, tier, gems, state }`; resgata a
  próxima meta. Erros: `EVENT_NOT_ACTIVE`, `EVENT_ALREADY_CLAIMED`, `EVENT_GOAL_NOT_REACHED`.
- Admin: `GET /api/admin/live-events` → `{ calendar: [{ theme, title, emoji, color, effect,
  hasArt, profitPercent, suggestedStart, suggestedEnd, daysUntil, status: ativo|agendado|
  atrasado|lembrete|futuro, eventId }], events: [{ id, theme, title, emoji, startsAt, endsAt,
  profitPercent, state, players, claims }] }`; `POST /api/admin/live-events` `{ theme, startsAt,
  endsAt, profitPercent? }` (início no passado = agora; `EVENT_THEME_UNKNOWN`,
  `EVENT_DATES_INVALID`, `EVENT_OVERLAP`); `POST /api/admin/live-events/:id/end` → `{ id,
  state: encerrado|cancelado }`.
