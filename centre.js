'use strict';
/* Ruang engineering peribadi. Kawalan PLC kekal dalam HMI asal. */
window.VemsCentre = function ({S,U,$,esc:e,ST,tkey,hmiNow,showDlg,closeDlg,toast,fx,bukaTiket,bukaTiketBaru}) {
  const areas = {mech:'Mekanikal',elec:'Elektrik',control:'PLC & HMI',soft:'Perisian',farm:'Agronomi',general:'Lain-lain'};
  const engines = {claude:'Claude Code',codex:'GPT / Codex',local:'AI lokal',auto:'Auto',pair:'Claude + Codex',vems:'VEMS'};
  const labels = {queued:'Tunggu Acer',running:'Tengah buat',waiting:'Tunggu usage reset',done:'Siap',error:'Kena tengok',cancelled:'Dibatalkan'};
  const bucket='vems-releases';
  const allowed=['pdf','png','jpg','jpeg','webp','dxf','dwg','step','stp','stl','csv','txt','md','xlsx','docx','kicad_pcb','kicad_sch','zip','patch','json'];
  const active=j=>['queued','waiting','running'].includes(j.state);
  const order=(a,b)=>String(b.at||'').localeCompare(String(a.at||''));
  const stamp=d=>d&&!isNaN(new Date(d))?new Intl.DateTimeFormat('ms-MY',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(d)):'';
  const short=(s,n=105)=>String(s||'').length>n?String(s).slice(0,n-1)+'…':String(s||'');
  const empty=txt=>'<p class="vx-empty">'+e(txt)+'</p>';
  const link=(url,label)=>'<a class="vx-link" href="#'+url+'">'+e(label)+' <span>↗</span></a>';
  const pill=(txt,cls='')=>'<span class="vx-pill '+cls+'">'+e(txt)+'</span>';
  const btn=(act,id,txt,cls='')=>'<button type="button" class="'+cls+'" data-vx="'+act+'" data-id="'+e(id)+'">'+e(txt)+'</button>';
  const options=obj=>Object.entries(obj).map(([k,v])=>'<option value="'+e(k)+'">'+e(v)+'</option>').join('');
  const set=(id,html)=>{const el=$(id);if(el.dataset.paint!==undefined && el._html===html)return;el.innerHTML=html;el.dataset.paint='';el._html=html};
  const text=(id,t)=>{$(id).textContent=t};
  const time=d=>'<time>'+e(stamp(d))+'</time>';
  const paths={
    mech:'M12 2 3 7v10l9 5 9-5V7L12 2Zm0 20V12l9-5M3 7l9 5M7.5 4.5l9 5',
    elec:'M14 2 4 14h7l-1 8 10-13h-7z',
    control:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3m4 4h3m-3 6h3m-7 4v3m-6-3v3m-7-7h3M2 9h3',
    soft:'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18',
    farm:'M3 22C4 10 22 2 22 2M6 16Q0 3 22 2q-1 21-16 14Z',
    general:'M5 3h10l4 4v14H5zM9 12h6m-6 4h6M14 3v5h5',
    arrow:'M4 12h16m-7-7 7 7-7 7'
  };
  const icon=k=>'<svg aria-hidden="true" class="vx-icon" viewBox="0 0 24 24"><path d="'+(paths[k]||paths.general)+'"/></svg>';
  const areaOf=t=>{
    if(Object.hasOwn(areas,t.bidang))return t.bidang;
    const s=[t.pemilik,t.tajuk,t.projek,tkey(t)].join(' ').toLowerCase();
    if(/\b(adam|elec|elektrik|electrical|pcb|wiring|power|pendawaian|skematik)\b/.test(s))return 'elec';
    if(/\b(manu|mech|mekanikal|mechanical|wet\s?box|cad|paip|bracket|enclosure)\b/.test(s))return 'mech';
    if(/\b(plc|hmi|ladder|wecon|weintek|modbus)\b/.test(s))return 'control';
    if(/\b(zaim|farm|crop|tanaman|agro|ladang|semai)\b/.test(s))return 'farm';
    if(/\b(michael|vems|software|web|app|api)\b/.test(s))return 'soft';
    return 'general';
  };
  let sb=null,page='utama',generation=0,timer=0,busy=false,node=null,jobs=[],files=[],local=[],reply='',problem='',inflight=false,viewURL='';
  let repeatPoll=false,connection=false,lastGood=null,showCount=10;
  const timeMS=d=>Date.parse(d)||0;
  const fresh=()=>connection&&!!node&&Math.abs(Date.now()-timeMS(node.seen_at))<110000;
  const tk=()=>S.tiket||[];
  const queue=()=>U.admin&&Array.isArray(node?.tasks)?node.tasks.filter(x=>x&&typeof x.id==='string'):[];
  const workState=t=>t.status==='siap'?'Siap':t.tunggu?.length?'Tunggu '+t.tunggu.join(', '):({jalan:'Berjalan',sedia:'Sedia',tunggu_arif:'Perlu keputusan',sekat:'Tersekat',baiki:'Baiki',lulus:'Lulus'}[t.status]||t.status);
  const workTxt=t=>t.id+' · '+t.pemilik+' · '+workState(t)+' · '+short(t.tajuk,80);
  function workList(){
    const all=queue();
    if(!all.length){set('vx-work','');return}
    const sorted=[...all].sort((a,b)=>Number(b.status==='jalan')-Number(a.status==='jalan')||a.prioriti-b.prioriti);
    const rows=sorted.map(t=>'<div class="vx-team"><span class="vx-symbol">'+icon(areaOf(t))+'</span><div>'+
        btn('work',t.id,t.id+' · '+t.tajuk,'vx-tlink')+'<small>'+e(t.pemilik+' · P'+t.prioriti+(t.vems?' · '+t.vems:''))+'</small></div>'+
        pill(workState(t),t.status==='jalan'?'ok':t.status==='sekat'?'warn':'')+'</div>');
    const expanded=$('vx-work').querySelector('details')?.open;
    set('vx-work','<div class="vx-box"><div class="vx-between"><h3>Kerja engineering</h3>'+pill('Git '+(node.revision||'–'))+'</div>'+
      '<small>Salinan Acer · '+e(stamp(node.seen_at))+'</small>'+rows.slice(0,3).join('')+
      (rows.length>3?'<details><summary>Lagi '+(rows.length-3)+' tugas</summary>'+rows.slice(3).join('')+'</details>':'')+'</div>');
    if(expanded&&$('vx-work').querySelector('details'))$('vx-work').querySelector('details').open=true;
  }
  function workDetails(id){
    const t=queue().find(v=>v.id===id);if(!t)return;
    showDlg('<h3 id="ov-t">'+e(t.id)+' · '+e(t.tajuk)+'</h3><p>'+pill(workState(t))+'</p><p>'+e(t.pemilik)+' · Semakan oleh '+e(t.reviewer)+'</p>'+
      '<div class="vx-actions">'+btn('askwork',t.id,'Tanya AI','pri')+
      (tk().some(x=>tkey(x)===t.vems)?btn('ticket',t.vems,'Buka '+t.vems):'')+btn('close','','Tutup')+'</div>');
  }
  const ticketOptions=()=>'<option value="">Tanpa tiket</option>'+tk().map(t=>'<option value="'+e(tkey(t))+'">'+e(tkey(t)+' · '+short(t.tajuk,45))+'</option>').join('');
  const tLink=(t,caption)=>'<button type="button" class="vx-tlink" data-act="tiket" data-key="'+e(tkey(t))+'">'+e(caption||t.tajuk||tkey(t))+'</button>';
  function ticketTools(t){
    if(!U.admin)return '';
    return '<div class="vx-actions">'+btn('askticket',tkey(t),'Tanya AI')+
        files.filter(f=>f.ticket===tkey(t)).slice(0,8).map(f=>btn('open',f.id,short(f.title,26)+' · '+f.revision)).join('')+'</div>';
  }
  function updates(){
    return [
      ...S.aktiviti.map(a=>({at:a.masa,title:a.buat,source:a.oleh||'Aktiviti'})),
      ...S.release.map(r=>({at:r.tarikh,title:[r.versi||r.id,r.ringkas||r.status].filter(Boolean).join(' · '),source:r.jenis||'Keluaran'})),
      ...files.map(f=>({at:f.created_at,title:f.title+' · '+f.revision,source:areas[f.area],file:f.id})),
      ...jobs.filter(j=>j.state==='done'&&j.answer).map(j=>({at:j.updated_at,title:j.answer,source:engines[j.engine]||'AI',job:j.id})),
      ...S.keputusan.map(d=>({at:d.tarikh,title:d.teks,source:'Keputusan '+(d.projek||'')}))
    ].filter(a=>a.title).sort((a,b)=>timeMS(b.at)-timeMS(a.at));
  }
  function brief(kind='brief'){
    if(kind.startsWith('area-')){
      const k=kind.slice(5),todo=queue().filter(t=>areaOf(t)===k),records=tk().filter(t=>areaOf(t)===k),f=files.find(x=>x.area===k);
      const txt=[...todo.slice(0,2).map(workTxt),...records.slice(0,2).map(t=>tkey(t)+' · '+(ST[t.status]||'–')+' · '+short(t.tajuk,65))];
      if(f)txt.push((f.stage==='draft'?'Draf':'Terbit')+' · '+f.title+' · '+f.revision);
      if(node?.seen_at)txt.push('Salinan Acer · '+stamp(node.seen_at));
      return txt.join('\n')||'Belum ada rekod bidang ini.';
    }
    if(kind==='recent')return files.slice(0,3).map(x=>[areas[x.area],x.title,x.revision,stamp(x.created_at)].join(' · ')).join('\n')|| (problem||'Belum ada fail diterbitkan dalam ruang ini.');
    if(!U.tiketLoaded)return 'Tiket belum diterima daripada VEMS. Semak sambungan data.';
    const q=queue(),needs=q.filter(x=>x.status==='sekat'||x.status==='tunggu_arif'||x.tunggu?.length);
    const stuck=tk().filter(t=>t.status==='blocked'),review=tk().filter(t=>t.status==='review');
    const rows=arr=>arr.slice(0,3).map(t=>tkey(t)+' · '+t.tajuk+' ('+(t.pemilik||'belum ditugaskan')+')').join('\n');
    if(kind==='stuck')return [stuck.length?stuck.length+' tiket tersekat\n'+rows(stuck):'Tiada tiket berstatus tersekat.',...needs.slice(0,3).map(workTxt)].join('\n');
    const u=updates()[0];
    return [tk().length?tk().filter(t=>t.status==='done').length+'/'+tk().length+' tiket siap · '+review.length+' perlu semakan · '+stuck.length+' tersekat.':'Belum ada tiket.',
      ...q.filter(t=>t.status==='jalan').slice(0,2).map(workTxt),u?'Terkini · '+stamp(u.at)+'\n'+short(u.title,165):'',
      stuck.length?'Tersekat · '+rows(stuck):review.length?'Semak · '+rows(review):rows(tk().filter(t=>t.status==='doing'))].filter(Boolean).join('\n');
  }
  function home(){
    const list=tk(),ready=!!U.tiketLoaded,done=list.filter(t=>t.status==='done').length;
    const focus=list.filter(t=>['blocked','review'].includes(t.status)).sort((a,b)=>(a.keutamaan||3)-(b.keutamaan||3));
    const counts=['doing','review','blocked'].map(s=>list.filter(t=>t.status===s).length);
    const q=queue().filter(t=>t.status==='jalan'),u=updates().slice(0,q.length?2:3);
    const ring=ready&&list.length?Math.round(100*done/list.length):null;
    const dial='<div class="vx-dial"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="53"/><circle cx="60" cy="60" r="53" pathLength="100" stroke-dasharray="'+(ring||0)+' 100"/></svg><b>'+(ring===null?'—':ring+'%')+'</b><small>tiket siap</small></div>';
    const hero='<div class="vx-hero"><div><small>VEXTRON &nbsp; / &nbsp; R&amp;D</small><h1>Ringkasan projek</h1><p>'+(ready?(list.length?done+' daripada '+list.length+' tiket selesai':'Belum ada tiket projek'):'Menunggu data tiket')+'</p>'+link('v2','Lihat pelan V2')+'</div>'+dial+'</div>';
    const counters='<div class="vx-count">'+['Berjalan','Semakan','Tersekat'].map((name,i)=>'<a href="#projek"><i></i>'+name+' <b>'+(ready?counts[i]:'—')+'</b></a>').join('')+'</div>';
    const action=focus[0]?'<div class="vx-focus">'+pill(ST[focus[0].status],'warn')+tLink(focus[0],tkey(focus[0])+' · '+short(focus[0].tajuk,68))+'</div>':'';
    const underway=q.slice(0,1).map(t=>'<div class="vx-item"><div><b>'+e(t.pemilik)+' · '+e(t.id)+' · Berjalan</b>'+time(node.seen_at)+'</div>'+btn('work',t.id,short(t.tajuk),'vx-tlink')+'</div>').join('');
    const newItems=underway+u.map(r=>'<div class="vx-item"><div><b>'+e(r.source)+'</b>'+time(r.at)+'</div>'+
      (r.file?btn('open',r.file,short(r.title),'vx-tlink'):r.job?btn('job',r.job,short(r.title),'vx-tlink'):'<p>'+e(short(r.title))+'</p>')+'</div>').join('');
    const teams=Object.keys(areas).map(k=>{
      const ts=list.filter(t=>areaOf(t)===k),f=files.find(a=>a.area===k);
      const rank=['blocked','review','doing','todo','backlog','done'];
      const w=queue().find(x=>areaOf(x)===k&&x.status!=='siap');
      const t=ts.sort((a,b)=>rank.indexOf(a.status)-rank.indexOf(b.status)||timeMS(b.dikemaskini)-timeMS(a.dikemaskini))[0];
      if(!t&&!w&&!f&&k==='general')return '';
      return '<div class="vx-team"><span class="vx-symbol">'+icon(k)+'</span><div><b>'+areas[k]+'</b>'+
        (t?tLink(t,short(t.tajuk,48)):w?btn('work',w.id,short(w.tajuk,48),'vx-tlink'):'<small>'+(ready?'Belum ada tiket':'Menunggu data')+'</small>')+
        (f?btn('open',f.id,short(f.title,40)+' · '+f.revision,'vx-inline'):'')+'</div>'+
        (t?pill(ST[t.status]||t.status,t.status==='blocked'?'warn':t.status==='done'?'ok':''):w?pill(workState(w)):btn('filter',k,'Fail','vx-inline'))+'</div>';
    }).join('');
    const h=hmiNow(),m=h.d;
    const farm='<div class="vx-box"><div class="vx-between"><h3>Ladang V1</h3>'+link('hmi','Buka HMI')+'</div><div class="vx-vitals'+(h.live?'':' lapuk')+'">'+
      [['EC',m.ec,2,'mS/cm'],['pH',m.ph,2,''],['Suhu',m.suhu,1,'°C']].map(([n,v,d,u])=>'<div><small>'+n+'</small><b>'+fx(v,d)+'</b> '+u+'</div>').join('')+'</div>'+
      (h.masa?pill(h.live?'Langsung':'Bacaan terakhir',h.live?'ok':'')+' '+time(h.masa):empty('Belum ada bacaan.'))+'</div>';
    const notice=S.alarm&&(Number(S.alarm.kod)>0||S.alarm.aktif===true||S.alarm.active===true)?'<a class="vx-alert" href="#hmi">Semak amaran ladang ↗</a>':'';
    set('vx-home',notice+'<div class="vx-top">'+hero+counters+'</div>'+action+
      '<div class="vx-columns"><div><div class="vx-box"><div class="vx-between"><h3>Update terkini</h3>'+link('projek','Projek')+'</div>'+(newItems||empty('Belum ada kemas kini.'))+'</div>'+
      (U.admin?'<a class="vx-cta" href="#ai"><span>'+icon('soft')+' Tanya AI</span><span>'+(fresh()?'Acer aktif':'Status & arahan')+' '+icon('arrow')+'</span></a>':'')+
      farm+'</div><div><div class="vx-box"><div class="vx-between"><h3>Kerja ikut bidang</h3>'+link('fail','Semua fail')+'</div>'+teams+'</div></div></div>');
  }
  function navigate(k){
    page=k;
    const farm={hmi:'HMI',pokok:'Pokok',kebun:'Tanaman',analisis:'Analisis',laporan:'Laporan'};
    const group=Object.hasOwn(farm,k)?farm:['projek','v2'].includes(k)?{projek:'Tiket & pasukan',v2:'Pelan V2'}:null;
    set('vx-sub',group?'<div class="vx-subnav">'+Object.entries(group).map(([v,n])=>'<a href="#'+v+'" '+(v===k?'aria-current="page"':'')+'>'+n+'</a>').join('')+'</div>':'');
    if(group)document.querySelector('nav a[data-r="'+Object.keys(group)[0]+'"]').setAttribute('aria-current','page');
    document.querySelector('.vx-account').open=false;
    refresh();
    if(sb&&U.admin)poll();
  }
  const check=r=>{if(r.error)throw r.error;return r.data};
  const stopPoll=()=>{clearTimeout(timer);timer=0};
  function plan(){
    stopPoll();
    if(!sb||!U.admin||document.hidden)return;
    timer=setTimeout(poll,problem?30000:page==='ai'&&jobs.some(active)?4000:page==='ai'?18000:60000);
  }
  async function poll(){
    if(!sb||!U.admin)return;
    if(busy){repeatPoll=true;return}
    const g=generation,uid=U.uid,client=sb;busy=true;
    try{
      const [js,nd,fl]=await Promise.all([
        client.from('vems_jobs').select('id,created_at,updated_at,prompt,engine,mode,kind,state,answer,note,area,ticket,run_after,parent_id,attempts').eq('owner_id',uid).order('created_at',{ascending:false}).limit(100),
        client.from('vems_nodes').select('seen_at,engines,version,tasks,revision').eq('owner_id',uid).maybeSingle(),
        client.from('vems_files').select('*').eq('owner_id',uid).order('created_at',{ascending:false}).limit(500)
      ]);
      if(g!==generation)return;
      const result=[check(js),check(nd),check(fl)];
      jobs=result[0]||[];node=result[1];files=result[2]||[];
      problem='';connection=true;lastGood=new Date().toISOString();
    }catch(err){
      if(g!==generation)return;
      connection=false;
      problem=/PGRST20[45]|42P01/.test(err?.code)?'Ruang AI dan fail belum dipasang di Supabase.':
        'Sambungan ruang AI terputus. '+(lastGood?'Rekod terakhir '+stamp(lastGood)+'.':'Semak akses dan cuba lagi.');
    }finally{
      if(g===generation){busy=false;refresh();if(repeatPoll){repeatPoll=false;await poll()}else plan()}
    }
  }
  function start(client){
    if(sb)stop();
    generation++;sb=client;busy=false;
    $('vx-private').hidden=!U.admin;$('vx-noaccess').hidden=U.admin;
    $('vx-area').innerHTML=options({general:'Auto · ikut tugasan',...Object.fromEntries(Object.entries(areas).filter(([k])=>k!=='general'))});
    $('vx-filter').innerHTML=options({all:'Semua bidang',...areas});
    $('vx-ticket').innerHTML=ticketOptions();
    if(U.admin)poll();
  }
  function clearURL(){
    if(viewURL)URL.revokeObjectURL(viewURL);
    viewURL='';
  }
  function stop(){
    stopPoll();generation++;busy=false;repeatPoll=false;inflight=false;connection=false;lastGood=null;
    node=sb=null;jobs=[];files=[];local=[];reply=problem='';showCount=10;
    clearURL();$('vx-ask').reset();$('vx-ask')._pending=null;$('vx-private').hidden=true;$('vx-query').value='';
    for(const name of ['work','ticket','reply','msg','feed','engines','pulse','library','file-msg','home'])set('vx-'+name,'');
    $('vx-ticket').innerHTML='';text('vx-msg','');$('dlg').innerHTML='';
  }
  document.addEventListener('visibilitychange',()=>document.hidden?stopPoll():poll());
  window.addEventListener('online',poll);
  new MutationObserver(()=>{if(!$('ov').classList.contains('on'))clearURL()}).observe($('ov'),{attributes:true,attributeFilter:['class']});
  function refresh(){
    if(!sb||!U.uid)return;
    if(page==='utama')home();
    if(page==='projek')workList();
    if(page==='fail')library();
    if(page==='ai'&&U.admin)chat();
  }
  function engineCard(key){
    const a=node?.engines?.[key]||{},valid=fresh();
    const current=a.sampled&&Math.abs(Date.now()-timeMS(a.sampled))<20*60*1000;
    const left=valid&&current&&!a.estimated&&Number.isFinite(a.remaining)?Math.max(0,Math.min(100,a.remaining)):null;
    const reset=a.reset&&timeMS(a.reset)>Date.now()?a.reset:null;
    const state=valid&&a.billing==='extra'?'Tutup extra usage':valid?({ready:'Tersedia',busy:'Sibuk',limit:'Usage habis',off:'Tak aktif',unavailable:'Takdak'}[a.state]||'Belum disemak'):'Belum disahkan';
    return '<div><div class="vx-between"><b>'+e(engines[key])+'</b><i class="vx-dot '+(valid&&a.state==='ready'?'ok':valid&&a.state==='limit'?'warn':'')+'"></i></div>'+
      '<span>'+e(state)+'</span><small>'+(key==='local'?'Ollama':left===null?'Baki tak tau lagi':left+'% baki')+(valid&&reset?(a.estimated?' · Semak semula ':' · Reset ')+e(stamp(reset)):'')+'</small></div>';
  }
  function chat(){
    set('vx-pulse',pill(fresh()?'Acer aktif':node?'Acer offline':'Acer belum sambung',fresh()?'ok':''));
    set('vx-engines',(problem?'<div class="vx-info">'+e(problem)+' '+btn('sync','','Cuba lagi','vx-inline')+'</div>':
      connection&&!fresh()?'<div class="vx-info">Acer belum sambung. Arahan masuk queue dulu. Ringkasan boleh baca terus.</div>':'')+
      '<div class="vx-status">'+['claude','codex','local'].map(engineCard).join('')+'</div>');
    const old=$('vx-ticket').value,opts=ticketOptions();
    set('vx-ticket',opts);
    if([...$('vx-ticket').options].some(o=>o.value===old))$('vx-ticket').value=old;
    const messages=[...local,...jobs].sort((a,b)=>timeMS(b.created_at)-timeMS(a.created_at));
    const items=messages.slice(0,showCount).reverse().map(j=>{
      const id=j.id,who=engines[j.engine]||engines[j.mode]||'Auto';
      const doc=files.find(f=>f.job_id===id);
      const retry=(j.attempts||0)<3&&((!active(j)&&j.state!=='done')||(j.state==='running'&&Date.now()-timeMS(j.updated_at)>12*60000));
      return '<article class="vx-turn" id="turn-'+e(id)+'"><div class="vx-question">'+e(j.prompt)+'</div><div class="vx-response">'+
        '<div class="vx-meta"><strong>'+e(who)+'</strong>'+time(j.created_at)+(j.ticket?pill(j.ticket):'')+
        (j.state!=='done'?pill(labels[j.state],j.state==='error'?'warn':''):'')+'</div>'+
        (j.answer?'<p>'+e(j.answer)+'</p>':'')+
        (j.note?'<small>'+e(j.note)+'</small>':'')+(j.run_after&&j.state==='waiting'?'<small>Semak semula '+e(stamp(j.run_after))+'</small>':'')+
        '<div class="vx-actions">'+(doc?btn('open',doc.id,'Buka '+short(doc.title,38)):'')+
        (j.state==='done'&&j.engine!=='vems'?btn('reply',id,'Sambung')+(!j.ticket?btn('draftticket',id,'Jadikan tiket'):''):'')+
        (active(j)?btn('cancel',id,'Batal'):'')+(retry?btn('retry',id,'Cuba lagi'):'')+'</div></div></article>';
    }).join('');
    const feed=$('vx-feed'),wasNear=feed.scrollHeight-feed.scrollTop-feed.clientHeight<65;
    const changed=items!==feed._old;
    set('vx-feed',(messages.length>showCount?btn('older','','Muat mesej lama','vx-inline'):'')+(items||
      '<div class="vx-welcome">'+icon('mech')+'<h3>Nak suruh buat apa?</h3><p>Contoh · “Manu, lakar susun atur wet box untuk semakan.”</p>'+btn('brief','','Ringkasan projek')+' '+btn('stuck','','Apa yang sangkut')+'</div>'));
    if(changed&&wasNear)feed.scrollTop=feed.scrollHeight;
    feed._old=items;
    const parent=jobs.find(j=>j.id===reply);
    set('vx-reply',parent?'Sambung · '+e(short(parent.prompt,60))+' '+btn('dismiss','','Tutup','vx-inline'):'');
    $('vx-send').disabled=inflight;
  }
  function bottom(){
    chat();const feed=$('vx-feed');feed.scrollTop=feed.scrollHeight;
  }
  function instant(kind,prompt){
    local.unshift({id:'v'+Date.now(),engine:'vems',state:'done',created_at:new Date().toISOString(),
      prompt:prompt||({stuck:'Apa yang tersekat?',recent:'Fail terkini',brief:'Ringkasan projek'})[kind],answer:brief(kind)});
    local.length=Math.min(local.length,30);bottom();
  }
  function matchBrief(prompt){
    const q=prompt.trim().toLowerCase().replace(/[.!?]+$/,'');
    const a=/^(?:(?:tom|manu|adam),? )?(?:update|status|progress|ringkasan) (?:kerja )?(mekanikal|mechanical|elektrik|elektrikal|electrical|plc|hmi|software|vems|ladang)(?: terkini)?$/.exec(q);
    if(a)return 'area-'+({mekanikal:'mech',mechanical:'mech',elektrik:'elec',elektrikal:'elec',electrical:'elec',plc:'control',hmi:'control',software:'soft',vems:'soft',ladang:'farm'})[a[1]];
    if(/^(apa (yang )?(ter|ber)?sekat|apa (yang )?tersangkut|blockers?|isu tertunggak)$/.test(q))return 'stuck';
    if(/^(fail terkini|latest files|drawing terbaru)$/.test(q))return 'recent';
    if(/^(tom,? )?(bagi |minta |short )?(status|ringkasan|update|progress|kemas kini)( (projek|project|vextron|terkini|sekarang|hari ni|sat|please))*$/.test(q))return 'brief';
  }
  $('vx-ask').addEventListener('submit',async ev=>{
    ev.preventDefault();
    if(!sb||!U.admin||inflight)return;
    const prompt=$('vx-prompt').value.trim(),mode=$('vx-engine').value;
    let kind=$('vx-kind').value;
    if(kind==='chat'&&/^(?:(?:tom|manu|adam),? )?(?:(?:tolong|buat|sediakan|create|bagi) )?(?:lukis|lakar|lakaran|drawing|draw|sketch)\b/i.test(prompt))kind='diagram';
    if(kind==='chat'&&/^(?:tolong )?(?:buat|sediakan|create|tulis) (?:dokumen|laporan|sop|spec|manual|prd)\b/i.test(prompt))kind='doc';
    if(!prompt)return;
    const g=generation,quick=mode==='auto'&&kind==='chat'&&!reply&&!$('vx-ticket').value&&matchBrief(prompt);
    text('vx-msg','');
    if(quick){instant(quick,prompt);$('vx-prompt').value='';return}
    if(!connection){text('vx-msg',problem||'Menunggu sambungan. Arahan belum dihantar.');return}
    inflight=true;$('vx-send').disabled=true;
    const ticket=$('vx-ticket').value,area=$('vx-area').value;
    const found=tk().find(t=>tkey(t)===ticket);
    const entry={prompt,mode,kind,ticket,area:area==='general'&&found?areaOf(found):area,parent_id:reply||null};
    const pending=ev.target._pending;
    entry.id=pending&&pending.data===JSON.stringify(entry)?pending.id:crypto.randomUUID();
    ev.target._pending={id:entry.id,data:JSON.stringify({...entry,id:undefined})};
    try{
      const result=await sb.from('vems_jobs').insert(entry);
      if(g!==generation)return;
      if(result.error?.code!=='23505')check(result);
      ev.target._pending=null;reply='';
      if($('vx-prompt').value.trim()===prompt)$('vx-prompt').value='';
      text('vx-msg','Dah masuk queue.');
      await poll();if(g===generation)bottom();
    }catch(err){if(g===generation)text('vx-msg','Belum dapat pengesahan. Semak mesej dan cuba lagi.')}
    finally{if(g===generation){inflight=false;$('vx-send').disabled=false}}
  });
  async function changeJob(id,act){
    const j=jobs.find(x=>x.id===id);if(!j||!connection||act==='retry'&&j.attempts>=3)return;
    const patch=act==='cancel'?{state:'cancelled',note:'Hasil lewat diabaikan. Panggilan yang sudah bermula boleh menggunakan kuota.'}:
      {state:'queued',note:'',run_after:null};
    const a=check(await sb.from('vems_jobs').update({...patch,lease:null}).eq('id',id).eq('owner_id',U.uid).eq('state',j.state).eq('updated_at',j.updated_at).select('id'));
    if(!a.length)toast('Status sudah berubah. Semak semula.');
    await poll();
  }
  function library(){
    const q=$('vx-query').value.trim().toLowerCase(),filter=$('vx-filter').value;
    const match=f=>(filter==='all'||filter===f.area)&&[f.title,f.ticket,f.revision,f.filename,areas[f.area]].join(' ').toLowerCase().includes(q);
    $('vx-newfile').hidden=!U.admin||!connection;
    text('vx-file-msg',U.admin?problem:'Bukti tiket yang dikongsi dengan pasukan');
    const rows=files.filter(match).map(f=>'<div class="vx-file"><span class="vx-symbol">'+icon(f.area)+'</span><div>'+
      btn('open',f.id,f.title,'vx-tlink')+'<small>'+e([areas[f.area],f.ticket,f.revision,f.filename.split('.').pop().toUpperCase()].filter(Boolean).join(' · '))+'</small>'+time(f.created_at)+'</div>'+
      pill(f.stage==='draft'?'Draf':'Terbit',f.stage==='draft'?'warn':'ok')+'</div>').join('');
    const proof=tk().flatMap(t=>(Array.isArray(t.bukti)?t.bukti:[]).map(b=>({t,area:areaOf(t),title:b.ref,filename:b.nota,ticket:tkey(t),at:b.masa}))).sort(order).filter(match);
    set('vx-library',(U.admin?'<div class="vx-box"><div class="vx-between"><h3>Revisi & lukisan</h3>'+btn('sync','','Segar semula','vx-inline')+'</div>'+
      (rows||empty(q||filter!=='all'?'Tiada fail sepadan.':connection?'Belum ada fail diterbitkan.':'Menunggu sambungan fail.'))+'</div>':'')+
      '<div class="vx-box"><h3>Bukti tiket</h3>'+(proof.map(b=>'<div class="vx-item">'+tLink(b.t,b.ticket+' · '+(b.title||b.filename||'Bukti'))+'<small>'+e(b.filename||'')+'</small></div>').join('')||empty('Tiada bukti sepadan.'))+'</div>');
  }
  $('vx-query').oninput=library;$('vx-filter').onchange=library;
  function upload(){
    showDlg('<h3 id="ov-t">Terbit fail dalaman</h3><form id="vx-upload"><label for="vx-title">Tajuk</label><input id="vx-title" maxlength="130" required>'+
      '<label for="vx-rev">Revisi</label><input id="vx-rev" required maxlength="30" placeholder="Contoh · R02">'+
      '<label for="vx-lane">Bidang</label><select id="vx-lane">'+options(areas)+'</select>'+
      '<label for="vx-link">Tiket</label><select id="vx-link">'+ticketOptions()+'</select>'+
      '<label for="vx-data">Fail dalaman, maksimum 20 MiB</label><input required id="vx-data" type="file" accept="'+allowed.map(x=>'.'+x).join(',')+'">'+
      '<p class="mut">Disimpan dalam ruang peribadi admin ini. Revisi terdahulu dikekalkan.</p><p id="vx-up-error" role="alert"></p><button type="submit" class="pri">Terbit</button> '+btn('close','','Batal')+'</form>');
    const form=$('vx-upload'),id=crypto.randomUUID(),g=generation;
    let saved='';
    form.onsubmit=async ev=>{
      ev.preventDefault();if(!U.admin||g!==generation)return;
      const f=$('vx-data').files[0],ext=f?.name.split('.').pop().toLowerCase();
      const title=$('vx-title').value.trim(),revision=$('vx-rev').value.trim();
      if(!f||!allowed.includes(ext)||f.size>20*1024*1024||!f.size||!title||!revision){
        text('vx-up-error','Semak tajuk, revisi, jenis dan saiz fail.');return;
      }
      const path=U.uid+'/'+id+'.'+ext;
      const record={id,title,revision,area:$('vx-lane').value,ticket:$('vx-link').value,filename:f.name,object_path:path,stage:'published'};
      form.querySelector('button').disabled=true;
      try{
        if(!saved){
          check(await sb.storage.from(bucket).upload(path,f,{upsert:false,contentType:'application/octet-stream'}));
          saved=path;form.querySelector('input[type=file]').disabled=true;
        }
        if(g!==generation)return;
        const result=await sb.from('vems_files').insert(record);
        if(result.error?.code!=='23505')check(result);
        if(g!==generation)return;
        if(form.isConnected)closeDlg();toast('Fail diterbitkan.');await poll();
      }catch(err){
        if(form.isConnected){form.querySelector('button').disabled=false;text('vx-up-error',saved?'Fail diterima. Cuba simpan butiran semula.':'Muat naik gagal. Semak akses dan sambungan.')}
      }
    };
  }
  function diagram(data){
    if(!Array.isArray(data)||!data.length)return '';
    const num=(v,m)=>Math.max(0,Math.min(m,Math.round(Number(v)||0)));
    const shapes=data.slice(0,120).map(d=>{
      const x=num(d.x,800),y=num(d.y,480),a=num(d.x2,800),b=num(d.y2,480);
      if(d.type==='line')return '<line x1="'+x+'" y1="'+y+'" x2="'+a+'" y2="'+b+'"/>';
      if(d.type==='box')return '<rect x="'+x+'" y="'+y+'" width="'+Math.max(0,a-x)+'" height="'+Math.max(0,b-y)+'" rx="4" fill="#edf6f5"/>';
      if(d.type==='circle')return '<circle cx="'+x+'" cy="'+y+'" r="'+num(d.x2,100)+'"/>';
      if(d.type==='text')return '<text x="'+x+'" y="'+y+'" stroke="none" font-family="sans-serif" font-size="15" fill="#123630">'+e(short(d.text,70))+'</text>';
      return '';
    }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520" style="background:white" class="vx-sketch" role="img" aria-label="Lakaran konsep"><g stroke="#177968" stroke-width="2" fill="none">'+shapes+'</g><text x="16" y="508" fill="#805311" font-size="13" font-family="sans-serif">VEXTRON · LAKARAN KONSEP · BUKAN UNTUK FABRIKASI ATAU PEMASANGAN</text></svg>';
  }
  async function openFile(id){
    const f=files.find(x=>x.id===id),g=generation;
    if(!f||!U.admin)return;
    clearURL();
    showDlg('<h3 id="ov-t">'+e(f.title)+'</h3><p class="mut">'+e([areas[f.area],f.ticket,f.revision,stamp(f.created_at)].filter(Boolean).join(' · '))+'</p>'+
      '<div id="vx-preview">Membuka fail…</div><div class="vx-actions" id="vx-view-actions">'+btn('close','','Tutup')+'</div>');
    const panel=$('vx-preview');
    try{
      let b,preview='',name=f.filename.replace(/[\\/:?"<>*|]/g,'_');
      const ext=name.split('.').pop().toLowerCase();
      if(f.object_path){
        if(!f.object_path.startsWith(U.uid+'/')||!allowed.includes(ext))throw Error();
        b=check(await sb.storage.from(bucket).download(f.object_path));
        const mime={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
        if(mime[ext])b=new Blob([b],{type:mime[ext]});
      }else{
        const result=check(await sb.from('vems_jobs').select('deliverable').eq('id',f.job_id).eq('owner_id',U.uid).single()).deliverable;
        const img=diagram(result.drawing),body=String(result.body||'');
        preview=img+'<pre class="vx-text">'+e(body)+'</pre>';
        b=new Blob([img||body],{type:img?'image/svg+xml':'text/plain;charset=utf-8'});
        name=f.id+(img?'.svg':'.md');
      }
      if(g!==generation||!panel.isConnected||!$('ov').classList.contains('on'))return;
      viewURL=URL.createObjectURL(b);
      if(!preview){
        if(['png','jpeg','jpg','webp'].includes(ext))preview='<img class="vx-sketch" src="'+viewURL+'" alt="Pratonton">';
        else if(ext==='pdf')preview='<iframe title="Pratonton PDF" width="100%" height="370" src="'+viewURL+'"></iframe>';
        else if(['md','txt','patch','csv','json'].includes(ext))preview='<pre class="vx-text">'+e(await b.slice(0,150000).text())+'</pre>';
        else preview=empty('Muat turun dan buka dalam perisian asal.');
      }
      if(g!==generation||!panel.isConnected)return;
      panel.innerHTML=preview;
      $('vx-view-actions').insertAdjacentHTML('afterbegin','<a class="vx-link" href="'+viewURL+'" download="'+e(name)+'">Muat turun</a>'+
        (f.stage==='draft'?btn('publish',id,'Terbit selepas semakan','pri'):'')+(f.ticket&&tk().some(t=>tkey(t)===f.ticket)?btn('ticket',f.ticket,'Buka tiket'):''));
    }catch(err){panel.textContent='Fail tidak dapat dibuka. Semak sambungan dan akses.'}
  }
  async function publish(id){
    const rows=check(await sb.from('vems_files').update({stage:'published'}).eq('owner_id',U.uid).eq('id',id).eq('stage','draft').select('id'));
    if(!rows.length)throw Error();
    closeDlg();toast('Diterbitkan dalam ruang dalaman.');await poll();
  }
  document.addEventListener('click',async ev=>{
    const b=ev.target.closest('[data-vx]');if(!b||!sb)return;
    const {vx:a,id}=b.dataset;
    if(a==='filter'){$('vx-filter').value=id;$('vx-query').value='';location.hash='fail';return}
    if(!U.admin||b.disabled)return;
    b.disabled=true;
    try{
      if(['brief','stuck','recent'].includes(a))instant(a);
      if(a==='sync')await poll();
      if(a==='older'){showCount+=10;chat()}
      if(a==='close')closeDlg();
      if(a==='upload')upload();
      if(a==='open')await openFile(id);
      if(a==='ticket'){clearURL();closeDlg();bukaTiket(id)}
      if(a==='work')workDetails(id);
      if(a==='askticket'){
        const t=tk().find(x=>tkey(x)===id);if(!t)return;
        closeDlg();location.hash='ai';reply='';chat();$('vx-area').value=areaOf(t);$('vx-ticket').value=id;
        $('vx-prompt').value='Semak tiket '+id+' dan cadangkan langkah seterusnya.';
        $('vx-prompt').focus();
      }
      if(a==='draftticket'){
        const j=jobs.find(x=>x.id===id);if(!j)return;
        bukaTiketBaru();
        $('nt-projek').value=({soft:'VEMS',farm:'V1',control:'V1'})[j.area]||'V2';
        $('nt-tajuk').value=short(j.prompt,88);
        $('nt-butiran').value=short(j.answer,1700);
        $('nt-pemilik').value=({mech:'Manu',elec:'Adam',control:'Michael',soft:'Michael',farm:'Zaim'})[j.area]||'Tom';
        $('nt-butiran').insertAdjacentHTML('beforebegin','<p class="vx-info">Semak kandungan dahulu. Tiket yang disimpan boleh dibaca oleh semua viewer.</p>');
      }
      if(a==='askwork'){
        const t=queue().find(x=>x.id===id);
        if(!t)return;
        closeDlg();location.hash='ai';reply='';chat();$('vx-area').value=areaOf(t);
        $('vx-ticket').value=t.vems&&tk().some(x=>tkey(x)===t.vems)?t.vems:'';
        $('vx-prompt').value='Ringkaskan '+t.id+' dan tindakan seterusnya. '+t.tajuk;
        $('vx-prompt').focus()
      }
      if(a==='publish')await publish(id);
      if(a==='cancel'||a==='retry')await changeJob(id,a);
      if(a==='job'){location.hash='ai';showCount=Math.max(showCount,jobs.findIndex(j=>j.id===id)+local.length+1);chat();setTimeout(()=>$('turn-'+id)?.scrollIntoView({block:'center'}),100)}
      if(a==='reply'||a==='dismiss'){
        reply=a==='reply'?id:'';
        const j=jobs.find(x=>x.id===reply);if(j){$('vx-ticket').value=j.ticket||'';$('vx-area').value=j.area||'general'}
        chat();$('vx-prompt').focus();
      }
    }catch(err){toast('Tindakan tidak disahkan. Segar semula dan semak rekod.')}
    finally{b.disabled=false}
  });
  return {start,stop,refresh,navigate,ticketTools};
};
