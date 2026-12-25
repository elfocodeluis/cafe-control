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

// «🏧 Ya deposité mi efectivo» (Luis, 15 dic): cualquiera que traiga efectivo avisa sin estar bloqueado.
// Va con la foto del comprobante o su referencia; Luis lo confirma contra el depósito que leyó el lector.
window.avisarMiDeposito = (trae, alListo = () => {}) => {
  modal(`<h2>🏧 Ya deposité mi efectivo</h2>
    <p class="muted small">Traes <b>${money0(trae)}</b> de la empresa. Cuando el depósito llega a Mercado Pago, Luis lo confirma con un toque y se te descuenta.</p>
    <form id="fmidep">
      <label class="field"><span>¿Cuánto depositaste o transferiste?</span><input name="m" type="number" min="1" step="0.01" inputmode="decimal" value="${+trae > 0 ? +trae : ''}" required></label>
      <label class="field"><span>Foto del comprobante</span><input name="f" type="file" accept="image/*"></label>
      <label class="field"><span>…o su número de referencia</span><input name="r" maxlength="60" autocomplete="off" placeholder="Si no tienes foto"></label>
      <div class="modal-actions"><button type="button" class="btn" data-close>Regresar</button><button class="btn btn-primary" type="submit">Mandar a Luis</button></div>
    </form>`);
  $('#fmidep', dlg).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    await run($('button[type=submit]', f), async () => {
      const foto = await comprimirFoto(f.f.files[0]);
      if (!foto && !f.r.value.trim()) throw new Error('Manda la foto del comprobante o su número de referencia');
      await API.rpc('avisar_deposito', { p_monto: +f.m.value, p_referencia: f.r.value.trim() || null, p_foto: foto });
      dlg.close(); FX.exito(); toast('Aviso enviado a Luis');
      alListo();
    });
  });
};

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

/* ---------- Entregas: el vendedor ve lo que le entregaron (sin confirmar nada) ----------
   Luis, 11 dic 2026: la confirmación no probaba nada; la entrega entra a su inventario al instante y queda registrada.
   Aquí solo se le muestra arriba lo que le entregaron en las últimas 48 h: quién, cuándo y cuántas piezas. */
window.pintarAcuses = async (v) => {
  let l;
  try { l = await API.rpc('entregas_recientes'); } catch (e) { return; }
  // «Sí me cuadra» solo quita el aviso en este aparato: no confirma nada ante la base (decisión de Luis, 11 dic)
  const CLAVE = `entregas_vistas_${ME.id}`;
  const vistas = new Set(store.get(CLAVE, []).map(String));
  l = l.filter((x) => !vistas.has(String(x.id)));
  // Vicente, 24 dic: a él no le salen las que se entregó él mismo (recargas automáticas de sus ventas): ya están registradas y no
  // confirman nada. Lo que falte confirmar sale siempre. A los demás les sale todo, como antes.
  if (/mclov/i.test(`${ME.usuario || ''} ${ME.nombre || ''}`)) l = l.filter((x) => x.acuse === 'pendiente' || x.entrego !== String(ME.nombre || '').split(' (')[0]);
  if (!l.length || !v.isConnected) return;
  const lugar = $('[data-acuses]', v), faltan = l.filter((x) => x.acuse === 'pendiente').length;   // con lugar propio (McLovin Crib) va en un renglón que se abre
  const box = document.createElement(lugar ? 'details' : 'div');
  box.className = `card acuse-card${lugar ? ' acuse-pl' : ''}`;
  if (lugar) box.open = !!faltan;
  const nota = 'Ya está en tu inventario. Revísalo: si cuadra, quita el aviso; si no, avísale hoy a quien te lo entregó.';
  const titulo = (q) => `Te entregaron ${q.length === 1 ? '1 vez' : `${q.length} veces`} · ${fnum(q.reduce((t, x) => t + +x.piezas, 0))} pz`;
  box.innerHTML = `${lugar ? `<summary><span aria-hidden="true">📦</span><span><b>${titulo(l)}</b><small>${faltan ? `falta que confirmes ${faltan}` : 'en las últimas 48 horas'}</small></span></summary><p class="small muted">${nota}</p>`
    : `<div class="acuse-h"><b>📦 Te entregaron</b>
      <span class="small muted">${nota}</span></div>`}
    ${l.map((x) => `<div class="pp"><span class="mini-ava mini-of">📦</span>
      <div><b>${esc(x.detalle)}</b><div class="small muted">Te entregó ${esc(x.entrego || '—')} · ${fecha(x.fecha)}</div></div>
      <b class="pp-m">${x.piezas} pz</b><div class="pp-b"><button type="button" class="btn btn-sm btn-primary" data-sicuadra="${x.id}">✓ Sí me cuadra</button><button type="button" class="btn btn-sm" data-nocuadra="${x.id}">⚠️ Algo no cuadra</button></div></div>`).join('')}`;
  if (lugar) lugar.replaceChildren(box); else v.prepend(box);
  // blindaje (20261217_1500): la entrega de OTRO queda «por acusar»; «Sí me cuadra» la acusa en la base
  const acusar = (id) => l.find((e) => String(e.id) === String(id))?.acuse === 'pendiente';
  $$('[data-sicuadra]', box).forEach((b) => b.addEventListener('click', async () => {
    if (acusar(b.dataset.sicuadra)) { try { await API.rpc('acuse_recibido', { p_entrega: +b.dataset.sicuadra }); } catch (e) { toast(e.message, true); return; } }
    store.set(CLAVE, [...new Set([...store.get(CLAVE, []).map(String), b.dataset.sicuadra])].slice(-200));
    b.closest('.pp').remove();
    if (!$('.pp', box)) box.remove();
    else if (lugar) $('summary b', box).textContent = titulo(l.filter((x) => $(`[data-sicuadra="${x.id}"]`, box)));
    toast('Listo, se quitó el aviso');
  }));
  // Vicente, 12 dic 2026: el aviso sale por el chat del equipo, dirigido a quien entregó. No mueve inventario.
  $$('[data-nocuadra]', box).forEach((b) => b.addEventListener('click', async () => {
    const x = l.find((e) => String(e.id) === b.dataset.nocuadra);
    const yo = String(ME.nombre || '').split(' (')[0];
    // las recargas automáticas (y lo que uno mismo se entregó) las revisa Luis
    const para = !x.entrego || x.entrego === 'Recarga automática' || x.entrego === yo ? 'Luis' : x.entrego;
    const m = await pedirTexto(`Avisar a ${para}`, `${x.detalle} · ${x.piezas} pz · ${fecha(x.fecha)}\nEl aviso va dirigido a ${para} en el chat del equipo, donde lo ven todos. Tu inventario no cambia.`,
      '¿Qué no cuadra? (por ejemplo: me llegó 1 pieza menos)', 'Mandar aviso');
    if (!m) return;
    let listo = false;
    await run(b, async () => {
      await API.rpc('chat_enviar', { p_texto: `⚠️ @${para}: no me cuadra la entrega #${x.id} (${x.detalle}, ${fecha(x.fecha)}): ${m}`.slice(0, 1000) });
      if (x.acuse === 'pendiente') {   // queda en la base como «no coincide» para que Luis la resuelva en Almacén
        const n = parseInt(await pedirTexto('¿Cuántas piezas te llegaron?', `Te anotaron ${x.piezas} pz. Luis lo resuelve en Almacén.`, 'Piezas que sí te llegaron', 'Guardar'), 10);
        if (Number.isFinite(n) && n >= 0) await API.rpc('acuse_no_coincide', { p_entrega: x.id, p_piezas: n, p_nota: m });
      }
      listo = true; toast(`Aviso enviado a ${para} por el chat`);
    });
    if (listo) b.parentElement.innerHTML = '<span class="small muted">✓ Aviso enviado</span>';
  }));
};

/* En Almacén: entregas viejas que no coincidieron (Luis las cierra con «Resolver»). Las nuevas ya no se confirman. */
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
   Aceptar → queda «por entregar» (con lo que hay que empacar) → «Entregué» hace las entregas (quedan registradas).
   Fase 3 (20261212_0500): última semana pesa doble, fin de semana aparte, el almacén se reparte según quién vende más
   rápido y nunca se propone más de lo que hay; abajo, para cuántos días alcanza el almacén y qué falta producir. */
window.pintarRecargas = async (box, recargar = () => {}, op = {}) => {
  if (!box) return;
  let sug, pend, alc;
  try { [sug, pend, alc] = await Promise.all([API.rpc('recargas_sugeridas'), API.rpc('recargas_por_entregar'), API.rpc('almacen_alcanza').catch(() => [])]); } catch (e) { return; }
  if (op.sinSugeridas) sug = [];   // fase 4: las sugeridas se surten desde el panel «Surtir a vendedores»
  const corto = alc.filter((x) => x.dias === null || +x.dias < 7 || x.falta.length);
  if (!sug.length && !pend.length && !corto.length) { box.innerHTML = ''; return; }
  const und = (x, n) => x.modo === 'gramos' ? `${Math.round(n).toLocaleString('es-MX')} g` : `${Math.round(n)} pz`;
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
    ${sug.length ? `<div class="card rec-card"><div class="card-head"><h2>🧠 Recargas sugeridas</h2><span class="small muted">para 7 días · la última semana pesa doble · fin de semana aparte</span></div>
      ${sug.map((s) => `<div class="rec" data-rv="${s.vendedor_id}">
        <div class="rec-h"><span class="mini-ava">${avatar({ nombre: s.nombre })}</span><b>${esc(s.nombre)}</b></div>
        ${s.items.map((i) => `<div class="rec-i"><div><b>${esc(i.desc)}</b><div class="small muted">vende ${i.por_dia}/día · trae ${i.trae}${i.en_camino ? ` (+${i.en_camino} en camino)` : ''} · ${diasTxt(i.dias_le_quedan)}${i.falta > 0 ? ` · <span style="color:var(--err)">necesita ${i.ideal}, el almacén solo alcanza para ${i.sugeridas}</span>` : ''}</div></div>
          <input type="number" min="0" step="1" inputmode="numeric" class="rec-pz" data-pres="${i.presentacion_id}" data-sug="${i.sugeridas}" value="${i.sugeridas}" aria-label="Piezas de ${esc(i.desc)}"></div>`).join('')}
        <div class="inline" style="margin-top:8px"><button type="button" class="btn btn-sm btn-primary" data-racc="${s.vendedor_id}">Aceptar recarga</button></div></div>`).join('')}</div>` : ''}
    ${corto.length ? `<details class="card fold rec-card"><summary><h2 style="display:inline">🏭 El almacén alcanza para</h2> <span class="small muted">${corto.filter((x) => x.falta.length).length ? `<span style="color:var(--err)">${corto.filter((x) => x.falta.length).length} por producir o comprar</span>` : 'al ritmo de todos los vendedores'}</span></summary>
      ${corto.map((x) => `<div class="rec-i"><div><b>${esc(x.sku)}</b> · ${x.dias === null ? '—' : +x.dias < 1 ? '<b style="color:var(--err)">menos de 1 día</b>' : `${String(x.dias).replace('.0', '')} día${+x.dias === 1 ? '' : 's'}`}
        <div class="small muted">hay ${und(x, x.hay)} · se van ${und(x, x.usa_dia)} al día${x.falta.length ? ` · <span style="color:var(--err)">falta producir o comprar: ${x.falta.map((f) => `${f.piezas} × ${esc(f.desc)}`).join(', ')}</span>` : ''}</div></div><span></span></div>`).join('')}</details>` : ''}`;
  $$('[data-racc]', box).forEach((b) => b.addEventListener('click', () => run(b, async () => {
    const card = b.closest('[data-rv]');
    const items = $$('.rec-pz', card).map((x) => ({ presentacion_id: +x.dataset.pres, piezas: Math.max(0, Math.floor(+x.value || 0)), sugeridas: +x.dataset.sug }));
    await API.rpc('recarga_aceptar', { p_vendedor: b.dataset.racc, p_items: items });
    toast('Recarga aceptada: queda por entregar'); window.pintarRecargas(box, recargar);
  })));
  $$('[data-rent]', box).forEach((b) => b.addEventListener('click', async () => {
    const r = pend.find((x) => x.id === +b.dataset.rent);
    const det = r.items.map((i) => `${i.piezas} × ${i.desc}`).join('\n');
    if (!(await confirmar(`Entregar a ${r.nombre}`, `${det}\n\nSe descuenta del almacén y entra al inventario de ${r.nombre} (queda registrado y lo ve en «Te entregaron»).`, 'Entregué'))) return;
    await run(b, async () => { await API.rpc('recarga_entregar', { p_id: r.id }); FX.fiesta(90); toast(`Entregado a ${r.nombre}`); recargar(); });
  }));
  $$('[data-rcan]', box).forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmar('Cancelar recarga', 'La recarga se quita de «por entregar». No se mueve nada del almacén.', 'Cancelar recarga', true))) return;
    await run(b, async () => { await API.rpc('recarga_cancelar', { p_id: +b.dataset.rcan }); toast('Recarga cancelada'); window.pintarRecargas(box, recargar); });
  }));
};

/* ---------- Fase 4 (20261212_0600): panel «Surtir» en Producir y entregar ----------
   Una línea por vendedor: para cuántos días le alcanza y cuánto hay por surtir. «Surtir» abre lo sugerido (+ / −) y
   «Entregar» acepta y entrega en un solo paso (todo o nada). Tocar la línea muestra el detalle por presentación. */
window.pintarSurtir = async (box, recargar = () => {}) => {
  if (!box) return;
  let l;
  try { l = await API.rpc('surtir_panel'); } catch (e) { box.innerHTML = ''; return; }
  if (!l.length) { box.innerHTML = ''; return; }
  const dias = (d) => d === null || d === undefined ? 'sin ventas en 14 días'
    : +d < 1 ? '<b style="color:var(--err)">se le acaba hoy</b>' : `le alcanza ~${String(d).replace('.0', '')} día${+d === 1 ? '' : 's'}`;
  const nom = (x) => esc(x.nombre.split(' (')[0]);
  box.innerHTML = `<div class="card sur-card"><div class="card-head"><h2>🚚 Surtir a vendedores</h2><span class="small muted">para 7 días, según lo que vende cada quien</span></div>
    ${l.map((x) => `<div class="sur" data-sv="${x.vendedor_id}">
      <button type="button" class="sur-l" data-sdet="${x.vendedor_id}" aria-expanded="false">
        <span class="mini-ava">${avatar({ nombre: x.nombre })}</span>
        <span class="sur-t"><b>${nom(x)}</b><span class="small muted">${dias(x.dias)}${x.por_surtir ? ` · ${x.por_surtir} por surtir (${x.piezas} pz)` : ''}${x.no_alcanza ? ` · <span style="color:var(--err)">${x.no_alcanza} sin almacén</span>` : ''}${x.por_entregar ? ` · ${x.por_entregar} recarga${x.por_entregar === 1 ? '' : 's'} por entregar` : ''}</span></span>
      </button>
      ${x.por_surtir ? `<button type="button" class="btn btn-sm btn-primary" data-surtir="${x.vendedor_id}">Surtir</button>` : '<span class="badge">Al día</span>'}
      <div class="sur-d" hidden>${x.items.length ? x.items.map((i) => `<div class="rec-i"><div><b>${esc(i.desc)}</b>
        <div class="small muted">vende ${i.por_dia}/día · trae ${i.trae} · ${dias(i.dias)}${i.toca ? ` · necesita ${i.ideal}` : ''}${i.falta ? ` · <span style="color:var(--err)">el almacén alcanza para ${i.sugeridas}</span>` : ''}</div></div>
        <b>${i.toca && i.sugeridas ? `+${i.sugeridas}` : ''}</b></div>`).join('') : '<div class="small muted">No ha vendido en 14 días.</div>'}</div>
    </div>`).join('')}</div>`;
  $$('[data-sdet]', box).forEach((b) => b.addEventListener('click', () => {
    const d = b.parentElement.querySelector('.sur-d');
    d.hidden = !d.hidden; b.setAttribute('aria-expanded', String(!d.hidden));
  }));
  $$('[data-surtir]', box).forEach((b) => b.addEventListener('click', () => {
    const x = l.find((y) => y.vendedor_id === b.dataset.surtir);
    const its = x.items.filter((i) => i.toca && i.sugeridas > 0);
    modal(`<h2>Surtir a ${nom(x)}</h2><p class="muted small">Lo sugerido para 7 días. Ajusta con + / − y entrega: sale del almacén y entra a su inventario (queda registrado).</p>
      <form id="sur-f">${its.map((i) => `<div class="rec-i"><div><b>${esc(i.desc)}</b><div class="small muted">trae ${i.trae} · vende ${i.por_dia}/día${i.falta ? ` · <span style="color:var(--err)">necesita ${i.ideal}, alcanza ${i.sugeridas}</span>` : ''}</div></div>
        <div class="stepper"><button type="button" data-st="-1" aria-label="Menos">−</button><input type="number" min="0" max="${i.sugeridas}" step="1" inputmode="numeric" data-pres="${i.presentacion_id}" data-sug="${i.sugeridas}" value="${i.sugeridas}" aria-label="Piezas de ${esc(i.desc)}"><button type="button" data-st="1" aria-label="Más">+</button></div></div>`).join('')}
      <div class="modal-actions"><button type="button" class="btn" data-close>Regresar</button><button class="btn btn-primary">Entregar a ${nom(x)}</button></div></form>`);
    const f = $('#sur-f', dlg);
    $$('[data-st]', f).forEach((s) => s.addEventListener('click', () => {
      const inp = s.parentElement.querySelector('input');
      inp.value = Math.min(+inp.max, Math.max(0, (+inp.value || 0) + +s.dataset.st));
    }));
    f.addEventListener('submit', (e) => { e.preventDefault(); run($('.btn-primary', f), async () => {
      const items = $$('input[data-pres]', f).map((i) => ({ presentacion_id: +i.dataset.pres, piezas: Math.max(0, Math.floor(+i.value || 0)), sugeridas: +i.dataset.sug }))
        .filter((i) => i.piezas > 0);
      if (!items.length) throw new Error('No hay piezas por entregar');
      await API.rpc('surtir', { p_vendedor: x.vendedor_id, p_items: items });
      dlg.close(); FX.fiesta(90); toast(`Entregado a ${x.nombre.split(' (')[0]}: ${items.reduce((a, i) => a + i.piezas, 0)} pz`); recargar();
    }); });
  }));
};

/* ---------- Café Seguro fase 5: vigía de ventas (en Depósitos) y paquetes por marcar ---------- */
window.pintarVigia = async (box) => {
  if (!box) return;
  let l;
  try { l = await API.rpc('vigia_ventas'); } catch (e) { return; }
  const bot = l.deposito_sin_venta.length ? (await API.rpc('depositos_del_bot').catch(() => null)) || {} : {};   // migración 20261213_2200
  const telA = (t) => { const n = String(t || '').replace(/\D/g, '').slice(-10); return n.length === 10 ? `<a href="tel:${n}">📞 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}</a>` : ''; };
  const n = l.sin_deposito.length + l.deposito_sin_venta.length + l.sin_envio.length;
  if (!n) { box.innerHTML = ''; return; }
  const fila = (ic, txt, sub) => `<div class="pp" style="margin-top:6px"><span class="mini-ava mini-of">${ic}</span><div>${txt}<div class="small muted">${sub}</div></div></div>`;
  box.innerHTML = `<div class="alert alert-warn" style="margin-bottom:12px"><b>🔎 Vigía: ${n} cosa${n === 1 ? '' : 's'} que no cuadra${n === 1 ? '' : 'n'}</b>
    ${l.sin_deposito.map((x) => fila('🏦', `Venta #${x.venta_id} de <b>${esc(x.vendedor)}</b> · ${money0(x.monto)} por transferencia <b>sin depósito</b>${x.verificada ? ' (marcada verificada)' : ''}`, `${esc(x.cliente || '')} · ${fecha(x.fecha)}`)).join('')}
    ${l.deposito_sin_venta.map((x) => fila('💸', `Depósito de <b>${money0(x.monto)}</b> sin venta`, `${esc(x.remitente || 'sin nombre')} · ${fecha(x.fecha)}${bot[x.deposito_id] ? ` · 🤖 Pedido del bot #${bot[x.deposito_id].pedido} · ${esc(bot[x.deposito_id].cliente || 'cliente del bot')}${bot[x.deposito_id].telefono ? ` ${telA(bot[x.deposito_id].telefono)}` : ''}${bot[x.deposito_id].venta ? ` · Venta ${folio(bot[x.deposito_id].venta)}` : ''}` : ''} · ¿alguien vendió y no lo registró?`)).join('')}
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
