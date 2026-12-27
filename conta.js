// Contas do app: tudo em centavos inteiros. Sem tela e sem rede, para dar para testar sozinho.
(function (raiz) {
  const soma = (o) => Object.values(o).reduce((a, b) => a + b, 0);

  // "1.234,56", "1234.56", "12,5", "1.234" -> centavos (ou null)
  function lerValor(txt) {
    let s = String(txt ?? '').replace(/[^\d.,]/g, '');
    if (!/\d/.test(s)) return null;
    const v = s.lastIndexOf(','), p = s.lastIndexOf('.');
    let dec = Math.max(v, p);
    if (dec >= 0) {
      const sep = s[dec], casas = s.length - dec - 1, vezes = s.split(sep).length - 1;
      const milhar = casas === 3 && !(v >= 0 && p >= 0) && sep === '.';
      if (milhar || vezes > 1) dec = -1;
    }
    const int = (dec < 0 ? s : s.slice(0, dec)).replace(/\D/g, '') || '0';
    const fr = dec < 0 ? '' : s.slice(dec + 1).replace(/\D/g, '');
    const c = Number(int) * 100 + Math.round(Number('0.' + (fr || '0')) * 100);
    return Number.isSafeInteger(c) && c <= 1e11 ? c : null;
  }
  const brl = (c, moeda = 'BRL') => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: moeda });
  const numero = (c) => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const semente = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

  // Reparte `total` conforme os pesos. O centavo que sobra vai para quem ficou com a maior fração;
  // no empate, a vez roda conforme o gasto, para não cair sempre na mesma pessoa.
  function repartir(total, pesos, chave = '') {
    const ids = Object.keys(pesos).filter((i) => pesos[i] > 0).sort();
    const W = ids.reduce((a, i) => a + pesos[i], 0);
    if (!ids.length || !(W > 0)) return {};
    const sinal = total < 0 ? -1 : 1, T = BigInt(Math.abs(total)), bw = BigInt(W), r = {};
    let resta = Math.abs(total);
    const giro = semente(chave) % ids.length;
    const fr = ids.map((i, k) => {
      const n = T * BigInt(pesos[i]), q = Number(n / bw);
      r[i] = q; resta -= q;
      return { i, f: n % bw, k: (k + giro) % ids.length };
    }).sort((a, b) => (a.f < b.f ? 1 : a.f > b.f ? -1 : a.k - b.k));
    for (let k = 0; k < resta; k++) r[fr[k].i]++;
    for (const i of ids) r[i] *= sinal;
    return r;
  }

  // Quanto cabe a cada um, na moeda do gasto. Devolve {partes} ou {erro, falta}
  function dividir(g) {
    const d = g.div || {}, T = g.total;
    if (!(T > 0)) return { erro: 'Digite o valor do gasto.' };
    if (g.modo === 'igual') {
      if (!d.quem?.length) return { erro: 'Marque quem entra na divisão.' };
      return { partes: repartir(T, Object.fromEntries(d.quem.map((p) => [p, 1])), g.id) };
    }
    if (g.modo === 'itens') {
      const its = (d.itens || []).filter((i) => i.v > 0);
      if (!its.length) return { erro: 'Coloque pelo menos um item com valor.' };
      if (its.some((i) => !i.quem.length)) return { erro: 'Marque quem consumiu cada item.' };
      const sub = {};
      its.forEach((it, n) => {
        const r = repartir(it.v, Object.fromEntries(it.quem.map((p) => [p, 1])), g.id + n);
        for (const p in r) sub[p] = (sub[p] || 0) + r[p];
      });
      // Taxa de serviço (ou desconto): a diferença até o total, na proporção do consumo.
      return { partes: repartir(T, sub, g.id), extra: T - soma(sub) };
    }
    const v = Object.fromEntries(Object.entries(d.v || {}).filter(([, x]) => x > 0));
    if (!Object.keys(v).length) return { erro: g.modo === 'partes' ? 'Dê pelo menos uma parte a alguém.' : 'Preencha quanto cabe a cada um.' };
    if (g.modo === 'valor') {
      const falta = T - soma(v);
      return falta ? { erro: 'Os valores não fecham com o total.', falta } : { partes: v };
    }
    if (g.modo === 'pct') {
      const falta = 10000 - soma(v);
      return falta ? { erro: 'As porcentagens não somam 100%.', falta } : { partes: repartir(T, v, g.id) };
    }
    return { partes: repartir(T, v, g.id) };
  }

  // Gasto em reais: quem pagou e quanto coube a cada um, com o mesmo total dos dois lados.
  function fechar(g) {
    const d = dividir(g);
    if (d.erro) return d;
    const pg = Object.fromEntries(Object.entries(g.pagou || {}).filter(([, x]) => x > 0));
    if (!Object.keys(pg).length) return { erro: 'Diga quem pagou.' };
    const falta = g.total - soma(pg);
    if (falta) return { erro: 'O que cada um pagou não fecha com o total.', falta, pagadores: true };
    const estrangeira = g.moeda && g.moeda !== 'BRL';
    if (estrangeira && !(g.cambio > 0)) return { erro: 'Digite a cotação da moeda.' };
    const base = estrangeira ? Math.round(g.total * g.cambio) : g.total;
    if (!(base > 0)) return { erro: 'Esse valor em reais dá zero.' };
    return { base, extra: d.extra, partes: repartir(base, d.partes, g.id), pagou: repartir(base, pg, g.id) };
  }

  function saldos(gastos, acertos, pessoas = []) {
    const s = Object.fromEntries(pessoas.map((p) => [p, 0]));
    const mais = (p, v) => { s[p] = (s[p] || 0) + v; };
    for (const g of gastos) {
      const f = fechar(g);
      if (f.erro) continue;
      for (const p in f.pagou) mais(p, f.pagou[p]);
      for (const p in f.partes) mais(p, -f.partes[p]);
    }
    for (const a of acertos) { mais(a.de, a.v); mais(a.para, -a.v); }
    return s;
  }

  // Menos transferências: primeiro casa valores iguais, depois o maior devedor com o maior credor.
  function simplificar(s) {
    const dev = [], cre = [], t = [];
    for (const p of Object.keys(s).sort()) if (s[p] < 0) dev.push({ p, v: -s[p] }); else if (s[p] > 0) cre.push({ p, v: s[p] });
    for (const d of dev) { const c = cre.find((x) => x.v === d.v && x.v); if (c) { t.push({ de: d.p, para: c.p, v: d.v }); d.v = c.v = 0; } }
    const maior = (l) => l.reduce((a, b) => (b.v > a.v ? b : a), { v: 0 });
    for (;;) {
      const d = maior(dev), c = maior(cre), v = Math.min(d.v, c.v);
      if (!v) break;
      t.push({ de: d.p, para: c.p, v }); d.v -= v; c.v -= v;
    }
    return t;
  }

  // Sem simplificar: cada um deve a quem de fato pagou por ele.
  function diretas(gastos, acertos) {
    const m = {};
    const deve = (a, b, v) => { const [x, y, k] = a < b ? [a, b, 1] : [b, a, -1]; const id = x + '|' + y; m[id] = (m[id] || 0) + k * v; };
    for (const g of gastos) {
      const f = fechar(g);
      if (f.erro) continue;
      for (const x of simplificar(saldos([g], []))) deve(x.de, x.para, x.v);
    }
    for (const a of acertos) deve(a.para, a.de, a.v);
    return Object.entries(m).filter(([, v]) => v).map(([k, v]) => { const [x, y] = k.split('|'); return v > 0 ? { de: x, para: y, v } : { de: y, para: x, v: -v }; });
  }

  // ---- registros que viajam entre aparelhos ----
  const ID = /^[A-Za-z0-9_-]{1,40}$/;
  const txt = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
  const int = (x) => (Number.isSafeInteger(x) && x >= 0 && x <= 1e11 ? x : 0);
  const mapa = (o) => { const r = {}; if (o && typeof o === 'object') for (const k of Object.keys(o).slice(0, 200)) if (ID.test(k) && k !== '__proto__' && int(o[k])) r[k] = o[k]; return r; };
  const lista = (a) => (Array.isArray(a) ? [...new Set(a.filter((x) => typeof x === 'string' && ID.test(x)))].slice(0, 200) : []);
  const MOEDAS = ['BRL', 'USD', 'EUR', 'ARS', 'CLP', 'UYU', 'PYG', 'PEN', 'COP', 'GBP'];

  // O que vem de fora (código colado, outro celular) só entra no formato certo.
  function limpar(r) {
    if (!r || typeof r !== 'object' || !ID.test(r.id) || !ID.test(r.tid) || !Number.isSafeInteger(r.u) || r.u < 1) return null;
    const b = { id: r.id, tid: r.tid, t: r.t, u: r.u, por: ID.test(r.por) ? r.por : '' };
    if (r.x) b.x = 1;
    const data = /^\d{4}-\d\d-\d\d$/.test(r.data) ? r.data : '2026-01-01';
    if (r.t === 'pessoa') return { ...b, nome: txt(r.nome, 40), pix: txt(r.pix, 80) };
    if (r.t === 'acerto') return ID.test(r.de) && ID.test(r.para) && r.de !== r.para && int(r.v) ? { ...b, de: r.de, para: r.para, v: r.v, data } : null;
    if (r.t !== 'gasto' || !['igual', 'valor', 'pct', 'partes', 'itens'].includes(r.modo)) return null;
    const d = r.div || {}, div = {};
    if (r.modo === 'igual') div.quem = lista(d.quem);
    else if (r.modo === 'itens') div.itens = (Array.isArray(d.itens) ? d.itens : []).slice(0, 100).map((i) => ({ n: txt(i?.n, 60), v: int(i?.v), quem: lista(i?.quem) }));
    else div.v = mapa(d.v);
    const g = { ...b, desc: txt(r.desc, 80), cat: txt(r.cat, 12), data, total: int(r.total), pagou: mapa(r.pagou), modo: r.modo, div };
    if (MOEDAS.includes(r.moeda) && r.moeda !== 'BRL') { g.moeda = r.moeda; g.cambio = Number.isFinite(r.cambio) && r.cambio > 0 && r.cambio < 1e5 ? r.cambio : 0; }
    return g;
  }
  // Recebe do banco. O banco é quem decide, menos no que este aparelho ainda não conseguiu mandar.
  function receber(regs, doBanco, pend) {
    let n = 0;
    for (const bruto of doBanco) {
      const r = limpar(bruto); if (!r || pend.has(r.id)) continue;
      const a = regs.get(r.id); if (!a || JSON.stringify(a) !== JSON.stringify(r)) { regs.set(r.id, r); n++; }
    }
    return n;
  }

  const DICAS = [['bebida', /\b(bar\b|barzinho|cervej|chop|drink|bebida|caipi|vinho|gelo|agua|refri|balada)/], ['mercado', /\b(mercad|supermerc|padaria|hortifruti|carne|churrasc|compras)/], ['hospedagem', /\b(hotel|pousada|airbnb|casa|aluguel|hosped|diaria|chale|hostel)/], ['transporte', /\b(uber|99|taxi|gasolina|combust|pedagio|estaciona|onibus|passagem|aviao|voo|carro|barca|balsa|alcool)/], ['passeio', /\b(passeio|ingresso|entrada|show|parque|trilha|museu|mergulho|barco|tour|festa)/], ['comida', /\b(almoco|janta|jantar|cafe|lanche|pizza|hamburg|restaurante|comida|sorvete|acai|ifood|pastel|marmita|peixe)/]];
  const categoria = (desc) => (DICAS.find(([, r]) => r.test(plano(desc))) || ['outros'])[0];

  // ---- lançar numa linha: "50 todos", "50 João, Maria", "paguei 50 Marta" ----
  const plano = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  // Acha a pessoa pelo nome inteiro ou pelo primeiro nome, se só uma tiver esse nome.
  function achar(nome, ps) {
    const n = plano(nome).replace(/^@/, ''); if (!n) return null;
    const um = (f) => { const l = ps.filter(f); return l.length === 1 ? l[0].id : null; };
    return um((p) => plano(p.nome) === n) || um((p) => plano(p.nome).split(' ')[0] === n) || (n.includes(' ') ? um((p) => plano(p.nome) === n.split(' ')[0]) : null);
  }
  function interpretar(txt, autor, ps) {
    const [l1, ...resto] = txt.split('\n'), desc2 = resto.join(' ').trim().slice(0, 80);
    const m = /^\s*(paguei\s+)?(?:R\$\s*)?(\d[\d.,]*)\s*(?:reais|real)?(?=[\s:,-]|$)\s*[-:,]?\s*(.*)$/i.exec(l1);
    if (!m) return null;
    const total = lerValor(m[2].replace(/[.,]+$/, '')); let r = m[3].trim(), desc = desc2;
    if (!total || /^:?\d/.test(r) || /^[\d.,]*\s*:\d/.test(l1.trim())) return null;
    if (!r) return { erro: 'faltou dizer quem divide' };
    const corte = /^(.*?)(?:\s+-\s+|\s*\()(.+?)\)?$/.exec(r); if (corte) { r = corte[1]; desc = desc || corte[2]; }
    if (m[1]) { r = r.replace(/^(?:(?:para|pra|pro|ao|a|à|o)\s+)+/i, ''); const p = achar(r, ps); return !p ? { erro: 'não sei quem é ' + r, faltam: [r] } : p === autor ? { erro: 'pagamento para si mesmo' } : { acerto: { de: autor, para: p, v: total } }; }
    const nomes = (s) => s.split(/\s*[,;+&]\s*|\s+e\s+/i).map((x) => x.trim()).filter(Boolean);
    const lista = (s) => { const ok = [], faltam = []; for (const x of nomes(s)) { const p = plano(x) === 'eu' ? autor : achar(x, ps); if (p) ok.push(p); else faltam.push(x); } return { ok: [...new Set(ok)], faltam }; };
    r = r.replace(/^(?:é|e|para|pra|=)\s+/i, '');
    const t = /^(?:todos|todas|todo mundo|geral)\b[\s,.:!]*(.*)$/i.exec(r); let quem;
    if (t) {
      quem = ps.map((p) => p.id); const men = /^(?:menos|exceto|fora)\s+(.+)$/i.exec(t[1]);
      if (men) { const x = lista(men[1]); if (x.faltam.length) return { erro: 'não sei quem é ' + x.faltam.join(', '), faltam: x.faltam }; quem = quem.filter((p) => !x.ok.includes(p)); } else desc = desc || t[1];
    } else {
      const x = lista(r); if (x.faltam.length) return { erro: 'não sei quem é ' + x.faltam.join(', '), faltam: x.faltam }; quem = x.ok;
      // "50 Ana, Beto lanche": o que sobra depois do último nome é a descrição.
      const [primeiro, ...sobra] = nomes(r).at(-1)?.split(/\s+/) || [], p = sobra.length && ps.find((y) => y.id === achar(primeiro, ps));
      if (p && plano(p.nome) === plano(primeiro).replace(/^@/, '')) desc = desc || sobra.join(' ');
    }
    if (!quem.length) return { erro: 'não sobrou ninguém para dividir' };
    return { gasto: { total, quem, desc: desc.slice(0, 80) } };
  }
  const api = { soma, lerValor, brl, numero, repartir, dividir, fechar, saldos, simplificar, diretas, limpar, receber, achar, interpretar, categoria, plano };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.Conta = api;
})(typeof self !== 'undefined' ? self : this);
