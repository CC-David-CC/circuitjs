import './style.css';
import { divider } from './examples.mjs';

export function mount(host) {
  const { make, textButton } = host.ui, { mirrorFileContext, signedInSubject } = host.storage;
  const owner = signedInSubject(), body = make('div','window-content circuitjs-app'), bar = make('div','circuitjs-toolbar');
  const path = document.createElement('input'); path.value = '/Circuit-' + crypto.randomUUID() + '.circuit'; path.setAttribute('aria-label','Circuit file path');
  const status = make('p','circuitjs-status','Loading CircuitJS…'), frame = document.createElement('iframe');
  frame.title='CircuitJS analog circuit simulator'; frame.sandbox='allow-scripts allow-same-origin allow-modals';
  const frameURL=new URL('./node_modules/circuitjs-build/circuitjs.html',import.meta.url);
  // Providing the initial circuit prevents the simulator's asynchronous
  // default example loader from replacing a circuit opened by the host.
  frameURL.searchParams.set('cct',divider);frame.src=frameURL.href;
  const upload = document.createElement('input');upload.type='file';upload.accept='.circuit,.txt';upload.setAttribute('aria-label','Upload circuit file');
  let disposed=false, sim=null, poll=null, timeout=null, version=null, savedPath=null, baseline='', busy=false;
  const valid=()=>!disposed&&!host.signal.aborted&&owner===signedInSubject();
  const tell=text=>{if(valid())status.textContent=text;};
  const changed=()=>{try{return !!sim&&sim.exportCircuit()!==baseline;}catch{return false;}};
  const discard=()=>!changed()||confirm('Discard unsaved circuit changes?');
  function load(text) { if(!sim)throw Error('The simulator is still loading.');if(typeof text!=='string'||!text.trim()||text.length>1024*1024)throw Error('Circuit files must be 1 MiB or smaller.');sim.importCircuit(text,false);baseline=sim.exportCircuit(); }
  function loaded(){if(!valid())return;try{const candidate=frame.contentWindow?.CircuitJS1;if(!candidate)return;sim=candidate;clearInterval(poll);clearTimeout(timeout);load(divider);tell('Voltage divider example loaded. Save to My files to keep changes.');}catch(e){tell('Could not initialize simulator: '+e.message);}}
  frame.addEventListener('load',()=>{if(!valid())return;clearInterval(poll);poll=setInterval(loaded,100);loaded();});
  timeout=setTimeout(()=>{clearInterval(poll);tell('CircuitJS did not finish loading.');},30000);
  async function open(){if(!sim){tell('The simulator is still loading.');return;}if(!discard())return;try{const p=await host.storage.pickFile({extensions:['.circuit','.txt'],signal:host.signal});if(!p||!valid())return;const c=await mirrorFileContext(),f=await c.files.read(p);if(!valid()||!c.valid())return;if(f.status==='conflict')throw Error('Resolve this file conflict in Files first.');const text=new TextDecoder('utf-8',{fatal:true}).decode(f.data);load(text);savedPath=p;version=f.version;path.value=p;tell('Opened '+p+'.');}catch(e){tell('Could not open circuit: '+e.message);}}
  async function save(){if(!sim){tell('The simulator is still loading.');return;}if(busy)return;busy=true;try{const snapshot=sim.exportCircuit();if(!snapshot||snapshot.length>1024*1024)throw Error('Circuit is empty or exceeds 1 MiB.');const c=await mirrorFileContext(),p=c.path(path.value);if(!/\.(circuit|txt)$/i.test(p))throw Error('Use a .circuit or .txt filename.');const r=await c.files.write(p,snapshot,p===savedPath?version:null);if(!valid()||!c.valid())return;savedPath=p;version=r.version;baseline=snapshot;tell(changed()?'Saved an earlier state; newer changes are unsaved.':'Saved on this device; syncing with the server.');}catch(e){tell('Could not save circuit: '+e.message);}finally{busy=false;}}
  function receive(e){if(valid()&&e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.codiCircuitSave===true)save();}
  window.addEventListener('message',receive);
  upload.addEventListener('change',async()=>{try{const f=upload.files?.[0];if(!f)return;if(!discard())return;if(f.size>1024*1024)throw Error('File exceeds 1 MiB.');const text=await f.text();if(!valid())return;load(text);savedPath=null;version=null;baseline='';tell('Imported '+f.name+'. Save to My files to keep it.');}catch(e){tell('Could not import circuit: '+e.message);}finally{upload.value='';}});
  bar.append(textButton('Voltage divider',()=>{if(!discard())return;try{load(divider);savedPath=null;version=null;baseline='';tell('Voltage divider loaded. Save to My files to keep it.');}catch(e){tell(e.message);}}),textButton('Open My files',open),path,textButton('Save to My files',save),upload);
  const note=make('p','circuitjs-note','Interactive analog simulation runs on your device. Save circuits to My files using the controls above.');
  const sources=document.createElement('a');sources.href=new URL('./node_modules/circuitjs-build/corresponding-source.zip',import.meta.url).href;sources.textContent='Source and licenses';
  note.append(' ',sources);
  body.append(bar,note,status,frame);
  return {element:body,dispose(){disposed=true;clearInterval(poll);clearTimeout(timeout);window.removeEventListener('message',receive);try{sim?.setSimRunning(false);}catch{}sim=null;frame.src='about:blank';frame.remove();}};
}
