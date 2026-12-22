/* =====================================================================
   CAJA Y PAGOS (solo admin)
   ===================================================================== */
const CATS_GASTO = [['gasolina', '⛽', 'Gasolina'], ['taxis', '🚕', 'Taxis / transporte'], ['empaque', '📦', 'Empaque'], ['bolsas', '🛍️', 'Bolsas'], ['insumos', '🧴', 'Insumos'], ['servicios', '💡', 'Servicios'], ['otros', '🧾', 'Otros'], ['sueldos', '👤', 'Pagos a personas'], ['renta', '🏠', 'Renta del almacén'], ['recarga', '📱', 'Recarga de la línea']];
// Café Seguro fase 2: un gasto se registra con un botón; cada botón trae sus reglas (la base las vuelve a revisar)
const catGasto = (k) => CATS_GASTO.find((c) => c[0] === k) || (k === 'proveedor' ? ['proveedor', '🤝', 'Proveedor'] : k === 'paqueteria' ? ['paqueteria', '📦', 'Paquetería'] : k === 'comision' ? ['comision', '💸', 'Comisión'] : ['otros', '🧾', k || 'Otros']);
const TIPO_DIN = { venta: 'Venta', reverso: 'Reverso', pago_comision: 'Comisión', pago_envio: 'Pago a paquetería', gasto: 'Gasto', ingreso: 'Ingreso', deposito: 'Depósito', retiro: 'Retiro', ajuste: 'Ajuste', entrega: 'Efectivo recibido', pago_proveedor: 'Pago a proveedor', compra: 'Compra', extra: '🎁 Extra / propina (del vendedor)' };
const tipoDin = (m) => m.tipo === 'venta' ? (m.cuenta === 'banco' ? '🔁 Transferencia de venta' : 'Venta en efectivo')
  : m.tipo === 'pago_comision' ? (m.venta_id ? 'Comisión (se la quedó)' : m.cuenta === 'caja' ? 'Comisión/extras tomados de su efectivo' : 'Comisión/extras pagados del banco')
  : m.tipo === 'deposito' ? (/transfiri/i.test(m.concepto || '') ? (m.cuenta === 'banco' ? '📲 Transferencia de su efectivo' : 'Efectivo transferido → banco') : m.cuenta === 'banco' ? '🏧 Depósito de efectivo' : 'Retiro de caja → banco')
  : m.tipo === 'retiro' && RET_CAT[m.categoria] ? RET_CAT[m.categoria] : (TIPO_DIN[m.tipo] || m.tipo);
const TOPE_PRESTAMO = 3000;   // el mismo tope que config.prestamo_tope; la base es la que manda
const RET_CAT = { prestamo: '🤝 Préstamo a admin', sueldo: '💼 Sueldo de admin', otro: '🏦 Retiro de admin', devolucion: '↩️ Devolución de préstamo' };

// Banco: lo que entró − lo que salió. Con `acumulado` también muestra con cuánto empezó y con cuánto terminó el periodo.
function bancoCuadre(bp, r, acumulado = true) {
  const fila = (l, n, k = '', sub = '') => `<div class="bq-r ${k}"><span>${l}${sub ? ` <i>${sub}</i>` : ''}</span><b class="${(k === 'ini' || k === 'fin') && +n < 0 ? 'neg-t' : ''}">${k === 'neg' ? '−' : k === 'pos' ? '+' : ''}${k === 'neg' || k === 'pos' ? money0(Math.abs(n)) : money0(n)}</b></div>`;
  const filas = [];
  if (acumulado) filas.push(fila('Había al empezar', bp.inicial, 'ini'));
  filas.push(fila('Transferencias de ventas', bp.transferencias, 'pos', `${bp.transf_num} · de clientes`));
  filas.push(fila('Depósitos de efectivo', bp.depositos, 'pos', `${bp.dep_num} · retiro de caja de vendedores`));
  if (+bp.extras) filas.push(fila('Extras / propinas', bp.extras, 'pos', 'de clientes · son de los vendedores'));
  if (+bp.ingresos) filas.push(fila('Otros ingresos', bp.ingresos, 'pos'));
  if (+bp.comisiones) filas.push(fila('Comisiones y extras pagados', bp.comisiones, 'neg'));
  if (+bp.paqueteria) filas.push(fila('Pagado a paquetería', bp.paqueteria, 'neg'));
  if (+bp.gastos) filas.push(fila('Gastos', bp.gastos, 'neg'));
  if (+bp.proveedores) filas.push(fila('Proveedores y compras', bp.proveedores, 'neg'));
  if (+bp.admin_entro) filas.push(fila('Devoluciones de préstamos', bp.admin_entro, 'pos', 'de administradores'));
  if (+bp.admin_salio) filas.push(fila('Préstamos y retiros de admin', bp.admin_salio, 'neg', 'sueldo, préstamos…'));
  if (+bp.otros) filas.push(fila('Ajustes', bp.otros, +bp.otros > 0 ? 'pos' : 'neg'));
  filas.push(acumulado ? fila('Al cierre', bp.final, 'fin') : fila(r.hoy ? 'Neto de hoy' : 'Neto', +bp.final - +bp.inicial, 'fin'));
  return `<div class="bq">${filas.join('')}</div>`;
}
const hoyRango = rangoHoy;

// Tabla de movimientos de dinero con filtros (Todo / Banco / Efectivo / Pagos)
function tablaMovs(movs, r, per) {
  return `<div class="card" style="margin-top:16px"><div class="card-head"><h2>Movimientos · ${esc(per)}</h2>
    <div class="seg seg-sm" data-mcta><button type="button" class="on" data-c="">Todo</button><button type="button" data-c="banco">Banco</button><button type="button" data-c="caja">Efectivo</button><button type="button" data-c="pagos">Pagos</button></div></div>
    ${movs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${r.hoy ? 'Hora' : 'Fecha'}</th><th>Dónde</th><th>Tipo</th><th>Concepto</th><th class="num">Monto</th></tr></thead><tbody>
    ${movs.map((m) => `<tr data-cta="${m.cuenta}" data-pago="${['pago_comision', 'pago_envio', 'pago_proveedor'].includes(m.tipo) && !m.venta_id ? 1 : ''}"><td class="small">${r.hoy ? hora(m.fecha) : fecha(m.fecha)}</td>
      <td>${m.cuenta === 'caja' ? `<span class="badge b-ok">Efectivo</span><div class="small muted">${esc(m.vendedor || '')}</div>` : `<span class="badge b-info">Banco</span>${m.vendedor && ['deposito', 'venta', 'reverso'].includes(m.tipo) ? `<div class="small muted">vía ${esc(m.vendedor)}</div>` : ''}`}</td>
      <td>${tipoDin(m)}${m.categoria && m.tipo === 'gasto' ? ` <span class="small">${catGasto(m.categoria)[1]}</span>` : ''}</td>
      <td class="small">${m.venta_id ? `${folio(m.venta_id)} · ` : ''}${esc(m.concepto || '')}${m.beneficiario ? ` <b>→ ${esc(m.beneficiario)}</b>` : ''}${m.usuario ? ` <span class="muted">· ${esc(m.usuario)}</span>` : ''}</td>
      <td class="num" style="color:${m.monto < 0 ? 'var(--err)' : 'var(--ok)'}"><b>${m.monto > 0 ? '+' : ''}${money(m.monto)}</b></td></tr>`).join('')}
    </tbody></table></div>` : `<div class="empty">Sin movimientos ${esc(per)}</div>`}</div>`;
}
function bindMovs(box) {
  $$('[data-mcta]', box).forEach((seg) => {
    const card = seg.closest('.card');
    $$('button', seg).forEach((b) => b.addEventListener('click', () => {
      $$('button', seg).forEach((x) => x.classList.toggle('on', x === b));
      const c = b.dataset.c;
      $$('tr[data-cta]', card).forEach((tr) => tr.classList.toggle('hidden', !!c && (c === 'pagos' ? !tr.dataset.pago : tr.dataset.cta !== c)));
    }));
  });
}

// Cuadrar banco: escribes lo que dice tu banca en línea y la diferencia queda registrada con su motivo
// alListo: qué recargar al terminar · abrirOp: abrir el formulario de depósito o gasto
async function formCuadreBanco(sis, { alListo = () => {}, abrirOp = (op) => { location.hash = '#/caja?op=' + op; } } = {}) {
  const MOT_MAS = [['saldo_inicial', '💰', 'Ya había dinero', 'antes de usar el sistema'], ['transferencia', '🔁', 'Transferencia', 'que entró y no se registró'], ['otro', '✏️', 'Otro', 'escribe qué pasó']];
  const MOT_MENOS = [['comision_banco', '🏦', 'Cargo del banco', 'comisión, IVA, anualidad…'], ['otro', '✏️', 'Otro', 'escribe qué pasó']];
  let motivo = '';
  modal(`<h2>🧮 Cuadrar banco</h2><div class="muted">Abre tu banca en línea y escribe cuánto hay ahorita. Te digo si cuadra con lo registrado y, si no, la diferencia queda anotada con su motivo.</div>
    <form id="fcua">
      <div class="cua-sis"><span>Según el sistema</span><b class="${sis < 0 ? 'neg-t' : ''}">${money0(sis)}</b></div>
      <label class="field"><span>¿Cuánto hay en el banco ahorita?</span><input name="real" type="number" step="any" inputmode="decimal" class="input-big" required placeholder="Ej. 5500"></label>
      <div id="cua-r"></div>
      <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="cua-go" disabled>Guardar</button></div>
      <div id="cua-h"></div>
    </form>`);
  const f = $('#fcua', dlg), res = $('#cua-r', f), go = $('#cua-go', f);
  const pinta = () => {
    const txt = f.real.value.trim();
    if (txt === '') { res.innerHTML = ''; go.disabled = true; go.textContent = 'Guardar'; return; }
    const real = +txt, dif = Math.round((real - sis) * 100) / 100;
    if (Math.abs(dif) < 0.005) {
      res.innerHTML = '<div class="cua-ok">✓ ¡Cuadra! El banco y el sistema dicen lo mismo.</div>';
      go.disabled = false; go.textContent = 'Listo'; motivo = ''; return;
    }
    const mas = dif > 0, mots = mas ? MOT_MAS : MOT_MENOS;
    if (!mots.some((m) => m[0] === motivo)) motivo = '';
    res.innerHTML = `<div class="cua-dif ${mas ? 'mas' : 'menos'}">${mas ? `En el banco hay <b>${money0(dif)} más</b> de lo registrado` : `En el banco hay <b>${money0(-dif)} menos</b> de lo registrado`}</div>
      <div class="cua-tip">${mas
        ? `Antes de ajustar, revisa: ¿un vendedor depositó efectivo? <button type="button" class="btn btn-sm" data-cua-op="deposito">🏧 Registrar depósito</button> (así se le descuenta de lo que trae). ¿Un gasto se pagó en efectivo pero quedó como banco? Revíertelo en <b>Gastos operativos</b> y regístralo bien.`
        : `Antes de ajustar, revisa: ¿falta registrar un gasto o un pago? <button type="button" class="btn btn-sm" data-cua-op="gasto">🧾 Registrar gasto</button>`}</div>
      <div class="field"><span>Si no es eso, ¿por qué la diferencia?</span><div class="pick-row" id="cua-m">${mots.map(([k, e, l, sub]) => `<button type="button" class="pick ${motivo === k ? 'on' : ''}" data-m="${k}"><span class="mini-ava mini-of">${e}</span>${l}<small>${sub}</small></button>`).join('')}</div></div>
      <label class="field"><span>Nota ${motivo === 'otro' ? '' : '<i class="muted">(opcional)</i>'}</span><input name="nota" maxlength="140" placeholder="Ej. saldo al 10 de noviembre" value="${esc(f.nota?.value || '')}"></label>`;
    $$('#cua-m .pick', res).forEach((b) => b.addEventListener('click', () => { motivo = b.dataset.m; pinta(); }));
    $$('[data-cua-op]', res).forEach((b) => b.addEventListener('click', () => { dlg.close(); abrirOp(b.dataset.cuaOp); }));
    go.disabled = !motivo;
    go.textContent = motivo ? `Registrar ajuste de ${mas ? '+' : '−'}${money0(Math.abs(dif))}` : 'Elige el motivo';
  };
  f.real.addEventListener('input', pinta);
  f.addEventListener('submit', (e) => { e.preventDefault(); run(go, async () => {
    const r = await API.rpc('cuadrar_banco', { p_saldo_real: +f.real.value, p_motivo: motivo || null, p_nota: f.nota?.value || null });
    dlg.close();
    if (r.cuadra) { FX.exito(); toast('✓ El banco cuadra'); alListo(); return; }
    FX.caja(); toast(`Banco cuadrado · ajuste de ${r.diferencia > 0 ? '+' : '−'}${money0(Math.abs(r.diferencia))}`); alListo();
  }); });
  f.real.focus();
  // cuadres anteriores
  const hist = await API.rpc('cuadres_banco').catch(() => []);
  if (hist.length && $('#cua-h', dlg)) $('#cua-h', dlg).innerHTML = `<div class="cua-hist"><div class="small muted">Cuadres anteriores</div>${hist.slice(0, 5).map((h) => `<div class="cua-hi"><span>${esc(h.concepto.replace(/^Cuadre de banco · /, ''))}<small class="muted"> · ${esc(h.por || '')} · ${fecha(h.registrado || h.fecha)}</small></span><b class="${h.monto < 0 ? 'neg-t' : ''}">${h.monto > 0 ? '+' : '−'}${money0(Math.abs(h.monto))}</b></div>`).join('')}</div>`;
}

/* ---------- caja y banco ----------
   No hay caja de oficina: el efectivo lo trae cada vendedor hasta que lo deposita al banco.
   Comisiones de ventas por transferencia y la paquetería quedan "por pagar". */
VIEWS['caja'] = async (v, q) => {
  // Rediseño 10 dic 2026 (Luis): fecha grande, tres acciones (Depósito · Préstamo personal · Registrar gasto), firmas de doble
  // llave, «Todo lo que se debe», el tablero de salidas y las cuentas de vendedores. El dinero está en la Bóveda.
  if (!$('link[href*="family=Unbounded"]')) {   // la misma letra de Home
    const l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@300;400;500;600&family=Inter+Tight:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  }
  const [semTxt, restoTxt = ''] = hoyTxt().split(', ');
  const [diaTxt, mesTxt = ''] = restoTxt.split(' de ');
  v.innerHTML = `<section class="cj-hero">
      <div class="cj-fecha" aria-label="${esc(hoyTxt())}"><span class="cj-dia">${esc(diaTxt)}</span><span class="cj-mes"><b>${esc(mesTxt)}</b><small>${esc(semTxt)}</small></span></div>
      <div class="cj-tit"><h1>Caja y pagos</h1><p>Lo que se debe, lo que sale y quién firma. El dinero está en la <a href="#/boveda">🔒 Bóveda</a>.</p></div>
      <div class="cj-acc">
        <button type="button" class="cj-a" data-op="deposito" style="--c:#3fe4ff"><span>🏧</span><b>Depósito</b><small>efectivo de un vendedor al banco</small></button>
        <button type="button" class="cj-a" data-op="retiro_admin" style="--c:#8f6bff"><span>🏦</span><b>Préstamo personal</b><small>del banco o del efectivo, y se devuelve</small></button>
        <button type="button" class="cj-a cj-a-main" data-op="gasto" style="--c:#ff3fd8"><span>🧾</span><b>Registrar gasto</b><small>Gas · Mandado · Taxi/Uber · Propinas · Mercado Libre · Recarga · Insumos</small></button>
      </div>
      <div class="cj-kpis" id="cj-kpis">${'<div class="cj-k sk"></div>'.repeat(4)}</div></section>
    <div id="cj-luis"></div>
    <div id="cj-firmas"></div>
    <section class="card cj-movs" id="cj-movs" hidden></section>
    <div id="cj"></div>
    <div class="hoja cj-hoja" id="hoja-cj" hidden role="dialog" aria-modal="true" aria-label="Desglose"><div class="hoja-panel"><div class="hoja-asa"></div><div id="hcj"></div></div></div>
`;
  const recargarHist = () => {}; // el historial se fue: banco a la Bóveda, pagos hechos a Finanzas
  let d = null;
  let adminsCache = [], gpCache = {};
  let K = null;   // lo que muestran los recuadros de arriba y sus desgloses

  /* ---------- recuadros de arriba: cada cifra se toca y abre su desglose (como en Home y Revendedores) ---------- */
  const ini = (n) => esc(String(n || '?').trim().slice(0, 1).toUpperCase());
  const trae = (x) => Math.max(0, +x.en_poder);
  function pintarKpis() {
    const box = $('#cj-kpis', v); if (!box || !K) return;
    const calle = K.vs.filter((x) => trae(x) > 0.005), calleTot = calle.reduce((t, x) => t + trae(x), 0);
    const verTot = K.espVentas.reduce((t, x) => t + +x.pago_transfer + +x.extra, 0);
    const nDeb = K.vs.filter((x) => +x.comision_pendiente + (K.gp[x.vendedor_id]?.m || 0) > 0).length + (+K.pp.paqueteria > 0 ? 1 : 0) + K.provAb.length
      + Object.keys(K.gp).filter((id) => !K.vs.some((x) => x.vendedor_id === id)).length;
    const k = (id, c, t, m, sub, ver, cls = '') => `<button type="button" class="cj-k ${cls}" data-des="${id}" style="--c:${c}"><span>${t}</span><b>${m}</b><small>${sub}</small><i>${ver} ›</i></button>`;
    box.innerHTML = k('deb', '#ffb547', 'Se debe', money0(K.totDebe), K.totDebe ? `${nDeb} ${nDeb === 1 ? 'cuenta por pagar' : 'cuentas por pagar'}` : 'todo pagado ✓', 'a quién', K.totDebe ? 'alerta' : '')
      + k('ef', '#3fe4ff', 'Efectivo en la calle', money0(calleTot), calle.length ? `${calle.length} ${calle.length === 1 ? 'vendedor lo trae' : 'vendedores lo traen'}` : 'nadie trae efectivo', 'quién lo trae')
      + k('ver', '#8f6bff', 'Por verificar', money0(verTot), K.espVentas.length ? `${K.espVentas.length} ${K.espVentas.length === 1 ? 'transferencia' : 'transferencias'}` : 'nada pendiente ✓', 'cuáles')
      + k('nos', '#ff3fd8', 'Nos deben', money0(K.nosDebenTot), K.nosDeben.length ? `${K.nosDeben.length} ${K.nosDeben.length === 1 ? 'préstamo' : 'préstamos'} sin devolver` : 'nadie debe', 'quién');
    $$('[data-des]', box).forEach((b) => b.addEventListener('click', () => abrirDesglose(b.dataset.des)));
  }
  // movimientos de hoy, a la vista: lo que entró y salió sin contar ventas
  const MOV_ICO = { deposito: '🏧', gasto: '🧾', pago_comision: '🎁', pago_envio: '📦', pago_proveedor: '🤝', compra: '🛒', ingreso: '➕', retiro_admin: '🏦', ajuste: '⚖️' };
  function pintarMovs() {
    const box = $('#cj-movs', v); if (!box || !K) return;
    const L = K.movs.filter((m) => !['venta', 'reverso'].includes(m.tipo));
    box.hidden = false;
    const fila = (m) => `<div class="cj-mv"><span class="cj-mv-e">${MOV_ICO[m.tipo] || '💱'}</span>
      <span class="cj-mv-i"><b>${esc(m.concepto || m.tipo)}</b><small>${new Date(m.fecha).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })} · ${m.cuenta === 'banco' ? '🏦 banco' : '💵 efectivo'}${m.vendedor ? ` · ${esc(m.vendedor)}` : ''}${m.usuario ? ` · lo registró ${esc(m.usuario)}` : ''}</small></span>
      <b class="cj-mv-m ${+m.monto < 0 ? 'sale' : 'entra'}">${+m.monto > 0 ? '+' : '−'}${money0(Math.abs(+m.monto))}</b></div>`;
    const ent = L.filter((m) => +m.monto > 0).reduce((t, m) => t + +m.monto, 0), sal = L.filter((m) => +m.monto < 0).reduce((t, m) => t - +m.monto, 0);
    box.innerHTML = `<div class="card-head"><h2>📜 Movimientos de hoy</h2><span class="small muted">${L.length ? `${L.length} · entró ${money0(ent)} · salió ${money0(sal)} · sin contar ventas` : 'sin contar ventas'}</span></div>
      ${L.length ? `<div class="cj-mvs">${L.slice(0, 6).map(fila).join('')}</div>
        ${L.length > 6 ? `<details class="cj-mv-mas"><summary>Ver los otros ${L.length - 6}</summary><div class="cj-mvs">${L.slice(6).map(fila).join('')}</div></details>` : ''}`
        : '<div class="small muted">Hoy todavía no hay depósitos, pagos, gastos ni préstamos.</div>'}`;
  }
  function abrirDesglose(k) {
    const h = $('#hoja-cj', v), c = $('#hcj', v); if (!K) return;
    const barra = (x, max, col) => `<span class="cj-db"><i style="width:${max ? Math.max(3, (x / max) * 100) : 0}%;--c:${col}"></i></span>`;
    const fila = (ava, t, sub, m, extra = '', acc = '') => `<div class="cj-dl"><span class="cj-dl-a">${ava}</span><span class="cj-dl-i"><b>${t}</b><small>${sub}</small>${extra}</span><b class="cj-dl-m">${m}</b>${acc ? `<div class="cj-dl-acc">${acc}</div>` : ''}</div>`;
    let t, ico, cuerpo;
    if (k === 'deb') {
      t = 'Todo lo que se debe'; ico = '🧾';
      const ven = K.vs.map((x) => ({ x, g: K.gp[x.vendedor_id], m: +x.comision_pendiente + (K.gp[x.vendedor_id]?.m || 0) })).filter((y) => y.m > 0).sort((a, b) => b.m - a.m);
      const otros = Object.entries(K.gp).filter(([id]) => !K.vs.some((x) => x.vendedor_id === id));
      const mx = Math.max(1, ...ven.map((y) => y.m), ...K.provAb.map((g) => g.saldo), +K.pp.paqueteria);
      const pagadoHoy = +K.pg.comisiones_banco + +K.pg.comisiones_efectivo + +K.pg.paqueteria;
      cuerpo = `<div class="cj-dk"><b>${money0(K.totDebe)}</b><span>${K.totDebe ? 'por pagar entre vendedores, paquetería y proveedores' : 'no se le debe nada a nadie 🎉'}${pagadoHoy ? ` · hoy ya se pagaron ${money0(pagadoHoy)}` : ''}</span></div>
        ${ven.length || otros.length ? `<div class="cj-dg">Vendedores · comisiones y gastos de su bolsa</div>
          ${ven.map(({ x, g, m }) => fila(avatar(x), esc(x.nombre), [+x.comision_pendiente && `comisión ${money0(x.comision_pendiente)}`, g && `de su bolsa ${money0(g.m)} (${g.n})`].filter(Boolean).join(' · ') + (trae(x) ? ` · trae ${money0(trae(x))}` : ''), money0(m), barra(m, mx, '#ff3fd8'),
            `${trae(x) ? `<button type="button" class="btn btn-sm btn-primary" data-pagar="${x.vendedor_id}" data-o="caja">💵 De su efectivo</button>` : ''}<button type="button" class="btn btn-sm ${trae(x) ? '' : 'btn-primary'}" data-pagar="${x.vendedor_id}" data-o="banco">🏦 Del banco</button>`)).join('')}
          ${otros.map(([id, g]) => fila(avatar(g), esc(g.nombre), `${g.n} ${g.n === 1 ? 'gasto' : 'gastos'} que pagó de su bolsa`, money0(g.m), barra(g.m, mx, '#ffb547'), `<button type="button" class="btn btn-sm btn-primary" data-pagar="${id}" data-o="banco">🏦 Del banco</button>`)).join('')}` : ''}
        ${+K.pp.paqueteria ? `<div class="cj-dg">Paquetería</div>${fila('📦', 'Paquetería', 'envíos cobrados y verificados', money0(K.pp.paqueteria), barra(+K.pp.paqueteria, mx, '#3fe4ff'), '<button type="button" class="btn btn-sm btn-primary" data-op-h="pago_envio">Pagar</button>')}` : ''}
        ${K.provAb.length ? `<div class="cj-dg">Proveedores · ${money0(K.totDeuda)}</div>${K.provAb.map((g) => fila(ini(g.nombre), esc(g.nombre), `${g.num} ${g.num === 1 ? 'compra' : 'compras'} con saldo`, money0(g.saldo), barra(g.saldo, mx, '#8f6bff'),
            `<button type="button" class="btn btn-sm" data-historial-prov="${esc(g.k)}" data-nombre="${esc(g.nombre)}">📜 Historial</button>${ME?.dueno ? '<button type="button" class="btn btn-sm btn-primary" data-ir-h="deudas">Abonar</button>' : ''}`)).join('')}` : ''}`;
    } else if (k === 'ef') {
      t = 'Efectivo en la calle'; ico = '💵';
      const L = K.vs.filter((x) => trae(x) > 0.005 || +x.efectivo || +x.depositado).sort((a, b) => trae(b) - trae(a)), mx = Math.max(1, ...L.map(trae)), tot = L.reduce((s, x) => s + trae(x), 0);
      const dep = L.reduce((s, x) => s + +x.depositado, 0);
      cuerpo = `<div class="cj-dk"><b>${money0(tot)}</b><span>${tot ? 'lo traen los vendedores y todavía no llega al banco' : 'nadie trae efectivo: todo está en el banco 🎉'}${dep ? ` · hoy depositaron ${money0(dep)}` : ''}</span></div>
        ${L.map((x) => fila(avatar(x), esc(x.nombre), `hoy cobró ${money0(x.efectivo)} · depositó ${money0(x.depositado)} · su comisión ${money0(x.comision_efectivo)}`, money0(trae(x)), barra(trae(x), mx, '#3fe4ff'),
          `<button type="button" class="btn btn-sm" data-efec="${esc(x.usuario || '')}" data-nombre="${esc(x.nombre)}" data-poder="${+x.en_poder}">📜 Historial</button>${trae(x) ? `<button type="button" class="btn btn-sm btn-primary" data-depositar-h="${x.vendedor_id}">🏧 Depositó</button>` : ''}`)).join('')}`;
    } else if (k === 'ver') {
      t = 'Transferencias por verificar'; ico = '🔒';
      const tot = K.espVentas.reduce((s, x) => s + +x.pago_transfer + +x.extra, 0);
      cuerpo = `<div class="cj-dk"><b>${money0(tot)}</b><span>${K.espVentas.length ? 'busca cada una en el banco y escribe lo que llegó: al verificarla se suma la comisión al vendedor' : 'no hay transferencias esperando 🎉'}</span></div>
        ${K.espVentas.slice().sort((a, b) => new Date(a.fecha) - new Date(b.fecha)).map((x) => { const propia = x.vendedor_id === ME?.id && !ME?.dueno;
          return fila('🔁', `${folio(x.id)} · ${esc(x.cliente || 'Sin nombre')}`, `vendió ${esc(x.vendedor || '—')} · ${fecha(x.fecha)}`, money0(+x.pago_transfer + +x.extra), '',
            propia ? '<small class="muted">es tuya: la verifica Luis</small>' : `<button type="button" class="btn btn-sm btn-primary" data-verif-h="${x.id}">Verificar</button>`); }).join('')}`;
    } else {
      t = 'Nos deben · préstamos'; ico = '🏦';
      const mx = Math.max(1, ...K.nosDeben.map((a) => +a.prestamo_pendiente));
      cuerpo = `<div class="cj-dk"><b>${money0(K.nosDebenTot)}</b><span>${K.nosDeben.length ? 'préstamos personales que todavía no se devuelven' : 'nadie debe préstamos 🎉'}</span></div>
        ${K.nosDeben.map((a) => fila(avatar(a), esc(a.nombre), a.movs?.length ? `hoy: ${a.movs.map((m) => `${RET_CAT[m.categoria] || 'retiro'} ${money0(Math.abs(m.monto))}`).join(' · ')}` : 'administrador · lo devuelve después', money0(a.prestamo_pendiente), barra(+a.prestamo_pendiente, mx, '#ff3fd8'),
          `<button type="button" class="btn btn-sm" data-historial-prest="${a.id}" data-nombre="${esc(a.nombre)}">📜 Desglose</button><button type="button" class="btn btn-sm btn-primary" data-devolver-h="${a.id}">↩️ Devolvió</button>`)).join('')}`;
    }
    c.innerHTML = `<div class="hoja-cab hc-cab"><div class="hc-t"><span class="cj-h-e">${ico}</span>${t}</div>
        <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
      <div class="hoja-cuerpo cj-des">${cuerpo}</div>`;
    const luego = (fn) => () => { Hoja.cerrar(h); setTimeout(fn, 360); };
    $('[data-hoja-cerrar]', c).onclick = () => Hoja.cerrar(h);
    $$('[data-pagar]', c).forEach((b) => b.addEventListener('click', luego(() => {
      const id = b.dataset.pagar, o = b.dataset.o, g = gpCache[id];
      if (!g) return formDinero('pago_comision', { vendedor: id, origen: o });
      formPagarPendientes(id, o, g, +(K.vs.find((x) => x.vendedor_id === id)?.comision_pendiente || 0));
    })));
    $$('[data-op-h]', c).forEach((b) => b.addEventListener('click', luego(() => formDinero(b.dataset.opH))));
    $$('[data-ir-h]', c).forEach((b) => b.addEventListener('click', luego(() => { const p = $('#cj-prov', v); if (p) { p.open = true; p.scrollIntoView({ behavior: 'smooth', block: 'start' }); } })));
    $$('[data-depositar-h]', c).forEach((b) => b.addEventListener('click', luego(() => formDinero('deposito', { vendedor: b.dataset.depositarH }))));
    $$('[data-efec]', c).forEach((b) => b.addEventListener('click', luego(() => HistorialEfectivo.abrir(b.dataset.efec, b.dataset.nombre, +b.dataset.poder))));
    $$('[data-devolver-h]', c).forEach((b) => b.addEventListener('click', luego(() => formDevolver(K.admins.find((a) => a.id === b.dataset.devolverH)))));
    $$('[data-historial-prov], [data-historial-prest]', c).forEach((b) => b.addEventListener('click', () => Hoja.cerrar(h)));   // el historial lo abre su propio módulo
    $$('[data-verif-h]', c).forEach((b) => b.addEventListener('click', luego(async () => {
      const x = K.espVentas.find((y) => String(y.id) === b.dataset.verifH);
      if (x && await verificarRecibido(x.id, +x.pago_transfer + +x.extra, x.cliente)) load();
    })));
    Hoja.abrir(h);
  }

  const load = async () => {
    const r = hoyRango();
    let admins, sinVerif, gpend;
    [d, admins, sinVerif, gpend] = await Promise.all([API.rpc('tesoreria', { p_desde: r.desde, p_hasta: r.hasta }), API.rpc('retiros_admin', { p_desde: r.desde, p_hasta: r.hasta }).catch(() => []),
      API.rpc('ventas_de', { p_desde: null, p_hasta: null, p_vendedor: null, p_pendientes: true }).catch(() => []),
      API.rpc('gastos_pendientes_abiertos').catch(() => [])]);
    adminsCache = admins;
    {
      const res = (gpend || []).filter((g) => g.tipo === 'paqueteria').reduce((t, g) => t + +g.monto, 0);
      if (res) d.por_pagar.paqueteria = Math.max(0, +d.por_pagar.paqueteria - res);
      const porProv = {};
      (gpend || []).filter((g) => g.tipo === 'proveedor').forEach((g) => { porProv[g.proveedor] = (porProv[g.proveedor] || 0) + +g.monto; });
      Object.entries(porProv).forEach(([k, m]) => {
        d.deudas.filter((x) => String(x.proveedor || '').trim().toUpperCase() === k).sort((a, b) => new Date(a.fecha) - new Date(b.fecha)).forEach((x) => {
          const q = Math.min(m, +x.saldo); x.saldo = +x.saldo - q; x.pagado = +x.pagado + q; m -= q;
        });
      });
    }
    // gastos que alguien pagó de su bolsa y se le deben: agrupados por persona
    const gp = {};
    (gpend || []).forEach((g) => { const x = gp[g.persona_id] ||= { m: 0, n: 0, nombre: g.nombre, usuario: g.usuario, en_poder: +g.en_poder, items: [] }; x.m += +g.monto; x.n++; x.items.push(g); });
    gpCache = gp;
    const gpTot = Object.values(gp).reduce((t, x) => t + x.m, 0);
    const gpTxt = (id) => gp[id] ? ` · <span class="pp-esp">⏳ ${money0(gp[id].m)} de ${gp[id].n === 1 ? '1 pago pendiente' : `${gp[id].n} pagos pendientes`} que hizo de su bolsa</span>` : '';
    const per = r.hoy ? 'hoy' : r.etiqueta.toLowerCase();
    const vs = d.vendedores;
    const pp = d.por_pagar, pg = d.pagado, bp = d.banco_periodo;
    const abiertas = d.deudas.filter((x) => +x.saldo > 0);
    const totDeuda = abiertas.reduce((s, x) => s + +x.saldo, 0);
    const totGastos = d.gastos.reduce((s, g) => s + +g.total, 0);
    const maxG = Math.max(1, ...d.gastos.map((g) => +g.total));
    const paqVs = vs.filter((x) => x.envio_nacional || +x.paq.num);
    const totPorPagar = +pp.comisiones + +pp.paqueteria + gpTot;
    // lo que se va a deber en cuanto se verifiquen las transferencias que faltan
    const espCom = {}, espPaq = { m: 0, n: 0 };
    let espN = 0;
    const espVentas = [];   // las ventas que esperan, para verificarlas aquí mismo (Vicente, 17 dic)
    (sinVerif || []).filter((x) => !x.anulada && +x.pago_transfer + +x.extra > 0).forEach((x) => {
      espVentas.push(x);
      const c = +x.comision - Math.min(+x.comision, Math.max(+x.pago_efectivo, 0)) + +x.extra;
      const e = x.metodo === 'transferencia' ? +x.envio_costo || 0 : 0;
      if (c > 0) { const g = espCom[x.vendedor_id] ||= { m: 0, n: 0 }; g.m += c; g.n++; }
      if (e > 0) { espPaq.m += e; espPaq.n++; }
      if (c > 0 || e > 0) espN++;
    });
    const espTot = Object.values(espCom).reduce((t, g) => t + g.m, 0) + espPaq.m;
    const espTxt = (g) => g && g.m ? ` · <span class="pp-esp">⏳ ${money0(g.m)} ${+g.n === 1 ? 'de 1 venta' : `de ${g.n} ventas`} esperando que <a href="#cj-esp" data-ir-esp>se verifique la transferencia</a></span>` : '';
    const box = $('#cj', v);
    // proveedores con saldo, agrupados por nombre
    const provAb = [];
    abiertas.forEach((x) => { const k = String(x.proveedor || 'Sin nombre').trim().toUpperCase(); let g = provAb.find((y) => y.k === k); if (!g) provAb.push(g = { k, nombre: x.proveedor || 'Sin nombre', saldo: 0, num: 0 }); g.saldo += +x.saldo; g.num++; });
    provAb.sort((a, b) => b.saldo - a.saldo);
    const provPag = [];   // ya no se les debe, pero su historial se puede consultar
    d.deudas.forEach((x) => { const k = String(x.proveedor || 'Sin nombre').trim().toUpperCase(); if (![...provAb, ...provPag].some((y) => y.k === k)) provPag.push({ k, nombre: x.proveedor || 'Sin nombre' }); });
    const nosDeben = admins.filter((a) => +a.prestamo_pendiente > 0);
    const nosDebenTot = nosDeben.reduce((t, a) => t + +a.prestamo_pendiente, 0);
    const totDebe = totPorPagar + totDeuda;
    box.innerHTML = `
      <div class="card porpagar ${totDebe ? 'warn' : ''}" id="porpagar">
        <div class="card-head"><h2>🧾 Todo lo que se debe</h2><span class="badge ${totDebe ? 'b-warn' : 'b-ok'}">${totDebe ? 'pendiente' : 'Todo pagado ✓'}</span></div>
        ${(() => { const segs = [['Vendedores', +pp.comisiones, '#ff3fd8'], ['De su bolsa', gpTot, '#ffb547'], ['Paquetería', +pp.paqueteria, '#3fe4ff'], ['Proveedores', totDeuda, '#8f6bff']];
          return `<div class="cj-debe"><div class="cj-debe-top"><div><span>Se debe en total</span><b>${cuenta(totDebe)}</b></div>
              ${nosDebenTot ? `<div class="cj-nos"><span>Nos deben · préstamos</span><b>${money0(nosDebenTot)}</b></div>` : ''}</div>
            ${totDebe ? `<div class="cj-stack" role="img" aria-label="Reparto de lo que se debe">${segs.filter((x) => x[1] > 0).map(([l, m, c]) => `<i style="--w:${(m / totDebe) * 100}%;--c:${c}" title="${l}: ${money0(m)}"></i>`).join('')}</div>` : ''}
            <div class="cj-ley">${segs.map(([l, m, c]) => `<span class="${m > 0 ? '' : 'cero'}" style="--c:${c}"><i></i>${l} <b>${money0(m)}</b></span>`).join('')}</div></div>`; })()}
        <div class="debe-sec">Vendedores y paquetería · ${money0(totPorPagar)}</div>
        <div class="small muted" style="margin-bottom:10px">Las ventas por transferencia caen completas al banco, así que ahí se le debe la comisión al vendedor y el envío a la paquetería (cuentan en cuanto verificas la transferencia).</div>
        ${espTot ? `<div class="pp-aviso pp-esp-box" id="cj-esp">⏳ <b>${money0(espTot)}</b> más se van a sumar aquí cuando se ${espN === 1 ? 'verifique 1 transferencia' : `verifiquen ${espN} transferencias`}:
          <ul class="pp-esp-l">${espVentas.map((x) => {
            const propia = x.vendedor_id === ME?.id && !ME?.dueno;   // nadie verifica lo suyo (la base no lo deja)
            return `<li><span>${folio(x.id)} · ${esc(x.cliente || 'Sin nombre')} · ${esc(x.vendedor || '')} · <b>${money0(+x.pago_transfer + +x.extra)}</b></span>
              ${propia ? '<small>es tuya: la verifica Luis en Bóveda → Por verificar</small>' : `<button type="button" class="btn btn-sm btn-primary" data-verif-cj="${x.id}">Verificar</button>`}</li>`;
          }).join('')}</ul></div>` : ''}
        <div class="pp-list">
          ${vs.map((x) => { const g = gp[x.vendedor_id]; const debe = +x.comision_pendiente + (g ? g.m : 0); return `<div class="pp ${debe ? '' : 'ok'}"><span class="mini-ava">${avatar(x)}</span>
            <div><b>Comisiones${+x.extra ? ' y extras' : ''}${g ? ' y gastos' : ''} de ${esc(x.nombre)}</b><div class="small muted">${+x.comision_pendiente ? `de transferencias ya verificadas, sin pagar` : g ? 'Sin comisiones por pagar' : espCom[x.vendedor_id] ? 'Todavía no se le debe' : 'No se le debe nada'}${gpTxt(x.vendedor_id)}${espTxt(espCom[x.vendedor_id])}${+x.extra ? ` · 🎁 extras ${esc(per)} ${money0(x.extra)} (${x.extra_num}) · <a href="#/ventas?v=${x.vendedor_id}">ver sus ventas</a>` : ''}${+x.comision_pagada ? ` · pagado ${esc(per)} ${money0(x.comision_pagada)}` : ''}</div></div>
            <b class="pp-m">${money0(debe)}</b>
            ${debe ? `<div class="pp-b"><button class="btn btn-sm ${+x.en_poder > 0 ? 'btn-primary' : ''}" data-pcom="${x.vendedor_id}" data-o="caja" ${+x.en_poder > 0 ? '' : 'disabled'}>💵 Descontar de su efectivo</button><button class="btn btn-sm ${+x.en_poder > 0 ? '' : 'btn-primary'}" data-pcom="${x.vendedor_id}" data-o="banco">🏦 Pagar del banco</button></div>` : '<span class="pp-b small muted">✓</span>'}
          </div>`; }).join('')}
          ${Object.entries(gp).filter(([id]) => !vs.some((x) => x.vendedor_id === id)).map(([id, g]) => `<div class="pp"><span class="mini-ava">${avatar(g)}</span>
            <div><b>Gastos pendientes de ${esc(g.nombre)}</b><div class="small muted">${g.n === 1 ? '1 gasto' : `${g.n} gastos`} que pagó de su bolsa, sin reembolsar</div></div>
            <b class="pp-m">${money0(g.m)}</b>
            <div class="pp-b">${g.en_poder > 0 ? `<button class="btn btn-sm btn-primary" data-pcom="${id}" data-o="caja">💵 Descontar de su efectivo</button>` : ''}<button class="btn btn-sm ${g.en_poder > 0 ? '' : 'btn-primary'}" data-pcom="${id}" data-o="banco">🏦 Pagar del banco</button></div>
          </div>`).join('')}
          <div class="pp ${+pp.paqueteria ? '' : 'ok'}"><span class="mini-ava mini-of">📦</span>
            <div><b>Paquetería</b><div class="small muted">${+pp.paqueteria ? `envíos ya cobrados y verificados, sin pagar` : espPaq.m ? 'Todavía no se le debe' : 'No se le debe nada'}${espTxt(espPaq)}${+pg.paqueteria ? ` · pagado ${esc(per)} ${money0(pg.paqueteria)}` : ''}</div></div>
            <b class="pp-m">${money0(pp.paqueteria)}</b>
            ${+pp.paqueteria ? '<div class="pp-b"><button class="btn btn-sm btn-primary" data-op="pago_envio">Pagar</button></div>' : '<span class="pp-b small muted">✓</span>'}
          </div>
        </div>
        <div class="debe-sec">Proveedores · ${money0(totDeuda)}</div>
        ${provAb.length ? `<div class="pp-list">${provAb.map((g) => `<div class="pp"><span class="mini-ava mini-of">🤝</span>
            <div><b>${esc(g.nombre)}</b><div class="small muted">${g.num} ${g.num === 1 ? 'compra' : 'compras'} con saldo · consignación o crédito</div></div>
            <b class="pp-m">${money0(g.saldo)}</b>
            <div class="pp-b"><button type="button" class="btn btn-sm" data-historial-prov="${esc(g.k)}" data-nombre="${esc(g.nombre)}">📜 Historial</button>${ME?.dueno ? '<button type="button" class="btn btn-sm btn-primary" data-ir="deudas">Abonar</button>' : '<span class="small muted">lo paga Luis</span>'}</div></div>`).join('')}</div>`
          : '<div class="small muted">✓ No se le debe a ningún proveedor</div>'}
        ${provPag.length ? `<div class="hp-pagados small muted">Ya pagados: ${provPag.map((g) => `<button type="button" class="btn btn-sm" data-historial-prov="${esc(g.k)}" data-nombre="${esc(g.nombre)}">📜 ${esc(g.nombre)}</button>`).join('')}</div>` : ''}
        ${nosDeben.length ? `<div class="debe-sec">Nos deben</div><div class="pp-list">${nosDeben.map((a) => `<div class="pp"><span class="mini-ava">${avatar(a)}</span>
            <div><b>Préstamo a ${esc(a.nombre)}</b><div class="small muted">administrador · lo devuelve después</div></div>
            <b class="pp-m">${money0(a.prestamo_pendiente)}</b>
            <div class="pp-b"><button type="button" class="btn btn-sm" data-historial-prest="${a.id}" data-nombre="${esc(a.nombre)}">📜 Desglose</button><button type="button" class="btn btn-sm" data-devolver="${a.id}">↩️ Devolvió</button><button type="button" class="btn btn-sm" data-corte="${a.id}" title="Pagar el préstamo con su utilidad (doble firma)">✂️ Corte</button></div></div>`).join('')}</div>` : ''}
      </div>

      <div class="card nucleo-sal cj-sal" id="salidas">
        <div class="card-head"><h2>💸 Salidas del negocio</h2><span class="muted small">cada gasto con doble llave · reglas en vivo</span></div>
        <div id="cj-tablero"></div>
        <div class="cj-mas">
        ${ME?.dueno ? `<details class="cj-det" id="cj-prov"><summary><span>🤝 Proveedores</span><b>${totDeuda ? money0(totDeuda) : 'nada pendiente'}</b></summary>
        <div class="sal-sub" id="deudas"><div class="sal-sub-h"><div><b>🤝 Pagar proveedor</b><div class="small muted">Solo tú pagas a los proveedores.</div></div><button class="btn btn-sm" id="nueva-deuda">+ Deuda</button></div>
          <div class="small muted" style="margin-bottom:8px">Mercancía a consignación o a crédito. Abona desde el banco o con efectivo de un vendedor.</div>
          ${d.deudas.length ? (() => {
            const grupos = [];
            d.deudas.forEach((x) => {
              const k = String(x.proveedor || 'Sin nombre').trim().toUpperCase();
              let g = grupos.find((y) => y.k === k); if (!g) grupos.push(g = { k, nombre: x.proveedor, items: [], monto: 0, pagado: 0, saldo: 0 });
              g.items.push(x); g.monto += +x.monto; g.pagado += +x.pagado; g.saldo += +x.saldo;
            });
            grupos.sort((a, b) => b.saldo - a.saldo);
            return `<div class="pvs">${grupos.map((g) => { const pct = g.monto ? (g.pagado / g.monto) * 100 : 0; const abiertas = g.items.filter((x) => +x.saldo > 0).length; return `<details class="pvg ${g.saldo ? '' : 'pagada'}">
              <summary class="pvg-h"><span class="pvg-ava">${esc(g.nombre.trim().slice(0, 1).toUpperCase())}</span>
                <span class="pvg-t"><b>${esc(g.nombre)}</b><span class="small muted">${g.items.length} ${g.items.length === 1 ? 'compra' : 'compras'} · pagado ${money0(g.pagado)}</span>
                  <span class="bar"><i style="width:${pct}%"></i></span></span>
                <span class="pvg-v">${g.saldo ? `<small>se le debe</small><b>${money0(g.saldo)}</b>` : '<span class="badge b-ok">Pagado ✓</span>'}</span><span class="pvg-car">›</span></summary>
              <div class="pvg-b">${g.saldo && abiertas > 1 ? `<div class="pvg-ab"><button type="button" class="btn btn-primary" data-abonar-prov="${esc(g.k)}">🤝 Abonar a toda la cuenta</button><span class="small muted">Se reparte solo, de la compra más vieja a la más nueva</span></div>` : ''}${g.items.map((x) => { const pc = x.monto ? (x.pagado / x.monto) * 100 : 0; return `<div class="deuda ${+x.saldo ? '' : 'pagada'}">
                <div class="deuda-h"><span><b>${esc(String(x.concepto || '').split(' · ').filter((t) => t.trim().toUpperCase() !== g.k).join(' · '))}</b><div class="small muted">${fecha(x.fecha)}</div></span>
                  ${+x.saldo ? `<button class="btn btn-sm btn-primary" data-abonar="${x.id}">Abonar</button>` : '<span class="badge b-ok">Pagada ✓</span>'}</div>
                <div class="bar bar-lg"><i style="width:${pc}%"></i></div>
                <div class="small muted">Pagado ${money0(x.pagado)} de ${money0(x.monto)}${+x.saldo ? ` · <b style="color:var(--warn)">resta ${money0(x.saldo)}</b>` : ''}</div>
                ${+x.pagado === 0 ? `<button type="button" class="deuda-fix" data-a-banco="${x.id}">¿Se equivocaron? Cambiar a pagado por banco</button>` : ''}</div>`; }).join('')}</div>
            </details>`; }).join('')}</div>
            <div class="pvs-tot">Total que se debe <b>${money0(grupos.reduce((t, g) => t + g.saldo, 0))}</b></div>`;
          })()
          : '<div class="empty">Sin deudas con proveedores</div>'}
          <details class="cb-box" id="cbanco"><summary>🏦 Compras pagadas por banco (últimos 30 días) · corregir si eran consignación</summary><div class="cb-list"><div class="empty">Cargando…</div></div></details></div>
        </details>` : ''}
        <details class="cj-det" id="cj-prest"><summary><span>🏦 Préstamos personales</span><b>${nosDebenTot ? `nos deben ${money0(nosDebenTot)}` : 'nadie debe'}</b></summary>
        <div class="sal-sub"><div class="sal-sub-h"><div><b>🏦 Préstamo personal</b><div class="small muted">${ME?.dueno ? 'Dinero que un administrador toma del banco y devuelve después.' : `Sale del banco y lo devuelves después. Puedes deber hasta ${money0(TOPE_PRESTAMO)}; más que eso lo aprueba Luis.`}</div></div><button class="btn btn-sm btn-primary" data-op="retiro_admin">+ Préstamo</button></div>
          ${admins.length ? `<div class="adm-grid">${admins.map((a) => `<div class="adm-c">
            <div class="adm-h"><span class="lado-ava">${avatar(a)}</span><div><b>${esc(a.nombre)}</b><div class="small muted">${esc(per)}: ${[+a.prestamos && `préstamos ${money0(a.prestamos)}`, +a.sueldos && `sueldo ${money0(a.sueldos)}`, +a.otros && `otros ${money0(a.otros)}`, +a.devoluciones && `devolvió ${money0(a.devoluciones)}`].filter(Boolean).join(' · ') || 'sin retiros'}</div></div></div>
            <div class="adm-debe ${+a.prestamo_pendiente ? '' : 'ok'}"><span>${+a.prestamo_pendiente ? 'Debe de préstamos' : 'No debe préstamos'}</span><b>${money0(a.prestamo_pendiente)}</b>
              ${+a.prestamo_pendiente ? `<button class="btn btn-sm" data-devolver="${a.id}">↩️ Devolvió</button>` : ''}</div>
            ${a.movs.length ? `<div class="adm-movs">${a.movs.map((m) => `<div class="adm-m"><span>${RET_CAT[m.categoria] || 'Retiro'}<small>${fecha(m.fecha)}${m.concepto && m.concepto.includes(' · ') ? ' · ' + esc(m.concepto.split(' · ').slice(1).join(' · ')) : ''}</small></span><b style="color:${m.monto < 0 ? 'var(--err)' : 'var(--ok)'}">${m.monto > 0 ? '+' : ''}${money0(m.monto)}</b></div>`).join('')}</div>` : ''}
          </div>`).join('')}</div>` : '<div class="empty">No hay administradores activos</div>'}
        </div>
        </details></div>
      </div>

      <div class="cj-vh"><h2>Cuentas de vendedores</h2><span class="muted small">cuánto trae cada quien y de dónde salió</span></div>
      <div>
      <div class="cj-vgrid">${vs.map((x) => { const cob = +x.efectivo, dep = +x.depositado, ce = +x.comision_efectivo, tr = +x.en_poder; const base = Math.max(1, dep + ce + Math.max(tr, 0));
        return `<div class="card cj-vc">
        <div class="cj-vc-h"><span class="lado-ava">${avatar(x)}</span><div><b>${esc(x.nombre)}</b><small>${x.num} ventas · ${money0(x.total)}</small></div>
          <div class="cj-vc-trae ${tr > 0.005 ? '' : 'cero'}"><small>trae ahora</small><b>${cuenta(tr)}</b></div></div>
        ${cob || dep ? `<div class="cj-flujo" title="De lo que cobró en efectivo: lo que depositó, su comisión y lo que trae">
          <i style="--w:${(dep / base) * 100}%;--c:#3fe4ff"></i><i style="--w:${(ce / base) * 100}%;--c:#ff3fd8"></i><i style="--w:${(Math.max(tr, 0) / base) * 100}%;--c:#45ffb0"></i></div>
        <div class="cj-vc-ley"><span style="--c:#45ffb0"><i></i>cobró ${money0(cob)}</span><span style="--c:#3fe4ff"><i></i>depositó ${money0(dep)}</span><span style="--c:#ff3fd8"><i></i>comisión ${money0(ce)}</span></div>` : '<div class="small muted">Sin efectivo en el periodo</div>'}
        <div class="cj-vc-chips">${+x.transferencia ? `<span>🔁 transferencias ${money0(x.transferencia)}</span>` : ''}${+x.transf_pendiente ? `<span class="warn">⏳ por verificar ${money0(x.transf_pendiente)}</span>` : ''}${+x.comision_pendiente ? `<span class="debe">le debemos ${money0(x.comision_pendiente)}</span>` : ''}${+x.extra ? `<span>🎁 extras ${money0(x.extra)}</span>` : ''}</div>
        <details class="cj-vc-det"><summary>Ver el detalle</summary>
        <div class="vrow"><span>💵 Cobró en efectivo</span><b>${money0(x.efectivo)}</b></div>
        <div class="vrow sub"><span>se quedó su comisión</span><b>${money0(x.comision_efectivo)}</b></div>
        <div class="vrow"><span>🔁 Transferencias de ventas (al banco)</span><b>${money0(x.transferencia)}</b></div>
        ${+x.transf_pendiente ? `<div class="vrow sub warn"><span>de ellas por verificar</span><b>${money0(x.transf_pendiente)}</b></div>` : ''}
        <div class="vrow sub"><span>comisión ganada en transferencias</span><b>${money0(x.comision_transf)}</b></div>
        ${+x.extra ? `<div class="vrow"><span>🎁 Extras / propinas (son suyos)</span><b>${money0(x.extra)} <span class="muted small">· ${x.extra_num}</span></b></div>` : ''}
        ${+x.comision_pagada ? `<div class="vrow"><span>🎁 Comisión pagada</span><b>${money0(x.comision_pagada)}</b></div>` : ''}
        <div class="vrow"><span>🏧 Depositó al banco (retiro de caja)</span><b>${money0(x.depositado)}</b></div>
        <div class="vrow tot"><span>Trae en efectivo ahora</span><b>${money0(x.en_poder)}</b></div>
        ${+x.comision_pendiente ? `<div class="vrow tot debe"><span>Le debemos (comisión${+x.extra ? ' + extras' : ''})</span><b>${money0(x.comision_pendiente)}</b></div>` : ''}
        </details>
      </div>`; }).join('')}</div>

      ${paqVs.length ? `<div class="card"><div class="card-head"><h2>📦 Paquetería · ${esc(per)}</h2><span class="badge b-ok">siempre por transferencia, por adelantado</span></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Vendedor</th><th class="num">Envíos</th><th class="num">Cobrado (al banco)</th><th class="num">A paquetería</th><th class="num">Comisión</th><th class="num">Costo café</th><th class="num">Utilidad bruta</th></tr></thead><tbody>
        ${paqVs.map((x) => { const p = x.paq; const ub = p.cobrado - p.envio - p.comision - p.costo; return `<tr><td><b>${esc(x.nombre)}</b></td><td class="num">${p.num}</td><td class="num">${money0(p.cobrado)}</td><td class="num">−${money0(p.envio)}</td><td class="num">−${money0(p.comision)}</td><td class="num">−${money0(p.costo)}</td><td class="num"><b style="color:${ub >= 0 ? 'var(--ok)' : 'var(--err)'}">${money0(ub)}</b></td></tr>`; }).join('')}
        </tbody></table></div></div>` : ''}
      </div>
      </div>`;
    $$('[data-devolver]', box).forEach((b) => b.addEventListener('click', () => formDevolver(admins.find((a) => a.id === b.dataset.devolver))));
    $$('[data-corte]', box).forEach((b) => b.addEventListener('click', () => formCorte(admins.find((a) => a.id === b.dataset.corte))));
    animarNumeros(box);
    $$('[data-depositar]', box).forEach((b) => b.addEventListener('click', () => formDinero('deposito', { vendedor: b.dataset.depositar })));
    $$('[data-pcom]', box).forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.pcom, o = b.dataset.o, g = gpCache[id];
      if (!g) return formDinero('pago_comision', { vendedor: id, origen: o });
      formPagarPendientes(id, o, g, +(vs.find((x) => x.vendedor_id === id)?.comision_pendiente || 0));
    }));
    $$('[data-abonar]', box).forEach((b) => b.addEventListener('click', () => formDinero('pago_proveedor', { deuda: +b.dataset.abonar })));
    $$('[data-abonar-prov]', box).forEach((b) => b.addEventListener('click', () => formDinero('pago_proveedor', { prov: b.dataset.abonarProv })));
    $$('[data-op]', box).forEach((b) => b.addEventListener('click', () => formDinero(b.dataset.op)));
    $$('[data-ir-esp]', box).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); $('#cj-esp', box)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
    $$('[data-verif-cj]', box).forEach((b) => b.addEventListener('click', async () => {
      const x = espVentas.find((y) => String(y.id) === b.dataset.verifCj);
      if (x && await verificarRecibido(x.id, +x.pago_transfer + +x.extra, x.cliente)) load();
    }));
    $('#nueva-deuda', box)?.addEventListener('click', formDeuda);
    const provs = [...new Set(d.deudas.map((x) => String(x.proveedor || '').trim().toUpperCase()).filter(Boolean))];
    $$('[data-a-banco]', box).forEach((b) => b.addEventListener('click', () => {
      const x = d.deudas.find((y) => y.id === +b.dataset.aBanco);
      modal(`<h2>🏦 Cambiar a pagado por banco</h2><div class="muted">${esc(x.concepto)}</div>
        <p>Se quita la deuda de <b>${esc(x.proveedor)}</b> y se registra como pagada desde el banco: sale <b>${money0(x.monto)}</b> del banco. El stock no cambia.</p>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="okfix">Sí, se pagó por banco</button></div>`);
      $('#okfix', dlg).addEventListener('click', (e) => run(e.currentTarget, async () => {
        await API.rpc('corregir_compra', { p_deuda: x.id });
        dlg.close(); toast('Corregido: quedó pagada por banco'); load(); recargarHist();
      }));
    }));
    const cb = $('#cbanco', box);
    cb?.addEventListener('toggle', async () => {
      if (!cb.open || cb.dataset.ok) return;
      const lista = await API.rpc('compras_banco_recientes').catch((e) => { toast(e.message, true); return []; });
      cb.dataset.ok = '1';
      $('.cb-list', cb).innerHTML = lista.length ? lista.map((c) => `<div class="cb-row"><span><b>${esc(c.concepto)}</b><div class="small muted">${fecha(c.fecha)}${c.usuario ? ` · por ${esc(c.usuario)}` : ''} · ${money0(c.monto)}</div></span>
        <button type="button" class="btn btn-sm" data-a-deuda="${c.id}">Era consignación</button></div>`).join('') : '<div class="empty">No hay compras pagadas por banco</div>';
      $$('[data-a-deuda]', cb).forEach((b) => b.addEventListener('click', () => {
        const c = lista.find((y) => y.id === +b.dataset.aDeuda);
        const sug = (String(c.concepto).split(' · ').length > 2 ? String(c.concepto).split(' · ').pop() : '').trim().toUpperCase();
        modal(`<h2>🤝 Cambiar a consignación</h2><div class="muted">${esc(c.concepto)}</div>
          <p>Se regresan <b>${money0(c.monto)}</b> al banco y queda como deuda con el proveedor. El stock no cambia.</p>
          <form id="ffix"><label class="field"><span>Proveedor</span><input name="p" required list="provs-l" value="${esc(sug)}" autocomplete="off"></label>
          <datalist id="provs-l">${provs.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
          <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary">Sí, era consignación</button></div></form>`);
        $('#ffix', dlg).addEventListener('submit', (e) => { e.preventDefault(); const f = e.target; run($('.btn-primary', f), async () => {
          await API.rpc('corregir_compra', { p_dinero: c.id, p_proveedor: f.p.value });
          dlg.close(); toast('Corregido: ahora es deuda con ' + f.p.value.trim().toUpperCase()); load(); recargarHist();
        }); });
      }));
    });
    const irDeudas = () => { if (!ME?.dueno) return; const p = $('#cj-prov', box); p.open = true; p.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    $$('[data-ir=deudas]', box).forEach((b) => b.addEventListener('click', irDeudas));
    // salidas del negocio: tablero con reglas, firmas pendientes y lo que se debe de su bolsa
    CajaSalidas.tablero($('#cj-tablero', box), { gp, alCambiar: load, abrirGasto: (k) => abrirGasto(k),
      alPagar: (id, o) => formPagarPendientes(id, o, gpCache[id], +(vs.find((x) => x.vendedor_id === id)?.comision_pendiente || 0)) });
    CajaSalidas.firmas($('#cj-firmas', v), load);
    colaLuis($('#cj-luis', v));
    K = { totDebe, totPorPagar, totDeuda, gpTot, pp, pg, vs, gp, provAb, espVentas, nosDeben, nosDebenTot, admins, movs: d.movimientos || [] };
    pintarKpis(); pintarMovs();
    if (q.ir) {
      const ir = q.ir; q.ir = '';
      if (ir === 'deudas') setTimeout(irDeudas, 50);
      else if (ir === 'salidas') setTimeout(() => $('#salidas', box)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
      else if (ir === 'porpagar') setTimeout(() => $('#porpagar', box)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
  };


  const TIT = {
    deposito: ['🏧 Efectivo al banco', 'El vendedor manda al banco el efectivo de sus ventas: lo deposita o lo transfiere desde su cuenta (sale de su caja). No es una venta: queda registrado quién y cómo.'],
    pago_comision: ['🎁 Pagar comisión y extras', 'Comisiones de ventas por transferencia y extras (propinas que el cliente transfirió de más). Ese dinero cayó al banco: se paga del banco, del efectivo que trae el vendedor o del efectivo de otro vendedor (p. ej. Rola le paga a Padawan).'],
    pago_envio: ['📦 Pagar a la paquetería', 'Lo que se le debe a la paquetería por los envíos ya cobrados.'],
    gasto: ['🧾 Registrar gasto', 'Dinero que sale para operar: gasolina, bolsas, empaque, taxis…'],
    pago_proveedor: ['🤝 Pagar a proveedor', 'Abona a lo que se debe de mercancía a consignación o crédito.'],
    ingreso: ['➕ Otro ingreso', 'Dinero que entra y no es venta (aportación, préstamo…).'],
    retiro_admin: ['🏦 Préstamo personal', 'Dinero que un administrador saca del banco: préstamo (lo devuelve después), sueldo u otro retiro. Queda registrado quién lo tomó.'],
    cuadre: ['🧮 Cuadrar banco', ''],
    ajuste: ['⚖️ Ajuste de saldo', 'Corrige el saldo después de revisar el banco o contar el efectivo de un vendedor. Usa negativo para restar.'],
  };
  // Cuadrar banco (la misma ventana que usa la Bóveda)
  function formCuadre() { return formCuadreBanco(+d.banco, { alListo: () => { load(); recargarHist(); }, abrirOp: (op) => formDinero(op) }); }
  // Lo que la base mandó a Luis para aprobar (gastos_por_aprobar): hoy, préstamos que pasan del tope. Esta lista se
  // perdió al rehacer Caja el 10 dic y la campanita avisaba «1 gasto por aprobar» sin dónde aprobarlo (Luis, 14 dic).
  async function colaLuis(box) {
    if (!box) return;
    let L;
    try { L = await API.rpc('gastos_por_aprobar_lista'); } catch { box.innerHTML = ''; return; }
    if (!L?.length) { box.innerHTML = ''; return; }
    const ico = (g) => g.boton === 'prestamo' ? '🏦' : '🧾';
    box.innerHTML = `<section class="cs-firmas" aria-label="Esperan la aprobación de Luis">
      <div class="cs-firmas-h"><h2>⏳ Esperan a Luis</h2><span>${ME?.dueno ? `<b>${L.length}</b> ${L.length === 1 ? 'espera' : 'esperan'} tu aprobación` : 'Luis los aprueba o rechaza'}</span></div>
      <div class="cs-firmas-l">${L.map((g) => `<article class="cs-fc" data-g="${g.id}">
        <div class="cs-fc-i"><span class="cs-fc-e">${ico(g)}</span><div><b>${esc(g.concepto || '')} · ${money0(g.monto)}</b>
          <small>Pidió ${esc(g.solicitante)} · ${fecha(g.creado)} · ${g.cuenta === 'banco' ? 'sale del banco' : 'sale del efectivo'}</small>
          ${g.motivo_cola ? `<span class="cs-fc-r">⚠ ${esc(g.motivo_cola)}</span>` : ''}
          ${g.boton === 'prestamo' && g.cuenta === 'banco' ? `<span class="cs-fc-r">🏦 Al aprobar baja el <b>banco</b> ${money0(g.monto)}. El efectivo que trae ${esc(g.solicitante)} <b>no cambia</b>.</span>` : ''}
          ${g.boton === 'prestamo' && g.cuenta === 'banco' && /efectivo|traigo|traes|trae|en mano|cash/i.test(g.concepto || '') ? `<span class="cs-fc-r" style="color:var(--warn)">⚠️ La nota habla de efectivo, pero esto sale del banco. Si era de su efectivo, recházalo y regístralo con «💵 De su efectivo».</span>` : ''}</div></div>
        <div class="cs-fc-a">${ME?.dueno ? `${g.boton === 'renta' ? '<button type="button" class="btn btn-sm" data-gutil title="Cuando McLovin no trae efectivo de la tienda: no sale dinero del banco, se le suma a su utilidad">🧾 A la utilidad de McLovin</button>' : ''}<button type="button" class="btn btn-sm btn-primary" data-gok>✓ Aprobar</button><button type="button" class="btn btn-sm btn-ghost cs-no" data-gno>✕ Rechazar</button>` : ''}</div></article>`).join('')}</div></section>`;
    L.forEach((g) => {
      const card = $(`[data-g="${g.id}"]`, box);
      $('[data-gok]', card)?.addEventListener('click', (e) => run(e.currentTarget, async () => {
        if (!confirm(`¿Apruebas ${g.concepto} por ${money0(g.monto)}? ${g.cuenta === 'banco' ? `Sale del BANCO ahora; el efectivo de ${g.solicitante} no cambia.` : 'Se registra ahora.'}`)) return;
        await API.rpc('aprobar_gasto', { p_id: g.id }); toast(`Aprobado: ${g.concepto} · ${money0(g.monto)}`); load();
      }));
      $('[data-gutil]', card)?.addEventListener('click', (e) => run(e.currentTarget, async () => {
        if (!confirm(`¿${g.concepto} por ${money0(g.monto)} a la utilidad de McLovin? No sale dinero del banco: queda el gasto de renta y a McLovin se le suma ${money0(g.monto)} a lo que se le debe de utilidad.`)) return;
        await API.rpc('aprobar_renta_a_utilidad', { p_id: g.id }); toast(`🧾 Renta a la utilidad de McLovin · ${money0(g.monto)}`); load();
      }));
      $('[data-gno]', card)?.addEventListener('click', async () => {
        const m = await pedirTexto('✕ Rechazar', `${g.concepto} · ${money0(g.monto)}\nNo se mueve nada. ${g.solicitante} verá el motivo.`, 'Motivo', 'Rechazar');
        if (!m) return;
        try { await API.rpc('rechazar_gasto', { p_id: g.id, p_motivo: m }); toast('Rechazado: no se movió nada'); load(); } catch (e) { toast(e.message, true); }
      });
    });
  }

  // Préstamo personal (Café Seguro): sale del banco y queda como deuda del administrador hasta que lo devuelve.
  // Si no es el dueño y con este préstamo debería más del tope, la base lo manda a Luis para aprobar.
  function formRetiro() {
    const admins = adminsCache.length ? adminsCache : [{ id: ME.id, nombre: ME.nombre, usuario: ME.usuario, prestamo_pendiente: 0 }];
    const lista = ME?.dueno ? admins : admins.filter((a) => a.id === ME.id);
    if (!lista.length) return toast('Solo un administrador puede pedir un préstamo', true);
    let quien = lista.some((a) => a.id === ME.id) ? ME.id : lista[0].id;
    const debeDe = (id) => +(admins.find((a) => a.id === id)?.prestamo_pendiente || 0);
    // 14 dic (Luis): puede salir del banco o del efectivo que trae quien lo toma (prestamo_efectivo)
    const traeDe = (id) => +((d?.vendedores || []).find((x) => x.vendedor_id === id)?.en_poder || 0);
    // 18 dic (Luis): sin origen por defecto. Vicente pidió «quítalo de lo que traigo en efectivo» con «Del banco» marcado
    // (venía elegido solo) y eso habría sacado $5,000 del banco sin bajar su efectivo. Ahora se elige a propósito y la
    // burbuja #rmov dice, antes de registrar, qué cuenta baja, de cuánto a cuánto, y cuál NO se mueve.
    let origen = null;
    modal(`<h2>🏦 Préstamo personal</h2><div class="muted">Sale del banco o del efectivo que trae, y queda como deuda hasta que se devuelve.</div>
      <form id="fret">
        ${lista.length > 1 ? `<div class="field"><span>¿Quién lo toma?</span><div class="pick-row" id="rq">${lista.map((a) => `<button type="button" class="pick ${a.id === quien ? 'on' : ''}" data-q="${a.id}"><span class="mini-ava">${avatar(a)}</span>${esc(a.nombre)}<small>${+a.prestamo_pendiente ? `debe ${money0(a.prestamo_pendiente)}` : 'no debe'}</small></button>`).join('')}</div></div>` : ''}
        <div class="field"><span>¿De dónde sale?</span><div class="pick-row" id="rorg">
          <button type="button" class="pick" data-o="banco"><span class="mini-ava">🏦</span>Del banco<small id="rob"></small></button>
          <button type="button" class="pick" data-o="caja"><span class="mini-ava">💵</span>De su efectivo<small id="roc"></small></button></div></div>
        <div class="row"><label class="field"><span>¿Cuánto?</span><input name="m" type="number" min="1" step="any" inputmode="decimal" required placeholder="Ej. 1500"></label>
          <label class="field"><span>Nota <i class="muted">(opcional)</i></span><input name="c" maxlength="200" placeholder="Ej. lo devuelvo el viernes"></label></div>
        <div class="pp-aviso" id="rmov" style="display:block;line-height:1.45"></div>
        <div class="pp-aviso" id="rtope" hidden></div>
        <div class="small" id="rwarn" style="color:var(--warn)" hidden></div>
        <div class="small muted" id="rinfo"></div>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="rgo">Registrar préstamo</button></div>
      </form>`);
    const f = $('#fret', dlg);
    const pasa = () => !ME?.dueno && debeDe(quien) + (+f.m.value || 0) > TOPE_PRESTAMO + 0.005;
    const pinta = () => {
      const m = +f.m.value || 0, debe = debeDe(quien), trae = traeDe(quien), ef = origen === 'caja', bco = +d.banco || 0;
      const nom = admins.find((a) => a.id === quien)?.nombre || '';
      $('#rob', f).textContent = `hay ${money0(d.banco)}`;
      $('#roc', f).textContent = `trae ${money0(trae)}`;
      const t = $('#rtope', f);
      t.hidden = !!ME?.dueno;
      if (!ME?.dueno) t.innerHTML = pasa()
        ? (ef ? `Con este préstamo deberías <b>${money0(debe + m)}</b> (tope ${money0(TOPE_PRESTAMO)}). Del efectivo no se puede pasar del tope sin Luis. <b>No elijas «Del banco» para esto</b>: eso saca dinero del banco y tu efectivo se queda igual. Pídele a Luis que lo registre él desde tu efectivo.`
              : `⏳ Con este préstamo deberías <b>${money0(debe + m)}</b> (tope ${money0(TOPE_PRESTAMO)}). Se le manda a Luis para aprobar; el dinero no se mueve hasta entonces.`)
        : `Debes ${money0(debe)}. Puedes tomar hasta <b>${money0(Math.max(0, TOPE_PRESTAMO - debe))}</b> sin aprobación.`;
      // Burbuja: de dónde sale el dinero, de cuánto a cuánto, y qué NO se mueve.
      const mv = $('#rmov', f);
      if (!origen) mv.innerHTML = `👆 <b>Elige de dónde sale el dinero.</b> 🏦 <b>Banco</b> y 💵 <b>el efectivo que trae ${esc(nom)}</b> son cuentas distintas: solo baja la que elijas.`;
      else if (ef) mv.innerHTML = `💵 <b>Sale del efectivo que trae ${esc(nom)}</b>: ${money0(trae)} → <b>${money0(trae - m)}</b>.<br>🏦 El banco <b>no se mueve</b> (sigue en ${money0(bco)}).`;
      else mv.innerHTML = `🏦 <b>Sale del BANCO</b>: ${money0(bco)} → <b>${money0(bco - m)}</b>.<br>💵 El efectivo que trae ${esc(nom)} <b>NO baja</b>: sigue en ${money0(trae)}.<br><span class="muted">¿Querías descontarlo de lo que traes en la mano? Elige 💵 <b>De su efectivo</b>.</span>`;
      // La nota dice «efectivo / lo que traigo» pero eligió banco: es el error del 18 dic.
      const notaEf = /efectivo|traigo|traes|trae|en mano|cash/i.test(f.c.value || '');
      const w = $('#rwarn', f);
      const sinAlcance = m > 0 && m > (ef ? trae : bco);
      w.hidden = !(sinAlcance || (origen === 'banco' && notaEf));
      w.innerHTML = origen === 'banco' && notaEf
        ? `⚠️ Tu nota habla de efectivo, pero elegiste <b>Del banco</b>: así sale del banco y <b>tu efectivo no baja</b>. Si es de lo que traes, elige 💵 <b>De su efectivo</b>.`
        : ef ? `${esc(nom)} solo trae ${money0(trae)} en efectivo.` : `Ojo: es más de lo que hay en el banco según la app (${money0(bco)}).`;
      $('#rinfo', f).textContent = '';
      const b = $('#rgo', f);
      b.disabled = !origen || (ef && (m > trae + 0.005 || pasa()));
      b.textContent = !origen ? 'Elige de dónde sale' : !m ? 'Registrar préstamo'
        : pasa() && !ef ? `Pedir ${money0(m)} del banco a Luis` : `Tomar ${money0(m)} ${ef ? 'de su efectivo' : 'del banco'}`;
    };
    $$('#rorg .pick', f).forEach((b) => b.addEventListener('click', () => { origen = b.dataset.o; $$('#rorg .pick', f).forEach((y) => y.classList.toggle('on', y === b)); pinta(); }));
    $$('#rq .pick', f).forEach((b) => b.addEventListener('click', () => { quien = b.dataset.q; $$('#rq .pick', f).forEach((y) => y.classList.toggle('on', y === b)); pinta(); }));
    f.m.addEventListener('input', pinta); f.c.addEventListener('input', pinta); pinta(); f.m.focus();
    f.addEventListener('submit', (e) => { e.preventDefault(); if (!origen) return; run($('#rgo', f), async () => {
      const ef = origen === 'caja';
      const r = ef
        ? await API.rpc('prestamo_efectivo', { p_monto: +f.m.value, p_concepto: f.c.value || null, p_admin: quien })
        : await API.rpc('retiro_admin', { p_monto: +f.m.value, p_motivo: 'prestamo', p_concepto: f.c.value || null, p_admin: quien });
      dlg.close();
      toast(r?.pendiente ? `⏳ Enviado a Luis para aprobar: préstamo de ${money0(+f.m.value)}. El dinero no se mueve hasta que lo apruebe.` : `Registrado: préstamo de ${money0(+f.m.value)} · ${admins.find((a) => a.id === quien).nombre}${ef ? ' · de su efectivo' : ' · del banco'}`);
      load(); recargarHist();
    }); });
  }
  // ✂️ Corte (Luis, 15 dic): paga el préstamo con su parte de la utilidad, sin mover dinero. Doble firma y definitivo.
  async function formCorte(a) {
    let u;
    try { u = (await API.rpc('utilidad_socios')).socios.find((x) => x.id === a.id); } catch (e) { return toast(e.message, true); }
    if (!u) return toast('El corte es solo para administradores', true);
    const debe = +u.prestamo_pendiente, disp = Math.max(0, +u.disponible), todo = Math.min(debe, disp);
    if (todo <= 0) return toast(`${a.nombre} no tiene utilidad por cobrar para el corte`, true);
    modal(`<h2>✂️ Corte de préstamo</h2>
      <div class="muted">${esc(a.nombre)} paga su préstamo con su parte de la utilidad (${Math.round(+u.parte * 100)} %). No se mueve dinero: baja lo que debe y baja lo mismo su utilidad por cobrar. <b>Necesita la firma de los dos y no se puede deshacer.</b></div>
      <form id="fcorte">
        <div class="corte-nums"><div><span>Debe de préstamos</span><b>${money0(debe)}</b></div><div><span>Utilidad por cobrar</span><b>${money0(disp)}</b></div></div>
        <div class="field"><span>¿Cuánto se corta?</span><div class="pick-row" id="fcq">
          <button type="button" class="pick on" data-q="todo">Todo<small>${money0(todo)}${todo < debe ? ' · hasta donde alcanza' : ''}</small></button>
          <button type="button" class="pick" data-q="monto">Otro monto<small>tú lo escribes</small></button></div></div>
        <label class="field" id="fcm" hidden><span>Monto</span><input name="m" type="number" min="1" step="any" max="${todo}" inputmode="decimal"></label>
        <p class="corte-res" data-res></p>
        <div id="fcring"></div>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button></div></form>`);
    const f = $('#fcorte', dlg);
    let q = 'todo';
    const monto = () => (q === 'todo' ? todo : Math.round(+f.m.value * 100) / 100);
    const pinta = () => {
      const m = monto();
      $('[data-res]', f).innerHTML = m > 0 && m <= todo + 0.005
        ? `Después del corte: debe <b>${money0(debe - m)}</b> · utilidad por cobrar <b>${money0(disp - m)}</b>`
        : `Escribe un monto de $1 a ${money0(todo)}`;
    };
    $$('#fcq .pick', f).forEach((x) => x.addEventListener('click', () => {
      if (x.disabled) return;
      q = x.dataset.q; $$('#fcq .pick', f).forEach((y) => y.classList.toggle('on', y === x));
      $('#fcm', f).hidden = q !== 'monto'; if (q === 'monto') f.m.focus(); pinta();
    }));
    f.addEventListener('input', pinta);
    f.addEventListener('submit', (e) => e.preventDefault());
    $('[data-close]', f)?.addEventListener('click', () => dlg.close());
    pinta();
    $('#fcring', f).append(DobleLlave.crear({
      accion: 'corte', etiqueta: 'Firmar corte',
      validar: () => {
        const m = monto();
        if (!(m > 0 && m <= todo + 0.005)) { toast(`Escribe un monto de $1 a ${money0(todo)}`, true); return false; }
        return { p_admin: a.id, p_monto: q === 'todo' ? null : m };
      },
      firmar: async (p) => {
        const r = await API.rpc('prestamo_corte', p);
        $$('input, #fcq .pick', f).forEach((x) => { x.disabled = true; });
        const otro = (r.admins || []).filter((x) => !x.firmo).map((x) => String(x.nombre).split(' (')[0]).join(' y ');
        toast(`🔑 Firmaste el corte. Falta la firma de ${otro}: hasta entonces no cambia nada.`);
        load();
        return r;
      },
      alHecho: () => { FX.exito?.(); toast('✂️ Corte hecho: firmaron los dos'); dlg.close(); load(); recargarHist(); },
      alDesaparecer: () => { FX.error?.(); toast('El otro administrador no lo aprobó: no cambió nada', true); dlg.close(); load(); },
    }));
  }
  function formDevolver(a) {
    modal(`<h2>↩️ Devolución de préstamo</h2><div class="muted">${esc(a.nombre)} regresa al banco dinero que pidió prestado. Debe ${money0(a.prestamo_pendiente)}.</div>
      <form id="fdev"><div class="row"><label class="field"><span>¿Cuánto devolvió?</span><input name="m" type="number" min="1" step="any" max="${+a.prestamo_pendiente}" value="${+a.prestamo_pendiente}" inputmode="decimal" required></label>
        <label class="field"><span>Nota <i class="muted">(opcional)</i></span><input name="c"></label></div>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary">Registrar devolución</button></div></form>`);
    const f = $('#fdev', dlg);
    f.addEventListener('submit', (e) => { e.preventDefault(); run(f.querySelector('.btn-primary'), async () => {
      await API.rpc('devolver_prestamo', { p_monto: +f.m.value, p_admin: a.id, p_concepto: f.c.value || null });
      dlg.close(); toast(`Devolución registrada: ${money0(+f.m.value)}`); load(); recargarHist();
    }); });
  }
  // Pago mixto (como en ventas): parte del efectivo de alguien y el resto del banco
  const mixBox = (id, ef) => `<div class="row mixpago" id="${id}">
      <label class="field"><span>💵 ¿Cuánto sale del efectivo?</span><input data-efmix type="number" min="1" step="any" inputmode="decimal" value="${ef}"></label>
      <div class="field"><span>🏦 El resto sale del banco</span><div class="mix-resto" data-mixresto>—</div></div>
    </div>`;
  // Devuelve el texto de validación (o '' si está bien) y pinta el resto
  const mixPinta = (box, total, poder, nombre) => {
    const ef = +$('[data-efmix]', box).value || 0;
    const resto = Math.round((total - ef) * 100) / 100;
    let err = '';
    if (!(ef > 0)) err = 'Escribe cuánto sale del efectivo';
    else if (ef > poder + 0.005) err = `${nombre} solo trae ${money0(poder)} en efectivo`;
    else if (resto <= 0.005) err = `El efectivo debe ser menor a ${money0(total)} (si alcanza, elige "De su efectivo")`;
    $('[data-mixresto]', box).innerHTML = err ? `<span style="color:var(--warn)">${esc(err)}</span>` : `<b>${money0(resto)}</b>`;
    return { ef, resto, err };
  };
  // Pagar paquetería: por vendedor y por envío (cliente), como "Pagar comisión"
  async function formPaq(pre = {}) {
    const [lista0, gpa] = await Promise.all([API.rpc('paqueteria_pendiente').catch((e) => { toast(e.message, true); return null; }),
      API.rpc('gastos_pendientes_abiertos').catch(() => [])]);
    if (!lista0) return;
    const yaPend = new Set(gpa.filter((g) => g.tipo === 'paqueteria').flatMap((g) => (g.paq || []).map((e) => +e.venta_id)));
    const lista = lista0.filter((x) => !yaPend.has(+x.venta_id));
    // quién pudo pagarle a la paquetería de su bolsa: todos los vendedores, todos los admins y quien registra
    // (antes solo salían los vendedores con envíos por pagar y a veces faltaba justo quien pagó)
    const personas = [...new Map([...lista0.map((x) => [x.vendedor_id, { id: x.vendedor_id, nombre: x.vendedor, usuario: x.usuario }]),
      ...(d?.vendedores || []).map((x) => [x.vendedor_id, { id: x.vendedor_id, nombre: x.nombre, usuario: x.usuario }]),
      ...adminsCache.map((a) => [a.id, { id: a.id, nombre: a.nombre, usuario: a.usuario }]),
      [ME.id, { id: ME.id, nombre: ME.nombre, usuario: ME.usuario }]]).values()];
    // de su bolsa solo si no trae efectivo del negocio (si trae, se paga de ahí)
    const poderDe = (id) => +(lista0.find((x) => x.vendedor_id === id)?.en_poder ?? (d?.vendedores || []).find((x) => x.vendedor_id === id)?.en_poder ?? 0);
    let quien = '';
    if (!lista.length) return toast('No se le debe nada a la paquetería ✓', true);
    const vends = [];
    lista.forEach((x) => { let g = vends.find((y) => y.vendedor_id === x.vendedor_id); if (!g) vends.push(g = { vendedor_id: x.vendedor_id, nombre: x.vendedor, usuario: x.usuario, en_poder: +x.en_poder, comision: +x.comision_pendiente, envios: [], total: 0 }); g.envios.push(x); g.total += +x.pendiente; });
    let vend = (pre.vendedor && vends.find((g) => g.vendedor_id === pre.vendedor)) ? pre.vendedor : vends[0].vendedor_id;
    // si el vendedor trae efectivo, de entrada se le paga de ahí (lo que no alcance queda pendiente)
    const origenDef = () => (pre.origen === 'banco' || !(vends.find((x) => x.vendedor_id === vend)?.en_poder > 0) ? 'banco' : 'caja');
    let origen = origenDef(); // 'banco' | 'caja' | 'mixto'
    const g = () => vends.find((x) => x.vendedor_id === vend);
    modal(`<h2>📦 Pagar paquetería</h2><div class="muted">Envíos ya cobrados al cliente (transferencia verificada) que falta pagar. Se paga por cada envío y queda ligado a su venta.</div>
      <form id="fpaq" novalidate>
        <div class="field"><span>¿A quién se le debe?</span><div class="pick-row" id="pvend">${vends.map((x) => `<button type="button" class="pick ${x.vendedor_id === vend ? 'on' : ''}" data-v="${x.vendedor_id}"><span class="mini-ava">${avatar(x)}</span>${esc(x.nombre)}<small>${x.envios.length} ${x.envios.length === 1 ? 'envío' : 'envíos'} · ${money0(x.total)}</small></button>`).join('')}</div></div>
        <div class="field"><span>¿Qué envíos?</span><div id="penv"></div></div>
        <div id="pcom"></div>
        <div class="field"><span>¿De dónde sale?</span><div id="porig"></div></div>
        <div class="paq-tot"><span>Total a pagar</span><b id="ptot"></b></div>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary" id="pgo">Pagar</button></div>
      </form>`);
    const f = $('#fpaq', dlg);
    const sel = () => $$('[data-env]', f).filter((c) => c.checked).map((c) => +c.dataset.env);
    const total = () => {
      const env = g().envios.filter((x) => sel().includes(x.venta_id)).reduce((t, x) => t + +x.pendiente, 0);
      const com = $('#pcomchk', f)?.checked ? g().comision : 0;
      return { env, com, tot: env + com };
    };
    let mix = null;
    const pinta = () => {
      const t = total(), x = g();
      $('#ptot', f).textContent = money0(t.tot);
      // solo efectivo y no alcanza: se paga lo que trae (primero los envíos) y lo demás queda pendiente
      const sin = origen === 'caja' && t.tot > x.en_poder + 0.005;
      if (origen === 'pendiente') {
        // la comisión también se puede pagar de la bolsa de alguien, pero no de la del mismo vendedor
        const propia = t.com > 0 && quien === vend;
        const monto = t.env + (propia ? 0 : t.com);
        $('#ptot', f).textContent = money0(monto);
        $('#pgo', f).textContent = !quien ? 'Elige quién lo pagó' : monto ? `Anotar ${money0(monto)} pendiente` : 'Anotar';
        $('#pgo', f).disabled = !monto || !quien;
        $('#pwarn', f).hidden = !propia;
        if (propia) $('#pwarn', f).textContent = `${x.nombre} no puede pagarse su comisión de su bolsa: sigue como comisión pendiente. Se anotan solo los envíos.`;
        return;
      }
      const parcial = sin ? Math.round(x.en_poder * 100) / 100 : 0;
      mix = origen === 'mixto' ? mixPinta($('#pmix', f), t.tot, x.en_poder, x.nombre) : null;
      $('#pgo', f).textContent = !t.tot ? 'Pagar' : mix && !mix.err ? `Pagar ${money0(t.tot)} (💵 ${money0(mix.ef)} + 🏦 ${money0(mix.resto)})` : sin ? `Pagar ${money0(parcial)} de su efectivo` : `Pagar ${money0(t.tot)}`;
      $('#pgo', f).disabled = !t.tot || (sin && parcial <= 0) || !!(mix && mix.err);
      $('#pwarn', f).hidden = !sin;
      if (sin) $('#pwarn', f).innerHTML = `${esc(x.nombre)} trae ${money0(x.en_poder)}: se pagan ${money0(parcial)} de su efectivo y quedan <b>${money0(t.tot - parcial)}</b> pendientes para después. <button type="button" class="btn btn-sm" id="pamix">🔀 Mejor pagar el resto del banco (mixto)</button>`;
      $('#pamix', f)?.addEventListener('click', () => ponOrigen('mixto', x.en_poder));
    };
    const ponOrigen = (o, ef) => {
      origen = o;
      $$('#porow .pick', f).forEach((y) => y.classList.toggle('on', y.dataset.o === o));
      const box = $('#pmix', f);
      box.hidden = o !== 'mixto';
      $('#pquien', f).hidden = o !== 'pendiente';
      if (o === 'mixto') { const inp = $('[data-efmix]', box); inp.value = ef ?? (g().en_poder < total().tot ? g().en_poder : ''); inp.focus(); }
      pinta();
    };
    const render = () => {
      const x = g();
      $('#penv', f).innerHTML = `<div class="paq-list">${x.envios.map((e) => `<label class="paq-i"><input type="checkbox" data-env="${e.venta_id}" checked>
          <span class="paq-t"><b>Envío de ${esc(e.cliente)}${e.municipio ? ` <span class="muted">· 📍 ${esc(e.municipio)}</span>` : ''}</b><small>Venta #${String(e.venta_id).padStart(4, '0')} · ${fecha(e.fecha)} · cobrada ${money0(e.total)}</small></span><b class="paq-m">${money0(e.pendiente)}</b></label>`).join('')}</div>`;
      const sinEf = x.en_poder <= 0;
      if (sinEf && origen !== 'pendiente') origen = 'banco';
      $('#porig', f).innerHTML = `<div class="pick-row" id="porow"><button type="button" class="pick ${origen === 'banco' ? 'on' : ''}" data-o="banco"><span class="mini-ava mini-of">🏦</span>Banco<small>${money0(d.banco)}</small></button>
        <button type="button" class="pick ${origen === 'caja' ? 'on' : ''}" data-o="caja" ${sinEf ? 'disabled' : ''}><span class="mini-ava">${avatar(x)}</span>De su efectivo<small>trae ${money0(x.en_poder)}</small></button>
        <button type="button" class="pick ${origen === 'mixto' ? 'on' : ''}" data-o="mixto" ${sinEf ? 'disabled' : ''}><span class="mini-ava mini-of">🔀</span>Mixto<small>efectivo + banco</small></button>
        <button type="button" class="pick ${origen === 'pendiente' ? 'on' : ''}" data-o="pendiente"><span class="mini-ava mini-of">⏳</span>Pendiente<small>lo pagó de su bolsa</small></button></div>
        <div id="pquien" ${origen === 'pendiente' ? '' : 'hidden'}><div class="small muted" style="margin:10px 0 6px">¿Quién le pagó a la paquetería de su bolsa?</div>
          <div class="pick-row">${personas.map((p) => { const ef = poderDe(p.id); return `<button type="button" class="pick ${quien === p.id ? 'on' : ''}" data-q="${p.id}" ${ef > 0.005 ? 'disabled' : ''}><span class="mini-ava">${avatar(p)}</span>${esc(p.nombre)}${ef > 0.005 ? `<small>trae ${money0(ef)} · que pague de ahí</small>` : ''}</button>`; }).join('')}</div>
          <div class="small muted" style="margin-top:6px">Los envíos${x.comision > 0 ? ' y la comisión (si la marcas arriba)' : ''} quedan como pendiente y se le reembolsan después. Solo se puede si no trae efectivo del negocio.</div></div>
        <div class="small" id="pwarn" style="color:var(--warn);margin-top:8px" hidden></div>
        ${mixBox('pmix', x.en_poder > 0 && x.en_poder < x.total ? x.en_poder : '')}`;
      const box = $('#pmix', f); box.hidden = origen !== 'mixto';
      $('[data-efmix]', box).addEventListener('input', pinta);
      $('#pcom', f).innerHTML = x.comision > 0 ? `<label class="paq-com"><input type="checkbox" id="pcomchk"> <span>Pagar también su comisión y extras pendientes <b>${money0(x.comision)}</b></span></label>` : '';
      $$('[data-env]', f).forEach((c) => c.addEventListener('change', pinta));
      $('#pcomchk', f)?.addEventListener('change', pinta);
      $$('#porow .pick', f).forEach((b) => b.addEventListener('click', () => { if (!b.disabled) ponOrigen(b.dataset.o); }));
      $$('#pquien [data-q]', f).forEach((b) => b.addEventListener('click', () => { quien = b.dataset.q; $$('#pquien [data-q]', f).forEach((y) => y.classList.toggle('on', y === b)); pinta(); }));
      pinta();
    };
    $$('#pvend .pick', f).forEach((b) => b.addEventListener('click', () => { vend = b.dataset.v; origen = origenDef(); $$('#pvend .pick', f).forEach((y) => y.classList.toggle('on', y === b)); render(); }));
    render();
    f.addEventListener('submit', (e) => { e.preventDefault(); const t = total(); const ids = sel(); run($('#pgo', f), async () => {
      if (origen === 'pendiente') {
        const nom = personas.find((p) => p.id === quien)?.nombre;
        let env = 0, com = 0;
        if (ids.length) env = +(await API.rpc('registrar_pago_pendiente', { p_persona: quien, p_tipo: 'paqueteria', p_paq: ids })).monto;
        if (t.com > 0 && quien !== vend) {
          try { com = +(await API.rpc('registrar_pago_pendiente', { p_persona: quien, p_tipo: 'comision', p_monto: t.com, p_paq: { vendedor_id: vend } })).monto; }
          catch (err) {
            dlg.close(); load(); recargarHist();
            if (!ids.length) throw err;
            return toast(`Envíos anotados ✓, pero la comisión no: ${err.message}`, true);
          }
        }
        dlg.close(); FX.exito();
        toast(`Anotado: ${nom} pagó de su bolsa ${[env && `${money0(env)} de paquetería`, com && `${money0(com)} de comisión de ${g().nombre}`].filter(Boolean).join(' y ')} · se le reembolsa después`);
        load(); recargarHist();
        return;
      }
      // cuánto efectivo va a los envíos y cuánto a la comisión (el efectivo se usa primero en los envíos)
      const soloEf = origen === 'caja';
      const ef = origen === 'banco' ? 0 : soloEf ? Math.min(t.tot, Math.round(g().en_poder * 100) / 100) : mix.ef;
      const efEnv = Math.min(ef, t.env), efCom = Math.round((ef - efEnv) * 100) / 100;
      // solo efectivo: lo que no alcance queda pendiente (no se toca el banco)
      const como = (efx, monto) => (soloEf ? ['caja', efx >= monto - 0.005 ? null : efx] : efx <= 0.005 ? ['banco', null] : efx >= monto - 0.005 ? ['caja', null] : ['mixto', efx]);
      const pagaEnv = ids.length && !(soloEf && efEnv <= 0.005);
      const comMonto = soloEf ? efCom : t.com;
      if (pagaEnv) { const [c, x] = como(efEnv, t.env); await API.rpc('pagar_paqueteria', { p_ventas_json: ids, p_cuenta: c, p_efectivo: x }); }
      if (comMonto > 0.005) {
        const [c] = como(efCom, t.com);
        try { await API.rpc('registrar_dinero', { p_tipo: 'pago_comision', p_cuenta: c, p_monto: comMonto, p_concepto: null, p_vendedor: vend, p_efectivo: c === 'mixto' ? efCom : null }); }
        catch (err) {
          dlg.close(); load(); recargarHist();
          if (!ids.length) throw err;
          return toast(`Envíos pagados ✓, pero la comisión no se pudo pagar: ${err.message}`, true);
        }
      }
      FX.caja();
      dlg.close(); toast(`Pagado ${money0(t.tot)}${ids.length ? ` · ${ids.length} ${ids.length === 1 ? 'envío' : 'envíos'}` : ''}${t.com ? ' + comisión' : ''}${origen === 'mixto' ? ` · 💵 ${money0(ef)} + 🏦 ${money0(t.tot - ef)}` : ''}`); load(); recargarHist();
    }); });
  }
  const abrirGasto = (boton = '') => CajaSalidas.formGasto(d, { boton: boton === 'otro' ? 'insumos' : boton, alCambiar: load });
  function formDinero(tipo, pre = {}) {
    if (!d) return toast('Espera un segundo, todavía se están cargando los saldos', true);
    if (tipo === 'gasto') return abrirGasto(pre.boton || '');
    if (tipo === 'pago_envio') return formPaq(pre);
    if (tipo === 'retiro_admin') return formRetiro(pre);
    if (tipo === 'cuadre') return formCuadre();
    const [tit, desc] = TIT[tipo];
    const vs = d.vendedores;
    if (pre.vendedor && !vs.some((x) => x.vendedor_id === pre.vendedor)) pre.vendedor = null;
    const abiertas = d.deudas.filter((x) => +x.saldo > 0);
    const conPend = vs.filter((x) => +x.comision_pendiente > 0);
    if (tipo === 'pago_proveedor' && !abiertas.length) return toast('No hay deudas con proveedores. Regístrala al meter mercancía al almacén o con "+ Deuda".', true);
    if (tipo === 'deposito' && !vs.some((x) => +x.en_poder > 0)) return toast('Ningún vendedor trae efectivo ahora', true);
    if (tipo === 'pago_comision' && !conPend.length) return toast('No se le debe comisión a nadie ✓', true);
    if (tipo === 'pago_envio' && !+d.por_pagar.paqueteria) return toast('No se le debe nada a la paquetería ✓', true);
    // origen: 'banco' o el id de un vendedor (su efectivo)
    let vend = pre.vendedor || (tipo === 'deposito' ? vs.find((x) => +x.en_poder > 0)?.vendedor_id : tipo === 'pago_comision' ? conPend[0].vendedor_id : '');
    // comisión: si el vendedor trae efectivo, de entrada se descuenta de ahí
    const comDef = () => (pre.origen === 'banco' || !(+(vs.find((x) => x.vendedor_id === vend)?.en_poder || 0) > 0) ? 'banco' : vend);
    let origen = tipo === 'deposito' ? vend : tipo === 'pago_comision' ? comDef() : 'banco';
    // abono a toda la cuenta de un proveedor: deuda = 'p:NOMBRE' (se reparte de la compra más vieja a la más nueva)
    const provKey = (x) => String(x.proveedor || '').trim().toUpperCase();
    const cuentas = [];
    abiertas.forEach((x) => { const k = provKey(x); let c = cuentas.find((y) => y.k === k); if (!c) cuentas.push(c = { k, nombre: x.proveedor, n: 0, saldo: 0 }); c.n++; c.saldo += +x.saldo; });
    const esCuenta = (v) => String(v).startsWith('p:');
    let deuda = pre.prov ? 'p:' + pre.prov : pre.deuda || abiertas[0]?.id;
    const vx = (id) => vs.find((x) => x.vendedor_id === id);
    const conceptoReq = ['ingreso', 'ajuste'].includes(tipo);
    const sugerido = () => {
      if (tipo === 'deposito') return +(vx(vend)?.en_poder || 0);
      if (tipo === 'pago_comision') { const p = +(vx(vend)?.comision_pendiente || 0); return ['banco', 'mixto', 'pendiente'].includes(origen) ? p : Math.min(p, +(vx(origen)?.en_poder || 0)); }
      if (tipo === 'pago_envio') return +d.por_pagar.paqueteria;
      if (tipo === 'pago_proveedor') return esCuenta(deuda) ? +(cuentas.find((c) => 'p:' + c.k === deuda)?.saldo || 0) : +(abiertas.find((x) => x.id === +deuda)?.saldo || 0);
      return '';
    };
    const pickVend = (lista, sub) => `<div class="pick-row" id="dvend">${lista.map((x) => `<button type="button" class="pick ${vend === x.vendedor_id ? 'on' : ''}" data-v="${x.vendedor_id}"><span class="mini-ava">${avatar(x)}</span>${esc(x.nombre)}<small>${sub(x)}</small></button>`).join('')}</div>`;
    // mixto: parte del efectivo de alguien (mixVend) y el resto del banco
    const puedeMix = ['pago_comision', 'pago_proveedor'].includes(tipo);
    // comisión: de su efectivo o del efectivo de cualquier otro vendedor que traiga (p. ej. Rola le paga a Padawan)
    const otrosConEf = () => vs.filter((x) => x.vendedor_id !== vend && +x.en_poder > 0);
    const conEf = () => (tipo === 'pago_comision' ? [vx(vend), ...otrosConEf()] : vs).filter((x) => x && +x.en_poder > 0);
    let mixVend = '';
    // pago a proveedor pendiente: lo pagó alguien de su bolsa (vendedor o admin) y se le reembolsa después
    const personas = [...vs.map((x) => ({ id: x.vendedor_id, nombre: x.nombre, usuario: x.usuario, en_poder: +x.en_poder || 0 })),
      ...adminsCache.filter((a) => !vs.some((x) => x.vendedor_id === a.id)).map((a) => ({ id: a.id, nombre: a.nombre, usuario: a.usuario, en_poder: 0 }))];
    let quien = '';
    // comisión de su bolsa: la paga otra persona (no el mismo vendedor) y solo si no trae efectivo del negocio
    const esCom = tipo === 'pago_comision';
    const pickQuien = () => origen !== 'pendiente' ? '' : `<div class="small muted" style="margin:10px 0 6px">¿Quién lo pagó de su bolsa?</div>
      <div class="pick-row" id="dquien">${personas.filter((x) => !esCom || x.id !== vend).map((x) => { const ef = esCom && x.en_poder > 0.005; return `<button type="button" class="pick ${quien === x.id ? 'on' : ''}" data-q="${x.id}" ${ef ? 'disabled' : ''}><span class="mini-ava">${avatar(x)}</span>${esc(x.nombre)}${ef ? `<small>trae ${money0(x.en_poder)} · que pague de ahí</small>` : ''}</button>`; }).join('')}</div>
      <div class="small muted" style="margin-top:6px">${esCom ? `Queda como pendiente y se le reembolsa después; a ${esc(vx(vend)?.nombre || 'el vendedor')} ya no se le debe esa comisión. Solo si no trae efectivo del negocio.` : 'Queda como pendiente junto a sus comisiones. Cuenta como gasto el día que se le pague.'}</div>`;
    const pickOrigen = () => {
      const lista = tipo === 'pago_comision' ? [vx(vend), ...otrosConEf()].filter(Boolean) : vs;
      const entra = ['ingreso', 'ajuste'].includes(tipo);
      const mixOk = puedeMix && conEf().length > 0;
      if (origen === 'mixto' && !mixOk) origen = 'banco';
      if (origen === 'mixto' && !conEf().some((x) => x.vendedor_id === mixVend)) mixVend = conEf()[0].vendedor_id;
      return `<div class="pick-row" id="dorig">${['pago_proveedor', 'pago_comision'].includes(tipo) ? `<button type="button" class="pick ${origen === 'pendiente' ? 'on' : ''}" data-o="pendiente"><span class="mini-ava mini-of">⏳</span>Pendiente<small>lo pagó de su bolsa</small></button>` : ''}<button type="button" class="pick ${origen === 'banco' ? 'on' : ''}" data-o="banco"><span class="mini-ava mini-of">🏦</span>Banco<small>${money0(d.banco)}</small></button>
        ${lista.map((x) => `<button type="button" class="pick ${origen === x.vendedor_id ? 'on' : ''}" data-o="${x.vendedor_id}" ${!entra && +x.en_poder <= 0 ? 'disabled' : ''}><span class="mini-ava">${avatar(x)}</span>${tipo === 'pago_comision' && x.vendedor_id === vend ? 'De su efectivo' : `Efectivo de ${esc(x.nombre)}`}<small>trae ${money0(x.en_poder)}</small></button>`).join('')}
        ${puedeMix ? `<button type="button" class="pick ${origen === 'mixto' ? 'on' : ''}" data-o="mixto" ${mixOk ? '' : 'disabled'}><span class="mini-ava mini-of">🔀</span>Mixto<small>efectivo + banco</small></button>` : ''}</div>
        ${pickQuien()}
        <div class="small" id="dwarn" style="color:var(--err);margin-top:8px" hidden></div>
        ${puedeMix ? `<div id="dmixw" ${origen === 'mixto' ? '' : 'hidden'}>
          ${conEf().length > 1 ? `<div class="small muted" style="margin:10px 0 6px">¿Efectivo de quién?</div><div class="pick-row" id="dmixv">${conEf().map((x) => `<button type="button" class="pick ${mixVend === x.vendedor_id ? 'on' : ''}" data-mv="${x.vendedor_id}"><span class="mini-ava">${avatar(x)}</span>${esc(x.nombre)}<small>trae ${money0(x.en_poder)}</small></button>`).join('')}</div>` : ''}
          ${mixBox('dmix', '')}</div>` : ''}`;
    };
    modal(`<h2>${tit}</h2><div class="muted">${desc}</div>
      <form id="fdin">
        ${tipo === 'deposito' ? `<div class="field"><span>¿Quién lo mandó al banco?</span>${pickVend(vs, (x) => `trae ${money0(x.en_poder)}`)}</div>
          <div class="field"><span>¿Cómo llegó al banco?</span><div class="seg" id="dmet"><button type="button" class="${pre.metodo === 'transferencia' ? '' : 'on'}" data-m="deposito">🏧 Depósito</button><button type="button" class="${pre.metodo === 'transferencia' ? 'on' : ''}" data-m="transferencia">📲 Transferencia</button></div></div>` : ''}
        ${tipo === 'pago_comision' ? `<div class="field"><span>¿A quién?</span>${pickVend(conPend, (x) => `se le deben ${money0(x.comision_pendiente)}`)}</div>` : ''}
        ${tipo === 'pago_proveedor' ? `<label class="field"><span>¿A quién le abonas?</span><select name="deuda">${cuentas.some((c) => c.n > 1) ? `<optgroup label="Toda la cuenta">${cuentas.filter((c) => c.n > 1).map((c) => `<option value="p:${esc(c.k)}" ${'p:' + c.k === deuda ? 'selected' : ''}>${esc(c.nombre)} · toda la cuenta (${c.n} compras) — se le debe ${money0(c.saldo)}</option>`).join('')}</optgroup><optgroup label="Una compra">` : ''}${abiertas.map((x) => `<option value="${x.id}" ${!esCuenta(deuda) && x.id === +deuda ? 'selected' : ''}>${esc(x.proveedor)} · ${esc(x.concepto)} — resta ${money0(x.saldo)}</option>`).join('')}${cuentas.some((c) => c.n > 1) ? '</optgroup>' : ''}</select></label>
          <div class="small muted" id="dcuenta" ${esCuenta(deuda) ? '' : 'hidden'} style="margin:-4px 0 10px">El abono se reparte solo entre sus compras, de la más vieja a la más nueva.</div>` : ''}
        ${tipo !== 'deposito' ? `<div class="field"><span>${['ingreso'].includes(tipo) ? '¿A dónde entra?' : tipo === 'ajuste' ? '¿Qué saldo corriges?' : '¿De dónde sale?'}</span><div id="dorig-w">${pickOrigen()}</div></div>` : ''}
        <label class="field"><span>Monto</span><input name="m" type="number" step="any" ${tipo === 'ajuste' ? '' : 'min="0.01"'} required inputmode="decimal" class="input-big" value="${sugerido()}"></label>
        <label class="field"><span>Concepto${conceptoReq ? '' : ' <i class="muted">(opcional)</i>'}</span><input name="c" ${conceptoReq ? 'required' : ''} maxlength="200" placeholder="${tipo === 'deposito' ? 'Ej. depósito en OXXO' : ''}"></label>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary">Guardar</button></div>
      </form>`);
    const f = $('#fdin', dlg);
    let mix = null;
    const btnG = $('.btn-primary', f);
    const pintaMix = () => {
      const monto = +f.m.value || 0;
      const w = $('#dwarn', dlg);
      const vo = !['banco', 'mixto', 'pendiente'].includes(origen) ? vx(origen) : null;
      const sale = !['ingreso', 'ajuste', 'deposito'].includes(tipo);
      const sin = !!(vo && sale && monto > +vo.en_poder + 0.005);
      mix = origen === 'mixto' ? mixPinta($('#dmix', dlg), monto, +(vx(mixVend)?.en_poder || 0), vx(mixVend)?.nombre || '') : null;
      if (w) {
        w.hidden = !sin;
        if (sin) {
          w.innerHTML = `${esc(vo.nombre)} solo trae ${money0(vo.en_poder)} en efectivo. <button type="button" class="btn btn-sm" id="dsolo">💵 Pagar solo sus ${money0(vo.en_poder)}</button>${puedeMix ? ` <button type="button" class="btn btn-sm" id="damix">🔀 Sus ${money0(vo.en_poder)} y el resto del banco</button>` : ''}`;
          $('#dsolo', dlg)?.addEventListener('click', () => { f.m.value = +vo.en_poder; pintaMix(); });
          $('#damix', dlg)?.addEventListener('click', () => { mixVend = vo.vendedor_id; ponOrigen('mixto', +vo.en_poder); });
        }
      }
      btnG.disabled = sin;
      btnG.textContent = mix && !mix.err ? `Guardar (💵 ${money0(mix.ef)} + 🏦 ${money0(mix.resto)})` : 'Guardar';
    };
    const ponOrigen = (o, ef) => {
      origen = o;
      if (tipo === 'pago_comision') f.m.value = sugerido();
      $('#dorig-w', dlg).innerHTML = pickOrigen(); bindOrigen();
      if (o === 'mixto') { const inp = $('#dmix [data-efmix]', dlg); inp.value = ef ?? (+(vx(mixVend)?.en_poder || 0) < (+f.m.value || 0) ? +vx(mixVend).en_poder : ''); inp.focus(); }
      pintaMix();
    };
    const bindOrigen = () => {
      $$('#dorig .pick', dlg).forEach((x) => x.addEventListener('click', () => { if (!x.disabled) ponOrigen(x.dataset.o); }));
      $$('#dmixv .pick', dlg).forEach((x) => x.addEventListener('click', () => { mixVend = x.dataset.mv; ponOrigen('mixto'); }));
      $$('#dquien .pick', dlg).forEach((x) => x.addEventListener('click', () => { quien = x.dataset.q; $$('#dquien .pick', dlg).forEach((y) => y.classList.toggle('on', y === x)); }));
      $('#dmix [data-efmix]', dlg)?.addEventListener('input', pintaMix);
    };
    bindOrigen();
    f.m.addEventListener('input', pintaMix);
    let metodoDep = pre.metodo === 'transferencia' ? 'transferencia' : 'deposito';
    $$('#dmet button', dlg).forEach((x) => x.addEventListener('click', () => { metodoDep = x.dataset.m; $$('#dmet button', dlg).forEach((y) => y.classList.toggle('on', y === x)); }));
    $$('#dvend .pick', dlg).forEach((x) => x.addEventListener('click', () => {
      vend = x.dataset.v; $$('#dvend .pick', dlg).forEach((y) => y.classList.toggle('on', y === x));
      if (tipo === 'deposito') origen = vend;
      if (tipo === 'pago_comision') { if (quien === vend) quien = ''; origen = comDef(); $('#dorig-w', dlg).innerHTML = pickOrigen(); bindOrigen(); }
      f.m.value = sugerido(); pintaMix();
    }));
    f.deuda?.addEventListener('change', () => { deuda = esCuenta(f.deuda.value) ? f.deuda.value : +f.deuda.value; $('#dcuenta', dlg).hidden = !esCuenta(deuda); f.m.value = sugerido(); pintaMix(); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (mix?.err) { $('#dmix [data-efmix]', dlg).focus(); return toast(mix.err, true); }
      if (origen === 'pendiente' && !quien) return toast('Elige quién lo pagó de su bolsa', true);
      await run($('.btn-primary', f), async () => {
        if (tipo === 'pago_proveedor' && origen === 'pendiente') {
          const prov = esCuenta(deuda) ? cuentas.find((y) => 'p:' + y.k === deuda).k : provKey(abiertas.find((x) => x.id === +deuda) || {});
          await API.rpc('registrar_pago_pendiente', { p_persona: quien, p_tipo: 'proveedor', p_monto: +f.m.value, p_proveedor: prov, p_concepto: f.c.value || null });
          dlg.close(); FX.exito();
          toast(`Anotado: ${personas.find((x) => x.id === quien)?.nombre} le pagó a ${prov} de su bolsa · se le reembolsa después`); load(); recargarHist();
          return;
        }
        if (tipo === 'pago_comision' && origen === 'pendiente') {
          const r = await API.rpc('registrar_pago_pendiente', { p_persona: quien, p_tipo: 'comision', p_monto: +f.m.value, p_paq: { vendedor_id: vend }, p_concepto: f.c.value || null });
          dlg.close(); FX.exito();
          toast(`Anotado: ${personas.find((x) => x.id === quien)?.nombre} le pagó a ${vx(vend)?.nombre} ${money0(r.monto)} de comisión de su bolsa · se le reembolsa después`); load(); recargarHist();
          return;
        }
        const esMix = origen === 'mixto';
        const enCaja = !esMix && origen !== 'banco';
        const pagador = esMix ? mixVend : enCaja ? origen : null;
        if (tipo === 'pago_comision' && pagador && pagador !== vend) {
          await API.rpc('pagar_comision_otro_efectivo', { p_vendedor: vend, p_pagador: pagador, p_monto: +f.m.value, p_efectivo: esMix ? mix.ef : +f.m.value, p_concepto: f.c.value || null });
          dlg.close(); FX.caja();
          toast(`Comisión pagada a ${vx(vend).nombre} con efectivo de ${vx(pagador).nombre}`); load(); recargarHist();
          return;
        }
        if (tipo === 'pago_proveedor' && esCuenta(deuda)) {
          const c = cuentas.find((y) => 'p:' + y.k === deuda);
          const r = await API.rpc('abonar_proveedor', { p_proveedor: c.k, p_cuenta: esMix ? 'mixto' : enCaja ? 'caja' : 'banco', p_monto: +f.m.value,
            p_concepto: f.c.value || null, p_vendedor: esMix ? mixVend : enCaja ? origen : null, p_efectivo: esMix ? mix.ef : null });
          dlg.close(); FX.caja();
          toast(+r.resta > 0 ? `Abonado ${money0(+f.m.value)} a ${c.nombre} · se le deben ${money0(r.resta)}` : `¡Cuenta de ${c.nombre} pagada!`);
          load(); recargarHist();
          return;
        }
        const concDep = tipo === 'deposito' && !f.c.value.trim() && metodoDep === 'transferencia' ? `${vx(vend)?.nombre || ''} transfirió su efectivo al banco` : f.c.value;
        await API.rpc('registrar_dinero', { p_tipo: tipo, p_cuenta: esMix ? 'mixto' : enCaja ? 'caja' : 'banco', p_monto: +f.m.value, p_concepto: concDep,
          p_vendedor: tipo === 'pago_comision' ? vend : esMix ? mixVend : enCaja ? origen : null, p_categoria: null, p_deuda: tipo === 'pago_proveedor' ? +deuda : null,
          p_beneficiario: null, p_efectivo: esMix ? mix.ef : null });
        dlg.close();
        if (['deposito', 'pago_proveedor', 'pago_comision', 'pago_envio'].includes(tipo)) FX.caja(); else FX.exito();
        toast('Movimiento registrado'); load(); recargarHist();
      });
    });
    pintaMix();
    f.m.focus(); f.m.select();
  }
  function formPagarPendientes(id, o, g, com) {
    const caja = o === 'caja';
    const falta = caja && g.m > g.en_poder + 0.005;
    modal(`<h2>⏳ Pagos pendientes de ${esc(g.nombre)}</h2>
      <div class="muted">Los pagó de su bolsa. Al reembolsárselos se registran ${caja ? 'de su efectivo' : 'del banco'}: los gastos como gasto, los abonos al proveedor como abono, los envíos como pago a paquetería y las comisiones como pago de comisión del vendedor.</div>
      <div class="pp-list" style="margin:12px 0">${g.items.map((x) => `<div class="pp"><span class="mini-ava mini-of">${catGasto(x.categoria)[1]}</span>
        <div><b>${esc(x.concepto)}</b><div class="small muted">${new Date(x.creado).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}${x.beneficiario ? ' · a ' + esc(x.beneficiario) : ''}${x.registro ? ' · lo anotó ' + esc(x.registro) : ''}</div></div>
        <b class="pp-m">${money0(x.monto)}</b>
        <div class="pp-b"><button type="button" class="btn btn-sm" data-gpx="${x.id}">Quitar</button></div></div>`).join('')}</div>
      ${falta ? `<div class="small" style="color:var(--err)">${esc(g.nombre)} solo trae ${money0(g.en_poder)} en efectivo. Págalo del banco.</div>` : ''}
      ${com ? `<div class="small muted" style="margin-top:8px">Después se abre el pago de sus comisiones (${money0(com)}).</div>` : ''}
      <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button>
        <button type="button" class="btn btn-primary" id="gpok" ${falta ? 'disabled' : ''}>${caja ? '💵' : '🏦'} Pagar ${money0(g.m)}</button></div>`);
    $$('[data-gpx]', dlg).forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('¿Quitar este gasto pendiente? Se quita de la lista sin registrar ningún pago.')) return;
      await run(b, async () => { await API.rpc('cancelar_gasto_pendiente', { p_id: +b.dataset.gpx }); dlg.close(); toast('Gasto pendiente quitado'); load(); });
    }));
    $('#gpok', dlg).addEventListener('click', async (e) => {
      await run(e.currentTarget, async () => {
        const r = await API.rpc('pagar_gastos_pendientes', { p_persona: id, p_cuenta: caja ? 'caja' : 'banco' });
        dlg.close(); FX.caja();
        toast(`Reembolsados ${money0(r.total)} a ${g.nombre}`);
        await load(); recargarHist();
        if (com) formDinero('pago_comision', { vendedor: id, origen: o });
      });
    });
  }
  function formDeuda() {
    modal(`<h2>🤝 Nueva deuda con proveedor</h2><div class="muted">Para algo que se compró a crédito fuera del almacén. (La mercancía a consignación se registra sola al meterla al almacén.)</div>
      <form id="fdeu"><label class="field"><span>Proveedor</span><input name="p" required></label>
      <label class="field"><span>Concepto</span><input name="c" required placeholder="Ej. 500 bolsas impresas"></label>
      <label class="field"><span>Monto</span><input name="m" type="number" min="0.01" step="any" required class="input-big"></label>
      <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary">Guardar</button></div></form>`);
    $('#fdeu', dlg).addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target;
      await run($('.btn-primary', f), async () => {
        const r = await API.rpc('registrar_deuda', { p_proveedor: f.p.value, p_concepto: f.c.value, p_monto: +f.m.value });
        dlg.close(); toast(r?.pendiente ? (r.mensaje || 'Proveedor nuevo: espera la firma de los dos administradores') : 'Deuda registrada'); load(); recargarHist();
      });
    });
  }
  $$('.cj-acc [data-op]', v).forEach((b) => b.addEventListener('click', () => { FX.tap(); formDinero(b.dataset.op); }));
  await load();
  // al revertir un gasto desde el panel, se recalculan los saldos
  const onRev = () => { if (!document.body.contains(v)) return document.removeEventListener('gasto-revertido', onRev); load(); recargarHist(); };
  document.addEventListener('gasto-revertido', onRev);
  if (q.op && TIT[q.op]) formDinero(q.op, { vendedor: q.v, origen: q.o, metodo: q.m, boton: q.b });
};
