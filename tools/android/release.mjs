#!/usr/bin/env node
// Envia o .aab de loja para o Google Play (produção + teste interno) com as novidades de
// tools/apple/store_texts.json. Uso: node tools/android/release.mjs "1.2.1 (11)"
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { play } from "./play.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const P = "/applications/br.com.imperiodebolso.game";
const name = process.argv[2] ?? "release";
const T = JSON.parse(readFileSync(join(ROOT, "tools/apple/store_texts.json"), "utf8"));
const cut = (t) => (t.length > 500 ? t.slice(0, 497) + "..." : t);
const notes = ["pt-BR", "en-US", "es-ES"].map((l) => ({ language: l, text: cut(T[l].whatsNew) }));
const edit = await play("POST", `${P}/edits`, {});
const b = await play("UPLOAD", `${P}/edits/${edit.id}/bundles`, join(ROOT, "build/android/imperio-de-bolso-release.aab"));
console.log("bundle enviado: versionCode", b.versionCode);
for (const track of ["internal", "production"]) {
  await play("PUT", `${P}/edits/${edit.id}/tracks/${track}`, {
    track,
    releases: [{ name, versionCodes: [String(b.versionCode)], status: "completed", releaseNotes: notes }],
  });
}
const done = await play("POST", `${P}/edits/${edit.id}:commit`);
console.log("enviado para revisão (teste interno + produção):", done.id ?? "ok");
