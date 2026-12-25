/* Caja y pagos · salidas con DOBLE LLAVE (migración 20261211_2200, 10 dic 2026, Luis).
   Todo gasto se PROPONE (proponer_gasto) con la firma de quien lo registra y se hace cuando firma el otro administrador.
   Aquí viven: el formulario «Registrar gasto», la franja de firmas pendientes, el tablero de «Salidas del negocio» y la
   lista de gastos del mes. Reemplaza a gastos-panel.js. Las reglas las vuelve a revisar la base; aquí solo se adelantan. */
(function () {
  const BOT = {
    gas: { e: '⛽', t: 'Gas', s: 'lo que no es de paquetes', c: '#ffb547' },
    paquete: { e: '📦', t: 'Gasolina por envío', s: '$50 por venta enviada', c: '#ffc36b' },   // la paga la base, venta por venta (20261222_0100): no se escribe a mano
    mandado: { e: '🚗', t: 'Mandado', s: 'encargos del negocio · $500/semana', c: '#ffd27a' },
    taxi: { e: '🚕', t: 'Taxi / Uber', s: 'transporte, no gasolina', c: '#ff8a5c' },
    propina: { e: '🤝', t: 'Propinas', s: 'encargados de paquetería', c: '#ff7ab8' },
    ml: { e: '🛒', t: 'Mercado Libre', s: 'hasta $3,000 cada 15 días', c: '#ffe14d' },
    recarga: { e: '📱', t: 'Recarga', s: '$100, una al mes', c: '#3fe4ff' },
    insumos: { e: '🧺', t: 'Insumos', s: 'hasta $5,000 por semana', c: '#45ffb0' },
    renta: { e: '🏠', t: 'Renta', s: 'se cobra sola cada lunes', c: '#8f6bff' },
    recoleccion: { e: '🚚', t: 'Recolección', s: '$2,000 fijos por misión', c: '#5cc8ff' },   // misión de recolección de la recarga (regla de Luis, 21 dic: fijo, no más)
  };
  const ORDEN = ['gas', 'paquete', 'mandado', 'taxi', 'propina', 'ml', 'recarga', 'insumos', 'renta', 'recoleccion'];
  const TIPOS = ORDEN.filter((k) => k !== 'paquete');   // los que se registran a mano
  const ML_CATS = [['bolsas', '🛍️ Bolsas'], ['empaque', '📦 Empaque'], ['insumos', '🧺 Insumos']];
  const botonDe = (g) => g.boton || (g.categoria === 'gasolina' ? (/gasolina por envío/i.test(g.concepto || '') ? 'paquete' : 'gas') : g.categoria === 'taxis' ? 'taxi' : g.categoria === 'propinas' ? 'propina' : g.categoria === 'recarga' ? 'recarga' : g.categoria === 'renta' ? 'renta'
    : g.beneficiario === 'Mercado Libre' ? 'ml' : 'insumos');
  const corto = (n) => DobleLlave.nombre(n || '');
  const hace = (t) => { const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : fecha(t); };
  const pct = (a, b) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);
  const limpiar = (c) => String(c || '').split(' · 🔑 ')[0].replace(/^⛽ /, '');

  // Lo que la base diría de la regla (solo para avisar antes; la base lo calcula de verdad al proponer)
  function reglaLocal(boton, monto, R) {
    if (!R) return null;
    if (boton === 'gas') {
      const g = (R.gas || []).find((x) => x.id === ME?.id);
      if (!g) return null;
      if (g.auto) return `Tu gasolina de paquetes se paga sola: ${money0(g.por_paquete)} por cada venta marcada «enviado», sin tope. Si fue un encargo del negocio, usa 🚗 Mandado`;
      if (+g.propuesto + monto > +g.tope + 0.005) return `Gasolina (no de paquetes): el tope de hoy es ${money0(g.tope)}${+g.propuesto ? ` y ya llevas ${money0(g.propuesto)}` : ''}`;
    } else if (boton === 'mandado') {
      if (R.mandado && +R.mandado.uso + monto > +R.mandado.tope + 0.005) return `Mandados: el tope es ${money0(R.mandado.tope)} por semana${+R.mandado.uso ? ` y ya llevas ${money0(R.mandado.uso)}` : ''}`;
    } else if (boton === 'ml') {
      if (+R.ml.uso + monto > +R.ml.tope + 0.005) return `Mercado Libre: ${money0(+R.ml.uso + monto)} en 15 días (tope ${money0(R.ml.tope)})`;
    } else if (boton === 'insumos') {
      if (+R.insumos.uso + monto > +R.insumos.tope + 0.005) return `Insumos: ${money0(+R.insumos.uso + monto)} esta semana (tope ${money0(R.insumos.tope)})`;
    } else if (boton === 'recarga') {
      if (+R.recarga.uso > 0) return 'La recarga de este mes ya está pagada o propuesta';
      if (monto && Math.abs(monto - +R.recarga.monto) > 0.005) return `La recarga es de ${money0(R.recarga.monto)}`;
    }
    return null;
  }
  // medidor de la regla de cada botón: [usado, tope, texto]
  function medidor(boton, R) {
    if (!R) return null;
    if (boton === 'gas') { const g = (R.gas || []).find((x) => x.id === ME?.id); return g ? [+g.propuesto, +g.tope, g.auto ? 'la de paquetes se paga sola' : `${money0(g.propuesto)} de ${money0(g.tope)} hoy`] : null; }
    if (boton === 'mandado') return R.mandado ? [+R.mandado.uso, +R.mandado.tope, `${money0(R.mandado.uso)} de ${money0(R.mandado.tope)} esta semana`] : null;
    if (boton === 'ml') return [+R.ml.uso, +R.ml.tope, `${money0(R.ml.uso)} de ${money0(R.ml.tope)} en 15 días`];
    if (boton === 'insumos') return [+R.insumos.uso, +R.insumos.tope, `${money0(R.insumos.uso)} de ${money0(R.insumos.tope)} esta semana`];
    if (boton === 'recarga') return [+R.recarga.uso, +R.recarga.monto, +R.recarga.uso ? 'la de este mes ya está' : 'falta la de este mes'];
    return null;
  }
  const barra = (m, c) => m ? `<span class="cs-med"><i style="width:${m[1] ? pct(m[0], m[1]) : m[0] ? 100 : 0}%;--c:${m[0] > m[1] + 0.005 ? 'var(--err)' : c}"></i></span><small>${esc(m[2])}</small>` : '';

  const rangoMes = () => { const [y, mo] = diaMX().split('-').map(Number); return { desde: isoMX(`${y}-${String(mo).padStart(2, '0')}-01`), hasta: isoMX(mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, '0')}-01`), etiqueta: 'Este mes' }; };

  /* ───────────── Registrar gasto ───────────── */
  // d: la tesorería ya cargada (vendedores con su efectivo y el banco) · alCambiar: recargar la pantalla
  async function formGasto(d, { boton = '', alCambiar = () => {} } = {}) {
    let T = null, MD = null;
    try { [T, , MD] = await Promise.all([API.rpc('gastos_tablero', { p_desde: rangoHoy().desde, p_hasta: rangoHoy().hasta }), DobleLlave.lista('gasto'),
      API.rpc('gasolina_mandado_uso').catch(() => null)]); }
    catch (e) { return toast(e.message, true); }
    const R = T.reglas;
    R.mandado = MD;
    // 🚚 recolección: montos de config y a quién se le paga (las personas de la tesorería; McLovin primero)
    const RC = await API.rpc('recoleccion_montos').catch(() => ({ pago: 2000, ultima: null }));
    const esVicente = (x) => /mclovin|vicente/i.test(`${x.usuario || ''} ${x.nombre || ''}`);
    const PARA = (d.vendedores || []).slice().sort((a, x) => esVicente(x) - esVicente(a));
    modal(`<div class="cs-form"><h2>🧾 Registrar gasto</h2>
      <div class="muted small">Se guarda con <b>doble llave</b>: tu firma lo propone y se hace cuando firma el otro administrador. Mientras, no toca el banco ni el efectivo.</div>
      <div class="cs-tipos" role="radiogroup" aria-label="Tipo de gasto">${TIPOS.map((k) => { const b = BOT[k]; const m = medidor(k, R); return `<button type="button" role="radio" aria-checked="${k === boton}" class="cs-tipo ${k === boton ? 'on' : ''}" data-b="${k}" style="--c:${b.c}">
        <span class="cs-tipo-e">${b.e}</span><b>${b.t}</b><small>${b.s}</small>${m ? `<span class="cs-tipo-m">${barra(m, b.c)}</span>` : ''}</button>`; }).join('')}</div>
      <div id="csf"></div></div>`, true);
    const caja = $('#csf', dlg);
    const pinta = (b) => {
      boton = b;
      $$('.cs-tipo', dlg).forEach((x) => { x.classList.toggle('on', x.dataset.b === b); x.setAttribute('aria-checked', x.dataset.b === b); });
      FX.tap();
      if (b === 'renta') return pintaRenta();
      pintaForm();
    };
    $$('.cs-tipo', dlg).forEach((x) => x.addEventListener('click', () => pinta(x.dataset.b)));

    async function pintaRenta() {
      caja.innerHTML = '<div class="empty">Cargando…</div>';
      try {
        await API.rpc('renta_al_dia');
        const g = await API.rpc('gastos_fijos');
        const diaL = (x) => new Date(x + 'T12:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'short' });
        const est = (r) => r.estado === 'pagada' ? (r.cuenta === 'caja' ? `✓ del efectivo de ${esc(r.de || '—')}` : '✓ del banco') : r.estado === 'por_pagar' ? '⏳ por pagar del banco (Luis)' : '↩ revertida';
        caja.innerHTML = `<div class="cs-renta"><p>🏠 ${money0(g.renta_monto)} cada lunes, sola: no se registra a mano. Siguiente: <b>${diaL(g.proximo_lunes)}</b>.</p>
          ${g.rentas.length ? `<div class="cs-rl">${g.rentas.map((r) => `<div><span>${diaL(r.lunes)}</span><span>${est(r)}</span></div>`).join('')}</div>` : '<div class="empty">Todavía no toca ninguna</div>'}</div>`;
      } catch (e) { caja.innerHTML = `<div class="alert alert-err">${esc(e.message)}</div>`; }
    }

    // 📦 gasolina por envío: lo que falta pagar por venta. Luis transfiere del banco y lo registra; el monto lo pone la base.
    async function pintaPaquetes(box) {
      const v = PARA.find(esVicente);
      const id = ME?.dueno && v ? v.vendedor_id : ME?.id;
      let e;
      try { e = await API.rpc('gasolina_paquetes_estado', { p_persona: id }); } catch { return; }   // la base aún no la tiene
      if (!box.isConnected) return;
      const P = e.pendientes || [], total = P.length * +e.por_paquete;
      const nums = P.map((x) => `#${x.venta_id}`).join(' ');
      box.innerHTML = `<div class="cs-info" style="--c:${BOT.paquete.c}">📦 Gasolina por envío${ME?.dueno && v ? ` de ${esc(corto(v.nombre))}` : ''}: ${P.length
        ? `faltan <b>${P.length}</b> × ${money0(e.por_paquete)} = <b>${money0(total)}</b><br><small>Ventas ${esc(nums)}</small>` : 'todo pagado'}
        ${P.length && ME?.dueno ? '<div style="margin-top:8px"><button type="button" class="btn btn-sm" data-gpaq>🏦 Ya se los transferí: registrar</button></div>' : ''}</div>`;
      $('[data-gpaq]', box)?.addEventListener('click', (ev) => run(ev.currentTarget, async () => {
        if (!confirm(`¿Ya transferiste ${money0(total)} del banco a ${v.nombre}? Se registra el gasto de las ventas ${nums}.`)) return;
        const r = await API.rpc('gasolina_paquetes_pagar', { p_persona: id, p_ventas_json: P.map((x) => x.venta_id), p_cuenta: 'banco' });
        toast(`📦 Gasolina de ${r.pagados} envío${+r.pagados === 1 ? '' : 's'} · ${money0(r.monto)} del banco`);
        pintaPaquetes(box); alCambiar();
      }));
    }

    function pintaForm() {
      const b = boton, conEf = d.vendedores.filter((x) => +x.en_poder > 0);
      let origen = 'banco', mixV = conEf[0]?.vendedor_id || '', cat = 'bolsas';
      const bolsa = T.bolsa;
      const porQue = +bolsa.mi_efectivo > 0.005 ? `traes ${money0(bolsa.mi_efectivo)} del negocio: úsalo primero` : +bolsa.padawan > 0.005 ? `Padawan trae ${money0(bolsa.padawan)}: que pague él` : '';
      caja.innerHTML = `<form id="csform" autocomplete="off">
        ${b === 'gas' ? `<div class="cs-info" style="--c:${BOT.gas.c}">⛽ Aquí va solo la gasolina que <b>no</b> es de paquetes · ${esc(medidor('gas', R)?.[2] || '')}</div><div id="csgpaq"></div>` : ''}
        ${b === 'mandado' ? `<div class="cs-info" style="--c:${BOT.mandado.c}">🚗 Gasolina para un encargo del negocio · ${esc(medidor('mandado', R)?.[2] || '')}</div>
          <label class="field"><span>¿A dónde fuiste y para qué?</span><textarea name="det" rows="2" maxlength="200" minlength="8" required placeholder="Ej. a la central de abastos por bolsas y cinta"></textarea></label>` : ''}
        ${b === 'ml' ? `<div class="field"><span>¿Qué compraste?</span><div class="chips" id="cscat">${ML_CATS.map(([k, l]) => `<button type="button" class="chip ${k === cat ? 'on' : ''}" data-k="${k}">${l}</button>`).join('')}</div></div>` : ''}
        ${b === 'insumos' ? `<label class="field"><span>¿A quién se le paga?</span><input name="ben" maxlength="120" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Nombre de la persona o negocio" required></label>
          <div class="row"><label class="field cs-cant"><span>¿Cuántas?</span><input name="cant" maxlength="20" inputmode="text" placeholder="Ej. 3 kg"></label>
            <label class="field"><span>¿Qué fue exactamente?</span><input name="que" maxlength="120" placeholder="Ej. café verde de Chiapas" required></label></div>
          <label class="field"><span>Descripción <i class="muted">(opcional)</i></span><textarea name="desc" rows="2" maxlength="200" placeholder="Para qué es, detalles…"></textarea></label>` : ''}
        ${b === 'ml' ? '<label class="field"><span>Detalle de la compra</span><textarea name="det" rows="2" maxlength="200" required placeholder="Ej. 1200 bolsas kraft para medias"></textarea></label>' : ''}
        ${b === 'taxi' ? '<label class="field"><span>¿Qué viaje fue?</span><input name="det" maxlength="200" required placeholder="Ej. Uber a Polanco, entrega de pedido"></label>' : ''}
        ${b === 'recoleccion' ? `<div class="cs-info" style="--c:${BOT.recoleccion.c}">🚚 Misión de recolección de la recarga: ${money0(RC.pago)} fijos para quien la recoge (si lleva ayudantes, los paga él)${RC.ultima ? ` · la última fue el ${esc(fecha(RC.ultima))}` : ''}</div>
          <div class="field"><span>¿A quién se le paga?</span><div class="pick-row" id="csrpara">${PARA.map((x, i) => `<button type="button" class="pick ${i === 0 ? 'on' : ''}" data-p="${x.vendedor_id}"><span class="mini-ava">${avatar(x)}</span>${esc(x.nombre)}</button>`).join('')}</div></div>
          <label class="field"><span>¿Qué recarga fue?</span><input name="det" maxlength="200" minlength="8" required placeholder="Ej. recarga 2 del proveedor principal"></label>` : ''}
        ${b === 'propina' ? `<label class="field"><span>¿De qué paquetería?</span><input name="ben" maxlength="120" autocomplete="off" required placeholder="Ej. Estafeta, sucursal Centro"></label>
          <label class="field"><span>Detalle <i class="muted">(opcional)</i></span><input name="det" maxlength="200" placeholder="Ej. 6 envíos del viernes"></label>` : ''}
        <label class="field"><span>Monto</span><input name="m" type="number" min="0.01" step="any" inputmode="decimal" class="input-big" required value="${b === 'recarga' ? +R.recarga.monto : b === 'recoleccion' ? +RC.pago : ''}" ${b === 'recoleccion' ? 'readonly' : ''}></label>
        <div class="field"><span>¿De dónde sale?</span><div class="pick-row" id="csorig">
          <button type="button" class="pick on" data-o="banco"><span class="mini-ava mini-of">🏦</span>Banco<small>${money0(d.banco)}</small></button>
          ${conEf.map((x) => `<button type="button" class="pick" data-o="${x.vendedor_id}"><span class="mini-ava">${avatar(x)}</span>Efectivo de ${esc(x.nombre)}<small>trae ${money0(x.en_poder)}</small></button>`).join('')}
          <button type="button" class="pick cs-bolsa" data-o="bolsa" ${bolsa.permitida && b !== 'recoleccion' ? '' : 'disabled'} title="${esc(porQue || 'Lo pagas tú y el negocio te lo regresa solo')}"><span class="mini-ava mini-of">👛</span>De mi bolsa<small>${bolsa.permitida ? 'te lo regresa el negocio' : esc(porQue)}</small></button>
          <button type="button" class="pick" data-o="mixto" ${conEf.length ? '' : 'disabled'}><span class="mini-ava mini-of">🔀</span>Mixto<small>efectivo + banco</small></button></div>
          <div id="csmix" hidden>${conEf.length > 1 ? `<div class="pick-row" id="csmixv" style="margin-top:8px">${conEf.map((x) => `<button type="button" class="pick ${x.vendedor_id === mixV ? 'on' : ''}" data-mv="${x.vendedor_id}"><span class="mini-ava">${avatar(x)}</span>${esc(x.nombre)}<small>trae ${money0(x.en_poder)}</small></button>`).join('')}</div>` : ''}
            <label class="field" style="margin-top:8px"><span>💵 ¿Cuánto sale del efectivo? <i class="muted">el resto, del banco</i></span><input name="ef" type="number" min="1" step="any" inputmode="decimal"></label></div>
          <div class="small cs-bolsa-txt" id="csbolsa" hidden>👛 Lo pagas tú. El negocio te lo debe y, en cuanto te caiga efectivo del negocio (una venta, una comisión…), el sistema te lo regresa solo.</div>
        </div>
        <div class="cs-regla" id="csregla" hidden></div>
        <div class="cs-firma"><div id="csring"></div><button type="button" class="btn btn-ghost" data-close>Cerrar</button></div>
      </form>`;
      const f = $('#csform', caja);
      if (b === 'gas') pintaPaquetes($('#csgpaq', f));
      const monto = () => +f.m.value || 0;
      const vx = (id) => d.vendedores.find((x) => x.vendedor_id === id);
      const ponOrigen = (o) => {
        origen = o;
        $$('#csorig .pick', f).forEach((x) => x.classList.toggle('on', x.dataset.o === o));
        $('#csmix', f).hidden = o !== 'mixto';
        $('#csbolsa', f).hidden = o !== 'bolsa';
        FX.tap(); revisa();
      };
      const revisa = () => {
        const r = reglaLocal(b, monto(), R);
        const w = $('#csregla', f);
        let err = '';
        // gasolina y mandados: la regla es candado (la base no deja proponer por encima del tope)
        if (r && ['gas', 'mandado'].includes(b)) err = r;
        const vo = !['banco', 'mixto', 'bolsa'].includes(origen) ? vx(origen) : null;
        if (vo && monto() > +vo.en_poder + 0.005) err = `${vo.nombre} solo trae ${money0(vo.en_poder)} en efectivo`;
        if (origen === 'mixto') { const ef = +f.ef.value || 0, mv = vx(mixV); if (ef && mv && ef > +mv.en_poder + 0.005) err = `${mv.nombre} solo trae ${money0(mv.en_poder)}`; else if (ef && ef >= monto()) err = 'En mixto el efectivo va menos que el total'; }
        w.hidden = !r && !err;
        w.className = 'cs-regla' + (err ? ' err' : '');
        w.innerHTML = err ? `✕ ${esc(err)}` : r ? `<b>⚠ Fuera de regla</b> · ${esc(r)}.<br><span class="small">Puedes guardarlo de todos modos: se marca «fuera de regla» y el otro administrador decide al firmar.</span>` : '';
        return err;
      };
      $$('#csorig .pick', f).forEach((x) => x.addEventListener('click', () => { if (!x.disabled) ponOrigen(x.dataset.o); }));
      $$('#csmixv .pick', f).forEach((x) => x.addEventListener('click', () => { mixV = x.dataset.mv; $$('#csmixv .pick', f).forEach((y) => y.classList.toggle('on', y === x)); revisa(); }));
      $$('#cscat .chip', f).forEach((x) => x.addEventListener('click', () => { cat = x.dataset.k; $$('#cscat .chip', f).forEach((y) => y.classList.toggle('on', y === x)); FX.tap(); }));
      let para = PARA[0]?.vendedor_id || null;
      $$('#csrpara .pick', f).forEach((x) => x.addEventListener('click', () => { para = x.dataset.p; $$('#csrpara .pick', f).forEach((y) => y.classList.toggle('on', y === x)); FX.tap(); }));
      f.addEventListener('input', revisa);
      f.addEventListener('submit', (e) => e.preventDefault());
      // el formulario se dibuja después de abrir la ventana: su «Cerrar» no lo conectó modal() (Vicente, 15 dic)
      $('[data-close]', f)?.addEventListener('click', () => dlg.close());
      const ring = DobleLlave.crear({
        accion: 'gasto', etiqueta: 'Guardar con doble llave',
        validar: () => {
          if (!f.reportValidity()) return false;
          const err = revisa(); if (err) { toast(err, true); return false; }
          if (origen === 'mixto' && !(+f.ef.value > 0)) { f.ef.focus(); toast('Escribe cuánto sale del efectivo', true); return false; }
          const esEf = !['banco', 'mixto', 'bolsa'].includes(origen);
          if (b === 'recoleccion') {
            if (!para) { toast('Elige a quién se le paga', true); return false; }
            return { recoleccion: true, p_para: para, p_detalle: f.det.value, p_cuenta: esEf ? 'caja' : origen,
              p_vendedor: esEf ? origen : origen === 'mixto' ? mixV : null, p_efectivo: origen === 'mixto' ? +f.ef.value : null };
          }
          return {
            p_boton: b, p_cuenta: esEf ? 'caja' : origen, p_monto: monto(),
            p_vendedor: esEf ? origen : origen === 'mixto' ? mixV : null, p_efectivo: origen === 'mixto' ? +f.ef.value : null,
            p_categoria: b === 'ml' ? cat : null,
            p_concepto: ['ml', 'taxi', 'propina', 'mandado'].includes(b) ? f.det.value : b === 'insumos' ? f.que.value : null,
            p_beneficiario: b === 'insumos' || b === 'propina' ? f.ben.value : null,
            p_cantidad: b === 'insumos' ? f.cant.value || null : null, p_descripcion: b === 'insumos' ? f.desc.value || null : null,
          };
        },
        firmar: async (p) => {
          const r = p.recoleccion ? await API.rpc('proponer_recoleccion', (({ recoleccion, ...x }) => x)(p)) : await API.rpc('proponer_gasto', p);
          $$('input, textarea, #csorig .pick, #cscat .chip', f).forEach((x) => { x.disabled = true; });
          const otro = (r.admins || []).filter((a) => !a.firmo).map((a) => corto(a.nombre)).join(' y ');
          toast(`🔑 Firmaste ${r.resumen}. Falta la firma de ${otro}: hasta entonces no se mueve nada.`);
          alCambiar();
          return r;
        },
        alHecho: () => { FX.exito(); toast('Gasto hecho: firmaron los dos'); dlg.close(); alCambiar(); },
        alDesaparecer: () => { FX.error?.(); toast('El otro administrador no lo aprobó: no se movió nada', true); dlg.close(); alCambiar(); },
      });
      $('#csring', f).append(ring);
      revisa();
      (f.ben || f.det || f.m).focus();
    }
    if (boton) pinta(boton);
  }

  /* ───────────── Firmas pendientes (todas las decisiones de doble llave) ───────────── */
  const ICO = { gasto: '🧾', perdida: '💳', perdida_regresar: '↩️', admin_rol: '👤', almacen: '📦', solicitud: '⏳' };
  const ETQ = { gasto: 'Firmar gasto', admin_rol: 'Firmar cambio', almacen: 'Firmar movimiento', solicitud: 'Firmar', credito: 'Firmar crédito', pedido_cancelar: 'Firmar cancelación', apartado_soltar: 'Firmar para soltar', pedido_cambiar_producto: 'Firmar cambio', cambio_escasez: 'Aprobar cambio', corte: 'Firmar corte', corte_lote: 'Firmar corte de lote' };
  // acciones: solo esas (p. ej. ['almacen'] en la pantalla del almacén); sin acciones, todas
  // plegar: las que ya firmaste y solo esperan al otro quedan en un renglón que se abre (McLovin Crib, Vicente 24 dic)
  async function firmas(box, alCambiar = () => {}, { acciones = null, plegar = false } = {}) {
    if (!box) return;
    let r;
    try { r = await DobleLlave.lista(); } catch (e) { box.innerHTML = ''; return; }
    const pend = r.lista.filter((x) => x.estado === 'pendiente' && (!acciones || acciones.includes(x.accion)));
    if (!pend.length) { box.innerHTML = ''; return; }
    const mias = pend.filter((x) => x.admins.some((a) => a.id === ME?.id && !a.firmo));
    const tarjeta = (x) => { const falta = x.admins.filter((a) => !a.firmo).map((a) => corto(a.nombre)); const p = x.params || {};
        // si el resumen ya empieza con su emoji (⛽, 📥, 🎒…), ese es el ícono y no se repite en el texto
        const em = (x.resumen || '').match(/^(\p{Extended_Pictographic}\uFE0F?)\s*/u);
        return `<article class="cs-fc ${p.regla ? 'fuera' : ''}" data-id="${x.id}">
        <div class="cs-fc-i"><span class="cs-fc-e">${em ? em[1] : ICO[x.accion] || '🔑'}</span><div><b>${esc(em ? x.resumen.slice(em[0].length) : x.resumen)}</b>
          <small>Propuso ${esc(corto(x.propuso))} · ${hace(x.creado)}${p.de ? ` · ${esc(p.de)}` : ''}${p.concepto && x.accion === 'gasto' ? ` · ${esc(limpiar(p.concepto))}` : ''}</small>
          ${p.regla ? `<span class="cs-fc-r">⚠ Fuera de regla: ${esc(p.regla)}</span>` : ''}
          <span class="cs-fc-f">Falta: <b>${esc(falta.join(' y '))}</b></span></div></div>
        <div class="cs-fc-a"><div data-ring></div>${x.admins.some((a) => a.id === ME?.id && !a.firmo) ? '<button type="button" class="btn btn-sm btn-ghost cs-no" data-no>✕ No lo apruebo</button>' : ''}</div></article>`; };
    const abiertas = plegar ? mias : pend, listas = plegar ? pend.filter((x) => !mias.includes(x)) : [];
    const deQuien = [...new Set(listas.flatMap((x) => x.admins.filter((a) => !a.firmo).map((a) => corto(a.nombre))))].join(' y ');
    const conMia = listas.every((x) => x.admins.some((a) => a.id === ME?.id && a.firmo));
    box.innerHTML = `${abiertas.length ? `<section class="cs-firmas" aria-label="Decisiones esperando firma">
      <div class="cs-firmas-h"><h2>🔑 Esperando firma</h2><span>${mias.length ? `<b>${mias.length}</b> ${mias.length === 1 ? 'espera' : 'esperan'} la tuya` : 'todas tienen tu firma · falta la del otro'}</span></div>
      <div class="cs-firmas-l">${abiertas.map(tarjeta).join('')}</div></section>` : ''}
      ${listas.length ? `<details class="cs-firmas cs-listas"><summary><span aria-hidden="true">🔑</span><span><b>${listas.length === 1 ? '1 decisión espera' : `${listas.length} decisiones esperan`} a ${esc(deQuien)}</b>${conMia ? `<small>ya ${listas.length === 1 ? 'tiene' : 'tienen'} tu firma</small>` : ''}</span></summary>
        <div class="cs-firmas-l">${listas.map(tarjeta).join('')}</div></details>` : ''}`;
    pend.forEach((x) => {
      const card = $(`.cs-fc[data-id="${x.id}"]`, box);
      $('[data-ring]', card).append(DobleLlave.crear({ accion: x.accion, clave: x.clave, params: x.params, resumen: x.resumen, pendiente: x,
        etiqueta: ETQ[x.accion] || 'Firmar',
        alHecho: () => { toast(`Hecho: ${x.resumen}`); alCambiar(); }, alDesaparecer: alCambiar }));
      $('[data-no]', card)?.addEventListener('click', async () => {
        // un cambio por escasez ya se aplicó: rechazarlo no lo deshace, le carga el descuento a quien lo hizo
        const esc1 = x.accion === 'cambio_escasez', debe = +x.params?.descuento || 0;
        const que = esc1 ? `El pedido ya quedó cambiado y así se queda.${debe > 0 ? ` ${corto(x.propuso)} deberá ${money0(debe)} en efectivo.` : ''}` : 'Se cancela y no se mueve nada.';
        const m = await pedirTexto('✕ No lo apruebo', `${x.resumen}\n${que} ${corto(x.propuso)} verá el motivo.`, 'Motivo (opcional)', 'No lo apruebo', { opcional: true });
        if (m === null) return;
        try { await API.rpc('doble_llave_rechazar', { p_id: x.id, p_motivo: m || null }); FX.quitar?.(); toast(!esc1 ? 'Cancelado: no se movió nada' : debe > 0 ? `No aprobado: ${corto(x.propuso)} debe ${money0(debe)}` : 'No aprobado'); alCambiar(); }
        catch (e) { toast(e.message, true); }
      });
    });
  }

  /* ───────────── Tablero de salidas ───────────── */
  // gp: lo que se le debe a cada quien de su bolsa (agrupado) · alPagar(id, origen): reembolsar a mano
  async function tablero(box, { gp = {}, alCambiar = () => {}, abrirGasto = () => {}, alPagar = () => {} } = {}) {
    if (!box) return;
    box.innerHTML = `<div class="cs-tab">
      <div class="cs-tab-h"><div class="cs-per">${rangoHTML('mes', true, { quick: [['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes']] })}</div>
        <button type="button" class="btn btn-sm" data-lista>📋 Gastos del mes</button></div>
      <div data-cs-cuerpo><div class="empty">Cargando…</div></div></div>`;
    const cuerpo = $('[data-cs-cuerpo]', box);
    let n = 0;
    const cargar = async (rg) => {
      const yo = ++n;
      let T, L;
      const pedir = () => Promise.all([API.rpc('gastos_tablero', { p_desde: rg.desde, p_hasta: rg.hasta }), DobleLlave.lista('gasto')]);
      try { [T, L] = await pedir(); }
      catch (e) {
        // Un corte breve (Safari: «Load failed») no debe dejar el aviso pegado: se reintenta solo una vez
        const corte = /Sin conexión/.test(e.message);
        if (corte && yo === n) {
          await new Promise((r) => setTimeout(r, 1500));
          if (yo !== n) return;
          try { [T, L] = await pedir(); e = null; } catch (e2) { e = e2; }
        }
        if (e) {
          if (yo !== n) return;
          cuerpo.innerHTML = `<div class="alert alert-err cs-reint"><span>${esc(corte ? 'No se pudieron cargar las salidas: se cortó el internet un momento.' : e.message)}</span>
            <button type="button" class="btn btn-sm" data-reintentar>↻ Reintentar</button></div>`;
          $('[data-reintentar]', cuerpo).onclick = () => { cuerpo.innerHTML = '<div class="empty">Cargando…</div>'; cargar(rg); };
          return;
        }
      }
      if (yo !== n) return;
      const pend = L.lista.filter((x) => x.estado === 'pendiente');
      const pendTot = pend.reduce((t, x) => t + +x.params.monto, 0);
      const gpL = Object.entries(gp).map(([id, g]) => ({ id, ...g }));
      const gpTot = gpL.reduce((t, g) => t + g.m, 0);
      const tot = +T.total, ant = +T.anterior;
      const delta = ant > 0 ? Math.round(((tot - ant) / ant) * 100) : null;
      const pb = Object.fromEntries((T.por_boton || []).map((x) => [x.boton, x]));
      const maxB = Math.max(1, ...ORDEN.map((k) => +(pb[k]?.total || 0)));
      const maxP = Math.max(1, ...(T.por_persona || []).map((p) => +p.total));
      const R = T.reglas;
      const gauge = (k, usado, tope, txt) => { const p = tope ? pct(usado, tope) : usado ? 100 : 0; const malo = usado > tope + 0.005; return `<div class="cs-g ${malo ? 'malo' : ''}" style="--p:${p};--c:${malo ? 'var(--err)' : BOT[k].c}">
        <div class="cs-g-r"><span>${BOT[k].e}</span></div><div><b>${BOT[k].t}</b><small>${esc(txt)}</small></div></div>`; };
      cuerpo.innerHTML = `
        <div class="cs-k">
          <div class="cs-k-big"><span>Salió ${esc(rg.etiqueta.toLowerCase())}</span><b>${cuenta(tot)}</b>
            <small>${T.n} ${+T.n === 1 ? 'gasto' : 'gastos'}${delta !== null ? ` · <i class="${delta > 0 ? 'sube' : 'baja'}">${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)}%</i> vs el periodo anterior` : ''}</small></div>
          <div class="${pend.length ? 'warn' : ''}"><span>🔑 Esperan firma</span><b>${cuenta(pendTot)}</b><small>${pend.length ? `${pend.length} ${pend.length === 1 ? 'gasto' : 'gastos'} · no cuentan todavía` : 'nada pendiente'}</small></div>
          <div class="${gpTot ? 'warn' : ''}"><span>👛 Les debemos</span><b>${cuenta(gpTot)}</b><small>${gpTot ? 'pagaron de su bolsa · se regresa solo' : 'nadie puso de su bolsa'}</small></div>
        </div>
        <div class="cs-grid">
          <section class="cs-sec"><h3>¿En qué se va?</h3>
            <div class="cs-cats">${ORDEN.map((k) => { const x = pb[k]; const t = +(x?.total || 0); return `<button type="button" class="cs-cat" data-cat="${k}" style="--c:${BOT[k].c};--w:${(t / maxB) * 100}%">
              <span class="cs-cat-e">${BOT[k].e}</span><span class="cs-cat-t"><b>${BOT[k].t}</b><small>${x ? `${x.n} ${+x.n === 1 ? 'gasto' : 'gastos'}` : 'nada'}${tot ? ` · ${Math.round((t / tot) * 100)}%` : ''}</small></span>
              <span class="cs-cat-b"><i></i></span><b class="cs-cat-m">${money0(t)}</b></button>`; }).join('')}</div></section>
          <section class="cs-sec"><h3>Reglas <small>al momento</small></h3>
            <div class="cs-gs">${(R.gas || []).map((g) => { const malo = +g.propuesto > (+g.envios ? +g.tope : 0) + 0.005; return `<div class="cs-g ${malo ? 'malo' : ''}" style="--p:${+g.envios ? pct(+g.propuesto, +g.tope) : +g.propuesto ? 100 : 0};--c:${malo ? 'var(--err)' : BOT.gas.c}">
                <div class="cs-g-r"><span class="mini-ava">${avatar(g)}</span></div><div><b>⛽ ${esc(corto(g.nombre))}</b><small>${+g.envios ? `${g.envios} paquete${+g.envios === 1 ? '' : 's'} · ${money0(g.propuesto)} de ${money0(g.tope)}` : `sin paquetes hoy${+g.propuesto ? ` · ${money0(g.propuesto)}` : ' · $0'}`}</small></div></div>`; }).join('')}
              ${gauge('ml', +R.ml.uso, +R.ml.tope, `${money0(R.ml.uso)} de ${money0(R.ml.tope)} · 15 días`)}
              ${gauge('insumos', +R.insumos.uso, +R.insumos.tope, `${money0(R.insumos.uso)} de ${money0(R.insumos.tope)} · semana`)}
              ${gauge('recarga', +R.recarga.uso, +R.recarga.monto, +R.recarga.uso ? '✓ la del mes ya está' : 'falta la del mes')}</div></section>
          <section class="cs-sec"><h3>¿Quién registra más?</h3>
            ${(T.por_persona || []).length ? `<div class="cs-rank">${T.por_persona.map((p, i) => `<div class="cs-rk" style="--w:${(+p.total / maxP) * 100}%"><span class="cs-rk-n">${i + 1}</span><span class="mini-ava">${avatar(p.nombre ? p : { nombre: '🤖' })}</span>
              <span class="cs-rk-t"><b>${esc(p.nombre ? corto(p.nombre) : 'Automático')}</b><small>${p.n} ${+p.n === 1 ? 'gasto' : 'gastos'}</small><span class="cs-rk-b"><i></i></span></span><b>${money0(p.total)}</b></div>`).join('')}</div>` : '<div class="empty">Sin gastos en este periodo</div>'}</section>
          <section class="cs-sec"><h3>👛 Les debemos <small>de su bolsa</small></h3>
            ${gpL.length ? `<div class="cs-bol">${gpL.map((g) => `<div class="cs-bl"><span class="mini-ava">${avatar(g)}</span><div><b>${esc(corto(g.nombre))}</b><small>${g.n} ${g.n === 1 ? 'pago' : 'pagos'} · ${+g.en_poder > 0 ? `trae ${money0(g.en_poder)}` : 'se le regresa en cuanto le caiga efectivo'}</small></div>
              <b>${money0(g.m)}</b><button type="button" class="btn btn-sm" data-pagar="${g.id}">Regresar del banco</button></div>`).join('')}</div>` : '<div class="cs-vacio">✓ El negocio no le debe a nadie</div>'}</section>
        </div>`;
      animarNumeros(cuerpo);
      $$('[data-cat]', cuerpo).forEach((b) => b.addEventListener('click', () => { FX.tap(); if (b.dataset.cat === 'renta' || !+(pb[b.dataset.cat]?.total || 0)) return abrirGasto(b.dataset.cat); listaMes(b.dataset.cat, rg); }));
      $$('[data-pagar]', cuerpo).forEach((b) => b.addEventListener('click', () => alPagar(b.dataset.pagar, 'banco')));
    };
    $('[data-lista]', box).addEventListener('click', () => { FX.tap(); listaMes('', rangoMes()); });
    const leer = bindRango($('[data-rango]', box), cargar);
    await cargar(leer());
    box._recargar = () => cargar(leer());
  }

  /* ───────────── Lista de gastos (del mes o del periodo) ───────────── */
  async function listaMes(cat0 = '', rg = rangoMes()) {
    modal(`<div class="cs-lista"><h2>📋 Gastos · ${esc(rg.etiqueta)}</h2><div data-cl><div class="empty">Cargando…</div></div></div>`, true);
    let lista;
    let rep = new Map();   // en qué bolsa va cada gasto (Adenda 2): solo se enseña si en la lista hay alguno de después del 21 dic, 16:29
    const leeRep = async () => { rep = new Map((await API.rpc('gastos_reparto', { p_desde: rg.desde, p_hasta: rg.hasta }).catch(() => [])).map((x) => [+x.id, x])); };
    try { [lista] = await Promise.all([API.rpc('gastos_periodo', { p_desde: rg.desde, p_hasta: rg.hasta }).then((x) => x.gastos), leeRep()]); }
    catch (e) { $('[data-cl]', dlg).innerHTML = `<div class="alert alert-err">${esc(e.message)}</div>`; return; }
    let cat = cat0, quien = '', txt = '';
    const caja = $('[data-cl]', dlg);
    const gente = [...new Map(lista.map((g) => [g.registro_id || '?', { id: g.registro_id || '?', nombre: g.registro || 'Automático', usuario: g.registro_usuario }])).values()];
    const nuevo = (x) => x.fijo || x.general || x.bolsas.some((b) => b !== 'lote1');
    const tag = (g) => { const x = rep.get(+g.id); if (!x || ![...rep.values()].some(nuevo)) return '';
      const l = Math.round(+x.parte * 100) || 0;   // de un gasto general, lo que cargan los Leftovers; el resto, el Lote 2
      const t = x.fijo ? 'fijo 80/20' : x.general ? (x.abierto ? 'por ahora ' : '') + [[l, 'leftovers'], [100 - l, 'lote2']].filter(([p]) => p > 0).map(([p, b]) => `${p < 100 ? `${p} % ` : ''}${REPARTO.BOLSA[b]}`).join(' y ')
        : x.bolsas.map((b) => REPARTO.BOLSA[b]).join(' y ') + (x.de_venta ? ', como su venta' : '');
      return ` · ⚖️ ${t}`; };
    const pinta = () => {
      const ver = lista.filter((g) => (!cat || botonDe(g) === cat) && (!quien || (g.registro_id || '?') === quien)
        && (!txt || `${g.concepto} ${g.beneficiario || ''} ${g.registro || ''}`.toLowerCase().includes(txt)));
      const tot = ver.reduce((t, g) => t + +g.monto, 0);
      const porCat = Object.fromEntries(ORDEN.map((k) => [k, lista.filter((g) => botonDe(g) === k).reduce((t, g) => t + +g.monto, 0)]));
      caja.innerHTML = `<div class="cs-lf">
          <div class="chips">${[['', 'Todos', lista.reduce((t, g) => t + +g.monto, 0)], ...ORDEN.filter((k) => porCat[k]).map((k) => [k, `${BOT[k].e} ${BOT[k].t}`, porCat[k]])].map(([k, l, m]) => `<button type="button" class="chip ${cat === k ? 'on' : ''}" data-c="${k}">${l} <small>${money0(m)}</small></button>`).join('')}</div>
          ${gente.length > 1 ? `<div class="chips">${gente.map((p) => `<button type="button" class="chip ${quien === p.id ? 'on' : ''}" data-q="${esc(p.id)}"><span class="mini-ava">${avatar(p)}</span> ${esc(corto(p.nombre))}</button>`).join('')}</div>` : ''}
          <input type="search" class="cs-buscar" placeholder="Buscar concepto, a quién o quién registró" value="${esc(txt)}" aria-label="Buscar gasto"></div>
        <div class="cs-lt"><span>${ver.length} ${ver.length === 1 ? 'gasto' : 'gastos'}</span><b>${money0(tot)}</b></div>
        ${ver.length ? `<div class="cs-ll">${ver.map((g) => { const k = botonDe(g); const dl = String(g.concepto || '').includes('🔑'); return `<div class="cs-li" style="--c:${BOT[k].c}">
          <span class="cs-li-e">${BOT[k].e}</span>
          <div class="cs-li-t"><b>${esc(limpiar(g.concepto) || BOT[k].t)}${g.beneficiario && k !== 'ml' ? ` <span class="muted">→ ${esc(g.beneficiario)}</span>` : ''}</b>
            <small>${fecha(g.fecha)} · ${g.cuenta === 'caja' ? `efectivo de ${esc(g.efectivo_de || '—')}` : 'banco'} · ${g.registro ? `registró ${esc(corto(g.registro))}` : 'automático'}${dl ? ' · <span class="cs-dl">🔑 firmado por los dos</span>' : g.confirmado ? ' · ✓ confirmado' : ''}${tag(g)}</small></div>
          <b class="cs-li-m">${money0(g.monto)}</b>
          ${ME?.dueno ? `<span class="cs-li-b">${rep.get(+g.id)?.general ? `<button type="button" class="btn btn-sm btn-ghost" data-fijo="${g.id}" title="Dejarlo fijo en 80/20">⚖️</button>` : ''}<button type="button" class="btn btn-sm btn-ghost" data-rev="${g.id}" title="Revertir este gasto">↩</button></span>` : ''}</div>`; }).join('')}</div>` : '<div class="empty">No hay gastos con este filtro</div>'}`;
      $$('[data-c]', caja).forEach((b) => b.addEventListener('click', () => { cat = b.dataset.c; FX.tap(); pinta(); }));
      $$('[data-q]', caja).forEach((b) => b.addEventListener('click', () => { quien = quien === b.dataset.q ? '' : b.dataset.q; FX.tap(); pinta(); }));
      const s = $('.cs-buscar', caja);
      s.addEventListener('input', () => { txt = s.value.trim().toLowerCase(); const p = s.selectionStart; pinta(); const s2 = $('.cs-buscar', caja); s2.focus(); s2.setSelectionRange(p, p); });
      $$('[data-rev]', caja).forEach((b) => b.addEventListener('click', () => revertir(lista.find((x) => x.id === +b.dataset.rev))));
      $$('[data-fijo]', caja).forEach((b) => b.addEventListener('click', () => fijar(lista.find((x) => x.id === +b.dataset.fijo))));
    };
    // Los casos que acordaron aparte (Adenda 2: PS5 + GTA, gasolina vieja): 80/20 aunque se paguen después del 21 dic
    const fijar = async (g) => {
      const motivo = await pedirTexto('⚖️ Dejar en 80/20', `${limpiar(g.concepto)} · ${money0(g.monto)}\nTú pones el 80 % y Vicente el 20 %, sin importar de qué bolsa sean las ventas. No se puede deshacer desde la app.`, 'Por qué', 'Dejar en 80/20');
      if (!motivo) return;
      try {
        await API.rpc('gasto_reparto_fijo', { p_movimiento: g.id, p_motivo: motivo });
        toast(`Listo: ${money0(g.monto)} va 80/20`);
        [lista] = await Promise.all([API.rpc('gastos_periodo', { p_desde: rg.desde, p_hasta: rg.hasta }).then((x) => x.gastos), leeRep()]); pinta();
      } catch (e) { toast(e.message, true); }
    };
    const revertir = async (g) => {
      const motivo = await pedirTexto('↩ Revertir gasto', `${limpiar(g.concepto)} · ${money0(g.monto)}\nEl dinero regresa ${g.cuenta === 'caja' ? `al efectivo de ${g.efectivo_de || 'quien lo pagó'}` : 'al banco'}.`, 'Motivo', 'Revertir');
      if (!motivo) return;
      try {
        const r = await API.rpc('revertir_gasto', { p_id: g.id, p_motivo: motivo });
        FX.swOff(); toast(`Gasto revertido · regresaron ${money0(r.monto)}`);
        lista = lista.filter((x) => x.id !== g.id); pinta();
        document.dispatchEvent(new CustomEvent('gasto-revertido'));
      } catch (e) { toast(e.message, true); }
    };
    pinta();
  }

  window.CajaSalidas = { formGasto, firmas, tablero, listaMes, BOT };
})();
