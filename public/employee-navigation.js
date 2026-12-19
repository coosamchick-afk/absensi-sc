// Employee Portal 01E: view navigation and profile presentation only.
let scPage='home',scPendingPage=null,scActiveView='loginView';
const scPageTitles={home:'SAMCHICK',schedule:'Jadwal kerja',attendance:'Kehadiran',prayer:'Ibadah',menu:'Pengaturan',history:'Riwayat kehadiran'};
Object.assign(scIconPaths,{
 pin:'<path d="M20 10c0 5-8 10-8 10S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 refresh:'<path d="M20 7v5h-5M4 17v-5h5M6 7a8 8 0 0 1 13 2M18 17a8 8 0 0 1-13-2"/>',
 logout:'<path d="M10 4H5v16h5m5-4 4-4-4-4m4 4H9"/>',
 back:'<path d="m14 5-7 7 7 7M7 12h14"/>'
});
const scText=(id,value)=>{const e=document.getElementById(id);if(e)e.textContent=value;};
function scApplyViewNavigation(viewId){
 scActiveView=viewId;
 if(viewId==='appView'){
  const next=scPendingPage||'home';scPendingPage=null;
  if(scPage==='schedule'&&next!=='schedule')scScheduleSeq++;
  scPage=next;
  document.querySelectorAll('#appView [data-sc-screen]').forEach(e=>e.classList.toggle('sc-screen-off',!e.dataset.scScreen.split(' ').includes(scPage)));
 }else if(scPage==='schedule'){scScheduleSeq++;}
 const tab=viewId==='appView'?(scPage==='history'?'menu':scPage):viewId==='loginView'?'home':'menu';
 document.querySelectorAll('#bottomNav button').forEach(b=>{const selected=b.dataset.tab===tab;b.classList.toggle('active',selected);if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 const name=viewId==='appView'?scPageTitles[scPage]:({cutiView:'Cuti',izinView:'Izin & sakit',tambahCutiView:'Pengajuan cuti',tambahIzinView:'Pengajuan izin'})[viewId]||'SAMCHICK';
 scText('scHeaderTitle',name);
 const button=document.getElementById('scHeaderBack');
 if(button){const back=viewId!=='appView'||scPage!=='home';button.innerHTML=scIcon(back?'back':'menu');button.setAttribute('aria-label',back?'Kembali':'Buka pengaturan');}
 scUpdateProfileFields();
}
function scNavTo(tab){
 if(!Object.hasOwn(scPageTitles,tab)||!currentUser)return;
 const previous=scPage,previousView=scActiveView;
 scPendingPage=tab;switchView('appView');
 if(tab==='schedule'&&(previous!=='schedule'||previousView!=='appView'||!scScheduleDate))scScheduleOpen();
 if(tab==='prayer')scPrayerRefresh(false);
 if(tab==='history')refreshDashboardData(false);
}
function scHeaderBackAction(){
 if(scActiveView==='appView'&&scPage==='home')scNavTo('menu');
 else if(scActiveView!=='appView')scNavTo('menu');
 else scNavTo('home');
}
function scUpdateProfileFields(){
 if(!currentUser)return;
 const name=String(currentUser.nama||'—'),job=String(currentUser.jabatan||'—'),outlet=String(currentUser.outlet?.namaOutlet||'—');
 for(const id of ['heroAvatar','sbAvatar','scMenuAvatar'])scText(id,getInitials(name));
 scText('sbNama',name);scText('sbOutlet',outlet);
 scText('scMenuName',name);scText('scMenuJob',job+' · '+outlet);scText('scMenuId',currentUser.idKaryawan||'—');
 const locked=document.getElementById('lockedOutletName')?.textContent||outlet;
 const shift=document.getElementById('lockedShiftName')?.textContent||'';
 const time=document.getElementById('jamKerjaDisplay')?.textContent||'';
 scText('scAttendanceOutlet',locked.replace(/^📍\s*/,''));
 scText('scAttendanceShift',[shift,time].filter(Boolean).join(' · '));
}
function scUpdateClock(now,time){
 scText('scTodayDate',new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(now));
 scText('scDayClock',time+' WIB');
}
async function scRefreshScreen(){
 if(!currentUser)return;
 await refreshDashboardData(true);
 if(scActiveView==='appView'&&scPage==='schedule'&&scScheduleDate)scScheduleLoad();
 if(scActiveView==='appView'&&(scPage==='prayer'||scPage==='home'))scPrayerRefresh(false);
 if(scActiveView==='izinView'||scActiveView==='cutiView')fetchIzinCuti();
}
function scConfirmLogout(){if(window.confirm('Keluar dari akun Employee Portal?'))logout();}
function scRenderAgenda(days,message=''){
 const root=document.getElementById('scScheduleAgenda');if(!root)return;
 root.replaceChildren();
 if(!days||!days.length){const p=document.createElement('p');p.className='sc-muted';p.textContent=message||'Belum ada jadwal terdaftar untuk bulan ini.';root.append(p);return;}
 for(const day of [...days].sort((a,b)=>String(a.date).localeCompare(String(b.date)))){
  const row=document.createElement('div');row.className='sc-agenda-row';
  const date=document.createElement('span');date.className='sc-agenda-date';date.textContent=String(day.date||'').slice(-2)||'—';
  const text=document.createElement('div');const title=document.createElement('b');title.textContent=day.code==='LIBUR'?'Libur':String(day.shift||day.code||'Jadwal kerja');
  const detail=document.createElement('p');detail.textContent=day.code==='LIBUR'?String(day.date||''):([day.start&&day.end?day.start+'–'+day.end:'',day.outlet].filter(Boolean).join(' · ')||'Jam/lokasi belum tersedia');
  text.append(title,detail);row.append(date,text);root.append(row);
 }
}
