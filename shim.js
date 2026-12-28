/* Nidito independiente: reemplaza los servicios de Claude por Firebase (Realtime Database + inicio con Google). */
(function(){
const CFG=window.NIDITO_FIREBASE;let listo=null;
function cargar(src){return new Promise((ok,mal)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=mal;document.head.appendChild(s)})}
function pantallaLogin(){const d=document.createElement('div');d.id='nidLogin';d.style.cssText='position:fixed;inset:0;z-index:99999;background:radial-gradient(circle at 50% 35%,#fffaf2,#f3dfc6);color:#4a3426;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font-family:Nunito,system-ui,sans-serif;font-weight:700;text-align:center;padding:24px';
  d.innerHTML='<div style="font:600 44px Fredoka,Nunito,sans-serif;color:#8c4a5c">🏡 Nidito</div><div id="nidMsg" style="font-size:18px;max-width:320px">Entra con tu cuenta de Google para ver su casita.</div><button id="nidBtn" style="font:inherit;font-size:18px;padding:12px 22px;border:2px solid #c9506c;border-radius:16px;background:linear-gradient(#f08aa0,#e0607e);color:#fff;box-shadow:0 3px 0 #b8445f">Entrar con Google</button>';document.body.appendChild(d);return d}
function iniciar(){if(listo)return listo;listo=(async()=>{
  const V='10.12.2';await cargar(`https://www.gstatic.com/firebasejs/${V}/firebase-app-compat.js`);await cargar(`https://www.gstatic.com/firebasejs/${V}/firebase-auth-compat.js`);await cargar(`https://www.gstatic.com/firebasejs/${V}/firebase-database-compat.js`);
  firebase.initializeApp(CFG);const auth=firebase.auth();const user=await new Promise(res=>{const un=auth.onAuthStateChanged(u=>{if(u){un();res(u)}})
    ;setTimeout(()=>{if(!auth.currentUser){const d=pantallaLogin();document.getElementById('nidBtn').onclick=()=>{const p=new firebase.auth.GoogleAuthProvider();auth.signInWithPopup(p).catch(()=>auth.signInWithRedirect(p))};auth.onAuthStateChanged(u=>{if(u)d.remove()})}},1200)});
  const R=firebase.database();
  try{await R.ref('n/_prueba').once('value')}catch(e){const d=document.getElementById('nidLogin')||pantallaLogin();document.getElementById('nidMsg').textContent='Esta cuenta no tiene permiso para entrar a esta casita. Entra con la cuenta de Google que Esteban registró.';document.getElementById('nidBtn').textContent='Usar otra cuenta';document.getElementById('nidBtn').onclick=()=>auth.signOut().then(()=>location.reload());throw e}
  window.nidEmail=user.email||'';const uid=user.uid,P=p=>'n/'+p.replace(/[.#$\[\]]/g,'_');
  const db={doc:p=>({set:v=>R.ref(P(p)).set({j:JSON.stringify(v)}),delete:()=>R.ref(P(p)).remove(),
      onSnapshot:(cb,err)=>{const r=R.ref(P(p)),h=s=>{const v=s.val();cb({exists:!!v,data:()=>v?JSON.parse(v.j):undefined})};r.on('value',h,err);return()=>r.off('value',h)}}),
    collection:n=>({onSnapshot:(cb,err)=>{const r=R.ref(P(n)),h=s=>{const docs=[];s.forEach(c=>{const v=c.val();if(v&&v.j)docs.push({id:c.key,data:()=>JSON.parse(v.j)})});cb({docs,metadata:{fromCache:false}})};r.on('value',h,err);return()=>r.off('value',h)}})};
  const me=R.ref('p/'+uid);me.onDisconnect().remove();let ult=0,pend=null,tm=0;
  const room={presence:obj=>{pend=obj;const n=Date.now();if(n-ult>=100){ult=n;me.set({j:JSON.stringify(obj),t:firebase.database.ServerValue.TIMESTAMP})}else if(!tm)tm=setTimeout(()=>{tm=0;ult=Date.now();me.set({j:JSON.stringify(pend),t:firebase.database.ServerValue.TIMESTAMP})},100);return Promise.resolve()},
    onPeers:(cb)=>{R.ref('p').on('value',s=>{const peers=[];s.forEach(c=>{const v=c.val();if(v&&v.j)peers.push({peer:c.key,isMe:c.key===uid,kind:'viewer',presence:JSON.parse(v.j)})});cb({peers})})}};
  const assets={upload:async blob=>{const url=await new Promise(ok=>{const fr=new FileReader();fr.onload=()=>ok(fr.result);fr.readAsDataURL(blob)});const ref=R.ref('fotos').push();await ref.set(url);return{id:ref.key,url,sizeBytes:blob.size,contentType:blob.type}},list:async()=>({assets:[],usage:{}}),delete:async id=>R.ref('fotos/'+id).remove()};
  window.nidFoto=(id,img)=>{R.ref('fotos/'+id).once('value').then(s=>{const v=s.val();if(typeof v==='string'&&v.startsWith('data:image/'))img.src=v})};
  return{db,room,assets}})();return listo}
window.claude={use:async n=>{try{const s=await iniciar();return s[n]||null}catch(e){return null}}};
async function revisaVersion(){try{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});const j=await r.json();if(j&&j.v&&window.NIDITO_V&&j.v!==window.NIDITO_V)location.replace(location.pathname+'?v='+j.v)}catch(e){}}
revisaVersion();document.addEventListener('visibilitychange',()=>{if(!document.hidden)revisaVersion()});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
