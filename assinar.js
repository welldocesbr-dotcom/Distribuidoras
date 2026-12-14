// Cria a assinatura no Asaas (uma vez) e devolve o link da cobrança em aberto
const { admin, asaas, hoje, soma, GRATIS, TOLERANCIA } = require("../lib/asaas");
const PRECOS = { pdv: { mensal: 49.9, anual: 499 }, catalogo: { mensal: 49.9, anual: 499 }, completo: { mensal: 99.9, anual: 899 } };

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).end();
  let trava;
  try {
    const db = admin.firestore();
    const { uid } = await admin.auth().verifyIdToken(String(req.headers.authorization || "").replace("Bearer ", ""));
    const ceo = uid === (process.env.CEO_UID || "cvHqi2SfkwhCcPIExCwRGKIFcJx2");
    let empId;
    if (ceo && req.body && req.body.empresaId) empId = String(req.body.empresaId);
    else {
      const u = (await db.doc("usuarios/" + uid).get()).data();
      if (!u || !u.ativo || u.papel !== "admin") return res.status(403).json({ erro: "Só o administrador da loja pode pagar." });
      empId = u.empresaId;
    }
    const ref = db.doc("empresas/" + empId), e = (await ref.get()).data();
    if (!e || e.cobranca !== "asaas") return res.status(400).json({ erro: "Esta loja não está marcada para cobrança." });
    let sub = e.asaas && e.asaas.assinatura;
    const campos = ["fantasia", "resp", "cnpj", "whats", "tel", "cep", "end", "cidade", "uf"], d0 = (req.body && req.body.dados) || {}, dados = {};
    campos.forEach(k => { if (typeof d0[k] === "string") dados[k] = d0[k].slice(0, 120); });
    if (!e.asaas && Object.keys(dados).length) await ref.collection("config").doc("main").set(dados, { merge: true });
    if (!sub) {
      trava = db.doc("asaasTravas/" + ref.id);
      await trava.create({ em: Date.now() }).catch(() => { trava = null; throw new Error("A cobrança está sendo criada. Tente em instantes."); });
      // o preço é sempre calculado aqui, nunca vem do navegador
      const plano = PRECOS[e.planoId] ? e.planoId : "completo", a0 = e.assin || {}, per = ["mensal", "trimestral", "semestral", "anual"].includes(a0.per) ? a0.per : "mensal";
      const site = (await db.doc("site/pagina").get()).data() || {};
      let valor = Number(a0.valor) > 0 ? Number(a0.valor) : Number(((site.precos || {})[plano] || {})[per]) || (PRECOS[plano][per] || PRECOS[plano].mensal);
      const pix = !(Number(a0.valor) > 0) && per === "anual" && /^Pix/.test(a0.forma || "");
      const desc = site.pixDesc !== undefined && site.pixDesc !== "" && site.pixDesc !== null ? Number(site.pixDesc) / 100 : 0.2;
      if (pix && desc >= 0 && desc < 1) valor = Math.round(valor * (1 - desc) * 100) / 100;
      const c = (await ref.collection("config").doc("main").get()).data() || {};
      const cli = await asaas("/customers", { name: c.resp || e.nome, company: e.nome, cpfCnpj: String(c.cnpj || "").replace(/[^0-9A-Za-z]/g, ""), mobilePhone: String(c.whats || "").replace(/\D/g, ""), externalReference: ref.id });
      const primeiro = soma(hoje(), GRATIS);
      const s = await asaas("/subscriptions", { customer: cli.id, billingType: pix ? "PIX" : "UNDEFINED", value: valor, nextDueDate: primeiro, cycle: { mensal: "MONTHLY", trimestral: "QUARTERLY", semestral: "SEMIANNUALLY", anual: "YEARLY" }[per], description: "MenuStart - plano " + plano, externalReference: ref.id });
      sub = s.id;
      await ref.update({ asaas: { cliente: cli.id, assinatura: sub, periodo: per }, status: "ativa", vencimento: soma(primeiro, TOLERANCIA), "assin.valor": valor, "assin.venc": primeiro });
    }
    const p = await asaas("/subscriptions/" + sub + "/payments");
    const aberta = (p.data || []).filter(x => x.status === "PENDING" || x.status === "OVERDUE").sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    res.status(200).json({ url: aberta ? aberta.invoiceUrl : null, vence: aberta ? aberta.dueDate : null });
  } catch (x) {
    console.error(x);
    res.status(500).json({ erro: x.message });
  } finally {
    if (trava) await trava.delete().catch(() => {});
  }
};
