import './style.css';
import { divider } from './examples.mjs';

function savePath(context, value, extension) {
  const entered = value.trim();
  if (!entered) throw Error('Enter a file name.');
  const absolute = /^(?:(?:webos|browser):)?\//.test(entered) ? entered : '/' + entered;
  const path = context.path(absolute);
  const name = path.split('/').at(-1);
  return name && !name.includes('.') ? path + '.' + extension : path;
}

export function mount(host) {
  const {w}=host,{make,textButton,appInput}=host.ui,{workspaceMirrorContext,workspaceOwner}=host.storage;
  const owner=workspaceOwner(),body=make('div','window-content circuitjs-app'),bar=make('div','circuitjs-toolbar'),path=appInput('Circuit file path','/Voltage divider.circuit');w.ownerSub=owner;
  const status=make('p','circuitjs-status','Loading CircuitJS…'),fileWarning=make('p','circuitjs-file-warning'),frame=document.createElement('iframe'),state=w.circuitjs??={path:null,version:null};
  let recoveryPath=null;const retry=textButton('Retry opening saved circuit',()=>{if(recoveryPath)void open(recoveryPath,{initialLoad:true});});retry.hidden=true;function clearRecovery(){recoveryPath=null;retry.hidden=true;}
  fileWarning.hidden=true;fileWarning.setAttribute('role','status');frame.title='CircuitJS analog circuit simulator';frame.sandbox='allow-scripts allow-same-origin allow-modals';
  const frameURL=new URL('./node_modules/circuitjs-build/circuitjs.html',import.meta.url);frameURL.searchParams.set('cct',divider);frame.src=frameURL.href;
  let detachFileControls = () => {};
  let disposed=false,sim=null,poll=null,timeout=null,baselineDesign='',baselineFull='',baselineInteraction=0,interaction=0,inputDocument=null,busy=false,saving=false,watchSerial=0,checkSerial=0,unwatch=()=>{},uncertain=false;
  const valid=()=>!disposed&&!host.signal.aborted&&owner===workspaceOwner(),tell=text=>{if(valid())status.textContent=text;};
  // Full exports include live capacitor/inductor state and scope autoscaling.
  // Compare the design without simulation state; after user interaction also
  // compare the full export conservatively so scope-only edits are protected.
  const changed=()=>{if(uncertain)return true;if(!sim)return false;try{return sim.exportCircuitDesign()!==baselineDesign||(interaction!==baselineInteraction&&sim.exportCircuit()!==baselineFull);}catch{return true;}};state.hasChanges=()=>saving||changed();
  function designSnapshot(){try{return sim.exportCircuitDesign()}catch(e){if(uncertain)return null;throw e;}}
  async function discard(){if(!changed())return true;const design=designSnapshot(),atInteraction=interaction;const accepted=await host.ui.confirm('Discard unsaved circuit changes?',{title:'Unsaved changes',confirmLabel:'Discard changes',cancelLabel:'Keep editing',danger:true,signal:host.signal});if(!accepted||!valid())return false;if(designSnapshot()!==design||interaction!==atInteraction){tell('The circuit changed while the confirmation was open. Nothing was discarded.');return false;}return true;}
  function load(text,allowEmpty=false){
    if(!sim)throw Error('The simulator is still loading.');
    if(typeof text!=='string'||!text.trim()||text.length>1024*1024)throw Error('Circuit files must be nonempty and at most 1 MiB.');
    const trimmed=text.trim();
    if(!trimmed.startsWith('$')&&!/^<\?xml\b|^<(?:cir|circuit)\b/i.test(trimmed))throw Error('Not a recognized CircuitJS circuit.');
    let expectedComponents=null;
    if(trimmed.startsWith('<')){
      const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror')||!['cir','circuit'].includes(doc.documentElement.localName.toLowerCase()))throw Error('Invalid circuit XML.');
      // CircuitJS silently skips unknown component tags and components with no
      // position. Count only top-level components; these other tags are the
      // deserializer's scope, model, hint and test metadata rather than parts.
      const metadata=new Set(['o','dm','rlm','tm','mm','clm','ccm','h','adj','test','switchevent','scopedata']);expectedComponents=0;
      for(const element of doc.documentElement.children){if(metadata.has(element.tagName))continue;if(!element.hasAttribute('x'))throw Error('Circuit contains an unrecognized or incomplete component.');expectedComponents++;}
    }
    let previous=null;try{previous=sim.exportCircuit()}catch(e){if(!uncertain)throw e;}try{sim.importCircuit(text,false);const result=sim.exportCircuit(),count=sim.getElements().length;if(!result||(!count&&!allowEmpty&&expectedComponents!==0&&!/^\$[^\r\n]*(?:\r?\n)*$/.test(trimmed)))throw Error('No circuit components were loaded.');if(expectedComponents!==null&&count!==expectedComponents)throw Error('Some circuit components were not recognized.');baselineFull=result;baselineDesign=sim.exportCircuitDesign();baselineInteraction=interaction;uncertain=false;}catch(e){try{if(previous===null)throw Error('Previous circuit unavailable');sim.importCircuit(previous,false)}catch{uncertain=true;throw Error('Loading and restoring the previous circuit both failed. The current circuit is uncertain; reopen a saved circuit or load an example before saving.');}throw e;}
  }
  function watch(c,p){unwatch();const serial=++watchSerial;fileWarning.hidden=true;fileWarning.textContent='';const check=async()=>{const version=state.version,checkId=++checkSerial;if(!valid()||!version||state.path!==p)return;let message='';try{const f=await c.files.stat(p);if(f.status==='conflict')message='Circuit conflict: resolve it in Files; the current simulation remains open.';else if(f.version!==version)message='The saved circuit changed. Save a copy or reopen it.';}catch{message='The saved circuit is unavailable. The current simulation remains open.';}if(valid()&&c.valid()&&serial===watchSerial&&checkId===checkSerial&&state.path===p&&state.version===version){fileWarning.textContent=message;fileWarning.hidden=!message;}};unwatch=c.files.subscribe(check);queueMicrotask(check);}

  function observeFileControls(hasNativeMenu) {
    detachFileControls();
    // Match the media query that collapses the native menu in CircuitJS.
    const compact = frame.contentWindow.matchMedia('(max-width: 600px)');
    const update = () => {
      const showNative = hasNativeMenu && !compact.matches;
      bar.hidden = details.hidden = exampleHint.hidden = showNative;
    };
    compact.addEventListener('change', update);
    detachFileControls = () => compact.removeEventListener('change', update);
    update();
  }

  function loaded() {
    if (!valid()) return;
    try {
      const candidate = frame.contentWindow?.CircuitJS1;
      if (!candidate) return;
      sim = candidate;
      clearInterval(poll);
      clearTimeout(timeout);
      const doc = frame.contentDocument;
      doc.documentElement.dataset.webosCircuit = '';
      const stylesheet = doc.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = new URL('./index.css', import.meta.url).href;
      doc.head.append(stylesheet);
      const menu = doc.querySelector('.gwt-MenuItem');
      const integrated = menu?.textContent.includes('Open from My files') &&
        menu.textContent.includes('Save As to My files');
      if (integrated) installMeasurementMenu(menu);
      observeFileControls(integrated);
      load(divider);
      tell('Voltage divider example loaded. Save to My files to keep changes.');
      if (['mirror', 'temporary'].includes(w.launchContext?.storage) && w.launchContext.owner === owner) {
        open(w.launchContext.path, {initialLoad: true});
      }
    } catch (error) {
      tell('Could not initialize simulator: ' + error.message);
    }
  }
  function interacted(){interaction++;}function detachInput(){if(inputDocument){inputDocument.removeEventListener('pointerdown',interacted,true);inputDocument.removeEventListener('keydown',interacted,true);inputDocument=null;}}
  frame.addEventListener('load',()=>{if(!valid())return;detachInput();inputDocument=frame.contentDocument;inputDocument?.addEventListener('pointerdown',interacted,true);inputDocument?.addEventListener('keydown',interacted,true);clearInterval(poll);poll=setInterval(loaded,100);loaded();});timeout=setTimeout(()=>{clearInterval(poll);tell('CircuitJS did not finish loading.');},30000);
  async function open(selected,{initialLoad=false}={}){if(!sim){tell('The simulator is still loading.');return;}if(busy||!valid())return;busy=true;let opened=false,broken=false,storageContext=null,restoreError=null;try{if(!await discard())return;const before=designSnapshot(),atInteraction=interaction;const choice=selected||await host.storage.pickFile({extensions:['.circuit','.txt'],signal:host.signal});if(!choice||!valid())return;const c=await workspaceMirrorContext(),p=c.path(choice);storageContext=c;let f;try{f=await c.files.read(p);}catch(e){if(c.valid()&&e.message==='File not found.')broken=true;throw e;}if(!valid()||!c.valid())return;if(initialLoad&&w.launchContext?.sha256&&f.sha256!==w.launchContext.sha256)throw Error('The selected file changed. Reopen it from Files.');if(f.status==='conflict')throw Error('Resolve this file conflict in Files first.');let text;try{if(f.data.length>1024*1024)throw Error('Circuit file exceeds 1 MiB.');text=new TextDecoder('utf-8',{fatal:true}).decode(f.data);}catch(e){broken=true;throw e;}if(designSnapshot()!==before||interaction!==atInteraction)throw Error('The circuit changed while opening; try again.');try{load(text);}catch(e){if(/^(?:Circuit files must be|Not a recognized CircuitJS circuit\.|Invalid circuit XML\.|Circuit contains an unrecognized or incomplete component\.|No circuit components were loaded\.|Some circuit components were not recognized\.)/.test(e.message))broken=true;throw e;}clearRecovery();state.path=p;state.version=f.version;w.launchContext=Object.freeze({version:1,storage:c.storage||'mirror',path:p,owner,sha256:f.sha256});path.value=p;w.title=p.split('/').pop()+' — Circuit Simulator';watch(c,p);opened=true;tell('Opened '+p+'.');}catch(e){restoreError=e.message;tell('Could not open circuit: '+e.message+(uncertain?'':'. The current circuit remains open.'));}finally{if(initialLoad&&!opened&&valid()&&!state.path&&w.launchContext?.path===selected){if(broken&&storageContext?.valid()){clearRecovery();w.launchContext=null;w.title='Circuit Simulator';}else{recoveryPath=selected;retry.hidden=false;if(restoreError)tell('Could not restore '+selected+': '+restoreError+'. Retry when storage is available, or save the current circuit separately.');}}busy=false;}}
  async function save(selected){if(!sim){tell('The simulator is still loading.');return;}if(uncertain){tell('The circuit is uncertain. Reopen a saved circuit or load an example before saving.');return;}if(busy||!valid())return;if(!selected&&!state.path)return saveAs();busy=true;saving=true;try{const destination=selected||state.path,snapshot=sim.exportCircuit(),design=sim.exportCircuitDesign(),atInteraction=interaction;if(!snapshot||snapshot.length>1024*1024)throw Error('Circuit is empty or exceeds 1 MiB.');const c=await workspaceMirrorContext(),p=savePath(c, destination, 'circuit');if(!/\.(circuit|txt)$/i.test(p))throw Error('Use a .circuit or .txt filename.');let expected=null;try{const old=await c.files.stat(p);if(old.status==='conflict')throw Error('Resolve the file conflict in Files first.');if(p===state.path&&state.version){if(old.version!==state.version)throw Error('The saved circuit changed. Save a copy or reopen it.');}else{if(!await host.ui.confirm('Replace '+p+'?',{title:'Replace file?',confirmLabel:'Replace',cancelLabel:'Keep existing',danger:true,signal:host.signal}))return;if(!valid()||!c.valid())return;let current;try{current=await c.files.stat(p);}catch(e){if(e.message==='File not found.')throw Error('The file was removed while the confirmation was open. Check Files and try again.');throw e;}if(current.status==='conflict'||current.version!==old.version)throw Error('The file changed while the confirmation was open. Check Files and try again.');}expected=old.version;}catch(e){if(e.message!=='File not found.')throw e;if(p===state.path&&state.version)throw Error('The saved circuit was removed. Save a copy or reopen it.');}if(!valid()||!c.valid())return;const result=await c.files.write(p,snapshot,expected);if(!valid()||!c.valid())return;clearRecovery();state.path=p;state.version=result.version;w.launchContext=Object.freeze({version:1,storage:c.storage||'mirror',path:p,owner,sha256:result.sha256});path.value=p;baselineFull=snapshot;baselineDesign=design;baselineInteraction=atInteraction;w.title=p.split('/').pop()+' — Circuit Simulator';tell(result.status==='conflict'?'Saved locally with conflicting copies. Resolve them in Files.':changed()?'Saved an earlier state; newer changes are unsaved.':'Saved to My files: '+p+'.');watch(c,p);}catch(e){tell('Could not save circuit: '+e.message);}finally{saving=false;busy=false;}}
  async function saveAs(){if(busy||!valid()||!sim)return;busy=true;let chosen;try{chosen=await host.ui.prompt('Save circuit to My files:',{title:'Save circuit as',value:path.value,confirmLabel:'Save',signal:host.signal});}finally{busy=false;}if(chosen===null||!valid())return;await save(chosen);}
  async function exportImage(exported){
    if(busy||!valid()||!sim)return;if(uncertain){tell('The circuit is uncertain. Reopen a saved circuit or load an example before exporting.');return;}
    const {format,data}=exported||{},limit=128*1024*1024;
    if(!['png','svg'].includes(format)||typeof data!=='string'||data.length>Math.ceil(limit*4/3)+128||(format==='png'&&!data.startsWith('data:image/png;base64,'))){tell('Could not export the circuit image.');return;}
    busy=true;saving=true;
    try{
      const capturedDesign=designSnapshot();
      const suggested=(state.path||path.value).replace(/\.(?:circuit|txt)$/i,'')+'.'+format;
      const chosen=await host.ui.prompt('Save image to My files:',{title:'Export circuit image',value:suggested,confirmLabel:'Save',signal:host.signal});
      if(chosen===null||!valid())return;
      const c=await workspaceMirrorContext(),p=savePath(c, chosen, format);if(!p.toLowerCase().endsWith('.'+format))throw Error('Use a .'+format+' filename.');
      let expected=null,old;
      try{old=await c.files.stat(p);}catch(e){if(e.message!=='File not found.')throw e;}
      if(old){if(old.status==='conflict')throw Error('Resolve the file conflict in Files first.');if(!await host.ui.confirm('Replace '+p+'?',{title:'Replace file?',confirmLabel:'Replace',cancelLabel:'Keep existing',danger:true,signal:host.signal}))return;if(!valid()||!c.valid())return;let current;try{current=await c.files.stat(p);}catch(e){if(e.message==='File not found.')throw Error('The file was removed while the confirmation was open. Check Files and try again.');throw e;}if(current.status==='conflict'||current.version!==old.version)throw Error('The file changed while the confirmation was open. Check Files and try again.');expected=old.version;}
      let blob;
      if(format==='png'){
        const encoded=data.slice('data:image/png;base64,'.length),parts=[];
        for(let i=0;i<encoded.length;i+=262144){const chunk=atob(encoded.slice(i,i+262144)),bytes=new Uint8Array(chunk.length);for(let j=0;j<chunk.length;j++)bytes[j]=chunk.charCodeAt(j);parts.push(bytes);}
        blob=new Blob(parts,{type:'image/png'});
      }else blob=new Blob([data],{type:'image/svg+xml'});
      if(!blob.size||blob.size>limit)throw Error('Image export exceeds 128 MiB or is empty.');
      if(!valid()||!c.valid())return;const result=await c.files.write(p,blob,expected);if(!valid()||!c.valid())return;
      let designChanged=null;try{designChanged=designSnapshot()!==capturedDesign;}catch{}
      tell(result.status==='conflict'?'Image saved locally with conflicting copies. Resolve them in Files.':designChanged===null?'Circuit image saved to '+p+'; could not verify whether the circuit changed during export.':designChanged?'Earlier circuit image saved to '+p+'; the circuit has newer changes that are not in the image.':'Circuit image snapshot saved to My files: '+p+'.');
    }catch(e){tell('Could not export circuit image: '+e.message);}finally{saving=false;busy=false;}
  }
  // This is a snapshot of the simulated output probes, not a waveform or a
  // measurement of a physical circuit. Capture synchronously at one time step.
  function probeSnapshot(){
    if(uncertain)throw Error('Reopen a saved circuit or load an example first.');
    if(!sim||!valid())throw Error('The simulator is not ready.');
    if(!sim.isRunning())throw Error('Start the simulation before capturing readings.');
    const time=sim.getTime(),probes=sim.getElements().filter(e=>e.getType()==='OutputElm');
    if(!Number.isFinite(time)||time<=0)throw Error('Wait for the simulation to advance before capturing readings.');
    if(!probes.length)throw Error('Add an output probe before capturing readings.');
    if(probes.length>256)throw Error('A snapshot can contain at most 256 output probes.');
    const values=probes.map(e=>e.getVoltage(0));
    if(values.some(v=>!Number.isFinite(v)))throw Error('A probe reading is not finite; check the simulation.');
    return {time,values};
  }
  async function saveProbeReadings(){
    if(busy||!valid()||!sim)return;
    busy=true;saving=true;
    try{
      const {time,values}=probeSnapshot();
      const csv='Output probe (simulator element order),Voltage relative to ground (V),Simulation time (s)\r\n'+values.map((v,i)=>`${i+1},${v},${time}\r\n`).join('');
      const suggested=(state.path||path.value).replace(/\.(?:circuit|txt)$/i,'')+'-readings.csv';
      const chosen=await host.ui.prompt('Save this simulated instant to My files. Output probes are numbered in simulator element order.',{title:'Save probe readings',value:suggested,confirmLabel:'Save',signal:host.signal});
      if(chosen===null||!valid())return;
      const c=await workspaceMirrorContext(),p=savePath(c, chosen, 'csv');if(!p.toLowerCase().endsWith('.csv'))throw Error('Use a .csv filename.');
      let old,expected=null;try{old=await c.files.stat(p);}catch(e){if(e.message!=='File not found.')throw e;}
      if(old){
        if(old.status==='conflict')throw Error('Resolve the file conflict in Files first.');
        if(!await host.ui.confirm('Replace '+p+'?',{title:'Replace file?',confirmLabel:'Replace',cancelLabel:'Keep existing',danger:true,signal:host.signal}))return;
        if(!valid()||!c.valid())return;
        let current;try{current=await c.files.stat(p);}catch(e){if(e.message==='File not found.')throw Error('The file was removed while the confirmation was open. Check Files and try again.');throw e;}
        if(current.status==='conflict'||current.version!==old.version)throw Error('The file changed while the confirmation was open. Check Files and try again.');expected=old.version;
      }
      if(!valid()||!c.valid())return;const result=await c.files.write(p,new Blob([csv],{type:'text/csv'}),expected);if(!valid()||!c.valid())return;
      tell(result.status==='conflict'?'Probe readings saved locally with conflicting copies. Resolve them in Files.':'Simulated probe snapshot saved to My files: '+p+'.');
    }catch(e){tell('Could not save probe readings: '+e.message);}finally{saving=false;busy=false;}
  }
  function installMeasurementMenu(menu){
    const list=menu?.querySelector('ul.menuDropdown');if(!list||list.querySelector('[data-codi-probe-readings]'))return;
    const item=frame.contentDocument.createElement('li');item.className='menuItem';item.tabIndex=0;item.setAttribute('role','menuitem');item.dataset.codiProbeReadings='';item.textContent='Save probe readings to My files…';
    const activate=e=>{e.preventDefault();e.stopPropagation();frame.contentDocument.body.click();void saveProbeReadings();};
    item.addEventListener('click',activate);item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')activate(e);});list.append(item);
  }
  async function folder(){try{const dir=await host.storage.pickFolder({signal:host.signal});if(dir===null||!valid())return;const c=await workspaceMirrorContext();if(!valid()||!c.valid())return;path.value=c.path((dir==='/'?'':dir)+'/'+c.name(path.value.split('/').pop()));}catch(e){tell('Could not choose folder: '+e.message);}}
  function receive(e){if(!valid()||e.origin!==location.origin||e.source!==frame.contentWindow)return;if(e.data?.codiCircuitSave===true)save();else if(e.data?.codiCircuitOpen===true)open();else if(e.data?.codiCircuitSaveAs===true)saveAs();else if(e.data?.codiCircuitExport)exportImage(e.data.codiCircuitExport);else if(e.data?.codiCircuitExportError)tell('Could not render the circuit image.');else if(['divider','filter','rectifier'].includes(e.data?.codiCircuitExample))loadExample(e.data.codiCircuitExample);else if(typeof e.data?.codiCircuitLibrary==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]*\.txt$/.test(e.data.codiCircuitLibrary))loadExample(null,e.data.codiCircuitLibrary);}window.addEventListener('message',receive);
  const examples={divider:{name:'Voltage divider',description:'Two equal resistors divide a 10 V source to about 5 V.',text:divider},filter:{name:'RC low-pass filter',description:'A resistor and capacitor reduce faster changes in an input signal.',file:'filt-lopass.txt'},rectifier:{name:'Half-wave rectifier',description:'A diode passes one polarity of an alternating signal through the load.',file:'rectify.txt'}};
  const exampleSelect=document.createElement('select');exampleSelect.setAttribute('aria-label','Circuit example');for(const [value,example] of Object.entries(examples)){const option=document.createElement('option');option.value=value;option.textContent=example.name;exampleSelect.append(option);}const exampleHint=make('p','circuitjs-example-hint');function describe(){exampleHint.textContent=examples[exampleSelect.value].description;}exampleSelect.addEventListener('change',describe);describe();
  async function loadExample(exampleName,libraryFile=null){if(!sim){tell('The simulator is still loading.');return;}if(busy||!valid())return;busy=true;try{if(!await discard())return;const selected=libraryFile?{name:libraryFile==='blank.txt'?'Blank circuit':'Library example',file:libraryFile,blank:libraryFile==='blank.txt'}:examples[exampleName||exampleSelect.value],before=designSnapshot(),atInteraction=interaction;let text=selected.text;if(selected.file){const response=await fetch(new URL('./node_modules/circuitjs-build/circuitjs/circuits/'+selected.file,import.meta.url));if(!response.ok)throw Error('The example could not be loaded.');text=await response.text();}if(!valid())return;if(designSnapshot()!==before||interaction!==atInteraction)throw Error('The circuit changed while loading; try again.');load(text,!!selected.blank);clearRecovery();state.path=null;state.version=null;w.launchContext=null;path.value='/'+selected.name+'.circuit';w.title='Untitled — Circuit Simulator';baselineDesign='';unwatch();unwatch=()=>{};watchSerial++;checkSerial++;fileWarning.hidden=true;fileWarning.textContent='';tell(selected.name+' loaded. Save to My files to keep it.');}catch(e){tell('Could not load example: '+e.message+(uncertain?'':'. The current circuit remains open.'));}finally{busy=false;}}
  bar.append(exampleSelect,textButton('Load example',()=>loadExample()),textButton('Open My files',()=>open()),textButton('Save to My files',()=>save(path.value)),textButton('Save As',saveAs));
  const details=document.createElement('details'),summary=make('summary','','Save location'),locations=make('div','circuitjs-toolbar');locations.append(path,textButton('Choose folder',folder),textButton('Save probe readings',saveProbeReadings));details.append(summary,locations);
  const note=make('p','circuitjs-note','Analog simulation runs on your device.');const sources=document.createElement('a');sources.href=new URL('./node_modules/circuitjs-build/corresponding-source.zip',import.meta.url).href;sources.textContent='Source and licenses';note.append(' ',sources);
  const lesson=document.createElement('details'),lessonTitle=make('summary','','Try the voltage divider'),lessonText=make('p','', 'The starting circuit has a 10 V source and two equal 10 kΩ resistors. The output probe between them should read about 5 V in magnitude relative to ground. Change a resistor and compare the simulated output with Vout = Vin × Rbottom / (Rtop + Rbottom). Load the Voltage divider example to start again. Save the circuit to My files, or save the probe readings for a simulated voltage snapshot.');lesson.className='circuitjs-lesson';lesson.append(lessonTitle,lessonText);
  body.append(bar,exampleHint,details,frame,fileWarning,status,retry,note,lesson);
  if(host.commands){
    const check=args=>{if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length)throw Error('Invalid command arguments.');if(!valid()||!body.isConnected||!sim)throw Error('The simulator is not ready.');if(busy||uncertain)throw Error('Finish the current operation or reopen the circuit first.');};
    const inspect=host.commands.register({id:'inspect',description:'Inspect this simulated circuit and its saved-file state.',parameters:{type:'object',additionalProperties:false}},args=>{check(args);return {path:state.path,dirty:changed(),running:!!sim.isRunning(),components:sim.getElements().length,notice:fileWarning.hidden?'':fileWarning.textContent,note:'Simulation does not validate physical hardware.'};});host.onDispose(inspect);
    const probes=host.commands.register({id:'read-probes',description:'Read the current simulated output-probe voltages relative to ground.',parameters:{type:'object',additionalProperties:false}},args=>{check(args);const {time,values}=probeSnapshot();return {timeSeconds:time,probes:values.map((voltage,index)=>({number:index+1,voltage})),note:'Simulated instant, not a physical measurement.'};});host.onDispose(probes);
  }
  return {element:body,dispose(){
    if(disposed)return;
    disposed=true;
    watchSerial++;
    unwatch();
    delete state.hasChanges;
    clearInterval(poll);
    clearTimeout(timeout);
    detachFileControls();
    detachInput();
    window.removeEventListener('message',receive);
    try{sim?.setSimRunning(false);}catch{}
    sim=null;
    // WebOS handles unsaved edits before disposal. Navigating the iframe would
    // invoke CircuitJS's standalone beforeunload handler after that check.
    frame.remove();
  }};
}
