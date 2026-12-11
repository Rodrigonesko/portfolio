/* Mapa de contribuições do GitHub, no formato do "Activity heatmap" do Arc UI (https://uiarc.dev).
   MIT, Copyright (c) 2026 Elia Kuratli. Texto completo em ui/LICENCA-ARC.txt. */
(() => {
  'use strict';
  const USUARIO = 'Rodrigonesko';
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

  const mapa = document.getElementById('gh-mapa');
  const grade = document.getElementById('gh-grade');
  const meses = document.getElementById('gh-meses');
  const rolagem = grade.closest('.mapa__rolagem');
  const dica = document.getElementById('gh-dica');
  const legenda = mapa.querySelector('.mapa__legenda');

  const fmtDia = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fmtMes = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });
  const descrever = d => {
    const n = d.count;
    const quantas = n === 0 ? 'Nenhuma contribuição' : n === 1 ? '1 contribuição' : n.toLocaleString('pt-BR') + ' contribuições';
    return `${quantas} em ${fmtDia.format(new Date(d.date + 'T00:00:00Z'))}`;
  };

  // ---------- dica que desliza entre os dias ----------
  let sumirDica = 0;
  function mostrarDica(celula, deslizar) {
    clearTimeout(sumirDica);
    const jaVisivel = dica.hasAttribute('data-visivel');
    dica.textContent = celula.getAttribute('aria-label');
    const m = mapa.getBoundingClientRect(), c = celula.getBoundingClientRect();
    const largura = dica.offsetWidth, altura = dica.offsetHeight;
    // presa às bordas do cartão, para não criar rolagem lateral
    const x = Math.max(8, Math.min(m.width - largura - 8, c.left - m.left + c.width / 2 - largura / 2));
    const y = c.top - m.top - altura - 8;
    dica.toggleAttribute('data-salto', !jaVisivel || !deslizar);
    dica.style.transform = `translate(${x}px, ${y}px)`;
    dica.getBoundingClientRect();
    dica.setAttribute('data-visivel', '');
  }
  function esconderDica() { clearTimeout(sumirDica); dica.removeAttribute('data-visivel'); }

  // ---------- teclado e ponteiro ----------
  function ligarInteracoes(linhas, celulas) {
    let atual = celulas[celulas.length - 1];
    atual.tabIndex = 0;
    const porPosicao = (dia, semana) => {
      const c = linhas[dia]?.children[semana];
      return c && !c.classList.contains('vazio') ? c : null;
    };
    const focar = celula => {
      if (!celula) return;
      atual.tabIndex = -1;
      atual = celula;
      atual.tabIndex = 0;
      atual.focus();
    };
    grade.addEventListener('keydown', e => {
      if (e.key === 'Escape') { esconderDica(); return; }
      const c = e.target.closest('.mapa__celula');
      if (!c) return;
      const dia = Number(c.dataset.dia), semana = Number(c.dataset.semana);
      const destino = {
        ArrowUp: () => porPosicao(dia - 1, semana),
        ArrowDown: () => porPosicao(dia + 1, semana),
        ArrowLeft: () => porPosicao(dia, semana - 1),
        ArrowRight: () => porPosicao(dia, semana + 1),
        Home: () => celulas[0],
        End: () => celulas[celulas.length - 1],
      }[e.key];
      if (!destino) return;
      e.preventDefault();
      focar(destino());
    });
    grade.addEventListener('focusin', e => {
      if (e.target.matches('.mapa__celula')) mostrarDica(e.target, false);
    });
    grade.addEventListener('focusout', e => { if (!grade.contains(e.relatedTarget)) esconderDica(); });
    grade.addEventListener('pointerover', e => {
      const c = e.target.closest('.mapa__celula:not(.vazio)');
      if (c) mostrarDica(c, true);
    });
    grade.addEventListener('pointerleave', e => {
      // no toque a dica fica um tempo na tela antes de sumir
      if (e.pointerType === 'touch') sumirDica = setTimeout(esconderDica, 2400);
      else if (!grade.contains(document.activeElement)) esconderDica();
    });
    rolagem.addEventListener('scroll', esconderDica, { passive: true });
  }

  // ---------- legenda: passar o cursor mostra um nível; clicar fixa ----------
  function ligarLegenda() {
    const botoes = [...legenda.querySelectorAll('.mapa__nivel')];
    let fixo = null;
    const destacar = n => { if (n === null) delete grade.dataset.destaque; else grade.dataset.destaque = n; };
    botoes.forEach((b, i) => {
      b.tabIndex = i === 0 ? 0 : -1;
      b.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') destacar(b.dataset.n); });
      b.addEventListener('pointerleave', () => destacar(fixo));
      b.addEventListener('focus', () => destacar(b.dataset.n));
      b.addEventListener('blur', () => destacar(fixo));
      b.addEventListener('click', () => {
        fixo = fixo === b.dataset.n ? null : b.dataset.n;
        botoes.forEach(o => o.setAttribute('aria-pressed', String(o.dataset.n === fixo)));
        destacar(fixo);
      });
      b.addEventListener('keydown', e => {
        if (e.key === 'Escape') { destacar(fixo); return; }
        const destino = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: botoes.length - 1 }[e.key];
        if (destino === undefined || !botoes[destino]) return;
        e.preventDefault();
        b.tabIndex = -1;
        botoes[destino].tabIndex = 0;
        botoes[destino].focus();
      });
    });
  }

  // ---------- entrada em onda na primeira vez que o mapa aparece ----------
  function animarEntrada() {
    if (reduzir.matches || !('IntersectionObserver' in window)) return;
    grade.dataset.onda = 'oculta';
    const observador = new IntersectionObserver(([entrada]) => {
      if (!entrada.isIntersecting) return;
      observador.disconnect();
      grade.dataset.onda = 'entrando';
      setTimeout(() => { delete grade.dataset.onda; }, 1200);
    }, { threshold: .35 });
    // observa a área visível: no celular a grade é bem mais larga que o cartão
    observador.observe(rolagem);
  }

  function desenhar(dias) {
    // preenche o começo da primeira semana para alinhar os dias (domingo no topo)
    const deslocamento = new Date(dias[0].date + 'T00:00:00Z').getUTCDay();
    const totalSemanas = Math.ceil((dias.length + deslocamento) / 7);
    const linhas = Array.from({ length: 7 }, () => {
      const linha = document.createElement('div');
      linha.className = 'mapa__linha';
      linha.setAttribute('role', 'row');
      return linha;
    });
    const celulas = [];
    for (let i = 0; i < totalSemanas * 7; i++) {
      const dia = i % 7, semana = Math.floor(i / 7);
      const d = dias[i - deslocamento];
      const c = document.createElement('span');
      c.className = 'mapa__celula';
      if (d) {
        c.setAttribute('role', 'gridcell');
        c.setAttribute('aria-label', descrever(d));
        c.tabIndex = -1;
        c.dataset.n = d.level;
        c.dataset.dia = dia;
        c.dataset.semana = semana;
        c.style.setProperty('--atraso', (semana * 9 + dia * 14) + 'ms');
        celulas.push(c);
      } else {
        c.classList.add('vazio');
        c.setAttribute('role', 'presentation');
      }
      linhas[dia].appendChild(c);
    }
    grade.replaceChildren(...linhas);
    grade.setAttribute('role', 'grid');

    // rótulos dos meses posicionados na coluna da semana em que o mês começa
    const rotulos = [];
    let mesAnterior = -1;
    dias.forEach((d, i) => {
      const data = new Date(d.date + 'T00:00:00Z');
      if (!(i === 0 || (data.getUTCDate() <= 7 && data.getUTCDay() === 0))) return;
      if (data.getUTCMonth() === mesAnterior) return;
      mesAnterior = data.getUTCMonth();
      rotulos.push({ semana: Math.floor((i + deslocamento) / 7), texto: fmtMes.format(data).replace('.', '') });
    });
    const colunas = Array.from({ length: totalSemanas }, () => document.createElement('span'));
    rotulos.forEach((r, k) => {
      const prox = rotulos[k + 1];
      if (prox && prox.semana - r.semana < 3) return; // evita rótulos encavalados
      colunas[r.semana].textContent = r.texto;
    });
    meses.replaceChildren(...colunas);

    // as células crescem para ocupar a largura do cartão (entre 10 e 16px); no celular, rola
    let larguraMapa = 0;
    const ajustar = () => {
      const largura = rolagem.clientWidth;
      // escondido no perfil Pessoal: zera para medir de novo quando voltar a aparecer
      if (!largura || largura === larguraMapa) { larguraMapa = largura; return; }
      larguraMapa = largura;
      const util = largura - 12 - 30; // folga da rolagem e coluna dos dias
      const c = Math.max(10, Math.min(16, Math.floor((util + 3) / totalSemanas) - 3));
      mapa.style.setProperty('--c', c + 'px');
      rolagem.scrollLeft = rolagem.scrollWidth; // começa nas semanas mais recentes
      esconderDica();
    };
    ajustar();
    new ResizeObserver(ajustar).observe(rolagem);

    ligarInteracoes(linhas, celulas);
    ligarLegenda();
    legenda.hidden = false;
    animarEntrada();
  }

  (async function carregar() {
    try {
      const limite = AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined;
      const resp = await fetch(`https://github-contributions-api.jogruber.de/v4/${USUARIO}?y=last`, { signal: limite });
      if (!resp.ok) throw new Error(resp.status);
      const dados = await resp.json();
      const dias = dados.contributions || [];
      if (!dias.length) throw new Error('vazio');

      const total = dados.total && dados.total.lastYear != null
        ? dados.total.lastYear
        : dias.reduce((s, d) => s + d.count, 0);
      document.getElementById('gh-total').textContent = `${total.toLocaleString('pt-BR')} contribuições`;
      grade.setAttribute('aria-label', `${total.toLocaleString('pt-BR')} contribuições no GitHub no último ano`);
      // a seção começa escondida e só aparece com o mapa pronto: se o serviço falhar, ela não aparece
      mapa.closest('section').hidden = false;
      desenhar(dias);
    } catch (e) {
      // sem mapa, a seção fica escondida; o GitHub continua nos links do topo e do contato
    }
  })();
})();
