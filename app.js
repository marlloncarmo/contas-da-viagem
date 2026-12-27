'use strict';
{
// Banco da viagem. Esta chave é pública por natureza: sem o código da viagem, o banco não devolve nada.
const SERVIDOR = { url: 'https://sgguxyxwopkueeralvtc.supabase.co/rest/v1/rpc/sincronizar', chave: 'sb_publishable_To9NKavp3m-uPHU_h9tVIQ_i7sUZ7nU' };
const TITULO = 'Contas da viagem', TID = 'v', DE_QUANTO_EM_QUANTO = 5000;

const C = Conta, $ = (i) => document.getElementById(i);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => (b % 36).toString(36)).join('') + Date.now().toString(36);
const hoje = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const diaTxt = (s) => { const [a, m, d] = s.split('-').map(Number); return s === hoje() ? 'Hoje' : new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/^./, (c) => c.toUpperCase()); };
const maiusc = (t) => t.replace(/^./, (c) => c.toUpperCase());
const svg = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;

const CAT = {
  comida: ['Comida', '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-3 0-3-11 0-11z"/>'],
  bebida: ['Bebida', '<path d="M5 4h14l-7 9zM12 13v7M8 20h8"/>'],
  mercado: ['Mercado', '<path d="M3 9h18l-2 11H5zM8 9l3-6M16 9l-3-6"/>'],
  hospedagem: ['Hospedagem', '<path d="M3 5v14M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6M7 11h.01"/>'],
  transporte: ['Transporte', '<path d="M4 16v-4l2-6h12l2 6v4zM4 12h16M7 16v3M17 16v3"/>'],
  passeio: ['Passeio', '<path d="M2 20l7-12 4 7 2-3 7 8zM17 6h.01"/>'],
  outros: ['Outros', '<path d="M4 4h8l8 8-8 8-8-8zM8 8h.01"/>'],
};
const ACERTO = '<path d="M4 8h14l-4-4M20 16H6l4 4"/>';

// ---------- dados ----------
const PREVIA = !!self.claude || document.documentElement.hasAttribute('data-previa'); // dentro do Claude a página não alcança o banco: vira só uma prévia
let regs = new Map(), pend = new Map(), eu = '', seq = 0, codigo = '';
let aba = 'gastos', busca = '', rasc = null, tipoFolha = '';
let conectou = false, semRede = '', codigoRuim = false, cheia = false, semDisco = false, recusados = new Set(), salvoAs = '';

const doTipo = (t) => [...regs.values()].filter((r) => r.t === t && !r.x);
const nome = (p) => regs.get(p)?.nome || 'Alguém';
const pessoas = () => doTipo('pessoa').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
const CORES = ['#ff8a70', '#ffd166', '#58d6c4', '#c9b0ff', '#8fc7ff', '#ff9fc6'];
const rosto = (p) => { const n = (p?.nome || '?').trim().split(/\s+/), i = pessoas().findIndex((x) => x.id === p?.id); return `<i class="rosto" aria-hidden="true" style="background:${CORES[Math.max(0, i) % CORES.length]}" data-l="${esc(([...n[0]][0] + (n.length > 1 ? [...n.at(-1)][0] : '')).toUpperCase())}"></i>`; };
const souEu = () => { const p = regs.get(eu); return p && !p.x ? p.id : ''; };
function usados() { const s = new Set(); for (const g of doTipo('gasto')) { const f = C.fechar(g); for (const p in g.pagou) s.add(p); for (const p in f.partes || {}) s.add(p); } for (const a of doTipo('acerto')) { s.add(a.de); s.add(a.para); } return s; }
const saldos = () => C.saldos(doTipo('gasto'), doTipo('acerto'), pessoas().map((p) => p.id));

function exemplo() {
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() - n); return hoje(x); };
  const g = (id, dias, desc, total, por, pagou, modo, div) => ({ id: 'ex' + id, tid: TID, t: 'gasto', u: 1000 + id, por, desc, cat: C.categoria(desc), data: d(dias), total, pagou, modo, div });
  const T = ['exv', 'exb', 'exc', 'exd'];
  return [...[['v', 'Você'], ['b', 'Bia'], ['c', 'Caio'], ['d', 'Duda']].map(([k, n]) => ({ id: 'ex' + k, tid: TID, t: 'pessoa', u: 1, por: '', nome: n, pix: k === 'v' ? 'voce@exemplo.com' : '' })),
    g(1, 2, 'Casa na praia, 3 noites', 126000, 'exv', { exv: 126000 }, 'igual', { quem: T }), g(2, 2, 'Gasolina da ida', 24000, 'exc', { exc: 24000 }, 'igual', { quem: T }),
    g(3, 1, 'Mercado', 38745, 'exb', { exb: 20000, exd: 18745 }, 'igual', { quem: T }), g(4, 1, 'Barzinho', 19800, 'exb', { exb: 19800 }, 'itens', { itens: [{ n: 'Porções', v: 9000, quem: T }, { n: 'Caipirinhas', v: 9000, quem: ['exb', 'exc'] }] }),
    g(5, 0, 'Passeio de barco', 32000, 'exv', { exv: 32000 }, 'partes', { v: { exv: 100, exb: 200, exd: 100 } }), { id: 'ex9', tid: TID, t: 'acerto', u: 1, por: 'exc', de: 'exc', para: 'exv', v: 20000, data: d(0) }];
}

// ---------- guardar e sincronizar ----------
// Cada lançamento que ainda não chegou ao banco tem a sua própria gaveta no aparelho. Ela só é apagada
// depois que o banco confirma. Assim nem queda de internet, nem app fechado, nem duas abas perdem nada.
const CACHE = () => 'contas-viagem:' + codigo, GAVETA = () => 'contas-espera:' + codigo + ':';
const disco = (f) => { try { return f(localStorage); } catch { semDisco = true; return null; } };
function guardar() { if (!PREVIA) disco((l) => { l.setItem(CACHE(), JSON.stringify({ regs: [...regs.values()], eu })); l.setItem('contas-viagem', codigo); }); }
function esperar(r) { recusados.delete(r.id); pend.set(r.id, r); disco((l) => l.setItem(GAVETA() + r.id, JSON.stringify(r))); }
function confirmar(r) {
  if (pend.get(r.id) === r) pend.delete(r.id); recusados.delete(r.id);
  disco((l) => { const g = JSON.parse(l.getItem(GAVETA() + r.id) || 'null'); if (g && g.u <= r.u) l.removeItem(GAVETA() + r.id); });
}
function abrirGavetas() {
  disco((l) => { for (let i = 0; i < l.length; i++) { const k = l.key(i); if (!k.startsWith(GAVETA())) continue; let r = null; try { r = C.limpar(JSON.parse(l.getItem(k))); } catch { /* gaveta estragada */ } if (r && !(pend.get(r.id)?.u >= r.u)) { pend.set(r.id, r); regs.set(r.id, r); } } });
}
function carregar() {
  const limpo = (s) => (/^[a-z0-9-]{8,60}$/.test(s || '') ? s : ''); let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch { /* endereço torto */ }
  codigo = limpo(h.trim().toLowerCase()) || limpo(disco((l) => l.getItem('contas-viagem'))); if (!codigo) return;
  const d = disco((l) => JSON.parse(l.getItem(CACHE()) || 'null')); if (d) { C.receber(regs, d.regs || [], pend); eu = d.eu || ''; }
  abrirGavetas();
}
function gravar(...l) {
  let falhou = false;
  for (const r of l) { const a = regs.get(r.id), b = C.limpar({ ...r, tid: TID, por: souEu() || r.por || '', u: Math.max(Date.now(), (a?.u || 0) + 1) }); if (!b) { falhou = true; continue; } if (!PREVIA) esperar(b); regs.set(b.id, b); }
  guardar(); desenhar(); sincronizar(); return !falhou;
}
const semU = (r) => JSON.stringify({ ...r, u: 0 });
let rodando = false, denovo = false, inteira = false, vistos = new Set(), umPorVez = false;
async function sincronizar() {
  if (PREVIA || !codigo || codigoRuim) return; if (rodando) { denovo = true; return; } rodando = true; denovo = false;
  let mudou = false; const antes = estado(), trocados = []; abrirGavetas();
  try {
    for (let volta = 0, mais = true; mais && volta < 500; volta++) {
      const lote = [...pend.values()].filter((r) => !recusados.has(r.id)).slice(0, umPorVez ? 1 : 50), ab = new AbortController(), t = setTimeout(() => ab.abort(), 15000);
      let r, j = null;
      try { r = await fetch(SERVIDOR.url, { method: 'POST', cache: 'no-store', signal: ab.signal, headers: { apikey: SERVIDOR.chave, 'content-type': 'application/json' }, body: JSON.stringify({ codigo, desde: seq, novos: lote }) }); j = await r.json().catch(() => null); } catch { throw Error('rede'); } finally { clearTimeout(t); }
      if (!r.ok) {
        const m = j?.message; if (m === 'codigo_invalido') codigoRuim = true; if (m === 'viagem_cheia') cheia = true;
        if (r.status === 400 && lote.length && !codigoRuim && !cheia) { if (lote.length > 1) umPorVez = true; else recusados.add(lote[0].id); continue; } // um registro ruim não segura os outros
        throw Error('servidor');
      }
      if (!Array.isArray(j?.regs) || !Number.isSafeInteger(j.seq)) throw Error('servidor'); // ex.: página de login do Wi-Fi
      const veio = new Map(j.regs.map((x) => [x?.id, x]));
      for (const g of lote) { const x = C.limpar(veio.get(g.id)); if (x && x.u !== g.u && semU(x) !== semU(g) && pend.get(g.id) === g) trocados.push(g); confirmar(g); }
      if (C.receber(regs, j.regs, pend)) mudou = true; if (!inteira) for (const i of veio.keys()) vistos.add(i);
      seq = j.seq; conectou = true; semRede = ''; mais = j.regs.length >= 1000 || [...pend.keys()].some((i) => !recusados.has(i));
      // Primeira leitura completa: o que este aparelho tem e o banco não tem sobe de novo.
      if (!mais && !inteira) { inteira = true; for (const x of regs.values()) if (!vistos.has(x.id) && !pend.has(x.id)) { esperar(x); mais = true; } vistos = new Set(); }
    }
    umPorVez = false; salvoAs = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { if (!codigoRuim) semRede = e.message === 'rede' ? 'rede' : 'servidor'; }
  rodando = false; if (mudou || trocados.length) guardar();
  if (mudou || antes !== estado()) { desenhar(); if (tipoFolha === 'quem' && !$('q-nome')?.value && !$('q-gente')?.value) telaQuem(); } else pintaEstado();
  if (conectou && !souEu() && !F.open && !codigoRuim) telaQuem();
  if (trocados.length) avisar(`Alguém mudou "${trocados[0].desc || trocados[0].nome || 'um pagamento'}" depois de você. Ficou a versão mais nova.`);
  if (denovo) sincronizar();
}
const estado = () => [codigoRuim, cheia, semDisco, semRede, conectou, [...pend.keys()], [...recusados]].join();
const qtos = (n, um, muitos) => (n === 1 ? '1 ' + um : n + ' ' + muitos);
function avisoEstado() {
  if (PREVIA) return 'Prévia com nomes inventados. Nada daqui fica guardado.';
  if (cheia) return 'A viagem chegou ao limite de registros do app.';
  if (recusados.size) return `${qtos(recusados.size, 'lançamento não foi aceito', 'lançamentos não foram aceitos')}. Está marcado na lista: abra, confira e salve de novo.`;
  if (semRede) {
    const o = semRede === 'rede' ? 'Sem internet.' : 'O servidor não respondeu.';
    if (pend.size && semDisco) return `${o} Este navegador não guarda dados: não feche o app até a conexão voltar.`;
    if (pend.size) return `${o} ${qtos(pend.size, 'lançamento guardado', 'lançamentos guardados')} neste celular. ${pend.size === 1 ? 'Sobe sozinho' : 'Sobem sozinhos'} quando voltar, não lance de novo.`;
    return conectou || regs.size ? `${o} Você vê a última versão que chegou aqui.` : `${o} Tento abrir de novo sozinho.`;
  }
  return '';
}
const txtEstado = () => (PREVIA || semRede || !salvoAs ? '' : pend.size ? 'Enviando…' : `Tudo salvo para a turma, às ${salvoAs}.`);
function pintaEstado() { const e = $('estado'); if (e) e.textContent = txtEstado(); }
const marca = (r) => (recusados.has(r.id) ? ' · não foi aceito' : pend.has(r.id) && semRede ? ' · esperando internet' : '');

// ---------- telas ----------
const NAV = [['gastos', 'Gastos', '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6M9 12h6"/>'], 0, ['saldos', 'Saldos', ACERTO]];
function desenhar() {
  const m = souEu(), s = saldos(), v = m ? s[m] || 0 : 0; let tot = 0, minha = 0;
  for (const g of doTipo('gasto')) { const f = C.fechar(g); if (!f.erro) { tot += f.base; minha += f.partes[m] || 0; } }
  $('faixa').innerHTML = `<svg class="arte" viewBox="0 0 400 112" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="322" cy="52" r="30" fill="#ffd166"/><path d="M0 112V96l70-22 60 20 70-30 74 34 58-26 68 28v12z" fill="#d9442f"/><path d="M0 112v-8c60-12 110 6 200-2s140-8 200 0v10z" fill="#20123a"/></svg>
  <div class="w"><div class="topo"><b>${TITULO}</b>${codigo || PREVIA ? `<button data-a="turma">${m ? esc(nome(m)) : 'Entrar'} ▾</button>` : ''}</div>
  <h1>${C.brl(m ? Math.abs(v) : tot)}</h1><p>${m ? (v > 0 ? 'você tem a receber' : v < 0 ? 'você tem a pagar' : 'você está em dia') : 'gastos até agora'}</p>${m ? `<p class="mini">Você já gastou ${C.brl(minha)}. A turma, ${C.brl(tot)}.</p>` : ''}</div>`;
  const av = avisoEstado(); $('ex').innerHTML = av ? `<div class="avis" role="status"><div class="w"><p>${av}</p></div></div>` : '';
  if (!PREVIA && (!codigo || codigoRuim)) { $('nav').hidden = true; $('tela').innerHTML = `<h2>${codigoRuim ? 'Este código não abriu nenhuma viagem' : 'Abra pelo link do grupo'}</h2><p class="s">Toque no link que chegou no grupo da turma, ou digite aqui o código da viagem.</p><label class="r" for="cod">Código da viagem</label><input id="cod" autocomplete="off" autocapitalize="none" spellcheck="false"><button class="bt" data-a="usarcodigo">Abrir</button>`; return; }
  $('nav').hidden = false;
  $('nav').innerHTML = '<div>' + NAV.map((n) => (n ? `<button data-a="aba" data-v="${n[0]}" ${aba === n[0] ? 'aria-current="page"' : ''}>${svg(n[2])}${n[1]}</button>` : `<button class="mais" data-a="lancar"><span>${svg('<path d="M12 5v14M5 12h14"/>')}</span>Lançar</button>`)).join('') + '</div>';
  if (aba === 'gastos' && document.activeElement?.id === 'busca') return listar();
  $('tela').innerHTML = TELAS[aba](); if (aba === 'gastos') listar();
}
const barras = (o, r) => { const mx = Math.max(1, ...Object.values(o)); return Object.entries(o).filter(([, v]) => v).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="barra"><span>${esc(r(k))}</span><div class="tr u"><i style="width:${(v / mx) * 100}%"></i></div><b>${C.brl(v)}</b></div>`).join(''); };
const TELAS = {
  gastos: () => `${doTipo('gasto').length > 8 || busca ? `<input id="busca" type="search" value="${esc(busca)}" aria-label="Buscar gasto" placeholder="Buscar gasto" style="margin-top:16px">` : ''}<div id="lista"></div><p class="s" id="estado" style="margin-top:16px;text-align:center"></p>`,
  saldos() {
    const s = saldos(), ids = Object.keys(s).filter((p) => s[p] || pessoas().some((x) => x.id === p)).sort((a, b) => s[b] - s[a]), mx = Math.max(1, ...ids.map((p) => Math.abs(s[p]))), t = C.simplificar(s), m = souEu(), cat = {}, cota = {};
    for (const g of doTipo('gasto')) { const f = C.fechar(g); if (f.erro) continue; const k = CAT[g.cat] ? g.cat : 'outros'; cat[k] = (cat[k] || 0) + f.base; for (const p in f.partes) cota[p] = (cota[p] || 0) + f.partes[p]; }
    if (!doTipo('gasto').length && !t.length) return '<p class="vazio">Lance o primeiro gasto para ver quem paga quem.</p>';
    return `<h2>Quem paga quem</h2>` + (t.length ? t.sort((a, b) => (b.de === m) - (a.de === m) || (b.para === m) - (a.para === m)).map((x) => `<div class="paga"><p><b>${esc(nome(x.de))}</b> paga <b>${C.brl(x.v)}</b> para <b>${esc(nome(x.para))}</b></p><div><button class="bt p" data-a="acertar" data-de="${x.de}" data-para="${x.para}" data-v="${x.v}">Marcar como pago</button>${regs.get(x.para)?.pix ? `<button class="bt b2 p" data-a="copiapix" data-p="${x.para}">Copiar Pix</button>` : ''}</div></div>`).join('') : '<p class="s">Tudo acertado, ninguém deve nada.</p>')
      + `<h2>Saldo de cada um</h2>` + ids.map((p) => `<div class="barra"><span>${esc(nome(p))}</span><div class="tr">${s[p] ? `<i ${s[p] < 0 ? 'class="n"' : ''} style="width:${Math.max(1.5, (Math.abs(s[p]) / mx) * 50)}%"></i>` : ''}</div><b class="${s[p] > 0 ? 'pos' : s[p] < 0 ? 'neg' : ''}">${s[p] > 0 ? '+' : s[p] < 0 ? '−' : ''}${C.brl(Math.abs(s[p]))}</b></div>`).join('')
      + '<h2>Quanto cada um gastou</h2>' + barras(cota, nome) + '<h2>Para onde foi</h2>' + barras(cat, (k) => CAT[k][0]) + '<button class="bt b2" data-a="copiaresumo" style="margin-top:22px">Copiar resumo para o WhatsApp</button>';
  },
};
function listar() {
  const m = souEu(), q = C.plano(busca), txt = (r) => C.plano([r.desc, r.t === 'acerto' ? 'pagou ' + nome(r.de) + ' ' + nome(r.para) : Object.keys(r.pagou).map(nome).join(' '), CAT[r.cat]?.[0], C.numero(r.total ?? r.v)].join(' '));
  const l = [...doTipo('gasto'), ...doTipo('acerto')].filter((r) => !q || txt(r).includes(q)).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.u - a.u)); let dia = '';
  $('lista').innerHTML = l.map((r) => {
    let cab = ''; if (r.data !== dia) { dia = r.data; cab = `<h3 class="dia s">${diaTxt(dia)}</h3>`; }
    if (r.t === 'acerto') return cab + `<button class="lin" data-a="veracerto" data-id="${r.id}"><span class="ic">${svg(ACERTO)}</span><span class="c"><b>${esc(nome(r.de))} pagou ${esc(nome(r.para))}</b><small>Acerto de contas${marca(r)}</small></span><span class="d"><b>${C.brl(r.v)}</b></span></button>`;
    const f = C.fechar(r), pg = Object.keys(r.pagou), v = f.erro || !m ? 0 : (f.pagou[m] || 0) - (f.partes[m] || 0), dentro = m && !f.erro && (f.pagou[m] || f.partes[m]);
    return cab + `<button class="lin" data-a="ver" data-id="${r.id}"><span class="ic">${svg((CAT[r.cat] || CAT.outros)[1])}</span><span class="c"><b>${esc(r.desc)}</b><small>${pg.length > 1 ? pg.length + ' pessoas pagaram' : esc(nome(pg[0])) + ' pagou'} ${C.brl(r.total)}${marca(r)}</small></span><span class="d ${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}">${f.erro ? '<small>com erro</small>' : !m ? '' : dentro ? `<small>${v > 0 ? 'te devem' : v < 0 ? 'você deve' : 'em dia'}</small><b>${C.brl(Math.abs(v))}</b>` : '<small>você não entrou</small>'}</span></button>`;
  }).join('') || (q ? '<p class="vazio">Nenhum gasto com essa busca.</p>' : !conectou && !PREVIA ? '<p class="vazio">Abrindo a viagem…</p>' : '<div class="vazio"><p>Nenhum gasto ainda.</p><button class="bt" data-a="lancar">Lançar o primeiro gasto</button></div>');
  pintaEstado();
}

// ---------- folhas ----------
const F = $('folha');
function folha(tipo, titulo, corpo, pe = '', cheia = false) {
  const topo = tipoFolha === tipo && F.open ? F.scrollTop : 0; tipoFolha = tipo; F.className = cheia ? 'cheia' : ''; F.setAttribute('aria-label', titulo);
  F.innerHTML = `<div class="cab"><h2>${esc(titulo)}</h2><button data-a="fechar" class="tx">${tipo === 'gasto' ? 'Cancelar' : 'Fechar'}</button></div><div class="corpo">${corpo}</div>${pe ? `<div class="pe">${pe}</div>` : ''}`;
  if (!F.open) F.showModal(); F.scrollTop = topo;
}
function fechar() { rasc = null; tipoFolha = ''; if (F.open) F.close(); F.innerHTML = ''; }
F.addEventListener('close', () => { if (tipoFolha) { rasc = null; tipoFolha = ''; } });
let tAviso = 0, volta = null;
function avisar(t, desfazer) {
  const a = $('aviso'); volta = desfazer || null; a.innerHTML = `<span>${esc(t)}</span>${desfazer ? '<button data-a="desfazer">Desfazer</button>' : ''}`;
  try { a.hidePopover(); } catch { /* fechado */ } a.showPopover?.(); clearTimeout(tAviso); tAviso = setTimeout(() => { try { a.hidePopover(); } catch { /* fechado */ } }, desfazer ? 7000 : 3500);
}
const dizSalvo = (deu, t, desfazer) => avisar(!deu ? 'Não consegui guardar. Confira os dados e tente de novo.' : semRede && !semDisco ? t + '. Guardado no celular, sobe quando a internet voltar.' : t, deu ? desfazer : null);
function copiar(t, ok) {
  const falhou = () => { folha('texto', 'Copie o texto', `<p class="s">O navegador não deixou copiar sozinho. Segure no texto e copie.</p><textarea id="txt" readonly rows="8">${esc(t)}</textarea>`); $('txt').select(); };
  try { navigator.clipboard.writeText(t).then(() => avisar(ok), falhou); } catch { falhou(); }
}

// lançar gasto
const num = (c) => (c ? C.numero(c) : ''), todosIds = () => pessoas().map((p) => p.id);
function novoRasc(g) {
  const t = todosIds(), r = { id: g?.id || novoId(), novo: !g, desc: g?.desc || '', cat: g?.cat || '', data: g?.data || hoje(), total: num(g?.total), um: '', multi: false, pagou: {}, modo: g?.modo || 'igual', quem: t, valor: {}, pct: {}, partes: Object.fromEntries(t.map((p) => [p, 100])), itens: [{ n: '', v: '', quem: t }] };
  if (!g) { r.um = r.prim = souEu() || t[0] || ''; return r; }
  const pg = Object.keys(g.pagou); r.multi = pg.length > 1; r.um = r.prim = pg[0] || ''; for (const p of pg) r.pagou[p] = num(g.pagou[p]);
  if (g.modo === 'igual') r.quem = [...g.div.quem]; else if (g.modo === 'itens') r.itens = g.div.itens.map((i) => ({ n: i.n, v: num(i.v), quem: [...i.quem] })); else if (g.modo === 'partes') r.partes = { ...g.div.v }; else for (const p in g.div.v) r[g.modo][p] = num(g.div.v[p]);
  return r;
}
function montar(r) {
  const total = C.lerValor(r.total) || 0, txt = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, C.lerValor(v) || 0]));
  return { id: r.id, t: 'gasto', desc: r.desc.trim(), cat: r.cat || C.categoria(r.desc), data: r.data || hoje(), total, pagou: r.multi ? txt(r.pagou) : { [r.um]: total }, modo: r.modo, div: r.modo === 'igual' ? { quem: r.quem } : r.modo === 'itens' ? { itens: r.itens.map((i) => ({ n: i.n, v: C.lerValor(i.v) || 0, quem: i.quem })) } : { v: r.modo === 'partes' ? r.partes : txt(r[r.modo]) } };
}
const MODOS = [['igual', 'Igual', ''], ['valor', 'Valor', 'Digite quanto cabe a cada um.'], ['pct', '%', 'Digite a porcentagem de cada um.'], ['partes', 'Partes', 'Casal conta como 2, criança como 0,5.'], ['itens', 'Itens', 'Marque quem consumiu cada item. Os 10% entram na proporção.']];
function naTela(r) { const l = pessoas(), tem = new Set(l.map((p) => p.id)); for (const p of [r.um, ...Object.keys(r.pagou), ...r.quem, ...Object.keys(r.valor), ...Object.keys(r.pct), ...Object.keys(r.partes), ...r.itens.flatMap((i) => i.quem)]) if (p && !tem.has(p) && regs.has(p)) { tem.add(p); l.push(regs.get(p)); } return l; }
function telaGasto() {
  const r = rasc, ps = naTela(r), at = document.activeElement, lado = F.querySelector('.fita')?.scrollLeft || 0, foco = at?.dataset?.a && F.contains(at) ? { ...at.dataset } : null;
  const quem = (p, a, on, mais = '', cl = 'cartao') => `<button type="button" class="${cl}" data-a="${a}" ${mais || `data-v="${p.id}"`} aria-pressed="${!!on}">${rosto(p)}<b>${esc(p.nome)}</b>${cl === 'cartao' ? `<span class="s" data-cota="${p.id}"></span>` : ''}</button>`;
  const cota = (p) => `<output data-cota="${p.id}"></output>`, linha = (p, meio, para = '') => `<div class="pes"><label ${para ? `for="${para}"` : ''}>${rosto(p)}${esc(p.nome)}</label>${meio}</div>`;
  const campo = (p, k, pre) => `<input id="${pre}-${p.id}" data-k="${k}" data-p="${p.id}" inputmode="decimal" autocomplete="off" placeholder="${k === 'pct' ? '0' : '0,00'}" value="${esc(r[k][p.id] || '')}">`;
  let h = `<label class="r" for="g-total">Valor</label><div class="grana"><span>R$</span><input id="g-total" data-k="total" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(r.total)}"></div><label class="r" for="g-desc">O que foi</label><input id="g-desc" data-k="desc" maxlength="80" autocomplete="off" placeholder="Ex.: almoço" value="${esc(r.desc)}">`;
  h += `<div class="tit"><h2>Quem pagou</h2><button type="button" class="tx" data-a="${r.multi ? 'umpaga' : 'multipaga'}">${r.multi ? 'Só uma pessoa pagou' : 'Mais de uma pagou'}</button></div>`;
  h += r.multi ? ps.map((p) => linha(p, campo(p, 'pagou', 'pg'), 'pg-' + p.id)).join('') : `<div class="pils fita">${[...ps].sort((a, b) => (b.id === r.prim) - (a.id === r.prim)).map((p) => quem(p, 'paga', r.um === p.id, '', 'pil')).join('')}</div>`;
  h += `<h2>Como dividir</h2><div class="modos">${MODOS.map(([k, n]) => `<button type="button" data-a="modo" data-v="${k}" aria-pressed="${r.modo === k}">${n}</button>`).join('')}</div><p class="s dica">${MODOS.find(([k]) => k === r.modo)[2]}</p>`;
  h += `<div class="tit"><h2>${r.modo === 'itens' ? 'Itens' : 'Quem divide'}</h2>${r.modo === 'igual' ? `<button type="button" class="tx" data-a="ninguem">${r.quem.length ? 'Desmarcar todos' : 'Marcar todos'}</button>` : ''}</div>`;
  if (r.modo === 'igual') h += `<div class="cartoes">${ps.map((p) => quem(p, 'divide', r.quem.includes(p.id))).join('')}</div><p class="s" id="cada" role="status"></p>`;
  if (r.modo === 'valor' || r.modo === 'pct') h += ps.map((p) => linha(p, (r.modo === 'pct' ? cota(p) : '') + campo(p, r.modo, 'v'), 'v-' + p.id)).join('') + '<button type="button" class="tx" data-a="resto">Dividir o que falta entre os vazios</button>';
  if (r.modo === 'partes') h += ps.map((p) => linha(p, `${cota(p)}<span class="pas"><button type="button" data-a="menos" data-p="${p.id}" aria-label="Tirar meia parte de ${esc(p.nome)}">−</button><b id="n-${p.id}">${((r.partes[p.id] || 0) / 100).toLocaleString('pt-BR')}</b><button type="button" data-a="somar" data-p="${p.id}" aria-label="Somar meia parte a ${esc(p.nome)}">+</button></span>`)).join('');
  if (r.modo === 'itens') h += r.itens.map((it, i) => `<div class="item"><div class="l"><input id="in-${i}" data-k="itn" data-i="${i}" maxlength="60" autocomplete="off" aria-label="Nome do item ${i + 1}" placeholder="Item ${i + 1}" value="${esc(it.n)}"><input id="iv-${i}" data-k="itv" data-i="${i}" inputmode="decimal" autocomplete="off" aria-label="Valor do item ${i + 1}" placeholder="0,00" value="${esc(it.v)}"><button type="button" data-a="tiraitem" data-i="${i}" aria-label="Remover item ${i + 1}">✕</button></div><div class="pils">${ps.map((p) => quem(p, 'itquem', it.quem.includes(p.id), `data-i="${i}" data-p="${p.id}"`, 'pil')).join('')}</div></div>`).join('') + `<div class="dois"><button type="button" class="bt b2" data-a="maisitem">Outro item</button><button type="button" class="bt b2" data-a="dez">Total com 10%</button></div><p class="s" id="extra" style="margin:10px 0"></p>` + ps.map((p) => linha(p, cota(p))).join('');
  h += `<h2>Categoria</h2><div class="cats">${Object.entries(CAT).map(([k, [n, d]]) => `<button type="button" data-a="cat" data-v="${k}" aria-pressed="false">${svg(d)}<span>${n}</span></button>`).join('')}</div><label class="r" for="g-data">Dia</label><input id="g-data" data-k="data" type="date" value="${r.data}">`;
  folha('gasto', r.novo ? 'Novo gasto' : 'Editar gasto', h, '<p class="erro" id="g-erro" role="status"></p><button class="bt" data-a="salvar">Salvar gasto</button>', true); previa(); if (lado && F.querySelector('.fita')) F.querySelector('.fita').scrollLeft = lado;
  if (foco) [...F.querySelectorAll('[data-a]')].find((e) => ['a', 'v', 'p', 'i'].every((k) => e.dataset[k] === foco[k]))?.focus({ preventScroll: true });
}
function previa(mostrar) {
  if (!rasc) return; const g = montar(rasc), f = C.fechar(g), d = C.dividir(g);
  F.querySelectorAll('[data-cota]').forEach((o) => { const p = o.dataset.cota, v = (f.erro ? d.partes : f.partes)?.[p] ?? (g.modo === 'pct' ? Math.round((g.total * (g.div.v[p] || 0)) / 10000) : 0); o.textContent = v ? C.brl(v) : ''; });
  F.querySelectorAll('[data-a=cat]').forEach((e) => e.setAttribute('aria-pressed', e.dataset.v === g.cat));
  if ($('cada')) $('cada').textContent = d.partes && rasc.quem.length > 1 ? `${rasc.quem.length} pessoas, cerca de ${C.brl(Math.round(g.total / rasc.quem.length))} cada.` : '';
  if ($('extra')) $('extra').textContent = d.extra > 0 ? `Serviço ou gorjeta: ${C.brl(d.extra)}, na proporção do que cada um consumiu.` : d.extra < 0 ? `Desconto: ${C.brl(-d.extra)}, na proporção do que cada um consumiu.` : '';
  let t = ''; if (f.falta) t = (f.pagadores ? 'Quem pagou: ' : '') + (f.falta > 0 ? 'faltam ' : 'passou ') + (rasc.modo === 'pct' && !f.pagadores ? C.numero(Math.abs(f.falta)) + '%' : C.brl(Math.abs(f.falta))); else if (mostrar) t = f.erro || '';
  $('g-erro').textContent = maiusc(t); return f.erro ? null : g;
}
const irPara = (id) => { const e = $(id); e?.focus(); e?.scrollIntoView({ block: 'center' }); };
function passo(p, k) { rasc.partes[p] = Math.max(0, Math.min(2000, (rasc.partes[p] || 0) + k)); $('n-' + p).textContent = (rasc.partes[p] / 100).toLocaleString('pt-BR'); previa(); }

function telaVer(id) {
  const g = regs.get(id), f = C.fechar(g), l = (o) => Object.entries(o || {}).map(([p, v]) => `<div class="pes"><label>${rosto(regs.get(p))}${esc(nome(p))}</label><output>${C.brl(v)}</output></div>`).join('');
  folha('ver', g.desc, `<div class="num"><b>${C.brl(g.total)}</b><small>${diaTxt(g.data)}</small></div>${g.por ? `<p class="s">Lançado ou editado por ${esc(nome(g.por))}.</p>` : ''}<h2>Quem pagou</h2>${l(f.pagou)}<h2>Quem divide</h2>${l(f.partes)}${g.modo === 'itens' ? '<h2>Itens</h2>' + g.div.itens.map((i) => `<div class="lin"><span class="c"><b>${esc(i.n || 'Item')}</b><small>${i.quem.map((p) => esc(nome(p))).join(', ')}</small></span><span class="d">${C.brl(i.v)}</span></div>`).join('') : ''}`, `<div class="dois"><button class="bt b2 ap" data-a="apagar" data-id="${id}">Apagar</button><button class="bt" data-a="editar" data-id="${id}">Editar</button></div>`);
}
function telaAcerto(a) {
  const ps = pessoas(), sel = (id, v) => `<select id="${id}">${[...ps, ...(regs.get(v)?.x ? [regs.get(v)] : [])].map((p) => `<option value="${p.id}" ${p.id === v ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select>`;
  folha('acerto', a.id ? 'Editar pagamento' : 'Marcar como pago', `<div class="dois"><div><label class="r" for="a-de">Quem pagou</label>${sel('a-de', a.de)}</div><div><label class="r" for="a-para">Quem recebeu</label>${sel('a-para', a.para)}</div></div><label class="r" for="a-v">Valor em reais</label><input id="a-v" inputmode="decimal" autocomplete="off" value="${num(a.v)}"><p class="s" style="margin-top:10px">Se foi só uma parte, mude o valor. O app não move dinheiro, só anota.</p><p class="erro" id="a-erro" role="status"></p><button class="bt" data-a="salvaacerto" data-id="${a.id || ''}">Salvar</button>${a.id ? `<button class="bt b2 ap" data-a="apagar" data-id="${a.id}">Apagar pagamento</button>` : ''}`);
}
function telaQuem() {
  if (!PREVIA && !conectou && !regs.size) return;
  const ps = pessoas();
  folha('quem', 'Quem é você?', ps.length ? `<p class="s">Só para o app saber de quem é este celular.</p>${ps.map((p) => `<button class="lin" data-a="soueu" data-p="${p.id}">${rosto(p)}<span class="c"><b>${esc(p.nome)}</b></span>${p.id === souEu() ? '<span class="tx">É você</span>' : ''}</button>`).join('')}<label class="r" for="q-nome">Não está na lista?</label><input id="q-nome" maxlength="40" autocomplete="off" placeholder="Seu nome"><button class="bt b2" data-a="entrar">Entrar</button>`
    : `<label class="r" for="q-nome">Seu nome</label><input id="q-nome" maxlength="40" autocomplete="off"><label class="r" for="q-gente">Quem mais vai</label><textarea id="q-gente" style="font-size:16px;word-break:normal" placeholder="Um nome por linha, ou separados por vírgula"></textarea><p class="s" style="margin-top:6px">Coloque a turma toda já. Cada nome vira um cartão para marcar na hora de lançar, e cada um só toca no próprio nome quando entrar.</p><button class="bt" data-a="entrar">Começar</button>`);
}
// Logo depois de dizer quem é. Quem já tem chave não passa por aqui, e pular não mexe em nada.
function telaPix() {
  const p = regs.get(souEu()); if (!p || p.pix) return;
  folha('pix', `Oi, ${p.nome}`, `<label class="r" for="x-pix" style="margin-top:0">Sua chave Pix, para receber</label><input id="x-pix" maxlength="80" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Celular, e-mail ou chave aleatória"><p class="s" style="margin-top:8px">Quem te dever copia a chave na hora de pagar. Quem tem o link da viagem vê a chave. Se preferir, use uma chave aleatória.</p><p class="erro" id="x-erro" role="status"></p><button class="bt" data-a="salvapix">Salvar chave</button><button class="bt b2" data-a="fechar">Deixar para depois</button><p class="s" style="margin-top:10px;text-align:center">Depois, é só tocar no seu nome lá em cima.</p>`);
}
function telaTurma() {
  if (!souEu()) return telaQuem();
  folha('turma', 'Turma', `${pessoas().map((p) => `<button class="lin" data-a="pessoa" data-p="${p.id}">${rosto(p)}<span class="c"><b>${esc(p.nome)}${p.id === souEu() && p.nome !== 'Você' ? ' (você)' : ''}</b><small>${p.pix ? 'Pix: ' + esc(p.pix) : 'Sem chave Pix'}</small></span><span class="tx">Editar</span></button>`).join('')}<button class="bt b2" data-a="pessoa">Adicionar pessoa</button>${PREVIA ? '' : '<button class="bt" data-a="copialink">Copiar link da viagem</button><p class="s" style="margin-top:8px">Quem tiver o link vê e muda as contas. Mande só para a turma.</p>'}<button class="tx" data-a="quem">Não sou ${esc(nome(eu))}</button>`);
}
function telaPessoa(p) {
  folha('pessoa', p ? 'Editar pessoa' : 'Adicionar pessoa', `<label class="r" for="p-nome">Nome</label><input id="p-nome" maxlength="40" autocomplete="off" value="${esc(p?.nome || '')}"><label class="r" for="p-pix">Chave Pix, se quiser</label><input id="p-pix" maxlength="80" autocomplete="off" value="${esc(p?.pix || '')}"><p class="s" style="margin-top:6px">A turma toda vê a chave.</p><p class="erro" id="p-erro" role="status"></p><button class="bt" data-a="salvapessoa" data-p="${p?.id || ''}">Salvar</button>${p ? `<button class="bt b2 ap" data-a="tirapessoa" data-p="${p.id}">Tirar da viagem</button>` : ''}`);
}
function resumoTxt() {
  const t = C.simplificar(saldos()), tot = doTipo('gasto').reduce((a, g) => a + (C.fechar(g).base || 0), 0);
  return `*${TITULO}*\nTotal: ${C.brl(tot)}\n\n` + (t.length ? t.map((x) => `${nome(x.de)} paga ${C.brl(x.v)} para ${nome(x.para)}${regs.get(x.para)?.pix ? ' (Pix: ' + regs.get(x.para).pix + ')' : ''}`).join('\n') : 'Tudo acertado, ninguém deve nada.');
}
const abrirNovo = (r) => { rasc = r; telaGasto(); };

// ---------- toques ----------
const A = {
  aba: (d) => { aba = d.v; desenhar(); scrollTo(0, 0); }, fechar: () => { fechar(); }, turma: telaTurma, quem: telaQuem,
  desfazer: () => { const f = volta; $('aviso').hidePopover(); f?.(); },
  usarcodigo: () => { const c = $('cod').value.trim().toLowerCase().replace(/^.*#/, ''); if (!/^[a-z0-9-]{8,60}$/.test(c)) return avisar('Confira o código.'); location.hash = c; },
  soueu: (d) => { eu = d.p; guardar(); fechar(); desenhar(); telaPix(); },
  salvapix: () => { const pix = $('x-pix').value.trim(), p = regs.get(souEu()); if (!pix) { $('x-erro').textContent = 'Digite a chave ou deixe para depois.'; return $('x-pix').focus(); } fechar(); dizSalvo(gravar({ ...p, pix }), 'Chave Pix salva'); },
  entrar: () => {
    const n = $('q-nome').value.trim(); if (!n) return irPara('q-nome'); const ps = pessoas(), novos = [];
    const por = (x) => { const j = [...ps, ...novos].find((p) => C.plano(p.nome) === C.plano(x)); if (j) return j.id; const p = { id: novoId(), t: 'pessoa', nome: x.slice(0, 40), pix: '' }; novos.push(p); return p.id; };
    eu = por(n); ($('q-gente')?.value || '').split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean).forEach(por); fechar(); gravar(...novos); telaPix();
  },
  pessoa: (d) => telaPessoa(regs.get(d.p)),
  salvapessoa: (d) => { const n = $('p-nome').value.trim(), a = regs.get(d.p); if (!n) { $('p-erro').textContent = 'Coloque um nome.'; return; } if (pessoas().some((p) => p.id !== d.p && C.plano(p.nome) === C.plano(n))) { $('p-erro').textContent = 'Já tem alguém com esse nome. Coloque um sobrenome.'; return; } const pix = $('p-pix').value.trim(); fechar(); gravar({ id: a?.id || novoId(), t: 'pessoa', nome: n, pix }); },
  tirapessoa: (d) => { if (usados().has(d.p)) { $('p-erro').textContent = 'Essa pessoa está em algum gasto. Tire dela os gastos antes.'; return; } const a = { ...regs.get(d.p) }; fechar(); gravar({ ...a, x: 1 }); avisar(a.nome + ' saiu da viagem', () => gravar(a)); if (!souEu()) telaQuem(); },
  copialink: () => copiar(location.origin + location.pathname + '#' + codigo, 'Link copiado. Cole no grupo.'),
  lancar: () => { if (!souEu()) return telaQuem(); abrirNovo(novoRasc()); irPara('g-total'); },
  ver: (d) => telaVer(d.id), editar: (d) => { abrirNovo(novoRasc(regs.get(d.id))); F.scrollTop = 0; },
  cat: (d) => { rasc.cat = d.v; telaGasto(); }, paga: (d) => { rasc.um = d.v; telaGasto(); }, modo: (d) => { rasc.modo = d.v; telaGasto(); },
  divide: (d) => { const q = rasc.quem, k = q.indexOf(d.v); rasc.quem = k < 0 ? [...q, d.v] : q.filter((p) => p !== d.v); telaGasto(); }, ninguem: () => { rasc.quem = rasc.quem.length ? [] : todosIds(); telaGasto(); },
  multipaga: () => { if (!rasc.multi) { rasc.multi = true; rasc.pagou = { [rasc.um]: rasc.total }; } telaGasto(); }, umpaga: () => { rasc.multi = false; telaGasto(); },
  menos: (d) => passo(d.p, -50), somar: (d) => passo(d.p, 50),
  resto: () => {
    const g = montar(rasc), o = rasc[rasc.modo], vaz = naTela(rasc).map((p) => p.id).filter((p) => !(C.lerValor(o[p]) > 0)), f = (rasc.modo === 'pct' ? 10000 : g.total) - C.soma(g.div.v);
    if (!(f > 0) || !vaz.length) return avisar(f > 0 ? 'Não tem ninguém vazio.' : g.total ? 'Não falta nada para dividir.' : 'Digite o valor primeiro.'); const r = C.repartir(f, Object.fromEntries(vaz.map((p) => [p, 1])), rasc.id); for (const p of vaz) o[p] = num(r[p]); telaGasto();
  },
  maisitem: () => { rasc.itens.push({ n: '', v: '', quem: todosIds() }); telaGasto(); irPara('in-' + (rasc.itens.length - 1)); },
  tiraitem: (d) => { rasc.itens.splice(+d.i, 1); if (!rasc.itens.length) rasc.itens.push({ n: '', v: '', quem: todosIds() }); telaGasto(); },
  itquem: (d) => { const it = rasc.itens[+d.i]; it.quem = it.quem.includes(d.p) ? it.quem.filter((p) => p !== d.p) : [...it.quem, d.p]; telaGasto(); },
  dez: () => { const s = rasc.itens.reduce((a, i) => a + (C.lerValor(i.v) || 0), 0); if (!s) return avisar('Coloque o valor dos itens primeiro.'); rasc.total = num(Math.round(s * 1.1)); telaGasto(); avisar('Total agora: ' + C.brl(Math.round(s * 1.1))); },
  salvar: () => {
    if (!C.lerValor(rasc.total)) { previa(true); return irPara('g-total'); } if (rasc.modo === 'itens') { const l = rasc.itens.filter((i) => C.lerValor(i.v) || i.n); if (l.length) rasc.itens = l; }
    const g = previa(true); if (!g) return; if (!g.desc) g.desc = 'Gasto'; const novo = rasc.novo; fechar(); if (novo) { aba = 'gastos'; busca = ''; } dizSalvo(gravar(g), novo ? 'Gasto lançado' : 'Gasto atualizado', novo ? () => { const a = regs.get(g.id); if (a) gravar({ ...a, x: 1 }); } : null);
  },
  apagar: (d) => { const a = { ...regs.get(d.id) }; fechar(); gravar({ ...a, x: 1 }); avisar('Apagado', () => gravar(a)); },
  acertar: (d) => telaAcerto({ de: d.de, para: d.para, v: +d.v }), veracerto: (d) => telaAcerto(regs.get(d.id)),
  salvaacerto: (d) => { const de = $('a-de').value, para = $('a-para').value, v = C.lerValor($('a-v').value); if (de === para || !v) { $('a-erro').textContent = v ? 'Escolha duas pessoas diferentes.' : 'Digite o valor.'; return; } const data = regs.get(d.id)?.data || hoje(); fechar(); dizSalvo(gravar({ id: d.id || novoId(), t: 'acerto', de, para, v, data }), 'Pagamento anotado'); },
  copiapix: (d) => copiar(regs.get(d.p).pix, 'Pix de ' + nome(d.p) + ' copiado'), copiaresumo: () => copiar(resumoTxt(), 'Resumo copiado. Cole no grupo.'),
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset); else if (e.target === F && tipoFolha !== 'gasto') fechar(); });
document.addEventListener('input', (e) => {
  const t = e.target, d = t.dataset; if (t.id === 'busca') { busca = t.value; return listar(); }
  if (!d.k || !rasc) return; const r = rasc; if (d.k === 'itn') r.itens[+d.i].n = t.value; else if (d.k === 'itv') r.itens[+d.i].v = t.value; else if (d.p) r[d.k][d.p] = t.value; else r[d.k] = t.value; previa();
});
document.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !e.target.matches?.('input')) return; if (e.target.id === 'cod') A.usarcodigo(); else if (e.target.closest('#folha')) { e.preventDefault(); e.target.blur(); } });

// ---------- começo ----------
addEventListener('hashchange', () => location.reload());
// Guarda a página no celular para o app abrir também sem internet. Se sair versão nova, troca sozinho quando não há nada aberto.
let trocar = false; const trocaJa = () => { if (trocar && !F.open && document.activeElement?.id !== 'busca') { trocar = false; location.reload(); } };
if (!PREVIA && 'serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, tinha = !!sw.controller; let reg = null; sw.register('sw.js').then((r) => { reg = r; }).catch(() => {});
  sw.addEventListener('controllerchange', () => { if (tinha) { trocar = true; trocaJa(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg?.update().catch(() => {}); }); F.addEventListener('close', () => setTimeout(trocaJa, 300));
}
if (PREVIA) { C.receber(regs, exemplo(), pend); eu = 'exv'; conectou = true; } else carregar();
desenhar();
if (!PREVIA && codigo) {
  sincronizar(); setInterval(() => { if (!document.hidden) sincronizar(); }, DE_QUANTO_EM_QUANTO);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); }); addEventListener('online', () => sincronizar()); addEventListener('offline', () => { semRede = 'rede'; desenhar(); });
}
}
