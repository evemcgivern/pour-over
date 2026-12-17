// Dependency-free smoke test: fake DOM and clock, not a browser/device test.
const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const el=new Map();
let now=0, nextInterval=0, intervals=new Map(), store=new Map();
class Element {
 constructor(id=''){this.id=id;this.children=[];this.options=[];this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.checked=false;this.validity={valid:true};this.handlers={};this.attrs={};this.classList={toggle(){}};}
 append(...x){this.children.push(...x); if(this.id==='input-unit'||this.id==='output-unit')this.options=this.children;}
 replaceChildren(...x){this.children=x;this.options=x;}
 addEventListener(name,cb){this.handlers[name]=cb;}
 dispatch(name){this.handlers[name]?.({preventDefault(){}});}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this.attrs[k];}
 focus(){}
}
for(const id of html.matchAll(/\bid="([^"]+)"/g))el.set(id[1],new Element(id[1]));
const groups={};for(const x of html.matchAll(/<input type="radio" name="([^"]+)" value="([^"]+)"([^>]*)>/g)){const e=new Element;e.value=x[2];e.checked=x[3].includes('checked');(groups[x[1]]??=[]).push(e);}
for(const group of Object.values(groups)){
 for(const e of group){
  let v=e.checked;
  Object.defineProperty(e,'checked',{get:()=>v,set(next){v=Boolean(next);if(v)for(const other of group)if(other!==e)other.checked=false;}});
 }
}
el.get('amount').value='12';
el.get('timer-sound').checked=false;
const taste=el.get('taste-result');
for (const match of html.matchAll(/<option value="([^"]*)">([^<]+)<\/option>/g)){const e=new Element;e.value=match[1];e.textContent=match[2];taste.options.push(e);}
const doc={querySelector(sel){if(sel.startsWith('#'))return el.get(sel.slice(1))||null;const m=sel.match(/input\[name="([^"]+)"\]:checked/);if(m)return groups[m[1]].find(e=>e.checked);throw Error(sel)},querySelectorAll(sel){const m=sel.match(/input\[name="([^"]+)"\]/);if(m)return groups[m[1]];throw Error(sel)},createElement(){return new Element},addEventListener(){},hidden:false};
class MockDate extends Date {static now(){return now;}}
const ctx={document:doc,navigator:{},window:{matchMedia:()=>({matches:false}),addEventListener(){},confirm:()=>true},localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},Date:MockDate,Math,JSON,Set,Object,Number,String,Array,console,setTimeout:()=>0,clearTimeout(){},setInterval:(cb)=>{const id=++nextInterval;intervals.set(id,cb);return id},clearInterval:id=>intervals.delete(id)};
vm.runInNewContext(src,ctx);
const get=id=>el.get(id), value=id=>get(id).textContent;
function radio(group,v){for(const e of groups[group])e.checked=e.value===v;groups[group].find(e=>e.checked).dispatch('change');}
function change(id,v){get(id).value=v;get(id).dispatch('change');}
function advance(s){now+=s*1000;for(const cb of intervals.values())cb();}
function click(id){get(id).dispatch('click');}
assert.equal(groups.ratio.length,9);
assert.match(value('timer-recipe'),/1 : 16/);
radio('known','water');change('input-unit','floz');change('amount','20');
assert.match(value('timer-recipe'),/20 US fl oz/);
assert.equal(value('timer-pour'),'Add 3.75 US fl oz');
const steps=get('timer-steps').children.slice(0,4).map(x=>x.children[1].children[1].textContent);
assert.equal(steps.reduce((a,x)=>a+Math.round(parseFloat(x.slice(4))*100),0),2000);
console.log('Per-pour quantities:',steps);
click('timer-toggle');assert.equal(get('amount').disabled,true);
advance(45);assert.equal(value('timer-stage'),'First pour');
click('timer-toggle');assert.equal(value('timer-next'),'Timer paused');
const snap=value('brew-clock');advance(30);assert.equal(value('brew-clock'),snap);
click('timer-toggle');advance(45);assert.equal(value('timer-stage'),'Second pour');
advance(45);assert.equal(value('timer-stage'),'Final pour');
advance(135);assert.equal(value('timer-stage'),'Check drainage');assert.equal(get('timer-finish').hidden,false);
click('timer-finish');assert.equal(value('timer-stage'),'Brew complete');assert.equal(get('amount').disabled,false);
const finish=value('brew-clock');advance(20);assert.equal(value('brew-clock'),finish);
click('timer-reset');assert.equal(value('brew-clock'),'00:00');
radio('concentration','less');assert.equal(groups.ratio.find(e=>e.checked).value,'18');
radio('ratio','20');assert.match(value('timer-recipe'),/1 : 20/);
change('taste-result','strong');assert.match(value('taste-guidance'),/already at 1 : 20/);
change('amount','');assert.equal(get('timer-toggle').disabled,true);
change('amount','20');assert.equal(get('timer-toggle').disabled,false);
radio('known','coffee');change('input-unit','g');change('amount','37');radio('concentration','balanced');
assert.match(value('timer-recipe'),/37 g coffee/);assert.match(value('timer-scale'),/Add 111 g/);
radio('known','cup');change('input-unit','floz');change('amount','20');
assert.match(value('timer-recipe'),/23\.02 US fl oz water/);
change('taste-result','dry');assert.match(value('taste-guidance'),/astringency/);
get('brew-note').value='Test brew';click('save-brew');assert.match(store.get('pour-over-live-brew-history-v1'),/Test brew/);
assert.match(html,/<details[^>]*id="brew-guide"/);
console.log('PASS: all three modes, nine ratios, scaling, rounding, pause/resume, exact stage transitions, finish/reset, invalid and empty input, taste tips and history.');
