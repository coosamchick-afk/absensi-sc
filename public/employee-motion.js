// 01G: presentation only. Animations never control network or report success.
let scLoginBusy=false,scToastTimer=null;
const scMotionRuns=new WeakMap();
function scMotionReduced(){return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;}
function scAnimateView(viewId,previousView,previousPage){
 if(viewId===previousView&&(viewId!=='appView'||previousPage===scPage))return;
 const el=document.getElementById(viewId);if(!el||scMotionReduced())return;
 const old=scMotionRuns.get(el);if(old)old.cancel();
 if(typeof el.animate==='function'){
  const nav=['home','schedule','attendance','prayer','menu','history'];
  const horizontal=viewId==='appView'&&previousView==='appView';
  const offset=horizontal?(nav.indexOf(scPage)>=nav.indexOf(previousPage)?9:-9):0;
  const run=el.animate([{opacity:.62,transform:'translate3d('+offset+'px,'+(horizontal?0:7)+'px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],{duration:210,easing:'cubic-bezier(.2,.75,.25,1)'});
  scMotionRuns.set(el,run);
 }else{el.classList.remove('sc-motion-enter');void el.offsetWidth;el.classList.add('sc-motion-enter');}
}
function scLoginShow(){
 const overlay=document.getElementById('scLoginLoader'),form=document.getElementById('loginForm');
 if(!overlay||!form)return;
 document.getElementById('scLoginLoadingTitle').textContent='Memverifikasi akun';
 overlay.classList.remove('hidden');overlay.setAttribute('aria-hidden','false');form.setAttribute('aria-busy','true');
 if(form.contains(document.activeElement))document.activeElement.blur();
}
function scLoginPrepare(){
 const title=document.getElementById('scLoginLoadingTitle');if(title)title.textContent='Menyiapkan dashboard';
}
function scLoginHide(){
 const overlay=document.getElementById('scLoginLoader'),form=document.getElementById('loginForm');
 if(overlay){overlay.classList.add('hidden');overlay.setAttribute('aria-hidden','true');}
 if(form)form.removeAttribute('aria-busy');
}
function scRenderToast(message,type){
 const d=document.getElementById('toast');if(!d)return;
 if(scToastTimer!==null)clearTimeout(scToastTimer);
 const t=type==='success'?'success':type==='error'?'error':'info';
 d.className='fixed top-4 right-4 left-4 max-w-md mx-auto z-[60] rounded-2xl text-white text-xs font-extrabold sc-toast sc-toast-'+t+' '+(t==='success'?'bg-emerald-600':t==='error'?'bg-rose-600':'bg-slate-800');
 const icon=document.createElement('span');icon.className='sc-toast-marker';icon.textContent=t==='success'?'✓':t==='error'?'!':'i';icon.setAttribute('aria-hidden','true');
 const messageNode=document.createElement('span');messageNode.className='sc-toast-text';messageNode.textContent=String(message||'');
 d.replaceChildren(icon,messageNode);d.setAttribute('role',t==='error'?'alert':'status');
 d.classList.remove('hidden');scToastTimer=setTimeout(()=>{d.classList.add('hidden');scToastTimer=null;},4000);
}
