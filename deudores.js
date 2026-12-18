// Deudores: clientes de confianza que se llevaron producto a crédito. Tarjeta «Por cobrar» de Home y panel para cobrarles.
(function () {
  const diasDesde = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso)) / 864e5));
  const hace = (iso) => { const d = diasDesde(iso); return d === 0 ? 'hoy' : d === 1 ? 'desde ayer' : `hace ${d} días`; };
  const tel = (t) => String(t || '').replace(/\D/g, '').slice(-10);

  // aviso: "Ale te debe $4,500 · Cristel $150 — Ver y cobrar"
  async function aviso(el) {
    if (!el || ME?.rol !== 'admin') return;
    const d = await API.rpc('deudores').catch(() => null);
    if (!d || !d.clientes.length) { el.innerHTML = ''; return; }
    const top = d.clientes.slice(0, 3);
    el.innerHTML = `<button type="button" class="deu-aviso" data-deu-abrir>
      <span class="deu-ico" aria-hidden="true">💳</span>
      <span class="deu-txt"><b>Por cobrar ${money0(d.total)}</b>
        <small>${top.map((c) => `${esc(c.cliente)} te debe <b>${money0(c.debe)}</b>`).join(' · ')}${d.clientes.length > 3 ? ` · y ${d.clientes.length - 3} más` : ''}</small></span>
      <span class="deu-ir">Ver y cobrar</span></button>`;
    $('[data-deu-abrir]', el).onclick = () => abrir(() => aviso(el));
  }

  // recordatorio para el admin que surtió a crédito: "Te toca cobrar a X $Y · vence en N días"
  const plazoTxt = (d) => d < 0 ? `venció hace ${-d} día${d === -1 ? '' : 's'}` : d === 0 ? 'vence hoy' : d === 1 ? 'vence mañana' : `vence en ${d} días`;
  async function recordatorio(el) {
    if (!el || ME?.rol !== 'admin') return;
    const l = (await API.rpc('creditos_con_plazo').catch(() => [])).filter((x) => (x.resp_id ?? x.admin_id) === ME.id && +x.dias <= 3);   // solo lo que yo respaldo (20261217_2330)
    if (!l.length) { el.innerHTML = ''; return; }
    el.innerHTML = `<button type="button" class="deu-aviso" data-rec-abrir style="margin-bottom:12px">
      <span class="deu-ico" aria-hidden="true">🔔</span>
      <span class="deu-txt"><b>Te toca cobrar${l.length > 1 ? ` a ${l.length} revendedores` : ''}</b>
        <small>${l.slice(0, 3).map((x) => `${esc(x.cliente)} <b>${money0(x.por_cobrar)}</b> · <span style="color:${+x.dias < 0 ? 'var(--err)' : 'var(--warn)'}">${plazoTxt(+x.dias)}</span>`).join(' · ')}</small></span>
      <span class="deu-ir">Ver y cobrar</span></button>`;
    $('[data-rec-abrir]', el).onclick = () => abrir(() => recordatorio(el));
  }

  // Crédito con doble firma: quién lo autorizó (lo registró) y quién firmó, a quién le falta o quién no lo aprobó.
  // Los créditos de antes del 13 dic no tienen firma y no muestran nada.
  function firmaTxt(f) {
    if (!f) return '';
    const quien = esc(f.autorizo || 'El bot');
    if (f.estado === 'ejecutado') return `<small class="deu-firma ok">🔑 Autorizó ${quien} · firmó ${esc(f.firmaron.join(' y '))}</small>`;
    if (f.estado === 'pendiente') return `<small class="deu-firma esp">🔑 Autorizó ${quien} · esperando firma de ${esc(f.faltan.join(' y '))}</small>`;
    if (f.rechazo) return `<small class="deu-firma no">✕ ${esc(f.rechazo)} no aprobó este crédito${f.motivo ? `: «${esc(f.motivo)}»` : ''} · autorizó ${quien}</small>`;
    return '';
  }

  // Quién respalda cada crédito (Luis, 17 dic): si el cliente no paga, lo cubre esa persona al precio que se le dio.
  const avaMini = (p) => `<span class="deu-ava" aria-hidden="true">${typeof avatar === 'function' ? avatar({ nombre: p.nombre || p.responsable || '?', usuario: p.usuario || p.responsable_usuario }) : ''}</span>`;
  const resp = (x) => x.responsable ? `<small class="deu-resp">${avaMini(x)}<span>Respalda <b>${esc(x.responsable)}</b></span></small>` : '';
  function respaldo(d) {
    const l = (d.respaldo || []).filter((r) => +r.monto > 0);
    if (!l.length) return '';
    return `<div class="deu-respaldo">${l.map((r) => {
      const p = d.cupo > 0 ? Math.min(1, +r.monto / +d.cupo) : 0;
      return `<div class="deu-rb">${avaMini(r)}<div><b>${esc(r.nombre)}</b> respalda <b>${money0(r.monto)}</b>${d.cupo > 0 ? `<small> de ${money0(d.cupo)}</small>` : ''}
        ${d.cupo > 0 ? `<i class="deu-cupo"><i style="width:${p * 100}%;background:${p >= 0.85 ? 'var(--err)' : p >= 0.6 ? 'var(--warn)' : '#45ffb0'}"></i></i>` : ''}</div></div>`;
    }).join('')}</div>`;
  }
  const cargados = (d) => (d.cargados || []).length ? `<details class="ajuste" style="margin-top:14px"><summary>🫵 Cargados a quien los respaldó (${d.cargados.length})</summary>
    <div class="deu-hist">${d.cargados.map((x) => `<div><span>${fecha(x.fecha)} · ${esc(x.cliente)} ${folio(x.id)} · ${esc(x.quien || '')}</span><b>${money0(x.monto)}</b></div>`).join('')}</div></details>` : '';

  // panel: cada cliente con sus ventas pendientes y un botón para cobrar
  async function abrir(alCambiar) {
    modal('<h2>💳 Deudores</h2><div class="muted small">Cargando…</div>', true);
    const pintar = async () => {
      const [d, plz, dl, cf, pide, adms] = await Promise.all([API.rpc('deudores').catch((e) => { toast(e.message, true); return null; }), API.rpc('creditos_con_plazo').catch(() => []),
        window.DobleLlave ? DobleLlave.lista().catch(() => null) : null,
        API.rpc('creditos_firma').catch(() => ({})),   // créditos con doble firma (migración 20261213_2100)
        API.rpc('credito_respaldo_mios').catch(() => []), API.rpc('credito_respaldo_opciones').catch(() => [])]);   // ¿quién lo respalda? (20261217_2330)
      if (!d || !dlg.open) return;
      // decisiones de doble llave esperando la firma del otro: 'perdida:venta:123' → la firma pendiente
      const pend = Object.fromEntries((dl?.lista || []).filter((x) => x.estado === 'pendiente' && ['perdida', 'perdida_regresar', 'credito'].includes(x.accion)).map((x) => [`${x.accion}:${x.clave}`, x]));
      const meToca = Object.values(pend).filter((x) => !x.admins.find((a) => a.id === ME?.id)?.firmo);
      const venc = Object.fromEntries((plz || []).map((x) => [x.venta_id, x]));
      const cuerpo = d.clientes.length ? d.clientes.map((c) => `
        <div class="deu-cli">
          <div class="deu-cli-h"><div><b>${esc(c.cliente)}</b>
            <div class="small muted">${c.telefono ? `<a href="tel:${tel(c.telefono)}">📞 ${esc(c.telefono)}</a> · ` : ''}debe ${hace(c.desde)}</div></div>
            <div class="deu-debe">${money0(c.debe)}</div></div>
          ${c.ventas.map((x) => `<div class="deu-v">
            <div class="deu-v-i"><span>${folio(x.id)} · ${fecha(x.fecha)}${x.vendedor ? ` · ${esc(x.vendedor)}` : ''}</span>
              ${resp(x)}${+x.total > 0 && adms.length > 1 ? `<small class="deu-resp-pedir">🙋 <select data-resp-pedir="${x.id}" aria-label="Quién lo respalda"><option value="">Cambiar quién lo respalda…</option>${adms.filter((a) => a.id !== x.responsable_id).map((a) => `<option value="${a.id}">${a.id === ME?.id ? 'Yo lo respaldo' : `Pedirle a ${esc(a.nombre)} (con su firma)`}</option>`).join('')}</select></small>` : ''}
              <small>${esc(x.productos || '')}</small>
              ${x.nota ? `<small class="muted">📝 ${esc(x.nota)}</small>` : ''}
              <small>Total ${money0(x.total)}${+x.pagado > 0 ? ` · ya pagó ${money0(x.pagado)}` : ''} · <b>falta ${money0(x.por_cobrar)}</b></small>
              ${venc[x.id] ? `<small style="color:${+venc[x.id].dias < 0 ? 'var(--err)' : +venc[x.id].dias <= 3 ? 'var(--warn)' : 'inherit'}">⏰ ${plazoTxt(+venc[x.id].dias)} · cobra ${esc(venc[x.id].admin)}</small>` : ''}
              ${firmaTxt(cf?.[x.id])}</div>
            <div class="deu-v-b"><button type="button" class="btn btn-sm btn-primary" data-cobrar="${x.id}" data-falta="${x.por_cobrar}" data-cli="${esc(c.cliente)}">Cobrar</button>
              ${+x.total > 0 && x.responsable_id
                ? (x.responsable_id === ME?.id ? `<button type="button" class="btn btn-sm btn-ghost" data-cargar="${x.id}" data-falta="${x.por_cobrar}" data-cli="${esc(c.cliente)}" title="No va a pagar: lo cubres tú al precio que se le dio y pasa a tu préstamo">🫵 Me lo cargo</button>` : '')
                : `<button type="button" class="btn btn-sm btn-ghost" data-perder="${x.id}" data-falta="${x.por_cobrar}" data-cli="${esc(c.cliente)}" title="El faltante no se va a reponer: necesita la firma de los dos administradores">${pend['perdida:venta:' + x.id] ? '🔑 No pagará' : 'No pagará'}</button>`}</div>
          </div>${pend['credito:credito:' + x.id] && cf?.[x.id]?.me_toca ? `<div class="deu-perdida" data-firma-credito="${x.id}"></div>` : ''}${pend['perdida:venta:' + x.id] ? `<div class="deu-perdida" data-slot="perdida" data-venta="${x.id}" data-cli="${esc(c.cliente)}" data-falta="${x.por_cobrar}"></div>` : ''}`).join('')}
        </div>`).join('') : '<div class="empty">Nadie te debe. 🎉</div>';
      const perdidos = (d.perdidos || []).length ? `<details class="ajuste" style="margin-top:14px"><summary>Dados por perdidos (${d.perdidos.length}) · ${money0(d.perdidos.reduce((s, x) => s + +x.debe, 0))}</summary>
        <div class="deu-hist">${d.perdidos.map((x) => `<div><span>${fecha(x.fecha)} · ${esc(x.cliente)} ${folio(x.id)}${x.quien ? ` · ${esc(x.quien)}` : ''}</span><b>${money0(x.debe)}</b>
          <button type="button" class="btn btn-sm btn-ghost" data-regresar="${x.id}" data-cli="${esc(x.cliente)}">${pend['perdida_regresar:venta:' + x.id] ? '🔑 Regresó' : 'Regresó'}</button></div>
          ${pend['perdida_regresar:venta:' + x.id] ? `<div class="deu-perdida" data-slot="perdida_regresar" data-venta="${x.id}" data-cli="${esc(x.cliente)}"></div>` : ''}`).join('')}</div></details>` : '';
      const cobrados = d.cobrados.length ? `<details class="ajuste" style="margin-top:14px"><summary>Últimos cobros</summary>
        <div class="deu-hist">${d.cobrados.map((m) => `<div><span>${fecha(m.fecha)} · ${esc(m.cliente)} ${folio(m.venta)}</span><b>${+m.monto < 0 ? '−' : '+'}${money0(Math.abs(m.monto))} ${m.cuenta === 'caja' ? '💵' : '🏦'}</b></div>`).join('')}</div></details>` : '';
      dlg.querySelector('.modal-body').innerHTML = `<button type="button" class="modal-x" data-close aria-label="Cerrar">✕</button>
        <h2>💳 Deudores</h2>
        <div class="muted small" style="margin-bottom:12px">${d.clientes.length ? `Te deben <b>${money0(d.total)}</b> entre ${d.clientes.length} cliente${d.clientes.length === 1 ? '' : 's'}. Cuando te paguen, toca <b>Cobrar</b> y el dinero entra al banco o a tu efectivo.` : 'Las ventas a crédito aparecen aquí hasta que se cobran.'}</div>
        ${meToca.length ? `<div class="deu-firmas">🔑 <span>${esc(meToca[0].propuso ? DobleLlave.nombre(meToca[0].propuso) : 'Tu compañero')} firmó ${meToca.length === 1 ? 'una decisión' : `${meToca.length} decisiones`} y falta la tuya. Están marcadas abajo.</span></div>` : ''}
        ${pide.length ? `<div class="deu-firmas deu-pide">🙋 <span>Te piden respaldar ${pide.length === 1 ? 'un crédito' : `${pide.length} créditos`}. Si aceptas, pasa a tu nombre (y a tu cupo); si no, se queda con quien lo tiene.</span></div>
          ${pide.map((p) => `<div class="deu-v deu-pide-v"><div class="deu-v-i"><span><b>${folio(p.venta_id)}</b> · ${esc(p.cliente || 'Sin nombre')} · falta <b>${money0(p.por_cobrar)}</b></span><small>Te lo pide ${esc(p.pidio)}</small></div>
            <div class="deu-v-b"><button type="button" class="btn btn-sm btn-primary" data-resp-si="${p.id}">Acepto respaldarlo</button><button type="button" class="btn btn-sm btn-ghost" data-resp-no="${p.id}">No</button></div></div>`).join('')}` : ''}
        ${respaldo(d)}${cuerpo}${cargados(d)}${perdidos}${cobrados}`;
      if (Object.keys(pend).some((k) => k.startsWith('perdida_regresar:'))) $('details.ajuste', dlg)?.setAttribute('open', '');
      $$('[data-slot]', dlg).forEach((slot) => slot.append(anillo(slot.dataset.slot, slot.dataset, pend[`${slot.dataset.slot}:venta:${slot.dataset.venta}`])));
      $$('[data-firma-credito]', dlg).forEach((slot) => {
        const p = pend['credito:credito:' + slot.dataset.firmaCredito];
        slot.append(DobleLlave.crear({ accion: 'credito', clave: p.clave, params: p.params, resumen: p.resumen, pendiente: p,
          etiqueta: 'Firmar este crédito', alHecho: async () => { toast('Crédito firmado'); await pintar(); alCambiar?.(); } }));
      });
      $$('[data-resp-pedir]', dlg).forEach((sel) => sel.addEventListener('change', async () => {
        if (!sel.value) return;
        sel.disabled = true;
        try { const r = await API.rpc('credito_respaldo_pedir', { p_venta: +sel.dataset.respPedir, p_admin: sel.value }); toast(r.mensaje || 'Listo'); await pintar(); alCambiar?.(); }
        catch (e) { toast(e.message, true); sel.disabled = false; sel.value = ''; }
      }));
      $$('[data-resp-si], [data-resp-no]', dlg).forEach((b) => b.addEventListener('click', async () => {
        const si = 'respSi' in b.dataset; b.disabled = true;
        try { await API.rpc('credito_respaldo_contestar', { p_solicitud: +(b.dataset.respSi || b.dataset.respNo), p_acepta: si }); toast(si ? 'Listo: ahora tú lo respaldas' : 'Le dijiste que no: se queda con quien lo tiene'); await pintar(); alCambiar?.(); }
        catch (e) { toast(e.message, true); b.disabled = false; }
      }));
      $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
      $$('[data-cobrar]', dlg).forEach((b) => b.addEventListener('click', () => formCobro(b)));
      $$('[data-perder]', dlg).forEach((b) => b.addEventListener('click', () => formPerdida(b)));
      $$('[data-cargar]', dlg).forEach((b) => b.addEventListener('click', () => formCargar(b)));
      $$('[data-regresar]', dlg).forEach((b) => b.addEventListener('click', () => {
        const fila = b.parentElement;
        if (fila.nextElementSibling?.classList.contains('deu-perdida')) { fila.nextElementSibling.remove(); return; }
        const caja = document.createElement('div');
        caja.className = 'deu-perdida';
        caja.append(anillo('perdida_regresar', { venta: b.dataset.regresar, cli: b.dataset.cli }));
        fila.after(caja); FX.tap();
      }));
    };

    // Doble llave (web/doble-llave.js): dar por perdida o regresar una deuda necesita la firma de los dos administradores.
    function anillo(accion, x, pendiente = null, validar = null) {
      const regresar = accion === 'perdida_regresar';
      return DobleLlave.crear({
        accion, clave: `venta:${x.venta}`, params: { venta: +x.venta }, pendiente, validar,
        etiqueta: regresar ? `${x.cli} regresó: vuelve a Deudores` : `${x.cli} no pagará ${money0(+x.falta)}`,
        resumen: regresar ? `Regresar a Deudores a ${x.cli} (${folio(+x.venta)})` : `Dar por perdida la deuda de ${x.cli} (${folio(+x.venta)}, ${money0(+x.falta)})`,
        alHecho: async () => {
          toast(regresar ? `${x.cli} regresó a Deudores` : `${x.cli}: ${money0(+x.falta)} dados por perdidos`);
          await pintar(); alCambiar?.();
        },
      });
    }

    // El cliente no va a pagar: sale de la lista de cobro. No cambia ningún número (lo que debe ya está restado de la
    // utilidad desde que quedó a crédito); solo deja de recordarse. Se puede regresar con «Regresó».
    function formPerdida(b) {
      const fila = b.closest('.deu-v');
      if (fila.nextElementSibling?.classList.contains('deu-form')) { fila.nextElementSibling.remove(); return; }
      $$('.deu-form', dlg).forEach((f) => f.remove());
      if (fila.nextElementSibling?.dataset.slot) { fila.nextElementSibling.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; } // ya hay firma pendiente
      fila.insertAdjacentHTML('afterend', `<form class="deu-form deu-perdida" onsubmit="return false">
        <label class="field"><span>¿Por qué ${esc(b.dataset.cli)} ya no va a pagar ${money0(+b.dataset.falta)}?</span><input name="m" maxlength="200" placeholder="Ej. se fue y no contesta" required></label>
        <span class="small muted">Sale de la lista y queda como pérdida. Es una decisión de los dos: pon tu firma y se hace cuando firme tu compañero.</span></form>`);
      const f = fila.nextElementSibling;
      // el motivo viaja con la primera firma; el segundo firma lo mismo que propuso el primero
      f.append(anillo('perdida', { venta: b.dataset.perder, cli: b.dataset.cli, falta: b.dataset.falta }, null, () => {
        if (f.m.value.trim()) return { motivo: f.m.value.trim() };
        FX.error(); toast('Escribe por qué ya no va a pagar', true); f.m.focus(); return false;
      }));
      f.m.focus();
    }

    // 🫵 Me lo cargo: quien respalda el crédito lo cubre al precio que se le dio; pasa a su préstamo (se paga con ✂️ corte).
    function formCargar(b) {
      const fila = b.closest('.deu-v');
      if (fila.nextElementSibling?.classList.contains('deu-form')) { fila.nextElementSibling.remove(); return; }
      $$('.deu-form', dlg).forEach((f) => f.remove());
      fila.insertAdjacentHTML('afterend', `<form class="deu-form deu-perdida">
        <label class="field"><span>¿Por qué ${esc(b.dataset.cli)} ya no va a pagar ${money0(+b.dataset.falta)}?</span><input name="m" maxlength="200" placeholder="Ej. se fue y no contesta" required></label>
        <span class="small muted">Tú respaldaste este crédito: ${money0(+b.dataset.falta)} pasan a tu préstamo al precio que se le dio (no al costo) y se pagan con ✂️ Corte contra tu utilidad. No se mueve dinero y no se puede deshacer.</span>
        <div class="deu-form-a"><span></span><button class="btn btn-primary" type="submit">🫵 Me lo cargo</button></div></form>`);
      const f = fila.nextElementSibling;
      f.m.focus();
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (f.m.value.trim().length < 4) { FX.error(); return toast('Escribe por qué ya no va a pagar', true); }
        let r = null;
        await run($('button[type=submit]', f), async () => { r = await API.rpc('credito_cargar', { p_venta: +b.dataset.cargar, p_motivo: f.m.value.trim() }); });
        if (!r) return;
        FX.exito();
        toast(`🫵 Te cargaste ${money0(r.monto)} de ${b.dataset.cli}. Tu préstamo: ${money0(r.prestamo_pendiente)}`);
        await pintar(); alCambiar?.();
      });
    }

    function formCobro(b) {
      const fila = b.closest('.deu-v');
      if (fila.nextElementSibling?.classList.contains('deu-form')) { fila.nextElementSibling.remove(); return; }
      $$('.deu-form', dlg).forEach((f) => f.remove());
      const falta = +b.dataset.falta;
      let cta = 'banco';
      fila.insertAdjacentHTML('afterend', `<form class="deu-form">
        <label class="field"><span>¿Cuánto pagó ${esc(b.dataset.cli)}?</span><input name="m" type="number" min="1" max="${falta}" step="any" inputmode="decimal" value="${falta}" required></label>
        <div class="field"><span>¿Cómo pagó?</span><div class="seg seg-sm" data-cta><button type="button" data-c="banco" class="on">🏦 Transferencia</button><button type="button" data-c="caja">💵 Efectivo</button></div></div>
        <div class="deu-dep" data-dep hidden></div>
        <div class="deu-form-a"><span class="small muted" data-resto></span><button class="btn btn-primary" type="submit">Ya lo cobré</button></div></form>`);
      const f = fila.nextElementSibling;
      const resto = () => { const m = +f.m.value || 0; $('[data-resto]', f).textContent = m >= falta ? 'Queda pagada' : m > 0 ? `Seguirá debiendo ${money0(falta - m)}` : ''; };
      // Si pagó por transferencia y en el banco hay un depósito sin venta del mismo monto, se ofrece:
      // «Hay un depósito de $2,350 · 12 dic · Pedro… ¿es este?». Si se elige, el cobro queda ligado a ese depósito.
      const deps = API.rpc('depositos_lista', { p_estado: 'sin_venta' }).catch(() => []);
      let elegido = null;
      const sugerir = async () => {
        const m = +f.m.value || 0, lista = (await deps) || [], slot = $('[data-dep]', f);
        const igual = cta === 'banco' && m > 0 ? lista.filter((d) => Math.abs(+d.monto - m) < 0.005) : [];
        if (!igual.some((d) => d.id === elegido)) elegido = null;
        slot.innerHTML = igual.map((d) => `<button type="button" class="deu-dep-b${d.id === elegido ? ' on' : ''}" data-dep-id="${d.id}">
          ${d.id === elegido ? '✅ Es este depósito:' : '🏦 Hay un depósito de'} <b>${money0(d.monto)}</b> · ${fecha(d.fecha)}${d.remitente ? ` · ${esc(d.remitente)}` : ''}${d.id === elegido ? '' : ' · <u>¿es este?</u>'}</button>`).join('');
        slot.hidden = !igual.length;
        $$('[data-dep-id]', slot).forEach((x) => x.addEventListener('click', () => { elegido = elegido === +x.dataset.depId ? null : +x.dataset.depId; FX.tap(); sugerir(); }));
      };
      resto(); sugerir(); f.m.addEventListener('input', () => { resto(); sugerir(); }); f.m.focus(); f.m.select();
      $$('[data-cta] [data-c]', f).forEach((x) => x.addEventListener('click', () => { cta = x.dataset.c; $$('[data-cta] [data-c]', f).forEach((y) => y.classList.toggle('on', y === x)); FX.tap(); sugerir(); }));
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const monto = +f.m.value;
        if (!(monto > 0)) return toast('Escribe cuánto pagó', true);
        if (monto > falta + 0.005) return toast(`Solo debe ${money0(falta)}`, true);
        let r = null;
        await run($('button[type=submit]', f), async () => {
          r = elegido && cta === 'banco'
            ? await API.rpc('cobrar_credito_deposito', { p_venta: +b.dataset.cobrar, p_deposito: elegido })
            : await API.rpc('cobrar_credito', { p_venta: +b.dataset.cobrar, p_monto: monto, p_cuenta: cta });
        });
        if (!r) return;
        FX.exito();
        const conDep = elegido && cta === 'banco' ? ' · depósito ligado' : '';
        toast(+r.por_cobrar > 0 ? `Cobrado ${money0(monto)}${conDep} · aún debe ${money0(r.por_cobrar)}` : `Cobrado ${money0(monto)}${conDep} · ¡${b.dataset.cli} ya no debe nada!`);
        await pintar();
        alCambiar?.();
      });
    }
    await pintar();
  }

  window.Deudores = { aviso, abrir, recordatorio };
})();
