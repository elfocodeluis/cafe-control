/* =====================================================================
   ALMACÉN · PRODUCIR Y ENTREGAR · INVENTARIO DE VENDEDORES
   ===================================================================== */
const EMO_CAT = CAT_ICO;
// Tipos de ajuste (D-17): la base exige «Tipo · a quién o a dónde». Regalo y Cambio por defecto tienen su botón.
const AJUSTE_TIPOS = ['Conteo físico', 'Dañado o roto', 'Regresado al proveedor', 'Otro'];
const costoTxt = (p) => p.modo === 'gramos' ? `${money(p.costo_unidad)} / ${esc(p.unidad_compra)}` : `${money(p.costo_unidad)} / pieza`;
const nivel = (p) => {
  const ref = p.modo === 'piezas' ? 100 : p.gramos_por_unidad == 1000 ? 10000 : 4 * p.gramos_por_unidad;
  const pct = Math.min(100, (p.stock / ref) * 100);
  return { pct, bajo: pct < 20 };
};

VIEWS['almacen'] = async (v) => {
  const alm = await API.rpc('almacen');
  const adm = alm.es_admin;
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
  // Rediseño (Luis, 17 dic 2026): identidad de Home/Bóveda, silos con el nivel real, cifras que abren su desglose,
  // estantería por categoría, lo que traen los vendedores en tarjetas y los movimientos como línea de tiempo.
  v.classList.add('bvx', 'vx', 'pvx', 'alx');
  if (!document.querySelector('link[data-letras-home]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.letrasHome = '1';
    l.href = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@300;400;500;600&family=Inter+Tight:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  }
  if (!v.dataset.onda) {
    v.dataset.onda = '1';
    v.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button, .chip, a.btn, .al-acc');
      if (!b || b.disabled) return;
      const o = document.createElement('span'); o.className = 'vx-onda';
      o.style.left = `${e.clientX}px`; o.style.top = `${e.clientY}px`;
      document.body.appendChild(o); setTimeout(() => o.remove(), 520);
      FX.tap();
    });
  }
  const kgTxt = (g) => (Math.abs(g) >= 1000 ? `${fnum(g / 1000, 2)} kg` : `${fnum(g, 0)} g`);
  const cafeG = prods.filter((p) => p.modo !== 'piezas').reduce((t, p) => t + Math.max(0, +p.stock), 0);
  const accPz = prods.filter((p) => p.modo === 'piezas').reduce((t, p) => t + Math.max(0, +p.stock), 0);
  const sanos = prods.filter((p) => +p.stock > 0 && !p.n.bajo).length;
  const salud = prods.length ? Math.round((sanos / prods.length) * 100) : 100;
  const [sem, resto = ''] = hoyTxt().split(', ');
  const C = 2 * Math.PI * 52;
  const kp = (id, c, t, val, sub, ver, cls = '') => `<button type="button" class="px-k ${cls}" data-des="${id}" style="--c:${c}"><span>${t}</span><b>${val}</b><small>${sub}</small><i>${ver} ›</i></button>`;
  const silo = (p, i) => { const h = Math.max(0, Math.min(100, p.n.pct));
    return `<div class="px-silo ${+p.stock <= 0 ? 'vacio' : p.n.bajo ? 'bajo' : ''}" style="--h:${h}%;--i:${i}" title="${esc(p.sku)}: ${cant(p.stock, p.modo)}">
      <div class="px-silo-v ${p.modo === 'piezas' ? 'pz' : ''}"><i class="px-liq"><s></s></i></div><b>${esc(p.sku)}</b><small>${+p.stock > 0 ? cant(p.stock, p.modo) : 'vacío'}</small></div>`; };
  v.innerHTML = `
    <section class="px-hero al-hero">
      <div class="px-hero-t"><span class="px-eyebrow">Almacén · ${esc(sem)} ${esc(resto)}</span>
        <h1>Almacén</h1><p>Todo lo que hay en la bodega, cuánto vale y quién trae qué. Toca cualquier cifra para ver de dónde sale.</p></div>
      <div class="al-salud ${salud < 60 ? 'mal' : salud < 85 ? 'medio' : ''}" role="img" aria-label="${salud}% de los productos con buen stock">
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="al-s-f" cx="60" cy="60" r="52"/><circle class="al-s-v" cx="60" cy="60" r="52" style="--d:${(C * salud) / 100} ${C}"/></svg>
        <div><b>${salud}%</b><small>bien surtido</small></div></div>
      <div class="al-accs">
        ${adm ? `<button type="button" class="al-acc" data-ctl="regalo" style="--c:#ff3fd8"><span>🎁</span><b>Regalo</b><small>muestra o cortesía</small></button>
        <button type="button" class="al-acc" data-ctl="cambio" style="--c:#3fe4ff"><span>🔄</span><b>Cambio por defecto</b><small>salió malo, se repone</small></button>
        <button type="button" class="al-acc" data-ctl="conteo" style="--c:#45ffb0"><span>📋</span><b>Conteo</b><small>contar lo que hay de verdad</small></button>` : ''}
        <a class="al-acc al-acc-main" href="#/entregar" style="--c:#ffb547"><span>☕</span><b>Producir y entregar</b><small>surtir a un vendedor</small></a>
      </div>
      <div class="px-kpis">
        ${adm ? `${kp('costo', '#8f6bff', 'Valor a costo', money0(total), 'lo que pagaste por lo que hay', 'por producto')}
        ${kp('pub', '#3fe4ff', 'Valor al público', money0(pubMin), pubMax > pubMin + 1 ? `hasta ${money0(pubMax)} en piezas chicas` : 'a precio de venta', 'cuánto vale cada uno')}
        ${kp('gan', gan >= 0 ? '#45ffb0' : '#ff4f73', 'Ganancia esperada', money0(gan), `${pctM(total, pubMin)}% de margen`, 'dónde se gana más')}`
        : `${kp('cafe', '#ffb547', 'Café en almacén', kgTxt(cafeG), `${prods.filter((p) => p.modo !== 'piezas' && +p.stock > 0).length} cafés con existencia`, 'cuál hay')}
        ${kp('acc', '#3fe4ff', 'Accesorios', `${fnum(accPz)} pz`, `${prods.filter((p) => p.modo === 'piezas').length} productos`, 'cuáles')}
        ${kp('emp', '#8f6bff', 'Ya empacado', `${fnum(alm.empacado.reduce((t, e) => t + +e.piezas, 0))} pz`, 'piezas que regresaron', 'qué hay')}`}
        ${kp('alertas', '#ffb547', 'Alertas', `${agotados.length + bajos.length}`, `${agotados.length} sin stock · ${bajos.length} con poco`, 'qué falta', agotados.length + bajos.length ? 'alerta' : '')}
      </div>
    </section>
    ${adm ? '<div id="ctl-aviso"></div><div id="alm-firmas"></div><div id="ctl-malas"></div>' : ''}
    ${cats.map((c, ci) => `<section class="al-sec" style="--i:${ci}">
      <div class="al-sec-h"><h2><span>${EMO_CAT[c.k] || '📦'}</span>${esc(CAT[c.k] || c.k)}</h2>${adm ? `<span class="al-sec-v">costo <b>${money0(c.costo)}</b> · público <b>${money0(c.pub)}</b></span>` : ''}
        ${adm ? `<span class="al-sec-bar" title="costo contra público"><i style="width:${(c.pub / maxCat) * 100}%"></i><i class="c" style="width:${(c.costo / maxCat) * 100}%"></i></span>` : ''}</div>
      <div class="al-grid">${c.items.map((p, i) => {
      const pz14 = p.modo === 'gramos' && p.presentaciones.some((pr) => es14(pr.gramos)) ? Math.floor(p.stock / GRAMOS_14) : 0;
      const sin = +p.stock <= 0;
      return `<article class="al-p ${sin ? 'agotado' : p.n.bajo ? 'bajo' : ''}" style="--i:${i}">
        ${silo(p, i)}
        <div class="al-p-i">
          <div class="al-p-h"><b>${esc(p.sku)}</b>${sin ? '<span class="al-tag mal">Sin stock</span>' : p.n.bajo ? '<span class="al-tag poco">Poco</span>' : ''}</div>
          ${p.nombre !== p.sku ? `<small class="al-p-n">${esc(p.nombre)}</small>` : ''}
          <div class="al-p-q">${cant(p.stock, p.modo)}</div>
          <small class="al-p-s">${[p.modo === 'gramos' && p.gramos_por_unidad != 1000 && `${fnum(p.stock / p.gramos_por_unidad, 2)} bolsas`, pz14 ? `alcanza para ~${fnum(pz14)} piezas de 14 g` : p.modo === 'piezas' && 'piezas sueltas'].filter(Boolean).join(' · ')}</small>
          ${adm && !sin ? `<div class="al-p-m"><span><small>Costo</small><b>${money0(p.costo)}</b></span><span><small>Público</small><b>${money0(p.pub.min)}</b></span>
            <span><small>Ganancia</small><b class="${p.pub.min - p.costo >= 0 ? 'pos' : 'neg'}">${money0(p.pub.min - p.costo)}</b><em>${pctM(p.costo, p.pub.min)}%</em></span></div>
            ${p.pub.max > p.pub.min + 1 ? `<small class="al-p-max">${p.modo === 'piezas' ? 'en paquetes chicos' : 'en piezas chicas'} hasta <b>${money0(p.pub.max)}</b></small>` : ''}` : ''}
          <div class="al-p-a"><button class="btn btn-sm btn-primary" data-ent="${p.id}">＋ Entrada</button><button class="btn btn-sm" data-det="${p.id}">Detalles</button></div>
        </div></article>`;
    }).join('')}</div></section>`).join('')}
    ${alm.empacado.length ? `<section class="card al-emp"><div class="card-head"><h2>📦 Piezas empacadas que regresaron</h2><a class="btn btn-sm" href="#/entregar?o=empacado">Entregar a vendedor</a></div>
      <div class="al-emp-l">${alm.empacado.map((e) => `<span><b>${fnum(e.piezas)}</b>${esc(e.descripcion)}</span>`).join('')}</div></section>` : ''}
    <div id="invv"></div>
    <section class="card al-movs"><div class="card-head"><h2>🕒 Movimientos del almacén</h2><span class="muted small">entradas, producción, merma, devoluciones</span></div>
      <div style="margin-top:4px">${rangoHTML('hoy')}</div><div id="movs"></div></section>
    <div class="hoja" id="hoja-al" hidden role="dialog" aria-modal="true" aria-label="Desglose"><div class="hoja-panel"><div class="hoja-asa"></div><div id="hal"></div></div></div>
`;
  // desglose de cada cifra del encabezado
  const barraD = (x, mx, col) => `<span class="px-db"><i style="width:${mx ? Math.max(3, (x / mx) * 100) : 0}%;--c:${col}"></i></span>`;
  const filaD = (p, sub, der, extra = '', acc = '') => `<div class="px-dl"><span class="px-dl-e">${EMO_CAT[p.categoria] || '📦'}</span><span class="px-dl-i"><b>${esc(p.sku)}</b><small>${sub}</small>${extra}</span><b class="px-dl-m">${der}</b>${acc ? `<span class="px-dl-acc">${acc}</span>` : ''}</div>`;
  function abrirDesglose(k) {
    const h = $('#hoja-al', v), c = $('#hal', v);
    let t, ico, cuerpo;
    const conStock = prods.filter((p) => +p.stock > 0);
    if (k === 'costo') {
      t = 'Valor a costo'; ico = '🧾';
      const L = conStock.slice().sort((a, b) => b.costo - a.costo), mx = Math.max(1, ...L.map((p) => p.costo));
      cuerpo = `<div class="px-dk"><b>${money0(total)}</b><span>lo que se pagó por lo que hay hoy en la bodega</span></div>
        ${cats.map((ct) => `<div class="hc-guia" style="margin-top:8px"><b>›</b> ${EMO_CAT[ct.k] || '📦'} ${esc(CAT[ct.k] || ct.k)} · ${money0(ct.costo)}</div>
          ${L.filter((p) => (p.categoria || 'otro') === ct.k).map((p) => filaD(p, `${cant(p.stock, p.modo)} · ${costoTxt(p)}`, money0(p.costo), barraD(p.costo, mx, '#8f6bff'))).join('')}`).join('')}`;
    } else if (k === 'pub') {
      t = 'Valor al público'; ico = '🏷️';
      const L = conStock.slice().sort((a, b) => b.pub.min - a.pub.min), mx = Math.max(1, ...L.map((p) => p.pub.max));
      cuerpo = `<div class="px-dk"><b>${money0(pubMin)}</b><span>si todo se vende al precio más bajo${pubMax > pubMin + 1 ? `; vendido en piezas chicas llega hasta ${money0(pubMax)}` : ''}</span></div>
        ${L.map((p) => filaD(p, `${cant(p.stock, p.modo)}${p.pub.max > p.pub.min + 1 ? ` · hasta ${money0(p.pub.max)}` : ''}`, money0(p.pub.min), barraD(p.pub.min, mx, '#3fe4ff'))).join('')}`;
    } else if (k === 'gan') {
      t = 'Ganancia esperada'; ico = '📈';
      const L = conStock.map((p) => ({ p, g: p.pub.min - p.costo, m: pctM(p.costo, p.pub.min) })).sort((a, b) => b.g - a.g), mx = Math.max(1, ...L.map((x) => Math.abs(x.g)));
      cuerpo = `<div class="px-dk"><b>${money0(gan)}</b><span>${pctM(total, pubMin)}% de margen: lo que queda después de pagar el producto, si se vende todo</span></div>
        ${L.map(({ p, g, m }) => filaD(p, `costo ${money0(p.costo)} → público ${money0(p.pub.min)} · margen ${m}%`, money0(g), barraD(Math.abs(g), mx, g >= 0 ? '#45ffb0' : '#ff4f73'))).join('')}`;
    } else if (k === 'alertas') {
      t = 'Lo que falta'; ico = '⚠️';
      cuerpo = `<div class="px-dk"><b>${agotados.length + bajos.length}</b><span>${agotados.length + bajos.length ? 'productos que se acabaron o están por acabarse' : 'todo tiene buen stock 🎉'}</span></div>
        ${agotados.length ? `<div class="hc-guia" style="margin-top:8px"><b>›</b> Se acabaron</div>${agotados.map((p) => filaD(p, 'hay que comprar', '0', '', adm ? `<button type="button" class="btn btn-sm btn-primary" data-ent-h="${p.id}">＋ Entrada</button>` : '')).join('')}` : ''}
        ${bajos.length ? `<div class="hc-guia" style="margin-top:8px"><b>›</b> Quedan pocos</div>${bajos.map((p) => filaD(p, `queda el ${Math.round(p.n.pct)}% de lo normal`, cant(p.stock, p.modo), barraD(p.n.pct, 100, '#ffb547'), `<button type="button" class="btn btn-sm btn-primary" data-ent-h="${p.id}">＋ Entrada</button>`)).join('')}` : ''}`;
    } else if (k === 'emp') {
      t = 'Ya empacado'; ico = '📦';
      cuerpo = `<div class="px-dk"><b>${fnum(alm.empacado.reduce((s, e) => s + +e.piezas, 0))} pz</b><span>piezas cerradas que regresaron; se entregan tal cual</span></div>
        ${alm.empacado.map((e) => `<div class="px-dl"><span class="px-dl-e">📦</span><span class="px-dl-i"><b>${esc(e.descripcion)}</b></span><b class="px-dl-m">${fnum(e.piezas)} pz</b></div>`).join('') || '<div class="empty">No hay piezas empacadas</div>'}`;
    } else {
      const caf = k === 'cafe';
      t = caf ? 'Café en almacén' : 'Accesorios'; ico = caf ? '☕' : '🧩';
      const L = prods.filter((p) => (p.modo !== 'piezas') === caf).sort((a, b) => b.stock - a.stock), mx = Math.max(1, ...L.map((p) => +p.stock));
      cuerpo = `<div class="px-dk"><b>${caf ? kgTxt(cafeG) : `${fnum(accPz)} pz`}</b><span>${caf ? 'café a granel, listo para empacar' : 'piezas sueltas en la bodega'}</span></div>
        ${L.map((p) => filaD(p, +p.stock > 0 ? (p.n.bajo ? 'queda poco' : 'bien') : 'se acabó', cant(Math.max(0, p.stock), p.modo), barraD(Math.max(0, +p.stock), mx, caf ? '#ffb547' : '#3fe4ff'))).join('')}`;
    }
    c.innerHTML = `<div class="hoja-cab hc-cab"><div class="hc-t"><span class="cat-e">${ico}</span>${t}</div><button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
      <div class="hoja-cuerpo px-des">${cuerpo}</div>`;
    $('[data-hoja-cerrar]', c).onclick = () => Hoja.cerrar(h);
    $$('[data-ent-h]', c).forEach((b) => b.addEventListener('click', () => { Hoja.cerrar(h); setTimeout(() => $(`[data-ent="${b.dataset.entH}"]`, v)?.click(), 340); }));
    Hoja.abrir(h);
  }
  $$('[data-des]', v).forEach((b) => b.addEventListener('click', () => abrirDesglose(b.dataset.des)));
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
    if (!lista.length) { box.innerHTML = '<section class="card al-trae"><div class="card-head"><h2>🧑‍🤝‍🧑 Lo que traen los vendedores</h2></div><div class="small muted">Ningún vendedor trae producto ahora.</div></section>'; return; }
    const tot = (vid, modo) => lista.reduce((t, f) => t + (f.modo === modo && f.por[vid] ? f.por[vid].t : 0), 0);
    const maxG = Math.max(1, ...alm.vendedores.map((x) => tot(x.id, 'gramos')));
    box.innerHTML = `<section class="card al-trae"><div class="card-head"><h2>🧑‍🤝‍🧑 Lo que traen los vendedores</h2><a class="btn btn-sm" href="#/vendedores">Ver detalle</a></div>
      <div class="small muted" style="margin-bottom:12px">Todas las presentaciones de cada producto, sumadas: el café en peso total y lo demás en piezas.</div>
      <div class="al-vs">${alm.vendedores.map((x, i) => { const g = tot(x.id, 'gramos'), pz = tot(x.id, 'piezas'); const suyos = lista.filter((f) => f.por[x.id]);
        return `<article class="al-v ${suyos.length ? '' : 'vacio'}" style="--i:${i}"><div class="al-v-h"><span class="al-v-a">${avatar(x)}</span><div><b>${esc(String(x.nombre).split(' (')[0])}</b>
          <small>${suyos.length ? `${g ? `${cant(g, 'gramos')} de café` : ''}${g && pz ? ' · ' : ''}${pz ? `${fnum(pz)} pz` : ''}` : 'no trae producto'}</small></div></div>
          ${g ? `<span class="px-db"><i style="width:${(g / maxG) * 100}%;--c:#ffb547"></i></span>` : ''}
          <div class="al-v-l">${suyos.map((f) => `<span title="${f.por[x.id].det.join(' · ')}">${CAT_ICO[f.cat] || '📦'} <b>${esc(f.sku)}</b> ${cant(f.por[x.id].t, f.modo)}</span>`).join('')}</div></article>`; }).join('')}</div>
      <details class="al-tabla"><summary>Ver como tabla</summary><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Producto</th>${alm.vendedores.map((x) => `<th class="num">${esc(x.nombre)}</th>`).join('')}<th class="num">Total</th></tr></thead>
      <tbody>${lista.map((f) => `<tr><td>${CAT_ICO[f.cat] || '📦'} <b>${esc(f.sku)}</b></td>
        ${alm.vendedores.map((x) => { const c = f.por[x.id]; return `<td class="num">${c ? `<b>${cant(c.t, f.modo)}</b><div class="small muted">${c.det.join(' · ')}</div>` : '<span class="muted">—</span>'}</td>`; }).join('')}
        <td class="num"><b>${cant(f.total, f.modo)}</b></td></tr>`).join('')}</tbody></table></div></details></section>`;
  })();
  const TIPOS = { entrada: ['Entrada', 'b-ok'], ajuste: ['Ajuste', 'b-warn'], retiro: ['A producción', 'b-info'], merma: ['Merma', 'b-err'], devolucion: ['Devolución', 'b-brand'], entrega_empacado: ['Entrega empacado', 'b-info'], pase: ['Pase entre vendedores', 'b-warn'] };
  let movN = 0;
  const loadMovs = async (r) => {
    const yo = ++movN;
    const m = await API.rpc('movimientos_lista', { p_desde: r.desde, p_hasta: r.hasta });
    if (yo !== movN) return;
    const ICO = { entrada: '📥', ajuste: '⚖️', retiro: '🏭', merma: '💔', devolucion: '↩️', entrega_empacado: '📦', pase: '🔁' };
    $('#movs', v).innerHTML = m.length ? `<ol class="al-tl">${m.map((x, i) => { const q = x.piezas != null ? +x.piezas : +x.cantidad;
      return `<li class="al-tl-i t-${x.tipo}" style="--i:${Math.min(i, 12)}"><span class="al-tl-e">${ICO[x.tipo] || '•'}</span>
        <div class="al-tl-b"><div class="al-tl-h"><span class="al-tl-tag">${(TIPOS[x.tipo] || [x.tipo])[0]}</span><b>${esc(x.descripcion)}</b></div>
          <small>${fecha(x.fecha)}${[x.vendedor && esc(x.vendedor), x.nota && esc(x.nota), x.usuario && `por ${esc(x.usuario)}`].filter(Boolean).map((t) => ` · ${t}`).join('')}${adm && x.costo != null ? ` · costo ${money(x.costo)}` : ''}</small></div>
        <b class="al-tl-q ${q < 0 ? 'sale' : 'entra'}">${x.piezas != null ? `${q > 0 ? '+' : ''}${x.piezas} pz` : `${q > 0 ? '+' : ''}${cant(x.cantidad, x.modo)}`}</b></li>`; }).join('')}</ol>`
      : '<div class="empty">Sin movimientos en este periodo</div>';
  };
  const leer = bindRango($('#movs', v).parentElement, loadMovs);
  loadMovs(leer());

  const prodDe = (id) => alm.productos.find((p) => p.id === +id);
  // doble llave: entradas, ajustes y entregas a uno mismo esperan aquí la segunda firma
  if (adm && window.CajaSalidas) CajaSalidas.firmas($('#alm-firmas', v), () => route(), { acciones: ['almacen'] });
  if (adm && window.AlmControles) AlmControles.montar(v, alm);
  $$('[data-ent]', v).forEach((b) => b.addEventListener('click', () => abrirEntrada(prodDe(b.dataset.ent), adm)));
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

/* ---------- entrada de mercancía: la usan Almacén y Proveedores ---------- */
const PROVEEDORES_BASE = ['Chinese'];   // salen siempre, aunque todavía no tengan compras
const PROVEEDOR_PRECIO = { CHINESE: 600 };   // precio fijo por unidad de compra (pieza, kilo…), en cualquier producto
const claveProv = (n) => String(n || '').trim().toUpperCase();
// Lo que cobra un proveedor por un producto: su precio fijo o, si no tiene, el de la última vez que nos lo vendió (null = nunca)
const precioProveedor = (compras, prov, producto) => PROVEEDOR_PRECIO[claveProv(prov)]
  ?? (compras.find((c) => c.proveedor === claveProv(prov) && c.producto_id === producto && +c.precio > 0)?.precio ?? null);   // vienen de la más nueva a la más vieja
// Nombres sin repetir, escritos como la última vez
function nombresProveedores(compras) {
  const m = new Map(PROVEEDORES_BASE.map((n) => [claveProv(n), n]));
  compras.forEach((c) => { if (c.proveedor && c.proveedor !== 'PROVEEDOR' && !m.has(c.proveedor)) m.set(c.proveedor, c.nombre); });
  return m;
}

// provIni y compras: proveedor ya elegido y lo que nos ha vendido (desde su ficha en Proveedores)
function abrirEntrada(p, adm, provIni = '', compras = []) {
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
    let provs = [...new Set([...PROVEEDORES_BASE, ...(provIni ? [provIni] : [])])], otro = false;
    f.pv.value = provIni;
    const pintaProv = () => {
      const sel = f.pv.value.trim().toUpperCase();
      $('#fprov', dlg).innerHTML = provs.map((n) => `<button type="button" class="chip${!otro && n.toUpperCase() === sel ? ' on' : ''}" data-prov="${esc(n)}">${esc(n)}</button>`).join('')
        + `<button type="button" class="chip${otro ? ' on' : ''}" data-otro>＋ Otro</button>`;
      f.pv.hidden = !otro;
      ponPrecio();
    };
    // el costo total se calcula con el precio de ese proveedor; si nunca nos ha vendido este producto, con el costo actual
    let fijo = null;
    const calcula = () => { if (!tocado) f.t.value = f.c.value ? Math.round(f.c.value * (fijo ?? p.costo_unidad) * 100) / 100 : ''; };
    const ponPrecio = () => {
      const n = f.pv.value.trim() ? precioProveedor(compras, f.pv.value, p.id) : null;
      if (n !== fijo) { fijo = n; tocado = false; calcula(); }
      $('#fcosto', dlg).textContent = fijo == null ? `Costo actual: ${costoTxt(p)}` : `Precio de ${f.pv.value.trim()}: ${money(fijo)} / ${p.modo === 'piezas' ? 'pieza' : p.unidad_compra}`;
    };
    f.pv.addEventListener('input', ponPrecio);
    $('#fprov', dlg).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if ('otro' in b.dataset) { otro = !otro; f.pv.value = ''; } else { f.pv.value = !otro && f.pv.value === b.dataset.prov ? '' : b.dataset.prov; otro = false; }
      pintaProv(); if (otro) f.pv.focus();
    });
    pintaProv();
    API.rpc('proveedores_panel').then((d) => {
      if (!f.isConnected) return;
      compras = d.compras;
      const m = nombresProveedores(compras); m.delete('MCLOVIN'); m.delete('MCLOVING');   // lo de McLovin es su cuenta, no compras
      if (provIni) m.set(claveProv(provIni), provIni);
      provs = [...m.values()]; pintaProv();
    }).catch(() => {});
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
}
