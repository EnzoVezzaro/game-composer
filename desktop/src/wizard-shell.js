(function initWizardShell(root) {
  if (!root?.document || !root.gameComposerDesktop) return;
  const d=root.document, api=root.gameComposerDesktop, nav=root.GCNav.createNavigation();
  const esc=root.GCHtml.escapeHtml, t=root.GCi18n.t;
  const productName=root.GCProduct?.PRODUCT_NAME||''; d.title=productName; const brand=d.querySelector('.crumb-app'); if(brand)brand.textContent=productName;
  const app=d.querySelector('#main-content');
  const panel=d.createElement('section'); panel.className='view wizard-shell'; panel.hidden=true; panel.setAttribute('aria-live','polite'); app.append(panel);
  const state={route:'registry',catalog:[],library:{},entry:null,wizard:null,settings:null};
  const node=(tag, attrs={}, children=[])=>{const n=d.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='text')n.textContent=v;else if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2).toLowerCase(),v);else n.setAttribute(k,String(v));}for(const c of children)n.append(c);return n;};
  function btn(label, click, primary=false){return node('button',{type:'button',class:primary?'button primary':'button',text:label,onclick:click});}
  // The shell owns the five catalog routes; keep the rail's active marker in
  // sync with the content the person is actually looking at. Ids, labels and
  // route names are untouched.
  function markRail(route){d.querySelectorAll('.rail-button').forEach(button=>{
    const active=button.id==='nav-project'?route==='project'
      :button.id==='nav-sandboxes'?route==='sandboxes'
      :button.dataset.route===route;
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  });}
  function setRoute(route){state.route=route;markRail(route);nav.go(route);d.querySelector('#view-project').hidden=true;d.querySelector('#view-project').style.display='none';d.querySelector('#view-sandboxes').hidden=true;d.querySelector('#view-sandboxes').style.display='none';panel.hidden=false;panel.style.display='block';render().catch(showError);}
  function showError(error){panel.replaceChildren(node('h1',{text:'Something went wrong'}),node('p',{role:'alert',text:error?.message||String(error)}),btn('Back',()=>nav.back()));}
  async function request(op,payload={}){const result=await api.registryRequest(op,payload);if(!result?.ok)throw new Error(result?.error?.message||'Request failed');return result.data;}
  function section(title,sub){panel.replaceChildren(node('h1',{text:title}),node('p',{class:'lede',text:sub||''}));return panel;}
  function registryView(){section('Registry','Browse templates, consoles, games, and controllers. Preview details before creating a sandbox.');
    // Marketplace header: the counts are computed from the real catalog, never invented.
    const counts=state.catalog.reduce((a,e)=>(a[e.kind]=(a[e.kind]||0)+1,a),{});
    const hero=node('div',{class:'market-hero'});
    for(const k of ['template','console','game','controller'])hero.append(node('span',{class:'market-stat'},[node('b',{text:String(counts[k]||0)}),node('small',{text:k})]));
    const controls=node('div',{class:'registry-controls'}); const search=node('input',{type:'search','aria-label':'Search registry',placeholder:'Search'}); const kind=node('select',{'aria-label':'Filter by kind'}); for(const v of ['all','template','console','game','controller'])kind.append(node('option',{value:v,text:v==='all'?'All kinds':`${v[0].toUpperCase()}${v.slice(1)}s`})); controls.append(search,kind);
    const cards=node('div',{class:'registry-grid'}); const paint=()=>{cards.replaceChildren();const q=search.value.toLowerCase();let entries=state.catalog.filter(e=>(kind.value==='all'||e.kind===kind.value)&&`${e.name||''} ${e.publisher||''}`.toLowerCase().includes(q)); if(!entries.length)cards.append(node('p',{text:t('empty.registry')})); for(const item of entries){const card=node('article',{class:'registry-card','data-kind':item.kind||''});card.append(node('h2',{text:item.name}),node('p',{text:`${item.kind} · ${item.publisher||'Community'} · ${item.version||''}`}));if(item.license)card.append(node('span',{class:'pill',text:item.license})); card.append(btn('Preview',()=>preview(item)));cards.append(card);}}; search.addEventListener('input',paint);kind.addEventListener('change',paint);
    // Category chips drive the same filter as the select; both stay accessible.
    const chips=node('div',{class:'market-chips',role:'group','aria-label':'Filter by kind'});
    for(const v of ['all','template','console','game','controller']){const chip=node('button',{type:'button',class:'market-chip','data-kind':v,'aria-pressed':String(v==='all'),text:v==='all'?'All kinds':`${v[0].toUpperCase()}${v.slice(1)}s`});chip.addEventListener('click',()=>{kind.value=v;paint();chips.querySelectorAll('.market-chip').forEach(c=>c.setAttribute('aria-pressed',String(c===chip)));});chips.append(chip);}
    paint();
    panel.append(hero,chips,controls,cards,btn('Create from local ROM',()=>startWizard({type:'local'}),true));
  }
  async function preview(item){const detail=await request('registry.preview',{kind:item.kind,id:item.id});state.entry=item;section(item.name,detail.entry?.description||'Registry preview');panel.append(node('pre',{class:'manifest-preview',text:detail.manifestText||JSON.stringify(detail.entry,null,2)}));panel.append(btn('Back to Registry',()=>setRoute('registry')),btn('Use in new sandbox',()=>startWizard({type:'template',id:item.id}),true));}
  async function loadLibrary(){state.library=await request('library.list');}
  async function libraryView(kind){await loadLibrary();const title={consoles:'My Consoles',games:'My Games',controllers:'My Controllers'}[kind];section(title,'Your local library stays on this computer.');const contents=node('div',{class:'library-list'});contents.innerHTML=root.GCLibraryView.render(state.library,kind);panel.append(contents);if(kind==='games')panel.append(btn('Add a game from disk',()=>startWizard({type:'local'}),true));}
  function startWizard(source){state.wizard={source,step:0,name:'',description:'',romPath:'',consoleId:'',controllerId:'',manifestText:'',document:null,coverPath:''};renderWizard();}
  function wizardField(label,name,value='',required=false){const input=node('input',{name,value,required});return node('label',{text:label},[input]);}
  async function renderWizard(){const w=state.wizard;if(!w)return;section('Create a sandbox','Catalog → Preview → Create wizard → Sandboxes'); const steps=root.GCWizardView.steps;const stepper=node('nav',{class:'wizard-steps','aria-label':'Create steps'});steps.forEach((s,i)=>stepper.append(node('span',{'aria-current':i===w.step?'step':'false',text:`${i+1}. ${t(`wizard.${s==='details'?'details':s}`)}`})));panel.append(stepper);
    const body=node('div',{class:'wizard-step'});panel.append(body);
    if(w.step===0){body.append(node('h2',{text:'Choose a source'}));if(w.source.type==='local'){
        const chooseRom=async(file)=>{if(!file)return;w.romPath=file;const found=await request('library.detectLocalGame',{path:file});w.title=found.title;w.consoleOptions=found.consoles||[];w.controllerOptions=found.controllers||[];if(w.consoleOptions.length===1)w.consoleId=w.consoleOptions[0].id;renderWizard();};
        body.append(node('p',{text:'Choose a ROM file or a ZIP containing one ROM. Supported formats include NES, SNES, Game Boy, and Mega Drive.'}),btn(w.romPath?`Selected: ${w.romPath.split(/[\\/]/).pop()}`:'Choose ROM from this computer',async()=>chooseRom(await api.pickRom())));
        const drop=node('div',{class:'rom-drop-target',role:'button',tabindex:'0','aria-label':'Drop a ROM file here or choose one from this computer',text:'Drop a ROM file here'});
        drop.addEventListener('dragover',event=>{event.preventDefault();drop.classList.add('is-dragging');});drop.addEventListener('dragleave',()=>drop.classList.remove('is-dragging'));
        drop.addEventListener('drop',event=>{event.preventDefault();drop.classList.remove('is-dragging');const file=event.dataTransfer?.files?.[0];if(file?.path)chooseRom(file.path).catch(showError);else showError(new Error('Could not read the dropped file path. Use Choose ROM from this computer.'));});
        drop.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();api.pickRom().then(chooseRom).catch(showError);}});panel.append(drop);
        if(w.romPath){body.append(wizardField('Game title','title',w.title,true));const c=node('select',{name:'console'});for(const item of (w.consoleOptions||[]))c.append(node('option',{value:item.id,text:`${item.name} (${item.platform})`}));c.value=w.consoleId;c.addEventListener('change',()=>w.consoleId=c.value);body.append(node('label',{text:'Console / emulator'},[c]));const controller=node('select',{name:'controller'});for(const item of(w.controllerOptions||[]))controller.append(node('option',{value:item.id,text:item.name}));controller.value=w.controllerId||w.controllerOptions?.[0]?.id||'';w.controllerId=controller.value;controller.addEventListener('change',()=>w.controllerId=controller.value);body.append(node('label',{text:'Controller'},[controller]),btn('Choose cover image (optional)',async()=>{w.coverPath=await api.pickCover()||'';renderWizard();}));if(!w.consoleOptions?.length)body.append(node('p',{role:'status',text:'No compatible emulator console was found. Choose a console from the registry or add one to your library.'}));}
      } else {const templates=state.catalog.filter(e=>e.kind==='template');for(const item of templates.slice(0,20))body.append(btn(`${item.name} — Preview`,()=>preview(item)));}}
    if(w.step===1){body.append(wizardField('Sandbox name','name',w.name,true),wizardField('Description','description',w.description));}
    if(w.step===2){body.append(node('p',{text:'Configure your manifest. All fields come from the gamecomposer.yml schema.'}));if(w.document){const fields=root.GCSchemaForm.walkSchema(state.schema);const wrapper=node('div',{class:'schema-fields'});wrapper.innerHTML=root.GCSchemaForm.render(fields,w.document,t);wrapper.addEventListener('change',event=>{const field=fields.find(item=>item.path===event.target.name);if(field)w.document=root.GCSchemaForm.setAt(w.document,field.path,root.GCSchemaForm.parseInput(event.target.value,field.type));});body.append(wrapper);}else body.append(node('p',{text:'Choose a source to load its defaults.'}));}
    if(w.step===3){const area=node('textarea',{rows:'18','aria-label':'Editable gamecomposer.yml'});area.value=w.manifestText;area.addEventListener('input',()=>w.manifestText=area.value);body.append(area,btn('Validate manifest',async()=>{const checked=await request('manifest.validate',{text:w.manifestText});w.errors=checked.errors;body.append(node('p',{role:'status',text:checked.ok?t('status.valid'):checked.errors.map(e=>`${e.path}: ${e.message}`).join('\n')}));}));}
    if(w.step===4){body.append(node('h2',{text:'Review and create'}),node('p',{text:`${w.name||'Unnamed sandbox'}${w.description?` — ${w.description}`:''}`}),node('pre',{text:w.manifestText}));}
    const navButtons=node('div',{class:'wizard-actions'});navButtons.append(btn(t('action.cancel'),()=>{state.wizard=null;setRoute('registry');}),btn(t('action.back'),()=>{if(w.step>0){w.step--;renderWizard();}else {state.wizard=null;setRoute('registry');}}));navButtons.lastChild.disabled=w.step===0;navButtons.append(btn(w.step===4?t('action.create'):t('action.next'),()=>advanceWizard(),true));panel.append(navButtons);
  }
  async function advanceWizard(){const w=state.wizard;if(!w)return;
  if(w.step===0){if(w.source.type==='local'&&!w.romPath)return;
    if(w.source.type==='template'){const p=await request('registry.preview',{kind:'template',id:w.source.id});w.manifestText=p.manifestText;const c=await request('manifest.parse',{text:w.manifestText});w.document=c.document;w.name=w.source.id;}
    w.step=1;renderWizard();return;}
  if(w.step===1){const name=d.querySelector('[name="name"]')?.value?.trim();if(!name){showError(new Error('Sandbox name is required.'));return;}const check=await request('sandbox.checkName',{name});if(!check.ok){showError(new Error(check.error));return;}w.name=name;w.description=d.querySelector('[name="description"]')?.value||'';w.step=2;
    try{if(w.source.type==='local'){const composed=await request('sandbox.compose',{name,localPath:w.romPath,title:w.title,consoleId:w.consoleId,controllerId:w.controllerId});w.manifestText=composed.manifestText;w.document=(await request('manifest.parse',{text:w.manifestText})).document;}}catch(e){showError(e);}
    renderWizard();return;}
  if(w.step===2){if(w.document){const dumped=await request('manifest.dump',{document:w.document});w.manifestText=dumped.manifestText;}w.step=3;renderWizard();return;}
  if(w.step===3){const checked=await request('manifest.validate',{text:w.manifestText});if(!checked.ok){w.errors=checked.errors;renderWizard();return;}w.step=4;renderWizard();return;}
  if(w.source.type==='local')await request('sandbox.createLocal',{romPath:w.romPath,title:d.querySelector('[name="title"]')?.value||w.title,coverPath:w.coverPath||undefined,consoleId:w.consoleId,controllerId:w.controllerId,name:w.name,description:w.description,manifestText:w.manifestText,start:true});
  else await request('sandbox.create',{templateId:w.source.id,name:w.name,description:w.description,manifestText:w.manifestText,start:true});
  state.wizard=null;panel.hidden=true;d.querySelector('#view-sandboxes').hidden=false;d.querySelector('#nav-sandboxes').click();return;}
const setPath=(object,path,value)=>{const parts=path.split('.');let target=object;for(const key of parts.slice(0,-1))target=target[key]||(target[key]={});target[parts.at(-1)]=value;};
  async function settingsView(group=state.settingsGroup||'appearance'){
    const settings=await api.getSettings();state.settings=settings;state.settingsGroup=group;section(t('nav.settings'),'Preferences apply to future sandboxes and this desktop app.');
    const content=node('div');content.innerHTML=root.GCSettingsView.render(settings,t,group);panel.append(content);
    content.querySelectorAll('[data-group]').forEach(button=>button.addEventListener('click',()=>settingsView(button.dataset.group)));
    const form=content.querySelector('[data-settings]');
    form?.addEventListener('change',async event=>{
      const input=event.target;if(!input.name)return;let value=input.type==='checkbox'?input.checked:input.value;
      if(input.type==='number')value=Number(value);setPath(settings,input.name,value);
      if(input.name==='language')root.GCi18n.setLocale(value);
      if(input.name==='appearance.theme')d.documentElement.dataset.theme=value==='system'?'':value;
      await api.saveSettings(settings);const status=content.querySelector('[data-save-status]');if(status)status.textContent=t('settings.saved');
    });
    form?.addEventListener('reset',async event=>{event.preventDefault();const groupName=event.target.querySelector('[data-reset-group]')?.dataset.resetGroup;if(!groupName)return;await api.resetSettingsGroup(groupName);await settingsView(groupName);});
  }
  async function render(){if(state.route==='registry'){const result=await request('registry.catalog');state.catalog=result.entries||[];registryView();}else if(['games','consoles','controllers'].includes(state.route))await libraryView(state.route);else if(state.route==='settings')await settingsView();}
  d.querySelectorAll('[data-route]').forEach(button=>button.addEventListener('click',()=>setRoute(button.dataset.route)));
  // Keep existing item 173 Sandboxes view intact; other sections use the new module shell.
  d.querySelector('#nav-project').addEventListener('click',()=>{markRail('project');panel.hidden=true;panel.style.display='none';d.querySelector('#view-project').hidden=false;d.querySelector('#view-project').style.display='';d.querySelector('#view-sandboxes').hidden=true;d.querySelector('#view-sandboxes').style.display='none';});
  d.querySelector('#nav-sandboxes').addEventListener('click',()=>{markRail('sandboxes');panel.hidden=true;panel.style.display='none';d.querySelector('#view-project').hidden=true;d.querySelector('#view-project').style.display='none';d.querySelector('#view-sandboxes').hidden=false;d.querySelector('#view-sandboxes').style.display='';});
  api.getManifestSchema().then(schema=>{state.schema=schema;setRoute('registry');}).catch(showError);
})(typeof window !== 'undefined' ? window : null);
