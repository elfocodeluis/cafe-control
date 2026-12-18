/* =====================================================================
   CONTROLES DEL ALMACÉN (D-17, auditoría recarga 2 · migración 20261212_0900)
   🎁 Regalo y 🔄 Cambio por defecto (con doble llave), 📋 Conteo cada 15 días
   (almacén y cada bolsa por separado) y la lista de piezas malas por reclamar.
   ===================================================================== */
(function () {
  const DIAS = 15;
  const diasDesde = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : null);
  const optsProd = (alm) => alm.productos.filter((p) => +p.stock > 0)
    .map((p) => `<option value="${p.id}">${esc(p.sku)} · hay ${cant(p.stock, p.modo)}</option>`).join('');
  const unidadDe = (alm, id) => (alm.productos.find((p) => p.id === +id)?.modo === 'piezas' ? 'Piezas' : 'Gramos');

  function regalo(alm) {
    modal(`<h2>🎁 Regalo</h2><div class="muted">Producto que sale del almacén sin venta: muestras, cortesías. 🔑 Sale cuando firman los dos administradores.</div>
      <form id="freg">
        <label class="field"><span>Producto</span><select name="p" required><option value="">Elige…</option>${optsProd(alm)}</select></label>
        <label class="field"><span id="regu">Cantidad</span><input name="c" type="number" step="any" min="0" required inputmode="decimal"></label>
        <label class="field"><span>¿A quién se le regaló?</span><input name="a" required minlength="3" placeholder="Ej. muestra para el cliente nuevo de la Roma"></label>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary">Proponer regalo</button></div>
      </form>`);
    const f = $('#freg', dlg);
    f.p.addEventListener('change', () => { $('#regu', dlg).textContent = unidadDe(alm, f.p.value); });
    f.addEventListener('submit', (e) => { e.preventDefault(); run($('.btn-primary', f), async () => {
      await API.rpc('proponer_salida', { p_tipo: 'regalo', p_producto: +f.p.value, p_cantidad: +f.c.value, p_para: f.a.value });
      dlg.close(); route();
    }); });
  }

  function cambio(alm) {
    modal(`<h2>🔄 Cambio por defecto</h2><div class="muted">Un cliente regresa algo que salió malo y se le da otro. La pieza mala queda anotada para reclamarla al proveedor. 🔑 Sale cuando firman los dos administradores.</div>
      <form id="fcam">
        <label class="field"><span>Número de la venta de lo que salió malo</span><input name="v" type="number" min="1" step="1" required inputmode="numeric" placeholder="Ej. 366"></label>
        <label class="field"><span>¿Qué salió malo?</span><input name="m" required minlength="3" placeholder="Ej. DRAN-K no carga"></label>
        <label class="field"><span>¿Qué se le dio a cambio?</span><select name="p" required><option value="">Elige…</option>${optsProd(alm)}</select></label>
        <label class="field"><span id="camu">Cantidad</span><input name="c" type="number" step="any" min="0" required inputmode="decimal"></label>
        <label class="field"><span>Nota (opcional)</span><input name="n" placeholder="Ej. la pieza mala la guarda Vicente"></label>
        <label class="field"><span>WhatsApp del cliente (para avisarle del envío)</span><input name="t" type="tel" inputmode="tel" placeholder="Sale solo al escribir la venta"></label>
        <div class="muted small">📦 El envío del cambio cuesta <b>$100</b> y el cliente se lo paga en efectivo a quien se lo entregue.</div>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary">Proponer cambio</button></div>
      </form>`);
    const f = $('#fcam', dlg);
    f.p.addEventListener('change', () => { $('#camu', dlg).textContent = unidadDe(alm, f.p.value); });
    // La venta de lo que salió malo trae el nombre y el WhatsApp del cliente (últimos 6 meses).
    let venta = null;
    f.v.addEventListener('change', async () => {
      venta = null;
      const id = +f.v.value;
      if (!id) return;
      const hoy = new Date();
      const vs = await API.rpc('ventas_de', { p_desde: new Date(hoy - 183 * 86400000).toISOString(), p_hasta: new Date(+hoy + 86400000).toISOString(), p_vendedor: null, p_pendientes: false }).catch(() => []);
      venta = (Array.isArray(vs) ? vs : []).find((x) => +x.id === id) || null;
      if (venta?.telefono && !f.t.value) f.t.value = venta.telefono;
    });
    f.addEventListener('submit', (e) => { e.preventDefault(); run($('.btn-primary', f), async () => {
      await API.rpc('proponer_salida', { p_tipo: 'cambio', p_producto: +f.p.value, p_cantidad: +f.c.value, p_para: f.n.value, p_venta: +f.v.value, p_malo: f.m.value });
      const prod = alm.productos.find((p) => p.id === +f.p.value)?.sku || 'tu producto';
      const tel = String(f.t.value || '').replace(/\D/g, '').slice(-10);
      const nom = String(venta?.cliente || '').trim().split(/\s+/)[0] || '';
      const txt = `Hola${nom ? ` ${nom}` : ''} 👋 Te escribimos de Café por tu compra #${+f.v.value}. Ya preparamos tu cambio (${prod}) por lo que salió mal. `
        + 'El envío del cambio cuesta $100 y se lo pagas en efectivo a quien te lo entregue. ¡Gracias por avisarnos! ☕';
      modal(`<h2>🔄 Cambio propuesto</h2><div class="muted">🔑 Sale del almacén cuando firme el otro administrador.</div>
        <p>Avísale al cliente que el envío cuesta <b>$100</b> y que se los paga en efectivo a quien se lo entregue.</p>
        ${tel.length === 10 ? `<p><a class="btn btn-primary" target="_blank" rel="noopener" href="https://wa.me/52${tel}?text=${encodeURIComponent(txt)}">📲 Avisar al cliente por WhatsApp</a></p>`
          : '<p class="muted small">No hay WhatsApp del cliente: copia el mensaje y mándaselo tú.</p>'}
        <textarea readonly rows="4" style="width:100%">${esc(txt)}</textarea>
        <div class="modal-actions"><button type="button" class="btn" data-close>Listo</button></div>`);
      route();
    }); });
  }

  async function conteo(alm, est) {
    const lugares = [{ id: '', nombre: 'Almacén', ult: est.almacen }, ...alm.vendedores.map((x) => ({ id: x.id, nombre: x.nombre, ult: (est.bolsas.find((b) => b.vendedor_id === x.id) || {}).ultimo }))];
    modal(`<h2>📋 Conteo</h2><div class="muted">Cuenta lo que hay de verdad y escríbelo. Lo que no coincida en el almacén queda como ajuste «Conteo físico» con doble firma; en una bolsa solo se anota para revisarlo entre los dos.</div>
      <div class="field"><span>¿Qué cuentas?</span><div class="chips" id="cnt-l">${lugares.map((l, i) => `<button type="button" class="chip ${i ? '' : 'on'}" data-l="${l.id}">${esc(l.nombre)} <small class="muted">${l.ult ? `hace ${diasDesde(l.ult)} d` : 'nunca'}</small></button>`).join('')}</div></div>
      <form id="fcnt"><div id="cnt-b" class="tbl-wrap"></div>
        <label class="field"><span>Nota (opcional)</span><input name="n" placeholder="Ej. contado con Rola en su casa"></label>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn btn-primary">Guardar conteo</button></div></form>`, true);
    let lugar = '';
    let filas = [];
    const pinta = async () => {
      const box = $('#cnt-b', dlg);
      box.innerHTML = '<div class="muted small">Cargando…</div>';
      if (!lugar) {
        filas = alm.productos.map((p) => ({ key: p.id, desc: p.sku, sis: +p.stock, modo: p.modo }));
      } else {
        const inv = await API.rpc('inventario_de', { p_vendedor: lugar });
        filas = inv.filter((it) => +it.piezas !== 0).map((it) => ({ key: it.presentacion_id, desc: `${it.sku} ${it.presentacion}`, sis: +it.piezas, modo: 'piezas' }));
      }
      box.innerHTML = filas.length ? `<table class="tbl"><thead><tr><th>Producto</th><th class="num">La app dice</th><th class="num">Contaste</th></tr></thead><tbody>
        ${filas.map((r, i) => `<tr><td>${esc(r.desc)}</td><td class="num">${cant(r.sis, r.modo)}</td>
          <td class="num"><input data-i="${i}" type="number" min="0" step="${lugar ? 1 : 'any'}" inputmode="decimal" style="width:110px" placeholder="${r.sis}"></td></tr>`).join('')}
        </tbody></table><div class="small muted">Deja vacío lo que no contaste; no se toma en cuenta.</div>` : '<div class="empty">No hay nada que contar aquí</div>';
    };
    $$('#cnt-l .chip', dlg).forEach((b) => b.addEventListener('click', () => { lugar = b.dataset.l; $$('#cnt-l .chip', dlg).forEach((x) => x.classList.toggle('on', x === b)); pinta(); }));
    await pinta();
    const f = $('#fcnt', dlg);
    f.addEventListener('submit', (e) => { e.preventDefault(); run($('.btn-primary', f), async () => {
      const items = $$('[data-i]', dlg).filter((x) => x.value !== '').map((x) => {
        const r = filas[+x.dataset.i];
        return lugar ? { presentacion: r.key, contado: +x.value } : { producto: r.key, contado: +x.value };
      });
      if (!items.length) return toast('Escribe al menos un renglón que contaste', true);
      const r = await API.rpc('registrar_conteo', { p_vendedor: lugar || null, p_items: items, p_nota: f.n.value || null });
      const difs = r.items.filter((x) => Math.abs(+x.diferencia) > 0.0005);
      modal(`<h2>📋 Conteo guardado</h2>
        ${difs.length ? `<div class="muted">${difs.length} ${difs.length === 1 ? 'cosa no coincide' : 'cosas no coinciden'}${lugar ? '. Revísenlas entre los dos; la app no movió nada.' : '. Quedaron como ajustes esperando la segunda firma.'}</div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Producto</th><th class="num">App</th><th class="num">Contado</th><th class="num">Diferencia</th></tr></thead><tbody>
          ${difs.map((x) => `<tr><td>${esc(x.descripcion)}</td><td class="num">${fnum(x.sistema)}</td><td class="num">${fnum(x.contado)}</td><td class="num"><b class="${+x.diferencia < 0 ? 'neg' : 'pos'}">${+x.diferencia > 0 ? '+' : ''}${fnum(x.diferencia)}</b></td></tr>`).join('')}
          </tbody></table></div>` : '<div class="alert alert-ok">✓ Todo coincide con la app.</div>'}
        <div class="modal-actions"><button class="btn btn-primary" data-close>Listo</button></div>`);
      route();
    }); });
  }

  async function aviso(box, est) {
    if (!box) return;
    const tarde = [];
    const da = diasDesde(est.almacen);
    if (da == null || da >= DIAS) tarde.push(`almacén (${da == null ? 'nunca' : `hace ${da} días`})`);
    est.bolsas.forEach((b) => { const d = diasDesde(b.ultimo); if (d == null || d >= DIAS) tarde.push(`${esc(b.nombre)} (${d == null ? 'nunca' : `hace ${d} días`})`); });
    box.innerHTML = tarde.length ? `<div class="alert alert-warn">📋 Toca conteo (cada ${DIAS} días): ${tarde.join(', ')}. <button class="btn btn-sm" data-ctl="conteo">Contar ahora</button></div>` : '';
  }

  async function malas(box) {
    if (!box) return;
    const xs = await API.rpc('defectuosas_lista').catch(() => []);
    const abiertas = xs.filter((x) => x.estado === 'por_reclamar');
    if (!abiertas.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="card"><div class="card-head"><h2>🔄 Piezas malas por reclamar al proveedor <span class="badge b-warn">${abiertas.length}</span></h2></div>
      ${abiertas.map((x) => `<div class="inline" style="justify-content:space-between;padding:6px 0;border-top:1px solid var(--line)">
        <div><b>${esc(x.descripcion)}</b> <span class="small muted">· venta #${x.venta} · ${fecha(x.fecha)}${x.nota ? ' · ' + esc(x.nota) : ''}${x.firma === 'pendiente' ? ' · esperando firma' : ''}</span></div>
        <div class="inline"><button class="btn btn-sm" data-mala="${x.id}" data-e="repuesta">✓ La repuso</button><button class="btn btn-sm btn-ghost" data-mala="${x.id}" data-e="perdida">No la repuso</button></div></div>`).join('')}</div>`;
    $$('[data-mala]', box).forEach((b) => b.addEventListener('click', () => run(b, async () => {
      await API.rpc('defectuosa_marcar', { p_id: +b.dataset.mala, p_estado: b.dataset.e });
      toast(b.dataset.e === 'repuesta' ? 'Marcada como repuesta' : 'Marcada como no repuesta'); malas(box);
    })));
  }

  async function montar(v, alm) {
    let est = { almacen: null, bolsas: [] };
    try { est = await API.rpc('conteo_estado'); } catch { /* sin la migración todavía */ }
    const abrir = (b) => { const k = b.dataset.ctl; if (k === 'regalo') regalo(alm); else if (k === 'cambio') cambio(alm); else conteo(alm, est); };
    await aviso($('#ctl-aviso', v), est);
    $$('[data-ctl]', v).forEach((b) => b.addEventListener('click', () => abrir(b)));
    malas($('#ctl-malas', v));
  }

  window.AlmControles = { montar, cambio };
})();
