/* =====================================================================
   ALMACÉN · PRODUCIR Y ENTREGAR · INVENTARIO DE VENDEDORES
   ===================================================================== */
const EMO_CAT = CAT_ICO;
// Tipos de ajuste (D-17): la base exige «Tipo · a quién o a dónde». Regalo y Cambio por defecto tienen su botón.
const AJUSTE_TIPOS = ['Conteo físico', 'Dañado o roto', 'Regresado al proveedor', 'Otro'];
const nivel = (p) => {
  const ref = p.modo === 'piezas' ? 100 : p.gramos_por_unidad == 1000 ? 10000 : 4 * p.gramos_por_unidad;
  const pct = Math.min(100, (p.stock / ref) * 100);
  return { pct, bajo: pct < 20 };
};

VIEWS['almacen'] = async (v) => {
  const alm = await API.rpc('almacen');
  const adm = alm.es_admin;
  const costoTxt = (p) => p.modo === 'gramos' ? `${money(p.costo_unidad)} / ${esc(p.unidad_compra)}` : `${money(p.costo_unidad)} / pieza`;
  // Valor al público: con el precio más bajo por gramo/pieza (seguro) y con el más alto (vendiendo en piezas chicas)
  const pub = (p) => {
    const ps = p.presentaciones.filter((pr) => +pr.precio_pieza > 0);
    const unit = ps.flatMap((pr) => {
      const pz = (pr.opciones || []).length ? pr.opciones.map((o) => o.precio / o.piezas) : [+pr.precio_pieza];
      return pz.map((x) => p.modo === 'gramos' ? (+pr.gramos ? x / pr.gramos : 0) : x);
    }).filter((x) => x > 0);
    if (!unit.length) return { min: 0, max: 0 };
    return { min: +p.stock * Math.min(...unit), max: +p.stock * Math.max(...unit) };
  };
  const prods = alm.productos.map((p) => ({ ...p, pub: pub(p), costo: +p.valor || 0, n: nivel(p) }));
  const total = prods.reduce((s, p) => s + p.costo, 0);
  const pubMin = prods.reduce((s, p) => s + p.pub.min, 0);
  const pubMax = prods.reduce((s, p) => s + p.pub.max, 0);
  const gan = pubMin - total;
  const agotados = prods.filter((p) => +p.stock <= 0);
  const bajos = prods.filter((p) => +p.stock > 0 && p.n.bajo);
  const cats = [];
  prods.forEach((p) => { const k = p.categoria || 'otro'; let c = cats.find((x) => x.k === k); if (!c) cats.push(c = { k, items: [], costo: 0, pub: 0 }); c.items.push(p); c.costo += p.costo; c.pub += p.pub.min; });
  const maxCat = Math.max(1, ...cats.map((c) => c.pub || c.costo));
  const pctM = (c, pu) => pu > 0 ? Math.round(((pu - c) / pu) * 100) : 0;
  v.innerHTML = `
    <div class="page-head"><div><h1>Almacén</h1><div class="muted small">${prods.length} productos${bajos.length ? ` · <span style="color:var(--warn)">${bajos.length} con poco stock</span>` : ''}${agotados.length ? ` · <span style="color:var(--err)">${agotados.length} sin stock</span>` : ''}</div></div>
      <div class="tools">${adm ? '<button class="btn" data-ctl="regalo">🎁 Regalo</button><button class="btn" data-ctl="cambio">🔄 Cambio por defecto</button><button class="btn" data-ctl="conteo">📋 Conteo</button>' : ''}<a class="btn btn-primary" href="#/entregar">☕ Producir y entregar</a></div></div>
    ${adm ? '<div id="ctl-aviso"></div><div id="alm-firmas"></div><div id="ctl-malas"></div>' : ''}
    <details class="card fold"><summary><h2 style="display:inline">Movimientos del almacén</h2> <span class="muted small">entradas, producción, merma, devoluciones</span></summary>
      <div style="margin-top:12px">${rangoHTML('hoy')}</div><div id="movs"></div></details>
    ${adm ? `<div class="kpis kpis-g4 alm-kpis">
      ${kpi('Valor a costo', money0(total), 'lo que pagaste por lo que hay')}
      ${kpi('Valor al público', money0(pubMin), pubMax > pubMin + 1 ? `hasta <b>${money0(pubMax)}</b> si se vende en piezas o paquetes chicos` : 'precio de venta', { cls: 'hl' })}
      ${kpi('Ganancia esperada', money0(gan), `${pctM(total, pubMin)}% de margen${pubMax > pubMin + 1 ? ` · hasta ${money0(pubMax - total)}` : ''}`, { cls: gan >= 0 ? 'ok' : 'bad' })}
      ${kpi('Alertas', `${agotados.length + bajos.length}`, `${agotados.length} sin stock · ${bajos.length} poco stock`, { cls: agotados.length + bajos.length ? 'warn' : '' })}
    </div>
    <div class="card alm-cats"><div class="card-head"><h2>Valor por categoría</h2><span class="small muted"><i class="lg lg-c"></i> costo <i class="lg lg-p"></i> público</span></div>
      ${cats.map((c) => `<div class="ac-row stk-${c.k}"><span class="ac-n">${EMO_CAT[c.k] || '📦'} ${esc(CAT[c.k] || c.k)}</span>
        <span class="ac-bars"><i class="ac-p" style="width:${(c.pub / maxCat) * 100}%"></i><i class="ac-c" style="width:${(c.costo / maxCat) * 100}%"></i></span>
        <span class="ac-v"><b>${money0(c.pub)}</b><small>costo ${money0(c.costo)}</small></span></div>`).join('')}
    </div>` : ''}
    <div id="invv"></div>
    ${cats.map((c) => `<section class="alm-sec">
      <div class="alm-sec-h"><h2>${EMO_CAT[c.k] || '📦'} ${esc(CAT[c.k] || c.k)}</h2>${adm ? `<span class="small muted">costo <b>${money0(c.costo)}</b> · público <b>${money0(c.pub)}</b></span>` : ''}</div>
      <div class="prod-grid">${c.items.map((p) => {
      const n = p.n;
      const pz14 = p.modo === 'gramos' && p.presentaciones.some((pr) => es14(pr.gramos)) ? Math.floor(p.stock / GRAMOS_14) : 0;
      const sin = +p.stock <= 0;
      return `<div class="pcard stk-${c.k} ${sin ? 'agotado' : n.bajo ? 'bajo' : ''}">
        <div class="pcard-h"><span class="pcard-e">${EMO_CAT[p.categoria] || '📦'}</span><div><b>${esc(p.sku)}</b>${p.nombre !== p.sku ? `<div class="small muted">${esc(p.nombre)}</div>` : ''}</div>
          ${sin ? '<span class="badge b-err">Sin stock</span>' : n.bajo ? '<span class="badge b-warn">Poco</span>' : ''}</div>
        <div class="pcard-n">${cant(p.stock, p.modo)}</div>
        <div class="bar"><i style="width:${n.pct}%"></i></div>
        <div class="small muted pcard-s">${p.modo === 'gramos' && p.gramos_por_unidad != 1000 ? `${fnum(p.stock / p.gramos_por_unidad, 2)} bolsas · ` : ''}${pz14 ? `alcanza para ~${fnum(pz14)} piezas de 14 g` : p.modo === 'piezas' ? 'piezas sueltas' : ''}</div>
        ${adm && !sin ? `<div class="pcard-m">
          <div><small>Costo</small><b>${money0(p.costo)}</b></div>
          <div><small>Público</small><b>${money0(p.pub.min)}</b></div>${p.pub.max > p.pub.min + 1 ? `<div class="pm-max"><small>${p.modo === 'piezas' ? 'En paquetes chicos' : 'En piezas chicas'}</small><b>hasta ${money0(p.pub.max)}</b></div>` : ''}
          <div><small>Ganancia</small><b class="${p.pub.min - p.costo >= 0 ? 'pos' : 'neg'}">${money0(p.pub.min - p.costo)}</b><em>${pctM(p.costo, p.pub.min)}%</em></div>
        </div>` : ''}
        <div class="pcard-a"><button class="btn btn-sm btn-primary" data-ent="${p.id}">+ Entrada</button><button class="btn btn-sm" data-det="${p.id}">Detalles</button></div>
      </div>`;
    }).join('')}</div></section>`).join('')}
    ${alm.empacado.length ? `<div class="card"><div class="card-head"><h2>📦 Piezas empacadas que regresaron</h2><a class="btn btn-sm" href="#/entregar?o=empacado">Entregar a vendedor</a></div>
      <div class="chips">${alm.empacado.map((e) => `<span class="chip chip-static"><b>${e.piezas}</b> × ${esc(e.descripcion)}</span>`).join('')}</div></div>` : ''}
`;
  if (window.pintarListaAcuses) window.pintarListaAcuses(v);   // Café Seguro: entregas sin confirmar o que no coinciden

  // Lo que trae cada vendedor, sumado por producto: el peso total de todas sus presentaciones (o las piezas)
  (async () => {
    const box = $('#invv', v);
    if (!box || !alm.vendedores.length) return;
    const invs = await Promise.all(alm.vendedores.map((x) => API.rpc('inventario_de', { p_vendedor: x.id }).catch(() => [])));
    if (!document.body.contains(box)) return;
    const presG = {}; // gramos de cada presentación, del catálogo (los mismos que usa el almacén)
    alm.productos.forEach((p) => p.presentaciones.forEach((pr) => { presG[pr.id] = { g: +pr.gramos || 0, modo: p.modo, orden: p.orden, cat: p.categoria }; }));
    const filas = new Map(); // sku -> { sku, nombre, modo, cat, orden, por: { vendId: { t, det: [] } }, total }
    alm.vendedores.forEach((vd, i) => (invs[i] || []).filter((it) => +it.piezas > 0).forEach((it) => {
      const pg = presG[it.presentacion_id] || { g: 0, modo: 'piezas', orden: 999, cat: it.categoria };
      const modo = pg.modo === 'gramos' && pg.g > 0 ? 'gramos' : 'piezas';
      let f = filas.get(it.sku);
      if (!f) filas.set(it.sku, f = { sku: it.sku, nombre: it.producto, modo, cat: it.categoria || pg.cat, orden: pg.orden ?? 999, por: {}, total: 0 });
      const c = f.por[vd.id] ||= { t: 0, det: [] };
      const q = modo === 'gramos' ? +it.piezas * pg.g : +it.piezas;
      c.t += q; f.total += q;
      c.det.push(`${fnum(it.piezas)}×${esc(it.presentacion)}`);
    }));
    const lista = [...filas.values()].sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999) || a.sku.localeCompare(b.sku));
    if (!lista.length) { box.innerHTML = '<div class="card"><div class="card-head"><h2>🧑‍🤝‍🧑 Lo que traen los vendedores</h2></div><div class="small muted">Ningún vendedor trae producto ahora.</div></div>'; return; }
    box.innerHTML = `<div class="card"><div class="card-head"><h2>🧑‍🤝‍🧑 Lo que traen los vendedores</h2><a class="btn btn-sm" href="#/vendedores">Ver detalle</a></div>
      <div class="small muted" style="margin-bottom:10px">Todas las presentaciones de cada producto, sumadas: el café en peso total y lo demás en piezas.</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Producto</th>${alm.vendedores.map((x) => `<th class="num">${esc(x.nombre)}</th>`).join('')}<th class="num">Total</th></tr></thead>
      <tbody>${lista.map((f) => `<tr><td>${CAT_ICO[f.cat] || '📦'} <b>${esc(f.sku)}</b></td>
        ${alm.vendedores.map((x) => { const c = f.por[x.id]; return `<td class="num">${c ? `<b>${cant(c.t, f.modo)}</b><div class="small muted">${c.det.join(' · ')}</div>` : '<span class="muted">—</span>'}</td>`; }).join('')}
        <td class="num"><b>${cant(f.total, f.modo)}</b></td></tr>`).join('')}</tbody></table></div></div>`;
  })();
  const TIPOS = { entrada: ['Entrada', 'b-ok'], ajuste: ['Ajuste', 'b-warn'], retiro: ['A producción', 'b-info'], merma: ['Merma', 'b-err'], devolucion: ['Devolución', 'b-brand'], entrega_empacado: ['Entrega empacado', 'b-info'], pase: ['Pase entre vendedores', 'b-warn'] };
  let movN = 0;
  const loadMovs = async (r) => {
    const yo = ++movN;
    const m = await API.rpc('movimientos_lista', { p_desde: r.desde, p_hasta: r.hasta });
    if (yo !== movN) return;
    $('#movs', v).innerHTML = m.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fecha</th><th>Tipo</th><th>Producto</th><th class="num">Cantidad</th>${adm ? '<th class="num">Costo</th>' : ''}<th>Detalle</th></tr></thead><tbody>
      ${m.map((x) => `<tr><td class="small">${fecha(x.fecha)}</td><td><span class="badge ${TIPOS[x.tipo][1]}">${TIPOS[x.tipo][0]}</span></td><td>${esc(x.descripcion)}</td>
        <td class="num">${x.piezas != null ? `${x.piezas > 0 ? '+' : ''}${x.piezas} pz` : `${x.cantidad > 0 ? '+' : ''}${cant(x.cantidad, x.modo)}`}</td>
        ${adm ? `<td class="num">${x.costo == null ? '—' : money(x.costo)}</td>` : ''}<td class="small muted">${[x.vendedor && esc(x.vendedor), x.nota && esc(x.nota), x.usuario && `por ${esc(x.usuario)}`].filter(Boolean).join(' · ')}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">Sin movimientos en este periodo</div>';
  };
  const leer = bindRango($('#movs', v).parentElement, loadMovs);
  loadMovs(leer());

  const prodDe = (id) => alm.productos.find((p) => p.id === +id);
  // doble llave: entradas, ajustes y entregas a uno mismo esperan aquí la segunda firma
  if (adm && window.CajaSalidas) CajaSalidas.firmas($('#alm-firmas', v), () => route(), { acciones: ['almacen'] });
  if (adm && window.AlmControles) AlmControles.montar(v, alm);
  $$('[data-ent]', v).forEach((b) => b.addEventListener('click', () => {
    const p = prodDe(b.dataset.ent);
    const unidad = p.modo === 'piezas' ? 'Piezas' : p.unidad_compra === 'kg' ? 'Kilos' : `Bolsas (${p.unidad_compra})`;
    let pago = 'banco';
    modal(`<h2>${EMO_CAT[p.categoria] || ''} Entrada de ${esc(p.sku)}</h2><div class="muted">Mercancía nueva que llega al almacén. Hay ${cant(p.stock, p.modo)}.</div>
      <form id="fent">
        ${adm ? `<div class="field"><span>🤝 ¿Quién nos lo vendió?</span>
          <div class="chips" id="fprov"></div>
          <input name="pv" maxlength="80" placeholder="Nombre del proveedor" aria-label="Nombre del proveedor" autocomplete="off" hidden style="margin-top:8px">
          <small>Opcional, salvo a consignación. Queda anotado en el movimiento.</small></div>` : ''}
        <div class="row">
          <label class="field"><span>${unidad}</span><input name="c" type="number" step="any" min="0" required inputmode="decimal" class="input-big"></label>
          ${adm ? `<label class="field"><span>Costo total (MXN)</span><input name="t" type="number" step="any" min="0" required inputmode="decimal" class="input-big"><small id="fcosto">Costo actual: ${costoTxt(p)}</small></label>` : ''}
        </div>
        ${adm ? `<div class="field"><span>¿Cómo se paga?</span>
          <div class="tiles tiles-2" id="fpago">
            <button type="button" class="tile tile-sm on" data-p="banco"><span class="tile-e">🏦</span><span class="tile-t">Pagado del banco</span><span class="tile-s">sale del banco ahora</span></button>
            <button type="button" class="tile tile-sm" data-p="deuda"><span class="tile-e">🤝</span><span class="tile-t">A consignación</span><span class="tile-s">se debe al proveedor</span></button>
            <button type="button" class="tile tile-sm" data-p=""><span class="tile-e">➖</span><span class="tile-t">No registrar pago</span><span class="tile-s">ya estaba pagado</span></button>
          </div></div>` : ''}
        <label class="field"><span>Nota <i class="muted">(opcional)</i></span><input name="n" placeholder="Factura, lote…"></label>
        <div class="muted small alm-llave">🔑 Se hace cuando firman los dos administradores.</div>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary">Proponer entrada</button></div>
      </form>`);
    const f = $('#fent', dlg);
    let tocado = false;
    if (adm) {
      // proveedores conocidos como botones; «Otro» abre el campo para escribir uno nuevo. f.pv siempre trae el elegido
      let provs = PROVEEDORES_BASE, otro = false;
      const pintaProv = () => {
        const sel = f.pv.value.trim().toUpperCase();
        $('#fprov', dlg).innerHTML = provs.map((n) => `<button type="button" class="chip${!otro && n.toUpperCase() === sel ? ' on' : ''}" data-prov="${esc(n)}">${esc(n)}</button>`).join('')
          + `<button type="button" class="chip${otro ? ' on' : ''}" data-otro>＋ Otro</button>`;
        f.pv.hidden = !otro;
        ponPrecio();
      };
      // proveedor con precio fijo: el costo total se calcula con ese precio; con los demás, con el costo actual
      let fijo = null;
      const calcula = () => { if (!tocado) f.t.value = f.c.value ? Math.round(f.c.value * (fijo ?? p.costo_unidad) * 100) / 100 : ''; };
      const ponPrecio = () => {
        const n = PROVEEDOR_PRECIO[f.pv.value.trim().toUpperCase()] ?? null;
        if (n === fijo) return;
        fijo = n; tocado = false; calcula();
        $('#fcosto', dlg).textContent = fijo == null ? `Costo actual: ${costoTxt(p)}` : `Precio de ${f.pv.value.trim()}: ${money(fijo)} / ${p.modo === 'piezas' ? 'pieza' : p.unidad_compra}`;
      };
      f.pv.addEventListener('input', ponPrecio);
      $('#fprov', dlg).addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if ('otro' in b.dataset) { otro = !otro; f.pv.value = ''; } else { f.pv.value = !otro && f.pv.value === b.dataset.prov ? '' : b.dataset.prov; otro = false; }
        pintaProv(); if (otro) f.pv.focus();
      });
      pintaProv();
      proveedoresConocidos().then((l) => { if (f.isConnected) { provs = l; pintaProv(); } });
      f.t.addEventListener('input', () => (tocado = true));
      f.c.addEventListener('input', calcula);
      $$('#fpago .tile', dlg).forEach((x) => x.addEventListener('click', () => { pago = x.dataset.p; $$('#fpago .tile', dlg).forEach((y) => y.classList.toggle('on', y === x)); }));
    }
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (adm && pago === 'deuda' && !f.pv.value.trim()) { $('#fprov', dlg).scrollIntoView({ block: 'center' }); return toast('Elige el proveedor al que se le debe', true); }
      const prov = adm ? f.pv.value.trim() : '';
      const nota = [prov && `Proveedor: ${prov}`, f.n.value.trim()].filter(Boolean).join(' · ');
      await run($('.btn-primary', f), async () => {
        const r = await API.rpc('registrar_entrada', { p_producto: p.id, p_cantidad: +f.c.value, p_costo_total: adm ? +f.t.value : null, p_nota: nota || null,
          p_pago: adm ? pago || null : null, p_proveedor: prov || null });
        dlg.close();
        if (r?.pendiente) { route(); return; }   // el aviso «espera la firma de …» ya salió
        FX.exito();
        toast(adm && pago === 'deuda' ? `Entrada registrada · se debe ${money(f.t.value)} a ${prov}` : 'Entrada registrada'); route();
      });
    });
    f.c.focus();
  }));
  $$('[data-det]', v).forEach((b) => b.addEventListener('click', () => {
    const p = prodDe(b.dataset.det);
    modal(`<h2>${EMO_CAT[p.categoria] || ''} ${esc(p.sku)} <span class="muted small">${esc(p.nombre)}</span></h2>
      <div class="calc">
        <div><div class="l">En stock</div><div class="v">${cant(p.stock, p.modo)}</div></div>
        ${adm ? `<div><div class="l">Costo</div><div class="v">${costoTxt(p)}</div></div><div><div class="l">Valor</div><div class="v">${money0(p.valor)}</div></div>` : ''}
      </div>
      <h3>Se vende en</h3>
      <div class="chips" style="margin-bottom:14px">${p.presentaciones.map((pr) => `<span class="chip chip-static">${esc(pr.nombre)} · ${money0(pr.precio_pieza)}${pr.promo_3x2 ? ' · 3×2' : ''}</span>`).join('')}</div>
      <h3>📜 ${p.modo === 'gramos' ? 'Los últimos 1,000 g que salieron' : 'Las últimas 50 piezas que salieron'}</h3>
      <div id="ult-sal" class="small muted" style="margin-bottom:14px">Cargando…</div>
      <h3>Ajustar stock</h3><div class="muted small">Para corregir lo que no cuadra. Regalos y cambios van en sus botones de arriba. 🔑 Se hace cuando firman los dos administradores.</div>
      <form id="faj">
        <div class="seg" id="ajsig"><button type="button" class="on" data-s="-1">− Quitar</button><button type="button" data-s="1">+ Agregar</button></div>
        <label class="field"><span>${p.modo === 'piezas' ? 'Piezas' : 'Gramos'}</span><input name="c" type="number" step="any" min="0" required inputmode="decimal"></label>
        <label class="field"><span>Tipo</span><select name="t" required><option value="">Elige…</option>${AJUSTE_TIPOS.map((t) => `<option>${t}</option>`).join('')}</select></label>
        <label class="field"><span>¿A quién se le dio o a dónde fue?</span><input name="n" required minlength="5" placeholder="Ej. bolsa rota al empacar, se tiró · regresó a KNOW con la entrega del 15"></label>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cerrar</button><button class="btn btn-primary">Proponer ajuste</button></div>
      </form>`);
    ultimasSalidas(p, $('#ult-sal', dlg));
    let s = -1;
    $$('#ajsig button', dlg).forEach((x) => x.addEventListener('click', () => { s = +x.dataset.s; $$('#ajsig button', dlg).forEach((y) => y.classList.toggle('on', y === x)); }));
    const f = $('#faj', dlg);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      await run($('.btn-primary', f), async () => {
        const r = await API.rpc('ajustar_stock', { p_producto: p.id, p_cantidad: s * +f.c.value, p_nota: `${f.t.value} · ${f.n.value.trim()}` });
        dlg.close(); if (!r?.pendiente) toast('Ajuste guardado'); route();
      });
    });
  }));
};

/* ---------- trazabilidad: las últimas salidas de un producto, a quién, quién y para qué venta ---------- */
async function ultimasSalidas(p, box) {
  try {
    const gr = p.modo === 'gramos', meta = gr ? 1000 : 50;
    const ahora = Date.now(), dia = 864e5;
    const movs = (await API.rpc('movimientos_lista', { p_desde: new Date(ahora - 120 * dia).toISOString(), p_hasta: new Date(ahora + dia).toISOString() }))
      .filter((m) => m.sku === p.sku);
    const prs = new Map(p.presentaciones.map((pr) => [pr.id, pr]));
    // lo que salió de este movimiento (gramos o piezas, en positivo)
    const salio = (m) => {
      if (m.piezas != null && m.piezas < 0) return gr ? -m.piezas * (+(p.presentaciones.find((pr) => m.descripcion === `${p.sku} ${pr.nombre}`)?.gramos) || 0) : -m.piezas;
      return m.cantidad != null && m.cantidad < 0 ? -m.cantidad : 0;
    };
    const sal = []; let suma = 0;
    for (const m of movs) { // vienen de la más nueva a la más vieja
      const q = salio(m); if (!q) continue;
      sal.push({ ...m, q }); suma += q;
      if (suma >= meta * 0.98) break; // lo que queda (unos gramos) no alcanza para otra bolsa
    }
    if (!sal.length) { box.innerHTML = 'No ha salido nada en los últimos 4 meses.'; return; }
    const t0 = Math.min(...sal.map((m) => +new Date(m.fecha)));
    const vs = (await API.rpc('ventas_de', { p_desde: new Date(t0 - 3 * dia).toISOString(), p_hasta: new Date(ahora + dia).toISOString(), p_vendedor: null, p_pendientes: false }))
      .filter((v) => !v.anulada);
    // lo que lleva cada venta de este producto, en gramos o piezas
    const deVenta = (v) => (v.items || []).filter((i) => (i.descripcion || '').startsWith(p.sku + ' ')).reduce((a, i) => {
      const pz = (+i.piezas || 0) + (+i.piezas_gratis || 0);
      if (!gr) return a + pz;
      const g = +prs.get(i.presentacion_id)?.gramos || (+(i.descripcion.match(/([\d.]+) ?g\b/) || [])[1] || 0) * (/3×2/.test(i.descripcion) ? 3 : 1);
      return a + (+i.piezas || 0) * g;
    }, 0);
    const usadas = new Set(), porId = new Map(vs.map((v) => [v.id, v]));
    for (const m of sal) { // la recarga automática ya dice de qué venta es
      const n = +((m.nota || '').match(/venta #(\d+)/i) || [])[1];
      if (n) { m.venta = porId.get(n) || { id: n }; usadas.add(n); }
    }
    // las demás: la venta del mismo vendedor con el mismo peso, la más cercana en hora (hasta 2 días antes o después)
    const pares = [];
    for (const m of sal.filter((x) => !x.venta)) for (const v of vs) {
      if (usadas.has(v.id) || v.vendedor !== m.vendedor) continue;
      const g = deVenta(v), dt = Math.abs(+new Date(v.fecha) - +new Date(m.fecha));
      if (g && Math.abs(g - m.q) < (gr ? 0.6 : 0.01) && dt <= 2 * dia) pares.push({ m, v, dt });
    }
    pares.sort((a, b) => a.dt - b.dt).forEach(({ m, v }) => { if (!m.venta && !usadas.has(v.id)) { m.venta = v; m.aprox = true; usadas.add(v.id); } });
    const TIPO_V = { tienda: 'revendedor/tienda', local: 'local', paqueteria: 'paquetería' };
    const quedan = +p.stock;
    const corto = (n) => esc(String(n || '').split(' (')[0]);
    box.innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Salió</th><th class="num">${gr ? 'g' : 'pz'}</th><th>Venta</th></tr></thead><tbody>
      ${sal.map((m) => `<tr><td class="small">${fecha(m.fecha)}</td><td class="num"><b>${fnum(m.q, gr ? 1 : 0)}</b></td>
        <td>${m.venta ? `<b>#${m.venta.id}</b>${m.venta.tipo ? ` <span class="small muted">${TIPO_V[m.venta.tipo] || esc(m.venta.tipo)}</span>` : ''}${m.aprox ? ' <span class="small muted" title="Ligada por vendedor, peso y hora">≈</span>' : ''}`
          : `<span class="muted">${m.tipo === 'merma' ? 'Merma' : m.tipo === 'ajuste' ? 'Ajuste' : 'Sin venta todavía'}</span>`}
          <div class="small muted">${m.vendedor ? `a <b>${corto(m.vendedor)}</b>` : esc(m.tipo)}${m.usuario ? ` · entregó <b>${corto(m.usuario)}</b>` : ''}${m.nota && !/venta #\d+/i.test(m.nota) ? ` · ${esc(m.nota)}` : ''}</div></td></tr>`).join('')}
      </tbody></table></div>
      <div class="small" style="margin-top:6px">Salieron <b>${fnum(suma, gr ? 1 : 0)}${gr ? ' g' : ' pz'}</b> en ${sal.length} salidas · ${sal.filter((m) => m.venta).length} con venta · quedan <b>${cant(quedan, p.modo)}</b> en el almacén.
        ${sal.some((m) => m.aprox) ? '<br><span class="muted">≈ = ligada por vendedor, peso y hora (la venta no lo dice escrito).</span>' : ''}</div>`;
    box.classList.remove('muted');
  } catch (e) {
    box.textContent = 'No se pudo cargar: ' + (e.message || e);
  }
}

/* ---------- producir y entregar ---------- */
// «Producir y entregar» vive en v-producir.js (rediseño del 17 dic 2026).

/* ---------- inventario de vendedores (producción) ---------- */
VIEWS['vendedores'] = async (v, q) => {
  const alm = await API.rpc('almacen');
  if (!alm.vendedores.length) { v.innerHTML = '<div class="page-head"><h1>Inventario de vendedores</h1></div><div class="alert alert-warn">No hay vendedores activos.</div>'; return; }
  let vendId = alm.vendedores.some((x) => x.id === q.v) ? q.v : alm.vendedores[0].id;
  v.innerHTML = `<div class="page-head"><h1>Inventario de vendedores</h1></div>
    <div class="ava-row ava-row-sm" id="vch">${alm.vendedores.map((x) => `<button type="button" class="ava-pick ${x.id === vendId ? 'on' : ''}" data-v="${x.id}"><span class="ava-wrap">${avatar(x)}</span><span class="ava-name">${esc(x.nombre)}</span></button>`).join('')}</div>
    <div id="vb"></div>`;
  let invN = 0;
  const load = async () => {
    const yo = ++invN, id = vendId; // se fija el vendedor antes de esperar
    const nombre = alm.vendedores.find((x) => x.id === id).nombre;
    const inv = await API.rpc('inventario_de', { p_vendedor: id });
    if (yo !== invN) return;
    const box = $('#vb', v);
    box.innerHTML = `<div class="card"><div class="card-head"><h2>Lo que trae ${esc(nombre)}</h2><a class="btn btn-sm btn-primary" href="#/entregar?v=${vendId}">+ Entregarle producto</a></div>
      ${tablaInventario(inv, { devolver: true })}</div>`;
    bindDevolver(box, id, nombre, load);
  };
  $$('#vch .ava-pick', v).forEach((b) => b.addEventListener('click', () => {
    vendId = b.dataset.v; $$('#vch .ava-pick', v).forEach((x) => x.classList.toggle('on', x === b)); load();
  }));
  await load();
};

/* ---------- proveedores para la entrada de mercancía ---------- */
const PROVEEDORES_BASE = ['Chinese'];   // salen siempre, aunque todavía no tengan compras
const PROVEEDOR_PRECIO = { CHINESE: 600 };   // precio fijo por unidad de compra (pieza, kilo…), en cualquier producto
// los de base + todos a los que se les ha comprado a deuda, sin repetir (McLovin no: lo suyo es la renta)
async function proveedoresConocidos() {
  const hoy = new Date().toLocaleDateString('en-CA');
  const t = await API.rpc('tesoreria', { p_desde: hoy, p_hasta: hoy }).catch(() => null);
  const m = new Map();
  [...PROVEEDORES_BASE, ...(t?.deudas || []).map((x) => String(x.proveedor || '').trim())]
    .forEach((n) => { const k = n.toUpperCase(); if (n && k !== 'PROVEEDOR' && !/MCLOV/.test(k) && !m.has(k)) m.set(k, n); });
  return [...m.values()];
}
