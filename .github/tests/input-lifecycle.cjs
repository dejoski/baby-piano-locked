function inspectLifecycle(html, parse = js => new Function(js)) {
  const blocks=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .filter(m=>m[0].startsWith("<script>"));
  if(blocks.length!==1) throw Error("Expected one executable inline script");
  const js=blocks[0][1];
  // Parse only: never execute the full script, song data or audio.
  parse(js);
  const start="let heldKeys=new Set();", end='window.addEventListener("beforeunload",';
  const a=js.indexOf(start), b=js.indexOf(end,a);
  if(a<0||b<a||js.indexOf(start,a+1)>=0||js.indexOf(end,b+1)>=0)
    throw Error("Input lifecycle boundaries changed: review the test");
  const handlers=js.slice(a,b);
  const make=(locked=true)=>{
    const docListeners=new Map(), winListeners=new Map();
    let calls=0;
    const add=(lookup)=>(type,fn)=>{
      if(lookup.has(type)) throw Error("Duplicate listener "+type);
      lookup.set(type,fn);
    };
    const document={hidden:false,addEventListener:add(docListeners)};
    const window={addEventListener:add(winListeners)};
    let exited=false;
    new Function("document","window","locked","nextNote","exitLock",handlers)
      (document,window,locked,()=>calls++,()=>{exited=true});
    const emit=(where,type,extra={})=>{
      const ev={key:"x",code:"KeyX",repeat:false,prevented:false,stopped:false,
        preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true},
        target:{closest(){return null}},touches:[{}],...extra};
      (where==="window"?winListeners:docListeners).get(type)?.(ev);
      return ev;
    };
    return {document,emit,get calls(){return calls},get exited(){return exited}};
  };
  const down=s=>s.emit("document","keydown"), up=s=>s.emit("document","keyup");
  const cases=[
    ["normal release re-arms",()=>{const s=make();const e=down(s);up(s);down(s);return s.calls===2&&e.prevented&&e.stopped}],
    ["held duplicate and OS repeat suppressed",()=>{const s=make();down(s);down(s);s.emit("document","keydown",{repeat:true});return s.calls===1}],
    ["blur re-arms",()=>{const s=make();down(s);s.emit("window","blur");down(s);return s.calls===2}],
    ["visibility hidden, no keyup or blur, next fresh press re-arms",()=>{const s=make();down(s);s.document.hidden=true;s.emit("document","visibilitychange");s.document.hidden=false;s.emit("document","visibilitychange");down(s);return s.calls===2}],
    ["visible-only event never releases active key",()=>{const s=make();down(s);s.emit("document","visibilitychange");down(s);return s.calls===1}],
    ["unlocked keyboard does not play or block",()=>{const s=make(false);const e=down(s);return s.calls===0&&!e.prevented&&!e.stopped}],
    ["mouse one shot, controls excluded",()=>{const s=make();s.emit("document","mousedown");s.emit("document","mousedown",{target:{closest(){return {}}}});return s.calls===1}],
    ["touch one shot and prevents default, controls excluded",()=>{const s=make();const e=s.emit("document","touchstart");s.emit("document","touchstart",{target:{closest(){return {}}}});return s.calls===1&&e.prevented}]
  ];
  return cases.map(([test,fn])=>({test,pass:fn()}));
}
const fs=require("node:fs");
const vm=require("node:vm");
const root=fs.readFileSync("index.html");
const offline=fs.readFileSync("outputs/index.html");
if(!root.equals(offline)) {
  console.error("Root and offline game HTML differ");
  process.exitCode=1;
} else {
  const results=inspectLifecycle(root.toString("utf8"), js=>new vm.Script(js,{filename:"inline-game.js"}));
  for(const r of results) console.log((r.pass?"PASS ":"FAIL ")+r.test);
  if(results.some(r=>!r.pass)) process.exitCode=1;
}
