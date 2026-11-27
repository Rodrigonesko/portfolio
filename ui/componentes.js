/* Comportamento dos componentes, adaptado do Arc UI (https://uiarc.dev) para JavaScript puro.
   MIT, Copyright (c) 2026 Elia Kuratli. Texto completo em ui/LICENCA-ARC.txt. */
(() => {
  'use strict';
  const reduzir = matchMedia('(prefers-reduced-motion: reduce)');

  // mostra um único ícone (ou rótulo) entre os irmãos marcados com data-icone
  function trocar(caixa, nome) {
    caixa.querySelectorAll('[data-icone]').forEach(el => el.toggleAttribute('data-oculto', el.dataset.icone !== nome));
  }

  // navegação em abas: o marcador desliza até o link da seção atual
  function abas(faixa) {
    const marca = faixa.querySelector('.faixa__marca');
    let atual = null;
    function posicionar() {
      if (!atual || !atual.offsetWidth) { faixa.removeAttribute('data-marcada'); return; }
      // na primeira aparição o marcador surge no lugar, sem vir deslizando do começo
      const surgindo = !faixa.hasAttribute('data-marcada');
      faixa.toggleAttribute('data-salto', surgindo);
      marca.style.width = atual.offsetWidth + 'px';
      marca.style.transform = `translateX(${atual.offsetLeft}px)`;
      if (surgindo) marca.getBoundingClientRect();
      faixa.setAttribute('data-marcada', '');
    }
    if ('ResizeObserver' in window) {
      const observador = new ResizeObserver(posicionar);
      observador.observe(faixa);
      faixa.querySelectorAll('a').forEach(a => observador.observe(a));
    }
    return {
      marcar(link) {
        atual = link && faixa.contains(link) ? link : null;
        posicionar();
      },
    };
  }

  // menu suspenso de escolha única
  function menu({ botao, painel, aoEscolher }) {
    const itens = [...painel.querySelectorAll('[role="menuitemradio"]')];
    const marca = painel.querySelector('.menu__marca');

    // com o ponteiro o realce desliza; pelo teclado ele pula direto
    function realcar(item, deslizar) {
      painel.toggleAttribute('data-deslizar', deslizar && painel.hasAttribute('data-realce'));
      marca.style.height = item.offsetHeight + 'px';
      marca.style.transform = `translateY(${item.offsetTop}px)`;
      painel.setAttribute('data-realce', '');
    }
    function abrir(focar) {
      painel.removeAttribute('data-realce');
      painel.hidden = false;
      botao.setAttribute('aria-expanded', 'true');
      if (focar) (itens.find(i => i.getAttribute('aria-checked') === 'true') || itens[0]).focus();
    }
    function fechar(devolverFoco) {
      if (painel.hidden) return;
      painel.hidden = true;
      botao.setAttribute('aria-expanded', 'false');
      if (devolverFoco) botao.focus();
    }

    // detail 0 = acionado pelo teclado: o foco entra no menu
    botao.addEventListener('click', e => (painel.hidden ? abrir(e.detail === 0) : fechar(false)));
    botao.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); abrir(true); }
    });
    itens.forEach((item, i) => {
      item.addEventListener('click', () => { aoEscolher(item); fechar(true); });
      item.addEventListener('pointermove', () => realcar(item, true));
      item.addEventListener('focus', () => realcar(item, false));
      item.addEventListener('keydown', e => {
        const destino = {
          ArrowDown: (i + 1) % itens.length,
          ArrowUp: (i - 1 + itens.length) % itens.length,
          Home: 0,
          End: itens.length - 1,
        }[e.key];
        if (destino !== undefined) { e.preventDefault(); itens[destino].focus(); }
        if (e.key === 'Tab') fechar(false);
      });
    });
    painel.addEventListener('pointerleave', () => {
      const focado = itens.find(i => i === document.activeElement);
      if (focado) realcar(focado, true); else painel.removeAttribute('data-realce');
    });
    document.addEventListener('pointerdown', e => {
      if (!painel.contains(e.target) && !botao.contains(e.target)) fechar(false);
    });

    return {
      get aberto() { return !painel.hidden; },
      fechar,
      marcar(item) { itens.forEach(i => i.setAttribute('aria-checked', String(i === item))); },
    };
  }

  // controle segmentado: um só item na ordem do Tab, setas trocam a escolha
  function segmentado(grupo, aoEscolher) {
    const botoes = [...grupo.querySelectorAll('button')];
    botoes.forEach((botao, i) => {
      botao.addEventListener('click', () => aoEscolher(botao));
      botao.addEventListener('keydown', e => {
        const destino = {
          ArrowRight: (i + 1) % botoes.length,
          ArrowDown: (i + 1) % botoes.length,
          ArrowLeft: (i - 1 + botoes.length) % botoes.length,
          ArrowUp: (i - 1 + botoes.length) % botoes.length,
          Home: 0,
          End: botoes.length - 1,
        }[e.key];
        if (destino === undefined) return;
        e.preventDefault();
        botoes[destino].focus({ preventScroll: true });
        aoEscolher(botoes[destino]);
      });
    });
    return {
      marcar(valorAtivo) {
        botoes.forEach(b => {
          const ativo = valorAtivo(b);
          b.setAttribute('aria-pressed', String(ativo));
          b.tabIndex = ativo ? 0 : -1;
        });
      },
    };
  }

  // linha do tempo: cada item abre e fecha os próprios detalhes
  function linhaDoTempo(lista) {
    const gatilhos = [...lista.querySelectorAll('.tempo__gatilho')];
    gatilhos.forEach((gatilho, i) => {
      gatilho.addEventListener('click', () => {
        const abrir = gatilho.getAttribute('aria-expanded') !== 'true';
        gatilho.setAttribute('aria-expanded', String(abrir));
        gatilho.closest('.tempo__item').toggleAttribute('data-fechado', !abrir);
      });
      gatilho.addEventListener('keydown', e => {
        const destino = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: gatilhos.length - 1 }[e.key];
        if (destino === undefined) return;
        e.preventDefault();
        gatilhos[destino]?.focus();
      });
    });
  }

  // cartão com detalhes: o diálogo cresce a partir do cartão e volta para ele ao fechar
  function detalhes(gatilho) {
    const dialogo = document.getElementById(gatilho.dataset.abre);
    const cartao = gatilho.closest('.cartao');
    let fechando = false;

    function noCartao() {
      const c = cartao.getBoundingClientRect(), d = dialogo.getBoundingClientRect();
      const x = c.left + c.width / 2 - (d.left + d.width / 2);
      const y = c.top + c.height / 2 - (d.top + d.height / 2);
      return { transform: `translate(${x}px, ${y}px) scale(${c.width / d.width}, ${c.height / d.height})`, opacity: 0 };
    }
    const noLugar = { transform: 'none', opacity: 1 };

    function fechar() {
      if (!dialogo.open || fechando) return;
      if (reduzir.matches || !dialogo.animate) { dialogo.close(); return; }
      fechando = true;
      const volta = dialogo.animate([noLugar, noCartao()], { duration: 240, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
      const terminar = () => { if (!fechando) return; fechando = false; dialogo.close(); volta.cancel(); };
      volta.onfinish = terminar;
      setTimeout(terminar, 400); // aba em segundo plano pode não avisar o fim da animação
    }

    gatilho.addEventListener('click', () => {
      dialogo.showModal();
      dialogo.scrollTop = 0;
      if (!reduzir.matches && dialogo.animate) {
        dialogo.animate([noCartao(), noLugar], { duration: 360, easing: 'cubic-bezier(.22,1,.36,1)' });
      }
    });
    dialogo.addEventListener('cancel', e => { e.preventDefault(); fechar(); });
    // alguns navegadores não focam o botão no clique: o foco volta para ele de qualquer forma
    dialogo.addEventListener('close', () => gatilho.focus({ preventScroll: true }));
    dialogo.addEventListener('click', e => {
      // o próprio <dialog> só é alvo quando o clique cai no fundo escurecido
      if (e.target === dialogo || e.target.closest('[data-fechar]')) fechar();
    });
  }

  async function escreverNaAreaDeTransferencia(texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch (e) {}
    const campo = document.createElement('textarea');
    campo.value = texto;
    campo.setAttribute('readonly', '');
    campo.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(campo);
    campo.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    campo.remove();
    return ok;
  }

  // botão de copiar: confirma no próprio botão e avisa o leitor de tela
  function copiar(botao) {
    const aviso = botao.nextElementSibling;
    const icones = botao.querySelector('.troca');
    const rotulos = botao.querySelector('.copiar__rotulo');
    let volta = 0;
    const estado = (icone, texto) => {
      trocar(icones, icone);
      trocar(rotulos, icone);
      aviso.textContent = texto;
    };
    botao.addEventListener('click', async () => {
      const origem = document.querySelector(botao.dataset.copiar);
      const ok = await escreverNaAreaDeTransferencia(origem.textContent.trim());
      clearTimeout(volta);
      estado(ok ? 'certo' : 'erro', ok ? 'E-mail copiado' : 'Não foi possível copiar. Selecione o e-mail e copie manualmente.');
      botao.focus({ preventScroll: true });
      volta = setTimeout(() => estado('copiar', ''), 1800);
    });
  }

  window.Componentes = { trocar, abas, menu, segmentado, linhaDoTempo, detalhes, copiar };
})();
