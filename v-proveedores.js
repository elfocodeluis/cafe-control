/* Proveedores (lo pidió Vicente, 14 dic 2026): cada proveedor con lo que nos vendió, cuándo y a qué precio, los pagos que se le
   han hecho y la ganancia que nos ha dejado. Desde su ficha se mete mercancía al almacén con sus precios ya puestos.
   Base: public.proveedores_panel (solo lectura, solo administradores); ahí se explica cómo se calcula la ganancia.
   La entrada es la misma de Almacén (abrirEntrada), con la misma doble llave. */
(() => {
  ICON.prov = '<path d="M2 7h12v9H2zM14 10h4l4 3v3h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/>';
  NAV_ADMIN.splice(NAV_ADMIN.findIndex(([k]) => k === 'almacen') + 1, 0, ['proveedores', 'Proveedores', 'prov']);

  const SIN = '(SIN)';
  const suma = (l, f) => l.reduce((t, x) => t + (+f(x) || 0), 0);
  const dia = (iso) => new Date(iso).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', year: 'numeric' });
  const ucorta = (x) => x.modo === 'piezas' ? 'pieza' : String(x.unidad || '').replace(/ \d.*$/, '');
  const qty = (n, x) => x.modo === 'piezas' ? `${fnum(n)} pz` : `${fnum(n, 2)} ${ucorta(x)}${ucorta(x) === 'kg' || +n === 1 ? '' : 's'}`;
  const signo = (n) => `<b class="${n < 0 ? 'out-t' : 'in-t'}">${money0(n)}</b>`;
  const FORMA = { banco: ['Pagado del banco', 'b-ok'], deuda: ['A consignación', 'b-warn'], sin_pago: ['Pago sin registrar', ''] };

  // junta las compras y los pagos de cada proveedor
  function armar(d) {
    const nombres = nombresProveedores(d.compras), m = new Map();
    const de = (k, nombre) => { if (!m.has(k)) m.set(k, { k, nombre, compras: [], pagos: [] }); return m.get(k); };
    nombres.forEach((n, k) => de(k, n));
    d.compras.forEach((c) => de(c.proveedor || SIN, c.nombre || 'Sin proveedor señalado').compras.push(c));
    // un abono repartido entre varias compras es un solo pago
    d.pagos.forEach((p) => {
      const l = de(p.proveedor, p.nombre).pagos, g = l.find((x) => x.fecha === p.fecha && x.al_momento === p.al_momento);
      if (g) { g.monto += +p.monto; g.partes.push(p); } else l.push({ fecha: p.fecha, al_momento: p.al_momento, monto: +p.monto, partes: [p] });
    });
    return [...m.values()].map((x) => {
      const prods = new Map();
      x.compras.filter((c) => c.producto_id && c.cantidad).forEach((c) => {
        const g = prods.get(c.producto_id) || prods.set(c.producto_id, { ...c, cantidad: 0, vendido: 0, ingreso: 0, costo_vendido: 0, monto: 0 }).get(c.producto_id);   // la primera es la más nueva: trae el último precio
        ['cantidad', 'vendido', 'ingreso', 'costo_vendido', 'monto'].forEach((f) => { g[f] += +c[f] || 0; });
      });
      // «10 piezas por entregar»: ya están en la deuda. Las que van llegando (registradas sin pago) se descuentan solas
      const pend = x.compras.filter((c) => c.forma === 'deuda' && /^\d+ piezas? por entregar/i.test(c.concepto || ''));
      const desde = Math.min(...pend.map((c) => +new Date(c.fecha)));
      const llego = x.k === SIN ? [] : x.compras.filter((c) => c.forma === 'sin_pago' && c.modo === 'piezas' && +new Date(c.fecha) > desde);
      const piden = suma(pend, (c) => parseInt(c.concepto, 10)), faltan = Math.max(0, piden - suma(llego, (c) => c.cantidad));
      return { ...x, piden, faltan, productos: [...prods.values()].sort((a, b) => (b.ingreso - b.costo_vendido) - (a.ingreso - a.costo_vendido)),
        comprado: suma(x.compras, (c) => c.monto) - Math.min(suma(pend, (c) => c.monto), suma(llego, (c) => c.monto)), pagado: suma(x.pagos, (p) => p.monto), debe: suma(x.compras, (c) => c.saldo),
        ingreso: suma(x.compras, (c) => c.ingreso), ganancia: suma(x.compras, (c) => c.ingreso - c.costo_vendido) };
    }).sort((a, b) => (a.k === SIN) - (b.k === SIN) || b.ganancia - a.ganancia || b.comprado - a.comprado || a.nombre.localeCompare(b.nombre));
  }

  const sec = (t, sub, cuerpo) => `<section class="card pvd-s"><div class="card-head"><h2>${t}</h2><span class="muted small">${sub}</span></div>${cuerpo}</section>`;
  const tabla = (th, filas) => `<div class="tbl-wrap"><table class="tbl"><thead><tr>${th.map(([t, n]) => `<th${n ? ' class="num"' : ''}>${t}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table></div>`;
  const vacio = (t) => `<div class="empty">${t}</div>`;
  const rango = (a, b) => Math.round(a) === Math.round(b) ? money0(a) : `${money0(a)} a ${money0(b)}`;

  function ficha(x, d) {
    const real = x.k !== SIN;
    const prod = (c) => {
      const pu = d.publico[c.producto_id], pr = real ? +precioProveedor(x.compras, x.k, c.producto_id) : +c.precio;
      return `<tr><td><b>${esc(c.sku)}</b></td><td class="num">${money(pr)}<div class="small muted">por ${esc(ucorta(c))}</div></td>
        <td class="num">${pu ? rango(pu.min, pu.max) : '—'}</td><td class="num">${pu ? rango(pu.min - pr, pu.max - pr) : '—'}</td>
        <td class="num">${qty(c.cantidad, c)}<div class="small muted">${money0(c.monto)}</div></td>
        <td class="num">${qty(c.vendido, c)}<div class="small muted">${money0(c.ingreso)}</div></td>
        <td class="num">${signo(c.ingreso - c.costo_vendido)}</td>
        <td class="actions">${real ? `<button type="button" class="btn btn-sm" data-mas="${c.producto_id}">+ Entrada</button>` : ''}</td></tr>`;
    };
    const compra = (c) => `<tr><td class="small">${dia(c.fecha)}</td><td><b>${esc(c.sku || String(c.concepto || 'Compra').replace(/^Compra /, ''))}</b>${c.nota && !/^Proveedor: [^·]+$/.test(c.nota) ? `<div class="small muted">${esc(c.nota.replace(/^Proveedor: [^·]+ · /, ''))}</div>` : ''}</td>
      <td class="num">${c.cantidad ? qty(c.cantidad, c) : '—'}</td><td class="num">${c.precio ? money(c.precio) : '—'}</td><td class="num"><b>${money0(c.monto)}</b></td>
      <td><span class="badge ${FORMA[c.forma][1]}">${FORMA[c.forma][0]}</span>${c.forma === 'deuda' ? `<div class="small muted">${+c.saldo > 0.005 ? `se deben ${money0(c.saldo)}` : 'ya pagada ✓'}</div>` : ''}</td></tr>`;
    const pago = (p) => {
      const s = (k) => suma(p.partes.filter((y) => y.cuenta === k), (y) => y.monto), b = s('banco'), e = s('caja');
      const quien = [...new Set(p.partes.map((y) => String(y.efectivo_de || '').split(' (')[0]).filter(Boolean))].join(' y ');
      const fuente = [b && `🏦 ${e ? `${money0(b)} del banco` : 'Del banco'}`, e && `💵 ${b ? `${money0(e)} en efectivo` : 'En efectivo'}${quien ? ` de ${esc(quien)}` : ''}`].filter(Boolean).join(' · ');
      return `<tr><td class="small">${dia(p.fecha)}</td><td class="num"><b>${money0(p.monto)}</b></td><td>${fuente || '—'}</td>
        <td class="small muted">${p.monto < 0 ? 'Pago regresado · ' : ''}${p.al_momento ? 'Al comprar · ' : ''}${[...new Set(p.partes.map((y) => y.de_que).filter(Boolean))].map(esc).join('<br>')}</td></tr>`;
    };
    return `<div class="pvd-h"><h2>${esc(x.nombre)}</h2>${real ? '<button type="button" class="btn btn-primary" data-agregar>+ Agregar al almacén</button>' : ''}</div>
      ${x.faltan ? `<div class="alert alert-warn"><b>⏳ Faltan ${fnum(x.faltan)} piezas por entregar</b>${x.faltan < x.piden ? ` de ${fnum(x.piden)}` : ''}. Ya están en la deuda: cuando lleguen, regístralas con «No registrar pago».</div>` : ''}
      <div class="kpis kpis-g4">
        ${kpi('Ganancia obtenida', money0(x.ganancia), `vendimos ${money0(x.ingreso)} de lo suyo`, { cls: 'hl' })}
        ${kpi('Le hemos comprado', money0(x.comprado), `${x.compras.length} ${x.compras.length === 1 ? 'compra' : 'compras'}`)}
        ${kpi('Le hemos pagado', money0(x.pagado), `${x.pagos.length} ${x.pagos.length === 1 ? 'pago' : 'pagos'}`)}
        ${kpi('Le debemos', money0(x.debe), x.debe > 0.005 ? 'pendiente' : 'nada pendiente')}
      </div>
      ${sec('☕ Sus productos', 'precio de compra y precio al público', x.productos.length
        ? tabla([['Producto'], ['Nos lo vende a', 1], ['Al público', 1], ['Se le gana', 1], ['Comprado', 1], ['Vendido', 1], ['Ganancia', 1], ['']], x.productos.map(prod)) : vacio('Todavía no hay productos suyos'))}
      ${sec('📥 Qué nos vendió y cuándo', `${x.compras.length} en total`, x.compras.length
        ? tabla([['Día'], ['Producto'], ['Cantidad', 1], ['Precio', 1], ['Total', 1], ['Cómo se pagó']], x.compras.map(compra)) : vacio('Sin compras registradas'))}
      ${real ? sec('💸 Pagos que se le han hecho', money0(x.pagado), x.pagos.length
        ? tabla([['Día'], ['Cantidad', 1], ['De dónde salió'], ['Por qué']], x.pagos.map(pago)) : vacio('Sin pagos registrados')) : ''}
      <p class="small muted pvd-n">La ganancia es lo que pagaron los clientes por lo ya vendido (sin envío y con descuentos) menos lo que cobró el proveedor; no resta comisiones ni gastos. Si varios venden el mismo producto, cada venta cuenta para el último que lo había surtido.</p>`;
  }

  VIEWS.proveedores = async (v, q) => {
    const [d, alm] = await Promise.all([API.rpc('proveedores_panel'), API.rpc('almacen')]);
    const lista = armar(d);
    let sel = lista.find((x) => x.k === q.p) || lista[0];
    v.innerHTML = `<div class="page-head"><div><h1>Proveedores</h1><div class="muted small">Qué nos vendió cada uno, qué se le ha pagado y cuánto nos ha dejado</div></div></div>
      <div data-firmas></div><div class="pvd-l" role="group" aria-label="Proveedores"></div><div data-ficha></div>`;
    const barra = $('.pvd-l', v), caja = $('[data-ficha]', v);
    const pinta = () => {
      barra.innerHTML = lista.map((x) => `<button type="button" class="card pvd-c${x === sel ? ' on' : ''}" data-k="${esc(x.k)}" aria-pressed="${x === sel}"><b>${esc(x.nombre)}</b>
        <span>Ganancia <b>${money0(x.ganancia)}</b></span><span>Se le debe <b>${money0(x.debe)}</b></span>${x.faltan ? `<span>Por entregar <b>${fnum(x.faltan)} pz</b></span>` : ''}</button>`).join('');
      caja.innerHTML = ficha(sel, d);
      const entrada = (id) => { const p = alm.productos.find((y) => y.id === +id); if (p) abrirEntrada(p, true, sel.nombre, d.compras); else toast('Ese producto está desactivado', true); };
      $$('[data-mas]', caja).forEach((b) => b.addEventListener('click', () => entrada(b.dataset.mas)));
      $('[data-agregar]', caja)?.addEventListener('click', () => {
        const precio = (p) => precioProveedor(d.compras, sel.k, p.id), suyo = (p) => sel.productos.some((y) => y.producto_id === p.id);
        modal(`<h2>📥 ¿Qué nos vendió ${esc(sel.nombre)}?</h2><div class="muted">Elige el producto. Con su precio ya puesto, solo falta la cantidad.</div>
          <div class="tiles tiles-prod pvd-p">${alm.productos.slice().sort((a, b) => suyo(b) - suyo(a)).map((p) => `<button type="button" class="tile tile-sm" data-p="${p.id}"><span class="tile-e">${CAT_ICO[p.categoria] || '📦'}</span>
            <span class="tile-t">${esc(p.sku)}</span><span class="tile-s">${precio(p) != null ? `${money0(precio(p))} / ${esc(ucorta({ modo: p.modo, unidad: p.unidad_compra }))}` : 'sin precio suyo'}</span></button>`).join('')}</div>`, true);
        $$('.pvd-p [data-p]', dlg).forEach((b) => b.addEventListener('click', () => entrada(b.dataset.p)));
      });
    };
    barra.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]'); if (!b) return;
      sel = lista.find((x) => x.k === b.dataset.k);
      history.replaceState(null, '', `#/proveedores?p=${encodeURIComponent(sel.k)}`);   // al registrar una entrada se regresa a esta ficha
      pinta(); $('.pvd-c.on', barra).focus();
    });
    pinta();
    window.CajaSalidas?.firmas($('[data-firmas]', v), () => route(), { acciones: ['almacen'] });
  };
})();
