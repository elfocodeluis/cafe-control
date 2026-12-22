/* Desglose de «Utilidades no pagadas» (McLovin Crib → «📜 Desglose», pedido de Vicente, 15 dic): de dónde sale la
   utilidad de la empresa mes por mes, por producto y en qué se fue (gastos), y comprueba que la suma da lo mismo que la
   tarjeta. Misma cuenta que utilidadNeta de Home: ventas de producto − costo − comisiones ± envíos − gastos − merma ±
   créditos. Base: public.resumen y public.creditos_periodo por mes (solo lectura). Estilos de historial-proveedor.css.
   Mi parte la da la base (utilidad_socios → rango): cada venta con el porcentaje de la bolsa de sus piezas (Adenda 2, 21 dic). */
window.HistorialUtilidad = (() => {
  const r2 = (n) => Math.round(n * 100) / 100;
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const GASTO = { gasolina: 'Gasolina', bolsas: 'Bolsas', empaque: 'Empaque', insumos: 'Insumos', renta: 'Renta', sueldos: 'Sueldos',
    taxis: 'Taxis', propinas: 'Propinas', otros: 'Otros' };
  const partes = (R, C) => {
    const t = R.ventas;
    const p = { ventas: +t.productos || 0, costo: +t.costo || 0, comisiones: +t.comisiones || 0,
      envio: (+t.envio_cobro || 0) - (+t.envio_costo || 0), gastos: +R.gastos || 0, merma: +(R.merma?.costo || 0),
      credito: +(C?.ajuste_utilidad || 0) };
    p.neta = r2(p.ventas - p.costo - p.comisiones + p.envio - p.gastos - p.merma + p.credito);
    return p;
  };
  const signo = (n) => (n < -0.005 ? '−' : n > 0.005 ? '+' : '') + money0(Math.abs(n));

  // [desde, hasta) partido en meses (hora local): la suma de los meses es exactamente el periodo completo
  function meses(desde, hasta, primerDia) {
    const fin = new Date(Math.min(+new Date(hasta), Date.now()));   // «Todo» llega al 2100: los meses paran hoy
    let ini = new Date(Math.max(+new Date(desde), primerDia ? +new Date(`${primerDia}T00:00:00`) : 0));
    ini = new Date(Math.max(+new Date(desde), +new Date(ini.getFullYear(), ini.getMonth(), 1)));
    const out = [];
    while (ini < fin) {
      const sig = new Date(ini.getFullYear(), ini.getMonth() + 1, 1);
      const h = sig < fin ? sig : fin;
      out.push({ desde: ini.toISOString(), hasta: h.toISOString(), nombre: `${MES[ini.getMonth()]} ${ini.getFullYear()}` });
      ini = h;
    }
    if (out.length) out[out.length - 1].hasta = new Date(hasta).toISOString();   // el último mes cubre hasta el final del periodo
    return out;
  }

  async function abrir(r, tarjeta) {
    const dlg = modal(`<h2>📜 De dónde salen mis utilidades</h2><div data-hu><div class="small muted">Sumando mes por mes…</div></div>`, true);
    const box = $('[data-hu]', dlg);
    try {
      const p = { p_desde: r.desde, p_hasta: r.hasta };
      const mio = async (q) => { const u = (await API.rpc('utilidad_socios', q)).rango; if (!u) throw new Error('Falta la migración del reparto por bolsas'); return u; };
      const [R, C, U] = await Promise.all([API.rpc('resumen', p), API.rpc('creditos_periodo', p), mio(p)]);
      const total = { ...partes(R, C), mia: +U.socio, cont: +U.contador };
      // los meses empiezan en la primera venta: antes no hubo nada que sumar (gastos viejos sí caen en el primer mes)
      const dia1 = (R.serie || [])[0]?.dia;
      const lista = dia1 ? meses(r.desde, r.hasta, dia1) : [];
      if (!lista.length) lista.push({ desde: r.desde, hasta: r.hasta, nombre: 'Todo el periodo' });
      if (lista.length) lista[0].desde = new Date(r.desde).toISOString();
      const porMes = [];   // de uno en uno: no saturar la conexión
      for (const m of lista) {
        const q = { p_desde: m.desde, p_hasta: m.hasta };
        const [a, b, u] = await Promise.all([API.rpc('resumen', q), API.rpc('creditos_periodo', q), mio(q)]);
        porMes.push({ ...m, ...partes(a, b), num: +a.ventas.num || 0, mia: +u.socio, cont: +u.contador });
      }
      const suma = r2(porMes.reduce((s, m) => s + m.neta, 0)), sumaMia = r2(porMes.reduce((s, m) => s + m.mia, 0));
      const cuadraMeses = Math.abs(suma - total.neta) < 0.5 && Math.abs(sumaMia - total.mia) < 0.5 && Math.abs(+U.neta - total.neta) < 0.5;
      const cuadraTarjeta = tarjeta == null || Math.abs(total.mia - tarjeta) < 0.5;
      const signada = (n) => (n < -0.005 ? '−' : '') + money0(Math.abs(n));
      const otras = (m) => m.envio - m.gastos - m.merma + m.credito;

      const prods = (R.por_producto || []).map((x) => ({ ...x, util: +x.total - +x.costo })).sort((a, b) => b.util - a.util);
      const gastos = {};
      (R.gastos_lista || []).forEach((g) => { const k = GASTO[g.categoria] || g.categoria || 'Otros'; (gastos[k] ||= { n: 0, m: 0 }); gastos[k].n++; gastos[k].m += +g.monto; });
      const gl = Object.entries(gastos).sort((a, b) => b[1].m - a[1].m);

      box.innerHTML = `
        <div class="hp-res">
          <div><span>Entró por ventas de producto</span><b>${money0(total.ventas)}</b><small>${fnum(+R.ventas.num || 0)} ventas</small></div>
          <div><span>Costo del café</span><b>−${money0(total.costo)}</b><small>lo que costó lo que se vendió</small></div>
          <div><span>Comisiones, gastos y lo demás</span><b>${signo(-total.comisiones + otras(total))}</b><small>comisiones ${money0(total.comisiones)} · gastos ${money0(total.gastos)}</small></div>
          <div><span>Utilidad de la empresa</span><b>${money0(total.neta)}</b><small>mi parte = <b>${signada(total.mia)}</b></small></div>
        </div>
        ${cuadraMeses && cuadraTarjeta ? `<p class="small">✓ Cuadra: la suma de los meses da ${money0(suma)} y tu parte (${signada(sumaMia)}) es lo mismo que la tarjeta.</p>`
          : `<div class="alert alert-warn">No cuadra: los meses suman ${money0(suma)}, el periodo da ${money0(total.neta)}${tarjeta != null ? ` y la tarjeta dice ${money0(tarjeta)}` : ''}. Avísale a Luis.</div>`}
        <p class="small muted">No es dinero apartado en una cuenta: es lo que ganó la empresa después de pagar todo. El dinero está en el banco, en el efectivo que traen los vendedores, en el café que queda y en lo que deben los clientes; tu parte sale de ahí cuando se te pague.</p>
        ${window.PagosUtilidad?.boton || ''}

        <h3>Mes por mes</h3>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Mes</th><th class="num">Ventas</th><th class="num">Costo</th><th class="num">Comisiones</th><th class="num">Gastos y otros</th><th class="num">Utilidad</th><th class="num">Mi parte</th></tr></thead><tbody>
          ${porMes.map((m) => `<tr><td>${m.nombre}<div class="small muted">${fnum(m.num)} ventas</div></td><td class="num">${money0(m.ventas)}</td><td class="num">−${money0(m.costo)}</td><td class="num">−${money0(m.comisiones)}</td><td class="num">${signo(otras(m))}</td><td class="num"><b>${money0(m.neta)}</b></td><td class="num">${signada(m.mia)}</td></tr>`).join('')}
          <tr><td><b>Total</b></td><td class="num"><b>${money0(total.ventas)}</b></td><td class="num"><b>−${money0(total.costo)}</b></td><td class="num"><b>−${money0(total.comisiones)}</b></td><td class="num"><b>${signo(otras(total))}</b></td><td class="num"><b>${money0(total.neta)}</b></td><td class="num"><b>${signada(total.mia)}</b></td></tr>
        </tbody></table></div>
        <p class="small muted">«Gastos y otros» = envíos cobrados de más ${signo(total.envio)} · gastos −${money0(total.gastos)} · merma −${money0(total.merma)} · créditos ${signo(total.credito)}.</p>

        <h3>De qué bolsa sale</h3>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Bolsa</th><th class="num">Utilidad</th><th class="num">Mi parte</th></tr></thead><tbody>
          ${(U.partes || []).map((x) => `<tr><td>${esc(REPARTO.nombre(x))}<div class="small muted">${REPARTO.QUE[x.bolsa] ? `${REPARTO.QUE[x.bolsa]} · ` : ''}${REPARTO.p100(x.parte_dueno)} Luis · ${REPARTO.p100(x.parte_socio)} yo${+x.parte_contador ? ` · ${REPARTO.p100(x.parte_contador)} mi contador` : ''}</div></td><td class="num">${signada(+x.neta)}</td><td class="num"><b>${signada(+x.socio)}</b></td></tr>`).join('') || '<tr><td colspan="3" class="muted">Sin movimientos</td></tr>'}
        </tbody></table></div>
        ${Math.abs(total.cont) > 0.004 ? `<p class="small muted">Aparte, en mi contador del 5 %: <b>${signada(total.cont)}</b>.</p>` : ''}

        <h3>Por producto <span class="small muted">venta menos costo, antes de comisiones y gastos</span></h3>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Producto</th><th class="num">Piezas</th><th class="num">Venta</th><th class="num">Costo</th><th class="num">Queda</th></tr></thead><tbody>
          ${prods.map((x) => `<tr><td>${esc(x.descripcion || '')}</td><td class="num">${fnum(x.piezas)}</td><td class="num">${money0(x.total)}</td><td class="num">−${money0(x.costo)}</td><td class="num"><b>${money0(x.util)}</b></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Sin ventas</td></tr>'}
        </tbody></table></div>

        <h3>En qué se fueron los gastos <span class="small muted">${money0(total.gastos)}</span></h3>
        ${gl.length ? `<ul class="crib-dl">${gl.map(([k, g]) => `<li>${esc(k)}<small>${g.n}</small><b>−${money0(g.m)}</b></li>`).join('')}</ul>` : '<div class="empty">Sin gastos</div>'}`;
      window.PagosUtilidad?.enlazar(box, r);   // 📅 pago por pago: pagos-utilidad.js
    } catch (e) { box.innerHTML = `<div class="alert alert-err">${esc(e.message)}</div>`; }
  }
  return { abrir, GASTO };
})();
