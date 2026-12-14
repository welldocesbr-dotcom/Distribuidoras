// Código compartilhado (roda só no servidor)
const admin = require("firebase-admin");
if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const BASE = process.env.ASAAS_ENV === "producao" ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3";
async function asaas(caminho, corpo) {
  const r = await fetch(BASE + caminho, { method: corpo ? "POST" : "GET", headers: { access_token: process.env.ASAAS_API_KEY, "Content-Type": "application/json", "User-Agent": "MenuStart" }, body: corpo && JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j.errors && j.errors[0] && j.errors[0].description) || "Asaas respondeu " + r.status);
  return j;
}
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const soma = (data, dias, meses = 0) => { const [a, m, d] = data.split("-").map(Number), ult = new Date(Date.UTC(a, m + meses, 0)).getUTCDate(); return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ult) + dias)).toISOString().slice(0, 10); };
const GRATIS = Number(process.env.DIAS_GRATIS || 7), TOLERANCIA = Number(process.env.DIAS_TOLERANCIA || 5);
module.exports = { admin, asaas, hoje, soma, GRATIS, TOLERANCIA };
