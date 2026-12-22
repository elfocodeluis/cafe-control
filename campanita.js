// Campanita de avisos (tarea 3 de Vicente, 11 dic 2026). Maqueta: diseno/maquetas/campanita-v1.html.
// Un botón 🔔 junto al chat con el número de cosas pendientes DE VERDAD (public.campanita(), migración
// 20261211_2345_campanita). Un aviso se quita solo cuando se resuelve; al darle clic te lleva a la pantalla.
// Se actualiza cada minuto y al cambiar de pantalla. Suena suave solo cuando aparece un aviso rojo nuevo
// (cobros y pagos) y respeta el botón de sonido de la app.
// No toca app.js: se monta sola cuando aparece el encabezado (renderShell).
window.Campanita = (() => {
  const CADA = 20000; // cada 20 s (antes 60 s): Luis la quiere «en vivo», 22 dic
  let todos = [], avisos = [], total = 0, abierta = false, timer = null, rojosVistos = null, cargando = false, sinFuncion = false;

  const css = `
  .campa-btn { position: relative; }
  .campa-btn .chat-badge { position: absolute; top: -4px; right: -6px; min-width: 17px; height: 17px; font-size: 10px; }
  .campa-pop { position: fixed; z-index: 60; width: min(380px, calc(100vw - 20px)); max-height: min(70vh, 560px); overflow: hidden auto; overscroll-behavior: contain;
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--r, 16px); box-shadow: 0 16px 40px #0003;
    -webkit-backdrop-filter: blur(28px) saturate(1.5); backdrop-filter: blur(28px) saturate(1.5); }
  .campa-pop[hidden] { display: none; }
  /* Barra siempre a la vista para deslizar (Vicente, 13 dic): la Mac la esconde y parecía que no había más avisos. */
  .campa-pop::-webkit-scrollbar { width: 12px; }
  .campa-pop::-webkit-scrollbar-track { background: color-mix(in srgb, var(--text) 8%, transparent); border-radius: 12px; margin: 10px 0; }
  .campa-pop::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--text) 50%, transparent); border-radius: 12px; border: 3px solid transparent; background-clip: padding-box; min-height: 44px; }
  .campa-pop::-webkit-scrollbar-thumb:hover { background-color: color-mix(in srgb, var(--text) 70%, transparent); }
  .campa-todos { position: sticky; bottom: 0; display: block; width: 100%; padding: 11px 14px; border: 0; border-top: 1px solid var(--border);
    background: var(--surface-2); color: var(--accent, inherit); font: inherit; font-weight: 600; cursor: pointer; }
  .campa-todos:hover, .campa-todos:focus-visible { filter: brightness(1.15); outline: none; }
  /* «Ver todos»: cada aviso con lo que significa y qué hacer (Luis, 13 dic) */
  .campa-lista h2 { margin: 0 0 4px; } .campa-lista > p { margin: 0 0 14px; color: var(--muted); }
  .campa-lista .campa-g { padding: 14px 0 6px; }
  .campa-item { display: flex; gap: 12px; align-items: flex-start; padding: 12px 0; border-top: 1px solid var(--border); }
  .campa-item .campa-t span { display: block; margin-top: 2px; }
  .campa-item .campa-que { color: inherit; opacity: .85; font-size: 13px; margin-top: 6px; }
  .campa-item .btn { flex: none; align-self: flex-start; }
  .campa-bs { flex: none; display: flex; flex-direction: column; gap: 6px; align-items: stretch; }
  .campa-desc { opacity: .6; } .campa-vd { margin: 14px 0 4px; }
  .campa-det { margin: 8px 0 0; padding: 0 0 0 16px; font-size: 13px; line-height: 1.5; }
  .campa-det li { overflow-wrap: anywhere; }
  .campa-h { display: flex; justify-content: space-between; align-items: baseline; padding: 12px 14px 8px; }
  .campa-h b { font-size: 16px; } .campa-h small { color: var(--muted); }
  .campa-g { padding: 6px 14px 2px; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
  .campa-a { display: flex; gap: 10px; align-items: flex-start; width: 100%; padding: 10px 14px; border: 0; border-top: 1px solid var(--border);
    background: none; color: inherit; text-align: left; font: inherit; cursor: pointer; }
  .campa-a:hover, .campa-a:focus-visible { background: var(--surface-2); outline: none; }
  .campa-p { flex: none; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; font-size: 15px; }
  .campa-rojo { background: var(--err-soft); } .campa-naranja { background: var(--warn-soft); } .campa-azul { background: var(--info-soft); }
  .campa-t { flex: 1; min-width: 0; } .campa-t b { display: block; font-size: 14px; }
  .campa-t span { color: var(--muted); font-size: 12.5px; overflow-wrap: anywhere; }
  .campa-ir { flex: none; color: var(--muted); align-self: center; }
  .campa-v { padding: 26px 14px; text-align: center; color: var(--muted); } .campa-v b { display: block; font-size: 28px; margin-bottom: 4px; }
  /* Tarjeta de Home (Luis, 13 dic): roja y latiendo mientras haya pendientes; verde y quieta cuando todo está al día. */
  .campa-home { display: flex; align-items: center; gap: 14px; width: 100%; margin: 0 0 16px; padding: 14px 18px; border-radius: var(--r, 16px);
    border: 1px solid var(--ok); background: var(--ok-soft); color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .campa-home-i { flex: none; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font-size: 22px; background: var(--surface); }
  .campa-home-t { flex: 1; min-width: 0; } .campa-home-t b { display: block; font-size: 17px; }
  .campa-home-t span { color: var(--muted); font-size: 13px; overflow-wrap: anywhere; }
  .campa-home-ir { flex: none; font-weight: 600; }
  .campa-home.hay { border-color: var(--err); background: var(--err-soft); animation: campa-late 1.6s ease-in-out infinite; }
  .campa-home.hay .campa-home-t b, .campa-home.hay .campa-home-ir { color: var(--err); }
  .campa-home.hay .campa-home-i { background: var(--err); animation: campa-badajo 1.6s ease-in-out infinite; }
  @keyframes campa-late { 0%, 100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--err) 45%, transparent); }
    50% { box-shadow: 0 0 0 10px color-mix(in srgb, var(--err) 0%, transparent); } }
  @keyframes campa-badajo { 0%, 60%, 100% { transform: rotate(0); } 10% { transform: rotate(14deg); } 25% { transform: rotate(-12deg); } 40% { transform: rotate(6deg); } }
  @media (prefers-reduced-motion: reduce) { .campa-home.hay, .campa-home.hay .campa-home-i { animation: none; } }`;
  const ICONO = { firmas: '🔑', gastos: '⏳', depositos: '🏦', atorados: '🤖', recargas: '📦', stock: '📉', acuses: '✋', creditos: '🙋', mi_dinero: '👛', aviso_dep: '🏧', revendedor_tel: '☎️' };
  const icono = (a) => ICONO[a.clave] || (String(a.clave).startsWith('tope:') ? '💵' : '🔔');

  // «Descartar» (Vicente, 15 dic): esconde un aviso en este dispositivo. La huella lleva el número y el detalle: si el
  // aviso cambia (otro depósito, otro pedido, más piezas) vuelve a salir. No toca la base; «Ver descartados» lo regresa.
  const llave = () => `campa-descartados:${ME?.usuario || ME?.id || ''}`;
  const huella = (a) => `${a.n}|${a.detalle || ''}`;
  const leerDesc = () => { try { return JSON.parse(localStorage.getItem(llave())) || {}; } catch { return {}; } };
  const guardarDesc = (d) => { try { localStorage.setItem(llave(), JSON.stringify(d)); } catch { /* sin espacio */ } };
  const descartado = (a, d = leerDesc()) => d[a.clave] === huella(a);
  const cuenta = (a) => Number(a.n) || 1;
  function filtrar(base) {
    const d = leerDesc(), vivos = {};
    for (const a of todos) if (d[a.clave] === huella(a)) vivos[a.clave] = d[a.clave];
    if (Object.keys(vivos).length !== Object.keys(d).length) guardarDesc(vivos);   // los que cambiaron o se resolvieron, fuera
    avisos = todos.filter((a) => !vivos[a.clave]);
    total = Math.max(0, base - todos.filter((a) => vivos[a.clave]).reduce((s, a) => s + cuenta(a), 0));
  }
  let totalBase = 0;

  function estilo() {
    if (document.getElementById('campa-css')) return;
    const s = document.createElement('style'); s.id = 'campa-css'; s.textContent = css; document.head.appendChild(s);
  }

  // La rueda del ratón mueve esta caja, nunca la página de atrás (Luis, 13 dic: en su Mac se bajaba todo el Home).
  function atraparRueda(el) {
    el.addEventListener('wheel', (e) => {
      if (el.scrollHeight <= el.clientHeight + 1) { e.preventDefault(); return; }
      const paso = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaMode === 2 ? e.deltaY * el.clientHeight : e.deltaY;
      el.scrollTop += paso; e.preventDefault();
    }, { passive: false });
  }

  function pop() {
    let p = document.querySelector('.campa-pop');
    if (!p) {
      p = document.createElement('div'); p.className = 'campa-pop'; p.hidden = true; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Avisos');
      document.body.appendChild(p);
      // La rueda del ratón mueve la lista, nunca la página de atrás (Luis, 13 dic: en su Mac se bajaba todo el Home).
      atraparRueda(p);
      p.addEventListener('click', (e) => {
        if (e.target.closest('[data-todos]')) { verTodos(); return; }
        const b = e.target.closest('[data-ir]'); if (!b) return;
        cerrar(); if (location.hash !== b.dataset.ir) location.hash = b.dataset.ir;
      });
    }
    return p;
  }

  function pintarBotones() {
    document.querySelectorAll('[data-campa]').forEach((b) => {
      const n = b.querySelector('.chat-badge');
      n.textContent = total > 99 ? '99+' : String(total); n.hidden = !total;
      b.title = total ? `Avisos: ${total} pendientes` : 'Avisos: todo al día';
      b.setAttribute('aria-label', b.title);
    });
  }

  // Tarjeta arriba de Home: la primera pantalla del menú (Bóveda para admin, Mi panel para vendedor).
  function pintarHome() {
    document.querySelectorAll('[data-campa-home]').forEach((b) => {
      b.classList.toggle('hay', total > 0);
      const resumen = avisos.slice(0, 2).map((a) => a.titulo).join(' · ') + (avisos.length > 2 ? ` · y ${avisos.length - 2} más` : '');
      b.innerHTML = `<span class="campa-home-i" aria-hidden="true">${total ? '🔔' : '✓'}</span>
        <span class="campa-home-t"><b>${sinFuncion ? 'Avisos' : total ? `Tienes ${total} pendiente${total === 1 ? '' : 's'}` : 'Todo al día'}</b>
          <span>${sinFuncion ? 'La campanita todavía no está en la base.' : total ? esc(resumen) : 'No hay nada pendiente.'}</span></span>
        ${total ? '<span class="campa-home-ir">Ver ›</span>' : ''}`;
      b.setAttribute('aria-label', total ? `Tienes ${total} pendientes. Ver avisos` : 'Avisos: todo al día');
    });
  }
  function ponerEnHome(v) {
    if (!v || typeof ME === 'undefined' || !ME || typeof nav !== 'function') return;
    const inicio = nav()[0]?.[0], ruta = (location.hash.replace(/^#\/?/, '') || '').split('?')[0];
    if (ruta && ruta !== inicio) return;
    if (v.querySelector('[data-campa-home]')) return;
    estilo();
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'campa-home'; b.dataset.campaHome = '';
    b.addEventListener('click', (e) => { e.stopPropagation(); if (abierta) cerrar(); else abrir(b); });
    v.prepend(b); pintarHome();
  }

  function pintarPanel() {
    const p = pop(); if (p.hidden) return;
    if (sinFuncion) { p.innerHTML = '<div class="campa-v"><b>🔔</b>La campanita todavía no está en la base.</div>'; return; }
    if (!avisos.length) { p.innerHTML = '<div class="campa-h"><b>Avisos</b></div><div class="campa-v"><b>✓</b>Todo al día. No hay nada pendiente.</div>'
      + (todos.length ? `<button type="button" class="campa-todos" data-todos>Ver descartados (${todos.length}) ›</button>` : ''); return; }
    let g = null, h = `<div class="campa-h"><b>Avisos</b><small>${total} pendiente${total === 1 ? '' : 's'}</small></div>`;
    for (const a of avisos) {
      if (a.grupo !== g) { g = a.grupo; h += `<div class="campa-g">${esc(g)}</div>`; }
      h += `<button type="button" class="campa-a" data-ir="${esc(a.ir || '#/')}"><span class="campa-p campa-${esc(a.nivel)}">${icono(a)}</span>
        <span class="campa-t"><b>${esc(a.titulo)}</b>${a.detalle ? `<span>${esc(a.detalle)}</span>` : ''}</span><span class="campa-ir">›</span></button>`;
    }
    const y = p.scrollTop;   // se repinta cada minuto: no regresar a quien ya iba abajo
    p.innerHTML = h + `<button type="button" class="campa-todos" data-todos>Ver los ${total} uno por uno ›</button>`;
    p.scrollTop = y;
  }

  // Qué significa cada aviso y qué hacer para que se quite.
  const QUE = {
    firmas: 'Movimientos con doble llave que esperan tu firma. No se aplican hasta que firmes (o rechaces).',
    gastos: 'Gastos que alguien pidió y esperan que un admin los apruebe o los rechace.',
    depositos: 'Dinero que entró al banco y no está ligado a ninguna venta. Revisa si alguien vendió y no lo registró antes de darlo por bueno.',
    aviso_dep: 'Alguien avisó que ya depositó su efectivo de la empresa. En Ventas › Pedidos, «Avisos de depósito», toca «Es este depósito» cuando ya esté en Mercado Pago: se le descuenta y entra al banco.',
    tope: 'Esta persona trae más efectivo que el tope permitido. Pídele que lo entregue o lo deposite.',
    atorados: 'Pedidos del bot que se quedaron a medio camino: entregados sin venta, pagados sin depósito o enviados sin marcar.',
    recargas: 'Producto que pidieron los vendedores y todavía no se les entrega.',
    stock: 'Productos con pocas piezas en el almacén o con un vendedor. Conviene producir o surtir.',
    acuses: 'Entregas de producto que no se han confirmado como recibidas, o que no coinciden con lo que se mandó.',
    creditos: 'Ventas a crédito vencidas o por vencer. Hay que cobrarlas.',
    mi_dinero: 'Tu dinero pendiente de cuadrar: gastos de tu bolsa y comisiones.',
    revendedor_tel: 'Dos o más revendedores tienen el mismo teléfono. En Revendedores toca «Corregir»: ponle a cada uno su número o da de baja el repetido. Cuando ya no haya repetidos, el aviso se quita solo.',
  };
  const que = (a) => QUE[String(a.clave).startsWith('tope:') ? 'tope' : a.clave] || '';

  async function verTodos() {
    cerrar();
    // el detalle completo, renglón por renglón (migración 20261213_2350); sin la función, solo el resumen
    const det = (ME?.rol === 'admin' ? await API.rpc('campanita_detalle').catch(() => null) : null) || {};
    let verDesc = false;
    const item = (a, desc) => `<div class="campa-item${desc ? ' campa-desc' : ''}"><span class="campa-p campa-${esc(a.nivel)}">${icono(a)}</span>
        <span class="campa-t"><b>${esc(a.titulo)}</b>${a.detalle ? `<span>${esc(a.detalle)}</span>` : ''}${que(a) ? `<span class="campa-que">${esc(que(a))}</span>` : ''}${(det[a.clave] || []).length ? `<ul class="campa-det">${det[a.clave].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</span>
        <span class="campa-bs"><button type="button" class="btn btn-sm" data-ir="${esc(a.ir || '#/')}">Ir ›</button>
        ${desc ? `<button type="button" class="btn btn-sm btn-ghost" data-volver="${esc(a.clave)}" title="Que vuelva a salir en la campanita">Mostrar</button>`
          : `<button type="button" class="btn btn-sm btn-ghost" data-desc="${esc(a.clave)}" title="Esconderlo en este dispositivo; si cambia, vuelve a salir">Descartar</button>`}</span></div>`;
    const html = () => {
      const fuera = todos.filter((a) => !avisos.includes(a));
      let g = null, h = `<h2>🔔 Avisos</h2><p>${total} pendiente${total === 1 ? '' : 's'}. Cada uno se quita solo cuando se resuelve; «Descartar» lo esconde aquí hasta que cambie.</p>`;
      for (const a of avisos) {
        if (a.grupo !== g) { g = a.grupo; h += `<div class="campa-g">${esc(g)}</div>`; }
        h += item(a, false);
      }
      if (!avisos.length) h += '<div class="campa-v"><b>✓</b>No hay nada pendiente a la vista.</div>';
      if (fuera.length) {
        h += `<button type="button" class="btn btn-sm btn-ghost campa-vd" data-verdesc>${verDesc ? 'Esconder' : 'Ver'} descartados (${fuera.length})</button>`;
        if (verDesc) h += `<div class="campa-g">Descartados</div>` + fuera.map((a) => item(a, true)).join('');
      }
      return h;
    };
    const d = modal('<div class="campa-lista" data-campa-lista></div>', true);
    const caja = d.querySelector('[data-campa-lista]');
    const pintar = () => { const y = caja.parentElement?.scrollTop; caja.innerHTML = html(); if (caja.parentElement && y != null) caja.parentElement.scrollTop = y; };
    pintar();
    const cuerpo = d.querySelector('.modal-body'); if (cuerpo) atraparRueda(cuerpo);
    caja.addEventListener('click', (e) => {
      const ir = e.target.closest('[data-ir]');
      if (ir) { d.close(); if (location.hash !== ir.dataset.ir) location.hash = ir.dataset.ir; return; }
      const des = e.target.closest('[data-desc]'), vol = e.target.closest('[data-volver]');
      if (des || vol) {
        const desc = leerDesc(), a = todos.find((x) => x.clave === (des || vol).dataset[des ? 'desc' : 'volver']);
        if (!a) return;
        if (des) desc[a.clave] = huella(a); else delete desc[a.clave];
        guardarDesc(desc); filtrar(totalBase); pintar(); pintarBotones(); pintarPanel(); pintarHome();
        return;
      }
      if (e.target.closest('[data-verdesc]')) { verDesc = !verDesc; pintar(); }
    });
  }

  function colocar(btn) {
    const p = pop(), r = btn.getBoundingClientRect(), w = p.offsetWidth || 380;
    // que el final de la lista nunca quede debajo del borde de la pantalla (ni de la barra de abajo del celular)
    const barra = document.querySelector('.tabbar')?.getBoundingClientRect();
    const fondo = (barra && barra.height && barra.top > window.innerHeight / 2 ? barra.top : window.innerHeight) - 10;
    const arriba = Math.max(10, Math.min(r.bottom + 8, fondo - 320));
    p.style.top = Math.round(arriba) + 'px';
    p.style.maxHeight = Math.round(Math.min(560, fondo - arriba)) + 'px';
    p.style.left = Math.round(Math.min(Math.max(10, r.right - w), window.innerWidth - w - 10)) + 'px';
  }
  function abrir(btn) { abierta = true; const p = pop(); p.hidden = false; pintarPanel(); p.scrollTop = 0; colocar(btn); p.querySelector('button')?.focus(); cargar(); }
  function cerrar() { abierta = false; pop().hidden = true; }

  async function cargar() {
    if (cargando || typeof ME === 'undefined' || !ME) return;
    cargando = true;
    try {
      const r = await API.rpc('campanita');
      todos = Array.isArray(r?.avisos) ? r.avisos : []; totalBase = Number(r?.total) || 0; sinFuncion = false;
      // Avisos de «ya deposité mi efectivo» que esperan a Luis (15 dic): sin esto no los veía en ningún lado
      if (ME.dueno) {
        const av = (await API.rpc('avisos_deposito_lista').catch(() => null)) || [];
        if (av.length) {
          todos.unshift({ clave: 'aviso_dep', grupo: 'Cobros y pagos', nivel: 'rojo', n: av.length, ir: '#/ventas',
            titulo: av.length === 1 ? '1 aviso de depósito de efectivo' : `${av.length} avisos de depósito de efectivo`,
            detalle: av.map((x) => `${x.vendedor} depositó ${money0(x.monto)}`).join(' · ').slice(0, 160) });
          totalBase += av.length;
        }
      }
      filtrar(totalBase);
      const rojos = new Set(avisos.filter((a) => a.nivel === 'rojo').map((a) => a.clave + '|' + a.n));
      if (rojosVistos && [...rojos].some((k) => !rojosVistos.has(k))) { try { FX.add(); } catch { /* sin sonido */ } }
      rojosVistos = rojos;
    } catch (e) {
      if (/campanita|function|could not find|no existe/i.test(e.message || '')) { sinFuncion = true; todos = []; avisos = []; total = 0; }
    } finally { cargando = false; }
    pintarBotones(); pintarPanel(); pintarHome();
  }

  function boton() {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'icon-btn campa-btn'; b.dataset.campa = '';
    b.innerHTML = '🔔<b class="chat-badge" hidden></b>';
    b.addEventListener('click', (e) => { e.stopPropagation(); if (abierta) cerrar(); else abrir(b); });
    return b;
  }

  // Pone la campanita en el encabezado (junto al chat) y en la barra lateral, si todavía no está.
  function montar() {
    const top = document.querySelector('header.top .who');
    const side = document.querySelector('.side-tools');
    if (!top && !side) return false;
    estilo();
    if (top && !top.querySelector('[data-campa]')) top.insertBefore(boton(), top.querySelector('[data-chat-top]') || top.firstChild);
    if (side && !side.querySelector('[data-campa]')) side.insertBefore(boton(), side.firstChild);
    pintarBotones();
    if (!timer) { timer = setInterval(() => { if (!document.hidden) cargar(); }, CADA); }
    cargar();
    return true;
  }

  function parar() { clearInterval(timer); timer = null; avisos = []; total = 0; rojosVistos = null; cerrar(); }

  // El encabezado se arma (y se rehace al entrar/salir) en app.js: aquí solo se observa.
  new MutationObserver(() => {
    if (document.querySelector('header.top .who') && !document.querySelector('header.top [data-campa]')) montar();
    if (!document.querySelector('header.top') && timer) parar();
  }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('hashchange', () => { if (timer) cargar(); });
  document.addEventListener('vista-lista', (e) => ponerEnHome(e.target), true);   // app.js la lanza (sin burbuja) al pintar cada pantalla
  document.addEventListener('visibilitychange', () => { if (!document.hidden && timer) cargar(); });
  document.addEventListener('click', (e) => { if (abierta && !e.target.closest('.campa-pop, [data-campa], [data-campa-home]')) cerrar(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierta) cerrar(); });
  window.addEventListener('resize', () => { if (abierta) cerrar(); });

  return { montar, cargar, parar, verTodos };
})();
