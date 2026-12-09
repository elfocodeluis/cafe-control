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
    <h1>🔒 Sistema bloqueado</h1>
    <p>Traes <b>${money0(b.efectivo)}</b> en efectivo y el tope es <b>${money0(b.tope)}</b>.</p>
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
      <button type="button" class="btn btn-block" id="bloq-rev">Ya me aprobaron · revisar</button>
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
