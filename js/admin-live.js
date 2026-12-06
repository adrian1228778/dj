(async()=>{
const {auth,db,ref,get,set,onValue,runTransaction,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut,sendPasswordResetEmail}=await window.AresReady;
const money = value => new Intl.NumberFormat("pt-BR", { style:"currency", currency:"BRL" }).format(Number(value || 0));
const dateTime = value => value ? new Date(value).toLocaleString("pt-BR", { dateStyle:"short", timeStyle:"short" }) : "A definir";


let events=[],orders=[],settings={artist:'DJ LATINO',pixKey:'',pixName:'',whatsapp:'',pixInstructions:'Realiza el Pix y conserva tu comprobante.'};
const getEvents=()=>events,getOrders=()=>orders,getSettings=()=>settings;
const arr=s=>Object.values(s.val()||{}).map(o=>({...o,tickets:Object.values(o.tickets||{})}));
function watchPublic(fn){return [onValue(ref(db,'events'),s=>{events=arr(s);fn();},console.error),onValue(ref(db,'settings'),s=>{settings={...settings,...s.val()};fn();},console.error)];}
function watchOrders(admin,fn){return onValue(ref(db,admin?'orders':`orders/${auth.currentUser.uid}`),s=>{orders=admin?Object.values(s.val()||{}).flatMap(x=>Object.values(x)).map(o=>({...o,tickets:Object.values(o.tickets||{})})):arr(s);orders.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));fn();},console.error);}
function makeId(){return Array.from(crypto.getRandomValues(new Uint32Array(2)),x=>String(x%1000000).padStart(6,'0')).join('');}
const saveSettings=s=>set(ref(db,'settings'),s);
const saveEvent=e=>set(ref(db,'events/'+e.id),e);
const deleteEvent=id=>set(ref(db,'events/'+id),null);
async function createRemote(o){o.uid=auth.currentUser.uid;const r=await runTransaction(ref(db,`orders/${o.uid}/${o.id}`),v=>v===null?o:undefined);if(!r.committed)throw Error('Código ocupado; intenta nuevamente.');}
async function changeOrder(o,fn){const path=ref(db,`orders/${o.uid}/${o.id}`);await get(path);const r=await runTransaction(path,v=>v?fn(v):undefined);if(!r.committed)throw Error('El pedido cambió o ya fue procesado.');return r.snapshot.val();}

async function encodeReceipt(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('Selecciona JPG, PNG o WebP de hasta 10 MB.');const img=await createImageBitmap(file);const c=document.createElement('canvas');const scale=Math.min(1,1400/Math.max(img.width,img.height));c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);img.close();const data=c.toDataURL('image/jpeg',.75);if(data.length>900000)throw Error('Imagen demasiado grande; recórtala.');return data;}

function renderQr(target, value, size=180) {
  target.innerHTML = "";
  if (window.QRCode) {
    new QRCode(target, {text:value,width:size,height:size,colorDark:"#111111",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M});
  } else {
    target.textContent = value;
    target.className = "ticket-code-fallback";
  }
}
function ticketMarkup(ticket, order, event) {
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
function escapeHtml(value="") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}





const $=s=>document.querySelector(s);
const loginView=$("#loginView"),adminApp=$("#adminApp");
let currentView="dashboard";
function login(){loginView.classList.add("hidden");adminApp.classList.remove("hidden");renderAll();}
function showLogin(){adminApp.classList.add("hidden");loginView.classList.remove("hidden");}
let stop=[];onAuthStateChanged(auth,async u=>{stop.forEach(f=>f());stop=[];showLogin();if(!u)return;try{if((await get(ref(db,'admins/'+u.uid))).val()!==true){await signOut(auth);alert('Sin permiso administrativo.');return;}stop=[...watchPublic(renderAll),watchOrders(true,renderAll)];login();}catch(e){alert(e.message);}});
$('#loginForm').onsubmit=async e=>{e.preventDefault();try{await signInWithEmailAndPassword(auth,$('#loginUser').value,$('#loginPass').value);}catch(err){alert(err.message);}};
$('#logoutBtn').onclick=()=>signOut(auth);

function go(view){currentView=view;document.querySelectorAll(".admin-view").forEach(v=>v.classList.add("hidden"));$(`#view-${view}`).classList.remove("hidden");document.querySelectorAll(".side-link[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view));$("#pageTitle").textContent=({dashboard:"Dashboard",events:"Eventos",orders:"Pedidos y pagos",tickets:"Entradas / QR",notifications:"Notificaciones",settings:"Configuración"})[view];renderAll();}
document.querySelectorAll(".side-link[data-view]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.view)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.go)));

function renderDashboard(){
 const orders=getOrders(),paid=orders.filter(o=>o.status==="paid"),tickets=paid.reduce((n,o)=>n+o.tickets.length,0),revenue=paid.reduce((n,o)=>n+o.total,0);
 $("#statOrders").textContent=orders.length;$("#statPaid").textContent=paid.length;$("#statRevenue").textContent=money(revenue);$("#statTickets").textContent=tickets;
 $("#recentOrders").innerHTML=orders.length?tableOrders(orders.slice(0,5),false):'<div class="empty-state">Todavía no hay pedidos.</div>';
}
function tableOrders(orders,actions=true){
 return `<table><thead><tr><th>Pedido</th><th>Cliente</th><th>Evento</th><th>Total</th><th>Estado</th>${actions?"<th>Acciones</th>":""}</tr></thead><tbody>${orders.map(o=>{const ev=getEvents().find(e=>e.id===o.eventId);return `<tr><td>${escapeHtml(o.id)}</td><td>${escapeHtml(o.customerName)}<br><small>${escapeHtml(o.email)}</small></td><td>${escapeHtml(ev?.name||"Evento eliminado")}</td><td>${money(o.total)}</td><td><span class="status ${o.status}">${statusName(o.status)}</span></td>${actions?`<td><div class="table-actions"><button class="mini-btn" data-detail="${o.id}">Ver</button>${o.status==="review"?`<button class="mini-btn approve" data-approve="${o.id}">Aprobar</button><button class="mini-btn reject" data-reject="${o.id}">Rechazar</button>`:""}</div></td>`:""}</tr>`;}).join("")}</tbody></table>`;
}
function statusName(s){return ({pending:"Sin comprobante",review:"Comprobante recibido",paid:"Aprobado",rejected:"Rechazado",used:"Utilizada"})[s]||s;}
function renderOrders(){
 const filter=$("#orderFilter").value;let orders=getOrders();if(filter!=="all")orders=orders.filter(o=>o.status===filter);
 $("#ordersTable").innerHTML=orders.length?tableOrders(orders,true):'<div class="empty-state">No hay pedidos en esta categoría.</div>';
}
$("#orderFilter").addEventListener("change",renderOrders);
function renderEvents(){
 const events=getEvents();
 $("#adminEventList").innerHTML=events.length?events.map(e=>`<div class="admin-event-row"><div>${AresMedia.valid(e.photo)?`<img class="media-thumb" src="${e.photo}" alt="Foto del evento">`:""}<h3>${escapeHtml(e.name)}</h3><p>${dateTime(e.date)} · ${escapeHtml(e.venue)} · ${money(e.price)} · Cupo ${e.capacity}</p></div><div class="row-actions"><label class="mini-btn">Cambiar foto<input type="file" accept="image/jpeg,image/png,image/webp" data-photo-event="${e.id}"></label><button class="mini-btn" data-remove-photo="${e.id}">Quitar foto</button><button class="mini-btn" data-toggle-event="${e.id}">${e.active===false?"Reactivar":"Desactivar"}</button><button class="mini-btn reject" data-delete-event="${e.id}">Eliminar</button></div></div>`).join(""):'<div class="empty-state">No hay eventos creados.</div>';
}
const expandedCustomers=new Set();
function renderTickets(){
 const groups=new Map();
 for(const o of getOrders().filter(o=>o.status==='paid').sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)))){
  const key=JSON.stringify([o.uid||o.email,o.id]); const event=getEvents().find(e=>e.id===o.eventId)?.name||"Evento eliminado"; const query=$("#ticketSearch").value.trim().toLowerCase(); if(query&&! [o.customerName,o.email,o.id,event,dateTime(o.createdAt),...o.tickets.map(t=>t.code)].join(" ").toLowerCase().includes(query))continue; if(!groups.has(key))groups.set(key,{name:o.customerName,email:o.email,order:o.id,date:o.createdAt,event,items:[]});
  for(const t of o.tickets)groups.get(key).items.push({o,t});
 }
 const list=$('#ticketList');
 list.innerHTML=groups.size?[...groups].map(([key,g])=>{const used=g.items.filter(x=>x.t.used).length;return `<details class="customer-group" data-customer="${escapeHtml(key)}" ${expandedCustomers.has(key)?'open':''}><summary><div><strong>${escapeHtml(g.name)}</strong><small>${escapeHtml(g.email)}</small><small>Compra: ${escapeHtml(dateTime(g.date))} · Pedido ${escapeHtml(g.order)}</small><small>${escapeHtml(g.event)}</small></div><span>${used} / ${g.items.length} confirmadas</span></summary><div class="customer-tickets">${g.items.map(({o,t})=>`<article class="entry-card"><div><strong>Boleto ${escapeHtml(t.code)}</strong><small>${escapeHtml(getEvents().find(e=>e.id===o.eventId)?.name||'Evento eliminado')} · Pedido ${escapeHtml(o.id)}</small><span class="status ${t.used?'used':'paid'}">${t.used?'Entrada confirmada':'Pendiente de entrada'}</span>${t.usedAt?`<small>${dateTime(t.usedAt)}</small>`:''}</div><div class="entry-qr" data-qr="${escapeHtml(t.code)}"></div><button type="button" class="mini-btn approve" data-entry="${escapeHtml(t.code)}" ${t.used?'disabled':''}>${t.used?'Confirmada':'Confirmar entrada'}</button></article>`).join('')}</div></details>`;}).join(''):'<div class="empty-state">Todavía no se han emitido entradas.</div>';
 for(const d of list.querySelectorAll('details')){const draw=()=>{if(d.open){expandedCustomers.add(d.dataset.customer);for(const q of d.querySelectorAll('[data-qr]'))if(!q.childNodes.length)renderQr(q,q.dataset.qr,90);}else expandedCustomers.delete(d.dataset.customer);};if(d.open)draw();d.addEventListener('toggle',draw);}
}
$('#ticketSearch').addEventListener('input',renderTickets);
$('#ticketList').addEventListener('click',e=>{const b=e.target.closest('[data-entry]');if(!b||b.disabled)return;if(!confirm('¿Confirmar el acceso de este boleto?'))return;$('#ticketCodeInput').value=b.dataset.entry;$('#validateForm').requestSubmit();});
function renderSettings(){
 const s=getSettings(),f=$("#settingsForm");for(const [k,v] of Object.entries(s)){if(f.elements[k])f.elements[k].value=v;}
}
function renderAll(){if(currentView==="dashboard")renderDashboard();if(currentView==="events")renderEvents();if(currentView==="orders")renderOrders();if(currentView==="tickets")renderTickets();if(currentView==="settings")renderSettings();if(currentView==="notifications")renderNotifications();}

$("#eventForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget;const d=new FormData(form);try{const photo=form.elements.photo.files[0]?await AresMedia.encode(form.elements.photo.files[0]):null;await saveEvent({photo,id:makeId("EVT"),name:d.get("name"),date:d.get("date"),venue:d.get("venue"),city:d.get("city"),price:Number(d.get("price")),capacity:Number(d.get("capacity")),description:d.get("description"),active:true});form.reset();alert("Evento publicado.");}catch(err){alert(err.message);}});
$("#adminEventList").addEventListener("click",e=>{
 const toggle=e.target.closest("[data-toggle-event]"),del=e.target.closest("[data-delete-event]");let events=getEvents();
 const rm=e.target.closest("[data-remove-photo]");if(rm){const ev=events.find(x=>x.id===rm.dataset.removePhoto);if(ev)saveEvent({...ev,photo:null}).catch(err=>alert(err.message));}
 if(toggle){events=events.map(x=>x.id===toggle.dataset.toggleEvent?{...x,active:x.active===false}:x);saveEvent(events.find(x=>x.id===toggle.dataset.toggleEvent)).catch(e=>alert(e.message));}
 if(del&&confirm("¿Eliminar este evento? Los pedidos existentes conservarán su referencia.")){deleteEvent(del.dataset.deleteEvent).catch(e=>alert(e.message));}
});
$("#adminEventList").addEventListener("change",async e=>{const input=e.target.closest("[data-photo-event]");if(!input?.files[0])return;try{const photo=await AresMedia.encode(input.files[0]);const ev=getEvents().find(x=>x.id===input.dataset.photoEvent);if(ev)await saveEvent({...ev,photo});}catch(err){alert(err.message);}});
$("#ordersTable").addEventListener("click",e=>handleOrderAction(e));
$("#recentOrders").addEventListener("click",e=>handleOrderAction(e));
function handleOrderAction(e){
 const approve=e.target.closest("[data-approve]"),reject=e.target.closest("[data-reject]"),detail=e.target.closest("[data-detail]");
 if(approve)approveOrder(approve.dataset.approve);
 if(reject)updateOrder(reject.dataset.reject,o=>({...o,status:"rejected"}));
 if(detail)showOrderDetail(detail.dataset.detail);
}
async function updateOrder(id,fn){const o=getOrders().find(x=>x.id===id);try{await changeOrder(o,v=>v.status==='review'?fn(v):undefined);}catch(e){alert(e.message);}}
async function approveOrder(id){const o=getOrders().find(x=>x.id===id);if(!o||!confirm('¿Confirmaste el ingreso del Pix en tu banco?'))return;const event=getEvents().find(e=>e.id===o.eventId);const issued=getOrders().filter(x=>x.eventId===o.eventId&&x.status==='paid').reduce((n,x)=>n+x.quantity,0);if(!event||issued+o.quantity>event.capacity){alert('Sin cupos disponibles.');return;}try{await changeOrder(o,v=>v.status==='review'?{...v,status:'paid',notification:{sentAt:new Date().toISOString(),attempts:1},paidAt:new Date().toISOString(),tickets:Array.from({length:v.quantity},(_,i)=>({code:v.id+String(i+1),number:i+1,type:'General',used:false}))}:undefined);alert('Entradas emitidas. Notificación registrada.');}catch(e){alert(e.message);}}
function showOrderDetail(id){
 const o=getOrders().find(x=>x.id===id);if(!o)return;const ev=getEvents().find(x=>x.id===o.eventId);
 $("#orderDetail").innerHTML=`<p class="eyebrow">DETALLE DEL PEDIDO</p><h2>${escapeHtml(o.id)}</h2><div class="detail-grid"><div><small>Cliente</small><strong>${escapeHtml(o.customerName)}</strong></div><div><small>Correo</small><strong>${escapeHtml(o.email)}</strong></div><div><small>WhatsApp</small><strong>${escapeHtml(o.phone)}</strong></div><div><small>Evento</small><strong>${escapeHtml(ev?.name||"")}</strong></div><div><small>Total</small><strong>${money(o.total)}</strong></div><div><small>Estado</small><strong>${statusName(o.status)}</strong></div></div><p class="muted">Creado: ${dateTime(o.createdAt)}</p>${o.receiptData?`<div class="receipt-admin"><strong>Comprobante recibido</strong><p>${escapeHtml(o.receiptName||"Archivo adjunto")} · ${dateTime(o.receiptAt)}</p><img style="max-width:100%;max-height:600px" alt="Comprobante" src="${escapeHtml(o.receiptData)}"></div>`:"<p class='muted'>El cliente todavía no envió el comprobante.</p>"}${o.tickets?.length?`<h3>Entradas emitidas</h3>${o.tickets.map(t=>`<p><strong>${escapeHtml(t.code)}</strong> · ${t.used?"Utilizada":"Válida"}</p>`).join("")}`:"<p class='muted'>Todavía no hay entradas emitidas.</p>"}`;
 $("#orderDialog").showModal();
}
$("#validateForm").addEventListener("submit",async e=>{
 e.preventDefault();const code=$("#ticketCodeInput").value.trim();const orders=getOrders();let found=null;
 for(const o of orders){const t=o.tickets?.find(x=>x.code.toLowerCase()===code.toLowerCase());if(t){found={o,t};break;}}
 const result=$("#validationResult");
 if(!found){result.className="validation-result bad";result.textContent="Entrada no encontrada. Código inválido.";return;}
 if(found.o.status!=="paid"||found.t.used){result.className="validation-result bad";result.textContent=found.t.used?"Esta entrada ya fue utilizada.":"El pago no está aprobado.";return;}
 try{await changeOrder(found.o,v=>{const tickets=Object.values(v.tickets||{});const t=tickets.find(x=>x.code===code);if(v.status!=="paid"||!t||t.used)return; t.used=true;t.usedAt=new Date().toISOString();return {...v,tickets};});}catch(err){result.className="validation-result bad";result.textContent=err.message;return;}result.className="validation-result good";result.textContent=`ENTRADA VÁLIDA · Acceso registrado para ${found.o.customerName}.`;renderTickets();$("#validateForm").reset();
});
$("#settingsForm").addEventListener("submit",async e=>{e.preventDefault();const d=new FormData(e.currentTarget);await saveSettings({artist:d.get("artist"),whatsapp:d.get("whatsapp"),pixKey:d.get("pixKey"),pixName:d.get("pixName"),pixInstructions:d.get("pixInstructions")});alert("Configuración guardada.");});

let scanner;$('#scanBtn').onclick=async()=>{try{if(scanner){await scanner.stop();scanner=null;return;}scanner=new Html5Qrcode('scanner');await scanner.start({facingMode:'environment'},{fps:10,qrbox:220},async code=>{if(!/^\d+$/.test(code))return;const current=scanner;scanner=null;await current.stop();$('#ticketCodeInput').value=code;$('#validateForm').requestSubmit();});}catch(e){scanner=null;alert('No se pudo abrir la cámara: '+e);}};


function ticketLink(o){const u=new URL('../index.html',location.href);u.searchParams.set('pedido',o.id);u.hash='consultar';return u.href;}
function renderNotifications(){const list=$('#notificationList');const rows=getOrders().filter(o=>o.status==='paid'&&o.notification);list.innerHTML=rows.length?rows.map(o=>`<div class="admin-event-row"><div><h3>${escapeHtml(o.customerName)}</h3><p>${escapeHtml(o.email)} · Pedido ${escapeHtml(o.id)} · ${o.quantity} entradas</p><p>Notificación · ${dateTime(o.notification.sentAt)} · ${o.notification.attempts} aviso(s)</p></div><div class="row-actions"><button class="mini-btn" data-mail="${escapeHtml(o.id)}">Ver notificación</button><button class="mini-btn" data-resend="${escapeHtml(o.id)}">Actualizar aviso</button></div></div>`).join(''):'<div class="empty-state">No hay notificaciones todavía. Aprueba un pago para generar una.</div>';}
$('#notificationList').addEventListener('click',async e=>{const b=e.target.closest('[data-mail],[data-resend]');if(!b)return;const o=getOrders().find(x=>x.id===(b.dataset.mail||b.dataset.resend));if(!o)return;if(b.dataset.resend){try{await changeOrder(o,v=>v.status==='paid'?{...v,notification:{sentAt:new Date().toISOString(),attempts:(v.notification?.attempts||0)+1}}:undefined);}catch(err){alert(err.message);}return;}const d=$('#mailPreview');d.querySelector('.mail-body').innerHTML=`<p class="eyebrow">DJ LATINO · NOTIFICACIÓN</p><p>Para: ${escapeHtml(o.email)}</p><h2>¡Pago aprobado!</h2><p>Hola, ${escapeHtml(o.customerName)}. Tus ${o.quantity} entradas para ${escapeHtml(getEvents().find(x=>x.id===o.eventId)?.name||'DJ LATINO')} están disponibles.</p><p>Pedido: ${escapeHtml(o.id)}</p><a class="mini-btn approve" href="${escapeHtml(ticketLink(o))}" target="_blank" rel="noopener">Ver mis entradas</a><p>Developed by ARES SYSTEM</p>`;d.showModal();});

})().catch(e=>alert(e.message));
