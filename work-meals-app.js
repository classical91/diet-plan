const SLOTS=[['morning','🌅','Morning','Start of the day'],['afternoon','☀️','Afternoon','Midday'],['night','🌙','Night','Evening']],DAYS=[['mon','Monday'],['tue','Tuesday'],['wed','Wednesday'],['thu','Thursday'],['fri','Friday'],['sat','Saturday'],['sun','Sunday']],today=['sun','mon','tue','wed','thu','fri','sat'][new Date().getDay()],KEY='work-meals:v3';
// Starter foods seed a new browser or Reset to defaults. Saved lists own later picks;
// the one-time migration below updates only the unused older afternoon starter list.
const LEGACY_AFTERNOON_SEEDS=['Greek yogurt + nuts + fruit','Cottage cheese + fruit','Chicken or tofu grain bowl','Tuna or salmon wrap','Chickpea or lentil salad','Hummus + veg sticks + crackers','Mixed nuts + a piece of fruit','Leftover stir-fry + brown rice'];
const FOOD_SEEDS={morning:['Eggs','Oat cereals','Oatmeal'],afternoon:['Chicken sandwich','Quesadillas','Eggs','Pasta','Veggie stir fry','Veggie shake']};
const seedFoods=slot=>[...(FOOD_SEEDS[slot]||[])];
// Starting dinners, seeded once into st.dinners. `sides` are optional extras toggled per
// night and `meats` is a choice between two versions of the same dinner; a dinner added by
// hand gets the rice and veggies toggles, both off, and no meat choice.
const DINNER_SEEDS=[{id:'pizza',icon:'🍕',name:'Frozen pizza'},{id:'chicken',icon:'🍗',name:'Chicken',protein:'chicken',sides:['rice','veggies'],on:['rice','veggies']},{id:'beef',icon:'🥩',name:'Beef',protein:'beef',sides:['rice','veggies'],on:['rice','veggies']},{id:'fish',icon:'🐟',name:'Fish',protein:'fish',sides:['rice','veggies'],on:['rice','veggies']},{id:'burger',icon:'🍔',name:'Hamburger',meats:['beef','chicken']},{id:'lasagna',icon:'🍲',name:'Lasagna',protein:'beef',carb:'pasta'},{id:'pasta',icon:'🍝',name:'Pasta',carb:'pasta'},{id:'frozen-chicken-strips',icon:'🍗',name:'Frozen chicken strips',protein:'chicken'},{id:'frozen-chicken-nuggets',icon:'🍗',name:'Frozen chicken nuggets',protein:'chicken'},{id:'frozen-chicken-burger',icon:'🍔',name:'Frozen chicken burger',protein:'chicken'},{id:'ground-turkey',icon:'🦃',name:'Ground turkey',protein:'turkey',sides:['rice','veggies'],on:['rice','veggies']},{id:'shepard-pie',icon:'🥧',name:'Shepard pie',protein:'beef',carb:'potato'},{id:'chicken-lasagna',icon:'🍲',name:'Chicken lasagna',protein:'chicken',carb:'pasta'},{id:'cabbage-rolls',icon:'🥬',name:'Cabbage rolls',protein:'beef',carb:'rice'},{id:'cooked-shrimp',icon:'🍤',name:'Cooked shrimp',protein:'shrimp',sides:['rice','veggies'],on:['rice','veggies']},{id:'gyoza',icon:'🥟',name:'Gyoza'},{id:'turkey-burgers',icon:'🍔',name:'Turkey burgers',protein:'turkey'},{id:'fish-in-bags',icon:'🐟',name:'Fish in bags',protein:'fish',sides:['rice','veggies'],on:['rice','veggies']},{id:'perogies',icon:'🥟',name:'Perogies',carb:'potato'},{id:'veggie-pasta',icon:'🍝',name:'Veggie pasta',carb:'pasta'}];
// Dinners added to the seeds after lists became editable join a saved list once, on the
// upgrade to the version that introduced them, unless a dinner of the same name is there.
const PLAN_VERSION=7,DINNER_ADDITIONS=[[5,['frozen-chicken-strips','frozen-chicken-nuggets','frozen-chicken-burger','ground-turkey','shepard-pie','chicken-lasagna']],[7,['cabbage-rolls','cooked-shrimp','gyoza','turkey-burgers','fish-in-bags','perogies','veggie-pasta']]];
const SIDES=['rice','veggies'];
const byId=id=>st.dinners.find(m=>m.id===id);
function fd(){return{type:null,pick:null,name:null,protein:null,carb:null,veg:[],sauce:null,meat:null,sides:[],from:null}}function fl(){return{morning:'',afternoon:'',night:''}}function fresh(){return{states:{morning:'show',afternoon:'show',night:'show'},checked:{},ai:{},dinner:fd(),leftovers:fl()}}
const trim=(x,n)=>String(x==null?'':x).replace(/\s+/g,' ').trim().slice(0,n);
// A dinner read back from storage keeps only the fields the planner knows how to draw.
function cleanDinner(m,i){if(!m||typeof m!=='object')return null;let name=trim(m.name,60);if(!name)return null;let sides=Array.isArray(m.sides)?SIDES.filter(x=>m.sides.includes(x)):[];return{id:trim(m.id,40)||'d'+i+'-'+Math.random().toString(36).slice(2,7),icon:trim(m.icon,4)||'🍽️',name,protein:trim(m.protein,30)||null,carb:trim(m.carb,30)||null,sides,on:Array.isArray(m.on)?sides.filter(x=>m.on.includes(x)):[],meats:Array.isArray(m.meats)?m.meats.map(x=>trim(x,20)).filter(Boolean).slice(0,4):[]}}
const cleanList=a=>[...new Set((Array.isArray(a)?a:[]).map(x=>trim(x,80)).filter(Boolean))].slice(0,200);
function newDinner(name){return cleanDinner({name,icon:'🍽️',sides:SIDES,on:[]},st.dinners.length)}
let st={selectedDay:today,days:{},foodLists:{morning:[],afternoon:[],night:[]},dinners:DINNER_SEEDS.map(cleanDinner),gen:{batch:'1',lunch:false},v:PLAN_VERSION};
SLOTS.forEach(a=>st.foodLists[a[0]]=seedFoods(a[0]));DAYS.forEach(d=>st.days[d[0]]=fresh());
try{let s=JSON.parse(localStorage.getItem(KEY)||'null');if(s){
if(s.days)DAYS.forEach(d=>{let x=s.days[d[0]];if(x)st.days[d[0]]=Object.assign(fresh(),x,{states:Object.assign(fresh().states,x.states||{}),dinner:Object.assign(fd(),x.dinner||{}),leftovers:Object.assign(fl(),x.leftovers||{})});let t=st.days[d[0]];if(!Array.isArray(t.dinner.veg))t.dinner.veg=[];if(!Array.isArray(t.dinner.sides))t.dinner.sides=[];delete t.custom;delete t.customMode;delete t.customPick;SLOTS.forEach(a=>{if(t.states[a[0]]!=='skip')t.states[a[0]]='show'})});
if(s.gen){if(['1','2','3'].includes(String(s.gen.batch)))st.gen.batch=String(s.gen.batch);st.gen.lunch=!!s.gen.lunch}
// From v4 the saved lists are the whole truth, removals included. Anything older only ever
// held the reader's own additions, so it is merged on top of the seeds instead of replacing them.
let old=!(s.v>=4);
SLOTS.forEach(a=>{let saved=cleanList((s.foodLists||{})[a[0]]);st.foodLists[a[0]]=old?[...new Set([...st.foodLists[a[0]],...saved])]:saved});
if(Array.isArray(s.dinners)&&!old)st.dinners=s.dinners.map(cleanDinner).filter(Boolean);
if(!old)DINNER_ADDITIONS.forEach(([v,ids])=>{if(s.v>=v)return;let names=new Set(st.dinners.map(m=>m.name.toLowerCase()));st.dinners=st.dinners.concat(DINNER_SEEDS.filter(m=>ids.includes(m.id)&&!names.has(m.name.toLowerCase())).map(cleanDinner).filter(Boolean))});
// Refresh only an untouched, unused starter list. Custom lists (including empty ones)
// and lists with picked foods stay authoritative, so an upgrade never loses a meal.
if(!old&&s.v<6){
  let list=st.foodLists.afternoon;
  let untouched=list.length===LEGACY_AFTERNOON_SEEDS.length&&LEGACY_AFTERNOON_SEEDS.every(x=>list.includes(x));
  let used=DAYS.some(([id])=>list.some(x=>st.days[id].checked['afternoon|'+slug(x)]));
  if(untouched&&!used)st.foodLists.afternoon=seedFoods('afternoon');
}
// A pre-v4 plan kept typed dinner titles in the night list; they become dinners of their own.
if(old){let extra=cleanList((s.foodLists||{}).night).filter(x=>!st.dinners.some(m=>m.name.toLowerCase()===x.toLowerCase()));st.dinners=st.dinners.concat(extra.map(newDinner));st.foodLists.night=[]}
// A slot that used to sit on "From my list" had one meal chosen; keep it as a ticked item.
if(old&&s.days)DAYS.forEach(d=>{let x=s.days[d[0]]||{},t=st.days[d[0]];SLOTS.forEach(a=>{if(a[0]==='night')return;let v=trim((x.customPick||{})[a[0]]||(x.custom||{})[a[0]],80);if(!v||(x.customMode||{})[a[0]]==='generated')return;if(!st.foodLists[a[0]].includes(v))st.foodLists[a[0]].push(v);t.checked[a[0]+'|'+slug(v)]=true})});
// A saved plan owns the meals, not the day the editor should open on. Restoring
// another device's last-selected day made Sunday look like "today" on Saturday.
// Start on this device's current day; an explicit ?day= link can still override it.
}}catch(e){}
try{let p=new URLSearchParams(location.search).get('day');if(p&&DAYS.some(d=>d[0]===p))st.selectedDay=p}catch(e){}
const AIKEY='work-meals:anthropic-key';
let editing={morning:false,afternoon:false,night:false},dmsg='';
let queueSync=()=>{};const $=q=>document.querySelector(q),day=()=>st.days[st.selectedDay],esc=x=>String(x||'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])),cap=x=>x?x[0].toUpperCase()+x.slice(1):x,pick=a=>a[Math.floor(Math.random()*a.length)],save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}queueSync()};
const dayName=id=>(DAYS.find(d=>d[0]===id)||[])[1]||'';
const same=(a,b)=>!!a&&!!b&&String(a).toLowerCase()===String(b).toLowerCase();
// The heading already names the dinner, so the protein only follows when it adds something.
function plate(d){if(d.pick)return[d.meat,...(d.sides||[])].filter(Boolean).join(' · ');return[d.name&&!same(d.name,d.protein)?cap(d.protein):null,d.carb,(d.veg||[]).join(' + '),d.sauce].filter(Boolean).join(' · ')}
function summary(d){if(!d)return null;if(d.type==='out')return['🍽️ Ordering out',''];if(d.type==='full')return['✅ Already full','Ate enough earlier.'];if(d.name||d.protein||d.carb||d.veg?.length){let parts=plate(d);return[d.name||cap(d.protein)||'Dinner planned',(d.from?'♻️ Leftovers from '+dayName(d.from)+(parts?' · ':''):'')+parts]}return null}function empty(d){return!d||(!d.type&&!d.pick&&!d.name&&!d.protein&&!d.carb&&!(d.veg||[]).length)}
function dinnerOf(id,keepMeat){let m=byId(id);if(!m)return fd();let d=Object.assign(fd(),{type:'meal',pick:m.id,name:m.name,protein:m.protein||null,carb:m.carb||null});setSides(d,m.on||[]);if((m.meats||[]).length){d.meat=m.meats.includes(keepMeat)?keepMeat:m.meats[0];d.protein=d.meat}return d}
function randomDinner(avoid){let pool=st.dinners.filter(m=>m.id!==avoid),chosen=pick(pool.length?pool:st.dinners);return chosen?dinnerOf(chosen.id):fd()}
function hasSide(d,s){return(d.sides||[]).includes(s)}
function setSides(d,list){let on=new Set(list);d.sides=((byId(d.pick)||{}).sides||[]).filter(x=>on.has(x));d.carb=on.has('rice')?'rice':null;d.veg=on.has('veggies')?['veggies']:[]}
function label(d){return d.name||cap(d.protein)||"Last night's dinner"}function leftoverOf(d,from){return Object.assign({},d,{veg:[...(d.veg||[])],sides:[...(d.sides||[])],name:label(d),from})}
// Both actions use the saved lists; only Plan my week fills mornings and afternoons.
function build(replace,allMeals=false){
  let batch=Math.max(1,+st.gen.batch||1),lunch=!!st.gen.lunch,n=0,carried=0,lunches=0,last=null,base=null,baseDay=null,left=0;
  if(replace)DAYS.forEach(([id])=>{if(!hiddenNow(st.days[id],'afternoon'))st.days[id].leftovers.afternoon=''});
  DAYS.forEach(([id],di)=>{
    let x=st.days[id];
    if(hiddenNow(x,'night')||(!replace&&!empty(x.dinner))){base=null;left=0;last=x.dinner.pick;return}
    if(!st.dinners.length){base=null;left=0;return}
    if(left>0&&base){x.dinner=leftoverOf(base,baseDay);left--;carried++}
    else{x.dinner=randomDinner(last);base=x.dinner;baseDay=id;left=batch-1}
    if(lunch&&DAYS[di+1]){
      let next=st.days[DAYS[di+1][0]];
      if(!hiddenNow(next,'afternoon')&&(replace||!cellText(DAYS[di+1][0],'afternoon').text)){next.leftovers.afternoon=label(x.dinner);lunches++}
    }
    last=x.dinner.pick;n++;
  });
  let foods=0,missing=[];
  if(allMeals){
    for(let slot of ['morning','afternoon']){
      let previous=null,list=st.foodLists[slot]||[];
      for(let [id] of DAYS){
        let x=st.days[id];
        if(hiddenNow(x,slot))continue;
        if(cellText(id,slot).text){previous=pickedFoods(x,slot)[0]||null;continue}
        if(!list.length){if(!missing.includes(cap(slot)))missing.push(cap(slot));continue}
        let pool=list.filter(name=>name!==previous),chosen=pick(pool.length?pool:list);
        x.checked[slot+'|'+slug(chosen)]=true;previous=chosen;foods++;
      }
    }
  }
  if(!st.dinners.length&&DAYS.some(([id])=>!hiddenNow(st.days[id],'night')&&empty(st.days[id].dinner)))missing.push('Night');
  let count=n+foods+(allMeals?lunches:0),message=count?(replace?'Replaced ':'Filled ')+count+' '+(allMeals?'meal':'dinner')+(count===1?'':'s')+(carried?' — '+carried+' dinners eaten again from a batch':'')+'.':(allMeals?'No empty meals to fill.':'No blank dinners to fill.');
  if(missing.length)message+=' Add foods with Edit list in '+missing.join(' and ')+'.';
  $('#msg').textContent=message;
  $('#planWeekMsg').textContent=allMeals?message:'';
  render();
}
// A grid cell says what that meal *is* — the foods ticked for it, tonight's dinner, or
// Hidden — rather than only where it is eaten; where still shows as the cell's colour.
function pickedFoods(d,slot){return[...(st.foodLists[slot]||[]),...((d.ai||{})[slot]||[])].filter(x=>x&&d.checked[slot+'|'+slug(x)])}
function cellText(dayId,slot){let d=st.days[dayId];if(hiddenNow(d,slot))return{state:'skip',text:'Hidden'};if(slot==='night'){let sm=summary(d.dinner);return{state:'planned',text:sm?sm[0]:''}}let lo=(d.leftovers||{})[slot];if(lo)return{state:'planned',text:'\u267b\ufe0f '+lo};return{state:'planned',text:pickedFoods(d,slot).join(', ')}}
function renderGrid(){let h=DAYS.map(d=>`<button class='day ${d[0]===st.selectedDay?'active':''} ${d[0]===today?'gold':''}' data-day='${d[0]}'>${d[1].slice(0,3)}</button>`).join(''),rows=SLOTS.map(s=>`<div>${s[1]} ${s[2]}</div>`+DAYS.map(d=>{let c=cellText(d[0],s[0]),t=c.text||'Pick a meal';return`<button class='cell ${c.state} ${s[0]}${c.text?'':' blank'}' data-day='${d[0]}' data-slot='${s[0]}' title='${esc(dayName(d[0])+' \u00b7 '+s[2]+' \u2014 '+t)}'>${esc(t)}</button>`}).join('')).join('');$('#grid').innerHTML=`<div></div>${h}${rows}`}
function slug(x){return String(x).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}
function row(sel,attr,name,inner,slot,rm){return`<div class='food ${sel}' ${attr}><span class='check'></span><span class='grow'><span class='name'>${name}</span>${inner||''}</span>${editing[slot]?`<button class='x' ${rm} title='Remove from my list'>✕</button>`:''}</div>`}
function food(day,slot,name){let id=slot+'|'+slug(name);return row(day.checked[id]?'done':'',`data-check='${id}'`,esc(name),'',slot,`data-remove='${slot}' data-name='${esc(name)}'`)}
// A dinner is picked one at a time, so its row is a radio rather than a tick box, and the
// dinner in play shows its own options inline.
// Every part of a dinner can arrive from another device through sync, so all of it is escaped.
function dinnerRow(d,m){let on=d.pick===m.id,id=esc(m.id),chips=on?((m.meats||[]).length?m.meats.map(x=>`<button class='chip ${d.meat===x?'on':''}' data-meat='${esc(x)}'>${esc(cap(x))}</button>`):(m.sides||[]).map(x=>`<button class='chip ${hasSide(d,x)?'on':''}' data-side='${esc(x)}'>${esc(cap(x))}</button>`)):[];return row('pick'+(on?' sel':''),`data-dinner='${id}'`,esc(m.icon)+' '+esc(m.name),chips.length?`<div class='chips'>${chips.join('')}</div>`:'','night',`data-remove-dinner='${id}'`)}
function editBar(slot,what){return editing[slot]?`<div class='editrow'><input data-add='${slot}' placeholder='Add ${what}, then press Enter'><button class='chip' data-reset='${slot}'>Reset to defaults</button></div>`:''}
function editChip(slot){return`<div class='chips mode'><button class='chip edit ${editing[slot]?'on':''}' data-edit='${slot}'>${editing[slot]?'Done editing':'Edit list'}</button><button class='chip' data-hide='${slot}'>Hide this meal</button></div>`}
function renderSlots(){let d=day();$('#slots').innerHTML=(SLOTS.every(s=>d.states[s[0]]==='skip')?"<p class=note>Every meal is hidden for this day — use the grid above to bring one back.</p>":'')+SLOTS.map(s=>{let slot=s[0],body='';if(hiddenNow(d,slot))return'';let lo=(d.leftovers||{})[slot],loBox=lo?`<div class='box leftover'><b>♻️ Leftovers — ${esc(lo)}</b><div class='note'>From the batch cooked the night before. <button class='chip' data-drop='${slot}'>Remove</button></div></div>`:'';if(slot==='night'){let dn=d.dinner,sm=summary(dn),sides=plate(dn),status=dn.type==='out'?'Ordering out tonight.':dn.type==='full'?'Already full — no dinner needed.':dn.from?'♻️ <b>'+esc(dn.name)+'</b> again — leftovers from '+dayName(dn.from)+'.':sm?'<b>Tonight: '+esc(sm[0])+'</b>'+(sides?' · '+esc(sides):''):'Nothing picked yet — tap one of your dinners below.';body=`<div class='box' id='balance'>${status}</div>`+(st.dinners.length?st.dinners.map(m=>dinnerRow(dn,m)).join(''):'<p class=note>Your dinner list is empty — tap <b>Edit list</b> to add one.</p>')+`<div class='actions mt'><button class='btn' data-act='surprise'>Surprise me</button><button class='btn' data-act='carry'>Carry over to tomorrow</button><button class='btn' data-act='out'>Order out</button><button class='btn' data-act='full'>Already full</button><button class='btn' data-act='clear'>Clear</button></div>`+(dmsg?`<p class='msg'>${esc(dmsg)}</p>`:'')}else{let list=st.foodLists[slot]||[],ai=((d.ai||{})[slot]||[]).filter(Boolean);body=(list.length?list.map(x=>food(d,slot,x)).join(''):'<p class=note>Your list is empty — tap <b>Edit list</b> to add something.</p>')+(ai.length?"<div class=label>AI ideas</div>"+ai.map(x=>food(d,slot,x)).join(''):'')}return`<section class='slot ${slot}'><h3>${s[1]} ${s[2]}</h3><p class=note>${s[3]}</p>${loBox}${body}${editBar(slot,slot==='night'?'a dinner':'a food')}${editChip(slot)}</section>`}).join('')}
function render(){renderGrid();renderSlots();let on=SLOTS.filter(s=>!hiddenNow(day(),s[0])),n=on.filter(s=>cellText(st.selectedDay,s[0]).text).length,hid=SLOTS.length-on.length;$('#summary').innerHTML='<b>'+n+'</b> of <b>'+on.length+'</b> meal'+(on.length===1?'':'s')+' picked on <b>'+dayName(st.selectedDay)+'</b>'+(hid?', '+hid+' hidden':'')+'.';save()}
// A grid cell is the plan's on/off switch: tapping one selects that day and turns that meal
// between planned and hidden. What the meal actually is gets picked in its own section
// below, which follows the selected day.
function hiddenNow(d,slot){return d.states[slot]==='skip'}
$('#grid').onclick=e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.day&&!b.dataset.slot){st.selectedDay=b.dataset.day;render()}else if(b.dataset.slot){let d=st.days[b.dataset.day];d.states[b.dataset.slot]=hiddenNow(d,b.dataset.slot)?'show':'skip';st.selectedDay=b.dataset.day;render()}};
// Editing a list is a per-slot mode of the page, not part of the saved plan.
function addTo(slot,raw){let v=trim(String(raw||'').replace(/,+$/,''),80);if(!v)return;if(slot==='night'){if(!st.dinners.some(m=>m.name.toLowerCase()===v.toLowerCase()))st.dinners.push(newDinner(v))}else if(!(st.foodLists[slot]||[]).includes(v))st.foodLists[slot].push(v);render();let el=document.querySelector("[data-add='"+slot+"']");if(el)el.focus()}
function resetList(slot){if(slot==='night')st.dinners=DINNER_SEEDS.map(cleanDinner);else st.foodLists[slot]=seedFoods(slot);render()}
function listClick(b){if(b.dataset.edit){editing[b.dataset.edit]=!editing[b.dataset.edit];render();return true}if(b.dataset.reset){resetList(b.dataset.reset);return true}if(b.dataset.remove){let slot=b.dataset.remove;st.foodLists[slot]=(st.foodLists[slot]||[]).filter(x=>x!==b.dataset.name);render();return true}if(b.dataset.removeDinner){st.dinners=st.dinners.filter(m=>m.id!==b.dataset.removeDinner);render();return true}return false}
function listKeys(root){root.oninput=e=>{if(e.target.dataset.add&&e.target.value.endsWith(','))addTo(e.target.dataset.add,e.target.value)};root.onkeydown=e=>{if(e.key==='Enter'&&e.target.dataset.add){e.preventDefault();addTo(e.target.dataset.add,e.target.value)}};root.onchange=e=>{if(e.target.dataset.add)addTo(e.target.dataset.add,e.target.value)}}
// Tonight's dinner is chosen in the Night slot, so its clicks arrive with the rest of them.
function dinnerClick(b){let d=day().dinner;if(b.dataset.side){let s=b.dataset.side;setSides(d,hasSide(d,s)?(d.sides||[]).filter(x=>x!==s):[...(d.sides||[]),s]);d.from=null;dmsg='';render();return true}if(b.dataset.meat){d.meat=b.dataset.meat;d.protein=d.meat;d.from=null;dmsg='';render();return true}if(b.dataset.dinner){day().dinner=d.pick===b.dataset.dinner?fd():dinnerOf(b.dataset.dinner,d.meat);dmsg='';render();return true}if(b.dataset.act==='carry'){if(empty(d)){dmsg="Pick tonight's dinner first, then carry it over.";render();return true}let i=DAYS.findIndex(x=>x[0]===st.selectedDay),nx=DAYS[(i+1)%DAYS.length],nd=st.days[nx[0]];nd.dinner=leftoverOf(d,st.selectedDay);nd.leftovers.afternoon=label(d);dmsg='Carried tonight’s batch over to '+nx[1]+' — dinner and lunch.';render();return true}if(b.dataset.act){day().dinner=b.dataset.act==='clear'?fd():b.dataset.act==='surprise'?randomDinner(null):Object.assign(fd(),{type:b.dataset.act});dmsg='';render();return true}return false}
$('#slots').onclick=e=>{let b=e.target.closest('button,.food');if(!b)return;if(listClick(b)||dinnerClick(b))return;if(b.dataset.hide){day().states[b.dataset.hide]='skip';render()}else if(b.dataset.drop){day().leftovers[b.dataset.drop]='';render()}else if(b.dataset.check){day().checked[b.dataset.check]=!day().checked[b.dataset.check];render()}};
listKeys($('#slots'));
function genUi(){$('#batch').value=st.gen.batch;$('#lunchLeft').checked=!!st.gen.lunch}
$('#genOpts').onchange=e=>{let t=e.target;if(t.id==='lunchLeft')st.gen.lunch=t.checked;else if(t.id&&st.gen[t.id]!==undefined)st.gen[t.id]=t.value;save();genUi()};genUi();
$('#fill').onclick=()=>build(false);$('#replace').onclick=()=>build(true);$('#planWeek').onclick=()=>build(false,true);$('#resetDay').onclick=()=>{st.days[st.selectedDay]=fresh();render()};$('#resetWeek').onclick=()=>{if(!confirm('Clear every meal for the whole week? Your saved food lists stay.'))return;DAYS.forEach(([id])=>st.days[id]=fresh());$('#msg').textContent='';$('#planWeekMsg').textContent='Week reset.';render()};render();
const SYNC_KEY='work-meals:sync-code',SYNC_BASE='work-meals:sync-base',SYNC_DIRTY='work-meals:sync-dirty',syncCodeEl=$('#syncCode'),syncStatusEl=$('#syncStatus'),syncForgetEl=$('#syncForget'),syncChoicesEl=$('#syncChoices');
let syncCode='',syncRevision=0,syncTimer=null,syncApplying=false,syncBusy=false,syncAgain=false,syncConflict=null;
// What this device knows about the synced copy lives in localStorage, so a closed tab or a
// lost connection cannot lose it: the revision its plan last matched (base), and whether the
// plan has changed here since (dirty). A remote plan only replaces a local one with no changes
// of its own; when both sides changed, the reader chooses.
const keep={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}},drop:k=>{try{localStorage.removeItem(k)}catch(e){}}};
function baseRevision(){let v=keep.get(SYNC_BASE)||'',i=v.lastIndexOf('|');return i>0&&v.slice(0,i)===syncCode?Number(v.slice(i+1)):null}
function markSynced(revision){syncRevision=revision;keep.set(SYNC_BASE,syncCode+'|'+revision)}
const dirty=()=>!!syncCode&&keep.get(SYNC_DIRTY)===syncCode;
function syncStatus(message){syncStatusEl.textContent=message;syncForgetEl.hidden=!syncCode;syncChoicesEl.hidden=!syncConflict}
function conflict(data){syncConflict=data;syncStatus('This device has changes that never synced, and another device changed the plan too. Choose which copy to keep — nothing is overwritten until you do.')}
function applyRemote(plan,revision){syncApplying=true;try{localStorage.setItem(KEY,JSON.stringify(plan));markSynced(revision);keep.drop(SYNC_DIRTY);location.reload()}catch(e){syncApplying=false;syncStatus('Synced plan downloaded, but local storage is unavailable.')}}
async function syncRequest(method,body){return fetch('/api/dinner-plan',{method,headers:{'content-type':'application/json','x-sync-code':syncCode},body:body?JSON.stringify(body):undefined})}
async function connectSync(code){code=String(code||'').trim();
if(!/^[A-Za-z0-9_-]{20,128}$/.test(code)){syncStatus('Use a private code at least 20 characters long (letters, numbers, _ or -).');return}
syncCode=code;syncConflict=null;syncRevision=baseRevision()||0;syncCodeEl.value=code;keep.set(SYNC_KEY,code);syncStatus('Checking for a synced plan…');
try{let r=await syncRequest('GET');
if(r.status===404){r=await syncRequest('PUT',{plan:st,revision:0});if(!r.ok)throw new Error((await r.json()).error||'Initial sync failed.');markSynced((await r.json()).revision);keep.drop(SYNC_DIRTY);syncStatus('Synced. This device’s existing plan was imported safely.');return}
if(!r.ok)throw new Error((await r.json()).error||'Could not connect sync.');
let data=await r.json();
// The synced copy has not moved since this device last matched it, so anything changed here
// since is the newer plan: it goes up rather than being replaced.
if(baseRevision()===data.revision){syncRevision=data.revision;if(dirty())return pushSync();return syncStatus('Synced across devices.')}
if(dirty())return conflict(data);
syncStatus('Synced. Loading the latest plan…');applyRemote(data.plan,data.revision)}catch(e){syncStatus((e&&e.message)||'Offline. Your local plan is still safe on this device.')}}
async function pushSync(){if(!syncCode||syncApplying||syncConflict)return;if(syncBusy){syncAgain=true;return}
syncBusy=true;syncAgain=false;syncStatus('Syncing…');let sent=JSON.stringify(st);
try{let r=await syncRequest('PUT',{plan:st,revision:syncRevision});
if(r.status===409){let latest=await syncRequest('GET');if(!latest.ok)throw new Error('Sync failed.');return conflict(await latest.json())}
if(!r.ok)throw new Error((await r.json()).error||'Sync failed.');
markSynced((await r.json()).revision);
if(JSON.stringify(st)===sent)keep.drop(SYNC_DIRTY);else syncAgain=true;
syncStatus('Synced across devices.')}catch(e){syncStatus('Offline. Changes are kept on this device and will sync when it reconnects.')}
finally{syncBusy=false;if(syncAgain&&!syncConflict)queueSync()}}
queueSync=()=>{if(!syncCode||syncApplying)return;keep.set(SYNC_DIRTY,syncCode);if(syncConflict)return;clearTimeout(syncTimer);syncTimer=setTimeout(pushSync,700)};

$('#syncConnect').onclick=()=>connectSync(syncCodeEl.value);
$('#syncKeepLocal').onclick=()=>{if(!syncConflict)return;syncRevision=syncConflict.revision;syncConflict=null;pushSync()};
$('#syncUseRemote').onclick=()=>{if(!syncConflict)return;let c=syncConflict;syncConflict=null;applyRemote(c.plan,c.revision)};
syncForgetEl.onclick=()=>{clearTimeout(syncTimer);syncCode='';syncRevision=0;syncConflict=null;syncCodeEl.value='';
keep.drop(SYNC_KEY);keep.drop(SYNC_BASE);keep.drop(SYNC_DIRTY);syncStatus('Sync disconnected on this device. Your local plan remains available.')};
// Changes made while offline go up as soon as the connection is back.
try{addEventListener('online',()=>{if(dirty())queueSync()})}catch(e){}

try{let storedCode=localStorage.getItem(SYNC_KEY)||'';
if(storedCode)connectSync(storedCode)}catch(e){}
// Opus 5.5 always thinks before answering, and that thinking counts against max_tokens, so the
// budgets leave room for it and effort is kept low: these are short, everyday planning answers.
const MODEL='claude-opus-5-5',AI_EFFORT={effort:'low'},aiKeyEl=$('#aiKey');let proxy=false;try{aiKeyEl.value=localStorage.getItem(AIKEY)||''}catch(e){}
function aiKey(){let k=aiKeyEl.value.trim();if(k){try{localStorage.setItem(AIKEY,k)}catch(e){}keyUi()}return k}
function stored(){try{return!!localStorage.getItem(AIKEY)}catch(e){return false}}
function keyUi(){$('#aiKeyRow').hidden=proxy;$('#aiForget').hidden=proxy||!stored();$('#aiKeyNote').textContent=proxy?'Using the API key configured on the server — nothing is stored in this browser.':'No server key is configured, so your key is kept in this browser (localStorage) and sent straight to api.anthropic.com. Get a key from console.anthropic.com.'}
$('#aiForget').onclick=()=>{try{localStorage.removeItem(AIKEY)}catch(e){}aiKeyEl.value='';keyUi()};
fetch('/api/ai').then(r=>r.json()).then(d=>{proxy=!!(d&&d.configured)}).catch(e=>{}).then(keyUi);
async function ask(body){let r=await fetch('/api/ai',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
if(r.status===501||r.status===404||r.status===405){proxy=false;keyUi();let k=aiKey();if(!k)throw new Error('Enter your API key first.');r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':k,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify(body)})}
if(!r.ok){let m='Request failed ('+r.status+')';try{let e=await r.json();if(e&&e.error&&e.error.message)m=e.error.message}catch(e){}throw new Error(m)}let d=await r.json();return(d.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('')}
$('#aiGo').onclick=async()=>{let m=$('#aiMsg'),btn=$('#aiGo'),d=day(),label=DAYS.find(x=>x[0]===st.selectedDay)[1],lbl=hide=>SLOTS.filter(s=>hiddenNow(d,s[0])===hide).map(s=>s[2]).join(', ')||'none',shown=SLOTS.filter(s=>!hiddenNow(d,s[0]));if(!shown.length){m.textContent='Every meal is hidden on '+label+'.';return}btn.disabled=true;m.textContent='Generating…';try{let t=await ask({model:MODEL,max_tokens:4000,output_config:AI_EFFORT,system:'You are a practical meal-planning assistant. Suggest realistic, balanced, easy foods someone can put together for that part of the day. Keep each idea short. Respect dietary notes. Output strictly valid JSON only.',messages:[{role:'user',content:`I'm planning my food for ${label}.
Meals I'm planning: ${lbl(false)}.
Meals I'm hiding: ${lbl(true)}.
My notes: ${$('#aiNotes').value.trim()||'(none)'}

Return ONLY a JSON object with keys "morning", "afternoon" and "night". For each meal I'm planning, give 4-6 short, practical food or meal ideas as an array of strings (a dish plus its key components, e.g. "Turkey & avocado wrap with spinach"). For a meal I'm hiding, use an empty array. Respect my notes. No markdown, no commentary — JSON only.`}]}),a=t.indexOf('{'),b=t.lastIndexOf('}');if(a<0||b<0)throw new Error('Could not read the response.');let p=JSON.parse(t.slice(a,b+1));d.ai={};SLOTS.forEach(s=>d.ai[s[0]]=Array.isArray(p[s[0]])?p[s[0]].map(x=>String(x)).filter(Boolean):[]);render();m.textContent='Added ideas to '+label+"'s meals."}catch(e){m.textContent=e&&e.message?e.message:'Something went wrong.'}finally{btn.disabled=false}};
$('#aiFeedGo').onclick=async()=>{let m=$('#aiFeedMsg'),out=$('#aiFeedOut'),btn=$('#aiFeedGo'),lines=DAYS.map(d=>{let s=summary(st.days[d[0]].dinner);return d[1]+': '+(s?s[0]+(s[1]?' — '+s[1]:''):'nothing planned')});btn.disabled=true;m.textContent='Asking Claude…';out.hidden=true;try{let t=await ask({model:MODEL,max_tokens:3000,output_config:AI_EFFORT,system:'You are a practical, friendly nutrition assistant giving short, concrete feedback on a week of planned dinners.',messages:[{role:'user',content:'Here is my dinner plan for the week:\n'+lines.join('\n')+'\n\nGive me brief feedback (a few sentences) on variety, nutritional balance, and any repeated proteins or carbs across the week. End with one or two concrete suggestions. Plain text only, no markdown headers.'}]});out.textContent=t.trim();out.hidden=false;m.textContent=''}catch(e){m.textContent=e&&e.message?e.message:'Something went wrong.'}finally{btn.disabled=false}};
