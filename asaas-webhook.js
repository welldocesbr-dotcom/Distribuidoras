// O Asaas chama este endereço quando um pagamento muda
const { admin, hoje, soma, TOLERANCIA } = require("../lib/asaas");

module.exports = async (req, res) => {
  const token = process.env.ASAAS_WEBHOOK_TOKEN;
  if (req.method !== "POST" || !token || req.headers["asaas-access-token"] !== token) return res.status(401).end();
  try {
    const { event, payment } = req.body || {};
    if (!payment || !payment.subscription) return res.status(200).json({ ok: true });
    const db = admin.firestore();
    const achou = await db.collection("empresas").where("asaas.assinatura", "==", payment.subscription).limit(1).get();
    if (achou.empty) return res.status(200).json({ ok: true });
    const doc = achou.docs[0], e = doc.data();
    if (event === "PAYMENT_CONFIRMED" || event === "PAYMENT_RECEIVED") {
      const proximo = soma(payment.dueDate, 0, ({ mensal: 1, trimestral: 3, semestral: 6, anual: 12 })[e.asaas.periodo] || 1), ate = soma(proximo, TOLERANCIA);
      // aviso repetido ou antigo nunca encurta o acesso
      if (!e.vencimento || ate > e.vencimento) await doc.ref.update({ vencimento: ate, "assin.venc": proximo });
    } else if (event === "PAYMENT_REFUNDED" || event === "PAYMENT_CHARGEBACK_REQUESTED") {
      await doc.ref.update({ vencimento: soma(hoje(), -1) });
    }
    res.status(200).json({ ok: true });
  } catch (x) {
    console.error(x);
    res.status(500).end();
  }
};
