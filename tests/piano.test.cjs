const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
const source = html.split('<script>')[1].split('</script>')[0];

function setup() {
  const events = {}, elements = {}, notes = [];
  const element = () => ({ classList:{ add(){}, remove(){}, toggle(){} }, style:{},
    dataset:{}, appendChild(){}, setAttribute(){}, querySelectorAll(){return []} });
  const document = {
    getElementById: key => elements[key] ??= element(), createElement:element,
    querySelectorAll:()=>[], querySelector:()=>null,
    addEventListener(key,cb){ events[key]=cb; },
    documentElement:{ async requestFullscreen(){ throw Error('denied') } },
  };
  const context = vm.createContext({ document, notes, navigator:{},
    window:{ addEventListener(){}, matchMedia:()=>({matches:true}) },
    localStorage:{ getItem(){ throw Error('disabled') } },
    setTimeout(){} });
  const run = code => vm.runInContext(code,context);
  run(source);
  run('playMidi = m => notes.push(m)');
  return {run,notes,events,elements};
}

test('delivery copy stays identical', () => {
  assert.equal(html,fs.readFileSync('outputs/index.html','utf8'));
});
test('free play respects piano keys and resumes the previous song position', async () => {
  const {run,notes} = setup();
  await run('enterLock()');
  run("nextNote({}); changeMode(true); nextNote({code:'KeyA'}); nextNote({code:'KeyK'})");
  assert.deepEqual(notes.slice(-2), [60,72]);
  run("nextNote({target:{closest:()=>({dataset:{idx:'3'}})}})");
  assert.equal(notes.at(-1),65);
  assert.equal(run('idx'),1);
  run('changeMode(false); nextNote({})');
  assert.equal(run('idx'),2);
});
test('held key repeats do not advance and Escape leaves a working exit', async () => {
  const {run,events,notes}=setup();
  await run('enterLock()');
  const event = {key:'a',code:'KeyA',preventDefault(){},stopPropagation(){}};
  events.keydown(event);
  events.keydown({...event,repeat:true});
  assert.equal(notes.length,1);
  events.keydown({...event,key:'Escape'});
  assert.equal(run('locked'),false);
  assert.equal(run('heldKeys.size'),0);
});
test('a wake lock resolving after exit is released', async () => {
  const {run}=setup();
  run('let finish; let released=0; navigator.wakeLock={request:()=>new Promise(r=>finish=r)}');
  await run('enterLock()');
  run('exitLock(); finish({release:async()=>{released++}})');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(run('released'),1);
  assert.equal(run('wakeLock'),null);
});
