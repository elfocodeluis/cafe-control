/* =====================================================================
   DEPÓSITOS DEL BANCO (solo admin) — Ventas › Pedidos
   Cada transferencia que llega a Mercado Pago se anota una vez. El sistema busca su venta
   (mismo monto en ±2 días, nombre parecido) y con «Es esta» la liga y la verifica con la hora real.
   Lo que no es venta: «Dinero del negocio» o «Descartar». Así el cuadre deja de hacerse de memoria.
   ===================================================================== */
const ahoraLocal = () => {
  const d = new Date(); d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function pedirTexto(titulo, texto, etiqueta, ok = 'Guardar', { opcional = false } = {}) {
  return new Promise((resolve) => {
    modal(`<h2>${esc(titulo)}</h2><p class="muted" style="white-space:pre-line">${esc(texto)}</p>
      <label class="field"><span>${esc(etiqueta)}</span><input id="pt-in" maxlength="200" autocomplete="off"></label>
      <div class="modal-actions"><button class="btn" data-no>Regresar</button><button class="btn btn-primary" data-si>${esc(ok)}</button></div>`);
    let fin = false;
    const done = (v) => { if (fin) return; fin = true; dlg.close(); resolve(v); };
    const inp = $('#pt-in', dlg); inp.focus();
    $('[data-si]', dlg).onclick = () => { const v = inp.value.trim(); if (!v && !opcional) { inp.focus(); return toast('Escribe el motivo', true); } done(v); };
    $('[data-no]', dlg).onclick = () => done(null);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('[data-si]', dlg).click(); });
    alCerrarse(() => done(null));
  });
}

function elegirDestino(sobra) {
  return new Promise((resolve) => {
    modal(`<h2>Llegaron ${money(sobra)} de más</h2><p class="muted">¿De quién son?</p>
      <div class="modal-actions"><button class="btn" data-d="">Regresar</button>
      <button class="btn" data-d="vendedor">Del vendedor (propina)</button><button class="btn btn-primary" data-d="negocio">Del negocio</button></div>`);
    let fin = false;
    const done = (v) => { if (fin) return; fin = true; dlg.close(); resolve(v); };
    $$('[data-d]', dlg).forEach((b) => { b.onclick = () => done(b.dataset.d || null); });
    alCerrarse(() => done(null));
  });
}

function formDeposito(alGuardar) {
  modal(`<h2>🏦 Anotar depósito</h2>
    <p class="muted small">Cópialo tal cual de Mercado Pago. Se anota una sola vez; el sistema busca de qué venta es.</p>
    <div class="inline" style="gap:10px;align-items:flex-end;flex-wrap:wrap">
      <label class="field"><span>Fecha y hora</span><input id="dp-f" type="datetime-local" value="${ahoraLocal()}"></label>
      <label class="field"><span>Monto</span><input id="dp-m" type="number" min="0" step="0.01" inputmode="decimal" placeholder="350"></label>
    </div>
    <label class="field"><span>Nombre de quien envía</span><input id="dp-r" maxlength="120" placeholder="Como sale en el banco" autocomplete="off"></label>
    <label class="field"><span>Referencia o concepto (opcional)</span><input id="dp-ref" maxlength="60" autocomplete="off"></label>
    <div class="modal-actions"><button class="btn" data-close>Regresar</button><button class="btn btn-primary" id="dp-ok">Anotar</button></div>`);
  $('#dp-m', dlg).focus();
  const guardar = async (forzar = false) => {
    const f = $('#dp-f', dlg).value, m = +$('#dp-m', dlg).value;
    if (!f) return toast('Escribe la fecha y hora', true);
    if (!(m > 0)) { $('#dp-m', dlg).focus(); return toast('Escribe el monto', true); }
    const args = { p_fecha: new Date(f).toISOString(), p_monto: m, p_remitente: $('#dp-r', dlg).value || null, p_referencia: $('#dp-ref', dlg).value || null, p_forzar: forzar };
    try {
      const r = await API.rpc('registrar_deposito', args);
      dlg.close();
      const exactos = (r.candidatos || []).filter((c) => c.exacto && !c.verificada).length;
      toast(exactos ? `Depósito anotado · ${exactos === 1 ? 'hay 1 venta que coincide' : `${exactos} ventas coinciden`}` : 'Depósito anotado · sin venta que coincida todavía');
      alGuardar();
    } catch (e) {
      if (/Ya está anotado/.test(e.message)) {
        if (await confirmar('¿Es otro depósito?', `${e.message}.\n\nSi son dos transferencias distintas por el mismo monto, anótalo de todos modos.`, 'Sí, es otro')) {
          formDeposito(alGuardar); // el formulario se cerró con la confirmación: se vuelve a abrir con lo mismo
          $('#dp-f', dlg).value = f; $('#dp-m', dlg).value = m; $('#dp-r', dlg).value = args.p_remitente || ''; $('#dp-ref', dlg).value = args.p_referencia || '';
          return guardar(true);
        }
        return;
      }
      toast(e.message, true);
    }
  };
  $('#dp-ok', dlg).onclick = (e) => run(e.currentTarget, () => guardar(false));
}

/* Apartados detenidos (migración 20261224_1650): el dinero de un pedido con propina o pagado en partes que se quedó reservado
   porque su venta ya se verificó por otro lado. Aquí solo se PROPONE soltarlo; se hace cuando firman los dos administradores
   (Caja y pagos → Esperando firma). Lo que no se puede soltar sale con su motivo y sin botón. */
async function pintarApartados(box, alCambiar) {
  if (!box) return;
  let lista;
  try { lista = await API.rpc('apartados_detenidos'); }
  catch (e) {   // sin la función (base todavía sin la migración) no se muestra; cualquier otro error sí
    box.innerHTML = /apartados_detenidos/i.test(e.message) ? '' : `<div class="muted small">Dinero apartado: ${esc(e.message)}</div>`;
    return;
  }
  if (!lista?.length) { box.innerHTML = ''; return; }
  const queHace = (x) => x.destino === 'descartado'
    ? 'El banco ya registró esta cantidad por esa venta: es su pago. Al soltarlo se descarta y el banco no cambia.'
    : 'La venta ya tiene otro depósito. Al soltarlo queda libre, como depósito sin venta.';
  box.innerHTML = `<div class="card-head"><h2>🔒 Dinero apartado detenido <span class="tab-n">${lista.length}</span></h2></div>
    <p class="muted small">La venta de estos pedidos ya se verificó por otro lado y su depósito se quedó reservado.</p>
    <div class="dep-lista">${lista.map((x) => `<div class="dep-item" data-apartado="${+x.pedido}">
      <div class="dep-cab"><b>${money(x.monto)}</b> · Pedido #${+x.pedido} · Venta ${folio(x.venta)}
        ${x.pendiente ? '<span class="badge b-info" style="margin-left:auto">🔑 Esperando firma en Caja y pagos</span>'
          : x.puede ? `<button type="button" class="btn btn-sm btn-primary" style="margin-left:auto" data-soltar="${+x.pedido}">🔓 Soltar con doble firma</button>` : ''}</div>
      <div class="small muted" style="margin-top:4px">${x.motivo_no ? `⚠ ${esc(x.motivo_no)}` : queHace(x)}</div>
    </div>`).join('')}</div>`;
  $$('[data-soltar]', box).forEach((b) => b.addEventListener('click', async () => {
    const x = lista.find((y) => +y.pedido === +b.dataset.soltar);
    const motivo = await pedirTexto(`🔓 Soltar el apartado del pedido #${x.pedido}`,
      `${money(x.monto)}. ${queHace(x)}\nNo se hace nada hasta que firmen los dos administradores.`, '¿Por qué se suelta?', 'Pedir las dos firmas');
    if (!motivo) return;
    await run(b, async () => {
      let r;
      try { r = await API.rpc('apartado_soltar', { p_pedido: +x.pedido, p_motivo: motivo }); }
      catch (e) {   // el otro administrador lo pidió mientras esta pantalla estaba abierta
        if (!/una_pendiente|duplicate key/i.test(e.message)) throw e;
        alCambiar();
        return toast('Ya estaba pedido: falta una firma en Caja y pagos', true);
      }
      toast(r?.mensaje || 'Queda esperando la otra firma en Caja y pagos');
      alCambiar();
    });
  }));
}

async function pintarDepositos(box, alCambiar = () => {}) {
  if (!box) return;
  let lista;
  try { lista = await API.rpc('depositos_lista', { p_estado: 'sin_venta' }); }
  catch (e) { box.innerHTML = `<div class="muted small">Depósitos: ${esc(e.message)}</div>`; return; }
  const total = lista.reduce((s, d) => s + +d.monto, 0);
  const refrescar = () => { pintarDepositos(box, alCambiar); alCambiar(); };
  const lectores = (await API.rpc('lector_banco_estado').catch(() => null)) || [];
  // cliente y teléfono que tomó el bot para ese depósito (migración 20261213_2200); sin la función, no se muestra
  const bot = (await API.rpc('depositos_del_bot').catch(() => null)) || {};
  // de quién parece el efectivo (migración 20261215_0130); sin la función, no se muestra
  const efe = ME?.dueno ? (await API.rpc('depositos_efectivo_sugerencias').catch(() => null)) || { sugerencias: {}, personas: [] } : { sugerencias: {}, personas: [] };
  const telA = (t) => { const n = String(t || '').replace(/\D/g, '').slice(-10); return n.length === 10 ? `<a href="tel:${n}">📞 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}</a>` : ''; };
  const lec = lectores.filter((l) => l.activo).pop();
  box.innerHTML = `<div id="vigia-dep"></div><div id="apartados-dep"></div>${ME?.dueno ? '<div id="lector-seg"></div><div id="avisos-dep"></div>' : ''}<div class="card-head"><h2>🏦 Depósitos sin venta ${lista.length ? `<span class="tab-n">${lista.length}</span>` : ''}
      <span class="muted small">${lista.length ? money0(total) : 'todo emparejado 🎉'}</span></h2>
    <div class="inline"><button type="button" class="btn btn-sm" id="dp-auto" ${lista.length ? '' : 'hidden'} title="Liga solo los que tienen una única venta con el monto exacto y el mismo nombre">🔗 Emparejar solos</button>
      <button type="button" class="btn btn-sm btn-primary" id="dp-nuevo">+ Anotar depósito</button></div></div>
    <div class="small muted dep-lector">🤖 Lector de Mercado Pago: ${!lec ? 'sin conectar'
      : lec.ultimo_uso == null ? 'llave creada, todavía no lee'
      : +lec.minutos_sin_leer > 15 ? `<span class="badge b-warn">no lee desde hace ${lec.minutos_sin_leer} min</span> (¿Chrome cerrado o sesión de Mercado Pago cerrada?)`
      : `<span class="badge b-ok">leyendo</span> hace ${lec.minutos_sin_leer} min`}${lec?.ultimo_error ? ` · <span class="badge b-warn">${esc(lec.ultimo_error)}</span>` : ''}
      <button type="button" class="btn btn-sm btn-ghost" id="dp-llave">🔑 ${lec ? 'Nueva llave' : 'Crear llave'}</button></div>
    ${lista.length ? `<div class="dep-lista">${lista.map((d) => {
      const cands = d.candidatos || [];
      return `<div class="dep-item" data-dep="${d.id}">
        <div class="dep-cab"><b>${money(d.monto)}</b> · ${fecha(d.fecha)}${d.remitente ? ` · <b>${esc(d.remitente)}</b>` : ''}${d.referencia ? ` <span class="muted small">(${esc(d.referencia)})</span>` : ''}
          <span class="inline" style="margin-left:auto;gap:6px">
            ${ME?.dueno ? `<button type="button" class="btn btn-sm btn-ghost" data-efe="${d.id}" title="Es efectivo que un vendedor o McLovin pasó al banco: sale de lo que trae">🏧 Efectivo de…</button>` : ''}
            <button type="button" class="btn btn-sm btn-ghost" data-ingreso="${d.id}" title="No es de ninguna venta: entra al banco como dinero del negocio">💼 Dinero del negocio</button>
            <button type="button" class="btn btn-sm btn-ghost" data-descartar="${d.id}" title="Se anotó por error, dos veces o fue una prueba: no mueve dinero">✕ Descartar</button></span></div>
          ${bot[d.id] ? `<div class="small dep-bot" style="margin-top:4px">🤖 <b>Pedido del bot #${bot[d.id].pedido}</b> · ${esc(bot[d.id].cliente || 'cliente del bot')}${bot[d.id].telefono ? ` · ${telA(bot[d.id].telefono)}` : ''}${bot[d.id].municipio ? ` · ${esc(bot[d.id].municipio)}` : ''}${bot[d.id].venta ? ` · <b>Venta ${folio(bot[d.id].venta)}</b>` : ' · <span class="muted">todavía sin venta en el panel</span>'}</div>` : ''}
          ${efe.sugerencias[d.id] ? (() => { const g = efe.sugerencias[d.id]; return `<div class="small dep-efe" style="margin-top:6px">🏧 Parece <b>efectivo de ${esc(g.nombre)}</b> (${esc(g.motivo)} · trae ${money0(g.efectivo)})
            <button type="button" class="btn btn-sm btn-primary" data-efe-ok="${d.id}" data-persona="${g.persona}" data-nom="${esc(g.nombre)}" style="margin-left:6px">✓ Confirmar</button></div>`; })() : ''}
        ${cands.length ? `<div class="small muted" style="margin:4px 0 2px">¿De cuál venta es?</div>
          <div class="dep-cands">${cands.map((c) => {
            const dif = Math.round((+d.monto - +c.esperado) * 100) / 100;
            const etiqueta = c.verificada ? '<span class="badge b-info">ya verificada</span>'
              : dif === 0 ? '<span class="badge b-ok">monto exacto</span>'
              : `<span class="badge b-warn">${dif > 0 ? `llegó ${money0(dif)} de más` : `faltan ${money0(-dif)}`}</span>`;
            return `<button type="button" class="dep-cand" data-ligar="${c.venta_id}" data-cli="${esc(`${folio(c.venta_id)} de ${c.cliente || 'Sin nombre'}`)}" data-dep="${d.id}" data-dif="${dif}" data-ver="${c.verificada ? 1 : 0}" ${dif < 0 && !c.verificada ? 'disabled title="Llegó menos: corrige la venta con 💱 Cambiar pago o pregúntale al vendedor"' : ''}>
              <b>Venta ${folio(c.venta_id)}</b> · ${esc(c.cliente || 'Sin nombre')}${c.telefono ? ` · ${telA(c.telefono).replace(/<[^>]+>/g, '')}` : ''} · ${money0(c.esperado)} · ${fecha(c.fecha)}${c.vendedor ? ` · ${esc(c.vendedor)}` : ''}
              ${etiqueta}${+c.nombre ? ' <span class="badge b-ok">mismo nombre</span>' : ''}</button>`;
          }).join('')}</div>`
        : efe.sugerencias[d.id] ? '' : '<div class="small muted" style="margin-top:4px">Ninguna venta coincide (mismo monto ±$100 en 2 días). Si es de un vendedor que no ha registrado, que la registre con la hora del depósito y vuelve aquí.</div>'}
      </div>`;
    }).join('')}</div>` : ''}`;

  $('#dp-nuevo', box).onclick = () => formDeposito(refrescar);
  pintarAvisosDeposito($('#avisos-dep', box), refrescar);
  pintarApartados($('#apartados-dep', box), refrescar);
  if (window.LectorSeguro) LectorSeguro.pintar($('#lector-seg', box), refrescar);   // retenidos, reconexión y cuadre (solo Luis)
  if (window.pintarVigia) window.pintarVigia($('#vigia-dep', box));   // Café Seguro: lo que no cuadra
  $('#dp-llave', box).onclick = async () => {
    if (!(await confirmar('🔑 Llave del lector', 'Se crea una llave nueva para la extensión de Chrome que lee Mercado Pago y las anteriores dejan de servir.\nSe muestra una sola vez: pégala en la extensión del perfil de Mercado Pago.', 'Crear llave'))) return;
    try {
      // con el lector blindado (migración 20261215_0200) la llave nueva apaga las anteriores; sin ella, la forma de antes
      const r = ME?.dueno ? await API.rpc('lector_banco_rotar', { p_nombre: 'Chrome · perfil Mercado Pago' }).catch((e) => /lector_banco_rotar|function/i.test(e.message) ? API.rpc('lector_banco_crear', { p_nombre: 'Chrome' }) : Promise.reject(e))
        : await API.rpc('lector_banco_crear', { p_nombre: 'Chrome' });
      modal(`<h2>🔑 Llave del lector</h2><p class="muted">Cópiala y pégala en la extensión (ícono ☕ › Llave del lector). No se vuelve a mostrar ni se guarda en ningún otro lado.</p>
        <input id="llv" readonly value="${esc(r.llave)}" style="width:100%;font-family:ui-monospace,monospace;font-size:12px">
        <div class="modal-actions"><button class="btn btn-primary" id="llc">Copiar</button><button class="btn" data-close>Listo</button></div>`);
      $('#llc', dlg).onclick = async () => { await navigator.clipboard.writeText(r.llave).catch(() => {}); $('#llv', dlg).select(); toast('Llave copiada'); };
      refrescar();
    } catch (e) { toast(e.message, true); }
  };
  $('#dp-auto', box).onclick = (e) => run(e.currentTarget, async () => {
    const r = await API.rpc('emparejar_depositos');
    toast(r.ligados ? `Ligué ${r.ligados} ${r.ligados === 1 ? 'depósito' : 'depósitos'} · quedan ${r.pendientes}` : 'Ninguno es seguro: elige tú la venta de cada uno');
    refrescar();
  });
  $$('[data-ligar]', box).forEach((b) => b.addEventListener('click', () => run(b, async () => {
    const dif = +b.dataset.dif, yaVer = b.dataset.ver === '1';
    let destino = null;
    if (dif > 0 && !yaVer) { destino = await elegirDestino(dif); if (!destino) return; }
    else if (!(await confirmar('Ligar depósito', `¿Este depósito es de la venta de ${b.dataset.cli}?${yaVer ? '\n(La venta ya estaba verificada: solo se liga, no mueve el banco.)' : '\nSe verifica y entra al banco con la hora del depósito.'}`, 'Sí, es esta'))) return;
    const r = await API.rpc('ligar_deposito', { p_deposito: +b.dataset.dep, p_venta: +b.dataset.ligar, p_destino: destino });
    // blindaje (20261217_1500): si no cuadra (monto ±$1, fecha ±2 días) queda esperando la firma de los dos
    if (r?.pendiente) toast(r.mensaje || 'Queda esperando la firma de los dos administradores');
    else { FX.exito(); toast(`Depósito ligado a la venta de ${b.dataset.cli}`); }
    refrescar();
  })));
  const confirmarEfectivo = (btn, dep, persona, nom) => run(btn, async () => {
    const dd = lista.find((x) => +x.id === dep);
    if (!(await confirmar('🏧 Efectivo al banco', `¿Los ${money(dd.monto)} de este depósito son efectivo de ${nom}?\nSe le descuentan de lo que trae y entran al banco con la hora del depósito. No es una venta.`, 'Sí, es su efectivo'))) return;
    const r = await API.rpc('deposito_efectivo', { p_deposito: dep, p_persona: persona });
    FX.caja(); toast(`Listo · a ${r.persona} le quedan ${money0(r.efectivo)} en efectivo`);
    refrescar();
  });
  $$('[data-efe-ok]', box).forEach((b) => b.addEventListener('click', () => confirmarEfectivo(b, +b.dataset.efeOk, b.dataset.persona, b.dataset.nom)));
  $$('[data-efe]', box).forEach((b) => b.addEventListener('click', () => {
    const dep = +b.dataset.efe, dd = lista.find((x) => +x.id === dep);
    if (!efe.personas.length) return toast('Nadie trae efectivo de la empresa ahora', true);
    modal(`<h2>🏧 ¿De quién es el efectivo?</h2><p class="muted small">Depósito de <b>${money(dd.monto)}</b>${dd.remitente ? ` · ${esc(dd.remitente)}` : ''}. Solo para efectivo que alguien pasó al banco; si es una venta, ligala a su venta.</p>
      <div class="dep-cands">${efe.personas.map((x) => `<button type="button" class="dep-cand" data-quien="${x.id}" data-nom="${esc(x.nombre)}" ${+x.efectivo + 0.005 < +dd.monto ? 'disabled title="Trae menos que el depósito"' : ''}><b>${esc(x.nombre)}</b> · trae ${money0(x.efectivo)}</button>`).join('')}</div>
      <div class="modal-actions"><button class="btn" data-close>Regresar</button></div>`);
    $$('[data-quien]', dlg).forEach((q) => { q.onclick = () => { dlg.close(); confirmarEfectivo(b, dep, q.dataset.quien, q.dataset.nom); }; });
  }));
  $$('[data-ingreso]', box).forEach((b) => b.addEventListener('click', async () => {
    const motivo = await pedirTexto('💼 Dinero del negocio', 'Entra al banco con la hora del depósito, sin venta. Úsalo solo si de verdad nadie tiene la venta.', '¿Por qué? (ej. nadie tiene la venta, cashback, rendimientos)');
    if (!motivo) return;
    await run(null, async () => { const r = await API.rpc('deposito_ingreso', { p_deposito: +b.dataset.ingreso, p_concepto: motivo }); toast(r?.pendiente ? (r.mensaje || 'Espera la firma de los dos administradores') : 'Anotado como dinero del negocio'); refrescar(); });
  }));
  $$('[data-descartar]', box).forEach((b) => b.addEventListener('click', async () => {
    const motivo = await pedirTexto('Descartar depósito', 'No mueve dinero. Úsalo si se anotó por error o dos veces.', 'Motivo', 'Descartar');
    if (!motivo) return;
    await run(null, async () => { const r = await API.rpc('descartar_deposito', { p_deposito: +b.dataset.descartar, p_motivo: motivo }); toast(r?.pendiente ? (r.mensaje || 'Espera la firma de los dos administradores') : 'Depósito descartado'); refrescar(); });
  }));
}

/* ---------- ENVÍOS de paquetería: Por enviar → Enviado (hora, guía) → Entregado ---------- */
// los envíos se empezaron a registrar el 5 dic 2026 en la tarde y la app los vigila desde el 6 («vigia_desde»): lo anterior no se
// sabe, así que no sale como pendiente ni aquí ni en McLovin Crib (Vicente, 24 dic)
const ENVIOS_DESDE = new Date('2026-12-06T06:00:00Z');
const envioViejo = (fechaVenta) => !!fechaVenta && new Date(fechaVenta) < ENVIOS_DESDE;
function envioHTML(ventaId, e, fechaVenta) {
  const est = e?.estado || 'por_enviar';
  if (est === 'por_enviar') {
    const viejo = envioViejo(fechaVenta);
    return `<div class="envio">${viejo ? '' : '<span class="badge b-warn">📦 Por enviar</span>'}
      <button type="button" class="btn btn-sm" data-envio="${ventaId}" data-a="enviado" title="Ya salió el paquete">🚚 ${viejo ? 'Enviado' : 'Marcar enviado'}</button></div>`;
  }
  if (est === 'enviado') {
    return `<div class="envio"><span class="badge b-info" title="${esc(e.enviado_por || '')}">🚚 Enviado ${fecha(e.enviado_fecha)}</span>${e.guia ? `<div class="small muted">Guía ${esc(e.guia)}</div>` : ''}
      <button type="button" class="btn btn-sm btn-ghost" data-envio="${ventaId}" data-a="entregado" title="El cliente ya lo recibió">✅ Entregado</button>
      <button type="button" class="btn btn-sm btn-ghost" data-envio="${ventaId}" data-a="" title="Regresar a por enviar">↩</button></div>`;
  }
  return `<div class="envio"><span class="badge b-ok">✅ Entregado ${e.entregado_fecha ? fecha(e.entregado_fecha) : ''}</span>${e.guia ? `<div class="small muted">Guía ${esc(e.guia)}</div>` : ''}
    <button type="button" class="btn btn-sm btn-ghost" data-envio="${ventaId}" data-a="enviado" title="Regresar a enviado">↩</button></div>`;
}

function bindEnvio(box, envios, recargar) {
  $$('[data-envio]', box).forEach((b) => b.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    const id = +b.dataset.envio, a = b.dataset.a || null;
    let guia = null;
    // envios_de trae todas las de paquetería (también las «por_enviar»): la guía se pide solo al salir
    if (a === 'enviado' && (envios[id]?.estado || 'por_enviar') === 'por_enviar') {
      guia = await new Promise((resolve) => {
        modal(`<h2>🚚 Paquete enviado · ${folio(id)}</h2><p class="muted">Queda la hora de ahora. Así se sabe que ya va.</p>
          <label class="field"><span>Número de guía (opcional)</span><input id="eg" maxlength="60" autocomplete="off"></label>
          <div class="modal-actions"><button class="btn" data-no>Regresar</button><button class="btn btn-primary" data-si>Marcar enviado</button></div>`);
        let fin = false;
        const done = (v) => { if (fin) return; fin = true; dlg.close(); resolve(v); };
        $('#eg', dlg).focus();
        $('[data-si]', dlg).onclick = () => done($('#eg', dlg).value.trim());
        $('[data-no]', dlg).onclick = () => done(undefined);
        alCerrarse(() => done(undefined));
      });
      if (guia === undefined) return;
    }
    await run(b, async () => {
      await API.rpc('marcar_envio', { p_venta: id, p_estado: a, p_guia: guia || null });
      FX.exito();
      toast(a === 'enviado' ? `${folio(id)} enviado · paquetería y comisión se pagan solas del efectivo del vendedor` : a === 'entregado' ? `${folio(id)} entregado` : `${folio(id)} regresó a por enviar`);
      recargar();
    });
  }));
}
