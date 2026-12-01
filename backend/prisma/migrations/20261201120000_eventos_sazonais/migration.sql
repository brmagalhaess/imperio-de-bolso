-- ADR 0036: eventos de datas comemorativas (Natal, Ano Novo, Carnaval…), ligados pelo painel.
-- Só cria tabelas novas: nada de quem já joga é alterado.

CREATE TABLE "live_events" (
    "id" TEXT NOT NULL,
    "theme" TEXT NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "profit_percent" INTEGER NOT NULL DEFAULT 50,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "live_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "live_events_dates" CHECK ("ends_at" > "starts_at"),
    CONSTRAINT "live_events_percent" CHECK ("profit_percent" BETWEEN 0 AND 200)
);
CREATE INDEX "live_events_starts_at_ends_at_idx" ON "live_events"("starts_at", "ends_at");

-- Participação do jogador: renda por hora ao entrar (base das metas) e quantas metas resgatou.
CREATE TABLE "player_live_events" (
    "player_id" UUID NOT NULL,
    "event_id" TEXT NOT NULL,
    "income_per_hour" NUMERIC(65,0) NOT NULL,
    "claimed" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "player_live_events_pkey" PRIMARY KEY ("player_id","event_id")
);
CREATE INDEX "player_live_events_event_id_idx" ON "player_live_events"("event_id");
ALTER TABLE "player_live_events" ADD CONSTRAINT "player_live_events_player_id_fkey"
    FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "player_live_events" ADD CONSTRAINT "player_live_events_event_id_fkey"
    FOREIGN KEY ("event_id") REFERENCES "live_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
