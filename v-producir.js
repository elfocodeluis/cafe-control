// Producir y entregar · rediseño «estación de producción» (Luis, 17 dic 2026).
// Identidad de Home/Bóveda (espacio violeta, vidrio, Unbounded), silos de café con su nivel real, cuatro cifras que se tocan
// y abren su desglose, una estación de entrega en cuatro pasos con riel de avance, báscula en vivo, ticket y un botón que se
// mantiene presionado para entregar (no se va por un toque accidental), y una celebración al terminar.
// Solo cambia la pantalla: las entregas usan las mismas funciones de la base de antes (entregar, entregar_empacado,
// cambiar_solicitud, surtir_panel/surtir por pintarSurtir) y la bitácora es la misma (BitacoraEntregas).
VIEWS['entregar'] = async (v, q) => {
  v.classList.add('bvx', 'vx', 'pvx');
  if (!document.querySelector('link[data-letras-home]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.letrasHome = '1';
    l.href = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@300;400;500;600&family=Inter+Tight:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  }
  v.addEventListener('pointerdown', (e) => {   // onda de luz y clic suave en cada botón (como Ventas y Revendedores)
    const b = e.target.closest('button, .chip');
    if (!b || b.disabled || b.classList.contains('px-hold')) return;
    const o = document.createElement('span'); o.className = 'vx-onda';
    o.style.left = `${e.clientX}px`; o.style.top = `${e.clientY}px`;
    document.body.appendChild(o); setTimeout(() => o.remove(), 520);
    FX.tap();
  });

  let alm = await API.rpc('almacen');
  if (!alm.vendedores.length) {
    v.innerHTML = '<div class="page-head"><h1>Producir y entregar</h1></div><div class="alert alert-warn">No hay vendedores activos. Créalos primero en Usuarios.</div>';
    return;
  }
  // nadie queda elegido de antemano: entregar al vendedor equivocado es el error más caro de esta pantalla
  let vendId = alm.vendedores.some((x) => x.id === q.v) ? q.v : null;
  let origen = q.o === 'empacado' ? 'empacado' : 'almacen';
  let prodId = String(alm.productos.find((p) => p.sku === q.sku)?.id || '');   // atajo desde Vender (?sku=…)
  let estado = {};   // presentacion_id -> piezas
  let retirar = 0;
  let empSel = null, empPz = 0;   // pieza ya empacada elegida
  let [sols, surt] = await Promise.all([API.rpc('solicitudes_lista'), API.rpc('surtir_panel').catch(() => [])]);
  let solActual = null;
  const adm = alm.es_admin;
  const prod = () => alm.productos.find((p) => p.id === +prodId);
  const vend = () => alm.vendedores.find((x) => x.id === vendId);
  const vendNombre = () => String(vend()?.nombre || '').split(' (')[0];
  const r2 = (n) => Math.round(n * 10000) / 10000;
  const kg = (g) => (g >= 1000 ? `${fnum(g / 1000, 2)} kg` : `${fnum(g, 0)} g`);

  async function esperaFirma() { alm = await API.rpc('almacen'); estado = {}; retirar = 0; shell(); }

  // celebración: palomita que se dibuja, el vendedor y lo que se le entregó
  function celebrar(txt) {
    const o = document.createElement('div'); o.className = 'px-ok'; o.setAttribute('role', 'status');
    o.innerHTML = `<div class="px-ok-c"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><path d="M38 62 l15 15 l30 -34"/></svg>
      <div class="px-ok-a">${avatar(vend() || { nombre: vendNombre() })}</div><b>¡Entregado!</b><span>${esc(txt)}</span></div>`;
    document.body.appendChild(o);
    requestAnimationFrame(() => o.classList.add('on'));
    const fuera = () => { o.classList.remove('on'); setTimeout(() => o.remove(), 400); };
    o.addEventListener('click', fuera); setTimeout(fuera, 2100);
  }

  async function despuesDeEntregar(msg) {
    if (solActual) { try { await API.rpc('cambiar_solicitud', { p_id: solActual, p_estado: 'atendida' }); } catch { /* */ } solActual = null; }
    navigator.vibrate?.([18, 40, 28]);
    FX.fiesta(90); celebrar(msg);
    if (q.volver) {   // vino de una venta a medias (+ Agregar del almacén): regresa a la venta donde iba
      let b = null; try { b = JSON.parse(sessionStorage.getItem('cafe:venta-borrador') || 'null'); } catch { /* */ }
      setTimeout(() => { location.hash = b?.hash || `#/ventas?v=${vendId}`; }, 1200);
      return;
    }
    [alm, sols, surt] = await Promise.all([API.rpc('almacen'), API.rpc('solicitudes_lista'), API.rpc('surtir_panel').catch(() => surt)]);
    estado = {}; retirar = 0; prodId = ''; empSel = null; empPz = 0;
    shell();
  }

  // botón que se mantiene presionado: se llena en un segundo y entonces entrega. Con teclado (Enter) pide confirmación.
  function sostener(btn, textoConfirmar, hacer) {
    let t = null, t0 = 0, listo = false;
    const soltar = () => {
      if (listo) return;
      clearTimeout(t); btn.classList.remove('carga');
      if (t0 && performance.now() - t0 < 320 && !btn.disabled) { btn.classList.remove('pista'); void btn.offsetWidth; btn.classList.add('pista'); FX.error(); }
      t0 = 0;
    };
    btn.addEventListener('pointerdown', (e) => {
      if (btn.disabled || e.button > 0) return;
      e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch { /* el dedo sigue contando aunque no se capture */ }
      listo = false; t0 = performance.now(); btn.classList.remove('pista'); btn.classList.add('carga'); FX.tap();
      t = setTimeout(async () => { listo = true; btn.classList.remove('carga'); btn.classList.add('lleno'); navigator.vibrate?.(25); await run(btn, hacer); btn.classList.remove('lleno'); }, 950);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => btn.addEventListener(ev, soltar));
    btn.addEventListener('click', (e) => e.preventDefault());
    btn.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault(); if (btn.disabled) return;
      const [t1, t2, ok] = textoConfirmar();
      if (await confirmar(t1, t2, ok)) await run(btn, hacer);
    });
  }

  /* ---------- cifras ---------- */
  const cafes = () => alm.productos.filter((p) => p.modo !== 'piezas');
  const accs = () => alm.productos.filter((p) => p.modo === 'piezas');
  const cafeTot = () => cafes().reduce((s, p) => s + Math.max(0, +p.stock), 0);
  const empTot = () => alm.empacado.reduce((s, e) => s + +e.piezas, 0);
  const porSurtir = () => surt.filter((x) => +x.por_surtir > 0);

  function silos() {
    const cs = cafes(); const mx = Math.max(1000, ...cs.map((p) => +p.stock));
    return `<div class="px-silos" role="img" aria-label="Café en almacén por producto">${cs.map((p, i) => { const h = Math.max(0, Math.min(100, (+p.stock / mx) * 100));
      return `<div class="px-silo ${+p.stock <= 0 ? 'vacio' : h < 15 ? 'bajo' : ''}" style="--h:${h}%;--i:${i}" title="${esc(p.sku)}: ${kg(+p.stock)}">
        <div class="px-silo-v"><i class="px-liq"><s></s></i></div><b>${esc(p.sku)}</b><small>${+p.stock > 0 ? kg(+p.stock) : 'vacío'}</small></div>`; }).join('')}</div>`;
  }

  function kpis() {
    const ps = porSurtir();
    const k = (id, c, t, val, sub, ver, cls = '') => `<button type="button" class="px-k ${cls}" data-des="${id}" style="--c:${c}"><span>${t}</span><b>${val}</b><small>${sub}</small><i>${ver} ›</i></button>`;
    return `<div class="px-kpis">
      ${k('cafe', '#ffb547', 'Café en almacén', kg(cafeTot()), `${cafes().filter((p) => +p.stock > 0).length} de ${cafes().length} cafés con existencia`, 'para cuánto alcanza')}
      ${k('emp', '#3fe4ff', 'Ya empacado', `${fnum(empTot())} pz`, empTot() ? 'regresaron y se pueden volver a entregar' : 'no hay piezas devueltas', 'qué hay')}
      ${k('sol', '#ff3fd8', 'Te piden', `${sols.length}`, sols.length ? `${sols.reduce((s, x) => s + +x.piezas, 0)} pz pedidas por vendedores` : 'nadie ha pedido producto', 'quién', sols.length ? 'alerta' : '')}
      ${k('sur', '#8f6bff', 'Por surtir', `${ps.length}`, ps.length ? `${ps.reduce((s, x) => s + +x.piezas, 0)} pz sugeridas para 7 días` : 'todos están al día ✓', 'a quién')}
    </div>`;
  }

  function abrirDesglose(k) {
    const h = $('#hoja-px', v), c = $('#hpx', v);
    let t, ico, cuerpo;
    const barra = (x, mx, col) => `<span class="px-db"><i style="width:${mx ? Math.max(3, (x / mx) * 100) : 0}%;--c:${col}"></i></span>`;
    if (k === 'cafe') {
      t = 'Café en almacén'; ico = '☕';
      const cs = cafes().slice().sort((a, b) => b.stock - a.stock), mx = Math.max(1, ...cs.map((p) => +p.stock));
      cuerpo = `<div class="px-dk"><b>${kg(cafeTot())}</b><span>de café a granel, listo para empacar. Cada pieza descuenta sus gramos.</span></div>
        ${cs.map((p) => `<div class="px-dl"><span class="px-dl-e">${EMO_CAT[p.categoria] || '☕'}</span><span class="px-dl-i"><b>${esc(p.sku)}</b>
          <small>${(() => { const al = p.presentaciones.filter((pr) => +pr.gramos > 0).map((pr) => [pr, Math.floor((Math.max(0, +p.stock) + 0.01) / +pr.gramos)]).filter(([, n]) => n > 0);
            return +p.stock <= 0 ? 'se acabó: hay que comprar' : al.length ? `alcanza para ${al.map(([pr, n]) => `<em>${fnum(n)} × ${esc(pr.nombre)}</em>`).join(' o ')}` : 'no alcanza ni para una pieza'; })()}</small>
          ${barra(+p.stock, mx, '#ffb547')}</span><b class="px-dl-m">${kg(Math.max(0, +p.stock))}</b></div>`).join('')}
        ${accs().length ? `<div class="hc-guia" style="margin-top:12px"><b>›</b> Accesorios</div>${accs().map((p) => `<div class="px-dl"><span class="px-dl-e">${EMO_CAT[p.categoria] || '📦'}</span><span class="px-dl-i"><b>${esc(p.sku)}</b><small>${esc(p.nombre || '')}</small></span><b class="px-dl-m">${fnum(Math.max(0, +p.stock))} pz</b></div>`).join('')}` : ''}`;
    } else if (k === 'emp') {
      t = 'Ya empacado'; ico = '📦';
      cuerpo = `<div class="px-dk"><b>${fnum(empTot())} pz</b><span>piezas que regresaron cerradas: se entregan tal cual, sin volver a pesar café.</span></div>
        ${alm.empacado.length ? alm.empacado.map((e) => `<button type="button" class="px-dl" data-emp="${e.presentacion_id}"><span class="px-dl-e">📦</span><span class="px-dl-i"><b>${esc(e.descripcion)}</b><small>toca para entregarla</small></span><b class="px-dl-m">${fnum(e.piezas)} pz</b></button>`).join('') : '<div class="empty">No hay piezas empacadas devueltas</div>'}`;
    } else if (k === 'sol') {
      t = 'Te piden producto'; ico = '🔔';
      cuerpo = `<div class="px-dk"><b>${sols.length}</b><span>${sols.length ? 'pedidos de vendedores. «Atender» deja todo listo en la estación; al entregar se marca atendido.' : 'nadie ha pedido producto 🎉'}</span></div>
        ${sols.map((s) => `<div class="px-dl"><span class="px-dl-e px-ava">${avatar({ nombre: s.vendedor })}</span><span class="px-dl-i"><b>${esc(s.vendedor)} · ${s.piezas} × ${esc(s.descripcion)}</b><small>${fecha(s.fecha)}${s.nota ? ' · ' + esc(s.nota) : ''}</small></span>
          <span class="px-dl-acc"><button type="button" class="btn btn-sm btn-primary" data-atender-h="${s.id}">Atender</button></span></div>`).join('')}`;
    } else {
      t = 'Surtir a vendedores'; ico = '🚚';
      const dias = (d) => d === null || d === undefined ? 'sin ventas en 14 días' : +d < 1 ? 'se le acaba hoy' : `le alcanza ~${String(d).replace('.0', '')} día${+d === 1 ? '' : 's'}`;
      const L = surt.slice().sort((a, b) => (+b.por_surtir - +a.por_surtir) || ((a.dias ?? 99) - (b.dias ?? 99)));
      cuerpo = `<div class="px-dk"><b>${porSurtir().length}</b><span>vendedores a los que conviene surtir para 7 días, según lo que venden y lo que traen.</span></div>
        ${L.map((x) => `<div class="px-dl ${x.dias !== null && +x.dias < 1 ? 'urge' : ''}"><span class="px-dl-e px-ava">${avatar({ nombre: x.nombre })}</span><span class="px-dl-i"><b>${esc(x.nombre.split(' (')[0])}</b>
          <small>${dias(x.dias)}${+x.por_surtir ? ` · ${x.por_surtir} productos · ${x.piezas} pz` : ' · al día'}${+x.no_alcanza ? ` · ${x.no_alcanza} sin almacén` : ''}</small></span>
          <b class="px-dl-m">${+x.piezas ? `+${x.piezas}` : '✓'}</b></div>`).join('')}
        ${porSurtir().length ? '<button type="button" class="btn btn-primary btn-block px-dbtn" data-ir-surtir>Ir a surtir</button>' : ''}`;
    }
    c.innerHTML = `<div class="hoja-cab hc-cab"><div class="hc-t"><span class="cat-e">${ico}</span>${t}</div><button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
      <div class="hoja-cuerpo px-des">${cuerpo}</div>`;
    const luego = (fn) => () => { Hoja.cerrar(h); setTimeout(fn, 340); };
    $('[data-hoja-cerrar]', c).onclick = () => Hoja.cerrar(h);
    $$('[data-atender-h]', c).forEach((b) => b.addEventListener('click', luego(() => atender(+b.dataset.atenderH))));
    $$('[data-emp]', c).forEach((b) => b.addEventListener('click', luego(() => { origen = 'empacado'; empSel = +b.dataset.emp; empPz = 0; pintarEstacion(); irEstacion(); })));
    $('[data-ir-surtir]', c)?.addEventListener('click', luego(() => $('#surtir-box', v)?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
    Hoja.abrir(h);
  }

  function atender(id) {
    const s = sols.find((x) => x.id === id); if (!s) return;
    solActual = s.id; vendId = s.vendedor_id; origen = 'almacen'; prodId = String(s.producto_id); estado = {}; retirar = 0;
    const p = prod(), pr = p?.presentaciones.find((x) => x.id === s.presentacion_id);
    if (p && pr) { estado[pr.id] = s.piezas; retirar = p.modo === 'piezas' ? s.piezas : r2(s.piezas * pr.gramos); }
    pintarEstacion(); irEstacion();
    toast(`Atendiendo: ${s.piezas} pz de ${s.descripcion} para ${s.vendedor}. Al entregar se marca como atendida.`);
  }
  const irEstacion = () => $('#px-est', v)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  /* ---------- pantalla ---------- */
  function shell() {
    const [sem, resto = ''] = (typeof hoyTxt === 'function' ? hoyTxt() : '').split(', ');
    v.innerHTML = `
      <section class="px-hero">
        <div class="px-hero-t"><span class="px-eyebrow">Producción${sem ? ` · ${esc(sem)} ${esc(resto)}` : ''}</span>
          <h1>Producir y entregar</h1><p>Del costal a la mano del vendedor en cuatro toques. Las piezas se pesan solas: tú solo cuentas.</p>
          ${q.volver ? `<a class="btn btn-sm" href="#/ventas?v=${esc(vendId || '')}">← Volver a la venta</a>` : ''}</div>
        ${silos()}
        ${kpis()}
      </section>
      ${sols.length ? `<section class="px-piden" aria-label="Le piden producto"><div class="px-sec-t"><h2>🔔 Le piden producto</h2><span>${sols.length}</span></div>
        <div class="px-piden-l">${sols.map((s, i) => `<article class="px-pide ${solActual === s.id ? 'on' : ''}" style="--i:${i}"><span class="px-ava">${avatar({ nombre: s.vendedor })}</span>
          <div><b>${esc(s.vendedor)}</b><span>${s.piezas} × ${esc(s.descripcion)}</span><small>${fecha(s.fecha)}${s.nota ? ' · ' + esc(s.nota) : ''}</small></div>
          <div class="px-pide-a"><button type="button" class="btn btn-sm btn-primary" data-atender="${s.id}">Atender</button><button type="button" class="btn btn-sm btn-ghost" data-sol-ok="${s.id}" aria-label="Marcar atendida">✓</button></div></article>`).join('')}</div></section>` : ''}
      <div id="surtir-box"></div>
      <div id="recargas-box"></div>
      <section class="card px-est" id="px-est"><div class="px-est-h"><div><h2>✋ Estación de entrega</h2><span class="muted small">elige, cuenta y mantén presionado para entregar</span></div></div>
        <div class="px-riel" id="px-riel"></div>
        <div id="px-pasos"></div></section>
      <div class="card" id="bita"></div>
      <div class="hoja" id="hoja-px" hidden role="dialog" aria-modal="true" aria-label="Desglose"><div class="hoja-panel"><div class="hoja-asa"></div><div id="hpx"></div></div></div>`;
    $$('[data-des]', v).forEach((b) => b.addEventListener('click', () => abrirDesglose(b.dataset.des)));
    $$('[data-atender]', v).forEach((b) => b.addEventListener('click', () => atender(+b.dataset.atender)));
    $$('[data-sol-ok]', v).forEach((b) => b.addEventListener('click', () => run(b, async () => {
      await API.rpc('cambiar_solicitud', { p_id: +b.dataset.solOk, p_estado: 'atendida' });
      if (solActual === +b.dataset.solOk) solActual = null;
      sols = await API.rpc('solicitudes_lista'); FX.swOn(); shell();
    })));
    if (window.pintarSurtir) window.pintarSurtir($('#surtir-box', v), route);
    if (window.pintarRecargas) window.pintarRecargas($('#recargas-box', v), route, { sinSugeridas: !!window.pintarSurtir });
    pintarEstacion();
    BitacoraEntregas.pintar($('#bita', v));
    animarNumeros?.(v);
  }

  function riel() {
    const p = prod();
    const pz = origen === 'empacado' ? empPz : p?.modo === 'piezas' ? retirar : Object.values(estado).reduce((s, n) => s + n, 0);
    const pasos = [
      ['Para quién', vend() ? vendNombre() : '', !!vend()],
      ['De dónde', origen === 'empacado' ? 'Ya empacado' : 'Almacén', !!vend()],
      ['Qué', origen === 'empacado' ? (alm.empacado.find((e) => e.presentacion_id === empSel)?.descripcion || '') : (p?.sku || ''), origen === 'empacado' ? !!empSel : !!p],
      ['Cuántas', pz ? `${fnum(pz)} pz` : '', pz > 0],
    ];
    const hechos = pasos.filter((x) => x[2]).length;
    $('#px-riel', v).innerHTML = `<div class="px-riel-l"><i style="width:${(Math.max(0, hechos - 1) / 3) * 100}%"></i></div>
      ${pasos.map(([t, val, ok], i) => `<div class="px-rp ${ok ? 'ok' : ''} ${i === hechos ? 'ahora' : ''}"><span>${ok ? '✓' : i + 1}</span><b>${t}</b><small>${esc(val) || '&nbsp;'}</small></div>`).join('')}`;
  }

  function pintarEstacion() {
    const box = $('#px-pasos', v); if (!box) return;
    box.innerHTML = `
      <div class="px-paso" style="--i:0"><div class="px-paso-t"><span>1</span>¿Para quién es?</div>
        <div class="px-vends" id="px-vends">${alm.vendedores.map((x) => `<button type="button" class="px-vend ${x.id === vendId ? 'on' : ''}" data-v="${x.id}"><span class="px-vend-a">${avatar(x)}</span><b>${esc(x.nombre.split(' (')[0])}</b></button>`).join('')}</div></div>
      <div class="px-paso ${vend() ? '' : 'apagado'}" style="--i:1"><div class="px-paso-t"><span>2</span>¿De dónde sale?</div>
        <div class="px-seg" role="tablist"><i class="px-seg-i" style="--x:${origen === 'empacado' ? 1 : 0}"></i>
          <button type="button" role="tab" aria-selected="${origen === 'almacen'}" data-o="almacen">🏭 Del almacén<small>producir piezas nuevas</small></button>
          <button type="button" role="tab" aria-selected="${origen === 'empacado'}" data-o="empacado" ${empTot() ? '' : 'disabled'}>📦 Ya empacado<small>${empTot() ? `${fnum(empTot())} pz que regresaron` : 'no hay devueltas'}</small></button></div></div>
      <div id="px-cuerpo" class="${vend() ? '' : 'apagado'}"></div>`;
    $$('[data-v]', box).forEach((b) => b.addEventListener('click', () => { vendId = b.dataset.v; FX.nav(); $$('[data-v]', box).forEach((x) => x.classList.toggle('on', x === b)); pintarEstacion(); }));
    $$('[data-o]', box).forEach((b) => b.addEventListener('click', () => { if (origen === b.dataset.o) return; origen = b.dataset.o; FX.swOn(); pintarEstacion(); }));
    cuerpo();
  }

  function cuerpo() {
    const box = $('#px-cuerpo', v);
    if (origen === 'empacado') return cuerpoEmpacado(box);
    const grupos = {};
    alm.productos.forEach((p) => { (grupos[p.categoria] ||= []).push(p); });
    const mxG = Math.max(1, ...cafes().map((p) => +p.stock)), mxP = Math.max(1, ...accs().map((p) => +p.stock));
    box.innerHTML = `<div class="px-paso" style="--i:2"><div class="px-paso-t"><span>3</span>¿Qué producto?</div>
        <div class="px-prods">${Object.entries(grupos).map(([cat, ps]) => ps.map((p) => { const h = Math.min(100, (Math.max(0, +p.stock) / (p.modo === 'piezas' ? mxP : mxG)) * 100);
          return `<button type="button" class="px-prod ${+prodId === p.id ? 'on' : ''}" data-p="${p.id}" ${+p.stock <= 0 ? 'disabled' : ''} style="--h:${h}%">
            <span class="px-prod-e">${EMO_CAT[cat] || '📦'}</span><b>${esc(p.sku)}</b><small>${+p.stock > 0 ? cant(p.stock, p.modo) : 'se acabó'}</small><i class="px-prod-n"><i></i></i></button>`; }).join('')).join('')}</div></div>
      <div id="px-det"></div>`;
    $$('[data-p]', box).forEach((b) => b.addEventListener('click', () => {
      prodId = b.dataset.p; estado = {}; retirar = 0; FX.nav();
      $$('[data-p]', box).forEach((x) => x.classList.toggle('on', x === b));
      detalle(); setTimeout(() => $('#px-det', v)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
    }));
    detalle();
  }

  function cuerpoEmpacado(box) {
    const e = alm.empacado.find((x) => x.presentacion_id === empSel);
    box.innerHTML = `<div class="px-paso" style="--i:2"><div class="px-paso-t"><span>3</span>¿Qué pieza empacada?</div>
        ${alm.empacado.length ? `<div class="px-prods">${alm.empacado.map((x) => `<button type="button" class="px-prod ${x.presentacion_id === empSel ? 'on' : ''}" data-e="${x.presentacion_id}" style="--h:100%"><span class="px-prod-e">📦</span><b>${esc(x.descripcion)}</b><small>${fnum(x.piezas)} disponibles</small></button>`).join('')}</div>` : '<div class="empty">No hay piezas empacadas devueltas</div>'}</div>
      ${e ? `<div class="px-paso" style="--i:3"><div class="px-paso-t"><span>4</span>¿Cuántas piezas?</div>
        <div class="px-cont"><div class="px-big">
          <button type="button" class="px-st" data-d="-1" aria-label="Una menos">−</button><output id="px-n">${empPz}</output><button type="button" class="px-st" data-d="1" aria-label="Una más">+</button></div>
          <div class="px-chips"><button type="button" class="chip" data-d="5">+5</button><button type="button" class="chip" data-d="10">+10</button><button type="button" class="chip" data-todo>Todas (${fnum(e.piezas)})</button></div></div>
        ${ticket([[`${empPz} × ${e.descripcion}`, '']], [['Quedan empacadas', `${fnum(e.piezas - empPz)} pz`]])}
        ${botonEntregar(empPz > 0)}</div>` : ''}`;
    $$('[data-e]', box).forEach((b) => b.addEventListener('click', () => { empSel = +b.dataset.e; empPz = 0; FX.nav(); pintarEstacion(); }));
    if (!e) return riel();
    const poner = (n) => { const ant = empPz; empPz = Math.max(0, Math.min(+e.piezas, n)); if (empPz > ant) FX.add(); else if (empPz < ant) FX.quitar(); cuerpoEmpacado(box); $('#px-n', box)?.classList.add('pop'); };
    $$('[data-d]', box).forEach((b) => b.addEventListener('click', () => poner(empPz + +b.dataset.d)));
    $('[data-todo]', box)?.addEventListener('click', () => poner(+e.piezas));
    sostener($('#px-go', box), () => ['Confirmar entrega', `${empPz} × ${e.descripcion} para ${vendNombre()}.`, 'Entregar'], async () => {
      if (!empPz) throw new Error('Indica cuántas piezas');
      const r = await API.rpc('entregar_empacado', { p_vendedor: vendId, p_presentacion: e.presentacion_id, p_piezas: empPz });
      if (r?.pendiente) return esperaFirma();
      await despuesDeEntregar(`${empPz} × ${e.descripcion} para ${vendNombre()}`);
    });
    riel();
  }

  const ticket = (lineas, pie) => `<div class="px-ticket"><div class="px-ticket-h"><span>Para</span><b>${esc(vendNombre())}</b></div>
    ${lineas.length ? lineas.map(([a, b]) => `<div class="px-tl"><span>${esc(a)}</span><b>${b}</b></div>`).join('') : '<div class="px-tl vacio"><span>Todavía nada: suma piezas arriba</span></div>'}
    <div class="px-tsep"></div>${pie.map(([a, b, cls = '']) => `<div class="px-tl ${cls}"><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;
  const botonEntregar = (ok) => `<button type="button" class="px-hold" id="px-go" ${ok ? '' : 'disabled'}><span class="px-hold-f"></span>
    <span class="px-hold-t"><b>${ok ? `Entregar a ${esc(vendNombre())}` : 'Suma piezas para entregar'}</b><small>${ok ? 'mantén presionado un segundo' : '&nbsp;'}</small></span><span class="px-hold-i" aria-hidden="true">➜</span></button>`;

  function detalle() {
    const p = prod(), box = $('#px-det', v);
    if (!box) return;
    if (!p) { box.innerHTML = ''; return riel(); }
    if (p.modo === 'piezas') return detallePiezas(p, box);
    // café por gramos: solo se capturan piezas; los gramos se calculan y se descuentan solos (sin merma)
    const prs = p.presentaciones.filter((pr) => +pr.gramos > 0);
    const usado = () => r2(prs.reduce((s, pr) => s + (estado[pr.id] || 0) * +pr.gramos, 0));
    const libre = () => Math.max(0, p.stock - usado());
    const maxDe = (pr) => (estado[pr.id] || 0) + Math.floor((libre() + 0.01) / +pr.gramos);
    const subt = (pr) => es14(pr.gramos) ? '35 piezas = 500 g'
      : Math.abs(pr.gramos / GRAMOS_14 - Math.round(pr.gramos / GRAMOS_14)) < 0.001 && pr.gramos > GRAMOS_14 ? `= ${Math.round(pr.gramos / GRAMOS_14)} piezas de 14 g`
      : `${fnum(pr.gramos, 1)} g c/u`;
    box.innerHTML = `<div class="px-paso" style="--i:3"><div class="px-paso-t"><span>4</span>¿Cuántas piezas de cada una?</div>
      <div class="px-cuenta">
        <div class="px-press">${prs.map((pr) => `<div class="px-pres" data-box="${pr.id}">
          <div class="px-pres-h"><b>${esc(pr.nombre)}</b><small>${subt(pr)} · ${money0(pr.precio_pieza)}</small></div>
          <div class="px-pres-c"><button type="button" class="px-st" data-m="${pr.id}" data-d="-1" aria-label="Quitar una pieza de ${esc(pr.nombre)}">−</button>
            <input type="number" min="0" step="1" inputmode="numeric" data-pr="${pr.id}" value="${estado[pr.id] || ''}" placeholder="0" aria-label="Piezas de ${esc(pr.nombre)}">
            <button type="button" class="px-st" data-m="${pr.id}" data-d="1" aria-label="Agregar una pieza de ${esc(pr.nombre)}">+</button></div>
          <div class="px-pres-q"><button type="button" class="chip chip-sm" data-m="${pr.id}" data-d="5">+5</button><button type="button" class="chip chip-sm" data-m="${pr.id}" data-d="10">+10</button><button type="button" class="chip chip-sm" data-max="${pr.id}">Máx <span data-maxn="${pr.id}"></span></button></div>
          <div class="px-pres-g" data-g="${pr.id}"></div></div>`).join('')}</div>
        <div class="px-lado">
          <div class="px-bascula" id="px-bas"><svg viewBox="0 0 140 140" aria-hidden="true"><defs><linearGradient id="px-gr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb547"/><stop offset=".6" stop-color="#ff3fd8"/><stop offset="1" stop-color="#8f6bff"/></linearGradient></defs>
            <circle class="px-b-f" cx="70" cy="70" r="58"/><circle class="px-b-v" cx="70" cy="70" r="58"/></svg>
            <div class="px-b-t"><small>Se usan</small><b id="px-b-u">0 g</b><small id="px-b-d">de ${kg(+p.stock)}</small></div></div>
          <div id="px-tk"></div>
          <div id="px-av"></div>
          ${botonEntregar(false)}
        </div>
      </div></div>`;
    const C = 2 * Math.PI * 58;
    const upd = () => {
      const u = usado();
      const valor = prs.reduce((s, pr) => s + (estado[pr.id] || 0) * pr.precio_pieza, 0);
      const piezas = prs.reduce((s, pr) => s + (estado[pr.id] || 0), 0);
      const pasa = u > p.stock + 0.01;
      const bas = $('#px-bas', box);
      $('.px-b-v', bas).style.strokeDasharray = `${C * Math.min(1, p.stock ? u / p.stock : 0)} ${C}`;
      bas.classList.toggle('over', pasa);
      $('#px-b-u', box).textContent = kg(u);
      prs.forEach((pr) => {
        const n = estado[pr.id] || 0;
        $(`[data-box="${pr.id}"]`, box).classList.toggle('on', n > 0);
        $(`[data-g="${pr.id}"]`, box).textContent = n ? `${fnum(n)} × ${pr.nombre} = ${kg(r2(n * pr.gramos))}` : '';
        $(`[data-maxn="${pr.id}"]`, box).textContent = fnum(Math.max(0, maxDe(pr)));
      });
      $('#px-tk', box).innerHTML = ticket(prs.filter((pr) => estado[pr.id] > 0).map((pr) => [`${estado[pr.id]} × ${p.sku} ${pr.nombre}`, money0(estado[pr.id] * pr.precio_pieza)]),
        [['Piezas', `${fnum(piezas)} pz`], ['Sale del almacén', kg(u)], ['Queda en almacén', kg(Math.max(0, r2(p.stock - u))), pasa ? 'mal' : ''],
          ...(adm ? [['Costo', money(u * p.costo_base)]] : []), ['Valor al público', money0(valor), 'fuerte']]);
      $('#px-av', box).innerHTML = pasa ? `<div class="alert alert-err">Esas piezas necesitan ${kg(u)} y en almacén solo hay ${kg(+p.stock)}. Quita algunas.</div>` : '';
      const go = $('#px-go', box);
      go.disabled = !piezas || pasa;
      $('.px-hold-t b', go).textContent = piezas && !pasa ? `Producir y entregar a ${vendNombre()}` : pasa ? 'No alcanza el café' : 'Suma piezas para entregar';
      $('.px-hold-t small', go).innerHTML = piezas && !pasa ? 'mantén presionado un segundo' : '&nbsp;';
      riel();
      return { piezas, u, pasa };
    };
    const poner = (id, n) => {
      const ant = estado[id] || 0;
      estado[id] = Math.max(0, n | 0);
      $(`[data-pr="${id}"]`, box).value = estado[id] || '';
      if (estado[id] > ant) FX.add(); else if (estado[id] < ant) FX.quitar();
      const card = $(`[data-box="${id}"]`, box); card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
      upd();
    };
    $$('[data-pr]', box).forEach((inp) => inp.addEventListener('input', () => { estado[inp.dataset.pr] = Math.max(0, parseInt(inp.value) || 0); upd(); }));
    $$('[data-m]', box).forEach((b) => b.addEventListener('click', () => {
      const pr = prs.find((x) => x.id === +b.dataset.m);
      const d = +b.dataset.d, n = (estado[pr.id] || 0) + d, mx = maxDe(pr);
      poner(pr.id, d > 0 ? Math.min(n, mx) : n);
      if (d > 0 && n > mx) { toast('Ya no alcanza el café del almacén para más piezas', true); FX.error(); }
    }));
    $$('[data-max]', box).forEach((b) => b.addEventListener('click', () => { const pr = prs.find((x) => x.id === +b.dataset.max); poner(pr.id, maxDe(pr)); }));
    upd();
    const lista = () => prs.filter((pr) => estado[pr.id] > 0).map((pr) => `• ${estado[pr.id]} × ${pr.nombre}`).join('\n');
    sostener($('#px-go', box), () => ['Confirmar producción', `${p.sku} para ${vendNombre()}:\n\n${lista()}\n\nSe descuentan ${kg(usado())} del almacén.`, 'Producir y entregar'], async () => {
      const { piezas, u, pasa } = upd();
      if (!piezas) throw new Error('Indica cuántas piezas de cada presentación');
      if (pasa) throw new Error('No hay suficiente café en almacén');
      const sel = prs.filter((pr) => estado[pr.id] > 0);
      const items = sel.map((pr) => ({ presentacion_id: pr.id, piezas: estado[pr.id] }));
      const r = await API.rpc('entregar', { p_vendedor: vendId, p_producto: p.id, p_retirar: Math.min(u, +p.stock), p_items: items });
      if (r?.pendiente) return esperaFirma();
      await despuesDeEntregar(`${fnum(piezas)} pz de ${p.sku} para ${vendNombre()}`);
    });
  }

  function detallePiezas(p, box) {
    const pr = p.presentaciones[0];
    const ops = pr && (pr.opciones || []).length ? pr.opciones : [{ nombre: 'Pieza', piezas: 1, precio: pr ? +pr.precio_pieza : 0 }];
    box.innerHTML = `<div class="px-paso" style="--i:3"><div class="px-paso-t"><span>4</span>¿Cuántas piezas de ${esc(p.sku)}?</div>
      <div class="px-cuenta">
        <div class="px-cont"><div class="px-big">
          <button type="button" class="px-st" data-d="-1" aria-label="Una menos">−</button>
          <input type="number" id="px-pzs" min="1" step="1" max="${p.stock}" inputmode="numeric" value="${retirar || ''}" placeholder="0" aria-label="Piezas">
          <button type="button" class="px-st" data-d="1" aria-label="Una más">+</button></div>
          <div class="px-chips"><button type="button" class="chip" data-d="5">+5</button><button type="button" class="chip" data-d="10">+10</button><span class="small muted">hay ${cant(p.stock, 'piezas')}</span></div></div>
        <div class="px-lado"><div id="px-tk"></div>${botonEntregar(false)}</div></div></div>`;
    const inp = $('#px-pzs', box);
    const upd = () => {
      retirar = Math.max(0, Math.min(+p.stock, parseInt(inp.value) || 0));
      const pzs = ops.map((o) => o.precio / o.piezas);
      const lo = retirar * Math.min(...pzs), hi = retirar * Math.max(...pzs);
      $('#px-tk', box).innerHTML = ticket(retirar ? [[`${retirar} × ${p.sku}`, '']] : [],
        [['Quedan en almacén', `${fnum(p.stock - retirar)} pz`], ...(adm ? [['Costo', money(retirar * p.costo_base)]] : []),
          ['Valor al público', hi > lo + 0.5 ? `${money0(lo)} – ${money0(hi)}` : money0(lo), 'fuerte']]);
      const go = $('#px-go', box); go.disabled = !retirar;
      $('.px-hold-t b', go).textContent = retirar ? `Entregar a ${vendNombre()}` : 'Suma piezas para entregar';
      $('.px-hold-t small', go).innerHTML = retirar ? 'mantén presionado un segundo' : '&nbsp;';
      riel();
    };
    inp.addEventListener('input', upd);
    $$('[data-d]', box).forEach((b) => b.addEventListener('click', () => {
      const ant = parseInt(inp.value) || 0, n = Math.max(0, Math.min(+p.stock, ant + +b.dataset.d));
      inp.value = n || ''; if (n > ant) FX.add(); else if (n < ant) FX.quitar(); else FX.error();
      inp.classList.remove('pop'); void inp.offsetWidth; inp.classList.add('pop'); upd();
    }));
    upd();
    sostener($('#px-go', box), () => ['Confirmar entrega', `${retirar} pz de ${p.sku} para ${vendNombre()}.`, 'Entregar'], async () => {
      if (retirar <= 0) throw new Error('Indica cuántas piezas');
      if (retirar > p.stock) throw new Error('No hay suficiente stock');
      const r = await API.rpc('entregar', { p_vendedor: vendId, p_producto: p.id, p_retirar: retirar, p_items: [{ presentacion_id: pr.id, piezas: retirar }] });
      if (r?.pendiente) return esperaFirma();
      await despuesDeEntregar(`${retirar} pz de ${p.sku} para ${vendNombre()}`);
    });
  }

  shell();
  if (q.sku || solActual || q.v) setTimeout(irEstacion, 120);
};
