// New module: isolated from the existing attendance photo workflow.
let scPrayerData=null,scPrayerPos=null,scPrayerStream=null,scPrayerPhoto='',scPrayerName='',scPrayerBusy=false,scPrayerEpoch=0;
let scPrayerAnchor=null,scPrayerRefreshing=false,scPrayerTriedGPS=false,scPrayerGpsAt=0,scPrayerLastRefresh=0,scPrayerOwner='';
const scPrayerKeys=['Subuh','Dzuhur','Ashar','Maghrib','Isya'];
const scIconPaths={home:'<path d="M3 10 12 3l9 7v10h-6v-7H9v7H3z"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18m-13 4h3m3 0h3"/>',camera:'<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',book:'<path d="M12 6c-4-2-7-2-10-1v14c4-1 7 0 10 2 3-2 6-3 10-2V5c-4-1-7-1-10 1zm0 0v15"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',file:'<path d="M5 3h10l4 4v14H5zM15 3v5h4M9 13h6m-6 4h6"/>',wallet:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 10h5v5h-5"/>',settings:'<path d="M5 4v16M12 4v16M19 4v16"/><circle cx="5" cy="9" r="2"/><circle cx="12" cy="16" r="2"/><circle cx="19" cy="8" r="2"/>'};
function scIcon(n){return '<svg class="sc-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(scIconPaths[n]||scIconPaths.file)+'</svg>';}
// Anchor the UI to the server's WIB clock; browser clock never decides report eligibility.
function scPrayerSecs(value){
 const m=String(value||'').match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
 if(!m)return NaN;
 const h=+m[1],min=+m[2],sec=+(m[3]||0);
 return h<=24&&min<60&&sec<60&&(h!==24||(!min&&!sec))?h*3600+min*60+sec:NaN;
}
function scPrayerNow(){return scPrayerAnchor?scPrayerAnchor.seconds+Math.max(0,(performance.now()-scPrayerAnchor.at)/1000):null;}
function scPrayerSetData(r){
 scPrayerData=r;scPrayerAnchor={seconds:scPrayerSecs(r.time),at:performance.now()};scPrayerLastRefresh=performance.now();
 if(!Number.isFinite(scPrayerAnchor.seconds))scPrayerAnchor=null;
 scPrayerRender();
}
function scPrayerHint(){
 const data=scPrayerData,slots=data?.slots||[],active=slots.find(t=>t.state==='TEPAT_WAKTU'),next=slots.find(t=>t.state==='BELUM_WAKTU');
 const target=active||next,now=scPrayerNow();
 if(!target)return slots.length?data.zone:'Izinkan GPS untuk jadwal otomatis';
 const time=active?target.end:target.start;
 let countdown='';
 if(now!==null){const m=Math.max(0,Math.ceil((scPrayerSecs(time)-now)/60));countdown=' · '+(m>=60?Math.floor(m/60)+' jam '+m%60+' menit':m+' menit')+' lagi';}
 return (active?'Berakhir ':'Mulai ')+time+' WIB'+countdown;
}
function scPrayerTick(){
 if(!currentUser||document.hidden||!scPrayerAnchor||scPrayerRefreshing||scPrayerBusy||!document.getElementById('scPrayerModal')?.classList.contains('hidden'))return;
 if(scPrayerNow()>=86400){
  scPrayerData=null;scPrayerAnchor=null;scPrayerRender();scPrayerRefresh(false);return;
 }
 const slots=scPrayerData?.slots||[],now=scPrayerNow();
 let changed=false;
 for(const slot of slots){const start=scPrayerSecs(slot.start),end=scPrayerSecs(slot.end);if(!Number.isFinite(start)||!Number.isFinite(end))continue;
  const state=now<start?'BELUM_WAKTU':now<end?'TEPAT_WAKTU':'TERLAMBAT';
  if(slot.state!==state){slot.state=state;changed=true;}
 }
 if(changed)scPrayerRender();
 else if(slots.length)document.getElementById('scPrayerSubtitle').textContent=scPrayerHint();
}
function scPrayerRender(){
 const root=document.getElementById('scPrayerList');if(!root)return;root.textContent='';
 const data=scPrayerData,slots=data?.slots||[],reports=data?.reports||[];
 const el=document.getElementById('scPrayerHeadline'),sub=document.getElementById('scPrayerSubtitle');
 const active=slots.find(t=>t.state==='TEPAT_WAKTU'),next=slots.find(t=>t.state==='BELUM_WAKTU');
 el.textContent=active?active.name:next?'Berikutnya: '+next.name:slots.length?'Waktu sholat hari ini berakhir':'Jadwal sholat';
 sub.textContent=scPrayerHint();
 document.getElementById('scPrayerSource').textContent=data?.automatic?'Hisab GPS (estimasi)':data?.source?'Sumber: '+data.source:'Jadwal belum dimuat';
 for(const name of scPrayerKeys){
  const slot=slots.find(s=>s.name===name),report=reports.find(s=>s.name===name),b=document.createElement('button');
  b.type='button'; b.disabled=!report&&(!slot||slot.state==='BELUM_WAKTU');
  b.className=report?'is-done':slot?.state==='TEPAT_WAKTU'?'is-active':slot?.state==='TERLAMBAT'?'is-late':'';
  const label=document.createElement('span');label.textContent=name; b.appendChild(label);
  const time=document.createElement('small');time.textContent=slot?slot.start:'—';if(slot){const range=document.createElement('small');range.textContent='s.d. '+slot.end;b.appendChild(time);b.appendChild(range);}else b.appendChild(time);
  const ico=document.createElement('span');ico.innerHTML=scIcon(report?'check':!slot||slot.state==='BELUM_WAKTU'?'lock':'camera');b.appendChild(ico);
  const status=document.createElement('small');status.textContent=report?(report.status==='TERLAMBAT'?'Terlambat':'Tercatat'):slot?.state==='TERLAMBAT'?'Lapor telat':slot?.state==='TEPAT_WAKTU'?'Lapor':'Menunggu';b.appendChild(status);
  b.onclick=()=>{if(report){showToast(name+' tercatat '+report.timestamp+' · '+report.status,'info');return;}scPrayerOpen(name)};root.appendChild(b);
 }
 document.getElementById('scPrayerProgress').style.width=(reports.length/5*100)+'%';
 document.getElementById('scPrayerCount').textContent=reports.length+' dari 5 tercatat';
 if(data?.message&&!slots.length)document.getElementById('scPrayerStatus').textContent=data.message;
 scSyncAsharUI();
}
function scLocate(){return new Promise((resolve,reject)=>{if(!navigator.geolocation){reject(new Error('GPS tidak tersedia'));return}navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy}),()=>reject(new Error('Izin GPS belum tersedia. Aktifkan kembali.')),{enableHighAccuracy:true,timeout:14000,maximumAge:0});});}
async function scPrayerRefresh(askGPS=false,refreshGranted=false){
 if(!currentUser||scPrayerRefreshing||scPrayerBusy)return;
 const status=document.getElementById('scPrayerStatus'),button=document.getElementById('scPrayerGpsButton');
 const owner=String(currentUser.idKaryawan),token=sessionStorage.getItem('sc_prod_marker');
 const valid=()=>currentUser&&String(currentUser.idKaryawan)===owner&&sessionStorage.getItem('sc_prod_marker')===token;
 if(owner+'|'+token!==scPrayerOwner){scPrayerOwner=owner+'|'+token;scPrayerTriedGPS=false;scPrayerPos=null;scPrayerData=null;scPrayerAnchor=null;scPrayerGpsAt=0;}
 scPrayerRefreshing=true;button.disabled=true;
 const loadingCard=document.getElementById('scPrayerCard');
 if(!scPrayerData?.slots?.length){loadingCard?.classList.add('sc-prayer-loading');loadingCard?.setAttribute('aria-busy','true');}
 let gpsWarning='';
 try{
  // Ask once per page/account, or on explicit tap. No background GPS tracking.
  // With granted permission, refresh the position when the app is foregrounded or manually synchronized.
  let granted=false;
  if(navigator.permissions?.query){try{granted=(await navigator.permissions.query({name:'geolocation'})).state==='granted';}catch(ignore){}}
  if(askGPS||!scPrayerTriedGPS||(granted&&(refreshGranted||performance.now()-scPrayerGpsAt>5*60*1000))){
   scPrayerTriedGPS=true;status.textContent='Mencari lokasi GPS…';
   try{const pos=await scLocate();if(!valid())return;scPrayerPos=pos;scPrayerGpsAt=performance.now();}
   catch(e){scPrayerPos=null;gpsWarning=e.message||'GPS belum tersedia';}
  }
  if(!valid())return;
  button.textContent=scPrayerPos?'Perbarui GPS':'Aktifkan GPS';status.textContent='Memuat jadwal sholat…';
  const r=await callGAS(Object.assign({action:'getPrayerDashboard'},scPrayerPos||{}));
  if(!valid())return;
  if(r.status!=='success')throw new Error(r.message||'Jadwal tidak tersedia');
  status.textContent='';scPrayerSetData(r);
  if(gpsWarning)status.textContent=gpsWarning+' · Ketuk Aktifkan GPS untuk mencoba lagi.';
  else if(r.automatic)status.textContent='Estimasi hisab berdasarkan GPS · parameter Kemenag. Batas Isya 24:00 adalah cutoff laporan harian.';
 }catch(e){if(valid()){scPrayerData=null;scPrayerAnchor=null;scPrayerRender();status.textContent=e.message||'Gagal memuat jadwal. Coba muat ulang.';}}
 finally{scPrayerRefreshing=false;button.disabled=false;loadingCard?.classList.remove('sc-prayer-loading');loadingCard?.removeAttribute('aria-busy');}
}
function scPrayerResume(){
 if(currentUser&&!document.hidden&&!scPrayerBusy&&document.getElementById('scPrayerModal')?.classList.contains('hidden'))scPrayerRefresh(false,true);
}
document.addEventListener('visibilitychange',scPrayerResume);
setInterval(scPrayerTick,1000);
// Camera state is isolated from attendance and server-side prayer classification.
let scPrayerFacing='user',scPrayerActualFacing='',scPrayerMediaEpoch=0,scPrayerCameraValidated=false;
let scPrayerCameraOpening=false,scPrayerReturnFocus=null;
const scPrayerE=id=>document.getElementById(id);
function scStopPrayerCamera(){
 scPrayerMediaEpoch++;scPrayerCameraOpening=false;
 if(scPrayerStream){scPrayerStream.getTracks().forEach(t=>t.stop());scPrayerStream=null;}
 const v=scPrayerE('scPrayerVideo');if(v){v.pause?.();v.srcObject=null;}
}
function scPrayerCameraPlaceholder(message,error=false){
 const placeholder=scPrayerE('scPrayerCameraEmpty');
 placeholder.classList.remove('hidden');placeholder.classList.toggle('sc-camera-error',error);
 scPrayerE('scPrayerCameraMessage').textContent=message;
 scPrayerE('scPrayerVideo').classList.add('hidden');
}
function scPrayerClearPhoto(){
 scPrayerPhoto='';
 const preview=scPrayerE('scPrayerPreview');preview.classList.add('hidden');preview.removeAttribute('src');
 scPrayerE('scPrayerCaptureTime').textContent='';
 scPrayerE('scPrayerSend').disabled=true;
}
function scPrayerFormatGPS(pos){return 'Lat '+pos.lat.toFixed(5)+' · Lng '+pos.lng.toFixed(5)+' · Akurasi '+Math.round(pos.accuracy)+' m';}
function scPrayerCameraLabel(facing){return facing==='user'?'Kamera depan':facing==='environment'?'Kamera belakang':'Kamera aktif';}
function scPrayerSetCloseEnabled(enabled){
 scPrayerE('scPrayerCloseButton').disabled=!enabled;scPrayerE('scPrayerCancel').disabled=!enabled;
}
function scPrayerAbort(){
 scPrayerEpoch++;scPrayerCameraValidated=false;
 scStopPrayerCamera();scPrayerClearPhoto();scPrayerName='';
 scPrayerE('scPrayerModal').classList.add('hidden');
 if(scPrayerReturnFocus?.isConnected)scPrayerReturnFocus.focus?.({preventScroll:true});
 scPrayerReturnFocus=null;
}
function scPrayerClose(){if(scPrayerBusy)return;scPrayerAbort();}
function scPrayerMediaError(error){
 if(error?.name==='NotAllowedError'||error?.name==='SecurityError')return 'Izin kamera belum aktif. Izinkan kamera di pengaturan browser lalu coba lagi.';
 if(error?.name==='NotFoundError'||error?.name==='OverconstrainedError')return 'Kamera yang dipilih tidak tersedia. Coba ganti kamera.';
 if(error?.name==='NotReadableError'||error?.name==='AbortError')return 'Kamera sedang digunakan atau belum siap. Coba lagi.';
 return error?.message||'Kamera tidak dapat dibuka.';
}
async function scPrayerStartCamera(facing,allowFallback=false){
 if(!scPrayerCameraValidated||scPrayerBusy||!currentUser||scPrayerE('scPrayerModal').classList.contains('hidden'))return;
 scStopPrayerCamera();scPrayerClearPhoto();
 const epoch=scPrayerEpoch,mediaEpoch=scPrayerMediaEpoch;
 const valid=()=>epoch===scPrayerEpoch&&mediaEpoch===scPrayerMediaEpoch&&!!currentUser&&!scPrayerE('scPrayerModal').classList.contains('hidden');
 scPrayerFacing=facing;scPrayerActualFacing='';scPrayerCameraOpening=true;
 const v=scPrayerE('scPrayerVideo'),take=scPrayerE('scPrayerTake'),flip=scPrayerE('scPrayerFlip');
 take.disabled=true;take.textContent='Ambil foto';flip.disabled=true;
 scPrayerE('scPrayerCameraLabel').textContent=scPrayerCameraLabel(facing)+' · membuka…';
 scPrayerCameraPlaceholder('Membuka kamera…');
 let stream=null;
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Kamera memerlukan HTTPS dan dukungan perangkat.');
  const canExact=navigator.mediaDevices.getSupportedConstraints?.().facingMode!==false;
  const request=mode=>navigator.mediaDevices.getUserMedia({video:{facingMode:mode,width:{ideal:720},height:{ideal:720}},audio:false});
  try{stream=await request(canExact?{exact:facing}:{ideal:facing});}
  catch(e){
   if(!valid())return;
   // Default front preference may fall back on a device with just one usable camera.
   if(!allowFallback||!['NotFoundError','OverconstrainedError','TypeError'].includes(e?.name))throw e;
   stream=await request({ideal:facing});
  }
  if(!valid()){stream.getTracks().forEach(t=>t.stop());return;}
  scPrayerStream=stream;
  const track=stream.getVideoTracks?.()[0];
  const actual=track?.getSettings?.().facingMode||'';
  scPrayerActualFacing=['user','environment'].includes(actual)?actual:'';
  // Live selfie behaves like a mirror; the saved evidence preserves its actual orientation.
  v.classList.toggle('sc-camera-mirror',scPrayerActualFacing==='user'||(!scPrayerActualFacing&&facing==='user'));
  v.srcObject=stream;v.classList.remove('hidden');
  await v.play();
  if(!valid()){stream.getTracks().forEach(t=>t.stop());return;}
  scPrayerE('scPrayerCameraEmpty').classList.add('hidden');
  scPrayerE('scPrayerCameraLabel').textContent=scPrayerActualFacing?scPrayerCameraLabel(scPrayerActualFacing):'Kamera aktif';
  if(scPrayerActualFacing&&scPrayerActualFacing!==facing)scPrayerE('scPrayerCameraLabel').textContent+=' · perangkat memilih kamera ini';
  take.disabled=false;flip.disabled=false;
  track?.addEventListener?.('ended',()=>{
   if(!valid()||scPrayerStream!==stream)return;
   scStopPrayerCamera();scPrayerCameraPlaceholder('Kamera terputus. Coba buka kembali.',true);
   take.textContent='Coba kamera lagi';take.disabled=false;flip.disabled=false;
  },{once:true});
 }catch(error){
  if(!valid()){if(stream)stream.getTracks().forEach(t=>t.stop());return;}
  scStopPrayerCamera();scPrayerCameraPlaceholder(scPrayerMediaError(error),true);
  scPrayerE('scPrayerCameraLabel').textContent='Kamera belum siap';
  take.textContent='Coba kamera lagi';take.disabled=false;flip.disabled=false;
 }finally{if(valid())scPrayerCameraOpening=false;}
}
function scPrayerSwitchCamera(){
 if(scPrayerBusy||scPrayerCameraOpening||!scPrayerCameraValidated||scPrayerPhoto)return;
 const facing=(scPrayerActualFacing||scPrayerFacing)==='user'?'environment':'user';
 scPrayerStartCamera(facing,false);
}
async function scPrayerOpen(name,facing='user'){
 if(scPrayerBusy||scPrayerRefreshing||!currentUser)return;
 const modal=scPrayerE('scPrayerModal'),alreadyOpen=!modal.classList.contains('hidden');
 if(!alreadyOpen)scPrayerReturnFocus=document.activeElement;
 const epoch=++scPrayerEpoch;
 scPrayerName=name;scPrayerFacing=facing==='environment'?'environment':'user';
 scPrayerCameraValidated=false;scStopPrayerCamera();scPrayerClearPhoto();
 const take=scPrayerE('scPrayerTake'),flip=scPrayerE('scPrayerFlip');
 scPrayerE('scPrayerModalTitle').textContent='Report Sholat '+name;
 scPrayerE('scPrayerClass').textContent='';scPrayerE('scPrayerSend').textContent='Kirim laporan';
 scPrayerE('scPrayerGPS').textContent='Mengambil GPS…';
 scPrayerE('scPrayerCameraLabel').textContent=scPrayerCameraLabel(scPrayerFacing);
 scPrayerCameraPlaceholder('Memeriksa jadwal dan lokasi…');
 take.textContent='Ambil foto';take.disabled=true;flip.disabled=true;scPrayerSetCloseEnabled(true);
 modal.classList.remove('hidden');
 if(!alreadyOpen)scPrayerE('scPrayerCloseButton').focus?.({preventScroll:true});
 const valid=()=>epoch===scPrayerEpoch&&!!currentUser&&!modal.classList.contains('hidden');
 try{
  const pos=await scLocate();if(!valid())return;scPrayerPos=pos;scPrayerGpsAt=performance.now();
  scPrayerE('scPrayerGPS').textContent=scPrayerFormatGPS(pos);
  const r=await callGAS(Object.assign({action:'getPrayerDashboard'},pos));if(!valid())return;
  if(r.status!=='success')throw new Error(r.message||'Jadwal belum siap');
  scPrayerSetData(r);const slot=(r.slots||[]).find(s=>s.name===name);
  if(!slot||slot.state==='BELUM_WAKTU')throw new Error('Waktu atau jadwal sholat belum tersedia.');
  if((r.reports||[]).some(s=>s.name===name))throw new Error('Sholat sudah dilaporkan.');
  scPrayerE('scPrayerClass').textContent=(r.location?.classification||'').replaceAll('_',' ')+' · '+(r.location?.name||'Lokasi tercatat')+' · '+(slot.state==='TERLAMBAT'?'Laporan terlambat':'Dalam waktu sholat');
  scPrayerCameraValidated=true;
  await scPrayerStartCamera(scPrayerFacing,scPrayerFacing==='user');
 }catch(e){if(valid()){
  scPrayerE('scPrayerGPS').textContent=e.message||'Validasi GPS atau jadwal gagal.';
  scPrayerCameraPlaceholder('Validasi belum siap. Coba kembali.',true);
  scStopPrayerCamera();take.disabled=false;take.textContent='Coba lagi';flip.disabled=true;
 }}
}
function scPrayerCapture(){
 if(scPrayerBusy||scPrayerCameraOpening||scPrayerE('scPrayerModal').classList.contains('hidden'))return;
 // Retake revalidates schedule and obtains a fresh location like 01F.
 if(scPrayerPhoto||!scPrayerCameraValidated){scPrayerOpen(scPrayerName,scPrayerActualFacing||scPrayerFacing);return;}
 if(!scPrayerStream){scPrayerStartCamera(scPrayerFacing,scPrayerFacing==='user');return;}
 const v=scPrayerE('scPrayerVideo');
 if(!v.videoWidth||!v.videoHeight){showToast('Kamera belum siap','error');return;}
 const now=scPrayerNow();
 if(now===null||now>=86400){showToast('Tanggal atau waktu berubah. Validasi ulang laporan.','info');scPrayerOpen(scPrayerName,scPrayerActualFacing||scPrayerFacing);return;}
 const canvas=document.createElement('canvas'),scale=Math.min(1,720/Math.max(v.videoWidth,v.videoHeight));
 canvas.width=Math.max(1,Math.round(v.videoWidth*scale));canvas.height=Math.max(1,Math.round(v.videoHeight*scale));
 // Evidence remains unmirrored, preserving the actual camera image.
 try{canvas.getContext('2d').drawImage(v,0,0,canvas.width,canvas.height);scPrayerPhoto=canvas.toDataURL('image/jpeg',.7);}
 catch(e){showToast('Foto belum dapat diambil. Coba lagi.','error');return;}
 if(!/^data:image\/jpeg;base64,/.test(scPrayerPhoto)||scPrayerPhoto.length>1050000){scPrayerPhoto='';showToast('Foto tidak valid atau terlalu besar. Ambil ulang.','error');return;}
 const sec=Math.floor(now),stamp=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':');
 scPrayerE('scPrayerCaptureTime').textContent='Foto diambil: '+scPrayerData.date+' · '+stamp+' WIB (estimasi)';
 const img=scPrayerE('scPrayerPreview');img.src=scPrayerPhoto;img.classList.remove('hidden');v.classList.add('hidden');scPrayerE('scPrayerCameraEmpty').classList.add('hidden');
 scPrayerE('scPrayerSend').disabled=false;scPrayerE('scPrayerTake').textContent='Ambil ulang foto';scPrayerE('scPrayerFlip').disabled=true;
 scPrayerE('scPrayerCameraLabel').textContent='Preview bukti foto';
 scStopPrayerCamera();
}
async function scPrayerSubmit(){
 if(scPrayerBusy||!scPrayerPhoto||!scPrayerPos||!currentUser)return;
 const epoch=scPrayerEpoch,photo=scPrayerPhoto,name=scPrayerName;
 const owner=String(currentUser.idKaryawan),token=sessionStorage.getItem('sc_prod_marker');
 const valid=()=>epoch===scPrayerEpoch&&currentUser&&String(currentUser.idKaryawan)===owner&&token===sessionStorage.getItem('sc_prod_marker');
 const send=scPrayerE('scPrayerSend'),take=scPrayerE('scPrayerTake');
 scPrayerBusy=true;send.disabled=true;take.disabled=true;scPrayerE('scPrayerFlip').disabled=true;scPrayerSetCloseEnabled(false);send.textContent='Menyimpan…';
 try{
  const pos=await scLocate();if(!valid())return;
  scPrayerPos=pos;scPrayerGpsAt=performance.now();scPrayerE('scPrayerGPS').textContent=scPrayerFormatGPS(pos);
  const r=await callGAS(Object.assign({action:'submitPrayer',prayer:name,image:photo},pos));
  if(!valid())return;
  if(r.status!=='success'&&r.status!=='already_recorded')throw new Error(r.message||'Laporan belum tersimpan');
  scPrayerBusy=false;scPrayerClose();
  showToast(r.message||'Laporan tercatat',r.status==='success'?'success':'info');
  // Refresh in the background after the confirmed response; do not extend submit lock.
  void (async()=>{await scPrayerRefresh(false);await refreshDashboardData(false);})().catch(()=>{});
 }catch(e){if(valid())showToast(e.message||'Gagal mengirim. Coba sinkron ulang dahulu.','error');}
 finally{
  scPrayerBusy=false;
  if(valid()){send.textContent='Kirim laporan';send.disabled=!scPrayerPhoto;take.disabled=false;scPrayerSetCloseEnabled(true);}
  else if(scPrayerE('scPrayerModal').classList.contains('hidden')){send.textContent='Kirim laporan';scPrayerSetCloseEnabled(true);}
 }
}
window.addEventListener('pagehide',()=>{if(!scPrayerE('scPrayerModal').classList.contains('hidden'))scPrayerAbort();});
function scSyncAsharUI(){
 const select=document.getElementById('petang-ashar');if(!select)return;
 const done=scPrayerData?.reports?.some(r=>r.name==='Ashar')||false;
 select.disabled=done;
 for(const opt of select.options)if(opt.value==='✅ Selesai')opt.disabled=!done;
 if(done)select.value='✅ Selesai';else if(select.value==='✅ Selesai')select.value='❌ Belum';
 const hint=document.getElementById('scAsharHint');if(hint)hint.textContent=done?'Otomatis tersinkron dari laporan sholat Ashar.':'Jika selesai, gunakan report sholat Ashar dengan foto. Status berhalangan tetap tersedia.';
}
let scScheduleDate=null,scScheduleSeq=0,scScheduleData=null;
function scScheduleClose(){scScheduleSeq++;scNavTo('home');}
function scScheduleOpen(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const obj=Object.fromEntries(parts.map(p=>[p.type,p.value]));scScheduleDate=new Date(Number(obj.year),Number(obj.month)-1,1);scScheduleLoad();}
function scScheduleMove(delta){scScheduleDate=new Date(scScheduleDate.getFullYear(),scScheduleDate.getMonth()+delta,1);scScheduleLoad();}
async function scScheduleLoad(){
 const seq=++scScheduleSeq,month=scScheduleDate.getFullYear()+'-'+String(scScheduleDate.getMonth()+1).padStart(2,'0'),label=document.getElementById('scScheduleMonth'),detail=document.getElementById('scScheduleDetail'),grid=document.getElementById('scScheduleGrid');
 label.textContent=scScheduleDate.toLocaleDateString('id-ID',{month:'long',year:'numeric'});grid.textContent='';grid.setAttribute('aria-busy','true');for(let i=0;i<35;i++){const cell=document.createElement('span');cell.className='sc-skeleton-cell';cell.setAttribute('aria-hidden','true');grid.appendChild(cell);}detail.textContent='Memuat jadwal…';scRenderAgenda(null,'Memuat jadwal…');document.getElementById('scScheduleSelf').disabled=true;
 try{const r=await callGAS({action:'getEmployeeSchedule',month});if(seq!==scScheduleSeq)return;if(r.status!=='success')throw new Error(r.message||'Jadwal tidak tersedia');
  grid.textContent='';grid.removeAttribute('aria-busy');scScheduleData=r;document.getElementById('scScheduleSelf').disabled=!r.config?.isOpen;scRenderAgenda(r.days||[]);
  ['Min','Sen','Sel','Rab','Kam','Jum','Sab'].forEach(day=>{const e=document.createElement('small');e.textContent=day;grid.appendChild(e);});
  for(let i=0;i<scScheduleDate.getDay();i++)grid.appendChild(document.createElement('span'));
  const last=new Date(scScheduleDate.getFullYear(),scScheduleDate.getMonth()+1,0).getDate();
  for(let n=1;n<=last;n++){const date=month+'-'+String(n).padStart(2,'0'),scheduled=(r.days||[]).find(v=>v.date===date),b=document.createElement('button');b.textContent=String(n);if(scheduled)b.className=scheduled.code==='LIBUR'?'sc-off':'sc-has-shift';b.onclick=()=>{grid.querySelectorAll('button').forEach(el=>el.classList.remove('sc-selected'));b.classList.add('sc-selected');detail.textContent=scheduled?date+' · '+scheduled.shift+' · '+scheduled.start+'–'+scheduled.end+' · '+(scheduled.outlet||'Lokasi belum disetel'):date+' · Belum ada jadwal terdaftar.'};grid.appendChild(b);}
  detail.textContent='Pilih tanggal untuk melihat shift dan lokasi.';
 }catch(e){if(seq===scScheduleSeq){grid.textContent='';grid.removeAttribute('aria-busy');detail.textContent=e.message||'Gagal memuat jadwal.';scRenderAgenda(null,detail.textContent);}}
}
