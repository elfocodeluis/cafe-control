/* =====================================================================
   CAFÉ SEGURO · fase 1 — tope de efectivo
   · Quien trae más efectivo del tope queda bloqueado: solo ve esta pantalla.
   · Deposita, manda su aviso con la foto del comprobante, y Luis lo liga a un depósito real del banco.
   · Luis (dueño) ve los avisos arriba de «Depósitos sin venta».
   ===================================================================== */

// Foto del comprobante: se achica en el navegador (máx. 1200 px, JPEG) para que pese ~150 KB.
function comprimirFoto(file, max = 1200) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve(null);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => reject(new Error('No se pudo leer la foto'));
    img.src = URL.createObjectURL(file);
  });
}

const ESTADO_AVISO = { pendiente: '⏳ Esperando a Luis', aprobado: '✓ Aprobado', rechazado: '✕ Rechazado' };

function renderBloqueo() {
  const b = ME.bloqueo;
  app.innerHTML = `<div class="login"><div class="login-card pop" style="max-width:440px">
    <h1>🔒 ${b.solo_efectivo ? 'Efectivo bloqueado' : 'Sistema bloqueado'}</h1>
    <p>Traes <b>${money0(b.efectivo)}</b> en efectivo y ${b.solo_efectivo ? 'tu' : 'el'} tope es <b>${money0(b.tope)}</b>.</p>
    ${b.solo_efectivo ? '<p class="muted small">Puedes seguir vendiendo por transferencia; en efectivo no hasta que deposites.</p>' : ''}
    <p class="muted small">Para seguir: deposita tu efectivo a la cuenta del negocio y manda aquí la foto del comprobante.
      Luis lo revisa contra el banco y en cuanto lo apruebe se desbloquea solo.</p>
    <form id="fbloq">
      <label class="field"><span>¿Cuánto depositaste?</span><input name="m" type="number" min="1" step="0.01" inputmode="decimal" value="${+b.depositar}" required></label>
      <label class="field"><span>Foto del comprobante</span><input name="f" type="file" accept="image/*" capture="environment"></label>
      <label class="field"><span>Número de referencia (si no hay foto)</span><input name="r" maxlength="60" autocomplete="off"></label>
      <button class="btn btn-primary btn-block btn-lg" type="submit">Mandar a Luis</button>
    </form>
    ${(b.avisos || []).length ? `<div style="margin-top:16px"><div class="muted small">Tus avisos</div>${b.avisos.map((a) =>
      `<div class="small" style="margin-top:6px">${money0(a.monto)} · ${fecha(a.creado)} · <b>${ESTADO_AVISO[a.estado] || esc(a.estado)}</b>${a.nota && a.estado === 'rechazado' ? ` — ${esc(a.nota)}` : ''}</div>`).join('')}</div>` : ''}
    <div class="inline" style="margin-top:16px;gap:8px">
      <button type="button" class="btn btn-block" id="bloq-rev">${b.solo_efectivo ? 'Volver' : 'Ya me aprobaron · revisar'}</button>
      <button type="button" class="btn btn-ghost" id="bloq-salir">Salir</button></div>
  </div></div>`;
  $('#fbloq').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    await run($('button[type=submit]', f), async () => {
      const foto = await comprimirFoto(f.f.files[0]);
      if (!foto && !f.r.value.trim()) throw new Error('Manda la foto del comprobante o su número de referencia');
      await API.rpc('avisar_deposito', { p_monto: +f.m.value, p_referencia: f.r.value.trim() || null, p_foto: foto });
      toast('Aviso enviado a Luis');
      await boot();
    });
  });
  $('#bloq-rev').onclick = () => boot();
  $('#bloq-salir').onclick = async () => { await API.logout(); renderLogin(); };
}

// Tope solo para efectivo: aviso arriba de la vista (la app sigue funcionando), con botón para mandar el comprobante
window.pintarAvisoTope = () => {
  const b = ME?.bloqueo, view = $('#view');
  if (!b || !view || $('#aviso-tope')) return;
  const cs = getComputedStyle(view);   // mismo margen que la vista (a la derecha del menú lateral)
  view.insertAdjacentHTML('beforebegin', `<div id="aviso-tope" class="alert alert-err" style="margin:12px ${cs.paddingRight} 0 calc(${cs.marginLeft} + ${cs.paddingLeft})">
    🔒 Traes <b>${money0(b.efectivo)}</b> en efectivo y tu tope es <b>${money0(b.tope)}</b>: no puedes cobrar en efectivo hasta depositar.
    <button type="button" class="btn btn-sm" id="aviso-tope-btn" style="margin-left:8px">Ya deposité · mandar comprobante</button></div>`);
  $('#aviso-tope-btn').onclick = () => renderBloqueo();
};

// Cualquier llamada que la base rechace por el tope manda a la pantalla de bloqueo
let bloqueoT = null;
window.alBloqueo = () => { if (!bloqueoT) bloqueoT = setTimeout(() => { bloqueoT = null; boot(); }, 50); };

// Panel de Luis: avisos de depósito pendientes, con los depósitos del banco que coinciden
async function pintarAvisosDeposito(box, alCambiar = () => {}) {
  if (!box || !ME?.dueno) return;
  let lista;
  try { lista = await API.rpc('avisos_deposito_lista'); }
  catch (e) { box.innerHTML = `<div class="muted small">Avisos de depósito: ${esc(e.message)}</div>`; return; }
  if (!lista.length) { box.innerHTML = ''; return; }
  const refrescar = () => alCambiar();   // repinta los depósitos completos (y con ellos estos avisos)
  box.style.marginBottom = '18px';
  box.innerHTML = `<div class="card-head"><h2>💵 Avisos de depósito de efectivo <span class="tab-n">${lista.length}</span></h2></div>
    <p class="muted small">Apruébalo solo cuando el depósito ya esté en Mercado Pago. Al aprobar, el efectivo pasa al banco y la persona se desbloquea.</p>
    <div class="dep-lista">${lista.map((a) => `<div class="dep-item">
      <div class="dep-cab"><b>${esc(a.vendedor)}</b> dice que depositó <b>${money(a.monto)}</b> · ${fecha(a.creado)}
        <span class="muted small">(trae ${money0(a.efectivo)})</span>${a.referencia ? ` · ref. ${esc(a.referencia)}` : ''}
        <span class="inline" style="margin-left:auto;gap:6px">
          ${a.foto ? `<button type="button" class="btn btn-sm btn-ghost" data-foto="${a.id}">🧾 Ver comprobante</button>` : ''}
          <button type="button" class="btn btn-sm btn-ghost" data-rech="${a.id}">✕ Rechazar</button></span></div>
      ${a.candidatos.length ? a.candidatos.map((d) => `<div class="small" style="margin-top:6px">🏦 ${money(d.monto)} · ${fecha(d.fecha)}${d.remitente ? ` · ${esc(d.remitente)}` : ''}
          <button type="button" class="btn btn-sm btn-primary" data-aprobar="${a.id}" data-dep="${d.id}">Es este depósito</button></div>`).join('')
        : `<div class="small muted" style="margin-top:6px">Todavía no hay en el banco un depósito de ${money(a.monto)}. Si ya llegó, anótalo en «Depósitos sin venta» y aparecerá aquí.</div>`}
    </div>`).join('')}</div>`;
  $$('[data-foto]', box).forEach((b) => { b.onclick = () => {
    const a = lista.find((x) => String(x.id) === b.dataset.foto);
    modal(`<h2>Comprobante de ${esc(a.vendedor)}</h2><img src="${/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a.foto) ? a.foto : ''}" alt="Comprobante" style="max-width:100%;border-radius:8px">`, true);
  }; });
  $$('[data-aprobar]', box).forEach((b) => { b.onclick = () => run(b, async () => {
    const r = await API.rpc('aprobar_aviso_deposito', { p_aviso: +b.dataset.aprobar, p_deposito: +b.dataset.dep });
    toast(`Aprobado · le quedan ${money0(r.efectivo)}${r.bloqueado ? ' (sigue arriba del tope)' : ' · desbloqueado'}`);
    refrescar();
  }); });
  $$('[data-rech]', box).forEach((b) => { b.onclick = async () => {
    const m = await pedirTexto('Rechazar aviso', 'La persona verá el motivo en su pantalla.', 'Motivo', 'Rechazar');
    if (!m) return;
    await run(b, async () => { await API.rpc('rechazar_aviso_deposito', { p_aviso: +b.dataset.rech, p_motivo: m }); toast('Aviso rechazado'); refrescar(); });
  }; });
}

/* ---------- Café Seguro fase 3: acuse al recibir producto ----------
   A quien le entregan producto le sale arriba de cualquier pantalla «Confirma lo que te entregaron».
   No frena nada: puede vender igual; solo deja constancia y, si no coincide, le avisa a Luis. */
window.pintarAcuses = async (v) => {
  let l;
  try { l = await API.rpc('acuses_pendientes'); } catch (e) { return; }
  if (!l.length || !v.isConnected) return;
  const box = document.createElement('div');
  box.className = 'card acuse-card';
  const fila = (x) => `<div class="pp" data-acf="${x.id}"><span class="mini-ava mini-of">📦</span>
      <div><b>${esc(x.detalle)}</b><div class="small muted">Te entregó ${esc(x.entrego || '—')} · ${fecha(x.fecha)}</div></div>
      <b class="pp-m">${x.piezas} pz</b>
      <div class="pp-b"><button type="button" class="btn btn-sm btn-primary" data-acok="${x.id}">Sí, recibí ${x.piezas}</button>
        <button type="button" class="btn btn-sm" data-acno="${x.id}">No coincide</button></div></div>`;
  box.innerHTML = `<div class="acuse-h"><b>📦 Confirma lo que te entregaron</b>
      <span class="small muted">Cuenta las piezas. Si algo no coincide, dile a Luis desde aquí.</span></div>${l.map(fila).join('')}`;
  v.prepend(box);
  const quitar = (id) => { $(`[data-acf="${id}"]`, box)?.remove(); if (!$('[data-acf]', box)) box.remove(); };
  $$('[data-acok]', box).forEach((b) => b.addEventListener('click', () => run(b, async () => {
    await API.rpc('acuse_recibido', { p_entrega: +b.dataset.acok });
    FX.exito(); toast('Listo, quedó confirmado'); quitar(b.dataset.acok);
  })));
  $$('[data-acno]', box).forEach((b) => b.addEventListener('click', () => {
    const x = l.find((y) => y.id === +b.dataset.acno);
    modal(`<h2>No coincide</h2><p class="muted">Te anotaron <b>${esc(x.detalle)}</b> (${x.piezas} pz). Dinos qué te llegó: Luis lo revisa.</p>
      <form id="acno-f"><label class="field"><span>¿Cuántas piezas te llegaron en total?</span><input name="pz" type="number" min="0" step="1" inputmode="numeric" required value="${x.piezas}"></label>
      <label class="field"><span>¿Qué pasó?</span><input name="nota" maxlength="200" required placeholder="Ej. faltaron 5 bolsitas de 14 g"></label>
      <div class="modal-actions"><button type="button" class="btn" data-close>Regresar</button><button class="btn btn-primary">Avisar a Luis</button></div></form>`);
    const f = $('#acno-f', dlg);
    f.pz.select();
    f.addEventListener('submit', (e) => { e.preventDefault(); run($('.btn-primary', f), async () => {
      await API.rpc('acuse_no_coincide', { p_entrega: x.id, p_piezas: +f.pz.value, p_nota: f.nota.value });
      dlg.close(); toast('Le avisamos a Luis'); quitar(x.id);
    }); });
  }));
};

/* En Almacén: lo que falta confirmar y lo que no coincidió (Luis lo cierra con «Resolver») */
window.pintarListaAcuses = async (v) => {
  let l;
  try { l = await API.rpc('acuses_lista'); } catch (e) { return; }
  if (!l.length) return;   // la vista puede estar armándose todavía (aún no está en pantalla)
  const malos = l.filter((x) => x.acuse === 'no_coincide');
  const box = document.createElement('div');
  box.className = `alert ${malos.length ? 'alert-err' : 'alert-warn'}`;
  box.style.marginBottom = '12px';
  box.innerHTML = `<b>${malos.length ? `⚠️ ${malos.length} entrega${malos.length === 1 ? '' : 's'} que no coincide${malos.length === 1 ? '' : 'n'}` : '📦 Entregas sin confirmar'}</b>
    <span class="small"> · quien recibe confirma cuántas piezas le llegaron</span>
    ${l.map((x) => `<div class="pp" style="margin-top:8px" data-alf="${x.id}"><span class="mini-ava mini-of">${x.acuse === 'no_coincide' ? '⚠️' : '⏳'}</span>
      <div><b>${esc(x.vendedor)}</b> · ${esc(x.detalle)}
        <div class="small muted">${x.acuse === 'no_coincide' ? `Dice que recibió <b>${x.recibidas} de ${x.piezas} pz</b>: «${esc(x.nota || '')}»` : 'Aún no confirma'} · entregó ${esc(x.entrego || '—')} · ${fecha(x.fecha)}</div></div>
      <span></span>
      <div class="pp-b">${ME?.dueno ? `<button type="button" class="btn btn-sm" data-ares="${x.id}">Resolver</button>` : ''}</div></div>`).join('')}`;
  $('.page-head', v) ? $('.page-head', v).after(box) : v.prepend(box);
  $$('[data-ares]', box).forEach((b) => b.addEventListener('click', async () => {
    const m = await pedirTexto('Resolver entrega', 'Anota qué se hizo (por ejemplo: se le dieron las piezas que faltaban, o se ajustó su inventario).', 'Cómo se resolvió', 'Resolver');
    if (!m) return;
    await run(b, async () => {
      await API.rpc('resolver_acuse', { p_entrega: +b.dataset.ares, p_resolucion: m });
      toast('Resuelto'); $(`[data-alf="${b.dataset.ares}"]`, box)?.remove(); if (!$('[data-alf]', box)) box.remove();
    });
  }));
};

/* ---------- Café Seguro fase 4: recargas inteligentes ----------
   En «Producir y entregar»: el almacén propone qué surtir a cada vendedor según lo que vende y lo que trae.
   Aceptar → queda «por entregar» (con lo que hay que empacar) → «Entregué» hace las entregas → el vendedor confirma. */
window.pintarRecargas = async (box, recargar = () => {}) => {
  if (!box) return;
  let sug, pend;
  try { [sug, pend] = await Promise.all([API.rpc('recargas_sugeridas'), API.rpc('recargas_por_entregar')]); } catch (e) { return; }
  if (!sug.length && !pend.length) { box.innerHTML = ''; return; }
  const diasTxt = (d) => +d < 1 ? '<b style="color:var(--err)">se le acaba hoy</b>' : `le alcanza ~${String(d).replace('.0', '')} día${+d === 1 ? '' : 's'}`;
  box.innerHTML = `
    ${pend.length ? `<div class="card rec-card"><div class="card-head"><h2>📦 Recargas por entregar <span class="badge b-warn">${pend.length}</span></h2></div>
      ${pend.map((r) => {
        const falta = r.items.filter((i) => i.disponibles < i.piezas);
        const empacar = r.items.filter((i) => i.piezas > i.empacadas);
        return `<div class="rec">
        <div class="rec-h"><span class="mini-ava">${avatar({ nombre: r.nombre })}</span><b>${esc(r.nombre)}</b><span class="small muted">aceptó ${esc(r.acepto || '—')} · ${fecha(r.creada)}</span></div>
        <div class="chips">${r.items.map((i) => `<span class="chip chip-static ${i.disponibles < i.piezas ? 'chip-err' : ''}"><b>${i.piezas}</b> × ${esc(i.desc)}</span>`).join('')}</div>
        ${empacar.length ? `<div class="small muted" style="margin-top:6px">Por empacar: ${empacar.map((i) => `${i.piezas - Math.min(i.piezas, i.empacadas)} × ${esc(i.desc)}`).join(' · ')}</div>` : ''}
        ${falta.length ? `<div class="small" style="color:var(--err);margin-top:4px">⚠️ No alcanza en almacén: ${falta.map((i) => `${esc(i.desc)} (hay para ${i.disponibles})`).join(', ')}. Toca producir o comprar.</div>` : ''}
        <div class="inline" style="margin-top:8px"><button type="button" class="btn btn-sm btn-primary" data-rent="${r.id}" ${falta.length ? 'disabled' : ''}>Entregué a ${esc(r.nombre.split(' ')[0])}</button>
          <button type="button" class="btn btn-sm btn-ghost" data-rcan="${r.id}">Cancelar</button></div></div>`;
      }).join('')}</div>` : ''}
    ${sug.length ? `<div class="card rec-card"><div class="card-head"><h2>🧠 Recargas sugeridas</h2><span class="small muted">según lo que vendió cada quien en 14 días</span></div>
      ${sug.map((s) => `<div class="rec" data-rv="${s.vendedor_id}">
        <div class="rec-h"><span class="mini-ava">${avatar({ nombre: s.nombre })}</span><b>${esc(s.nombre)}</b></div>
        ${s.items.map((i) => `<div class="rec-i"><div><b>${esc(i.desc)}</b><div class="small muted">vende ${i.por_dia}/día · trae ${i.trae}${i.en_camino ? ` (+${i.en_camino} en camino)` : ''} · ${diasTxt(i.dias_le_quedan)}${i.disponibles < i.sugeridas ? ` · <span style="color:var(--err)">en almacén hay para ${i.disponibles}</span>` : ''}</div></div>
          <input type="number" min="0" step="1" inputmode="numeric" class="rec-pz" data-pres="${i.presentacion_id}" data-sug="${i.sugeridas}" value="${i.sugeridas}" aria-label="Piezas de ${esc(i.desc)}"></div>`).join('')}
        <div class="inline" style="margin-top:8px"><button type="button" class="btn btn-sm btn-primary" data-racc="${s.vendedor_id}">Aceptar recarga</button></div></div>`).join('')}</div>` : ''}`;
  $$('[data-racc]', box).forEach((b) => b.addEventListener('click', () => run(b, async () => {
    const card = b.closest('[data-rv]');
    const items = $$('.rec-pz', card).map((x) => ({ presentacion_id: +x.dataset.pres, piezas: Math.max(0, Math.floor(+x.value || 0)), sugeridas: +x.dataset.sug }));
    await API.rpc('recarga_aceptar', { p_vendedor: b.dataset.racc, p_items: items });
    toast('Recarga aceptada: queda por entregar'); window.pintarRecargas(box, recargar);
  })));
  $$('[data-rent]', box).forEach((b) => b.addEventListener('click', async () => {
    const r = pend.find((x) => x.id === +b.dataset.rent);
    const det = r.items.map((i) => `${i.piezas} × ${i.desc}`).join('\n');
    if (!(await confirmar(`Entregar a ${r.nombre}`, `${det}\n\nSe descuenta del almacén y ${r.nombre} tendrá que confirmar que lo recibió.`, 'Entregué'))) return;
    await run(b, async () => { await API.rpc('recarga_entregar', { p_id: r.id }); FX.fiesta(90); toast(`Entregado a ${r.nombre}`); recargar(); });
  }));
  $$('[data-rcan]', box).forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmar('Cancelar recarga', 'La recarga se quita de «por entregar». No se mueve nada del almacén.', 'Cancelar recarga', true))) return;
    await run(b, async () => { await API.rpc('recarga_cancelar', { p_id: +b.dataset.rcan }); toast('Recarga cancelada'); window.pintarRecargas(box, recargar); });
  }));
};

/* ---------- Café Seguro fase 5: vigía de ventas (en Depósitos) y paquetes por marcar ---------- */
window.pintarVigia = async (box) => {
  if (!box) return;
  let l;
  try { l = await API.rpc('vigia_ventas'); } catch (e) { return; }
  const n = l.sin_deposito.length + l.deposito_sin_venta.length + l.sin_envio.length;
  if (!n) { box.innerHTML = ''; return; }
  const fila = (ic, txt, sub) => `<div class="pp" style="margin-top:6px"><span class="mini-ava mini-of">${ic}</span><div>${txt}<div class="small muted">${sub}</div></div></div>`;
  box.innerHTML = `<div class="alert alert-warn" style="margin-bottom:12px"><b>🔎 Vigía: ${n} cosa${n === 1 ? '' : 's'} que no cuadra${n === 1 ? '' : 'n'}</b>
    ${l.sin_deposito.map((x) => fila('🏦', `Venta #${x.venta_id} de <b>${esc(x.vendedor)}</b> · ${money0(x.monto)} por transferencia <b>sin depósito</b>${x.verificada ? ' (marcada verificada)' : ''}`, `${esc(x.cliente || '')} · ${fecha(x.fecha)}`)).join('')}
    ${l.deposito_sin_venta.map((x) => fila('💸', `Depósito #${x.deposito_id} de <b>${money0(x.monto)}</b> sin venta`, `${esc(x.remitente || 'sin nombre')} · ${fecha(x.fecha)} · ¿alguien vendió y no lo registró?`)).join('')}
    ${l.sin_envio.map((x) => fila('🚚', `Paquete de la venta #${x.venta_id} (<b>${esc(x.vendedor)}</b>) sin marcar enviado`, `${esc(x.cliente || '')} · ${fecha(x.fecha)}`)).join('')}</div>`;
};

window.pintarMisEnvios = async (v) => {
  if (ME?.rol === 'produccion') return;
  let l;
  try { l = await API.rpc('mis_envios_pendientes'); } catch (e) { return; }
  if (!l.length || !v.isConnected) return;
  const box = document.createElement('div');
  box.className = 'card acuse-card';
  box.innerHTML = `<div class="acuse-h"><b>🚚 Marca tus paquetes</b><span class="small muted">Llevan más de un día sin marcarse. ¿Ya los enviaste?</span></div>
    ${l.map((x) => `<div class="pp" data-envf="${x.venta_id}"><span class="mini-ava mini-of">📦</span>
      <div><b>${esc(x.cliente || 'Venta #' + x.venta_id)}</b><div class="small muted">${esc(x.municipio || '')} · ${money0(x.total)} · ${fecha(x.fecha)}</div></div><span></span>
      <div class="pp-b"><button type="button" class="btn btn-sm btn-primary" data-env="enviado" data-id="${x.venta_id}">Enviado</button>
        <button type="button" class="btn btn-sm" data-env="entregado" data-id="${x.venta_id}">Entregado</button></div></div>`).join('')}`;
  (v.querySelector('.acuse-card') || v.firstChild) ? v.insertBefore(box, (v.querySelector('.acuse-card')?.nextSibling) || v.firstChild) : v.prepend(box);
  $$('[data-env]', box).forEach((b) => b.addEventListener('click', async () => {
    const guia = b.dataset.env === 'enviado' ? await pedirTexto('Paquete enviado', 'Si tienes la guía, escríbela (o pon «sin guía»).', 'Guía', 'Marcar enviado') : '';
    if (guia === null) return;
    await run(b, async () => {
      await API.rpc('marcar_envio', { p_venta: +b.dataset.id, p_estado: b.dataset.env, p_guia: guia && guia !== 'sin guía' ? guia : null });
      toast(b.dataset.env === 'enviado' ? 'Marcado como enviado · paquetería y tu comisión se pagan solas de tu efectivo' : 'Marcado como entregado');
      $(`[data-envf="${b.dataset.id}"]`, box)?.remove(); if (!$('[data-envf]', box)) box.remove();
    });
  }));
};
