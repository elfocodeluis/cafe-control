// Revendedores (solo administradores): ventas de mayoreo con precio especial y SIN comisión.
// Precio de revendedor FIJO (Luis, 17 dic 2026): mín(público, máx(75 % del público, costo × 1.35)) en decenas. A mano se puede
// cobrar más, nunca menos; ya no hay descuento extra en %. Con menos de 5 kg de un café (15 piezas en accesorios) no se le vende
// a revendedores: se guarda para menudeo. Todo eso lo revisa la base (20261217_1100_revendedor_precio_fijo); aquí solo se explica.
// Mayoreo de verdad (Luis, 17 dic 2026, 20261217_1600): mínimo 125 g de café sin piezas de menos de 125 g, o 5 accesorios;
// el revendedor lleva teléfono (10 dígitos, uno por revendedor) y, si ese teléfono ya compró como cliente normal, darlo de
// alta lo firman los dos administradores (la venta no se registra hasta entonces). La base lo revisa; aquí se avisa antes.
// La venta la hace un administrador con su inventario; lo que le falte sale del almacén. El "cliente" es el revendedor.
// Rediseño (Luis, 17 dic 2026): identidad de Home/Bóveda/Ventas, tablero arriba, productos por categoría → producto → cantidad
// (como en Ventas) en vez de la lista larga, y un botón flotante con el historial de entregas y sus precios.
// Alta y edición (Luis, 17 dic 2026, 20261217_2100): botón «Agregar revendedor» con teléfono, ciudad, quién lo recomendó y nota;
// se le corrige el teléfono o se da de baja desde la misma hoja. Si dos tienen el mismo teléfono, sale un aviso arriba.
VIEWS['revendedores'] = async (v) => {
  // identidad de Bóveda y Home (ventas-cosmos.css + boveda-3d.css + revendedores-cosmos.css): espacio violeta, siempre oscuro
  v.classList.add('bvx', 'vx', 'rvx');
  if (!document.querySelector('link[data-letras-home]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.letrasHome = '1';
    l.href = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@300;400;500;600&family=Inter+Tight:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  }
  v.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button, .tile, .chip, .cat-b, .hc-op, .pick');
    if (!b || b.disabled) return;
    const o = document.createElement('span'); o.className = 'vx-onda';
    o.style.left = `${e.clientX}px`; o.style.top = `${e.clientY}px`;
    document.body.appendChild(o); setTimeout(() => o.remove(), 520);
    FX.tap();
  });

  let datos = await API.rpc('revendedores_datos');
  const municipios = await API.rpc('municipios_lista').catch(() => []);
  municipios.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  let admId = (datos.admins.find((a) => a.id === ME.id) || datos.admins.find((a) => +a.piezas > 0) || datos.admins[0])?.id;
  let cart = {};    // opcion_id -> cantidad
  let precios = {}; // opcion_id -> precio corregido a mano
  let tipo = 'tienda', metodo = 'efectivo', munId = null, efMix = '', plazo = 15;

  const adm = () => datos.admins.find((a) => a.id === admId);
  const invDe = (presId) => +(adm()?.inventario.find((i) => i.presentacion_id === presId)?.piezas || 0);
  const opDe = (id) => datos.catalogo.find((o) => o.opcion_id === +id);
  const usadas = (presId) => Object.entries(cart).reduce((s, [id, c]) => { const o = opDe(id); return s + (o.presentacion_id === presId ? c * o.piezas : 0); }, 0);
  const minDe = (id) => +opDe(id).precio_revendedor; // precio fijo de revendedor (se puede subir, nunca bajar)
  const manual = (id) => precios[id] !== undefined && precios[id] !== '';
  const pu = (id) => (manual(id) ? Math.max(minDe(id), +precios[id] || 0) : minDe(id));
  const productos = () => Object.entries(cart).reduce((s, [id, c]) => s + c * pu(id), 0);
  const ahorro = () => Object.entries(cart).reduce((s, [id, c]) => s + c * (+opDe(id).precio - pu(id)), 0);
  const mun = () => municipios.find((m) => m.id === munId);
  const envio = () => (tipo === 'paqueteria' ? +(datos.envio_paqueteria ?? 100) : tipo === 'local' ? +datos.envio_local : 0); // lo que paga el cliente
  const costoPaq = () => (tipo === 'paqueteria' ? +(mun()?.precio || 0) : 0); // lo que se le paga a la paquetería
  const total = () => productos() + envio();
  const costoVenta = () => Object.entries(cart).reduce((s, [id, c]) => s + c * +opDe(id).costo, 0);
  const piezasCart = () => Object.entries(cart).reduce((s, [id, c]) => s + c * opDe(id).piezas, 0);
  // existencias por presentación: lo que trae el administrador + lo que hay en almacén
  const disp = (pid) => invDe(pid) + +(datos.catalogo.find((o) => o.presentacion_id === pid)?.almacen || 0);
  const quedan = (pid) => disp(pid) - usadas(pid);
  const nomOp = (o) => (o.presentacion === 'Pieza' ? (o.piezas > 1 ? o.opcion : '1 pieza') : o.piezas > 1 ? o.opcion : o.presentacion);
  const pctOff = (pub, x) => (pub > 0 ? Math.round((1 - x / pub) * 100) : 0);
  // mayoreo mínimo (igual que _mayoreo_ok en la base): '' si sí es mayoreo; si no, qué le falta
  const MAY_G = 125, MAY_PZ = 125, MAY_ACC = 5;
  const mayoreoFalta = () => {
    let cafe = 0, minPz = Infinity, acc = 0, hayCafe = false;
    for (const [id, c] of Object.entries(cart)) {
      const o = opDe(id), g = +o.gramos || 0;
      if (g > 0) { hayCafe = true; cafe += g * o.piezas * c; minPz = Math.min(minPz, g); } else acc += o.piezas * c;
    }
    if (hayCafe && minPz < MAY_PZ - 0.0005) return `lleva piezas de ${minPz >= 10 ? Math.round(minPz) : Math.round(minPz * 10) / 10} g`;
    if (hayCafe && cafe < MAY_G - 0.0005) return `lleva ${Math.round(cafe)} g de café`;
    if (acc > 0 && acc < MAY_ACC) return `lleva ${acc} ${acc === 1 ? 'accesorio' : 'accesorios'}`;
    return '';
  };
  const telOk = () => $('#rtel', v).value.replace(/\D/g, '').length >= 10;

  v.innerHTML = `<div class="page-head rvx-head"><div><span class="eyebrow">Solo administradores · mayoreo</span><h1>Revendedores</h1>
      <div class="muted small">🔒 Precio de revendedor fijo · puedes cobrar más, nunca menos · sin descuento extra · sin comisión</div>
      <div class="muted small">🧺 Mayoreo: desde 125 g de café (bolsas de 125 g o más) o 5 accesorios · el revendedor lleva teléfono</div></div>
      <div class="tools"><button type="button" class="btn btn-primary" id="rv-alta">➕ Agregar revendedor</button></div></div>
    <div id="rv-rep"></div>
    <div id="rev-rec"></div>
    <section class="rvx-hero" id="rvx-hero" aria-label="Resumen del mes"><div class="rvx-kpis"><div class="rvx-k sk"></div><div class="rvx-k sk"></div><div class="rvx-k sk"></div><div class="rvx-k sk"></div></div></section>
    <section class="card rvx-cred" id="rev-cred" hidden></section>
    <section class="card rvx-lista" id="rvx-lista" hidden></section>
    ${tabsHTML('rev', [['vender', '🛒 Vender'], ['panel', '👥 Revendedores']], 'vender')}
    <div data-panel="rev:vender"><div class="rev-grid">
      <div class="rev-main">
        <div class="card rvx-paso"><div class="rev-paso"><b>1</b> ¿Quién entrega?</div><div class="pick-row rvx-adm" id="radm"></div>
          <div class="small muted rvx-nota">Sale de su inventario; si no trae suficiente, lo que falte sale del almacén.</div></div>
        <div class="card rvx-paso"><div class="rev-paso"><b>2</b> ¿A qué revendedor?</div>
          <div class="rvx-frec" id="rfrec"></div>
          <div class="rev-2col">
            <label class="field"><span>Nombre del revendedor</span><input id="rnom" list="rlist" autocomplete="off" maxlength="80" placeholder="Ej. Juan Pérez">
              <datalist id="rlist"></datalist></label>
            <label class="field"><span>Teléfono <i class="muted">(obligatorio · 10 dígitos)</i></span><input id="rtel" type="tel" inputmode="tel" maxlength="20" placeholder="10 dígitos" autocomplete="off"></label>
          </div></div>
        <div class="card rvx-paso"><div class="rev-paso"><b>3</b> ¿Qué se lleva? <span class="muted small">· elige una categoría</span></div>
          <div class="rvx-dock cat-dock" id="catdock" role="group" aria-label="Categorías"></div>
          <div id="rpicks"></div></div>
        <div class="card rvx-paso"><div class="rev-paso"><b>4</b> Entrega</div>
          <div class="chips" id="rtipo">
            <button type="button" class="chip on" data-t="tienda">🏪 En tienda</button>
            <button type="button" class="chip" data-t="local">🛵 Envío local</button>
            <button type="button" class="chip" data-t="paqueteria">📦 Paquetería</button></div>
          <label class="field" id="rmun-w" hidden style="margin-top:12px"><span>Municipio de destino</span><select id="rmun"><option value="">Elige el municipio…</option>
            ${municipios.map((m) => `<option value="${m.id}">${esc(m.nombre)} · paquetería cobra ${money0(m.precio)}</option>`).join('')}</select></label>
          <label class="field" style="margin-top:12px"><span>Nota <i class="muted">(opcional)</i></span><input id="rnota" maxlength="200"></label>
        </div>
      </div>
      <aside class="rev-side"><div class="card rev-res">
        <div class="rvx-res-h"><h2>Resumen</h2><span class="small muted" id="rpz"></span></div>
        <div id="rlin"></div>
        <div class="small muted rvx-candado" style="margin:8px 0">🔒 Sin descuento extra: el precio de revendedor ya es el más bajo al que el negocio sigue ganando.</div>
        <div id="rtot"></div>
        <div class="rev-blk"><div class="rev-blk-h">💳 Pago</div>
          <div class="chips" id="rmet">
            <button type="button" class="chip on" data-m="efectivo">💵 Efectivo</button>
            <button type="button" class="chip" data-m="transferencia">🏦 Transferencia</button>
            <button type="button" class="chip" data-m="mixto">🔀 Mixto</button>
            <button type="button" class="chip" data-m="credito">🤝 A crédito</button></div>
          <div id="rplazo-w" hidden style="margin-top:8px"><div class="small muted" style="margin-bottom:6px">¿En cuántos días paga?</div>
            <div class="chips" id="rplazo">${[7, 15, 30].map((d) => `<button type="button" class="chip ${d === 15 ? 'on' : ''}" data-d="${d}">${d} días</button>`).join('')}
              <label class="inline small" style="gap:6px">otro: <input id="rdias" type="number" min="1" max="365" step="1" inputmode="numeric" placeholder="días" style="width:80px;min-height:34px;padding:4px 8px"></label></div></div>
          <label class="field" id="ref-w" hidden style="margin-top:8px"><span>¿Cuánto en efectivo?</span><input id="ref" type="number" min="0" step="any" inputmode="decimal"></label></div>
        <div class="small muted" id="rnotas" style="margin:10px 0 12px"></div>
        <button type="button" class="btn btn-primary btn-block btn-lg rvx-cobrar" id="rcobrar" disabled>Registrar venta</button>
      </div></aside>
    </div></div>
    <div data-panel="rev:panel" hidden>
      <div class="ana-head"><div><h1 style="font-size:20px">Tus revendedores</h1><div class="muted small">Toca uno para ver todo lo que se le ha entregado y a cuánto</div></div><div class="tools">${rangoHTML('mes')}</div></div>
      <div id="rpanel"></div>
    </div>
    <div class="hoja hoja-cat" id="hoja-cat" hidden role="dialog" aria-modal="true" aria-label="Productos de la categoría"><div class="hoja-panel"><div class="hoja-asa"></div><div id="hcat"></div></div></div>
    <div class="hoja hoja-des" id="hoja-des" hidden role="dialog" aria-modal="true" aria-label="Desglose"><div class="hoja-panel"><div class="hoja-asa"></div><div id="hdes"></div></div></div>
    <div class="hoja hoja-hist" id="hoja-hist" hidden role="dialog" aria-modal="true" aria-label="Historial de entregas"><div class="hoja-panel"><div class="hoja-asa"></div><div id="hhist"></div></div></div>
    <div class="hoja hoja-alta" id="hoja-alta" hidden role="dialog" aria-modal="true" aria-label="Agregar o editar revendedor"><div class="hoja-panel"><div class="hoja-asa"></div><div id="halta"></div></div></div>`;

  // botón flotante del historial: vive en <body> (las tarjetas de vidrio atrapan a los «fixed») y se va al salir de la vista
  document.querySelectorAll('.rvx-fab').forEach((x) => x.remove());
  const fab = document.createElement('button');
  fab.type = 'button'; fab.className = 'rvx-fab';
  fab.innerHTML = '<span class="rvx-fab-e">📜</span><span><b>Historial</b><small>entregas y precios</small></span>';
  fab.setAttribute('aria-label', 'Historial de entregas a revendedores');
  document.body.appendChild(fab);
  fab.addEventListener('click', () => { FX.tap(); abrirHistorial(); });
  // en la computadora el resumen está a la derecha: el botón se va abajo a la izquierda del contenido, junto al menú
  const ubicarFab = () => { const m = $('main'); fab.style.setProperty('--rvx-fab-x', `${Math.round((m ? m.getBoundingClientRect().left : 0) + 24)}px`); };
  ubicarFab(); window.addEventListener('resize', ubicarFab);
  // en el celular el resumen va abajo: mientras se ve, el botón se hace a un lado para no tapar el total
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(([e]) => fab.classList.toggle('lejos', e.isIntersecting && matchMedia('(max-width: 1100px)').matches), { threshold: 0.05 });
    io.observe($('.rev-res', v));
  }
  const quitarFab = () => { if (!v.isConnected) { fab.remove(); window.removeEventListener('hashchange', quitarFab); } };
  window.addEventListener('hashchange', () => setTimeout(quitarFab, 60));

  /* ---------- 1 · quién entrega ---------- */
  const pintarAdmins = () => {
    $('#radm', v).innerHTML = datos.admins.map((a) => `<button type="button" class="pick ${a.id === admId ? 'on' : ''}" data-a="${a.id}">
      <span class="mini-ava">${avatar(a)}</span><span class="rvx-pk"><b>${esc(a.nombre)}</b><small>${+a.piezas ? `${a.piezas} pz en inventario` : 'vende del almacén'}</small></span></button>`).join('');
    $$('#radm .pick', v).forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.a === admId) return;
      if (Object.keys(cart).length) toast('Cambió quién entrega: se vació el carrito');
      admId = b.dataset.a; cart = {}; precios = {}; pintarAdmins(); pintarCats(); pintarResumen();
    }));
  };

  /* ---------- 2 · revendedor (los frecuentes con un toque) ---------- */
  let frecuentes = [];
  const pintarRevendedores = () => {
    $('#rlist', v).innerHTML = datos.revendedores.map((r) => `<option value="${esc(r.nombre)}">`).join('');
    const nombres = frecuentes.length ? frecuentes : datos.revendedores.slice(0, 6).map((r) => r.nombre);
    const actual = $('#rnom', v).value.trim().toUpperCase();
    $('#rfrec', v).innerHTML = nombres.length ? nombres.slice(0, 8).map((n) => `<button type="button" class="chip ${actual === n.toUpperCase() ? 'on' : ''}" data-rev="${esc(n)}"><span class="rvx-ini">${esc(n.trim().slice(0, 1).toUpperCase())}</span>${esc(n)}</button>`).join('') : '';
    $$('[data-rev]', $('#rfrec', v)).forEach((b) => b.addEventListener('click', () => { $('#rnom', v).value = b.dataset.rev; llenarTel(true); pintarRevendedores(); pintarTotales(); }));
  };
  const llenarTel = (forzar) => {
    const r = datos.revendedores.find((x) => x.nombre.toUpperCase() === $('#rnom', v).value.trim().toUpperCase());
    if (r && r.telefono && (forzar || !$('#rtel', v).value)) $('#rtel', v).value = r.telefono;
  };
  $('#rnom', v).addEventListener('change', () => { llenarTel(false); pintarRevendedores(); });

  /* ---------- 3 · categorías → producto → cantidad y precio (hoja flotante, como en Ventas) ---------- */
  const ORDEN_CAT = ['cafe', 'premium', 'capsula', 'capsula_vps', 'filtro', 'alimentos', 'otro'];
  const cats = () => ORDEN_CAT.filter((c) => datos.catalogo.some((o) => o.categoria === c))
    .concat([...new Set(datos.catalogo.map((o) => o.categoria))].filter((c) => !ORDEN_CAT.includes(c)));
  const pzCat = (k) => [...new Set(datos.catalogo.filter((o) => o.categoria === k).map((o) => o.presentacion_id))].reduce((s, pid) => s + Math.max(0, quedan(pid)), 0);
  const enCarrito = (k) => Object.entries(cart).reduce((s, [id, n]) => s + (opDe(id).categoria === k ? n : 0), 0);
  function pintarCats() {
    const d = $('#catdock', v);
    if (!adm()) { d.innerHTML = '<div class="empty">No hay administradores activos</div>'; return; }
    d.innerHTML = cats().map((k) => { const q = pzCat(k), n = enCarrito(k); return `<button type="button" class="cat-b cat-${k} ${q ? '' : 'agotada'}" data-cat="${k}">
      <span class="cat-e">${CAT_ICO[k] || '📦'}</span><b>${esc(CAT[k] || k)}</b><i>${q}</i>${n ? `<em class="rvx-en" aria-label="${n} en el carrito">${n}</em>` : ''}</button>`; }).join('');
    d.onclick = (e) => { const b = e.target.closest('[data-cat]'); if (b) abrirCat(b.dataset.cat); };
  }

  function abrirCat(k, irA) {
    const h = $('#hoja-cat', v), c = $('#hcat', v);
    const ico = CAT_ICO[k] || '📦';
    const ops = datos.catalogo.filter((o) => o.categoria === k);
    const skus = [...new Set(ops.map((o) => o.sku))];
    skus.sort((a, b) => (ops.some((o) => o.sku === b && disp(o.presentacion_id) > 0) ? 1 : 0) - (ops.some((o) => o.sku === a && disp(o.presentacion_id) > 0) ? 1 : 0));
    const cerrarBtns = () => $$('[data-hoja-cerrar]', c).forEach((b) => { b.onclick = () => Hoja.cerrar(h); });
    const lista = () => {
      c.innerHTML = `<div class="hoja-cab hc-cab"><div class="hc-t"><span class="cat-e">${ico}</span>${esc(CAT[k] || k)}</div>
          <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
        <div class="hoja-cuerpo"><div class="hc-guia"><b>1</b> Elige el producto y su tamaño</div>
        ${skus.map((sku) => { const mios = ops.filter((o) => o.sku === sku); const hay = mios.some((o) => disp(o.presentacion_id) > 0);
          return `<div class="hc-prod stk-${k} ${hay ? '' : 'agotado'}"><div class="hc-pn">${esc(sku)}${mios[0].producto && mios[0].producto !== sku ? ` <span class="muted small">${esc(mios[0].producto)}</span>` : ''}</div><div class="hc-ops rvx-ops">
          ${mios.map((o) => { const max = Math.floor(quedan(o.presentacion_id) / o.piezas), n = cart[o.opcion_id] || 0;
            return `<button type="button" class="hc-op rvx-op ${n ? 'on' : ''}" data-op="${o.opcion_id}" ${max < 1 && !n ? 'disabled' : ''}>
              ${n ? `<span class="rvx-op-n">${n}</span>` : ''}<b>${esc(nomOp(o))}</b><span>${money0(pu(o.opcion_id))}</span>
              ${+o.precio > minDe(o.opcion_id) ? `<s>${money0(o.precio)}</s>` : ''}
              <small>${max < 1 ? (n ? 'ya no queda más' : 'agotado') : o.piezas > 1 ? `${o.piezas} pz · alcanza ${max}` : `${max} ${max === 1 ? 'queda' : 'quedan'}`}</small></button>`; }).join('')}</div></div>`; }).join('') || '<div class="empty">No hay productos en esta categoría</div>'}
        <div class="small muted rvx-leyenda">Precio grande = precio fijo de revendedor (se puede subir, nunca bajar) · tachado = precio al público<br>
          Con menos de 5 kg de un café (15 piezas en accesorios) no se le vende a revendedores: se guarda para menudeo<br>
          Mayoreo: desde 125 g de café sin bolsas de 14 g, o 5 accesorios; menos que eso va como venta normal</div>
        </div>`;
      cerrarBtns();
      $$('.rvx-op', c).forEach((b) => b.addEventListener('click', () => { FX.tap(); cantidad(opDe(b.dataset.op)); }));
    };
    const cantidad = (o) => {
      const id = o.opcion_id, min = minDe(id), pub = +o.precio;
      const yaHay = cart[id] || 0;
      const max = Math.floor(quedan(o.presentacion_id) / o.piezas) + yaHay; // contando lo que ya está en el carrito
      let n = yaHay || 1;
      let precio = pu(id);
      c.innerHTML = `<div class="hoja-cab hc-cab"><button type="button" class="hc-back" data-atras>‹ ${esc(CAT[k] || k)}</button>
          <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
        <div class="hoja-cuerpo hc-cant"><div class="hc-guia"><b>2</b> ¿Cuántas y a cuánto?</div>
          <div class="hc-sel stk-${k}"><span class="cat-e">${ico}</span><div><b>${esc(o.sku)} · ${esc(nomOp(o))}</b>
            <div class="muted small">${esc(adm()?.nombre || '')} trae ${invDe(o.presentacion_id)} · almacén ${+o.almacen || 0}${o.piezas > 1 ? ` · ${o.piezas} piezas por paquete` : ''}</div></div></div>
          <div class="hc-step"><button type="button" data-n="-1" aria-label="Una menos">−</button><output id="hc-n" aria-live="polite">${n}</output><button type="button" data-n="1" aria-label="Una más">+</button></div>
          <div class="hc-rapidos">${[1, 2, 3, 5, 10, 20].filter((x) => x <= max).map((x) => `<button type="button" class="chip" data-fijo="${x}">${x}</button>`).join('')}</div>
          <div class="rvx-precio">
            <label class="rvx-pu"><span>Se le deja en</span><b>$</b><input id="hc-pu" type="number" min="${min}" step="any" inputmode="decimal" value="${precio}" aria-label="Precio por pieza"><em>c/u</em></label>
            <div class="rvx-escala" id="hc-esc"></div>
          </div>
          <div class="hc-info small muted" id="hc-info"></div></div>
        <div class="hoja-pie"><button type="button" class="btn btn-primary btn-lg hp-ok" id="hc-ok">Agregar</button></div>`;
      const pinta = () => {
        $('#hc-n', c).textContent = n;
        const bajo = precio < min;
        const p = bajo ? min : precio;
        $('#hc-esc', c).innerHTML = `<div class="rvx-esc-bar"><i style="--a:${pub ? Math.min(100, (min / pub) * 100) : 0}%;--b:${pub ? Math.min(100, (p / pub) * 100) : 0}%"></i></div>
          <div class="rvx-esc-t"><span>🔒 fijo <b>${money0(min)}</b></span><span>público <b>${money0(pub)}</b></span></div>
          ${bajo ? `<div class="rvx-bajo">🔒 Precio de revendedor fijo: ${money0(min)}. A menos de eso el negocio deja de ganar, después de pagar el producto, la gasolina, los envíos y la utilidad de los socios. Aplica igual para todos los administradores.</div>` : pub > p ? `<div class="rvx-ah">El revendedor ahorra <b>${money0(pub - p)}</b> por pieza · ${pctOff(pub, p)}% menos que el público</div>` : ''}`;
        $('#hc-ok', c).textContent = yaHay ? (n === yaHay && p === pu(id) ? 'Listo' : `Cambiar a ${n} · ${money0(n * p)}`) : `Agregar ${n} · ${money0(n * p)}`;
        $('#hc-ok', c).disabled = bajo;
        $('#hc-info', c).textContent = `Alcanza para ${max}`;
        $('[data-n="-1"]', c).disabled = n <= 1; $('[data-n="1"]', c).disabled = n >= max;
        $$('[data-fijo]', c).forEach((b) => b.classList.toggle('on', +b.dataset.fijo === n));
      };
      $$('[data-n]', c).forEach((b) => b.addEventListener('click', () => { n = Math.min(max, Math.max(1, n + +b.dataset.n)); const o2 = $('#hc-n', c); o2.classList.remove('bump'); void o2.offsetWidth; o2.classList.add('bump'); pinta(); }));
      $$('[data-fijo]', c).forEach((b) => b.addEventListener('click', () => { n = +b.dataset.fijo; pinta(); }));
      $('#hc-pu', c).addEventListener('input', (e) => { precio = +e.target.value || 0; pinta(); });
      $('[data-atras]', c).addEventListener('click', () => { FX.tap(); lista(); });
      $('#hc-ok', c).addEventListener('click', () => {
        cart[id] = n;
        if (precio > min) precios[id] = precio; else delete precios[id];
        FX.add();
        pintarCats(); pintarResumen();
        lista();
        toast(`${n}× ${o.sku} ${nomOp(o)} · ${money0(n * pu(id))}`);
      });
      cerrarBtns();
      pinta();
    };
    if (irA) cantidad(opDe(irA)); else lista();
    Hoja.abrir(h);
  }

  // lo que ya se agregó, visible debajo de las categorías (toca para cambiar)
  const pintarPicks = () => {
    const box = $('#rpicks', v);
    const l = Object.entries(cart);
    box.innerHTML = l.length ? `<div class="rvx-picks">${l.map(([id, c]) => { const o = opDe(id);
      return `<button type="button" class="rvx-pk-i stk-${o.categoria}" data-edit="${id}"><span class="cat-e">${CAT_ICO[o.categoria] || '📦'}</span>
        <span><b>${c}× ${esc(o.sku)}</b><small>${esc(nomOp(o))} · ${money0(pu(id))} c/u</small></span></button>`; }).join('')}</div>` : '';
    $$('[data-edit]', box).forEach((b) => b.addEventListener('click', () => { const o = opDe(b.dataset.edit); abrirCat(o.categoria, o.opcion_id); }));
  };

  /* ---------- resumen ---------- */
  const pintarTotales = () => {
    const ef = metodo === 'efectivo' ? total() : metodo === 'mixto' ? Math.min(total(), Math.max(0, +efMix || 0)) : 0;
    const vence = new Date(Date.now() + plazo * 864e5).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
    const gan = total() - (tipo === 'paqueteria' ? costoPaq() : envio()) - costoVenta();
    $('#rtot', v).innerHTML = `
      <div class="bq-r"><span>Productos</span><b>${money0(productos())}</b></div>
      ${envio() ? `<div class="bq-r"><span>Envío ${tipo === 'paqueteria' ? `· ${esc(mun()?.nombre || '')}` : 'local'}</span><b>${money0(envio())}</b></div>` : ''}
      <div class="bq-r fin"><span>Total</span><b class="rvx-total">${money0(total())}</b></div>
      ${ahorro() > 0 ? `<div class="rev-ahorro">El revendedor ahorra ${money0(ahorro())} vs. precio al público</div>` : ''}
      ${Object.keys(cart).length ? `<div class="rvx-gan"><span>Ganancia del negocio</span><b style="color:${gan >= 0 ? 'var(--ok)' : 'var(--err)'}">${money0(gan)}</b><small>sobre un costo de ${money0(costoVenta())}</small></div>` : ''}`;
    $('#rnotas', v).textContent = `Sin comisión · sale del inventario de ${adm()?.nombre || '—'} (lo que falte, del almacén)${metodo === 'credito' && total() ? ` · 🤝 a crédito: paga ${money0(total())} en ${plazo} días (vence ${vence}); te lo recuerdo a ti` : metodo !== 'efectivo' && total() ? ` · ${money0(total() - ef)} por transferencia, queda por verificar` : ''}`;
    const nom = $('#rnom', v).value.trim();
    const b = $('#rcobrar', v);
    const menudeo = Object.keys(cart).length ? mayoreoFalta() : '';
    if (menudeo) $('#rnotas', v).textContent = `🧺 Eso es menudeo (${menudeo}): para precio de revendedor, mínimo 125 g de café (sin bolsas de 14 g) o 5 accesorios. Regístralo como venta normal en Ventas.`;
    b.disabled = !Object.keys(cart).length || !!menudeo;
    b.textContent = !Object.keys(cart).length ? 'Agrega productos' : menudeo ? 'Es menudeo: va como venta normal' : !nom ? `Registrar · ${money0(total())} · falta el revendedor` : `Registrar venta a ${nom} · ${money0(total())}`;
    $('#rpz', v).textContent = piezasCart() ? `${piezasCart()} ${piezasCart() === 1 ? 'pieza' : 'piezas'}` : '';
  };
  const pintarResumen = () => {
    const lineas = Object.entries(cart).map(([id, c]) => ({ id, o: opDe(id), c }));
    $('#rlin', v).innerHTML = lineas.length ? lineas.map(({ id, o, c }) => `<div class="rev-lin rvx-lin">
        <span class="rvx-lin-e stk-${o.categoria}">${CAT_ICO[o.categoria] || '📦'}</span>
        <div class="rvx-lin-i"><b>${esc(o.sku)} · ${esc(nomOp(o))}</b>
          <small>${money0(pu(id))} c/u${+o.precio > pu(id) ? ` · <s>${money0(o.precio)}</s> <span class="rvx-off">−${pctOff(+o.precio, pu(id))}%</span>` : ''}${pu(id) > minDe(id) ? ' · arriba del precio fijo' : ''}</small></div>
        <div class="rvx-lin-q"><button type="button" class="icon-btn" data-menos="${id}" aria-label="Una menos">−</button><b>${c}</b><button type="button" class="icon-btn" data-mas="${id}" ${quedan(o.presentacion_id) >= o.piezas ? '' : 'disabled'} aria-label="Una más">+</button></div>
        <b class="rvx-lin-s">${money0(c * pu(id))}</b>
        <button type="button" class="rvx-lin-x" data-ed="${id}" aria-label="Cambiar precio">✎</button></div>`).join('')
      : '<div class="rvx-vacio"><span>🛒</span>Elige una categoría en el paso 3</div>';
    $$('[data-mas]', $('#rlin', v)).forEach((b) => b.addEventListener('click', () => { const id = b.dataset.mas; cart[id]++; FX.add(); pintarCats(); pintarResumen(); }));
    $$('[data-menos]', $('#rlin', v)).forEach((b) => b.addEventListener('click', () => { const id = b.dataset.menos; cart[id]--; if (!cart[id]) { delete cart[id]; delete precios[id]; } FX.quitar(); pintarCats(); pintarResumen(); }));
    $$('[data-ed]', $('#rlin', v)).forEach((b) => b.addEventListener('click', () => { const o = opDe(b.dataset.ed); abrirCat(o.categoria, o.opcion_id); }));
    pintarPicks();
    pintarTotales();
  };

  async function cobrar(btn) {
    const nombre = $('#rnom', v).value.trim();
    if (!nombre) { toast('Escribe el nombre del revendedor', true); $('#rnom', v).focus(); return; }
    llenarTel(false);
    if (!telOk()) { toast('Escribe el teléfono del revendedor (10 dígitos)', true); $('#rtel', v).focus(); return; }
    const menudeo = mayoreoFalta();
    if (menudeo) { toast(`Eso es menudeo (${menudeo}): para precio de revendedor, mínimo 125 g de café (sin bolsas de 14 g) o 5 accesorios. Regístralo como venta normal.`, true); return; }
    if (tipo === 'paqueteria' && !munId) { toast('Elige el municipio de destino', true); return; }
    if (metodo === 'mixto' && !(+efMix > 0 && +efMix < total())) { toast(`Escribe cuánto paga en efectivo (menos de ${money0(total())})`, true); $('#ref', v).focus(); return; }
    if (metodo === 'credito' && !(plazo >= 1 && plazo <= 365)) { toast('Elige en cuántos días paga (1 a 365)', true); return; }
    await run(btn, async () => {
      const items = Object.entries(cart).map(([id, c]) => ({ opcion_id: +id, cantidad: c, ...(pu(id) > minDe(id) ? { precio: pu(id) } : {}) }));
      const r = metodo === 'credito' ? await API.rpc('registrar_venta_revendedor_credito', {
        p_admin: admId, p_revendedor: nombre, p_items: items, p_dias: plazo,
        p_tipo: tipo, p_municipio: tipo === 'paqueteria' ? munId : null, p_telefono: $('#rtel', v).value.trim() || null,
        p_nota: $('#rnota', v).value.trim() || null, p_descuento: 0,
      }) : await API.rpc('registrar_venta_revendedor', {
        p_admin: admId, p_revendedor: nombre, p_metodo: metodo, p_items: items,
        p_tipo: tipo, p_municipio: tipo === 'paqueteria' ? munId : null, p_telefono: $('#rtel', v).value.trim() || null,
        p_efectivo: metodo === 'mixto' ? +efMix || 0 : null, p_nota: $('#rnota', v).value.trim() || null, p_descuento: 0,
      });
      // teléfono que ya compró como cliente normal: no hay venta; el alta espera la firma de los dos (el carrito se queda)
      if (!r.venta_id) { toast(r.mensaje || 'La venta no se registró', true); return; }
      FX.caja(); FX.frase();
      toast(r.credito ? `Venta ${folio(r.venta_id)} a ${r.revendedor} a crédito · ${money0(r.total)} · paga en ${r.dias} días` : `Venta ${folio(r.venta_id)} a ${r.revendedor} · ${money0(r.total)}${+r.por_verificar ? ` · ${money0(r.por_verificar)} por verificar en Ventas` : ''}`);
      Deudores.recordatorio($('#rev-rec', v));
      pintarCreditos();
      cart = {}; precios = {};
      $('#rnom', v).value = ''; $('#rtel', v).value = ''; $('#rnota', v).value = '';
      datos = await API.rpc('revendedores_datos');
      hist = null;
      pintarAdmins(); pintarRevendedores(); pintarCats(); pintarResumen(); pintarHero();
    });
  }
  $('#rcobrar', v).addEventListener('click', (e) => cobrar(e.currentTarget));
  $('#rnom', v).addEventListener('input', () => pintarTotales());

  /* ---------- tablero de arriba: el mes en 4 cifras; cada una se abre con su desglose (como en Home) ---------- */
  let credTot = 0, credN = 0, creds = [], mes = null;
  async function pintarHero() {
    const box = $('#rvx-hero', v); // el tablero de arriba es siempre el mes en curso
    const h = diaMX(); const [y, m] = h.split('-');
    const desde = isoMX(`${y}-${m}-01`), hasta = isoMX(masDias(h, 1));
    let d;
    try { d = await API.rpc('revendedores_panel', { p_desde: desde, p_hasta: hasta }); } catch { box.hidden = true; return; }
    mes = d;
    const act = d.revendedores.filter((r) => r.compras > 0);
    frecuentes = act.slice().sort((a, b) => b.compras - a.compras).map((r) => r.nombre);
    pintarRevendedores();
    const tot = act.reduce((s, r) => s + +r.total, 0), pz = act.reduce((s, r) => s + +r.piezas, 0), ah = act.reduce((s, r) => s + +r.ahorro, 0);
    const pub = tot + ah;
    box.hidden = false;
    box.innerHTML = `<div class="rvx-kpis">
      <button type="button" class="rvx-k k-v" data-des="v"><span>Vendido este mes</span><b>${money0(tot)}</b><small>${act.length} ${act.length === 1 ? 'revendedor' : 'revendedores'} compraron</small><i class="rvx-k-ver">ver a quién ›</i></button>
      <button type="button" class="rvx-k k-c" data-des="c"><span>Piezas entregadas</span><b>${pz}</b><small>${act.reduce((s, r) => s + r.compras, 0)} entregas</small><i class="rvx-k-ver">qué y a quién ›</i></button>
      <button type="button" class="rvx-k k-a ${credTot ? 'debe' : ''}" data-des="a"><span>Por cobrar a crédito</span><b>${money0(credTot)}</b><small>${credN ? `${credN} ${credN === 1 ? 'crédito activo' : 'créditos activos'}` : 'nadie debe'}</small><i class="rvx-k-ver">quién debe ›</i></button>
      <button type="button" class="rvx-k k-m" data-des="m"><span>Descuento dado</span><b>${money0(ah)}</b><small>${pub > 0 ? `${Math.round((ah / pub) * 100)}% menos que el público` : 'vs. precio al público'}</small><i class="rvx-k-ver">a quién y en qué ›</i></button>
    </div>`;
    $$('[data-des]', box).forEach((b) => b.addEventListener('click', () => abrirDesglose(b.dataset.des)));
    pintarLista();
  }

  /* lista de revendedores con lo que se les entregó este mes, siempre a la vista */
  function pintarLista() {
    const box = $('#rvx-lista', v);
    if (!box || !mes) return;
    const rs = mes.revendedores.filter((r) => r.compras > 0).sort((a, b) => +b.total - +a.total);
    const maxT = Math.max(1, ...rs.map((r) => +r.total));
    box.hidden = false;
    box.innerHTML = `<div class="card-head"><h2>📦 Entregado este mes</h2><span class="small muted">${rs.length} ${rs.length === 1 ? 'revendedor' : 'revendedores'} · toca uno para ver su historial</span>
        <button type="button" class="btn btn-sm" data-hist-todo>📜 Historial completo</button></div>
      ${rs.length ? `<div class="rvx-lis">${rs.map((r) => { const ult = (r.ventas || []).find((x) => !x.anulada);
        const its = ult ? (ult.items || []).map((i) => `${i.cantidad}× ${i.descripcion}`) : [];
        return `<button type="button" class="rvx-li" data-hist="${esc(r.nombre)}"><span class="rvx-ini">${esc(r.nombre.trim().slice(0, 1).toUpperCase())}</span>
          <span class="rvx-li-i"><b>${esc(r.nombre)}</b><small>${r.compras} ${r.compras === 1 ? 'entrega' : 'entregas'} · ${r.piezas} pz${r.ultima ? ` · última ${fecha(r.ultima)}` : ''}</small>
            ${its.length ? `<span class="rvx-li-p">${its.slice(0, 3).map((t) => `<em>${esc(t)}</em>`).join('')}${its.length > 3 ? `<em>+${its.length - 3}</em>` : ''}</span>` : ''}
            <span class="rvx-bar"><i style="width:${(+r.total / maxT) * 100}%"></i></span></span>
          <span class="rvx-li-t"><b>${money0(r.total)}</b>${+r.ahorro ? `<small>ahorró ${money0(r.ahorro)}</small>` : ''}${+r.por_verificar ? `<small class="pv">${money0(r.por_verificar)} por verificar</small>` : ''}</span></button>`; }).join('')}</div>`
        : '<div class="empty">Este mes todavía no se le ha entregado nada a ningún revendedor</div>'}`;
    $('[data-hist-todo]', box).addEventListener('click', () => abrirHistorial(''));
    $$('[data-hist]', box).forEach((b) => b.addEventListener('click', () => abrirHistorial(b.dataset.hist)));
  }

  // desglose de cada cifra del tablero, en una hoja
  function abrirDesglose(k) {
    const h = $('#hoja-des', v), c = $('#hdes', v);
    if (!mes) return;
    const rs = mes.revendedores.filter((r) => r.compras > 0);
    const vivas = rs.flatMap((r) => r.ventas.filter((x) => !x.anulada).map((x) => ({ ...x, revendedor: r.nombre })));
    // por producto: piezas, valor al público y lo que se cobró
    const prods = new Map();
    vivas.forEach((x) => lineasDe(x).forEach((l) => {
      const p = prods.get(l.descripcion) || { n: l.descripcion, pz: 0, pub: 0, pago: 0, a: new Set() };
      p.pz += +(l.piezas || l.cant); p.pub += l.pub * l.cant; p.pago += l.pago * l.cant; p.a.add(x.revendedor);
      prods.set(l.descripcion, p);
    }));
    const P = [...prods.values()];
    const barra = (x, max, cls = '') => `<span class="rvx-bar ${cls}"><i style="width:${max ? Math.max(3, (x / max) * 100) : 0}%"></i></span>`;
    const fila = (r, der, sub, extra = '') => `<button type="button" class="rvx-dl" data-hist="${esc(r.nombre)}"><span class="rvx-ini">${esc(r.nombre.trim().slice(0, 1).toUpperCase())}</span>
      <span class="rvx-dl-i"><b>${esc(r.nombre)}</b><small>${sub}</small>${extra}</span><span class="rvx-dl-t">${der}</span></button>`;
    let t, ico, cuerpo;
    const tot = rs.reduce((s, r) => s + +r.total, 0);
    if (k === 'v') {
      t = 'Vendido este mes'; ico = '💰';
      const porM = {}; vivas.forEach((x) => { const m = x.metodo === 'efectivo' ? '💵 Efectivo' : x.metodo === 'mixto' ? '🔀 Mixto' : x.metodo === 'credito' ? '🤝 A crédito' : '🏦 Transferencia'; porM[m] = (porM[m] || 0) + +x.total; });
      const L = rs.slice().sort((a, b) => +b.total - +a.total), mx = Math.max(1, ...L.map((r) => +r.total));
      cuerpo = `<div class="rvx-dk"><b>${money0(tot)}</b><span>${vivas.length} entregas a ${rs.length} ${rs.length === 1 ? 'revendedor' : 'revendedores'}</span></div>
        <div class="rvx-dm">${Object.entries(porM).map(([m, x]) => `<span>${m}<b>${money0(x)}</b></span>`).join('')}</div>
        <div class="hc-guia"><b>›</b> A quién se le vendió</div>
        ${L.map((r) => fila(r, `<b>${money0(r.total)}</b><small>${tot ? Math.round((+r.total / tot) * 100) : 0}%</small>`, `${r.compras} ${r.compras === 1 ? 'entrega' : 'entregas'} · ${r.piezas} pz`, barra(+r.total, mx))).join('')}`;
    } else if (k === 'c') {
      t = 'Piezas entregadas'; ico = '📦';
      const L = rs.slice().sort((a, b) => +b.piezas - +a.piezas), mx = Math.max(1, ...L.map((r) => +r.piezas));
      const PP = P.slice().sort((a, b) => b.pz - a.pz), mp = Math.max(1, ...PP.map((p) => p.pz));
      cuerpo = `<div class="rvx-dk"><b>${rs.reduce((s, r) => s + +r.piezas, 0)} pz</b><span>en ${vivas.length} entregas</span></div>
        <div class="hc-guia"><b>›</b> A quién</div>
        ${L.map((r) => fila(r, `<b>${r.piezas} pz</b>`, `${r.compras} ${r.compras === 1 ? 'entrega' : 'entregas'}`, barra(+r.piezas, mx))).join('')}
        <div class="hc-guia" style="margin-top:14px"><b>›</b> Qué productos</div>
        ${PP.map((p) => `<div class="rvx-dp"><span class="rvx-dp-i"><b>${esc(p.n)}</b><small>a ${[...p.a].map(esc).join(', ')}</small>${barra(p.pz, mp, 'cian')}</span><b>${p.pz} pz</b></div>`).join('') || '<div class="empty">Sin piezas este mes</div>'}`;
    } else if (k === 'a') {
      t = 'Por cobrar a crédito'; ico = '🤝';
      const fDia = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
      const C = creds.slice().sort((a, b) => +a.dias - +b.dias);
      cuerpo = `<div class="rvx-dk"><b>${money0(credTot)}</b><span>${credN ? `${credN} ${credN === 1 ? 'crédito' : 'créditos'} sin pagar` : 'nadie debe 🎉'}</span></div>
        ${C.map((x) => { const d = +x.dias; const cls = d <= 0 ? 'c-vencido' : d <= 3 ? 'c-pronto' : 'c-bien';
          return `<button type="button" class="rvx-dl ${cls}" data-hist="${esc(x.cliente)}"><span class="rvx-ini">${esc(String(x.cliente || '?').trim().slice(0, 1).toUpperCase())}</span>
            <span class="rvx-dl-i"><b>${esc(x.cliente)}</b><small>${folio(x.venta_id)} · cobra ${esc(x.admin || '—')} · vence ${fDia(x.vence)}</small>
              <small class="rvx-dl-d">${d < 0 ? `venció hace ${-d} día${d === -1 ? '' : 's'}` : d === 0 ? 'vence hoy' : `le quedan ${d} día${d === 1 ? '' : 's'}`}</small></span>
            <span class="rvx-dl-t"><b>${money0(x.por_cobrar)}</b></span></button>`; }).join('')}
        ${credN ? '<button type="button" class="btn btn-primary btn-block rvx-dcob" data-cobrar>Cobrar un crédito</button>' : ''}`;
    } else {
      t = 'Descuento dado'; ico = '🏷️';
      const ah = rs.reduce((s, r) => s + +r.ahorro, 0), pub = tot + ah;
      const L = rs.slice().sort((a, b) => +b.ahorro - +a.ahorro), mx = Math.max(1, ...L.map((r) => +r.ahorro));
      const PP = P.slice().sort((a, b) => (b.pub - b.pago) - (a.pub - a.pago));
      cuerpo = `<div class="rvx-dk"><b>${money0(ah)}</b><span>${pub > 0 ? `${Math.round((ah / pub) * 100)}% menos que el precio al público (${money0(pub)})` : ''}</span></div>
        <div class="hc-guia"><b>›</b> A quién</div>
        ${L.map((r) => fila(r, `<b>${money0(r.ahorro)}</b><small>${+r.total + +r.ahorro > 0 ? Math.round((+r.ahorro / (+r.total + +r.ahorro)) * 100) : 0}%</small>`, `pagó ${money0(r.total)} de ${money0(+r.total + +r.ahorro)} al público`, barra(+r.ahorro, mx, 'mag'))).join('')}
        <div class="hc-guia" style="margin-top:14px"><b>›</b> En qué productos (por pieza, promedio)</div>
        ${PP.map((p) => { const u = p.pz ? p.pub / p.pz : 0, q = p.pz ? p.pago / p.pz : 0; return `<div class="rvx-dp"><span class="rvx-dp-i"><b>${esc(p.n)}</b><small>público <s>${money0(u)}</s> → pagó ${money0(q)} · ${p.pz} pz</small></span>
          <span class="rvx-dl-t"><b>−${money0(p.pub - p.pago)}</b><small>${pctOff(p.pub, p.pago)}%</small></span></div>`; }).join('') || '<div class="empty">Sin descuentos este mes</div>'}`;
    }
    c.innerHTML = `<div class="hoja-cab hc-cab"><div class="hc-t"><span class="cat-e">${ico}</span>${t}</div>
        <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
      <div class="hoja-cuerpo rvx-des">${cuerpo}
        <div class="small muted" style="margin-top:12px;text-align:center">Toca un revendedor para ver cada entrega con sus precios</div></div>`;
    $('[data-hoja-cerrar]', c).onclick = () => Hoja.cerrar(h);
    $$('[data-hist]', c).forEach((b) => b.addEventListener('click', () => { Hoja.cerrar(h); setTimeout(() => abrirHistorial(b.dataset.hist), 380); }));
    $('[data-cobrar]', c)?.addEventListener('click', () => { Hoja.cerrar(h); setTimeout(() => Deudores.abrir(() => { pintarCreditos(); Deudores.recordatorio($('#rev-rec', v)); }), 380); });
    Hoja.abrir(h);
  }

  /* ---------- créditos activos: tarjetas compactas en vez de tabla ---------- */
  async function pintarCreditos() {
    const box = $('#rev-cred', v);
    if (!box) return;
    const hoy = diaMX();
    const [cr, vs] = await Promise.all([
      API.rpc('creditos_con_plazo').catch(() => []),
      API.rpc('ventas_de', { p_desde: isoMX(masDias(hoy, -400)), p_hasta: isoMX(masDias(hoy, 1)), p_vendedor: null, p_pendientes: false }).catch(() => []),
    ]);
    credTot = cr.reduce((t, x) => t + +x.por_cobrar, 0); credN = cr.length; creds = cr;
    pintarHero();
    if (!cr.length) { box.hidden = true; return; }
    const vta = {}; vs.forEach((x) => { vta[x.id] = x; });
    const dia = (d) => new Date(d + 'T12:00:00Z');
    const fDia = (d) => dia(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const entre = (a, b) => Math.round((dia(b) - dia(a)) / 864e5);
    const estado = (d) => (d < 0 ? ['vencido', `venció hace ${-d} día${d === -1 ? '' : 's'}`] : d === 0 ? ['vencido', 'vence hoy'] : d <= 3 ? ['pronto', `le quedan ${d} día${d === 1 ? '' : 's'}`] : ['bien', `le quedan ${d} días`]);
    box.hidden = false;
    box.innerHTML = `<div class="card-head"><h2>🤝 Créditos activos</h2><span class="small muted">${cr.length} ${cr.length === 1 ? 'crédito' : 'créditos'} · deben <b>${money0(credTot)}</b></span>
        <button type="button" class="btn btn-sm" id="rev-cred-cobrar">Cobrar</button></div>
      <div class="rvx-creds">${cr.map((x) => { const ve = vta[x.venta_id], ent = ve ? diaMX(ve.fecha) : null; const plazoD = ent ? entre(ent, x.vence) : null;
        const [cls, txt] = estado(+x.dias); const usado = plazoD ? Math.min(100, Math.max(0, ((plazoD - +x.dias) / plazoD) * 100)) : 100;
        return `<div class="rvx-cr c-${cls}"><div class="rvx-cr-h"><span class="rvx-ini">${esc(String(x.cliente || '?').trim().slice(0, 1).toUpperCase())}</span>
            <span><b>${esc(x.cliente)}</b><small>${folio(x.venta_id)}${ve ? ` · total ${money0(ve.total)}` : ''} · cobra ${esc(x.admin || '—')}</small></span>
            <b class="rvx-cr-m">${money0(x.por_cobrar)}</b></div>
          <div class="rvx-cr-bar"><i style="width:${usado}%"></i></div>
          <div class="rvx-cr-p"><span>${ent ? `entregado ${fDia(ent)}` : ''}${plazoD ? ` · ${plazoD} días` : ''}</span><b>${txt} · vence ${fDia(x.vence)}</b></div></div>`; }).join('')}</div>`;
    $('#rev-cred-cobrar', box).addEventListener('click', () => Deudores.abrir(() => { pintarCreditos(); Deudores.recordatorio($('#rev-rec', v)); }));
  }

  /* ---------- historial (botón flotante): qué se le entregó a cada revendedor y a cuánto ----------
     Por línea: precio al público (precio_lista), en cuánto se le dejó (precio_unit), el descuento extra de la venta repartido
     entre sus productos según su peso, lo que pagó por pieza y cuánto menos que el público fue en total. */
  let hist = null, histPer = 90, histRev = '';
  const lineasDe = (x) => {
    const its = x.items || [];
    const subT = its.reduce((s, i) => s + +i.subtotal, 0);
    return its.map((i) => {
      const cant = +i.cantidad || 1, sub = +i.subtotal, pub = +(i.precio_lista ?? i.precio_unit), dej = +i.precio_unit;
      const parte = subT > 0 ? (+x.descuento || 0) * (sub / subT) : 0;
      const pago = (sub - parte) / cant;
      return { ...i, cant, pub, dej, pago, parte, sub, desc: pub - pago, pct: pctOff(pub, pago) };
    });
  };
  async function abrirHistorial(rev) {
    if (rev !== undefined) histRev = rev;
    const h = $('#hoja-hist', v), c = $('#hhist', v);
    const pintar = async () => {
      c.innerHTML = `<div class="hoja-cab hc-cab"><div class="hc-t"><span class="cat-e">📜</span>Historial de entregas</div>
          <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
        <div class="hoja-cuerpo"><div class="empty">Cargando…</div></div>`;
      $('[data-hoja-cerrar]', c).onclick = () => Hoja.cerrar(h);
      const hoy = diaMX();
      const clave = `${histPer}`;
      if (!hist || hist.clave !== clave) {
        try {
          const d = await API.rpc('revendedores_panel', { p_desde: isoMX(histPer ? masDias(hoy, -histPer) : '2025-01-01'), p_hasta: isoMX(masDias(hoy, 1)) });
          const ventas = d.revendedores.flatMap((r) => r.ventas.map((x) => ({ ...x, revendedor: r.nombre })));
          ventas.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
          hist = { clave, ventas, revs: d.revendedores.filter((r) => r.compras > 0).map((r) => r.nombre) };
        } catch (e) {
          $('.hoja-cuerpo', c).innerHTML = `<div class="alert alert-err cs-reint"><span>${esc(e.message)}</span><button type="button" class="btn btn-sm" data-reintentar>↻ Reintentar</button></div>`;
          $('[data-reintentar]', c).onclick = () => pintar();
          return;
        }
      }
      const vs = hist.ventas.filter((x) => !histRev || x.revendedor.toUpperCase() === histRev.toUpperCase());
      const vivas = vs.filter((x) => !x.anulada);
      const L = vivas.flatMap(lineasDe);
      const pz = L.reduce((s, l) => s + +(l.piezas || l.cant), 0);
      const pub = L.reduce((s, l) => s + l.pub * l.cant, 0), pago = L.reduce((s, l) => s + l.pago * l.cant, 0);
      c.innerHTML = `<div class="hoja-cab hc-cab"><div class="hc-t"><span class="cat-e">📜</span>Historial de entregas</div>
          <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
        <div class="hoja-cuerpo rvx-hist">
          <div class="rvx-hf">
            <div class="seg seg-sm" role="group" aria-label="Periodo">${[[30, '30 días'], [90, '90 días'], [0, 'Todo']].map(([d, l]) => `<button type="button" class="${histPer === d ? 'on' : ''}" data-per="${d}">${l}</button>`).join('')}</div>
            <div class="rvx-hrev">${[''].concat(hist.revs).map((n) => `<button type="button" class="chip ${histRev.toUpperCase() === n.toUpperCase() ? 'on' : ''}" data-hr="${esc(n)}">${n ? esc(n) : 'Todos'}</button>`).join('')}</div>
          </div>
          <div class="rvx-hk">
            <div><span>Piezas</span><b>${pz}</b></div>
            <div><span>Valor al público</span><b>${money0(pub)}</b></div>
            <div><span>Se cobró</span><b>${money0(pago)}</b></div>
            <div class="k-m"><span>Descuento total</span><b>${money0(pub - pago)}</b><small>${pctOff(pub, pago)}%</small></div>
          </div>
          <div class="rvx-hcols" aria-hidden="true"><span>Público</span><span>Se le dejó</span><span>Desc. extra</span><span>Pagó c/u</span></div>
          ${vs.length ? vs.map((x) => { const ls = lineasDe(x); return `<article class="rvx-hv ${x.anulada ? 'anulada' : ''}">
            <header><span class="rvx-ini">${esc(x.revendedor.trim().slice(0, 1).toUpperCase())}</span>
              <span><b>${esc(x.revendedor)}</b><small>${fecha(x.fecha)} · ${folio(x.id)} · entregó ${esc(x.admin || '—')}${x.tipo !== 'tienda' ? ` · ${x.tipo === 'paqueteria' ? '📦 ' + esc(x.municipio || '') : '🛵 local'}` : ''}</small></span>
              <span class="rvx-hv-t"><b>${money0(x.total)}</b><small>${x.anulada ? 'anulada' : x.metodo === 'efectivo' ? 'efectivo' : x.metodo === 'mixto' ? 'mixto' : x.metodo === 'credito' ? 'a crédito' : 'transferencia'}</small></span></header>
            ${ls.map((l) => `<div class="rvx-hl"><div class="rvx-hl-n"><b>${l.cant}× ${esc(l.descripcion)}</b><span class="rvx-off">−${l.pct}%</span></div>
              <div class="rvx-hl-g"><span data-l="Público"><s>${money0(l.pub)}</s></span><span data-l="Se le dejó">${money0(l.dej)}</span>
                <span data-l="Desc. extra">${l.parte > 0.004 ? `−${money0(l.parte / l.cant)}` : '—'}</span><span data-l="Pagó c/u"><b>${money0(l.pago)}</b></span></div></div>`).join('')}
            ${+x.descuento ? `<div class="rvx-hd">Descuento extra de la venta −${money0(x.descuento)}, repartido entre sus productos</div>` : ''}
          </article>`; }).join('') : '<div class="empty">Sin entregas en este periodo</div>'}
        </div>`;
      $('[data-hoja-cerrar]', c).onclick = () => Hoja.cerrar(h);
      $$('[data-per]', c).forEach((b) => b.addEventListener('click', () => { histPer = +b.dataset.per; pintar(); }));
      $$('[data-hr]', c).forEach((b) => b.addEventListener('click', () => { histRev = b.dataset.hr; pintar(); }));
    };
    if (!Hoja.abierta(h)) Hoja.abrir(h);
    pintar();
  }

  /* ---------- pestaña «Revendedores»: tarjetas; al tocar una se abre su historial ---------- */
  const cargarPanel = async (rg) => {
    const box = $('#rpanel', v);
    const d = await API.rpc('revendedores_panel', { p_desde: rg.desde, p_hasta: rg.hasta });
    const panel = d.revendedores;
    const activos = panel.filter((r) => r.compras > 0);
    const tot = activos.reduce((s, r) => s + +r.total, 0), pz = activos.reduce((s, r) => s + +r.piezas, 0), ah = activos.reduce((s, r) => s + +r.ahorro, 0);
    const maxT = Math.max(1, ...panel.map((r) => +r.total));
    box.innerHTML = `<div class="rvx-kpis rvx-kpis-p">
        <div class="rvx-k k-v"><span>Vendido</span><b>${money0(tot)}</b><small>${esc(rg.etiqueta || '')}</small></div>
        <div class="rvx-k k-c"><span>Piezas</span><b>${pz}</b><small>${activos.length} de ${panel.length} compraron</small></div>
        <div class="rvx-k k-m"><span>Descuento dado</span><b>${money0(ah)}</b><small>vs. precio al público</small></div></div>
      ${panel.length ? `<div class="rev-cards rvx-cards">${panel.map((r, i) => `<button type="button" class="rev-card ${r.compras ? '' : 'sin'}" data-i="${i}">
        <span class="rev-ini">${esc(r.nombre.trim().slice(0, 1).toUpperCase())}</span>
        <span class="rev-info"><b>${esc(r.nombre)}</b><small>${r.compras ? `${r.compras} entrega${r.compras === 1 ? '' : 's'} · ${r.piezas} pz` : 'sin compras en el periodo'}${r.ultima ? ` · última ${fecha(r.ultima)}` : ''}</small>
          ${+r.por_verificar ? `<small style="color:var(--warn)">${money0(r.por_verificar)} por verificar</small>` : ''}
          <span class="rvx-bar"><i style="width:${(+r.total / maxT) * 100}%"></i></span></span>
        <span class="rev-tot"><b>${money0(r.total)}</b>${+r.ahorro ? `<small>ahorró ${money0(r.ahorro)}</small>` : ''}</span></button>`).join('')}</div>`
        : '<div class="empty">Todavía no hay revendedores. Se agregan solos al registrar su primera venta.</div>'}`;
    $$('.rev-card', box).forEach((b) => b.addEventListener('click', () => { FX.tap(); abrirHistorial(panel[+b.dataset.i].nombre); }));
  };
  const leerRango = bindRango($('[data-panel="rev:panel"]', v), (rg) => cargarPanel(rg).catch((e) => toast(e.message, true)));
  bindTabs(v, 'rev', { alCambiar: (k) => { if (k === 'panel') cargarPanel(leerRango()).catch((e) => toast(e.message, true)); } });

  /* ---------- entrega y pago ---------- */
  const ponMetodo = (m) => { metodo = m; $$('#rmet .chip', v).forEach((x) => x.classList.toggle('on', x.dataset.m === m)); $('#ref-w', v).hidden = m !== 'mixto'; $('#rplazo-w', v).hidden = m !== 'credito'; };
  $$('#rplazo .chip', v).forEach((b) => b.addEventListener('click', () => { plazo = +b.dataset.d; $('#rdias', v).value = ''; $$('#rplazo .chip', v).forEach((x) => x.classList.toggle('on', x === b)); pintarTotales(); }));
  $('#rdias', v).addEventListener('input', (e) => { const d = Math.round(+e.target.value); if (d >= 1) { plazo = d; $$('#rplazo .chip', v).forEach((x) => x.classList.toggle('on', +x.dataset.d === d)); pintarTotales(); } });
  $$('#rtipo .chip', v).forEach((b) => b.addEventListener('click', () => {
    tipo = b.dataset.t; $$('#rtipo .chip', v).forEach((x) => x.classList.toggle('on', x === b));
    $('#rmun-w', v).hidden = tipo !== 'paqueteria';
    if (tipo === 'paqueteria' && !['transferencia', 'credito'].includes(metodo)) ponMetodo('transferencia');
    pintarTotales();
  }));
  $('#rmun', v).addEventListener('change', (e) => { munId = +e.target.value || null; pintarTotales(); });
  $$('#rmet .chip', v).forEach((b) => b.addEventListener('click', () => {
    if (tipo === 'paqueteria' && !['transferencia', 'credito'].includes(b.dataset.m)) { toast('Las ventas por paquetería se pagan por transferencia (o a crédito)', true); return; }
    ponMetodo(b.dataset.m); if (metodo === 'mixto') $('#ref', v).focus(); pintarTotales();
  }));
  $('#ref', v).addEventListener('input', (e) => { efMix = e.target.value; pintarTotales(); });

  /* ---------- alta y edición de revendedores (Luis, 17 dic: botón en el mismo panel; teléfono obligatorio y único) ---------- */
  if (!document.getElementById('rv-alta-css')) {
    const st = document.createElement('style'); st.id = 'rv-alta-css';
    st.textContent = `.rv-rep { display: flex; gap: 12px; align-items: center; justify-content: space-between; margin: 0 0 14px; }
      .rv-form { display: grid; gap: 10px; } .rv-bts { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px; }
      .rv-lh { margin: 22px 0 8px; font-size: 15px; } .rv-busca { width: 100%; margin-bottom: 8px; }
      .rv-lista { display: grid; gap: 6px; } .rv-it { display: grid; gap: 2px; text-align: left; padding: 10px 12px; border-radius: 12px;
        border: 1px solid var(--border); background: var(--surface-2); color: inherit; font: inherit; cursor: pointer; }
      .rv-it.on { border-color: var(--accent, var(--ok)); } .rv-it small { color: var(--muted); } .rv-rep-b { color: var(--warn); font-size: 12.5px; }`;
    document.head.appendChild(st);
  }
  let lista = [];
  const pintarRepetidos = () => {
    const rep = lista.filter((r) => r.repetido);
    $('#rv-rep', v).innerHTML = rep.length ? `<div class="alert alert-warn rv-rep"><span>⚠️ <b>${rep.length} revendedores tienen el mismo teléfono</b>: ${esc(rep.map((r) => r.nombre).join(', '))}. Ponle a cada uno su número o da de baja el repetido.</span>
      <button type="button" class="btn btn-sm" data-rv-corregir>Corregir</button></div>` : '';
    $('[data-rv-corregir]', v)?.addEventListener('click', () => abrirAlta(rep[0]?.id));
  };
  const cargarLista = async () => { lista = await API.rpc('revendedores_lista'); pintarRepetidos(); return lista; };
  async function abrirAlta(editId = null) {
    const h = $('#hoja-alta', v), c = $('#halta', v);
    try { await cargarLista(); } catch (e) { toast(e.message, true); return; }
    let sel = editId ? lista.find((r) => r.id === editId) || null : null, filtro = '';
    const pintarItems = () => {
      const f = filtro.trim().toUpperCase(), dig = filtro.replace(/\D/g, '');
      const vis = lista.filter((r) => !f || r.nombre.toUpperCase().includes(f) || (dig && (r.telefono || '').includes(dig)));
      $('#rv-items', c).innerHTML = vis.map((r) => `<button type="button" class="rv-it ${sel?.id === r.id ? 'on' : ''}" data-rv-id="${r.id}"><b>${esc(r.nombre)}</b>
          <small>${esc(r.telefono || 'sin teléfono')}${r.ciudad ? ' · ' + esc(r.ciudad) : ''} · ${r.compras} compra${r.compras === 1 ? '' : 's'}</small>
          ${r.repetido ? '<span class="rv-rep-b">⚠️ teléfono repetido</span>' : ''}</button>`).join('') || '<div class="empty">Sin resultados</div>';
      $$('[data-rv-id]', c).forEach((b) => b.addEventListener('click', () => { sel = lista.find((r) => r.id === +b.dataset.rvId) || null; pintar(); $('#rv-tel', c)?.focus(); }));
    };
    const refrescar = async () => {
      await cargarLista();
      datos = await API.rpc('revendedores_datos'); pintarRevendedores();
      if (!$('[data-panel="rev:panel"]', v).hidden) cargarPanel(leerRango()).catch(() => {});
    };
    const pintar = () => {
      c.innerHTML = `<div class="hoja-cab hc-cab"><div class="hc-t"><span class="cat-e">${sel ? '✏️' : '➕'}</span>${sel ? 'Editar revendedor' : 'Agregar revendedor'}</div>
          <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
        <div class="hoja-cuerpo">
          <form class="rv-form" id="rv-form" novalidate>
            <label class="field"><span>Nombre</span><input id="rv-nom" maxlength="80" autocomplete="off" value="${esc(sel?.nombre || '')}" ${sel ? 'disabled' : ''} placeholder="Nombre o negocio"></label>
            ${sel ? '<div class="small muted">El nombre no se cambia: con él se encuentran sus compras.</div>' : ''}
            <label class="field"><span>Teléfono (10 dígitos)</span><input id="rv-tel" inputmode="tel" maxlength="20" autocomplete="off" value="${esc(sel?.telefono || '')}"></label>
            <label class="field"><span>Ciudad o municipio</span><input id="rv-ciu" maxlength="80" value="${esc(sel?.ciudad || '')}"></label>
            <label class="field"><span>¿Quién lo recomendó o cómo llegó?</span><input id="rv-ref" maxlength="80" value="${esc(sel?.referido || '')}"></label>
            <label class="field"><span>Nota</span><input id="rv-nota" maxlength="300" value="${esc(sel?.nota || '')}" placeholder="Por ejemplo: cafetería en el centro"></label>
            <div class="small muted">Se le aplican las reglas de revendedor: mínimo 125 g de café o 5 accesorios por compra y precio fijo. Si ese teléfono ya compró como cliente normal, lo firma el otro administrador.</div>
            ${sel ? `<div class="small muted">Alta${sel.alta_por ? ' por ' + esc(sel.alta_por) : ''}: ${fecha(sel.creado)}${sel.editado ? ` · último cambio${sel.editado_por ? ' de ' + esc(sel.editado_por) : ''}: ${fecha(sel.editado)}` : ''}</div>` : ''}
            ${sel && sel.repetido ? `<div class="alert alert-warn small">⚠️ Este teléfono también lo tiene ${esc(lista.filter((x) => x.id !== sel.id && x.repetido && String(x.telefono || '').replace(/\D/g, '').slice(-10) === String(sel.telefono || '').replace(/\D/g, '').slice(-10)).map((x) => x.nombre).join(', ') || 'otro revendedor')}. Para guardar, ponle a uno su teléfono correcto o da de baja el que está repetido.</div>` : ''}
            <div id="rv-msg" class="alert" hidden></div>
            <div class="rv-bts"><button type="submit" class="btn btn-primary">${sel ? 'Guardar cambios' : 'Dar de alta'}</button>
              ${sel ? '<button type="button" class="btn" data-rv-nuevo>➕ Uno nuevo</button><button type="button" class="btn btn-danger" data-rv-baja>Dar de baja</button>' : ''}</div>
          </form>
          <h3 class="rv-lh">Revendedores (${lista.length}) · toca uno para editarlo</h3>
          <input class="rv-busca" id="rv-busca" placeholder="Buscar por nombre o teléfono" autocomplete="off" value="${esc(filtro)}">
          <div class="rv-lista" id="rv-items"></div>
        </div>`;
      $('[data-hoja-cerrar]', c).onclick = () => Hoja.cerrar(h);
      $('#rv-busca', c).addEventListener('input', (e) => { filtro = e.target.value; pintarItems(); });
      $('[data-rv-nuevo]', c)?.addEventListener('click', () => { sel = null; pintar(); $('#rv-nom', c).focus(); });
      $('[data-rv-baja]', c)?.addEventListener('click', async (e) => {
        const motivo = prompt(`¿Por qué se da de baja a ${sel.nombre}? (por ejemplo: «estaba repetido»)`);
        if (motivo === null) return;
        e.target.disabled = true;
        try { await API.rpc('revendedor_baja', { p_id: sel.id, p_motivo: motivo }); toast(`${sel.nombre} quedó dado de baja`); sel = null; await refrescar(); pintar(); }
        catch (err) { toast(err.message, true); e.target.disabled = false; }
      });
      $('#rv-form', c).addEventListener('submit', async (e) => {
        e.preventDefault();
        const bt = $('button[type=submit]', c); bt.disabled = true;
        const msg = $('#rv-msg', c); msg.hidden = true;
        try {
          const r = await API.rpc('revendedor_guardar', { p_id: sel?.id ?? null, p_nombre: $('#rv-nom', c).value, p_telefono: $('#rv-tel', c).value,
            p_ciudad: $('#rv-ciu', c).value, p_referido: $('#rv-ref', c).value, p_nota: $('#rv-nota', c).value });
          if (r.pendiente) toast(r.mensaje || 'Queda esperando la firma del otro administrador');
          else toast(sel ? `Listo: se actualizó ${sel.nombre}` : `Listo: ${r.revendedor} ya es revendedor`);
          const id = sel?.id ?? r.revendedor_id;
          await refrescar();
          sel = r.pendiente ? sel : (lista.find((x) => x.id === id) || null);
          pintar();
          const m2 = $('#rv-msg', c);
          if (m2) { m2.className = r.pendiente ? 'alert alert-warn' : 'alert alert-ok'; m2.textContent = r.pendiente ? '🔑 ' + (r.mensaje || 'Queda esperando la firma del otro administrador') : '✅ Cambios guardados'; m2.hidden = false; }
        } catch (err) {
          // el aviso flotante queda detrás de la hoja: el error se muestra aquí mismo (Vicente, 17 dic)
          msg.className = 'alert alert-err'; msg.textContent = '❌ No se guardó: ' + err.message; msg.hidden = false;
          msg.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          toast(err.message, true); bt.disabled = false;
        }
      });
      pintarItems();
    };
    pintar();
    if (!Hoja.abierta(h)) Hoja.abrir(h);
  }
  $('#rv-alta', v).addEventListener('click', () => abrirAlta());
  cargarLista().catch(() => {});

  Deudores.recordatorio($('#rev-rec', v));
  pintarAdmins(); pintarRevendedores(); pintarCats(); pintarResumen();
  pintarCreditos();
};
