/* Métricas de la Bóveda (solo lectura): los últimos 30 días del banco y el efectivo con vendedores.
   Usa las gráficas de Home (ECharts) con su misma paleta. Lo del banco se ve borroso con candado
   hasta que abres la bóveda con tu contraseña; el efectivo se ve siempre (igual que arriba).
   Interruptor: borra en index.html la línea de boveda-metricas.js. */
(() => {
  'use strict';
  const C = { violeta: '#8f6bff', magenta: '#ff3fd8', cian: '#3fe4ff', ambar: '#ffb547', ok: '#45ffb0', mal: '#ff4f73', tinta: '#f3efff', gris: '#a79dc9', tenue: '#6f6694' };
  const EC = { textStyle: { fontFamily: 'Inter Tight', color: C.gris } };
  const mx = (n) => money0(n);
  const kx = (n) => Math.abs(n) >= 1000 ? `$${(n / 1000).toFixed(Math.abs(n) >= 10000 ? 0 : 1)}k` : `$${Math.round(n)}`;
  const tip = { backgroundColor: 'rgba(14,9,32,.92)', borderColor: 'rgba(176,150,255,.35)', textStyle: { color: C.tinta, fontFamily: 'Inter Tight' } };
  const ejeX = { axisLine: { lineStyle: { color: 'rgba(176,150,255,.2)' } }, axisTick: { show: false }, axisLabel: { color: C.tenue, fontSize: 11 } };
  const ejeY = { splitLine: { lineStyle: { color: 'rgba(176,150,255,.08)' } }, axisLabel: { color: C.tenue, fontSize: 11, formatter: kx } };

  const echartsLib = () => window.echarts ? Promise.resolve(window.echarts) : (window.__echartsP ||= new Promise((ok, mal) => {
    const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/echarts@5.5.1/dist/echarts.min.js';
    s.onload = () => ok(window.echarts); s.onerror = () => { window.__echartsP = null; mal(new Error('No cargaron las gráficas')); };
    document.head.appendChild(s);
  }));

  const HTML = `<div class="bvm-h"><h2>Métricas de la bóveda</h2><span>últimos 30 días · banco y efectivo</span></div>
    <div class="bvm-kpis">
      <div class="bvm-k bvm-lock" style="--c:${C.ok}"><span class="bvm-et"><i class="bvm-dot"></i>Entró al banco</span><b data-k="entro">…</b><small data-k="entro-s"></small></div>
      <div class="bvm-k bvm-lock" style="--c:${C.mal}"><span class="bvm-et"><i class="bvm-dot"></i>Salió del banco</span><b data-k="salio">…</b><small data-k="salio-s"></small></div>
      <div class="bvm-k bvm-lock" style="--c:${C.cian}"><span class="bvm-et"><i class="bvm-dot"></i>Flujo neto</span><b data-k="neto">…</b><small data-k="neto-s"></small></div>
      <div class="bvm-k" style="--c:${C.ambar}"><span class="bvm-et"><i class="bvm-dot"></i>Efectivo en la calle</span><b data-k="ef">…</b><small data-k="ef-s"></small></div>
    </div>
    <div class="bvm-grid">
      <div class="bvm-c bvm-ancha bvm-lock"><div class="bvm-ch"><b>Saldo del banco</b><span>al cierre de cada día</span></div><div class="bvm-g" data-c="saldo"></div></div>
      <div class="bvm-c bvm-lock"><div class="bvm-ch"><b>Entradas y salidas</b><span>por día</span></div><div class="bvm-g" data-c="flujo"></div></div>
      <div class="bvm-c bvm-lock"><div class="bvm-ch"><b>De dónde entra</b><span>por tipo de movimiento</span></div><div class="bvm-g" data-c="origen"></div></div>
      <div class="bvm-c bvm-lock"><div class="bvm-ch"><b>Reloj del dinero</b><span>a qué hora entra al banco</span></div><div class="bvm-g" data-c="reloj"></div></div>
      <div class="bvm-c"><div class="bvm-ch"><b>Efectivo por vendedor</b><span>lo que trae cada quien ahora</span></div><div class="bvm-g" data-c="vend"></div></div>
    </div>
    <div class="bvm-candado" aria-hidden="true"><span>🔒</span>Abre la bóveda para ver las métricas del banco</div>`;

  function montar(box, bv) {
    box.innerHTML = HTML;
    const charts = [];
    const ro = new ResizeObserver(() => charts.forEach((c) => c.resize()));
    ro.observe(box);
    // candado: sigue el estado de la puerta
    const sync = () => box.classList.toggle('abierta', bv.classList.contains('abierta'));
    const mo = new MutationObserver(sync); mo.observe(bv, { attributes: true, attributeFilter: ['class'] }); sync();
    const limpiar = setInterval(() => { if (!box.isConnected) { clearInterval(limpiar); ro.disconnect(); mo.disconnect(); charts.forEach((c) => c.dispose()); } }, 4000);

    // datos: { movs (más nuevo primero), inicial, dias:[AAAA-MM-DD…], vendedores:[{nombre,en_poder}], caja }
    function pintar(x) {
      const pos = x.movs.filter((m) => +m.monto > 0), neg = x.movs.filter((m) => +m.monto < 0);
      const entro = pos.reduce((s, m) => s + +m.monto, 0), salio = neg.reduce((s, m) => s - +m.monto, 0);
      const k = (n) => box.querySelector(`[data-k="${n}"]`);
      k('entro').textContent = mx(entro); k('entro-s').textContent = `${pos.length} movimientos · ${mx(entro / 30)} al día`;
      k('salio').textContent = mx(salio); k('salio-s').textContent = `${neg.length} movimientos`;
      k('neto').textContent = (entro - salio >= 0 ? '+' : '−') + mx(Math.abs(entro - salio)); k('neto-s').textContent = entro - salio >= 0 ? 'el banco creció' : 'el banco bajó';
      const vs = (x.vendedores || []).filter((v) => +v.en_poder > 0).sort((a, b) => +b.en_poder - +a.en_poder);
      k('ef').textContent = mx(x.caja); k('ef-s').textContent = vs.length ? `${vs.length} vendedor${vs.length > 1 ? 'es' : ''} con efectivo` : 'nadie trae efectivo';

      // por día (día de operación)
      const porDia = Object.fromEntries(x.dias.map((d) => [d, { e: 0, s: 0 }]));
      x.movs.forEach((m) => { const g = porDia[diaMX(new Date(m.fecha))]; if (!g) return; if (+m.monto > 0) g.e += +m.monto; else g.s -= +m.monto; });
      let sal = +x.inicial; const saldos = x.dias.map((d) => (sal += porDia[d].e - porDia[d].s));
      const et = x.dias.map((d) => new Date(d + 'T12:00:00Z').toLocaleDateString('es-MX', { timeZone: 'UTC', day: 'numeric', month: 'short' }));
      // origen de las entradas
      const orig = {}; pos.forEach((m) => { const t = tipoDin({ ...m, cuenta: 'banco' }).replace(/^\W+\s*/u, ''); orig[t] = (orig[t] || 0) + +m.monto; });
      const origen = Object.entries(orig).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
      // reloj: entradas por hora del día (hora de México)
      const horas = Array(24).fill(0);
      pos.forEach((m) => { horas[+new Date(m.fecha).toLocaleString('en-US', { timeZone: 'America/Mexico_City', hour: 'numeric', hour12: false }) % 24] += +m.monto; });

      echartsLib().then((echarts) => {
        charts.splice(0).forEach((c) => c.dispose());
        const G = echarts.graphic;
        const chart = (key, opt) => { const el = box.querySelector(`[data-c="${key}"]`); const c = echarts.init(el, null, { renderer: 'canvas' });
          c.setOption({ ...EC, animationDuration: 1400, animationEasing: 'cubicOut', ...opt }); charts.push(c); return c; };
        const grad = (a, b) => new G.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: a }, { offset: 1, color: b }]);

        chart('saldo', { grid: { left: 52, right: 16, top: 16, bottom: 28 }, tooltip: { ...tip, trigger: 'axis', valueFormatter: mx },
          xAxis: { type: 'category', data: et, boundaryGap: false, ...ejeX }, yAxis: { type: 'value', ...ejeY },
          series: [{ type: 'line', name: 'Saldo', data: saldos, smooth: .35, symbol: 'none', lineStyle: { width: 2.5, color: new G.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: C.violeta }, { offset: .6, color: C.magenta }, { offset: 1, color: C.cian }]), shadowBlur: 18, shadowColor: 'rgba(143,107,255,.7)' },
            areaStyle: { color: grad('rgba(143,107,255,.45)', 'rgba(143,107,255,0)') },
            markPoint: { symbol: 'circle', symbolSize: 9, itemStyle: { color: C.cian, shadowBlur: 14, shadowColor: C.cian }, label: { show: false }, data: [{ type: 'max', name: 'Máximo' }] } }] });

        chart('flujo', { grid: { left: 46, right: 10, top: 26, bottom: 26 }, tooltip: { ...tip, trigger: 'axis', valueFormatter: (v) => mx(Math.abs(v)) },
          legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { color: C.gris, fontSize: 11 } },
          xAxis: { type: 'category', data: et, ...ejeX, axisLabel: { ...ejeX.axisLabel, interval: 6 } }, yAxis: { type: 'value', ...ejeY, axisLabel: { ...ejeY.axisLabel, formatter: (v) => kx(Math.abs(v)) } },
          series: [
            { type: 'bar', name: 'Entró', stack: 'f', data: x.dias.map((d) => porDia[d].e), barWidth: '62%', itemStyle: { borderRadius: [5, 5, 0, 0], color: grad(C.ok, 'rgba(69,255,176,.25)') } },
            { type: 'bar', name: 'Salió', stack: 'f', data: x.dias.map((d) => -porDia[d].s), itemStyle: { borderRadius: [0, 0, 5, 5], color: grad('rgba(255,79,115,.25)', C.mal) } }] });

        chart('origen', { tooltip: { ...tip, trigger: 'item', valueFormatter: mx },
          legend: { type: 'scroll', orient: 'vertical', right: 0, top: 'middle', itemWidth: 9, itemHeight: 9, textStyle: { color: C.gris, fontSize: 11, width: 120, overflow: 'truncate' } },
          color: [C.violeta, C.cian, C.magenta, C.ambar, C.ok, '#b9a6ff'],
          series: [{ type: 'pie', radius: ['52%', '78%'], center: ['32%', '52%'], padAngle: 3, itemStyle: { borderRadius: 7 }, label: { show: false },
            emphasis: { scaleSize: 6, label: { show: true, position: 'center', formatter: (p) => `{n|${kx(p.value)}}\n{t|${p.percent.toFixed(0)}%}`, rich: { n: { fontFamily: 'Unbounded', fontSize: 16, color: C.tinta }, t: { color: C.gris, fontSize: 11, padding: [4, 0, 0, 0] } } } },
            data: origen.length ? origen : [{ name: 'Sin entradas', value: 0 }] }] });

        chart('reloj', { tooltip: { ...tip, trigger: 'item', formatter: (p) => `${p.name} h · <b>${mx(p.value)}</b>` },
          angleAxis: { type: 'category', data: horas.map((_, i) => String(i)), startAngle: 90, axisLine: { lineStyle: { color: 'rgba(176,150,255,.2)' } }, axisTick: { show: false }, axisLabel: { color: C.tenue, fontSize: 10, interval: 2 }, splitLine: { show: false } },
          radiusAxis: { show: false }, polar: { radius: ['14%', '82%'] },
          series: [{ type: 'bar', coordinateSystem: 'polar', data: horas.map((v) => +v.toFixed(2)), barWidth: '70%', roundCap: true,
            itemStyle: { color: new G.RadialGradient(.5, .5, .9, [{ offset: 0, color: C.violeta }, { offset: 1, color: C.cian }]), shadowBlur: 10, shadowColor: 'rgba(63,228,255,.45)' } }] });

        chart('vend', { grid: { left: 8, right: 54, top: 6, bottom: 6, containLabel: true }, tooltip: { ...tip, trigger: 'item', valueFormatter: mx },
          xAxis: { type: 'value', show: false }, yAxis: { type: 'category', inverse: true, data: vs.map((v) => v.nombre), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: C.tinta, fontSize: 12 } },
          series: [{ type: 'bar', data: vs.map((v) => +v.en_poder), barWidth: 14, showBackground: true, backgroundStyle: { color: 'rgba(255,255,255,.04)', borderRadius: 8 },
            itemStyle: { borderRadius: 8, color: new G.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: C.ambar }, { offset: 1, color: C.magenta }]) },
            label: { show: true, position: 'right', color: C.tinta, fontFamily: 'Unbounded', fontSize: 11, formatter: (p) => kx(p.value) } }],
          graphic: vs.length ? [] : [{ type: 'text', left: 'center', top: 'middle', style: { text: 'Nadie trae efectivo ahora ✓', fill: C.gris, font: '13px Inter Tight' } }] });
      }).catch(() => { box.querySelectorAll('.bvm-g').forEach((g) => { g.innerHTML = '<div class="bvm-err">No cargaron las gráficas</div>'; }); });
    }
    return { pintar };
  }

  window.BovedaMetricas = { montar };
})();
