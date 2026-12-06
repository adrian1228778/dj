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



let stopOrders, lookupId;
const account=document.createElement('section');account.className='section';account.id='ares-account';account.innerHTML=`<h2>Mi cuenta</h2><form id="accountForm" class="purchase-form"><label>Correo<input type="email" name="email" required></label><label>Contraseña<input type="password" name="password" minlength="6" required></label><button class="btn btn-red" name="action" value="login">Entrar</button><button class="btn btn-outline" name="action" value="register">Crear cuenta</button></form><p id="accountState"></p><button id="exitAccount" class="btn btn-outline" hidden>Cerrar sesión</button>`;document.querySelector('#consultar').before(account);
account.insertAdjacentHTML('beforeend','<div id="demoInbox"></div>');
account.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await (e.submitter.value==='register'?createUserWithEmailAndPassword:signInWithEmailAndPassword)(auth,f.get('email'),f.get('password'));}catch(err){alert(err.message);}};
account.querySelector('form').insertAdjacentHTML('beforeend','<button type="button" id="resetPassword">Recuperar contraseña</button>');account.querySelector('#resetPassword').onclick=async()=>{try{await sendPasswordResetEmail(auth,account.querySelector('[name=email]').value);alert('Revisa tu correo.');}catch(e){alert(e.message);}};
account.querySelector('#exitAccount').onclick=()=>signOut(auth);
onAuthStateChanged(auth,u=>{stopOrders?.();lookupId=new URLSearchParams(location.search).get('pedido');document.querySelector('#lookupResult').textContent='';account.querySelector('form').hidden=!!u;if(!u){orders=[];document.querySelector('#demoInbox').innerHTML='';renderHistory();}account.querySelector('#exitAccount').hidden=!u;account.querySelector('#accountState').textContent=u?u.email:'Crea una cuenta con correo válido y contraseña de al menos 6 caracteres.';if(u)stopOrders=watchOrders(false,()=>{const o=getOrders().find(x=>x.id===lookupId);if(o)renderLookup(o);renderInbox();renderHistory();});});



const eventList=document.querySelector("#eventList");
const checkout=document.querySelector("#checkoutDialog");
const checkoutContent=document.querySelector("#checkoutContent");
const ticketDialog=document.querySelector("#ticketDialog");
const ticketContent=document.querySelector("#ticketContent");
let selectedEvent=null;

function renderEvents(){
  const events=getEvents().filter(e=>e.active!==false);
  eventList.innerHTML=events.length?events.map(e=>`<article class="event-card">
    <div class="event-art">${AresMedia.valid(e.photo)?`<img src="${e.photo}" alt="${escapeHtml(e.name)}">`:`DJ LATINO <span>✦</span>`}</div><div class="event-body">
    <p class="eyebrow">${new Date(e.date).toLocaleDateString("pt-BR",{day:"2-digit",month:"short",year:"numeric"})}</p>
    <h3>${escapeHtml(e.name)}</h3><div class="event-meta">⌖ ${escapeHtml(e.venue)} · ${escapeHtml(e.city)}<br>◷ ${new Date(e.date).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}<br>♫ Salsa · Reguetón · Latin Mix</div>
    <div class="event-bottom"><span class="event-price">${money(e.price)}</span><button class="btn btn-red btn-small" data-buy="${e.id}">Comprar</button></div></div></article>`).join(""):`<div class="empty-state">Próximamente anunciaremos nuevos eventos.</div>`;
}
function openCheckout(eventId){
  if(!auth.currentUser){account.scrollIntoView();alert('Inicia sesión primero.');return;}
  if(!getSettings().pixKey){alert('Pix aún no configurado.');return;}
  selectedEvent=getEvents().find(e=>e.id===eventId); if(!selectedEvent)return;
  const settings=getSettings();
  checkoutContent.innerHTML=`<p class="eyebrow">RESERVA TU LUGAR</p><h2 class="checkout-event-title">${escapeHtml(selectedEvent.name)}</h2>
  <p class="muted">${escapeHtml(selectedEvent.venue)} · ${escapeHtml(selectedEvent.city)}</p>
  <form id="purchaseForm" class="purchase-form">
    <label>Nombre completo<input name="customerName" required maxlength="90"></label>
    <label>Correo de tu cuenta<input name="email" type="email" readonly value="${escapeHtml(auth.currentUser.email)}"></label>
    <label>WhatsApp<input name="phone" required placeholder="(DDD) 99999-9999"></label>
    <label>Cantidad de entradas<select name="quantity"><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>
    <div class="checkout-summary">Valor por entrada: <strong>${money(selectedEvent.price)}</strong><br><span id="totalPrice">Total: ${money(selectedEvent.price)}</span></div>
    <button class="btn btn-red full" type="submit">Continuar con Pix</button>
  </form>
  <p class="ticket-warning">Verifica el beneficiario antes de transferir.</p>`;
  checkout.showModal();
  const form=checkoutContent.querySelector("#purchaseForm");
  form.quantity.addEventListener("change",()=>checkoutContent.querySelector("#totalPrice").textContent=`Total: ${money(selectedEvent.price*Number(form.quantity.value))}`);
  form.addEventListener("submit",e=>{e.preventDefault();createOrder(new FormData(form));});
}
async function createOrder(data){
  if(!getSettings().pixKey){alert("Pix aún no configurado.");return;}
  const quantity=Number(data.get("quantity"));
  const order={id:makeId("PED"),eventId:selectedEvent.id,customerName:data.get("customerName"),email:auth.currentUser.email,phone:data.get("phone"),quantity,total:Number(selectedEvent.price)*quantity,status:"pending",createdAt:new Date().toISOString(),receiptData:null,receiptName:"",receiptAt:null,tickets:[]};
  try{await createRemote(order);}catch(e){alert(e.message);return;}
  const settings=getSettings();
  checkoutContent.innerHTML=`<p class="eyebrow">PEDIDO REGISTRADO</p><h2 class="checkout-event-title">Pago Pix</h2>
    <div class="checkout-summary">Pedido: <strong>${order.id}</strong><br>Evento: ${escapeHtml(selectedEvent.name)}<br>Entradas: ${quantity}<br><strong>Total: ${money(order.total)}</strong></div>
    <div class="pix-box"><strong>PIX · DATOS DEL DESTINATARIO</strong><p class="pix-key">${escapeHtml(settings.pixKey||"El administrador todavía no configuró la clave Pix.")}</p><p>${escapeHtml(settings.pixName||"")}</p><button class="btn btn-outline btn-small" id="copyPix">Copiar clave Pix</button></div>
    <p>${escapeHtml(settings.pixInstructions)}</p><p class="ticket-warning">Tu pedido está guardado en tu cuenta. Ve a “Mis entradas” para enviar el comprobante y seguir el estado; no necesitas anotar el número. La entrada se libera después de verificar el pago.</p>
    <button class="btn btn-red full" id="closeCheckout">Entendido</button>`;
  checkoutContent.querySelector("#copyPix").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(settings.pixKey);checkoutContent.querySelector("#copyPix").textContent="Copiado";}catch{alert("No fue posible copiar automáticamente.");}});
  checkoutContent.querySelector("#closeCheckout").addEventListener("click",()=>{checkout.close();lookupId=order.id;renderLookup(getOrders().find(o=>o.id===order.id)||order);document.querySelector("#consultar").scrollIntoView();});
}
function showTicket(order,ticket){
  const event=getEvents().find(e=>e.id===order.eventId);
  ticketContent.innerHTML=ticketMarkup(ticket,order,event);
  ticketDialog.showModal();
  renderQr(ticketContent.querySelector("#ticketQr"),ticket.code,180);
}
function statusLabel(status){return ({pending:"Esperando comprobante",review:"Comprobante recibido · En revisión",paid:"Pago aprobado · Entrada liberada",rejected:"Pago rechazado"})[status]||status;}
function renderLookup(order){
  const result=document.querySelector("#lookupResult");
  const event=getEvents().find(e=>e.id===order.eventId);
  const tickets=order.tickets||[];
  result.innerHTML=`<div class="lookup-result"><div class="lookup-result-top"><div><small>Pedido</small><strong>${escapeHtml(order.id)}</strong></div><span class="status ${order.status}">${statusLabel(order.status)}</span></div>
    <p><strong>${escapeHtml(event?.name||"Evento")}</strong> · ${escapeHtml(order.customerName)}</p>
    <p>Compra: ${dateTime(order.createdAt)}</p><p>Total: <strong>${money(order.total)}</strong> · Entradas: ${order.quantity}</p>
    ${order.receiptName?`<p class="receipt-confirm">Comprobante enviado: ${escapeHtml(order.receiptName)}</p>`:""}
    ${order.status==="pending"||order.status==="rejected"?`<form id="receiptForm" class="receipt-form"><label>Enviar comprobante de pago (imagen JPG, PNG o WebP)<input name="receipt" type="file" accept="image/jpeg,image/png,image/webp" required></label><button class="btn btn-red" type="submit">Enviar comprobante</button><small>Máximo 10 MB antes de comprimir. No envíes claves bancarias ni datos de acceso.</small></form>`:""}
    ${order.status==="paid"?`<h3>Tu entrada está confirmada</h3><div class="issued-tickets">${tickets.map(t=>`<button class="mini-btn" data-ticket="${escapeHtml(t.code)}">${t.used?"Utilizado · ":"Ver boleto "}${escapeHtml(t.code)}</button>`).join("")}</div>`:""}
    ${order.status==="rejected"?`<p>El comprobante no fue aprobado. Contacta al organizador para recibir instrucciones.</p>`:""}</div>`;
  const form=result.querySelector("#receiptForm");
  if(form)form.addEventListener("submit",async e=>{
    e.preventDefault();const file=form.elements.receipt.files[0];if(!file)return;
    try{const dataUrl=await encodeReceipt(file);await changeOrder(order,v=>['pending','rejected'].includes(v.status)?{...v,receiptData:dataUrl,receiptName:file.name,receiptAt:new Date().toISOString(),status:'review'}:undefined);}catch(err){alert(err.message);}

  });
  result.querySelectorAll("[data-ticket]").forEach(btn=>btn.addEventListener("click",()=>{const fresh=getOrders().find(o=>o.id===order.id);const ticket=fresh?.tickets?.find(t=>t.code===btn.dataset.ticket);if(ticket)showTicket(fresh,ticket);}));
}
document.querySelector("#lookupForm").addEventListener("submit",e=>{
  e.preventDefault();const d=new FormData(e.currentTarget);const id=String(d.get("orderId")).trim();const email=String(d.get("email")).trim().toLowerCase();
  const order=getOrders().find(o=>o.id.toLowerCase()===id.toLowerCase()&&o.email.toLowerCase()===email);
  const result=document.querySelector("#lookupResult");if(!order){result.innerHTML='<p class="lookup-error">No encontramos un pedido con ese número y correo. Revisa los datos e inténtalo otra vez.</p>';return;}lookupId=order.id;renderLookup(order);
});
eventList.addEventListener("click",e=>{const btn=e.target.closest("[data-buy]");if(btn)openCheckout(btn.dataset.buy);});
document.querySelector("#menuToggle").addEventListener("click",()=>document.querySelector("#mainNav").classList.toggle("open"));
document.querySelectorAll("#mainNav a").forEach(a=>a.addEventListener("click",()=>document.querySelector("#mainNav").classList.remove("open")));
document.querySelector("#year").textContent=new Date().getFullYear();
watchPublic(()=>{const settings=getSettings();
const wa=document.querySelector("#whatsappLink");wa.dataset.originalHref=settings.whatsapp?`https://wa.me/${settings.whatsapp.replace(/\D/g,"")}`:'';if(window.AresSocial){try{AresSocial.apply(document,window.AresContent?.design||{});}catch{}}
renderEvents();renderHistory();
});


function renderHistory(){const box=document.querySelector('#myOrders');box.innerHTML=!auth.currentUser?'<p>Inicia sesión o crea una cuenta para consultar tus entradas.</p>':!orders.length?'<p>Todavía no tienes compras.</p>':orders.map(o=>`<article class="lookup-result"><strong>${escapeHtml(getEvents().find(e=>e.id===o.eventId)?.name||'Evento')}</strong><p>Pedido ${escapeHtml(o.id)} · ${dateTime(o.createdAt)}</p><p>${o.quantity} entradas · ${money(o.total)} · ${statusLabel(o.status)}</p>${o.status==='paid'?o.tickets.map(t=>`<p>Boleto <strong>${escapeHtml(t.code)}</strong> · ${t.used?'Utilizado':'Disponible'}</p>`).join(''):''}<button class="btn btn-outline" data-history="${escapeHtml(o.id)}">Ver pedido / entradas</button></article>`).join('');box.querySelectorAll('[data-history]').forEach(b=>b.onclick=()=>{lookupId=b.dataset.history;renderLookup(orders.find(o=>o.id===lookupId));document.querySelector('#lookupResult').scrollIntoView({block:'nearest'});});}
function renderInbox(){const box=document.querySelector('#demoInbox');const rows=getOrders().filter(o=>o.status==='paid'&&o.notification);box.innerHTML=rows.length?'<h3>Notificaciones</h3>'+rows.map(o=>`<div class="lookup-result"><strong>¡Pago aprobado!</strong><p>${escapeHtml(getEvents().find(e=>e.id===o.eventId)?.name||'Evento')} · ${o.quantity} entradas</p><button class="btn btn-red" data-open-order="${escapeHtml(o.id)}">Ver mis entradas</button></div>`).join(''):'';box.querySelectorAll('[data-open-order]').forEach(b=>b.onclick=()=>{lookupId=b.dataset.openOrder;const o=getOrders().find(x=>x.id===lookupId);if(o){renderLookup(o);document.querySelector('#consultar').scrollIntoView();}});}

})().catch(e=>alert(e.message));
