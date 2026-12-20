// Dependency-free smoke test: fake DOM and clock, not a browser/device test.
const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function runSmoke(initialPreferences) {
const el=new Map();
let now=0, nextInterval=0, intervals=new Map(), store=new Map(), activeElement=null;
const preferenceKey = 'pour-over-live-brew-measurement-v1';
if (initialPreferences !== null) store.set(preferenceKey, JSON.stringify(initialPreferences));
class Element {
 constructor(id=''){this.id=id;this.children=[];this.options=[];this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.checked=false;this.validity={valid:true};this.handlers={};this.attrs={};this.classList={toggle(){}};}
 append(...x){for(const child of x){if(child.parent) child.parent.children=child.parent.children.filter(e=>e!==child); child.parent=this; this.children.push(child);} if(this.id==='input-unit'||this.id==='output-unit')this.options=this.children;}
 replaceChildren(...x){for(const child of this.children) child.parent=null;this.children=[];this.append(...x);this.options=this.children;}
 addEventListener(name,cb){this.handlers[name]=cb;}
 dispatch(name){this.handlers[name]?.({preventDefault(){}});}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this.attrs[k];}
 getAttribute(k){return this.attrs[k]??null;}
 focus(){activeElement=this;}
 showModal(){this.open=true;}
 close(){this.open=false;this.dispatch("close");}
}
for(const id of html.matchAll(/\bid="([^"]+)"/g))el.set(id[1],new Element(id[1]));
el.get('timer-inline').append(el.get('timer-workspace'));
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
for (const match of html.match(/<select id="taste-result"[^>]*>([\s\S]*?)<\/select>/)[1].matchAll(/<option value="([^"]*)">([^<]+)<\/option>/g)){const e=new Element;e.value=match[1];e.textContent=match[2];taste.options.push(e);}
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
assert.match(value('timer-recipe-ratio'),/Ratio 1:16/);
assert.equal(get('water-unit').value, initialPreferences?.waterUnit || 'floz');
assert.equal(get('show-scale-targets').checked, initialPreferences?.showScale || false);
assert.equal(get('timer-scale').hidden, !initialPreferences?.showScale);
if(initialPreferences?.waterUnit === 'ml') assert.equal(get('amount').value, '354.9');
radio('known','water');change('water-unit','floz');change('amount','20');
get('show-scale-targets').checked=false;get('show-scale-targets').dispatch('change');
assert.match(value('timer-recipe-water'),/20 US fl oz/);
assert.equal(value('timer-pour'),'Add 3.75 US fl oz');
const steps=get('timer-steps').children.slice(0,4).map(x=>x.children[1].children[1].textContent);
assert.equal(steps.reduce((a,x)=>a+Math.round(parseFloat(x.slice(4))*100),0),2000);
assert.equal(get('timer-scale').hidden,true);
assert.equal(get('timer-steps').children[0].children[1].children.length,2);
// Unit changes convert the entered amount rather than reinterpreting its number.
change('water-unit','ml');
assert.equal(get('amount').value,'591.5');
assert.equal(value('timer-pour'),'Add 110.9 mL');
assert.equal(get('timer-steps').children.slice(0,4).reduce((a,x)=>a+Math.round(parseFloat(x.children[1].children[1].textContent.slice(4))*10),0),5915);
assert.match(value('timer-recipe-water'),/591.5 mL water/);
assert.match(value('formula'),/591.5 mL water/);
change('water-unit','g');
assert.equal(get('amount').value,'591.5');
assert.match(value('timer-pour'),/110.9 g/);
change('water-unit','oz');
assert.match(value('timer-pour'),/3.91 oz by weight/);
change('water-unit','floz');
assert.equal(get('amount').value,'20');
assert.equal(value('timer-pour'),'Add 3.75 US fl oz');
assert.deepEqual(JSON.parse(store.get(preferenceKey)), {waterUnit:'floz',showScale:false});
console.log('Per-pour quantities:',steps);
// A single workspace moves into focus mode and back without restarting.
assert.equal(get('timer-focus').hidden,false);
const workspace=get('timer-workspace');
click('timer-focus');
assert.equal(get('timer-focus-dialog').open,true);
assert.equal(workspace.parent,get('timer-focus-content'));
assert.equal(activeElement,get('timer-focus-title'));
click('timer-focus-exit');
assert.equal(workspace.parent,get('timer-inline'));
assert.equal(activeElement,get('timer-focus'));
click('timer-toggle');assert.equal(get('amount').disabled,true);
assert.equal(intervals.size,1);
advance(10);
click('timer-focus');
assert.equal(workspace.parent,get('timer-focus-content'));
assert.equal(value('brew-clock'),'00:10');
assert.equal(intervals.size,1);
advance(10);
get('timer-focus-dialog').close(); // native dialog dismissal
assert.equal(workspace.parent,get('timer-inline'));
assert.equal(value('brew-clock'),'00:20');
assert.equal(intervals.size,1);
assert.equal(get('water-unit').disabled,true);
advance(25);assert.equal(value('timer-stage'),'First pour');
const runningTime = value('brew-clock');
get('show-scale-targets').checked=true;get('show-scale-targets').dispatch('change');
assert.equal(value('brew-clock'),runningTime);
assert.equal(get('timer-scale').hidden,false);
assert.match(value('timer-scale'),/^Scale total /);
assert.match(value('timer-status'),/^Scale total /);
assert.equal(get('timer-steps').children[0].children[1].children.length,3);
assert.deepEqual(JSON.parse(store.get(preferenceKey)), {waterUnit:'floz',showScale:true});
get('show-scale-targets').checked=false;get('show-scale-targets').dispatch('change');
assert.equal(get('timer-scale').hidden,true);
click('timer-toggle');assert.equal(value('timer-next'),'Timer paused');
const snap=value('brew-clock');advance(30);assert.equal(value('brew-clock'),snap);
click('timer-toggle');assert.match(value('timer-status'),/Brew timer resumed/);advance(45);assert.equal(value('timer-stage'),'Second pour');
advance(45);assert.equal(value('timer-stage'),'Final pour');
advance(135);assert.equal(value('timer-stage'),'Check drainage');assert.equal(get('timer-finish').hidden,false);
click('timer-finish');assert.equal(activeElement,get('timer-reset'));assert.equal(intervals.size,0);assert.equal(value('timer-stage'),'Brew complete');assert.equal(get('amount').disabled,false);assert.equal(get('water-unit').disabled,false);
const finish=value('brew-clock');advance(20);assert.equal(value('brew-clock'),finish);
click('timer-reset');assert.equal(activeElement,get('timer-toggle'));assert.equal(value('brew-clock'),'00:00');
radio('concentration','less');assert.equal(groups.ratio.find(e=>e.checked).value,'18');
radio('ratio','20');assert.match(value('timer-recipe-ratio'),/Ratio 1:20/);
change('taste-result','strong');assert.match(value('taste-guidance'),/already at 1 : 20/);
change('amount','');assert.equal(get('timer-toggle').disabled,true);assert.equal(get('timer-recipe').hidden,true);
change('amount','20');assert.equal(get('timer-toggle').disabled,false);assert.equal(get('timer-recipe').hidden,false);
radio('known','coffee');change('input-unit','g');change('amount','37');radio('concentration','balanced');
assert.match(value('timer-recipe-coffee'),/37 g coffee/);
assert.equal(get('input-unit-box').hidden,false);
change('water-unit','ml');assert.equal(get('amount').value,'37');assert.equal(value('result-value'),'592 mL');assert.equal(value('timer-pour'),'Add 111 mL');
change('water-unit','g');assert.equal(value('result-value'),'592 g');
get('show-scale-targets').checked=true;get('show-scale-targets').dispatch('change');assert.equal(value('timer-scale'),'Scale total 111 g');
radio('known','cup');change('water-unit','floz');change('amount','20');
assert.equal(get('input-unit-box').hidden,true);
assert.match(value('timer-recipe-water'),/23\.02 US fl oz water/);
assert.equal(value('secondary-value'),'23.02 US fl oz');
change('water-unit','ml'); assert.match(value('secondary-value'),/mL$/);assert.match(value('timer-recipe-water'),/mL water/);
change('taste-result','dry');assert.match(value('taste-guidance'),/astringency/);
get('brew-note').value='Test brew';click('save-brew');assert.match(store.get('pour-over-live-brew-history-v1'),/Test brew/);
assert.match(get('history-list').children[0].children[0].children[0].textContent,/mL water/);
assert.match(html,/<details[^>]*id="brew-guide"/);
assert.match(html,/<dialog[^>]*aria-labelledby="timer-focus-title"/);
assert.match(html,/<details class="timer-details">\s*<summary>Pour schedule/);
assert.match(html,/<details class="timer-details">\s*<summary>Timer settings/);
console.log('PASS: all three modes, nine ratios, four water units, conversion, increments, saved preference, optional scale targets, one timer across focus mode, pause/resume, stage transitions, finish/reset, empty input, taste tips and history.');
}
runSmoke(null);
runSmoke({waterUnit:'ml',showScale:true});
