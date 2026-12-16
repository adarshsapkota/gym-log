/* Muscle Explorer for the existing vanilla Gym Log app. Uses its existing Supabase client. */
window.MuscleExplorer = (() => {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const points = {
    chest:[[43,26],[57,26]],shoulders:[[34,19],[66,19]],biceps:[[31,32],[69,32]],forearms:[[25,45],[75,45]],abs:[[50,42]],obliques:[[40,44],[60,44]],quads:[[42,64],[58,64]],adductors:[[47,68],[53,68]],calves:[[43,83],[57,83]],
    traps:[[50,22]],'rear-delts':[[34,25],[66,25]],lats:[[41,38],[59,38]],triceps:[[29,34],[71,34]],'lower-back':[[50,47]],glutes:[[44,59],[56,59]],hamstrings:[[42,70],[58,70]]
  };
  const svg = (muscles, view, selected) => {
    const ids = muscles.filter(m => m.view === view || m.id === 'calves');
    const [width,height] = view === 'front' ? [980,1540] : [963,1535];
    const art = view === 'front' ? 'assets/anatomy-front.png' : 'assets/anatomy-back.png';
    const shapes = ids.flatMap(m => (points[m.id]||[[50,50]]).map(([x,y]) => {
      const px=x*width/100;
      const py=y*height/100;
      return `<g class="mx-target ${selected===m.id?'selected':''}" data-muscle="${esc(m.id)}" tabindex="0" role="button" aria-label="Select ${esc(m.name)}" transform="translate(${px} ${py})"><circle class="mx-hit" r="64"/><ellipse class="mx-marker" rx="${['chest','lats','quads','hamstrings','glutes'].includes(m.id)?30:24}" ry="34"/><title>${esc(m.name)}</title></g>`;
    })).join('');
    return `<svg class="mx-body mx-${view}" viewBox="0 0 ${width} ${height}" role="group" aria-label="${view} muscle map"><image href="${art}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none"/><g class="mx-hit-regions">${shapes}</g></svg>`;
  };
  let muscles=[], exercises=[], chosen=null, view='front', filters={difficulty:'',equipment:''}, target, client, loading=false;
  function muscleName(id){return muscles.find(m=>m.id===id)?.name||id;}
  function filtered(){return exercises.filter(e=>(!filters.difficulty||e.difficulty===filters.difficulty)&&(!filters.equipment||e.equipment===filters.equipment));}
  function render(){
    if(!target)return;
    const ms=muscles.filter(m=>m.view===view||m.id==='calves');
    const match=filtered(), best=match.find(e=>e.is_best)||match[0];
    target.innerHTML=`<section class="mx"><div class="mx-head"><div><h2>Muscle Explorer</h2><p>Choose a muscle to explore recommended exercises.</p></div><div class="mx-toggle"><button data-mx-view="front" class="${view==='front'?'on':''}">Front</button><button data-mx-view="back" class="${view==='back'?'on':''}">Back</button></div></div><label class="mx-search">Search muscles<input id="mx-query" type="search" placeholder="Try pecs, lats, quads…" autocomplete="off"></label><div class="mx-layout"><div class="mx-map">${svg(ms,view,chosen)}<div class="mx-legend">Tap a muscle on the image or choose it below</div><div class="mx-muscle-list">${ms.map(m=>`<button class="mx-muscle-chip ${chosen===m.id?'on':''}" data-muscle="${esc(m.id)}" aria-pressed="${chosen===m.id}">${esc(m.name)}</button>`).join('')}</div></div><section class="mx-panel ${chosen?'mx-open':''}" aria-live="polite">${chosen?`<button class="mx-close" aria-label="Close exercise details">×</button><h3>${esc(muscleName(chosen))}</h3><p>${esc(muscles.find(m=>m.id===chosen)?.description||'')}</p>${muscles.find(m=>m.id===chosen)?.regions?.length?`<section class="mx-parts"><h4>Muscle parts</h4><div class="mx-region-list">${muscles.find(m=>m.id===chosen).regions.map(r=>`<article class="mx-region"><strong>${esc(r.name)}</strong><p>${esc(r.description)}</p></article>`).join('')}</div></section>`:''}<div class="mx-filters"><select id="mx-difficulty"><option value="">All difficulties</option>${['Beginner','Intermediate','Advanced'].map(x=>`<option ${filters.difficulty===x?'selected':''}>${x}</option>`).join('')}</select><select id="mx-equipment"><option value="">All equipment</option>${['Bodyweight','Dumbbell','Barbell','Machine','Cable'].map(x=>`<option ${filters.equipment===x?'selected':''}>${x}</option>`).join('')}</select></div>${loading?'<div class="mx-skeleton"><i></i><i></i><i></i></div>':!match.length?'<div class="mx-empty">No exercises match these filters.</div>':`<article class="mx-exercise ${best?'mx-best':''}">${best?.is_best?'<span class="mx-badge">★ Best Exercise</span>':''}<h4>${esc(best.name)}</h4><p>${esc(best.sets_reps||'')}</p><div>${esc(best.equipment)} · ${esc(best.difficulty)}</div>${best.secondary_muscles?.length?`<p>Also works: ${best.secondary_muscles.map(esc).join(', ')}</p>`:''}${best.tip?`<p class="mx-tip">Tip: ${esc(best.tip)}</p>`:''}</article>${match.filter(e=>e.id!==best.id).map(e=>`<article class="mx-exercise"><h4>${esc(e.name)}</h4><p>${esc(e.sets_reps||'')}</p><div>${esc(e.equipment)} · ${esc(e.difficulty)}</div>${e.tip?`<p class="mx-tip">Tip: ${esc(e.tip)}</p>`:''}</article>`).join('')}`}`:'<div class="mx-empty">Select a muscle on the body map or search by name.</div>'}</section></div></section>`;
    target.querySelectorAll('.mx-target').forEach(n=>{n.addEventListener('click',()=>select(n.dataset.muscle)); n.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(n.dataset.muscle)}});});
    target.querySelectorAll('.mx-muscle-chip').forEach(n=>n.addEventListener('click',()=>select(n.dataset.muscle)));
    target.querySelectorAll('[data-mx-view]').forEach(b=>b.onclick=()=>{view=b.dataset.mxView;chosen=null;render()});
    target.querySelector('.mx-close')?.addEventListener('click',()=>{chosen=null;render()});
    const q=target.querySelector('#mx-query'); q.oninput=()=>{const term=q.value.trim().toLowerCase(); if(term.length<2)return; const found=muscles.find(m=>[m.name,...m.aliases].some(x=>x.toLowerCase().includes(term))); if(found){view=found.view;select(found.id); const inp=target.querySelector('#mx-query'); if(inp)inp.value=q.value;}};
    target.querySelector('#mx-difficulty')?.addEventListener('change',e=>{filters.difficulty=e.target.value;render()});
    target.querySelector('#mx-equipment')?.addEventListener('change',e=>{filters.equipment=e.target.value;render()});
  }
  async function select(id){chosen=id; exercises=[];loading=true;render(); const {data,error}=await client.from('muscle_exercises').select('*').eq('muscle_id',id).order('is_best',{ascending:false}).order('rank',{ascending:true}); loading=false;if(error){target.querySelector('.mx-panel').innerHTML=`<div class="mx-error">Could not load exercises. <button id="mx-retry">Retry</button><small>${esc(error.message)}</small></div>`;target.querySelector('#mx-retry').onclick=()=>select(id);return;} exercises=data||[];render();}
  async function mount(el,supabaseClient){target=el;client=supabaseClient;target.innerHTML='<div class="mx-skeleton"><i></i><i></i><i></i></div>';const {data,error}=await client.from('muscles').select('*').order('name');if(error){target.innerHTML=`<div class="mx-error">Could not load muscles. <button id="mx-retry">Retry</button><small>${esc(error.message)}</small></div>`;target.querySelector('#mx-retry').onclick=()=>mount(el,supabaseClient);return;}muscles=data||[];render();}
  return {mount};
})();
