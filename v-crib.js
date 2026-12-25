/* McLovin Crib (lo pidió Vicente, 14 dic 2026): todo lo suyo en una sola pantalla — sus firmas pendientes, su utilidad,
   lo que le deben, lo que debe, sus ventas, sus entregas, lo que ha vendido y lo que trae.
   Solo la ven él y Luis (dueño). No guarda ni cambia nada: usa las mismas consultas de administrador de Home, Caja y
   Ventas, así que los números son los mismos que allá. Las firmas se firman aquí con la misma doble llave.
   Fase 2 (22 dic): arriba «Hoy me toca», luego 4 números; lo de hoy va aparte de lo que cambia con las fechas.
   Orden del 24 dic: lo que no espera nada de mí va en renglones que se abren; «Lote 1 contra lote 2» se fue a la pestaña 1vs1.
   Interruptor: borra en index.html las líneas de crib.css y v-crib.js (y regresa las firmas a v-home.js). */
(() => {
  const ES_MC = (x) => /mclov/i.test(`${x?.usuario || ''} ${x?.nombre || ''}`);
  const puede = () => ME?.rol === 'admin' && (ME.dueno || ES_MC(ME));
  ICON.crib = '<path d="M3 18V9l4.5 4L12 5l4.5 8L21 9v9z"/><path d="M3 21h18"/>';
  NAV_ADMIN.splice(NAV_ADMIN.findIndex(([k]) => k === 'home') + 1, 0, ['crib', 'McLovin Crib', 'crib', puede]);

  const TODO = { p_desde: '2000-01-01T06:00:00Z', p_hasta: '2100-01-01T06:00:00Z' }, INICIO = '2026-11-10';   // INICIO = primer día de ventas
  // El lote 2 empezó el 21 dic 2026 a las 16:29 de México: la misma frontera del reparto por bolsas (Adenda 2, §1)
  const LOTE2 = { clave: 'lote2', etiqueta: 'Lote 2', desde: '2026-12-21T22:29:00Z', hasta: TODO.p_hasta };
  const suma = (l, f) => l.reduce((t, x) => t + (+f(x) || 0), 0), r2 = (n) => Math.round(n * 100) / 100;
  const sinAcentos = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const uno = (n, s, p) => `${fnum(n)} ${+n === 1 ? s : p}`;

  async function traer(r) {
    const p = { p_desde: r.desde, p_hasta: r.hasta };
    const gente = await API.rpc('ventas_panel', { ...p, p_vendedor: null });
    const yo = gente.find(ES_MC) || gente.find((x) => /vicente/i.test(`${x.usuario} ${x.nombre}`));
    if (!yo) throw new Error('No encontré a McLovin entre los vendedores activos');
    const id = yo.vendedor_id;
    const [res, cred, ventas, dash, inv, tes, ret, gastos, deu, entMas, movs, pedidos, envios, historia, us, sueltos, entregado, gas] = await Promise.all([
      API.rpc('resumen', p), API.rpc('creditos_periodo', p),
      API.rpc('ventas_de', { ...p, p_vendedor: id }), API.rpc('vendedor_dashboard', { ...p, p_vendedor: id }),
      API.rpc('inventario_de', { p_vendedor: id }), API.rpc('tesoreria', p), API.rpc('retiros_admin', p),
      API.rpc('gastos_pendientes_abiertos'), API.rpc('deudores'), API.rpc('entregas_bitacora', { ...p, p_hasta: new Date(+new Date(r.hasta) + 30 * 864e5).toISOString() }),
      API.rpc('movimientos_lista', p),
      // «Hoy me toca»: si una falla, esa línea lo dice y lo demás del panel sigue
      API.rpc('pedidos_bot_mios', { p_vendedor: id }).catch(() => null), API.rpc('envios_pendientes').catch(() => null),
      // todas mis ventas: con ellas salen la comparación, cuánto me dura lo que traigo y mis clientes (en «Todo» ya son las mismas)
      r.clave === 'todo' ? null : API.rpc('ventas_de', { ...TODO, p_vendedor: id }).catch(() => null),
      API.rpc('utilidad_socios', p).catch(() => null),   // ✂️ cortes (15 dic)
      // lo que llegó al banco y nadie ha confirmado, mis entregas de efectivo ya confirmadas y mi gasolina por envío (Vicente, 24 dic)
      API.rpc('depositos_lista', { p_estado: 'sin_venta' }).catch(() => null), API.rpc('depositos_lista', { p_estado: 'efectivo' }).catch(() => null),
      API.rpc('gasolina_paquetes_estado', { p_persona: id }).catch(() => null),
    ]);
    const cobrada = (u, k = 'cobrada_periodo') => +(u?.socios?.find((a) => a.id === id)?.[k] || 0), cortado = cobrada(us);
    // lo cobrado hasta el final del periodo; si es un periodo pasado, sin los cortes que vinieron después
    const alFinal = !cortado || new Date(r.hasta) > new Date() ? cobrada(us, 'cobrada_total') : cobrada(await API.rpc('utilidad_socios', { ...TODO, p_hasta: r.hasta }));
    // se piden 30 días de más: una venta con fecha de un día pudo registrarse (y surtirse) después
    const ent = entMas.filter((e) => new Date(e.fecha) < new Date(r.hasta));
    const mio = ret.find((a) => a.id === id), prestamo = +(mio?.prestamo_pendiente || 0), total = cobrada(us, 'cobrada_total');
    const deProv = tes.deudas.filter((x) => /mclov/i.test(x.proveedor || '')), misDeudas = deProv.filter((x) => +x.saldo > 0);
    return {
      yo, id, almacen: [...deAlmacen(ent.filter((e) => e.vendedor_id === id), ventas, id), ...devueltos(movs, entMas, yo)].sort((a, b) => new Date(b.fecha) - new Date(a.fecha)), origen: origenVentas(entMas.filter((e) => e.vendedor_id === id), ventas),
      ventas: ventas.filter((x) => !x.anulada), historia: (r.clave === 'todo' ? ventas : historia)?.filter((x) => !x.anulada) || null, dash, inv: inv.filter((i) => +i.piezas > 0),
      neta: utilidadNeta(res, cred),
      todos: { total: +res.ventas.total || 0, piezas: suma(gente, (x) => x.piezas), cuadra: Math.abs(suma(gente, (x) => x.total) - (+res.ventas.total || 0)) < 1 },
      partes: partesUtilidad(res, cred),
      prov: { saldo: suma(misDeudas, (x) => x.saldo), n: misDeudas.length, clave: String((misDeudas[0] || deProv[0])?.proveedor || 'McLovin').trim().toUpperCase() },
      bolsa: gastos.filter((g) => g.persona_id === id),
      pedidos, envios: envios && envios.filter((x) => x.vendedor === yo.nombre && !envioViejo(x.fecha)),
      retiros: suma(ret.filter((a) => a.id === id), (a) => +a.sueldos + +a.otros),
      prestamo, ya: Math.min(yaPagada(mio?.movs, prestamo), Math.max(0, +(us?.socios?.find((a) => a.id === id)?.disponible || 0))),
      camino: enCamino(sueltos, entregado, yo), gas,
      fases: us?.rango ? fases(us, cortado, alFinal) : null,
      saldos: us?.total?.partes ? fases({ rango: us.total, total: us.total }, total, total) : null,   // lo mismo desde el inicio, sin importar las fechas
      reparto: us?.rango || null, us, noCuadra: us?.cuadra === false ? us.problema : '',   // mi parte, bolsa por bolsa (Adenda 2)
      creditos: deu.clientes.flatMap((c) => c.ventas.map((x) => ({ ...x, cliente: c.cliente }))).filter((x) => x.responsable_id === id),   // los que respaldo yo, como en Deudores; no todos los que registré (Vicente, 24 dic)
    };
  }

  // Mi utilidad en cuentas que no se suman ni se restan entre sí (Vicente, 23 y 24 dic): el lote 1 con lo fijo por acuerdo, los Leftovers
  // aparte (así los mide el acta, §F2-1) y el lote 2, con mi contador del 5 %. Los cortes ✂️ pagan en ese orden y solo lo que sobra de una
  // cuenta pasa a la siguiente, aunque se hagan después: «hasta entonces nadie cobra utilidad nueva» (acta, §F2-4).
  const CUENTAS = [{ n: 1, nombre: '📦 Lote 1', b: ['lote1', 'fijo'] }, { nombre: '🟤 Leftovers', b: ['leftovers'] }, { n: 2, nombre: '🟢 Lote 2' }];
  function fases(us, cortado, alFinal) {
    const de = (l, i) => l.filter((x) => { const k = CUENTAS.findIndex((c) => c.b?.includes(x.bolsa)); return (k < 0 ? CUENTAS.length - 1 : k) === i; });
    let piso = 0, resta = cortado;
    return CUENTAS.map((c, i) => {
      const l = de(us.rango.partes, i), ini = piso, tope = Math.max(0, suma(de(us.total.partes, i), (x) => x.socio));
      const cubre = (m) => Math.max(0, Math.min(m - ini, tope));   // cuánto de esta cuenta pagan los primeros m pesos de cortes
      const corte = i === CUENTAS.length - 1 ? r2(resta) : r2(cubre(alFinal) - cubre(alFinal - cortado));
      piso += tope; resta -= corte;
      return { n: c.n, nombre: c.nombre, partes: l, corte, contador: suma(l, (x) => x.contador), parte: r2(suma(l, (x) => x.socio) - corte) };
    });
  }

  // Qué parte de mi préstamo es utilidad que Luis ya me pagó: cuando me la transfirió quedó como préstamo («… Utilidad del lote 1 que Luis
  // ya le pagó …») y se cierra con un ✂️ corte. Va del préstamo más nuevo al más viejo hasta juntar lo que debo.
  function yaPagada(movs, debo) {
    let falta = debo, ya = 0;
    (movs || []).filter((m) => m.categoria === 'prestamo' && +m.monto < 0).sort((a, b) => new Date(b.fecha) - new Date(a.fecha)).forEach((m) => {
      const x = Math.min(falta, -m.monto);
      if (/utilidad del lote/i.test(m.concepto || '')) ya += x;
      falta -= x;
    });
    return r2(ya);
  }

  // Depósitos a mi nombre que ya están en el banco y nadie ha confirmado. Mi nombre en el banco se aprende de mis entregas de efectivo ya
  // confirmadas. A mi nombre no quiere decir que sea mi efectivo (también he pagado otras cosas): se enseña aparte y no se resta de nada.
  function enCamino(sueltos, entregado, yo) {
    if (!sueltos || !entregado) return null;
    const mios = new Set(entregado.filter((d) => String(d.nota || '').startsWith(`Efectivo de ${yo.nombre}`)).map((d) => sinAcentos(d.remitente)).filter(Boolean));
    return sueltos.filter((d) => mios.has(sinAcentos(d.remitente)));
  }

  // De dónde sale la utilidad (Vicente, 15 dic): las mismas piezas que utilidadNeta de Home, una por una.
  function partesUtilidad(R, C) {
    const t = R.ventas;
    return { productos: +t.productos || 0, costo: +t.costo || 0, comisiones: +t.comisiones || 0,
      envio: (+t.envio_cobro || 0) - (+t.envio_costo || 0), gastos: +R.gastos || 0, merma: +(R.merma?.costo || 0), credito: +(C?.ajuste_utilidad || 0) };
  }
  // Barra 100 % = lo que entró; cada tramo es lo que se fue en eso; el verde es lo que queda. Colores en orden fijo
  // (validados con la guía de gráficas); la lista de abajo lleva cada monto, así que nada depende solo del color.
  function desgloseHTML(p, neta, per) {
    const sale = [
      ['Costo del café', p.costo, '#257de0'], ['Comisiones', p.comisiones, '#f47230'],
      ['Envíos', -Math.min(0, p.envio), '#00b894'], ['Gastos', p.gastos, '#f2a600'], ['Merma', p.merma, '#ee7fac'],
      ['Créditos sin cobrar', -Math.min(0, p.credito), '#6a4ce2'],
    ].filter((x) => x[1] > 0.5);
    const entra = p.productos + Math.max(0, p.envio) + Math.max(0, p.credito);
    if (entra <= 0) return '';
    const queda = Math.max(0, neta), pct = (m) => (m / entra) * 100;
    const tramos = [...sale, ['Utilidad', queda, '#008a17']].filter((x) => x[1] > 0.5);
    const pc = (m) => { const n = pct(m); return n >= 1 ? `${Math.round(n)} %` : '<1 %'; };
    return `<div class="crib-db" role="img" aria-label="De dónde sale la utilidad: ${tramos.map(([n, m]) => `${n} ${pc(m)}`).join(', ')}">
        ${tramos.map(([n, m, c]) => `<span style="flex:${m} 1 0;background:${c}" title="${n}: ${money0(m)} · ${pc(m)} de lo que entró"></span>`).join('')}</div>
      <ul class="crib-dl">
        <li><span class="crib-dk crib-dk0"></span>Ventas de producto<b>${money0(p.productos)}</b></li>
        ${p.envio > 0.5 ? `<li><span class="crib-dk crib-dk0"></span>Envíos (cobrado de más)<b>+${money0(p.envio)}</b></li>` : ''}
        ${p.credito > 0.5 ? `<li><span class="crib-dk crib-dk0"></span>Créditos cobrados<b>+${money0(p.credito)}</b></li>` : ''}
        ${sale.map(([n, m, c]) => `<li><span class="crib-dk" style="background:${c}"></span>${n}<small>${pc(m)}</small><b>−${money0(m)}</b></li>`).join('')}
        <li class="crib-dt"><span class="crib-dk" style="background:#008a17"></span><span>Utilidad de la empresa<i>${per}</i></span><small>${neta > 0 ? pc(neta) : ''}</small><b>${money0(neta)}</b></li>
      </ul>`;
  }

  const fila = (t, sub, m, extra = '') => `<div class="crib-f"><div><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div><b class="crib-m">${money0(m)}</b>${extra ? `<span class="crib-bs">${extra}</span>` : ''}</div>`;
  const miPct = (x) => `Mi ${REPARTO.socio(x).replace('%', '&nbsp;%') || 'parte'}`;
  // Lo fijo por acuerdo va en un solo renglón (Vicente, 24 dic); uno por uno está en «📜 Desglose». ya = lo que ya me llegó como préstamo
  const columna = (f, ya) => `<section class="crib-fa"><h3>${f.nombre} <small>fase ${f.n}</small></h3>
      <div>${[...f.partes.filter((x) => x.bolsa !== 'fijo').map((x) => fila(miPct(x), `${REPARTO.nombre(x)} · de ${money0(x.neta)}`, x.socio)),
        ...[f.partes.filter((x) => x.bolsa === 'fijo')].filter((l) => l.length).map((l) => fila('Mi parte', `${REPARTO.nombre(l[0])} · de ${money0(suma(l, (x) => x.neta))}`, suma(l, (x) => x.socio)))].join('') || vacio('Sin movimientos')}
        ${Math.abs(f.contador) > 0.004 ? fila('Mi contador del 5&nbsp;%', 'es mío y va aparte (acta, §F2-2): no está sumado', f.contador) : ''}</div>
      ${fila('✂️ Cortes', `fase ${f.n} · ${f.corte ? 'pagué préstamos con mi utilidad' : 'ninguno'}`, -f.corte)}
      <div class="crib-ft">${fila('Por pagarme', ya > 0.5 ? `${ya > f.parte - 0.5 ? 'ya me llegó' : `${money0(ya)} ya me llegaron`} como préstamo: falta el ✂️ corte` : 'todavía no me la pagan', f.parte)}</div></section>`;
  const sec = (clave, t, der, cuerpo) => `<section class="card crib-s" data-sec="${clave}"><div class="card-head"><h2>${t}</h2>${der}</div>${cuerpo}</section>`;
  // Sección larga: cerrada al entrar; se acuerda en este aparato de cuáles dejaste abiertas (Vicente, 22 dic)
  const plegada = (clave, t, cuerpo) => `<details class="crib-mas" data-mas="${clave}" ${store.get('crib.abiertas', []).includes(clave) ? 'open' : ''}><summary>${t}</summary>${cuerpo}</details>`;
  const vacio = (t) => `<div class="empty">${t}</div>`;

  // Lo que le entregaron del almacén: día, quién y si fue para cubrir una venta. La venta solo se dice cuando la app la
  // dejó registrada: la recarga automática la trae en su nota; la salida a un revendedor se guarda en el mismo instante que su venta.
  const ventaDe = (e, ventas) => {
    const num = +((e.nota || '').match(/venta\s*#\s*(\d+)/i)?.[1] || 0);
    const venta = num ? ventas.find((x) => +x.id === num) : e.directa ? ventas.find((x) => +new Date(x.fecha) === +new Date(e.fecha)) : null;
    return { venta, folioV: num || venta?.id || 0 };
  };
  const pieza = (e, i) => i.presentacion === 'Pieza' ? e.sku : `${e.sku} ${i.presentacion}`;   // igual que _desc en la base

  // De dónde salió cada venta: lo que el almacén entregó para ESA venta; el resto ya lo traía en su inventario.
  function origenVentas(ents, ventas) {
    const surtido = new Map(), sueltas = new Set(), mano = [];
    ents.forEach((e) => {
      const { folioV } = ventaDe(e, ventas);
      if (!folioV) { if (e.directa) e.items.forEach((i) => sueltas.add(`${diaMX(e.fecha)}|${pieza(e, i)}`)); else e.items.forEach((i) => mano.push({ t: +new Date(e.fecha), k: pieza(e, i), pz: +i.piezas })); return; }
      const m = surtido.get(+folioV) || new Map();
      e.items.forEach((i) => m.set(pieza(e, i), (m.get(pieza(e, i)) || 0) + +i.piezas));
      surtido.set(+folioV, m);
    });
    return new Map(ventas.map((v) => {
      const porProd = new Map();
      (v.items || []).forEach((i) => { const k = i.descripcion.split(' · ')[0]; porProd.set(k, (porProd.get(k) || 0) + +i.piezas); });
      return [v.id, [...porProd].map(([k, pz]) => {
        const alm = Math.min(pz, surtido.get(+v.id)?.get(k) || 0), t = +new Date(v.fecha);
        // salida directa a un revendedor ese día que no se pudo ligar a su venta: no se adivina
        const duda = v.canal === 'revendedor' && !alm && sueltas.has(`${diaMX(v.fecha)}|${k}`);
        const antes = alm < pz && !duda ? mano.filter((m) => m.k === k && m.t <= t && t - m.t <= 2 * 36e5).sort((a, b) => b.t - a.t)[0] : null;
        return { k, pz, alm, inv: duda ? 0 : pz - alm, duda, antes: antes && { pz: antes.pz, min: Math.round((t - antes.t) / 6e4) } };
      })];
    }));
  }

  function ventasHTML(ventas, origen, per) {
    if (!ventas.length) return vacio(`Sin ventas · ${per}`);
    const tipos = (v) => { const o = origen.get(v.id) || []; return [o.some((x) => x.inv) && 'inv', o.some((x) => x.alm) && 'alm', o.some((x) => x.duda) && 'duda'].filter(Boolean); };
    const n = (k) => ventas.filter((v) => tipos(v).includes(k)).length;
    const de = (x) => x.duda ? '<span class="badge b-warn">⚠️ No sé de dónde salió</span>'
      : x.alm && x.inv ? `<span class="badge b-brand">📦 ${fnum(x.alm)} del almacén</span> <span class="badge">🎒 ${fnum(x.inv)} que ya traía</span>`
        : x.alm ? '<span class="badge b-brand">📦 Salió del almacén para esta venta</span>' : '<span class="badge">🎒 Ya lo traía</span>';
    const min = (m) => m < 1 ? 'justo antes' : m < 60 ? `${m} min antes` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''} antes`;
    const orig = (v) => { const o = origen.get(v.id) || []; return o.map((x) => `<div class="crib-o">${o.length > 1 ? `<small>${fnum(x.pz)} pz · ${esc(x.k)}</small>` : ''}${de(x)}${x.antes ? `<small>Del almacén habían entrado ${fnum(x.antes.pz)} de ese producto a mi inventario ${min(x.antes.min)}</small>` : ''}</div>`).join(''); };
    const dias = ventas.reduce((m, v) => { const d = diaMX(v.fecha); return m.set(d, [...(m.get(d) || []), v]); }, new Map());
    return `<div class="seg crib-seg" role="group" aria-label="De dónde salió el producto">
        <button type="button" class="on" data-alm="" aria-pressed="true">Todas <small>${fnum(ventas.length)}</small></button>
        <button type="button" data-alm="inv" aria-pressed="false">Ya lo traía <small>${fnum(n('inv'))}</small></button>
        <button type="button" data-alm="alm" aria-pressed="false">Del almacén <small>${fnum(n('alm'))}</small></button></div>
      ${[...dias].map(([dia, vs], i) => `<details class="crib-v" data-dia ${i ? '' : 'open'}><summary><b>${esc(fechaDia(`${dia}T18:00:00Z`))}</b><span data-cuantas>${uno(vs.length, 'venta', 'ventas')} · ${money0(suma(vs, (x) => x.total))}</span></summary>
        <ul class="crib-l">${vs.map((x) => `<li data-tipo="${tipos(x).join(' ')}" data-total="${+x.total}"><span>${folio(x.id)} · ${esc(x.cliente || 'Sin nombre')}<small>${hora(x.fecha)} · ${esc((x.items || []).map((i) => `${i.cantidad} × ${i.descripcion}`).join(', '))}</small>
          ${orig(x)}<span class="crib-tags">${x.canal === 'revendedor' ? '<span class="badge b-brand">🏪 Revendedor</span>' : '<span class="badge">👤 Cliente</span>'} ${pagoBadges(x, true)}</span></span><b>${money0(x.total)}</b></li>`).join('')}</ul></details>`).join('')}
      <div class="empty hidden" data-nada>Ninguna venta de este tipo · ${per}</div>
      <p class="crib-n">«Del almacén» es lo que salió para completar esa venta. «Ya lo traía» es lo que se descontó de mi inventario. Una venta con las dos cosas sale en los dos filtros.</p>`;
  }

  function deAlmacen(ents, ventas, id) {
    const bloques = new Map();
    ents.forEach((e) => {
      const n = e.nota || '', auto = /^Recarga automática/.test(n);
      const { venta, folioV } = ventaDe(e, ventas), dia = diaMX(e.fecha), nota = auto || e.directa ? '' : n;
      const k = [dia, e.entrego_id, auto, e.directa, folioV || (e.directa ? `e${e.id}` : ''), nota].join('|');
      const b = bloques.get(k) || { dia, fecha: e.fecha, auto, nota, directa: e.directa, venta, folioV, para: !!(folioV || e.directa),
        mio: e.entrego_id === id, entrego: String(e.entrego || '').split(' (')[0], items: new Map() };
      e.items.forEach((i) => { const t = `${e.sku} ${i.presentacion}`; b.items.set(t, (b.items.get(t) || 0) + +i.piezas); });
      bloques.set(k, b);
    });
    return [...bloques.values()].map((b) => ({ ...b, pz: suma([...b.items.values()], (x) => x) }));
  }

  // Lo que regresó al almacén y los pases directos con otro vendedor. De lo devuelto se busca la siguiente entrega del
  // almacén (hasta 3 días después) de esa misma pieza a otra persona: es lo que pasó después, no prueba que sean las mismas bolsas.
  function devueltos(movs, ents, yo) {
    const corto = (n) => String(n || '').split(' (')[0];
    return movs.filter((m) => m.vendedor === yo.nombre && (m.tipo === 'devolucion' || m.tipo === 'pase')).map((m) => {
      const n = +(m.piezas ?? m.cantidad) || 0, t0 = +new Date(m.fecha), base = { dia: diaMX(m.fecha), fecha: m.fecha,
        entrego: corto(m.usuario), mio: m.usuario === yo.nombre, pz: Math.abs(n), items: new Map([[m.descripcion, Math.abs(n)]]) };
      if (m.tipo === 'pase') {
        const [, de, a] = String(m.nota || '').match(/^Pase de (.+?) a (.+?)(?: ·|$)/) || [];
        return { ...base, pase: true, sale: n < 0, con: n < 0 ? a : de, nota: String(m.nota || '').replace(/^Pase de .+?(?: · |$)/, '') };
      }
      const luego = ents.filter((e) => e.vendedor_id !== yo.vendedor_id && !e.directa && +new Date(e.fecha) > t0 && +new Date(e.fecha) - t0 < 3 * 864e5)
        .flatMap((e) => e.items.filter((i) => [`${e.sku} ${i.presentacion}`, e.sku].includes(m.descripcion)).map((i) => ({ fecha: e.fecha, a: corto(e.vendedor), pz: i.piezas })))
        .sort((x, y) => new Date(x.fecha) - new Date(y.fecha))[0];
      return { ...base, dev: true, sale: true, nota: m.nota || '', luego };
    });
  }

  function almacenHTML(l, per) {
    if (!l.length) return vacio(`Sin movimientos con el almacén · ${per}`);
    const tipo = (b) => b.sale ? 'dev' : b.para ? 'venta' : 'inv';
    const tot = (k) => suma(l.filter((b) => tipo(b) === k), (b) => b.pz), pv = tot('venta'), pi = tot('inv'), pd = tot('dev');
    const quien = (b) => b.dev ? (b.mio ? 'Lo regresó <b>McLovin</b> mismo' : `Lo regresó al almacén <b>${esc(b.entrego || 'sin nombre')}</b>`)
      : b.pase ? 'Pase directo, sin pasar por el almacén'
      : b.auto ? `Salió solo del almacén al registrar la venta${b.entrego ? ` · la registró <b>${esc(b.entrego)}</b>` : ''}`
      : b.directa ? `Salió del almacén directo al revendedor${b.entrego ? ` · lo registró <b>${esc(b.entrego)}</b>` : ''}`
        : b.mio ? 'Lo tomó <b>McLovin</b> mismo' : `Entregó <b>${esc(b.entrego || 'sin nombre')}</b>`;
    const motivo = (b) => b.sale ? `<span class="badge b-warn">${b.dev ? '↩️ Devuelto al almacén' : `➡️ Se lo pasé a ${esc(b.con || 'otro vendedor')}`}</span>`
      : b.pase ? `<span class="badge">🎒 Me lo pasó ${esc(b.con || 'otro vendedor')}</span>`
      : b.para
      ? `<span class="badge b-brand">🧾 Para ${b.folioV ? `la venta ${folio(b.folioV)}` : 'una venta a revendedor'}</span>${b.venta ? ` ${esc(b.venta.cliente || 'Sin nombre')}${b.venta.anulada ? ' · <b>venta cancelada</b>' : ''}` : ''}`
      : '<span class="badge">🎒 Se sumó a lo que traigo</span>';
    const dias = l.reduce((m, b) => m.set(b.dia, [...(m.get(b.dia) || []), b]), new Map());
    return `<div class="seg crib-seg" role="group" aria-label="Qué entregas ver">
        <button type="button" class="on" data-alm="" aria-pressed="true">Todo <small>+${fnum(pv + pi)}${pd ? ` −${fnum(pd)}` : ''} pz</small></button>
        <button type="button" data-alm="venta" aria-pressed="false">Ventas <small>${fnum(pv)}</small></button>
        <button type="button" data-alm="inv" aria-pressed="false">Inventario <small>${fnum(pi)}</small></button>
        <button type="button" data-alm="dev" aria-pressed="false">Devolví <small>${fnum(pd)}</small></button></div>
      <div class="crib-alm" tabindex="0" role="region" aria-label="Entregas del almacén">${[...dias].map(([dia, bs]) => `<div data-dia><h3>${esc(fechaDia(`${dia}T18:00:00Z`))}</h3>
        ${bs.map((b) => `<div class="crib-e" data-tipo="${tipo(b)}">
          <div class="crib-ep">${[...b.items].map(([t, n]) => `<span><b>${b.sale ? '−' : ''}${fnum(n)}</b> × ${esc(t)}</span>`).join('')}</div>
          <small>${quien(b)} · ${hora(b.fecha)}</small>
          <div class="crib-em">${motivo(b)}</div>${b.luego ? `<small>Después, el almacén entregó <b>${fnum(b.luego.pz)}</b> de ese producto a <b>${esc(b.luego.a)}</b> · ${fecha(b.luego.fecha)}</small>` : ''}${b.nota ? `<small>📝 ${esc(b.nota)}</small>` : ''}</div>`).join('')}</div>`).join('')}
        <div class="empty hidden" data-nada>Nada de este tipo · ${per}</div></div>
      <p class="crib-n">«Para la venta» sale cuando la app ligó la entrega a una venta. Lo demás se sumó a lo que traes: si era para un cliente, solo se sabe si quien entregó lo anotó. En lo devuelto, la entrega que sigue es del mismo producto; la app no distingue bolsa por bolsa.</p>`;
  }

  // Qué parte de todo lo vendido (todos los vendedores, mismo periodo) es mío: en dinero y en piezas (Vicente, 18 dic).
  function miParteHTML(t, todos, clave) {
    if (!(todos.total > 0)) return '';
    const pc = (a, b) => { const n = (a / b) * 100; return n > 0 && n < 1 ? '<1 %' : `${Math.round(n)} %`; };
    const piezas = todos.cuadra && todos.piezas > 0 ? ` · ${pc(t.piezas, todos.piezas)} de las piezas` : '';
    return `<b>${pc(t.total, todos.total)}</b> de todo lo vendido${clave === 'todo' ? ' desde el 10 nov' : ''}${piezas}`;
  }

  // «Hoy me toca» (Vicente, 22 dic): lo que sigue, no cuánto. No depende de las fechas; cada línea lleva a donde se resuelve.
  // firmas = decisiones de doble llave pendientes, o null si no se pudieron revisar. Los montos van en su tarjeta, no aquí.
  function tocaHTML(d, firmas) {
    const mio = ES_MC(ME), ped = d.pedidos || [], trae = Math.max(0, +d.yo.en_poder || 0), banco = suma(d.camino || [], (x) => x.monto);
    const listos = ped.filter((p) => p.listo), asig = ped.filter((p) => !p.listo && p.estado === 'asignado');
    const enviar = asig.filter((p) => p.tipo === 'municipio'), entregar = asig.filter((p) => p.tipo !== 'municipio');
    const falta = ped.filter((p) => !p.listo && p.estado !== 'asignado'), firmar = (firmas || []).filter((x) => x.admins.some((a) => a.id === d.id && !a.firmo));
    const quienes = (l, f) => l.slice(0, 3).map(f).join(' · ') + (l.length > 3 ? ` · y ${l.length - 3} más` : '');
    const deP = (l) => quienes(l, (p) => `#${p.id} ${esc(p.cliente || 'sin nombre')}`);
    const vender = `href="#/ventas?v=${encodeURIComponent(d.id)}"`;
    const filas = [
      [firmar.length, '🔑', uno(firmar.length, 'decisión por firmar', 'decisiones por firmar'), quienes(firmar, (x) => esc(x.resumen)), 'data-ir="firmas"'],
      [listos.length, '⭐', uno(listos.length, 'pedido por confirmar como venta', 'pedidos por confirmar como venta'), deP(listos), vender],
      [entregar.length, '🛵', uno(entregar.length, 'pedido por entregar', 'pedidos por entregar'), deP(entregar), vender],
      [enviar.length, '📦', uno(enviar.length, 'pedido por enviar', 'pedidos por enviar'), deP(enviar), vender],
      [falta.length, '⏳', uno(falta.length, 'pedido detenido', 'pedidos detenidos'), quienes(falta, (p) => `#${p.id}: ${esc(p.falta || 'falta un dato')}`), vender],
      [d.envios?.length, '🚚', uno(d.envios?.length || 0, 'paquete sin marcar como enviado', 'paquetes sin marcar como enviados'), quienes(d.envios || [], (x) => `venta ${folio(x.venta_id)} ${esc(x.cliente || '')}`), `href="#/ventas?v=${encodeURIComponent(d.id)}"`],
      banco ? [trae > 0, '⏳', `Depósito de ${money0(banco)} por confirmar`, `lo confirma Luis · la app todavía dice que traigo ${money0(trae)}`, 'data-ir="debo"']
        : [trae > 0, '🏧', 'Efectivo de la empresa por entregar', money0(trae), 'data-ir="debo"'],
    ].filter((x) => x[0]);
    const sinVer = [!firmas && 'las firmas', !d.pedidos && 'los pedidos del bot', !d.envios && 'los paquetes'].filter(Boolean);
    return `<section class="card crib-toca"><div class="card-head"><h2>${mio ? 'Hoy me toca' : 'Hoy le toca a McLovin'}</h2></div>
      <div class="crib-tl">${filas.map(([, ic, t, sub, a]) => { const tag = a.startsWith('href') ? 'a' : 'button';
        return `<${tag} ${tag === 'button' ? 'type="button" ' : ''}class="crib-tq" ${a}><span aria-hidden="true">${ic}</span><span><b>${t}</b><small>${sub}</small></span><i aria-hidden="true">›</i></${tag}>`; }).join('')}</div>
      ${!filas.length && !sinVer.length ? '<p class="crib-nada">✓ Nada pendiente por ahora</p>' : ''}
      ${sinVer.length ? `<p class="crib-n">⚠️ No se pudieron revisar ${sinVer.join(', ')}. Vuelve a abrir la pantalla.</p>` : ''}</section>`;
  }

  // El mismo tramo del periodo anterior: a media semana se compara contra media semana, no contra la completa.
  function anterior(r, ahora = Date.now()) {
    if (['todo', 'anio', 'lote2'].includes(r.clave)) return null;   // el lote 2 contra el lote 1 está en 1vs1
    const a = +new Date(r.desde), b = +new Date(r.hasta), va = Math.min(ahora, b) - a, dia = diaMX(new Date(a + 12 * 36e5).toISOString());
    if (va <= 0) return null;
    const mes = r.clave === 'mes' || r.clave === 'mes_ant';
    const ini = mes ? +new Date(isoMX(`${masDias(dia.slice(0, 8) + '01', -1).slice(0, 8)}01`)) : a - (b - a);
    const fin = ahora >= b ? a : Math.min(a, ini + va);
    const que = { hoy: 'ayer a esta hora', semana: 'la semana pasada a este día y hora', mes: 'el mes pasado a este día y hora', mes_ant: 'el mes de antes', sem_ant: 'la semana de antes' }[r.clave] || 'el periodo anterior';
    return { ini, fin, que, completo: ini >= +new Date(isoMX(INICIO)) };
  }
  function comparar(d, r, t) {
    const x = d.historia && anterior(r);
    if (!x) return null;
    const p = totalesVentas(d.historia.filter((v) => +new Date(v.fecha) >= x.ini && +new Date(v.fecha) < x.fin));
    const cambio = (hoy, antes) => { if (!(antes > 0)) return ''; const n = Math.round(((hoy - antes) / antes) * 100); return n > 0 ? `▲ ${n} %` : n < 0 ? `▼ ${-n} %` : '= igual'; };
    return { ...x, filas: [['Ventas', t.total, p.total, money0], ['Piezas', t.piezas, p.piezas, fnum], ['Comisión', t.comision, p.comision, money0]].map(([n, h, a, f]) => ({ n, hoy: f(h), antes: f(a), cambio: x.completo ? cambio(h, a) : '' })) };
  }
  const compararHTML = (c) => c ? `<div class="crib-3 crib-cmp">${c.filas.map((f) => `<div><small>${f.n}</small><b>${f.hoy}</b><small>${f.cambio ? `${f.cambio} · ` : ''}antes ${f.antes}</small></div>`).join('')}</div>
    <p class="crib-n">Contra ${c.que}.${c.completo ? '' : ' Ese periodo no está completo (se empezó a vender el 10 nov), por eso no lleva porcentaje.'}</p>` : '';

  // Cuánto me dura lo que traigo, al ritmo de mis últimos 14 días (todo lo que vendí de ese producto, lo trajera yo o saliera del almacén)
  const RITMO = 14;
  function duracion(d) {
    if (!d.historia) return null;
    const desde = Date.now() - RITMO * 864e5, m = new Map();
    d.historia.filter((v) => +new Date(v.fecha) >= desde).forEach((v) => (v.items || []).forEach((i) => { const x = m.get(i.presentacion_id) || { n: i.descripcion.split(' · ')[0], pz: 0 }; x.pz += +i.piezas; m.set(i.presentacion_id, x); }));
    const tengo = new Set(d.inv.map((i) => i.presentacion_id));
    return { de: (i) => { const v = m.get(i.presentacion_id)?.pz || 0; return { v, dias: v ? Math.floor(i.piezas / (v / RITMO)) : null }; }, sin: [...m].filter(([k, x]) => !tengo.has(k) && x.pz > 0).map(([, x]) => x).sort((a, b) => b.pz - a.pz) };
  }
  function inventarioHTML(d) {
    const q = duracion(d);
    const dura = (i) => { if (!q) return ''; const { v, dias } = q.de(i);
      return dias == null ? '<small>sin ventas en 14 días</small>' : `<small>${dias <= 3 ? '<span class="badge b-warn">' : ''}${dias < 1 ? 'alcanza para menos de 1 día' : `alcanza para unos ${uno(dias, 'día', 'días')}`}${dias <= 3 ? '</span>' : ''} · ${uno(v, 'vendida', 'vendidas')} en 14 días</small>`; };
    return `${d.inv.length ? `<ul class="crib-l">${d.inv.map((i) => `<li><span>${esc(i.descripcion || `${i.sku} ${i.presentacion}`)}${dura(i)}</span><b>${fnum(i.piezas)} pz</b></li>`).join('')}</ul>` : vacio('No traes producto')}
      ${q?.sin.length ? `<p class="crib-n">Vendí en 14 días y ya no traigo: ${q.sin.map((x) => `${esc(x.n)} (${fnum(x.pz)})`).join(', ')}.</p>` : ''}
      ${q ? '' : '<p class="crib-n">⚠️ No se pudo calcular cuánto te dura.</p>'}`;
  }

  // Mis clientes: se juntan por teléfono (10 dígitos) y, si no hay, por nombre. Sin ninguno de los dos no se adivina quién es.
  const SIN_VOLVER = 14;
  function clientes(h) {
    const m = new Map(); let sinDatos = 0;
    h.forEach((v) => {
      const tel = String(v.telefono || '').replace(/\D/g, '').slice(-10), nom = sinAcentos(v.cliente);
      const k = tel.length === 10 ? tel : nom;
      if (!k) { sinDatos++; return; }
      const c = m.get(k) || { nombre: '', n: 0, total: 0, ultima: 0 }, f = +new Date(v.fecha);
      c.n++; c.total += +v.total || 0;
      if (f >= c.ultima) { c.ultima = f; c.nombre = v.cliente || c.nombre; }
      m.set(k, c);
    });
    const l = [...m.values()].map((c) => ({ ...c, dias: Math.floor((Date.now() - c.ultima) / 864e5) }));
    return { todos: l.length, sinDatos, mejores: l.slice().sort((a, b) => b.total - a.total).slice(0, 10), idos: l.filter((c) => c.n >= 2 && c.dias > SIN_VOLVER).sort((a, b) => b.total - a.total) };
  }
  function clientesHTML(c) {
    const li = (x) => `<li><span>${esc(x.nombre || 'Sin nombre')}<small>${uno(x.n, 'compra', 'compras')} · última ${x.dias < 1 ? 'hoy' : `hace ${uno(x.dias, 'día', 'días')}`}</small></span><b>${money0(x.total)}</b></li>`;
    return `${plegada('mejores', `Los que más me compran <b>${fnum(c.mejores.length)}</b>`, `<ul class="crib-l">${c.mejores.map(li).join('')}</ul>`)}
      ${plegada('idos', `Dejaron de comprar <b>${fnum(c.idos.length)}</b>`, c.idos.length ? `<ul class="crib-l">${c.idos.map(li).join('')}</ul>` : vacio('Ninguno por ahora'))}
      <p class="crib-n">«Dejaron de comprar»: me compraron 2 veces o más y llevan más de ${SIN_VOLVER} días sin volver. Solo cuenta lo que vendí yo.${c.sinDatos ? ` ${uno(c.sinDatos, 'venta', 'ventas')} sin nombre ni teléfono no ${c.sinDatos === 1 ? 'entra' : 'entran'}.` : ''}</p>`;
  }

  function cuerpoHTML(d, r) {
    const { yo, ventas } = d, per = r.clave === 'todo' ? 'desde el inicio' : r.clave === 'lote2' ? 'desde el lote 2' : esc(r.etiqueta.toLowerCase());
    const t = totalesVentas(ventas), rp = d.reparto, cont = +rp?.contador || 0;
    const pts = rp?.partes || [], una = pts.length <= 1, mi = una ? `mi ${pts[0] ? REPARTO.socio(pts[0]).replace('%', ' %') || 'parte' : 'parte'}` : 'mi parte';
    const comDeben = Math.max(0, +yo.comision_pendiente || 0), bolsa = suma(d.bolsa, (g) => g.monto), trae = Math.max(0, +yo.en_poder || 0), puse = Math.max(0, -(+yo.en_poder || 0));
    const gas = d.gas?.pendientes || [], gasPag = d.gas?.pagados || [], gasDeben = gas.length * (+d.gas?.por_paquete || 0);
    const deben = d.prov.saldo + comDeben + gasDeben + bolsa + puse, debo = d.prestamo + trae;
    const camino = d.camino || [], banco = suma(camino, (x) => x.monto), saldo1 = d.saldos?.[0].parte || 0;
    // El lote 1 solo se ve completo en «Todo»: con «Lote 2» queda fuera, y los Leftovers salen cuando hubo algo de ellos en el periodo
    const lotes = (d.fases || []).filter((f) => f.n && !(r.clave === 'lote2' && f.n === 1)), sobras = (d.fases || []).find((f) => !f.n && (f.partes.length || f.corte));
    const ya = r.clave === 'todo' && d.fases ? Math.max(0, Math.min(d.ya, d.fases[0].parte)) : 0;
    const pz = suma(d.inv, (i) => i.piezas), valor = suma(d.inv, (i) => i.valor_publico);
    const tipo = (k) => ventas.filter((x) => x.tipo === k);
    const env = tipo('local'), paq = tipo('paqueteria'), mano = ventas.length - env.length - paq.length;
    const dep = suma(d.dash.depositos, (x) => x.monto), maxP = Math.max(1, ...t.lista.map((x) => x.piezas));
    const espera = suma((d.historia || []).filter((x) => !x.verificada), (x) => +x.comision - retenido(x));
    const cred = suma(d.creditos, (x) => x.por_cobrar), cmp = comparar(d, r, t), cli = d.historia?.length ? clientes(d.historia) : null, vista = store.get('crib.vista', 'dia');
    const hoy = `${kpi('A mi favor', cuenta(deben), 'comisiones, gasolina y gastos de mi bolsa · sin contar utilidades', { click: 'deben' })}
      ${kpi('Debo', cuenta(debo), `préstamos ${money0(d.prestamo)} + efectivo que traigo ${money0(trae)}`, { cls: debo ? 'warn' : '', click: 'debo',
        det: [d.ya && `Con el ✂️ corte quedaría en <b>${money0(debo - d.ya)}</b>`, banco && `⏳ ${money0(banco)} a mi nombre en el banco, por confirmar`].filter(Boolean).join('<br>') })}`;
    const periodo = `${rp ? kpi('Utilidades no pagadas', `<span class="crib-kf">${d.fases.filter((f) => lotes.includes(f) || f === sobras).map((f) => `<span><small>${f.nombre}</small>${cuenta(f.parte)}</span>`).join('')}</span>`, `${per} · ${mi} de la utilidad de la empresa`, { cls: 'hl', click: 'utilidad',
        det: [ya > 0.5 && `Lote 1: ${ya > d.fases[0].parte - 0.5 ? 'ya me llegó' : `${money0(ya)} ya me llegaron`}, falta el ✂️ corte`, Math.abs(cont) > 0.004 && `Aparte: <b>${money0(cont)}</b> en mi contador del 5 %`].filter(Boolean).join('<br>') })
      : kpi('Utilidades no pagadas', '—', 'falta la migración del reparto por bolsas', { cls: 'hl', click: 'utilidad' })}
      ${kpi('Mis ventas', cuenta(t.total), `${per} · ${uno(t.num, 'venta', 'ventas')} · ${fnum(t.piezas)} pz · mi comisión <b>${money0(t.comision)}</b>`, { click: 'ventas', det: [cmp?.filas[0].cambio && `<b>${cmp.filas[0].cambio}</b> contra ${cmp.que}`, miParteHTML(t, d.todos, r.clave)].filter(Boolean).join('<br>') })}`;
    const detHoy = `
      ${sec('deben', '🤝 A mi favor', `<b class="crib-t">${money0(deben)}</b>`, `
        ${d.prov.n ? fila('Cuenta de proveedor McLovin', `${uno(d.prov.n, 'compra', 'compras')} con saldo`, d.prov.saldo, '<button type="button" class="btn btn-sm" data-prov>📜 Historial</button>') : ''}
        ${fila('Comisiones por pagarme', `de transferencias ya verificadas${espera > 0.5 ? ` · ${money0(espera)} más cuando se verifiquen las que faltan` : ''}`, comDeben)}
        ${d.gas ? fila('Gasolina por envío', `${gas.length ? `${uno(gas.length, 'envío', 'envíos')} por pagar: ${gas.slice(0, 8).map((x) => folio(x.venta_id)).join(' ')}${gas.length > 8 ? ` y ${gas.length - 8} más` : ''}` : 'nada por pagar'}${gasPag.length ? ` · ya me pagaron ${gasPag.length < 100 ? fnum(gasPag.length) : 'los últimos 100'} (${money0(suma(gasPag, (x) => x.monto))})` : ''}`, gasDeben) : ''}
        ${fila('Gastos que pagué de mi bolsa', d.bolsa.length ? uno(d.bolsa.length, 'gasto sin reembolsar', 'gastos sin reembolsar') : 'nada pendiente', bolsa)}
        ${puse ? fila('Puse de mi bolsa', 'mi efectivo de ventas quedó en negativo', puse) : ''}
        ${d.gas ? '' : '<p class="crib-n">⚠️ No se pudo revisar la gasolina por envío: no está en la suma.</p>'}
        ${d.creditos.length ? `<details class="crib-d"><summary>Créditos que yo respaldo <b>${money0(cred)}</b></summary>
          ${d.creditos.map((x) => fila(esc(x.cliente || 'Sin nombre'), `venta ${folio(x.id)} · ${fecha(x.fecha)}`, x.por_cobrar)).join('')}
          <p class="crib-n">Si el cliente no paga, lo cubres tú. Es dinero de la empresa: no suma en lo que está a tu favor.</p></details>` : ''}
        ${d.prov.n ? '' : '<button type="button" class="crib-lk" data-prov>📜 Historial de cuando fui proveedor</button>'}`)}
      ${sec('debo', '📌 Debo', `<b class="crib-t">${money0(debo)}</b>`, `
        ${fila('Mi préstamo', d.ya ? `${d.ya > d.prestamo - 0.5 ? 'es' : `${money0(d.ya)} son`} mi utilidad del lote 1, que ya me llegó` : d.prestamo ? 'lo que falta devolver' : 'no debes préstamos', d.prestamo, d.prestamo ? `${d.ya ? '<a class="btn btn-sm btn-primary" href="#/caja?ir=porpagar" data-ircorte>✂️ Ir al corte</a><span class="badge b-warn hidden" data-cortep></span> ' : ''}${d.ya > d.prestamo - 0.5 ? '' : `<button type="button" class="btn btn-sm ${d.ya ? '' : 'btn-primary'}" data-devprest>↩️ Devolví</button> `}<button type="button" class="btn btn-sm" data-prest>📜 Desglose</button>` : '')}
        ${d.ya ? `<p class="crib-n crib-np">No es deuda nueva. Con el ✂️ corte mi préstamo queda en <b>${money0(d.prestamo - d.ya)}</b> y el lote 1 por pagarme en <b>${money0(Math.max(0, saldo1 - d.ya))}</b>, sin mover dinero. Está en Caja → Nos deben, y lo firman los dos.</p>` : ''}
        ${fila('Efectivo de la empresa que traigo', trae ? 'falta entregarlo al banco' : puse ? `todo entregado, y puse ${money0(puse)} de mi bolsa` : 'todo entregado', trae, `${trae > 0 ? '<button type="button" class="btn btn-sm btn-primary" data-midep>🏧 Ya deposité</button> ' : ''}<button type="button" class="btn btn-sm" data-efec>📜 Desglose</button>`)}
        ${camino.map((x) => `<p class="crib-n crib-np" data-camino>⏳ <b>${money0(x.monto)} en el banco a mi nombre</b> (depósito #${x.id} del ${fecha(x.fecha)}). Falta que Luis lo confirme; hasta entonces no se descuenta.${+x.monto > trae + 0.5 ? ` Es más que el efectivo que dice la app (${money0(trae)}), y así no deja ligarlo.` : ''}</p>`).join('')}
        ${d.camino ? '' : '<p class="crib-n">⚠️ No se pudo revisar si hay depósitos tuyos por confirmar.</p>'}
        ${d.prestamo && d.prov.saldo ? `<p class="crib-n">Si tu préstamo se descontara de tu cuenta de proveedor, ${d.prov.saldo >= d.prestamo
          ? `te quedarían <b>${money0(d.prov.saldo - d.prestamo)}</b>` : `todavía deberías <b>${money0(d.prestamo - d.prov.saldo)}</b>`}. Es solo la cuenta: aquí no se descuenta nada.</p>` : ''}`)}
      ${sec('inventario', '🎒 Lo que traigo', `<span class="muted small">${fnum(pz)} pz · ${money0(valor)} al público</span>`, inventarioHTML(d))}
      ${cli ? sec('clientes', '👥 Mis clientes', `<span class="muted small">${fnum(cli.todos)} desde el 10 nov</span>`, clientesHTML(cli)) : ''}`;
    const detPer = `
      ${sec('utilidad', '💰 Utilidades no pagadas', '<button type="button" class="btn btn-sm" data-util>📜 Desglose</button>', `
        ${d.noCuadra ? `<div class="alert alert-warn">${esc(d.noCuadra)}</div>` : ''}
        ${d.fases ? `<div class="crib-2${lotes.length < 2 ? ' una' : ''}">${lotes.map((f) => columna(f, f.n === 1 ? ya : 0)).join('')}</div>` : vacio('Falta la migración del reparto por bolsas')}
        ${sobras ? `<div class="crib-ft crib-so">${fila(`${sobras.nombre} por pagarme`, `${sobras.partes[0] ? `${miPct(sobras.partes[0]).toLowerCase()} de ${money0(suma(sobras.partes, (x) => x.neta))} · ` : ''}lo que ya traían los vendedores el 21 dic${sobras.corte ? ` · cortes ${money0(-sobras.corte)}` : ''}`, sobras.parte)}</div>` : ''}
        ${r.clave === 'lote2' ? '<p class="crib-n">Lo del lote 1 y sus cortes se ve en «Todo».</p>' : ''}
        ${d.retiros ? fila('Sueldos y otros retiros míos', `${per} · no se restan arriba`, d.retiros) : ''}
        ${plegada('empresa', `Toda la empresa, los dos lotes <b>${money0(d.neta)}</b>`, `${desgloseHTML(d.partes, d.neta, per) || fila('Utilidad de la empresa', per, d.neta)}
        <p class="crib-n">Es la misma cuenta de Home: ya sin costo del café, comisiones, envíos, gastos, merma ni lo que deben los clientes. Cada venta va en la bolsa de sus piezas y lo viejo sale primero. ${[REPARTO.quedan(d.us), REPARTO.generales(d.us)].filter(Boolean).join(' ')} Lo único que se resta son los cortes ✂️ (préstamos pagados con utilidad, con la firma de los dos): primero pagan lo del lote 1 (acta, §F2-4); lo que sobre, los Leftovers y al final el lote 2.</p>`)}`)}
      ${sec('almacen', '📦 Lo que me entregaron y devolví', `<span class="muted small">${per}</span>`, d.almacen.length ? plegada('almacen', `Ver ${uno(d.almacen.length, 'movimiento', 'movimientos')}`, almacenHTML(d.almacen, per)) : vacio(`Sin movimientos con el almacén · ${per}`))}
      ${sec('entregas', '🛵 Mis entregas', `<span class="muted small">${per}</span>`, `
        <div class="crib-3"><div><b>${fnum(env.length)}</b><small>locales</small></div><div><b>${fnum(paq.length)}</b><small>por paquetería</small></div><div><b>${fnum(mano)}</b><small>en mano</small></div></div>
        ${fila('Efectivo que entregué al banco', uno(d.dash.depositos.length, 'depósito', 'depósitos'), dep)}`)}
      ${sec('ventas', '🧾 Mis ventas', '<a class="btn btn-sm" href="#/ventas">Ver todas</a>', `${compararHTML(cmp)}
        ${ventas.length ? plegada('ventas', `Ver ${uno(t.num, 'venta', 'ventas')} · ${fnum(t.piezas)} pz`, `<div class="seg crib-seg" role="group" aria-label="Cómo ver mis ventas">
            ${[['dia', 'Por día'], ['prod', 'Por producto']].map(([k, n]) => `<button type="button" data-vista="${k}" class="${vista === k ? 'on' : ''}" aria-pressed="${vista === k}">${n}</button>`).join('')}</div>
          <div data-v="dia" class="${vista === 'dia' ? '' : 'hidden'}">${ventasHTML(ventas, d.origen, per)}</div>
          <div data-v="prod" class="${vista === 'prod' ? '' : 'hidden'}"><ul class="crib-l crib-b">${t.lista.slice().sort((a, b) => b.piezas - a.piezas).map((x) => `<li style="--w:${(x.piezas / maxP) * 100}%"><span>${esc(x.descripcion)}</span><b>${fnum(x.piezas)} pz</b><em>${money0(x.total)}</em></li>`).join('')}</ul></div>`) : vacio(`Sin ventas · ${per}`)}`)}
`;
    return { hoy, periodo, det: `<h2 class="crib-gt">Detalle de hoy</h2><div class="crib-g">${detHoy}</div>
      <h2 class="crib-gt">Detalle del periodo <small>${per}</small></h2><div class="crib-g">${detPer}</div>` };
  }

  // ↩️ Devolución de préstamo desde la Crib (Vicente, 16 dic). Es dinero que ya llegó al banco del negocio:
  // no lo registra él, se le pide a Luis (devolver_prestamo → doble llave) y se descuenta cuando Luis firma.
  function devolverPrestamo(d, alListo) {
    modal(`<h2>↩️ Devolví de mi préstamo</h2>
      <p class="muted small">Debes <b>${money0(d.prestamo)}</b>. Registra aquí el dinero que ya regresaste <b>al banco del negocio</b>.
        Se le pide a Luis: cuando revise que llegó y firme, se descuenta de tu préstamo.</p>
      <p class="crib-n">Si pagas con café o producto, no lo registres aquí (sumaría dinero al banco que no llegó): pídeselo a Luis con una nota.</p>
      <form id="fdevprest">
        <label class="field"><span>¿Cuánto devolviste?</span><input name="m" type="number" min="1" step="0.01" max="${d.prestamo}" value="${d.prestamo}" inputmode="decimal" required></label>
        <label class="field"><span>¿Cómo lo devolviste?</span><input name="c" maxlength="140" required placeholder="Ej.: transferencia del 16 dic, referencia 1234"></label>
        <div class="modal-actions"><button type="button" class="btn" data-close>Regresar</button><button class="btn btn-primary" type="submit">Mandar a Luis</button></div>
      </form>`);
    const f = $('#fdevprest', dlg);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      run($('button[type=submit]', f), async () => {
        const r = await API.rpc('devolver_prestamo', { p_monto: +f.m.value, p_admin: d.id, p_concepto: f.c.value.trim() });
        dlg.close(); FX.exito?.();
        toast(r?.pendiente ? `🔑 Se le pidió a Luis: cuando firme se descuentan ${money0(+f.m.value)}` : `Devolución registrada: ${money0(+f.m.value)}`);
        alListo();
      });
    });
  }

  VIEWS.crib = async (v) => {
    if (!puede()) throw new Error('Esta sección es solo para McLovin y Luis');
    v.innerHTML = `<div class="crib">
      <div class="page-head crib-h"><span class="crib-ava">${avatar({ usuario: 'mclovin', nombre: 'McLovin' })}</span>
        <div><h1>McLovin Crib</h1><div class="muted small">${ES_MC(ME) ? 'Todo lo tuyo' : 'Todo lo de McLovin'} en un solo lugar</div></div></div>
      <div data-toca></div><div data-firmas></div><div data-acuses></div>
      <div data-cuerpo><div class="crib-4">
        <section><div class="crib-ph"><h2>Hoy</h2><small>no cambia con las fechas</small></div><div class="kpis crib-k" data-hoy></div></section>
        <section><div class="crib-ph"><h2>Periodo</h2><div class="crib-r">${rangoHTML('todo', true, { quick: [['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes'], ['lote2', 'Lote 2'], ['todo', 'Todo']], extra: [LOTE2] })}</div></div><div class="kpis crib-k" data-per></div></section></div>
        <div data-det></div></div></div>`;
    const raiz = $('.crib', v), caja = $('[data-firmas]', v), cuerpo = $('[data-cuerpo]', v), rango = $('.crib-r', v);
    const pinta = (c) => { ['hoy', 'periodo', 'det'].forEach((k) => { $(`[data-${k === 'periodo' ? 'per' : k}]`, cuerpo).innerHTML = c[k] || ''; }); };
    let n = 0, r = leerRango(rango), datos = null, llaves;   // llaves: undefined = aún no llega · null = falló
    const ir = (el) => { const m = ['ventas', 'almacen'].includes(el?.dataset.sec) && $('details[data-mas]', el); if (m) m.open = true; el?.scrollIntoView({ behavior: REDUCE.matches ? 'auto' : 'smooth', block: m ? 'start' : 'center' }); };
    const pintarToca = () => {
      if (!datos || llaves === undefined) return;
      // si el ✂️ corte ya está propuesto, en vez del botón se dice de quién falta la firma
      const cp = (llaves || []).find((x) => x.accion === 'corte' && x.params?.admin === datos.id), b1 = $('[data-ircorte]', cuerpo), b2 = $('[data-cortep]', cuerpo);
      if (b1) { b1.classList.toggle('hidden', !!cp); b2.classList.toggle('hidden', !cp);
        b2.textContent = cp ? `✂️ Corte propuesto · falta ${cp.admins.filter((a) => !a.firmo).map((a) => String(a.nombre).split(' (')[0]).join(' y ')}` : ''; }
      const box = $('[data-toca]', v), h = tocaHTML(datos, llaves);
      if (box._h === h) return;   // sin cambios: no se repinta (no quita el foco)
      box._h = h; box.innerHTML = h;
      $$('[data-ir]', box).forEach((b) => b.addEventListener('click', () => ir(b.dataset.ir === 'firmas' ? caja : $(`[data-sec="${b.dataset.ir}"]`, cuerpo))));
    };
    const cargar = async () => {
      const yo = ++n;
      raiz.setAttribute('aria-busy', 'true');
      try {
        const d = await traer(r);
        if (yo !== n) return;
        pinta(cuerpoHTML(d, r)); datos = d; pintarToca();
        animarNumeros(cuerpo);
        $$('[data-kpi]', cuerpo).forEach((b) => b.addEventListener('click', () => ir($(`[data-sec="${b.dataset.kpi}"]`, cuerpo))));
        $$('details[data-mas]', cuerpo).forEach((x) => x.addEventListener('toggle', () => {
          const l = store.get('crib.abiertas', []).filter((k) => k !== x.dataset.mas); store.set('crib.abiertas', x.open ? [...l, x.dataset.mas] : l); }));
        $$('[data-vista]', cuerpo).forEach((b) => b.addEventListener('click', () => {
          const s = b.closest('[data-sec]'); store.set('crib.vista', b.dataset.vista); FX.tap();
          $$('[data-vista]', s).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
          $$('[data-v]', s).forEach((x) => x.classList.toggle('hidden', x.dataset.v !== b.dataset.vista)); }));
        $$('[data-alm]', cuerpo).forEach((b) => b.addEventListener('click', () => {
          const t = b.dataset.alm, s = b.closest('[data-sec]');
          $$('[data-alm]', s).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
          $$('[data-tipo]', s).forEach((x) => x.classList.toggle('hidden', !!t && !x.dataset.tipo.split(' ').includes(t)));
          $$('[data-dia]', s).forEach((x) => x.classList.toggle('hidden', !$('[data-tipo]:not(.hidden)', x)));
          $$('details[data-dia]', s).forEach((x) => {
            const l = $$('[data-tipo]:not(.hidden)', x);
            $('[data-cuantas]', x).textContent = `${uno(l.length, 'venta', 'ventas')} · ${money0(suma(l, (y) => y.dataset.total))}`;
          });
          const dias = $$('details[data-dia]:not(.hidden)', s);
          if (dias.length && !dias.some((x) => x.open)) dias[0].open = true;
          $('[data-nada]', s).classList.toggle('hidden', !!$('[data-tipo]:not(.hidden)', s));
          FX.tap();
        }));
        $('[data-prov]', cuerpo)?.addEventListener('click', () => HistorialProveedor.abrir(d.prov.clave, 'McLovin'));
        $('[data-prest]', cuerpo)?.addEventListener('click', () => HistorialPrestamos.abrir(d.id, d.yo.nombre));
        $('[data-util]', cuerpo)?.addEventListener('click', () => HistorialUtilidad.abrir(r, d.reparto ? +d.reparto.socio : null));
        $('[data-efec]', cuerpo)?.addEventListener('click', () => HistorialEfectivo.abrir(d.yo.usuario, d.yo.nombre, d.yo.en_poder));
        $('[data-midep]', cuerpo)?.addEventListener('click', () => window.avisarMiDeposito(d.yo.en_poder, cargar));
        $('[data-devprest]', cuerpo)?.addEventListener('click', () => devolverPrestamo(d, cargar));
      } catch (e) {
        if (yo === n) pinta({ det: `<div class="alert alert-err">${esc(e.message)}</div>` });
      } finally { if (yo === n) raiz.removeAttribute('aria-busy'); }
    };
    bindRango(rango, (x) => { r = x; cargar(); });

    // Decisiones de doble llave (antes salían arriba en Home). Solo se repintan si cambió algo, para no cortar una firma.
    let vistas = null, reloj = null;
    const firmas = async () => {
      if (vistas !== null && !raiz.isConnected) return;   // ya salió de la sección
      try {
        llaves = (await DobleLlave.lista()).lista.filter((x) => x.estado === 'pendiente'); pintarToca();
        const k = llaves.map((x) => x.id).join();
        if (k !== vistas) {
          vistas = k;
          await CajaSalidas.firmas(caja, () => { cargar(); clearTimeout(reloj); reloj = setTimeout(() => { vistas = '?'; firmas(); }, 1600); }, { plegar: true });
        }
      } catch { if (!llaves) { llaves = null; pintarToca(); } vistas ??= ''; /* se reintenta en la siguiente vuelta */ }
      clearTimeout(reloj); reloj = setTimeout(firmas, 30000);
    };
    firmas();
    await cargar();
  };
})();
