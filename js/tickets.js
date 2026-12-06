export function renderQr(target, value, size=180) {
  target.innerHTML = "";
  if (window.QRCode) {
    new QRCode(target, {text:value,width:size,height:size,colorDark:"#111111",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});
  } else {
    target.textContent = value;
    target.className = "ticket-code-fallback";
  }
}
export function ticketMarkup(ticket, order, event) {
  return `<div class="ticket-paper">
    <p class="eyebrow">DJ LATINO · ENTRADA DIGITAL</p>
    <h2>${escapeHtml(event?.name || "Evento DJ LATINO")}</h2>
    <p>${escapeHtml(event?.venue || "")} · ${escapeHtml(event?.city || "")}</p>
    <p><strong>${event?.date ? new Date(event.date).toLocaleString("pt-BR") : "Fecha por confirmar"}</strong></p>
    <hr><p>Nombre: <strong>${escapeHtml(order.customerName)}</strong></p>
    <p>Tipo: <strong>${escapeHtml(ticket.type || "General")}</strong></p>
    <p class="ticket-code">${escapeHtml(ticket.code)}</p>
    <div class="ticket-qr" id="ticketQr"></div>
    <p class="ticket-warning">Presenta este código en el acceso. Cada QR permite una sola entrada.</p>
  </div>`;
}
export function escapeHtml(value="") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
