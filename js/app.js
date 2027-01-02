(function(){
if('scrollRestoration' in history)history.scrollRestoration='manual';
const STORE='MY_PLAN_FINAL_V1';
let plan=null, activeTab='setup', charts={}, openNodes=new Set();
const $=id=>document.getElementById(id);
const safe=s=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const pct=(a,b)=>b?Math.round((a/b)*100):0;

document.addEventListener('DOMContentLoaded', init);
function init(){
  if(window.pdfjsLib){ pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.js'; }
  plan = loadPlan(); MyPlanParser.repairMath(plan);
  for(const ch of allChapters())if(ch.description===undefined){
    ch.description=ch.topics.map(t=>t.name).join('\n');ch.legacyTopics=ch.topics.length>0;
  }
  bind();
  wire();
  renderAll();
}
function bind(){
  document
    .querySelectorAll('.tab[data-tab]')
    .forEach(btn => btn.addEventListener('click', () => showTab(btn.dataset.tab)));

  $('readPdfBtn')?.addEventListener('click', readPdf);

  $('pdfFile')?.addEventListener('change', () => {
    const f = $('pdfFile')?.files?.[0];
    setStatus(f ? `PDF selected: ${f.name}. Click Check syllabus to continue.` : 'Choose a PDF first.');
  });

  $('exportPdfBtn')?.addEventListener('click', exportPdfReport);
  $('addExamBtn')?.addEventListener('click', () => openExamModal());

  $('resetProgressBtn')?.addEventListener('click', resetProgress);
  $('resetPerformanceBtn')?.addEventListener('click', resetPerformance);
  $('resetAllBtn')?.addEventListener('click', resetAll);

  $('searchInput')?.addEventListener('input', renderTracker);
  $('filterSelect')?.addEventListener('change', renderTracker);

  $('expandAllBtn')?.addEventListener('click', () => {
    document.querySelectorAll('.node').forEach(n => {
      n.classList.add('open');
      if(n.dataset.nodeId) openNodes.add(n.dataset.nodeId);
    });
  });

  $('collapseAllBtn')?.addEventListener('click', () => {
    document.querySelectorAll('.node').forEach(n => {
      n.classList.remove('open');
      if(n.dataset.nodeId) openNodes.delete(n.dataset.nodeId);
    });
  });

$('confirmSaveParse').onclick=commitDraft; $('cancelParse').onclick=cancelDraft;











  $('modalClose')?.addEventListener('click', closeModal);
  $('modalSave')?.addEventListener('click', saveModal);
  $('modalDelete')?.addEventListener('click', deleteModalTarget);

  $('examCancel')?.addEventListener('click', closeExamModal);
  $('examSave')?.addEventListener('click', saveExamModal);

  $('editModal')?.addEventListener('click', e => {
    if(e.target === $('editModal')) closeModal();
  });

  $('examModal')?.addEventListener('click', e => {
    if(e.target === $('examModal')) closeExamModal();
  });

  document.addEventListener('keydown', e => {
    if(e.key === 'Escape'){
      closeModal();
      closeExamModal();
      closeStatusModal();
      $('parseReview')?.classList.add('hidden');
    }
  });

  buildStatusModal();
}
function emptyPlan(){ return {version:'MY_PLAN_1', createdAt:new Date().toISOString(), learnerName:'', syllabus:{title:'',source:'',subjects:[]}, progress:{topics:{}, notes:{}}, performance:{exams:[]}}; }
const LIB='MY_PLAN_COLLECTION_V1';
let book,stored,creating=false;
function persist(next){
 const json=JSON.stringify(next);
 try{
   if(localStorage.getItem(LIB)!==stored)throw new Error('Another tab changed your plans. Reload this tab before editing.');
   localStorage.setItem(LIB,json);
 }catch(e){
   alert(e.message.startsWith('Another tab')?e.message:'This change was not saved. Check your browser storage and download a backup.');
   throw e
 }
 stored=json;book=next
}
function loadPlan(){
 stored=localStorage.getItem(LIB);
 if(stored!==null)book=JSON.parse(stored);
 else{
   book={format:'MyPlanCollection1',active:0,plans:[]};
   const old=JSON.parse(localStorage.getItem(STORE)||'null');
   if(old?.syllabus?.subjects?.length){
     old.progress??={topics:{},notes:{}};old.performance??={exams:[]};
     old.syllabus.title=old.syllabus.title||'My syllabus';
     book.plans.push(old);persist(book);
     localStorage.removeItem(STORE)
   }
 }
 return book.plans[book.active]||emptyPlan()
}
function save(){if(book.plans.length)persist(book)}
function uniqueName(name,plans=book.plans){
 const base=String(name||'').trim()||'My syllabus';let candidate=base,i=2;
 while(plans.some(p=>p.syllabus.title.trim().toLowerCase()===candidate.toLowerCase()))candidate=base+' ('+(i++)+')';
 return candidate
}
function refreshList(){
 const select=$('switchPlan');
 select.replaceChildren(...book.plans.map((p,i)=>new Option(p.syllabus.title,String(i))));
 select.value=String(book.active);
 $('planBar').hidden=!book.plans.length;
 $('managePlan').hidden=!book.plans.length;
 $('renameTitle').value=plan.syllabus.title;$('ownerName').value=plan.learnerName||'';
 $('backup').disabled=!book.plans.length;
 $('resetAllBtn').disabled=!book.plans.length;
}
function discard(){
 return !(creating||draft)||confirm('Leave this unfinished plan? Your saved plans will stay unchanged.')
}
function wirePlans(){
 refreshList();
 $('switchPlan').onchange=e=>{
   const active=Number(e.target.value);
   if(!discard()){refreshList();return}
   persist({...book,active});location.reload();
 };
 $('newPlan').onclick=()=>{
   creating=true;showTab('setup');renderSetupState();
   $('uploadPane').scrollIntoView({block:'center'});$('studentName').focus({preventScroll:true})
 };
 $('cancelNew').onclick=()=>{if(discard())location.reload()};
 $('renamePlan').onclick=()=>{
   const name=$('renameTitle').value.trim();
   if(!name||name!==uniqueName(name,book.plans.filter(x=>x!==plan)))return alert('Choose a different, non-empty plan name.');
   plan.learnerName=$('ownerName').value.trim();plan.syllabus.title=name;save();refreshList();renderAll();$('renameMsg').textContent='Changes saved.'
 };
 $('backup').onclick=()=>download(book,'My-Plan-Backup.json');
 $('restore').onchange=async e=>{
   try{
     const file=e.target.files[0];if(!file)return;
     const data=JSON.parse(await file.text());
     const additions=data.format==='MyPlanCollection1'?data.plans:[data];
     if(!Array.isArray(additions)||!additions.length)throw Error();
     const plans=book.plans.slice();
     for(const p of additions){
       if(!p.progress?.topics||!Array.isArray(p.syllabus.subjects)||!p.syllabus.subjects.length)throw Error();
       const ids=new Set();
       function check(x){if(typeof x.name!=='string'||typeof x.id!=='string'||!/^[a-z0-9_-]+$/i.test(x.id)||ids.has(x.id))throw Error();ids.add(x.id)}
       p.syllabus.subjects.forEach(s=>{check(s);s.chapters.forEach(c=>{check(c);c.topics.forEach(check)})});
       p.performance??={exams:[]};
       p.performance.exams.forEach(x=>{if(!x.scores||typeof x.date!=='string'||typeof x.id!=='string')throw Error()});
       p.syllabus.title=uniqueName(p.syllabus.title,plans);plans.push(p)
     }
     if(!discard()||!confirm('Add '+additions.length+' saved plan(s)? Matching names will get a number. Existing plans stay unchanged.'))return;
     const index=Number.isInteger(data.active)&&data.active>=0&&data.active<additions.length?data.active:0;
     persist({...book,plans,active:book.plans.length+index});location.reload()
   }catch{alert('Restore did not complete. Check your backup and browser storage.')}finally{e.target.value=''}
 };
}
function resetAll(){
 if(!book.plans.length||!discard()||!confirm('Delete “'+plan.syllabus.title+'” and its ratings, notes and scores from this browser? Other plans will stay unchanged.'))return;
 const plans=book.plans.filter((_,i)=>i!==book.active);
 persist({...book,plans,active:Math.max(0,book.active-1)});location.reload()
}
function setStatus(msg){ $('status').textContent=msg; }
async function readPdf(){
  if(draft)cancelDraft();const file=$('pdfFile').files[0];
  if(!file){ setStatus('Choose a PDF first.'); return; }
  try{
    setStatus('Reading PDF. Please wait...');
    $('readPdfBtn').disabled=true;
    const parsed = await MyPlanParser.parsePdfFile(file);
    draft=parsed;
    if(!draft.syllabus.subjects.length){draft=null;throw Error('No subjects found')}
    preview();








  }catch(err){
    console.error(err);
    setStatus('Could not read this PDF: ' + (err && err.message ? err.message : 'unknown error') + '. Use a text-based PDF or select Type my syllabus.');
  }finally{ $('readPdfBtn').disabled=false; }
}
/*function importJsonFile(e){
  const file=e.target.files[0]; if(!file) return;
  const reader=new FileReader();
  reader.onload=ev=>{
    try{
      const imported=JSON.parse(ev.target.result);
      plan=MyPlanParser.normalizeImport(imported,file.name);
      if(!plan.performance) plan.performance={exams: imported.performance?.exams || imported.exams || []};
      plan.learnerName = $('studentName').value.trim() || plan.learnerName || '';
      $('studentName').value = plan.learnerName || '';
      save(); renderAll(); showTab('tracker'); setStatus(`Imported JSON: ${file.name}`);
    }catch(err){ console.error(err); setStatus('This JSON format is not supported.'); alert('This JSON format is not supported.'); }
  };
  reader.readAsText(file);
}*/
function renderAll(){ renderHeader(); renderSetupState(); renderTracker(); renderProgress(); renderPerformance(); renderReview(); renderSettings(); }
function renderHeader(){
 const who=String(plan?.learnerName||'').trim();
 $('welcome').textContent=who?'Hello, '+who+'!':'Choose what to learn next.';
 if(!creating)$('studentName').value=plan?.learnerName||''; }
function renderSetupState(){
  const has=hasSyllabus();
  $('endNew').hidden=!creating;
  $('uploadPane').classList.toggle('hidden',has&&!creating&&!draft);
  document.querySelectorAll('.tabs [data-tab]').forEach(b=>b.classList.toggle('hidden',!has&&!['setup','settings'].includes(b.dataset.tab)));
  $('emptyMessage').classList.toggle('hidden',has);
  $('loadedMessage').classList.toggle('hidden',!has);
  if(has){ const c=countAll(); $('loadedMessage').innerHTML=`<b>${safe(plan.syllabus.title||'Loaded syllabus')}</b><br>${c.subjects} subjects • ${coverage().total} chapters`; }
}
function showTab(tab){
  if(!tab) return;
  activeTab = tab;
  $('parseReview').classList.toggle('hidden',tab!=='setup'||!draft);

  document
    .querySelectorAll('.tab[data-tab]')
    .forEach(b => b.classList.toggle('active', b.dataset.tab === tab));

  document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
  $('setupCard')?.classList.add('hidden');

  const target = tab === 'setup' ? $('setupCard') : $(tab + 'View');
  target?.classList.remove('hidden');

  if(tab === 'progress') renderProgress();
  document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false'));
  if(tab === 'review') renderReview();
  if(tab === 'performance') renderPerformance();
  if(tab === 'tracker') renderTracker();

  requestAnimationFrame(() => {
    if(window.scrollY>document.querySelector('header').offsetHeight) document.querySelector('main')?.scrollIntoView({
      behavior:'smooth',
      block:'start'
    });
  });
}
function hasSyllabus(){ return !!(plan?.syllabus?.subjects?.length); }
function countAll(subject){
  const subjects=subject?[subject]:(plan?.syllabus?.subjects||[]); let chapters=0, topics=0, done=0;
  subjects.forEach(s=>(s.chapters||[]).forEach(c=>{chapters++; (c.topics||[]).forEach(t=>{topics++; if(isDone(t.id)) done++;});}));
  return {subjects:subjects.length, chapters, topics, done, pending:topics-done, percent:pct(done,topics)};
}
function topicRecord(id){ return plan?.progress?.topics?.[id] || {}; }
function isDone(id){ const r=topicRecord(id); return !!r.done || r.state==='Well Prepared' || r.state==='Prepared'; }
function hasStatus(id){ const r=topicRecord(id); return !!(r.state || r.done); }
function setDone(id,done){ if(!plan.progress) plan.progress={topics:{},notes:{}}; if(!plan.progress.topics) plan.progress.topics={}; plan.progress.topics[id]={...(plan.progress.topics[id]||{}), done, state: done ? 'Well Prepared' : '', updatedAt:new Date().toISOString()}; }
function setTopicState(id,state,note=''){ if(!plan.progress) plan.progress={topics:{},notes:{}}; if(!plan.progress.topics) plan.progress.topics={}; plan.progress.topics[id]={...(plan.progress.topics[id]||{}), state, note, done:(state==='Well Prepared'||state==='Prepared'), updatedAt:new Date().toISOString()}; }
function stateClass(state){ return ({'Well Prepared':'state-well','Prepared':'state-prepared','Preparing':'state-preparing','Yet to Prepare':'state-not'}[state] || 'state-empty'); }






function renderTracker(){
  const root=$('treeRoot');
  if(!hasSyllabus()){ root.innerHTML='<div class="empty">Upload a PDF to see the hierarchy.</div>'; return; }
  const q=($('searchInput').value||'').toLowerCase().trim(), filter=$('filterSelect').value;
  root.innerHTML='';
  const selected=plan.syllabus.subjects.find(s=>s.id===scope);
  if(selected){
    const clear=document.createElement('button');clear.className='btn soft small';clear.textContent=selected.name+' · Show all subjects ×';
    clear.onclick=()=>{scope='';renderTracker()};root.append(clear)
  }
  plan.syllabus.subjects.forEach(subject=>{
    if(selected&&selected!==subject)return;
    const subjectEl=subjectNode(subject,q,filter);
    if(subjectEl) root.appendChild(subjectEl);
  });
  if(!root.querySelector('.node')) root.insertAdjacentHTML('beforeend','<div class="empty">No matching item found.</div>');
  if(q||filter!=='all')root.querySelectorAll('.node').forEach(n=>n.classList.add('open'));
  renderSetupState(); renderProgressBarsMini();
}
function subjectNode(subject,q,filter){
  const children=[]; (subject.chapters||[]).forEach(ch=>{const n=chapterNode(subject,ch,q,filter); if(n) children.push(n);});
  if(!children.length&&(q||filter!=='all'))return null;
  children.unshift(addButton('Add chapter or section',()=>addContent(subject)));
  const c=countAll(subject);
  const node=makeNode('subject', subject.name, `${c.done}/${c.topics} prepared`, children, `<button class="btn small ghost" data-edit-subject="${subject.id}">Edit</button><button class="btn small warn" data-delete-subject="${subject.id}">Delete</button>`, subject.id);
  decorate(node,allChapters(subject),null,subject);
  node.querySelector('[data-edit-subject]')?.addEventListener('click',e=>{e.stopPropagation(); openModal('subject', subject.id);});
  node.querySelector('[data-delete-subject]')?.addEventListener('click',e=>{e.stopPropagation(); deleteSubject(subject.id);});
  return node;
}
function chapterNode(subject,ch,q,filter){
 const hay=[subject.name,ch.name,ch.description,...ch.topics.map(t=>t.name)].join(' ').toLowerCase();
 if((q&&!hay.includes(q))||(filter!=='all'&&level(ch)!==filter))return null;
 const body=document.createElement('div');body.className='chapterBody';
 if(ch.description){
   const p=document.createElement('p');p.textContent=ch.description;body.append(p)
 }
 const controls=document.createElement('div');controls.className='actions';
 const rate=document.createElement('button');rate.className='btn primary small';
 rate.textContent=level(ch)===levels[4]?'Rate chapter':'Update chapter rating';
 rate.onclick=()=>openStatusModal('chapter',ch.id);
 controls.append(rate,addButton('Add topic',()=>addContent(subject,ch)));body.append(controls);
 if(ch.topics.length){
   const optional=document.createElement('details');optional.className='fold';
   optional.open=openedTopics.has(ch.id)||!!q;
   optional.ontoggle=()=>{if(optional.isConnected){if(optional.open)openedTopics.add(ch.id);else openedTopics.delete(ch.id)}};
   optional.innerHTML='<summary>My topics ('+ch.topics.length+')</summary><small>These ratings are separate from your chapter rating.</small>';
   ch.topics.forEach(t=>optional.append(topicRow(t)));body.append(optional)
 }
 const node=makeNode('chapter',ch.name,'',[body],'<button class="btn small ghost" data-edit-ch>Edit</button>',ch.id);
 decorate(node,[ch],ch);
 node.querySelector('[data-edit-ch]').onclick=e=>{e.stopPropagation();openModal('chapter',ch.id)};
 return node
}
const openedTopics=new Set();
function makeNode(type,title,meta,children,actions='',id=''){
  const div=document.createElement('div'); div.className=`node ${type==='chapter'?'chapter':''}`;
  if(id) div.dataset.nodeId=id;
  if(id && openNodes.has(id)) div.classList.add('open');
  div.innerHTML=`<div class="node-head"><span class="chev">▶</span><span class="node-title">${safe(title)}</span><span class="node-meta">${safe(meta)}</span><span class="actions">${actions}</span></div><div class="node-children"></div>`;
  div.querySelector('.node-head').addEventListener('click',()=>{div.classList.toggle('open'); if(id){ if(div.classList.contains('open')) openNodes.add(id); else openNodes.delete(id); }});
  const head=div.querySelector('.node-head'),toggle=head.querySelector('.chev');
  toggle.tabIndex=0;toggle.role='button';toggle.ariaLabel='Expand or collapse '+title;
  toggle.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();head.click()}};
  const tools=head.querySelector('.actions');if(tools&&tools.children.length>1){
    const more=document.createElement('button');more.className='btn ghost small';more.textContent='Options';tools.before(more);tools.classList.add('hidden');
    more.onclick=e=>{e.stopPropagation();tools.classList.toggle('hidden')};
  }
  const box=div.querySelector('.node-children'); children.forEach(c=>box.appendChild(c)); return div;
}
function topicRow(t){
  const r=topicRecord(t.id), label=level(t);
  const row=document.createElement('div'); row.className='topic-row';
  row.innerHTML=`<button class="status-dot ${stateClass(label)}" title="${safe(label)}"></button><span class="topic-name">${safe(t.name)}</span><span class="state-label tag t${levels.indexOf(label)}">${safe(label)}</span><span class="topic-actions"><button class="btn small ghost" data-edit-topic>Edit</button></span>`;
  row.addEventListener('click',()=>openStatusModal('topic',t.id));

  row.querySelector('[data-edit-topic]').addEventListener('click',e=>{e.stopPropagation(); openModal('topic',t.id);});
  if(t.name.length>1){
   const split=document.createElement('button');split.className='btn small ghost';split.textContent='Split';split.onclick=e=>{e.stopPropagation();splitItem(t)};row.querySelector('.topic-actions').append(split)
  }
  return row;
}
function deleteSubject(subjectId){if(plan.syllabus.subjects.length===1)return alert('Keep at least one subject. To delete this plan, use Settings.'); const s=findSubject(subjectId); if(!s)return; if(!confirm(`Delete ${s.name}? This removes the subject and its progress.`))return; const ids=new Set(s.chapters.map(c=>c.id)); (s.chapters||[]).forEach(c=>(c.topics||[]).forEach(t=>ids.add(t.id))); plan.syllabus.subjects=plan.syllabus.subjects.filter(x=>x.id!==subjectId); ids.forEach(id=>delete plan.progress.topics[id]); save(); renderAll(); setStatus('Subject deleted.'); }
















function subjectNames(){ return (plan?.syllabus?.subjects||[]).map(s=>s.name); }
function exams(){ if(!plan.performance) plan.performance={exams:[]}; if(!plan.performance.exams) plan.performance.exams=[]; return plan.performance.exams; }
function examPercent(score){ const o=Number(score?.obtained), t=Number(score?.total); return t>0 && isFinite(o) ? Math.round((o/t)*100) : null; }
function examOverallPercent(exam){ let got=0,total=0; Object.values(exam.scores||{}).forEach(sc=>{ const o=Number(sc.obtained), t=Number(sc.total); if(isFinite(o)&&isFinite(t)&&t>0){got+=o; total+=t;} }); return total?Math.round((got/total)*100):null; }
function renderPerformance(){
  const box=$('performanceContent'); if(!box) return;
  if(!hasSyllabus()){ box.innerHTML='<div class="empty">Upload a syllabus first. Subjects for marks will appear automatically.</div>'; return; }
  const list=exams();
  const subjects=subjectNames();
  if(!list.length){ box.innerHTML=`<div class="empty">No examinations added yet.<br><br><button class="btn primary" onclick="MyPlanApp.openExamModal()">Add examination</button></div>`; return; }
  const latest=list[list.length-1];
  const latestRows=subjects.map(sub=>({subject:sub, percent:examPercent(latest.scores?.[sub])})).filter(x=>x.percent!==null);
  const overallRows=list.map(ex=>({exam:ex.name, percent:examOverallPercent(ex)})).filter(x=>x.percent!==null);
  box.innerHTML=`<div class="grid3"><div class="mini-stat"><b>${list.length}</b><span class="muted">Examinations</span></div><div class="mini-stat"><b>${examOverallPercent(latest)??'-'}%</b><span class="muted">Latest overall</span></div><div class="mini-stat"><b>${safe(latest.name)}</b><span class="muted">Latest exam</span></div></div><div class="performance-controls"><label><b>View subject trend</b><select class="input" id="performanceSubjectSelect"><option value="__all__">Overall trend</option>${subjects.map(s=>`<option value="${safe(s)}">${safe(s)}</option>`).join('')}</select></label></div><div class="chart-grid" style="margin-top:18px"><div class="chart-card"><canvas id="examTrendChart"></canvas></div><div class="chart-card"><canvas id="examLatestChart"></canvas></div></div><div class="exam-list">${list.slice().reverse().map(examCard).join('')}</div>`;
  $('performanceSubjectSelect')?.addEventListener('change', drawPerformanceCharts);
  box.querySelectorAll('[data-edit-exam]').forEach(b=>b.addEventListener('click',()=>openExamModal(b.dataset.editExam)));
  box.querySelectorAll('[data-delete-exam]').forEach(b=>b.addEventListener('click',()=>deleteExam(b.dataset.deleteExam)));
  drawPerformanceCharts();
}
function examCard(ex){ const overall=examOverallPercent(ex); const rows=Object.entries(ex.scores||{}).filter(([_,v])=>examPercent(v)!==null).map(([s,v])=>`<span class="pill">${safe(s)}: ${safe(v.obtained)}/${safe(v.total)} (${examPercent(v)}%)</span>`).join(' '); return `<div class="review-card"><p>${safe(ex.lesson)}</p><div class="toolbar" style="margin:0"><div><b>${safe(ex.name)}</b><div class="muted">${safe(ex.date||'No date')} • Overall ${overall??'-'}%</div></div><div class="actions"><button class="btn small ghost" data-edit-exam="${safe(ex.id)}">Edit</button><button class="btn small warn" data-delete-exam="${safe(ex.id)}">Delete</button></div></div><div style="margin-top:10px">${rows||'<span class="muted">No marks entered.</span>'}</div></div>`; }
function drawPerformanceCharts(){
  if(!window.Chart || !$('examTrendChart') || !$('examLatestChart')) return;
  charts.examTrend?.destroy?.(); charts.examLatest?.destroy?.();
  const list=exams(); const selected=$('performanceSubjectSelect')?.value || '__all__';
  const trend=list.map(ex=>({label:ex.name, percent:selected==='__all__'?examOverallPercent(ex):examPercent(ex.scores?.[selected])})).filter(x=>x.percent!==null);
  charts.examTrend=new Chart($('examTrendChart'),{type:'line',data:{labels:trend.map(x=>x.label),datasets:[{label:selected==='__all__'?'Overall %':selected+' %',data:trend.map(x=>x.percent),borderColor:'#4bc2c4',backgroundColor:'rgba(75,194,196,.12)',tension:.25,fill:true,pointRadius:4}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},title:{display:true,text:selected==='__all__'?'Overall performance trend':selected+' performance trend'}},scales:{y:{beginAtZero:true,max:100,ticks:{callback:v=>v+'%'}}}}});
  const latest=list[list.length-1], latestRows=subjectNames().map(sub=>({subject:sub, percent:examPercent(latest.scores?.[sub])})).filter(x=>x.percent!==null);
  charts.examLatest=new Chart($('examLatestChart'),{type:'bar',data:{labels:latestRows.map(x=>x.subject),datasets:[{label:'Score %',data:latestRows.map(x=>x.percent),backgroundColor:'#ee4977'}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},title:{display:true,text:'Latest exam by subject'}},scales:{y:{beginAtZero:true,max:100,ticks:{callback:v=>v+'%'}}}}});
}
function openExamModal(id=''){
  if(!hasSyllabus()){ alert('Upload a syllabus first.'); return; }
  $('lesson').value=exams().find(x=>x.id===id)?.lesson||'';
  const ex=id?exams().find(x=>x.id===id):null;
  $('examEditId').value=id||''; $('examModalTitle').textContent=ex?'Edit examination':'Add examination'; $('examName').value=ex?.name||''; $('examDate').value=ex?.date||new Date().toISOString().slice(0,10);
  $('examSubjectRows').innerHTML=subjectNames().map(sub=>{const sc=ex?.scores?.[sub]||{}; return `<div class="exam-row" data-subject="${safe(sub)}"><div class="exam-subject-name">${safe(sub)}</div><input class="input" type="number" min="0" step="0.01" placeholder="Scored" data-role="obtained" value="${safe(sc.obtained??'')}"><input class="input" type="number" min="0" step="0.01" placeholder="Total" data-role="total" value="${safe(sc.total??'')}"></div>`;}).join('');
  $('examModal').classList.remove('hidden');
}
function closeExamModal(){ $('examModal')?.classList.add('hidden'); }
function saveExamModal(){
  const name=$('examName').value.trim(); if(!name){ alert('Enter examination name.'); return; }
  const id=$('examEditId').value || 'exam_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,7);
  const scores=Object.create(null);let invalid=false;
  document.querySelectorAll('#examSubjectRows .exam-row').forEach(row=>{
    const sub=row.dataset.subject || row.querySelector('.exam-subject-name')?.textContent?.trim();
    const o=row.querySelector('[data-role="obtained"]')?.value;
    const t=row.querySelector('[data-role="total"]')?.value;
    if(o===''&&t==='')return;if(o===''||!(+t>0)||+o>+t)invalid=true;else scores[sub]={obtained:+o,total:+t};
  });
  if(invalid||!Object.keys(scores).length){
    alert('Enter both marks and total for each attempted subject. Marks cannot exceed the total.');
    return;
  }
  const exam={lesson:$('lesson').value,id,name,date:$('examDate').value,scores,updatedAt:new Date().toISOString()};
  const list=exams(); const idx=list.findIndex(x=>x.id===id); if(idx>=0) list[idx]=exam; else list.push(exam); list.sort((a,b)=>a.date.localeCompare(b.date));
  save(); closeExamModal(); renderPerformance(); showTab('performance'); setStatus('Examination saved.');
}
function deleteExam(id){ const ex=exams().find(x=>x.id===id); if(!ex)return; if(!confirm(`Delete ${ex.name}?`))return; plan.performance.exams=exams().filter(x=>x.id!==id); save(); renderPerformance(); }
function resetPerformance(){ if(!confirm('Reset test scores for the current plan? Syllabus and topic progress will remain.'))return; plan.performance={exams:[]}; save(); renderPerformance(); setStatus('Performance history reset.'); }
function exportPerformance(){ download({learnerName:plan.learnerName||'', syllabusTitle:plan.syllabus?.title||'', exams:exams()}, 'my-plan-performance.json'); }

function renderSettings(){
  $('settingsSummary').innerHTML=hasSyllabus()?`${safe(plan.syllabus.title)} • ${coverage().total} chapters`:'No syllabus loaded';
}

function buildStatusModal(){
  if($('statusModal')) return;
  const div=document.createElement('div');
  div.id='statusModal'; div.className='modal-backdrop hidden';
  div.innerHTML=`<div class="modal gentle-modal"><div class="modal-head gentle"><h2 id="statusModalTitle" style="margin:0">How prepared are you?</h2><p id="statusModalSub" style="margin:6px 0 0;opacity:.8"></p></div><div class="modal-body"><div class="state-grid"><button class="state" data-state="Well Prepared"><span class="status-dot state-well"></span><b>Well Prepared</b><small>I can explain it and answer without help.</small></button><button class="state" data-state="Prepared"><span class="status-dot state-prepared"></span><b>Prepared</b><small>I understand it and need more practice.</small></button><button class="state" data-state="Preparing"><span class="status-dot state-preparing"></span><b>Preparing</b><small>I am working on it.</small></button><button class="state" data-state="Yet to Prepare"><span class="status-dot state-not"></span><b>Yet to Prepare</b><small>I need to start or relearn this.</small></button><button class="state" data-state="Not Assessed">Clear my assessment</button></div><details id="reflectionNote" class="note-label"><summary>Add a reflection (optional)</summary><textarea class="input" id="statusNote" rows="3" placeholder="How do I know? What will I try next?"></textarea></details></div><div class="modal-foot"><button class="btn primary" id="applyState">Save</button><button class="btn ghost" id="statusCancel">Cancel</button></div></div>`;
  document.body.appendChild(div);
  $('statusCancel').addEventListener('click',closeStatusModal);
}
function openStatusModal(type,id){
  const target=type==='chapter'?findChapter(id):findTopic(id); if(!target)return;
  $('statusModal').dataset.type=type; $('statusModal').dataset.id=id;
  $('statusModalTitle').textContent= type==='chapter' ? 'Set this chapter status' : 'How prepared are you?';
  $('statusModalSub').textContent= target.name;
  $('statusNote').value = topicRecord(id).note||'';
  $('reflectionNote').open=!!$('statusNote').value;
  $('reflectionNote').querySelector('summary').textContent=$('statusNote').value?'My reflection':'Add a reflection (optional)';
  $('statusModal').querySelector('.modal-body').scrollTop=0;
  const choices=document.querySelectorAll('#statusModal .state');
  let pick=level(target);
  function highlight(){choices.forEach(b=>{b.classList.toggle('selected',b.dataset.state===pick);b.setAttribute('aria-pressed',String(b.dataset.state===pick))});}
  choices.forEach(b=>b.onclick=()=>{pick=b.dataset.state;highlight()});highlight();
  $('applyState').onclick=()=>{if(!pick)return alert('Choose a status');saveStatusChoice(pick==='Not Assessed'?'':pick)};
  $('statusModal').classList.remove('hidden');
}
function closeStatusModal(){ $('statusModal')?.classList.add('hidden'); }
function saveStatusChoice(state){
  const type=$('statusModal').dataset.type, id=$('statusModal').dataset.id, note=$('statusNote').value.trim();
  setTopicState(id,state,note); save(); renderAll();
  closeStatusModal();
}

function openModal(type,id){
  const target = type==='subject'?findSubject(id):type==='chapter'?findChapter(id):findTopic(id);
  if(!target)return;
  $('editDescription').hidden=type!=='chapter';$('chapterDescription').value=target.description||'';
  $('modalTitle').textContent=`Edit ${type}`; $('modalName').value=target.name; $('modalType').value=type; $('modalId').value=id; $('editModal').classList.remove('hidden');
}
function closeModal(){ $('editModal')?.classList.add('hidden'); }
function saveModal(){ const type=$('modalType').value,id=$('modalId').value,name=$('modalName').value.trim(); if(!name)return; const target=type==='subject'?findSubject(id):type==='chapter'?findChapter(id):findTopic(id); if(target){target.name=name;if(type==="chapter")target.description=$("chapterDescription").value.trim(); save(); renderAll(); closeModal();} }
function deleteModalTarget(){
  const type=$('modalType').value,id=$('modalId').value; if(!confirm(`Delete this ${type}?`))return;
  if(type==='subject') deleteSubject(id);
  if(type==='chapter'){ plan.syllabus.subjects.forEach(s=>{s.chapters=s.chapters.filter(c=>{ if(c.id===id){delete plan.progress.topics[id];c.topics.forEach(t=>delete plan.progress.topics[t.id]); return false;} return true;});}); save(); renderAll(); }
  if(type==='topic'){ plan.syllabus.subjects.forEach(s=>s.chapters.forEach(c=>{c.topics=c.topics.filter(t=>t.id!==id); delete plan.progress.topics[id];})); save(); renderAll(); }
  closeModal();
}
function resetProgress(){ if(!confirm('Reset ratings and notes for this plan? Syllabus will remain.'))return; plan.progress={topics:{},notes:{}}; save(); renderAll(); }
function exportSyllabus(){ if(!hasSyllabus())return alert('No syllabus loaded.'); download(plan.syllabus, 'my-plan-syllabus.json'); }
function exportProfile(){ download(plan, 'my-plan-profile.json'); }
function download(obj,name){ const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=name; a.click(); URL.revokeObjectURL(url); }
function exportPdfReport(){
  if(!hasSyllabus()) return alert('No syllabus loaded.');
  const c=countAll(); $('reportName').textContent=plan.learnerName||'Learner'; $('reportDate').textContent=new Date().toLocaleString(); $('reportTitle').textContent=plan.syllabus.title||'My Plan'; $('reportOverall').textContent=`${coverage().label} · ${coverage().detail} | ${summary(allChapters())}`;
  const rows=$('reportRows'); rows.innerHTML='';
  plan.syllabus.subjects.forEach(s=>{const r=countAll(s); const div=document.createElement('div'); div.className='report-row'; div.innerHTML=`<div><b>${safe(s.name)}</b><br>${coverage(s).label} · ${coverage(s).detail}<br><span>${summary(allChapters(s))}</span></div>`; rows.appendChild(div);});
  const tpl=$('pdfTemplate'); tpl.classList.remove('hidden'); html2pdf().set({margin:10,filename:`My_Plan_${(plan.learnerName||'Progress').replace(/\W+/g,'_')}.pdf`,image:{type:'jpeg',quality:.98},html2canvas:{scale:2,useCORS:true},jsPDF:{unit:'mm',format:'a4',orientation:'portrait'}}).from(tpl).save().then(()=>tpl.classList.add('hidden'));
}
function findSubject(id){return plan.syllabus.subjects.find(s=>s.id===id)}
function findChapter(id){let out=null; plan.syllabus.subjects.some(s=>(out=s.chapters.find(c=>c.id===id))); return out;}
function findTopic(id){let out=null; plan.syllabus.subjects.some(s=>s.chapters.some(c=>(out=c.topics.find(t=>t.id===id)))); return out;}
let draft=null;
const levels=['Well Prepared','Prepared','Preparing','Yet to Prepare','Not Assessed'];

function level(t){
 const r=topicRecord(t.id);
 return r.state==='Not Prepared'?levels[3]:r.state||(r.done?levels[0]:levels[4]);
}
function allChapters(s){return (s?[s]:plan.syllabus.subjects).flatMap(x=>x.chapters)}
function totals(ts){return levels.map(l=>ts.filter(t=>level(t)===l).length)}
function summary(ts){return totals(ts).map((n,i)=>levels[i]+' '+n).join(' · ')}
function addButton(label,action){
 const b=document.createElement('button');
 b.type='button';b.className='btn small soft insertItem';b.textContent='+ '+label;
 b.onclick=action;return b;
}
function addContent(subject,chapter){
 const dialog=document.createElement('dialog');
 dialog.className='addContent';dialog.setAttribute('aria-labelledby','newHeading');
 dialog.innerHTML=`<form><h2 id="newHeading">Add ${!subject?'subject':!chapter?'chapter or section':'topics'}</h2>
 <p class="muted">${[subject,chapter].filter(Boolean).map(x=>safe(x.name)).join(' › ')}</p>
 ${subject?'':'<label>Subject name<input class="input" name="subject" required placeholder="Enter subject name"></label>'}
 ${chapter?'':'<label>Chapter or section name<input class="input" name="chapter" required placeholder="Enter chapter or section name"></label>'}
 <label>${chapter?"Topics · one per line":"Chapter description (optional)"}<textarea class="input" name="topics" rows="4" placeholder="Type or paste here" ${chapter?'required':''}></textarea></label>
 <small>${chapter?'New topics start as Not Assessed.':'Add individual topics later if you wish.'}</small>
 <p role="alert"></p><div class="actions"><button type="button" class="btn ghost">Cancel</button><button class="btn primary" type="submit">Add to syllabus</button></div></form>`;
 const form=dialog.querySelector('form'),fields=form.elements;
 dialog.querySelector('.ghost').onclick=()=>dialog.close();
 dialog.onclose=()=>dialog.remove();
 form.onsubmit=e=>{
   e.preventDefault();
   const warn=msg=>dialog.querySelector('[role=alert]').textContent=msg;
   const key=v=>v.trim().replace(/\s+/g,' ').toLowerCase();
   const duplicate=(list,value)=>list.some(x=>key(x.name)===key(value));
   const entry=name=>({name:name.trim(),id:crypto.randomUUID()});
   const s=subject||{...entry(fields.subject.value),chapters:[]};
   const c=chapter||{...entry(fields.chapter.value),topics:[]};
   if(!s.name||!c.name)return warn('Please enter a name.');
   if(!subject&&duplicate(plan.syllabus.subjects,s.name))return warn('That subject already exists. Open it to add a chapter.');
   if(!chapter&&duplicate(s.chapters,c.name))return warn('That section already exists. Open it to add topics.');
   if(!chapter)c.description=fields.topics.value.trim();
   const topics=!chapter?[]:fields.topics.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(entry);
   if(chapter&&!topics.length)return warn('Enter at least one topic.');
   const seen=new Set(c.topics.map(t=>key(t.name)));
   for(const t of topics){
     if(seen.has(key(t.name)))return warn('Repeated topic — '+t.name);
     seen.add(key(t.name));
   }
   if(!subject)plan.syllabus.subjects.push(s);
   if(!chapter)s.chapters.push(c);
   const oldLength=c.topics.length;
   c.topics.push(...topics);
   try{save()}catch{
     c.topics.length=oldLength;if(!chapter)s.chapters.pop();if(!subject)plan.syllabus.subjects.pop();
     return warn('Could not save. Check available browser storage.');
   }
   openNodes.add(s.id);openNodes.add(c.id);openedTopics.add(c.id);
   scope='';$('filterSelect').value='all';$('searchInput').value='';
   dialog.close();renderAll();
   const node=$('treeRoot').querySelector('[data-node-id="'+c.id+'"]');
   const target=node?.querySelectorAll('.topic-row')[oldLength]||node;
   if(target){target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'center'})}
 };
 document.body.append(dialog);dialog.showModal();
}

function inputMethods(){
 const mode=manual=>{
   if(draft)cancelDraft();
   $('pdfPane').hidden=manual;$('typedPane').hidden=!manual;
   $('pdfMode').setAttribute('aria-pressed',!manual);$('typeMode').setAttribute('aria-pressed',manual);
 };
 $('pdfMode').onclick=()=>mode(false);$('typeMode').onclick=()=>mode(true);
 function unit(){
   const row=document.createElement('fieldset');row.className='unitEntry';
   row.innerHTML='<label>Subject<input required class="input" placeholder="Enter subject name"></label><label>Chapter or section<input required class="input" placeholder="Enter chapter or section name"></label><label>Chapter description (optional)<textarea class="input" rows="4" placeholder="Type or paste the full chapter description."></textarea></label><button type="button" class="btn small ghost">Remove</button>';
   const list=$('entries');
   row.querySelector('button').onclick=()=>{
     if([...row.querySelectorAll('input,textarea')].some(x=>x.value.trim())&&!confirm('Remove this entry?'))return;
     row.remove();if(!list.children.length)unit()
   };
   if(list.lastChild)row.querySelector('input').value=list.lastChild.querySelector('input').value;
   list.append(row);return row
 }
 unit();$('moreUnit').onclick=()=>unit().querySelector('input').focus();
 $('typedPane').onsubmit=e=>{
   e.preventDefault();const subjects=[];
   for(const row of $('entries').children){
     const [name,title,body]=[...row.querySelectorAll('input,textarea')].map(x=>x.value.trim());
     const topics=[body||title];
     if(!name||!title)return alert('Enter a subject and chapter name.');
     let s=subjects.find(x=>x.name.toLowerCase()===name.toLowerCase());
     if(!s){s={name,chapters:[]};subjects.push(s)}
     let ch=s.chapters.find(x=>x.name.toLowerCase()===title.toLowerCase());
     if(!ch){ch={name:title,topics:[]};s.chapters.push(ch)}
     ch.topics.push(...topics)
   }
   draft=MyPlanParser.newPlan({subjects},$('planName').value.trim()||'My syllabus','Typed');preview()
 };
 $('uploadPane').addEventListener('input',e=>{if(draft&&e.target.id!=='studentName')cancelDraft()});
 mode(false)
}
function splitItem(t){
 const d=document.createElement('dialog');d.className='addContent';
 d.innerHTML='<form><h2>Split into topics</h2><p>Press Enter where each new topic should begin. The first keeps your rating and note. The others start as Not Assessed.</p><textarea aria-label="One topic per line" rows="8" class="input"></textarea><p role="alert"></p><div class="actions"><button type="button" class="btn ghost">Cancel</button><button class="btn primary">Save split</button></div></form>';
 const area=d.querySelector('textarea');area.value=t.name;
 d.querySelector('.ghost').onclick=()=>d.close();d.onclose=()=>d.remove();
 d.querySelector('form').onsubmit=e=>{
  e.preventDefault();const parts=area.value.split('\n').map(x=>x.trim()).filter(Boolean);
  if(parts.length<2){d.querySelector('[role=alert]').textContent='Enter at least two lines.';return}
  const s=plan.syllabus.subjects.find(s=>s.chapters.some(c=>c.topics.includes(t))),c=s.chapters.find(c=>c.topics.includes(t));
  const pos=c.topics.indexOf(t);
  const next=parts.map((name,i)=>({name,id:i?crypto.randomUUID():t.id}));
  c.topics.splice(pos,1,...next);
  try{save()}catch{c.topics.splice(pos,next.length,t);d.querySelector('[role=alert]').textContent='Could not save. Check browser storage.';return}
  openNodes.add(s.id);openNodes.add(c.id);openedTopics.add(c.id);$('filterSelect').value='all';$('searchInput').value='';d.close();renderAll();
  $('treeRoot').querySelector('[data-node-id="'+c.id+'"]').scrollIntoView({block:'nearest'})
 };
 document.body.append(d);d.showModal()
}

function wire(){
 if(location.protocol==='file:'||navigator.standalone||matchMedia('(display-mode: standalone)').matches)$('installHelp').hidden=true;
 window.addEventListener('appinstalled',()=>{$('install').classList.add('hidden');$('installHelp').hidden=true});
 inputMethods();
 $('expandAllBtn').before(addButton('Add subject',()=>addContent()));

 if(location.protocol==='file:')$('offline').textContent='Install My Plan from the hosted website.';
 else if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./service-worker.js').then(()=>navigator.serviceWorker.ready).then(()=>$('offline').textContent='Ready offline. Calendar needs an internet connection.').catch(()=>$('offline').textContent='Offline setup failed. Reopen while online.');
 }
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();$('install').classList.remove('hidden');$('install').onclick=async()=>{await e.prompt();$('install').classList.add('hidden')}});

 levels.forEach(l=>$('filterSelect').add(new Option(l,l)));
 wirePlans();
 if(hasSyllabus())showTab('progress');
}
function cancelDraft(){draft=null;$('parseReview').classList.add('hidden');setStatus('Your saved work is unchanged.')}
function preview(){
 const box=$('parseSubjects'),ss=draft.syllabus.subjects;
 box.replaceChildren();
 const jee=ss.some(s=>s.name.startsWith('B.Arch'));
 $('parseSummary').textContent='Check the chapter names and descriptions. Each chapter gets one rating. Check any formulas before saving.';
 function field(obj,key,parent){
  const x=document.createElement('input');x.className='input';x.value=obj[key];x.ariaLabel='Edit '+x.value;x.oninput=()=>obj[key]=x.value.trim();parent.append(x)
 }
 draft.syllabus.title=uniqueName(draft.syllabus.title);
 const label=document.createElement('label');label.textContent='Plan name';box.append(label);
 field(draft.syllabus,'title',label);
 if(jee)['Paper 1 · B.E./B.Tech.','Paper 2A · B.Arch','Paper 2B · B.Planning'].forEach((label,k)=>{
  const b=document.createElement('button');b.className='btn ghost';b.textContent=label;b.onclick=()=>ss.forEach(s=>s.tick.checked=s.group===k);box.append(b)
 });
 ss.forEach(s=>{
  s.group=s.name.startsWith('B.Arch')?1:s.name.startsWith('B.Planning')?2:0;
  const card=document.createElement('div');card.className='review-card';
  card.innerHTML='<label><input type="checkbox"> <b>'+safe(s.name)+'</b></label><details><summary>Check and edit</summary></details>';
  s.tick=card.querySelector('input');s.tick.checked=!jee||!s.group;
  const d=card.querySelector('details');
  if(MyPlanParser.suspect(JSON.stringify(s.chapters))){d.querySelector('summary').textContent='Check symbols against the PDF';d.classList.add('checkSymbols')}
field(s,'name',d);
  s.chapters.forEach(c=>{
   if(draft.syllabus.source!=='Typed')c.topics=c.topics.filter(t=>!/^chapters?$/i.test(t.name.trim())&&!(c.topics.length>1&&t.name===c.name));
   if(/^chapters?$/i.test(c.name))c.name='Chapter list';
   field(c,'name',d);
   const x=document.createElement('textarea');x.className='input';x.ariaLabel='Description for '+c.name;x.rows=Math.min(9,c.topics.length+2);x.value=c.topics.map(t=>t.name).join('\n');if(draft.syllabus.source==='Typed'&&x.value===c.name)x.value='';c.input=x;if(MyPlanParser.suspect(x.value))x.classList.add('flag');d.append(x)
  });box.append(card)
 });
 $('parseReview').classList.remove('hidden');$('parseReview').scrollIntoView();setStatus('Check your syllabus below.');
}
function commitDraft(){
 if(!draft)return;
 const subjects=draft.syllabus.subjects.filter(s=>s.tick.checked).map(s=>({id:s.id,name:s.name,chapters:s.chapters.map(c=>({id:c.id,name:c.name,description:c.input.value.trim(),topics:[]}))}));
 if(!subjects.length||new Set(subjects.map(s=>s.name)).size!==subjects.length||subjects.some(s=>!s.name||!s.chapters.length||s.chapters.some(c=>!c.name)))return alert('Choose at least one subject. Give each subject a unique name and include a named chapter.');
 if(!draft.syllabus.title||draft.syllabus.title!==uniqueName(draft.syllabus.title))return alert('Please give this plan a unique name.');
 const next={...draft,learnerName:$('studentName').value.trim(),syllabus:{...draft.syllabus,subjects},performance:{exams:[]}};
 persist({...book,active:book.plans.length,plans:[...book.plans,next]});
 plan=next;creating=false;scope="";openNodes.clear();openedTopics.clear();cancelDraft();
 $('typedPane').reset();while($('entries').children.length>1)$('entries').lastChild.remove();
 $('pdfFile').value='';$('pdfMode').click();refreshList();
 setStatus('Your other plans are saved separately.');$('filterSelect').value='all';$('searchInput').value='';renderAll();showTab('tracker')
}
function coverage(s){
 const chapters=allChapters(s),total=chapters.length,counts=totals(chapters);
 const done=counts[0]+counts[1];
 return {total,done,label:done+' of '+total+' '+(total===1?'chapter':'chapters')+' covered',detail:counts[2]+' preparing · '+counts[3]+' yet to prepare · '+counts[4]+' not assessed'};
}
function chapterBar(s){
 const a=coverage(s);
 return '<span class="coverage"><strong>'+a.label+'</strong><progress aria-label="Chapters covered" value="'+a.done+'" max="'+(a.total||1)+'"></progress><span>'+a.detail+'</span></span>'
}

function renderProgressBarsMini(){
 const ts=allChapters();$('overallMini').innerHTML='<strong>'+coverage().label+'</strong><br>'+(ts.length-totals(ts)[4])+' of '+ts.length+' chapters assessed';
}
let scope='';
function chips(ts){
 const counts=totals(ts);
 return counts.map((n,i)=>n?'<span class="tag t'+i+'">'+n+' '+levels[i]+'</span>':'').join('');
}
function decorate(node,ts,ch,subject){
 const meta=node.querySelector('.node-meta');
 meta.className='counts';
 function refresh(){
   const seen=ch&&level(ch)===levels[4]&&plan.progress.visits?.[ch.id];
   const tag=ch?'<span class="tag t'+levels.indexOf(level(ch))+'">'+safe(level(ch))+'</span>':'<span class="chapterTag">'+coverage(subject).label+'</span>'+chips(ts);
   meta.innerHTML=tag+(seen?'<span class="seen">✓ Visited</span>':'');
 }
 refresh();
 if(ch)node.querySelector('.node-head').addEventListener('click',()=>{
   if(!plan.progress.visits?.[ch.id]){
     (plan.progress.visits??={})[ch.id]=true;save();refresh();
   }
 });
}
function renderReview(){
 const box=$('reviewContent');
 const opened=new Set([...box.querySelectorAll('details[open]')].map(x=>x.dataset.key));
 box.replaceChildren();
 if(!hasSyllabus()){box.textContent='Choose a syllabus first.';return}
 function group(key,name,n){
   const d=document.createElement('details');d.className='fold';d.dataset.key=key;d.open=opened.has(key);
   d.innerHTML='<summary>'+safe(name)+' <small>'+n+' '+(n===1?'entry':'entries')+'</small></summary>';return d
 }
 for(const s of plan.syllabus.subjects){
   const entries=s.chapters.map(c=>[c,[c,...c.topics].filter(t=>level(t)!==levels[4]||topicRecord(t.id).note)]).filter(x=>x[1].length);
   if(!entries.length)continue;
   const outer=group(s.id,s.name,entries.reduce((a,x)=>a+x[1].length,0));
   for(const [c,ts] of entries){
     const inner=group(c.id,c.name,ts.length);
     for(const t of ts){
       const b=document.createElement('button');b.className='reflect';
       b.innerHTML='<strong>'+(t===c?'Chapter reflection':safe(t.name))+'</strong><span class="tag t'+levels.indexOf(level(t))+'">'+safe(level(t))+'</span><span>'+safe(topicRecord(t.id).note||'Add a reflection')+'</span>';
       b.onclick=()=>openStatusModal(t===c?'chapter':'topic',t.id);inner.append(b)
     }
     outer.append(inner)
   }
   box.append(outer)
 }
 if(!box.children.length)box.textContent='Rate a chapter or add a note in My syllabus to see it here.';
}
function renderProgress(){
 const box=$('progressContent');
 if(!hasSyllabus()){box.innerHTML='<button class="btn primary">Choose a syllabus</button>';box.firstChild.onclick=()=>showTab('setup');return}
 const ss=plan.syllabus.subjects,ts=allChapters();
 function chart(items,k){
   return '<div class="dist">'+totals(items).map((n,i)=>{
     const percent=items.length?100*n/items.length:0;
     const label=percent>0&&percent<1?'&lt;1':percent>99&&percent<100?'&gt;99':Math.round(percent);
     return '<button class="metric t'+i+'" data-s="'+k+'" data-level="'+i+'" '+(n?'':'disabled')+'><span>'+levels[i]+'</span><strong>'+n+' / '+items.length+'</strong><span>'+label+'%</span><span class="track"><i style="width:'+percent+'%"></i></span></button>'
   }).join('')+'</div>';
 }
 box.innerHTML=chapterBar()+'<p class="muted">Prepared and Well Prepared chapters count as covered. Optional topic ratings do not change these totals.</p><h3>Chapter ratings</h3><p>You’ve assessed <b>'+(ts.length-totals(ts)[4])+' of '+ts.length+'</b> chapters. Select a row to see those chapters.</p>'+chart(ts,-1)+'<h3>By subject</h3>'+ss.map((s,k)=>{
   const items=allChapters(s);
   return '<details class="fold"><summary>'+safe(s.name)+' <small>'+(items.length-totals(items)[4])+' of '+items.length+' chapters assessed</small>'+chapterBar(s)+'<span class="counts">'+chips(items)+'</span></summary>'+chart(items,k)+'</details>'
 }).join('')+'<button class="btn primary" id="browse">Browse all chapters</button>';
 if(ts.some(c=>c.legacyTopics&&!hasStatus(c.id)))box.insertAdjacentHTML('afterbegin','<p class="muted">Your earlier ratings and notes are saved in My topics. Rate each chapter separately to update this view.</p>');
 function browse(k,i){
   scope=ss[k]?.id||'';$('searchInput').value='';$('filterSelect').value=levels[i]||'all';showTab('tracker')
 }
 box.querySelectorAll('.metric').forEach(b=>b.onclick=()=>browse(b.dataset.s,b.dataset.level));$('browse').onclick=()=>browse(-1,-1)
}
window.MyPlanApp={getPlan:()=>plan, openExamModal};
})();