// Revendedores (solo administradores): ventas de mayoreo con precio especial y SIN comisión.
// Precio mínimo = costo de adquisición + $200. A mano se puede cobrar más, nunca menos; el % de descuento tampoco baja de ese mínimo.
// La venta la hace un administrador con su inventario; lo que le falte sale del almacén. El "cliente" es el revendedor.
VIEWS['revendedores'] = async (v) => {
  let datos = await API.rpc('revendedores_datos');
  const municipios = await API.rpc('municipios_lista').catch(() => []);
  municipios.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  let admId = (datos.admins.find((a) => a.id === ME.id) || datos.admins.find((a) => +a.piezas > 0) || datos.admins[0])?.id;
  let cart = {};    // opcion_id -> cantidad
  let precios = {}; // opcion_id -> precio corregido a mano
  let descPct = '';
  let tipo = 'tienda', metodo = 'efectivo', munId = null, efMix = '', plazo = 15;

  const adm = () => datos.admins.find((a) => a.id === admId);
  const invDe = (presId) => +(adm()?.inventario.find((i) => i.presentacion_id === presId)?.piezas || 0);
  const opDe = (id) => datos.catalogo.find((o) => o.opcion_id === +id);
  const usadas = (presId) => Object.entries(cart).reduce((s, [id, c]) => { const o = opDe(id); return s + (o.presentacion_id === presId ? c * o.piezas : 0); }, 0);
  const minDe = (id) => +opDe(id).precio_revendedor; // costo + $200
  const manual = (id) => precios[id] !== undefined && precios[id] !== '';
  const pu = (id) => (manual(id) ? Math.max(minDe(id), +precios[id] || 0) : minDe(id));
  const productos = () => Object.entries(cart).reduce((s, [id, c]) => s + c * pu(id), 0);
  const pct = () => Math.min(100, Math.max(0, +descPct || 0));
  // el descuento de cada producto llega como mucho a su mínimo (si ya está en el mínimo, no aplica)
  const descDe = (id) => { const sub = cart[id] * pu(id); return Math.min(Math.round(sub * pct()) / 100, Math.max(0, sub - cart[id] * minDe(id))); };
  const descuento = () => Math.round(Object.keys(cart).reduce((s, id) => s + descDe(id), 0) * 100) / 100;
  const descTopado = () => pct() > 0 && Object.keys(cart).some((id) => descDe(id) < Math.round(cart[id] * pu(id) * pct()) / 100 - 0.005);
  const ahorro = () => Object.entries(cart).reduce((s, [id, c]) => s + c * (+opDe(id).precio - pu(id)), 0) + descuento();
  const mun = () => municipios.find((m) => m.id === munId);
  const envio = () => (tipo === 'paqueteria' ? +(datos.envio_paqueteria ?? 100) : tipo === 'local' ? +datos.envio_local : 0); // lo que paga el cliente
  const costoPaq = () => (tipo === 'paqueteria' ? +(mun()?.precio || 0) : 0); // lo que se le paga a la paquetería
  const total = () => productos() - descuento() + envio();
  const costoVenta = () => Object.entries(cart).reduce((s, [id, c]) => s + c * +opDe(id).costo, 0);

  v.innerHTML = `<div class="page-head"><div><span class="eyebrow">Solo administradores</span><h1>Revendedores</h1>
      <div class="muted small">Precio mínimo = costo + $200 · puedes cobrar más, nunca menos · sin comisión</div></div></div>
    <div id="rev-rec"></div>
    <div class="card" id="rev-cred" hidden></div>
    ${tabsHTML('rev', [['vender', 'Vender'], ['panel', 'Revendedores']], 'vender')}
    <div data-panel="rev:vender"><div class="rev-grid">
      <div class="rev-main">
        <div class="card"><div class="rev-paso"><b>1</b> ¿Qué administrador vende?</div><div class="pick-row" id="radm"></div>
          <div class="small muted" style="margin-top:8px">Sale de su inventario; si no trae suficiente, lo que falte sale del almacén.</div></div>
        <div class="card"><div class="rev-paso"><b>2</b> Revendedor</div>
          <div class="rev-2col">
            <label class="field"><span>Nombre del revendedor</span><input id="rnom" list="rlist" autocomplete="off" maxlength="80" placeholder="Ej. Juan Pérez">
              <datalist id="rlist"></datalist></label>
            <label class="field"><span>Teléfono <i class="muted">(opcional)</i></span><input id="rtel" inputmode="tel" maxlength="20"></label>
          </div></div>
        <div class="card"><div class="rev-paso"><b>3</b> Productos <span class="muted small">· toca + para agregar · el precio se puede subir</span></div><div id="rprod"></div></div>
        <div class="card"><div class="rev-paso"><b>4</b> Entrega</div>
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
        <h2 style="margin:0 0 10px">Resumen</h2>
        <div id="rlin"></div>
        <div class="rev-blk"><div class="rev-blk-h">🏷️ Descuento</div>
          <div class="rev-desc"><div class="chips" id="rdchips">${[0, 5, 10, 15, 20].map((p) => `<button type="button" class="chip ${p === 0 ? 'on' : ''}" data-d="${p}">${p ? p + '%' : 'Sin'}</button>`).join('')}</div>
            <label class="rev-pct"><input id="rdesc" type="number" min="0" max="100" step="any" inputmode="decimal" placeholder="0"><span>%</span></label></div></div>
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
        <button type="button" class="btn btn-primary btn-block btn-lg" id="rcobrar" disabled>Registrar venta</button>
      </div></aside>
    </div></div>
    <div data-panel="rev:panel" hidden>
      <div class="ana-head"><div><h1 style="font-size:20px">Panel de revendedores</h1><div class="muted small">Lo que compró cada revendedor en el periodo</div></div><div class="tools">${rangoHTML('mes')}</div></div>
      <div id="rpanel"></div>
    </div>`;

  const pintarAdmins = () => {
    $('#radm', v).innerHTML = datos.admins.map((a) => `<button type="button" class="pick ${a.id === admId ? 'on' : ''}" data-a="${a.id}">
      <span class="mini-ava">${avatar(a)}</span>${esc(a.nombre)}<small>${+a.piezas ? `${a.piezas} pz en inventario` : 'vende del almacén'}</small></button>`).join('');
    $$('#radm .pick', v).forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.a === admId) return;
      admId = b.dataset.a; cart = {}; precios = {}; FX.tap(); pintarAdmins(); pintarProductos(); pintarResumen();
    }));
  };

  const pintarRevendedores = () => {
    $('#rlist', v).innerHTML = datos.revendedores.map((r) => `<option value="${esc(r.nombre)}">`).join('');
  };

  const ORDEN_CAT = ['cafe', 'premium', 'capsula', 'capsula_vps', 'filtro', 'alimentos', 'otro'];
  let catSel = 'todos';
  const pintarProductos = () => {
    const box = $('#rprod', v);
    if (!adm()) { box.innerHTML = '<div class="empty">No hay administradores activos</div>'; return; }
    // existencias por presentación: lo que trae el administrador + lo que hay en almacén
    const disp = (pid) => invDe(pid) + +(datos.catalogo.find((o) => o.presentacion_id === pid)?.almacen || 0);
    const cats = ORDEN_CAT.filter((c) => datos.catalogo.some((o) => o.categoria === c))
      .concat([...new Set(datos.catalogo.map((o) => o.categoria))].filter((c) => !ORDEN_CAT.includes(c)));
    if (catSel !== 'todos' && !cats.includes(catSel)) catSel = 'todos';
    const enCarrito = (c) => Object.entries(cart).reduce((s, [id, n]) => s + (opDe(id).categoria === c ? n : 0), 0);
    const nomOp = (o) => (o.presentacion === 'Pieza' ? (o.piezas > 1 ? o.opcion : '1 pieza') : o.piezas > 1 ? o.opcion : o.presentacion);
    const cuadro = (o) => {
      const id = o.opcion_id, pid = o.presentacion_id, c = cart[id] || 0, quedan = disp(pid) - usadas(pid);
      const trae = invDe(pid), alm = +o.almacen || 0, sin = disp(pid) <= 0, min = minDe(id);
      const val = manual(id) ? precios[id] : min;
      const nom = nomOp(o);
      return `<div class="rvt ${sin ? 'agotado' : ''} ${c ? 'on' : ''}" data-rvt="${id}">
        ${c ? `<span class="rvt-n">${c}</span>` : ''}
        <span class="rvt-g ${nom.length > 7 ? 'rvt-g-l' : ''}">${esc(nom)}</span>
        ${+o.precio > min ? `<span class="rvt-pub">público <s>${money0(o.precio)}</s></span>` : '<span class="rvt-pub">&nbsp;</span>'}
        <label class="rvt-pu ${manual(id) && +precios[id] < min ? 'bajo' : ''}"><span>$</span><input type="number" min="${min}" step="any" inputmode="decimal" data-pu="${id}" value="${esc(val)}" aria-label="Precio por pieza de ${esc(o.descripcion)} ${esc(nom)}"></label>
        <span class="rvt-min">mínimo ${money0(min)}${manual(id) && pu(id) > min ? ` · <button type="button" class="link" data-reset="${id}">volver</button>` : ''}</span>
        <span class="rvt-q"><button type="button" class="icon-btn" data-menos="${id}" ${c ? '' : 'disabled'} aria-label="Quitar ${esc(nom)}">−</button><b>${c}</b>
          <button type="button" class="icon-btn" data-mas="${id}" ${quedan >= o.piezas ? '' : 'disabled'} aria-label="Agregar ${esc(nom)}">+</button></span>
        <span class="rvt-s">${sin ? 'Sin existencias' : [trae ? `${esc(adm().nombre)} trae ${trae}` : '', alm ? `almacén ${alm}` : ''].filter(Boolean).join(' · ')}</span>
      </div>`;
    };
    const seccion = (cat) => {
      const ops = datos.catalogo.filter((o) => o.categoria === cat);
      const skus = [...new Set(ops.map((o) => o.sku))];
      // primero los productos con existencias
      skus.sort((a, b) => (ops.some((o) => o.sku === b && disp(o.presentacion_id) > 0) ? 1 : 0) - (ops.some((o) => o.sku === a && disp(o.presentacion_id) > 0) ? 1 : 0));
      return `<section class="rev-cat"><h3>${CAT_ICO[cat] || '📦'} ${esc(CAT[cat] || cat)} <span class="muted small">${skus.length} ${skus.length === 1 ? 'producto' : 'productos'}</span></h3>
        <div class="rvp-list">${skus.map((sku) => {
          const mios = ops.filter((o) => o.sku === sku);
          const hay = mios.some((o) => disp(o.presentacion_id) > 0);
          return `<div class="pk-prod rvp stk-${cat} ${hay ? '' : 'agotado'}"><div class="pk-prod-h"><span class="pk-ico">${CAT_ICO[cat] || '📦'}</span><b>${esc(sku)}</b>${mios[0].producto && mios[0].producto !== sku ? `<span class="muted small">${esc(mios[0].producto)}</span>` : ''}</div>
            <div class="rvt-row">${mios.map(cuadro).join('')}</div></div>`;
        }).join('')}</div></section>`;
    };
    box.innerHTML = `<div class="chips rev-cats">${[['todos', 'Todos']].concat(cats.map((c) => [c, `${CAT_ICO[c] || '📦'} ${CAT[c] || c}`])).map(([k, l]) => {
        const n = k === 'todos' ? Object.values(cart).reduce((s, x) => s + x, 0) : enCarrito(k);
        return `<button type="button" class="chip ${catSel === k ? 'on' : ''}" data-cat="${k}">${l}${n ? ` <span class="badge b-brand">${n}</span>` : ''}</button>`; }).join('')}</div>
      ${(catSel === 'todos' ? cats : [catSel]).map(seccion).join('')}`;
    $$('[data-cat]', box).forEach((b) => b.addEventListener('click', () => { catSel = b.dataset.cat; FX.tap(); pintarProductos(); }));
    $$('[data-mas]', box).forEach((b) => b.addEventListener('click', () => { const id = b.dataset.mas; cart[id] = (cart[id] || 0) + 1; FX.add(); pintarProductos(); pintarResumen(); }));
    $$('[data-menos]', box).forEach((b) => b.addEventListener('click', () => { const id = b.dataset.menos; cart[id] = Math.max(0, (cart[id] || 0) - 1); if (!cart[id]) delete cart[id]; FX.quitar(); pintarProductos(); pintarResumen(); }));
    // precio a mano: se puede subir; si queda abajo del mínimo se marca y al salir del campo regresa al mínimo
    $$('[data-pu]', box).forEach((inp) => {
      inp.addEventListener('input', () => {
        const id = inp.dataset.pu;
        precios[id] = inp.value;
        if (inp.value !== '' && +inp.value === minDe(id)) delete precios[id];
        inp.parentElement.classList.toggle('bajo', inp.value !== '' && +inp.value < minDe(id));
        pintarResumen();
      });
      inp.addEventListener('change', () => {
        const id = inp.dataset.pu;
        if (inp.value === '' || +inp.value < minDe(id)) {
          if (inp.value !== '' && +inp.value < minDe(id)) toast(`${opDe(id).descripcion}${opDe(id).piezas > 1 ? ' · ' + opDe(id).opcion : ''}: no se puede vender a menos de ${money0(minDe(id))} (costo + $200)`, true);
          delete precios[id];
        }
        pintarProductos(); pintarResumen();
      });
    });
    $$('[data-reset]', box).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); delete precios[b.dataset.reset]; FX.tap(); pintarProductos(); pintarResumen(); }));
  };

  // Resumen: líneas con precio editable; los totales se repintan solos sin perder el foco del campo
  const pintarTotales = () => {
    const ef = metodo === 'efectivo' ? total() : metodo === 'mixto' ? Math.min(total(), Math.max(0, +efMix || 0)) : 0;
    const vence = new Date(Date.now() + plazo * 864e5).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
    $('#rtot', v).innerHTML = `
      <div class="bq-r"><span>Productos</span><b>${money0(productos())}</b></div>
      ${descuento() ? `<div class="bq-r" style="color:var(--ok)"><span>Descuento ${pct()}%</span><b>−${money0(descuento())}</b></div>` : ''}
      ${descTopado() ? `<div class="small" style="color:var(--warn);margin:-2px 0 6px">${descuento() ? 'El descuento solo se aplica hasta el mínimo de cada producto (costo + $200).' : 'No aplica: los productos ya están en su mínimo (costo + $200).'}</div>` : ''}
      ${envio() ? `<div class="bq-r"><span>Envío ${tipo === 'paqueteria' ? `· ${esc(mun()?.nombre || '')}` : 'local'}</span><b>${money0(envio())}</b></div>` : ''}
      <div class="bq-r fin"><span>Total</span><b>${money0(total())}</b></div>
      ${ahorro() > 0 ? `<div class="rev-ahorro">El revendedor ahorra ${money0(ahorro())} vs. precio al público</div>` : ''}
      ${Object.keys(cart).length ? `<div class="small muted" style="margin-top:6px">Ganancia: <b style="color:${total() - (tipo === 'paqueteria' ? costoPaq() : envio()) - costoVenta() >= 0 ? 'var(--ok)' : 'var(--err)'}">${money0(total() - (tipo === 'paqueteria' ? costoPaq() : envio()) - costoVenta())}</b> sobre un costo de ${money0(costoVenta())}</div>` : ''}
      `;
    $('#rnotas', v).textContent = `Sin comisión · sale del inventario de ${adm()?.nombre || '—'} (lo que falte, del almacén)${metodo === 'credito' && total() ? ` · 🤝 a crédito: paga ${money0(total())} en ${plazo} días (vence ${vence}); te lo recuerdo a ti` : metodo !== 'efectivo' && total() ? ` · ${money0(total() - ef)} por transferencia, queda por verificar` : ''}`;
    $('#rcobrar', v).disabled = !Object.keys(cart).length;
    Object.keys(cart).forEach((id) => { const el = $(`[data-sub="${id}"]`, v); if (el) el.textContent = money0(cart[id] * pu(id)); });
  };
  const pintarResumen = () => {
    const lineas = Object.entries(cart).map(([id, c]) => ({ id, o: opDe(id), c }));
    $('#rlin', v).innerHTML = lineas.length ? lineas.map(({ id, o, c }) => `<div class="rev-lin"><div class="rev-lin-h"><span>${c}× ${esc(o.descripcion)}${o.piezas > 1 ? ' · ' + esc(o.opcion) : ''}</span><b data-sub="${id}">${money0(c * pu(id))}</b></div>
        <div class="small muted">${money0(pu(id))} c/u${pu(id) > minDe(id) ? ` · mínimo ${money0(minDe(id))}` : ' · precio mínimo'}</div></div>`).join('')
      : '<div class="muted small" style="margin-bottom:10px">Agrega productos</div>';
    pintarTotales();
  };

  async function cobrar(btn) {
    const nombre = $('#rnom', v).value.trim();
    if (!nombre) { toast('Escribe el nombre del revendedor', true); $('#rnom', v).focus(); return; }
    if (tipo === 'paqueteria' && !munId) { toast('Elige el municipio de destino', true); return; }
    if (metodo === 'mixto' && !(+efMix > 0 && +efMix < total())) { toast(`Escribe cuánto paga en efectivo (menos de ${money0(total())})`, true); $('#ref', v).focus(); return; }
    if (metodo === 'credito' && !(plazo >= 1 && plazo <= 365)) { toast('Elige en cuántos días paga (1 a 365)', true); return; }
    await run(btn, async () => {
      const items = Object.entries(cart).map(([id, c]) => ({ opcion_id: +id, cantidad: c, ...(pu(id) > minDe(id) ? { precio: pu(id) } : {}) }));
      const r = metodo === 'credito' ? await API.rpc('registrar_venta_revendedor_credito', {
        p_admin: admId, p_revendedor: nombre, p_items: items, p_dias: plazo,
        p_tipo: tipo, p_municipio: tipo === 'paqueteria' ? munId : null, p_telefono: $('#rtel', v).value.trim() || null,
        p_nota: $('#rnota', v).value.trim() || null, p_descuento: pct(),
      }) : await API.rpc('registrar_venta_revendedor', {
        p_admin: admId, p_revendedor: nombre, p_metodo: metodo,
        p_items: Object.entries(cart).map(([id, c]) => ({ opcion_id: +id, cantidad: c, ...(pu(id) > minDe(id) ? { precio: pu(id) } : {}) })),
        p_tipo: tipo, p_municipio: tipo === 'paqueteria' ? munId : null, p_telefono: $('#rtel', v).value.trim() || null,
        p_efectivo: metodo === 'mixto' ? +efMix || 0 : null, p_nota: $('#rnota', v).value.trim() || null, p_descuento: pct(),
      });
      FX.caja(); FX.frase();
      toast(r.credito ? `Venta ${folio(r.venta_id)} a ${r.revendedor} a crédito · ${money0(r.total)} · paga en ${r.dias} días` : `Venta ${folio(r.venta_id)} a ${r.revendedor} · ${money0(r.total)}${+r.por_verificar ? ` · ${money0(r.por_verificar)} por verificar en Ventas` : ''}`);
      Deudores.recordatorio($('#rev-rec', v));
      pintarCreditos();
      cart = {}; precios = {}; descPct = ''; $('#rdesc', v).value = ''; $$('#rdchips .chip', v).forEach((x) => x.classList.toggle('on', x.dataset.d === '0'));
      $('#rnom', v).value = ''; $('#rtel', v).value = ''; $('#rnota', v).value = '';
      datos = await API.rpc('revendedores_datos');
      pintarAdmins(); pintarRevendedores(); pintarProductos(); pintarResumen();
    });
  }
  $('#rcobrar', v).addEventListener('click', (e) => cobrar(e.currentTarget));

  // Créditos activos de revendedores: cuándo se le entregó, cuántos días tiene, cuántos le quedan y cuándo vence
  async function pintarCreditos() {
    const box = $('#rev-cred', v);
    if (!box) return;
    const hoy = diaMX();
    const [cr, vs] = await Promise.all([
      API.rpc('creditos_con_plazo').catch(() => []),
      API.rpc('ventas_de', { p_desde: isoMX(masDias(hoy, -400)), p_hasta: isoMX(masDias(hoy, 1)), p_vendedor: null, p_pendientes: false }).catch(() => []),
    ]);
    if (!cr.length) { box.hidden = true; return; }
    const vta = {}; vs.forEach((x) => { vta[x.id] = x; });
    const dia = (d) => new Date(d + 'T12:00:00Z');
    const fDia = (d) => dia(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const entre = (a, b) => Math.round((dia(b) - dia(a)) / 864e5);
    const quedan = (d) => d < 0 ? `<b style="color:var(--err)">venció hace ${-d} día${d === -1 ? '' : 's'}</b>`
      : d === 0 ? '<b style="color:var(--err)">vence hoy</b>'
      : `<b style="color:${d <= 3 ? 'var(--warn)' : 'inherit'}">${d} día${d === 1 ? '' : 's'}</b>`;
    const tot = cr.reduce((t, x) => t + +x.por_cobrar, 0);
    box.hidden = false;
    box.innerHTML = `<div class="card-head"><h2>💳 Créditos activos</h2><span class="small muted">${cr.length} ${cr.length === 1 ? 'crédito' : 'créditos'} · deben <b>${money0(tot)}</b></span>
        <button type="button" class="btn btn-sm" id="rev-cred-cobrar">Cobrar</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Revendedor</th><th>Entregado</th><th class="num">Plazo</th><th>Vence</th><th>Le quedan</th><th class="num">Debe</th><th>Cobra</th></tr></thead><tbody>
      ${cr.map((x) => { const ve = vta[x.venta_id], ent = ve ? diaMX(ve.fecha) : null;
        return `<tr><td><b>${esc(x.cliente)}</b><div class="small muted">${folio(x.venta_id)}${ve ? ` · total ${money0(ve.total)}` : ''}</div></td>
          <td class="small">${ent ? fDia(ent) : '—'}</td>
          <td class="num">${ent ? `${entre(ent, x.vence)} días` : '—'}</td>
          <td class="small">${fDia(x.vence)}</td>
          <td>${quedan(+x.dias)}</td>
          <td class="num"><b>${money0(x.por_cobrar)}</b></td>
          <td class="small">${esc(x.admin || '—')}</td></tr>`; }).join('')}
      </tbody></table></div>`;
    $('#rev-cred-cobrar', box).addEventListener('click', () => Deudores.abrir(() => { pintarCreditos(); Deudores.recordatorio($('#rev-rec', v)); }));
  }

  // revendedor conocido: llena su teléfono
  $('#rnom', v).addEventListener('change', () => {
    const r = datos.revendedores.find((x) => x.nombre.toUpperCase() === $('#rnom', v).value.trim().toUpperCase());
    if (r && r.telefono && !$('#rtel', v).value) $('#rtel', v).value = r.telefono;
  });
  const ponMetodo = (m) => { metodo = m; $$('#rmet .chip', v).forEach((x) => x.classList.toggle('on', x.dataset.m === m)); $('#ref-w', v).hidden = m !== 'mixto'; $('#rplazo-w', v).hidden = m !== 'credito'; };
  $$('#rplazo .chip', v).forEach((b) => b.addEventListener('click', () => { plazo = +b.dataset.d; $('#rdias', v).value = ''; $$('#rplazo .chip', v).forEach((x) => x.classList.toggle('on', x === b)); pintarTotales(); }));
  $('#rdias', v).addEventListener('input', (e) => { const d = Math.round(+e.target.value); if (d >= 1) { plazo = d; $$('#rplazo .chip', v).forEach((x) => x.classList.toggle('on', +x.dataset.d === d)); pintarTotales(); } });
  Deudores.recordatorio($('#rev-rec', v));
  pintarCreditos();
  $$('#rtipo .chip', v).forEach((b) => b.addEventListener('click', () => {
    tipo = b.dataset.t; $$('#rtipo .chip', v).forEach((x) => x.classList.toggle('on', x === b));
    $('#rmun-w', v).hidden = tipo !== 'paqueteria';
    if (tipo === 'paqueteria' && !['transferencia', 'credito'].includes(metodo)) ponMetodo('transferencia');
    pintarTotales();
  }));
  $('#rmun', v).addEventListener('change', (e) => { munId = +e.target.value || null; pintarTotales(); });
  $$('#rmet .chip', v).forEach((b) => b.addEventListener('click', () => {
    if (tipo === 'paqueteria' && !['transferencia', 'credito'].includes(b.dataset.m)) { toast('Las ventas por paquetería se pagan por transferencia (o a crédito)', true); return; }
    FX.tap(); ponMetodo(b.dataset.m); if (metodo === 'mixto') $('#ref', v).focus(); pintarTotales();
  }));
  $('#ref', v).addEventListener('input', (e) => { efMix = e.target.value; pintarTotales(); });
  $$('#rdchips .chip', v).forEach((b) => b.addEventListener('click', () => {
    descPct = b.dataset.d === '0' ? '' : b.dataset.d; $('#rdesc', v).value = descPct;
    $$('#rdchips .chip', v).forEach((x) => x.classList.toggle('on', x === b)); FX.tap(); pintarTotales();
  }));
  $('#rdesc', v).addEventListener('input', (e) => {
    descPct = e.target.value;
    $$('#rdchips .chip', v).forEach((x) => x.classList.toggle('on', x.dataset.d === String(+descPct || 0)));
    pintarTotales();
  });

  /* ---------- panel por revendedor ---------- */
  let panel = [];
  const verRevendedor = (r) => {
    modal(`<h2>${esc(r.nombre)}</h2><div class="muted">${r.telefono ? esc(r.telefono) + ' · ' : ''}${r.compras} compra${r.compras === 1 ? '' : 's'} en el periodo</div>
      <div class="kpis" style="margin:14px 0">${kpi('Compró', money0(r.total))}${kpi('Piezas', r.piezas)}${kpi('Ahorro', money0(r.ahorro), 'vs. precio normal')}</div>
      ${r.ventas.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Folio</th><th>Productos</th><th>Pago</th><th class="num">Total</th></tr></thead><tbody>
        ${r.ventas.map((x) => `<tr style="${x.anulada ? 'opacity:.5;text-decoration:line-through' : ''}"><td>${folio(x.id)}<div class="small muted">${fecha(x.fecha)} · ${esc(x.admin)}</div></td>
          <td class="small">${(x.items || []).map((i) => `${i.cantidad}× ${esc(i.descripcion)} <span class="muted">${money0(i.precio_unit)}</span>`).join('<br>')}
            ${+x.descuento ? `<div style="color:var(--ok)">Descuento −${money0(x.descuento)}</div>` : ''}
            ${x.tipo !== 'tienda' ? `<div class="muted">${x.tipo === 'paqueteria' ? '📦 ' + esc(x.municipio || '') : '🛵 Envío local'}</div>` : ''}</td>
          <td><span class="badge ${x.metodo === 'efectivo' ? 'b-ok' : 'b-info'}">${x.metodo === 'efectivo' ? 'Efectivo' : x.metodo === 'mixto' ? 'Mixto' : 'Transf.'}</span>${x.metodo !== 'efectivo' && !x.verificada && !x.anulada ? '<div class="small" style="color:var(--warn)">por verificar</div>' : ''}</td>
          <td class="num"><b>${money0(x.total)}</b></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">Sin compras en este periodo</div>'}`, true);
  };
  const cargarPanel = async (rg) => {
    const box = $('#rpanel', v);
    const d = await API.rpc('revendedores_panel', { p_desde: rg.desde, p_hasta: rg.hasta });
    panel = d.revendedores;
    const activos = panel.filter((r) => r.compras > 0);
    const tot = activos.reduce((s, r) => s + +r.total, 0), pz = activos.reduce((s, r) => s + +r.piezas, 0), ah = activos.reduce((s, r) => s + +r.ahorro, 0);
    box.innerHTML = `<div class="kpis kpis-g4">${kpi('Vendido a revendedores', money0(tot), rg.etiqueta)}${kpi('Piezas', pz)}${kpi('Revendedores que compraron', activos.length, `de ${panel.length} registrados`)}${kpi('Descuento dado', money0(ah), 'vs. precio normal')}</div>
      ${panel.length ? `<div class="rev-cards">${panel.map((r, i) => `<button type="button" class="rev-card ${r.compras ? '' : 'sin'}" data-i="${i}">
        <span class="rev-ini">${esc(r.nombre.trim().slice(0, 1).toUpperCase())}</span>
        <span class="rev-info"><b>${esc(r.nombre)}</b><small>${r.compras ? `${r.compras} compra${r.compras === 1 ? '' : 's'} · ${r.piezas} pz` : 'sin compras en el periodo'}${r.ultima ? ` · última ${fecha(r.ultima)}` : ''}</small>
          ${+r.por_verificar ? `<small style="color:var(--warn)">${money0(r.por_verificar)} por verificar</small>` : ''}</span>
        <b class="rev-tot">${money0(r.total)}</b></button>`).join('')}</div>`
        : '<div class="empty">Todavía no hay revendedores. Se agregan solos al registrar su primera venta.</div>'}`;
    $$('.rev-card', box).forEach((b) => b.addEventListener('click', () => verRevendedor(panel[+b.dataset.i])));
  };
  const leer = bindRango($('[data-panel="rev:panel"]', v), (rg) => cargarPanel(rg).catch((e) => toast(e.message, true)));
  bindTabs(v, 'rev', { alCambiar: (k) => { if (k === 'panel') cargarPanel(leer()).catch((e) => toast(e.message, true)); } });

  pintarAdmins(); pintarRevendedores(); pintarProductos(); pintarResumen();
};
