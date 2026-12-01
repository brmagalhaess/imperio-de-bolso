# ADR 0036 — Eventos de datas comemorativas ligados pelo painel

- **Data:** 2026-12-01
- **Status:** aceita
- **Pedido do titular:** "criar tipos de eventos (Natal, Ano Novo e outros feriados), fazer as
  artes para colocar nas cidades, ativar direto no servidor e, dentro do admin, me lembrar do
  evento que tenho que ativar." Orçamento de arte aprovado: até US$ 40 (cidades inteiras).

## Decisão

1. **Catálogo no servidor** (`backend/src/economy/seasonal.ts`): 10 temas — Natal, Ano Novo,
   Carnaval, Páscoa, Dia das Mães, Festa Junina, Dia dos Pais, Dia das Crianças, Halloween e
   Black Friday — com nome, frase, cor, efeito animado, arte das cidades (se houver), bônus de
   lucro sugerido e a janela sugerida de cada ano (Páscoa e Carnaval calculados; Dia das Mães/
   Pais pelo 2º domingo; Black Friday pela última sexta de novembro).
2. **Quem liga é o titular** (tabela `live_events`): no painel, aba "Datas e eventos", cada tema
   mostra a próxima janela e o estado. "Ativar…" abre datas e bônus editáveis; o evento começa e
   termina sozinho nas datas. Só um evento por vez (sobreposição → `EVENT_OVERLAP`). Encerrar
   (ativo) ou cancelar (agendado) a qualquer momento.
3. **Lembrete no painel:** faixa no topo de todas as abas e selo no menu enquanto houver tema
   "atrasado" (a janela já começou e nada foi agendado) ou "em breve" (começa em até 14 dias).
4. **No jogo, durante o evento:** todos os mapas rendem `profitPercent` a mais (aplicado em
   `profitNow`, também para jogos antigos, que só não mostram a decoração); botão lateral com a
   cor do tema; 3 metas de faturamento (1 h, 6 h e 24 h da renda do jogador ao entrar) que pagam
   10, 25 e 60 diamantes (`player_live_events`, resgate idempotente, uma meta por pedido).
5. **Arte fora do app:** o estado traz `liveEvent.art = { baseUrl, maps }`; o jogo baixa
   `<baseUrl>/<mapa>.jpg` do site (`landing/public/eventos/<tema>/`), guarda em `user://arte/` e
   troca o cenário da ilha; sem internet ou erro, fica a arte original. Eventos e artes novos
   não precisam de atualização do app (só de um efeito que o jogo já conheça).
6. **Efeitos animados no próprio jogo** (`event_effects.gd`, sem arte): neve, fogos, confete,
   ovos, corações, bandeirinhas, estrelas, balões, morcegos e moedas.
7. **Arte do Natal:** os 25 mapas editados a partir da ilha original (Higgsfield, `xai/grok-imagine
   -image-2.0`, 3 variações). `tools/art/v11/natal.py` escolhe a variação que manteve os lotes
   no mesmo lugar e vazios (diferença de cor dentro de cada lote) e, entre essas, a mais
   enfeitada. O Ano Novo usa a mesma arte com fogos.

## Consequências

- Precisa da versão 1.3.0 do jogo para ver decoração, botão e metas; versões antigas só ganham o
  lucro extra.
- Cada cenário enfeitado tem ~0,7 MB e só é baixado no mapa que o jogador abre.
- Temas sem arte das cidades usam só o efeito animado; arte nova é só gerar e publicar no site e
  incluir o mapa em `ART_MAPS` (`backend/src/services/live-boost.ts`).
