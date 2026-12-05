# ADR 0037 — Lembretes no celular (notificações locais)

- **Data:** 2026-12-05
- **Status:** aceita
- **Pedido do titular:** "os jogadores esquecem de voltar ao jogo; colocar aqueles lembretes que
  aparecem no celular quando o jogo não está aberto, lembrando de voltar ou recolher o dinheiro."

## Decisão

1. **Notificações locais, sem servidor de push.** Ao ir para o segundo plano o jogo agenda os
   avisos no próprio aparelho; ao voltar, cancela todos. Não precisa de Firebase, APNs, token
   nem dado pessoal novo, e funciona sem internet.
2. **O que avisa** (`game/scripts/reminders.gd`, autoload `Reminders`):
   - cofre cheio: no menor limite offline dos ajudantes (mín. 30 min); sem ajudante, "seu
     dinheiro está esperando" em 2 h;
   - prêmio diário: hoje às 19h se ainda não resgatou, senão amanhã às 12h;
   - evento comemorativo ativo: amanhã às 18h e no último dia (24 h antes do fim);
   - saudade: em 2 dias e em 5 dias, às 19h.
   Nada entre 22h e 8h (vai para as 9h) e pelo menos 1 h entre dois avisos. Textos em pt/en/es.
3. **Permissão com convite antes:** depois do tutorial, uma tela do jogo explica os avisos; o
   pedido do sistema só aparece se o jogador aceitar. No máximo 2 convites, com 3 dias entre
   eles. Opção "Lembretes no celular" nas Configurações (desligar cancela tudo; ligar com a
   permissão negada leva aos ajustes do iPhone).
4. **Código nativo próprio:**
   - iPhone: GDExtension `ImperioNotify` (Objective-C++ com godot-cpp 4.5,
     `UNUserNotificationCenter`), fonte em `tools/ios/imperio-notify`, binários em
     `game/addons/ImperioNotify/bin` (gerados por `build.sh`). Não precisa de chave no Info.plist.
   - Android: no plugin `ImperioAndroid` (`AlarmManager.setAndAllowWhileIdle` →
     `ReminderReceiver`), permissão `POST_NOTIFICATIONS` (Android 13+), ícone de moeda próprio.
5. Build de desenvolvimento agenda também um aviso de teste 30 s depois de sair do jogo.

## Consequências

- Precisa da versão 1.3.1 nas lojas. Lembretes de servidor (ex.: "fulano passou você no
  ranking") exigiriam push remoto — fica para depois, se fizer falta.
- Reiniciar o Android apaga os alarmes agendados até o jogador abrir o jogo de novo.
