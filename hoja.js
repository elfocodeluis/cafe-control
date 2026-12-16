/* Hoja flotante (bottom sheet) para el celular: sube desde abajo, se cierra deslizándola hacia abajo,
   tocando afuera, con Esc o con el botón «atrás» del celular. En la computadora sale centrada.
   Patrón de Vaul / hojas de iOS, hecho a mano (sin librerías).
   Uso: el HTML trae <div class="hoja" hidden><div class="hoja-panel"><div class="hoja-asa"></div>…</div></div>
        Hoja.abrir(el, { alCerrar })  ·  Hoja.cerrar(el)  ·  Hoja.cerrarTodas()
   Las tarjetas de vidrio (backdrop-filter) atrapan a los elementos «fixed»: al abrir, a los ancestros que lo
   hagan se les pone .hoja-sin-capa mientras la hoja está abierta. */
(() => {
  'use strict';
  const abiertas = new Set();
  const reducir = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const atrapa = (el) => {
    const s = getComputedStyle(el);
    return s.transform !== 'none' || s.filter !== 'none' || (s.backdropFilter && s.backdropFilter !== 'none') ||
      (s.webkitBackdropFilter && s.webkitBackdropFilter !== 'none') || /paint|layout|strict|content/.test(s.contain || '') || /transform|filter/.test(s.willChange || '');
  };

  function abrir(el, op = {}) {
    if (!el || abiertas.has(el)) return;
    const est = { op, liberados: [] };
    el._hoja = est;
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      if (atrapa(a)) { a.classList.add('hoja-sin-capa'); est.liberados.push(a); }
    }
    el.hidden = false;
    abiertas.add(el);
    document.documentElement.classList.add('hoja-lock');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('abierta')));
    try { history.pushState({ hoja: true }, ''); est.hist = true; } catch { /* sin historial */ }
    // arrastrar para cerrar (desde el asa o la cabecera)
    const panel = el.querySelector('.hoja-panel');
    let y0 = null, t0 = 0, dy = 0;
    const abajo = (e) => {
      if (!e.target.closest('.hoja-asa, .hoja-cab')) return;
      if (e.target.closest('button, input, select, a')) return;
      y0 = e.clientY; t0 = performance.now(); dy = 0;
      panel.style.transition = 'none';
      panel.setPointerCapture?.(e.pointerId);
    };
    const mueve = (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); panel.style.transform = `translateY(${dy}px)`; };
    const suelta = () => {
      if (y0 == null) return;
      const v = dy / Math.max(1, performance.now() - t0);
      y0 = null; panel.style.transition = ''; panel.style.transform = '';
      if (dy > 110 || v > 0.6) cerrar(el);
    };
    const fuera = (e) => { if (e.target === el) cerrar(el); };
    const tecla = (e) => { if (e.key === 'Escape') cerrar(el); };
    panel.addEventListener('pointerdown', abajo);
    panel.addEventListener('pointermove', mueve);
    panel.addEventListener('pointerup', suelta);
    panel.addEventListener('pointercancel', suelta);
    el.addEventListener('click', fuera);
    document.addEventListener('keydown', tecla);
    est.quitar = () => {
      panel.removeEventListener('pointerdown', abajo); panel.removeEventListener('pointermove', mueve);
      panel.removeEventListener('pointerup', suelta); panel.removeEventListener('pointercancel', suelta);
      el.removeEventListener('click', fuera); document.removeEventListener('keydown', tecla);
    };
    el.querySelectorAll('[data-hoja-cerrar]').forEach((b) => { b.onclick = () => cerrar(el); });
  }

  function cerrar(el, { desdeHistoria = false, inmediato = false } = {}) {
    if (!el || !abiertas.has(el)) return;
    const est = el._hoja || {};
    abiertas.delete(el);
    est.quitar?.();
    el.classList.remove('abierta');
    const fin = () => {
      el.hidden = true;
      est.liberados?.forEach((a) => a.classList.remove('hoja-sin-capa'));
      if (!abiertas.size) document.documentElement.classList.remove('hoja-lock');
    };
    if (inmediato || reducir || !el.isConnected) fin(); else setTimeout(fin, 280);
    if (est.hist && !desdeHistoria && history.state?.hoja) { ignorarPop = true; history.back(); }
    est.op?.alCerrar?.();
  }

  let ignorarPop = false;
  addEventListener('popstate', () => {
    if (ignorarPop) { ignorarPop = false; return; }
    const ult = [...abiertas].pop();
    if (ult) cerrar(ult, { desdeHistoria: true });
  });

  // si la pantalla se cambia con hojas abiertas, se limpian solas
  setInterval(() => { abiertas.forEach((el) => { if (!el.isConnected) cerrar(el, { inmediato: true }); }); }, 1000);

  window.Hoja = {
    abrir, cerrar,
    abierta: (el) => abiertas.has(el),
    cerrarTodas: (op) => [...abiertas].forEach((el) => cerrar(el, op)),
  };
})();
