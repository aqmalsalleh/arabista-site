import {announce,openDialog,setButtonBusy,createOperation} from "./ui.js";
import {createReadStore} from "./module-state.js";
const $=id=>document.getElementById(id);
const fixtures=[
 {id:"DEMO-01",name:"Sample A · Classic abaya",price:159,stock:42,status:"Live",color:"sand"},
 {id:"DEMO-02",name:"Sample B · Pleated abaya",price:179,stock:4,status:"Live",color:"rose"},
 {id:"DEMO-03",name:"Sample C · Everyday abaya",price:149,stock:18,status:"Live",color:"olive"},
 {id:"DEMO-04",name:"Sample D · Occasion abaya",price:199,stock:0,status:"Draft",color:"charcoal"},
 {id:"DEMO-05",name:"Sample E · Flowing abaya",price:169,stock:7,status:"Live",color:"rose"},
 {id:"DEMO-06",name:"Sample F · Linen abaya",price:139,stock:0,status:"Inactive",color:"sand"}
];
let rows=fixtures.map(x=>({...x})),server=rows.map(x=>({...x})),filter="All",selecting=false,selected=new Set(),view="products",edit=null,loading=false,nextId=7;
const operation=createOperation(),store=createReadStore(),wait=ms=>new Promise(r=>setTimeout(r,ms));
const money=n=>"RM "+Number(n).toFixed(2);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const copy=list=>list.map(x=>({...x}));
function visible(){
 const q=$("search").value.trim().toLowerCase();
 return rows.filter(x=>(filter==="All"||filter==="Low stock"&&x.status==="Live"&&x.stock<=5||x.status===filter)&&(!q||(x.name+" "+x.id).toLowerCase().includes(q)));
}
function setView(name){
 if(!["products","components"].includes(name)||operation.pending)return;
 view=name;$("products-view").hidden=name!=="products";$("components-view").hidden=name!=="components";
 document.querySelectorAll("[data-view]").forEach(b=>{if(b.dataset.view===name)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});
 if($("drawer").open)$("drawer").close();
 window.scrollTo(0,0);
}
function clearSelection(){selected.clear();selecting=false}
function batchState(){
 $("select").setAttribute("aria-pressed",String(selecting));$("select").textContent=selecting?"Done":"Select";
 $("batch").hidden=!selecting;$("selection-count").textContent=selected.size+" selected";
 $("batch-edit").disabled=!selected.size||operation.blocked||loading;
 $("select-all").disabled=loading||!visible().length;
 $("select").disabled=loading||operation.blocked;
}
function render(){
 const matches=visible();
 $("catalog-count").textContent=rows.length+" products · "+rows.filter(x=>x.status==="Live").length+" live";
 $("result-count").textContent=matches.length+" "+(matches.length===1?"product":"products");
 $("list-container").hidden=!matches.length;$("empty").hidden=!!matches.length;
 $("list").innerHTML=matches.map(x=>{
  const low=x.stock<=5&&x.status==="Live",tone=x.status==="Live"?"good":"",id=esc(x.id);
  return '<li class="catalog-row'+(selecting?' selecting':'')+'"><div class="product-main">'+
  (selecting?'<label class="sc-check"><input type="checkbox" data-select="'+id+'" aria-label="Select '+esc(x.name)+'" '+(selected.has(x.id)?'checked':'')+'></label>':'')+
  '<div class="product-thumb" data-color="'+esc(x.color)+'" aria-hidden="true"><svg viewBox="0 0 80 100"><use href="#garment"/></svg></div><div class="product-info"><div class="product-name">'+esc(x.name)+'</div><span class="product-code">'+id+'</span></div></div>'+
  '<div class="product-price">'+money(x.price)+'</div><div class="product-stock'+(low?' low':'')+'">'+x.stock+' in stock</div><div class="product-status"><span class="sc-tag" data-tone="'+tone+'">'+esc(x.status)+'</span></div>'+
  '<div class="product-action"><button class="sc-btn sc-btn--outline" data-edit="'+id+'" aria-label="Edit '+esc(x.name)+'" '+(operation.blocked||loading?'disabled':'')+'>Edit</button></div></li>';
 }).join("");
 $("add").disabled=operation.blocked||loading;$("reconcile-panel").hidden=!operation.blocked;
 batchState();
}
function setFilter(f){
 filter=f;clearSelection();document.querySelectorAll("[data-filter]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.filter===f)));render();
}
function beginEdit(ids,trigger){
 if(operation.blocked||operation.pending||loading)return;
 const batch=ids.length>1||selecting&&ids.length===1,record=rows.find(x=>x.id===ids[0]);
 edit={ids,batch,initial:""};
 $("editor-title").textContent=batch?"Batch edit":record?"Quick edit":"Add sample product";
 $("editor-context").textContent=batch?ids.length+" selected · Same price and stock will apply to each sample.":record?record.id:"Create a fictional product for this session.";
 $("name-wrap").hidden=batch;$("name").disabled=batch;$("status-wrap").hidden=batch;$("status").disabled=batch;
 $("name").value=batch?"":record?.name||"";$("price").value=batch?"":record?.price??"";$("stock").value=batch?"":record?.stock??"";$("status").value=record?.status||"Draft";
 edit.initial=formValues();announce($("edit-message"),"");openDialog($("editor"),trigger);
}
function formValues(){return JSON.stringify([$("name").value,$("price").value,$("stock").value,$("status").value])}
function closeEditor(){
 if(operation.pending)return;
 if(edit&&edit.initial!==formValues()&&!window.confirm("Discard unsaved sample changes?"))return;
 $("editor").close();edit=null;
}
async function save(e){
 e.preventDefault();if(!edit||operation.pending||operation.blocked||!$("edit-form").reportValidity())return;
 const payload={name:$("name").value.trim(),price:Number($("price").value),stock:Number($("stock").value),status:$("status").value};
 if(!edit.batch&&!payload.name){announce($("edit-message"),"Enter a product name.","danger");return}
 const current={...edit,ids:[...edit.ids]},scenario=$("scenario").value;
 $("scenario").value="confirmed";setButtonBusy($("save"),true,"Saving sample…");
 const controls=[...$("edit-form").querySelectorAll("input,select,[data-close]")].filter(x=>!x.disabled);
 controls.forEach(x=>x.disabled=true);announce($("edit-message"),"Waiting for simulated confirmation…");
 const outcome=await operation.run(async()=>{
  await wait(850);
  if(scenario==="rejected")return {refused:true};
  const updated=copy(server);
  if(current.ids.length){for(const x of updated){if(current.ids.includes(x.id))Object.assign(x,current.batch?{price:payload.price,stock:payload.stock}:payload)}}
  else updated.push({id:"DEMO-"+String(nextId++).padStart(2,"0"),...payload,color:"olive"});
  server=updated;store.invalidate("products");
  if(scenario==="uncertain")throw Error("Simulated connection loss after commit");
  return {confirmed:true,projectionFresh:scenario!=="confirmed-stale",rows:copy(server)};
 });
 controls.forEach(x=>x.disabled=false);setButtonBusy($("save"),false);
 if(outcome.state==="rejected"){announce($("edit-message"),"Sample save refused. Your edits are preserved; adjust and try again.","danger");return}
 if(outcome.state==="confirmed"){rows=outcome.result.rows;clearSelection();announce($("notice"),"Sample changes saved.","good")}
 else if(outcome.state==="confirmed-stale"){clearSelection();announce($("notice"),"Sample save confirmed; displayed data needs a refresh.","warning")}
 else {clearSelection();announce($("notice"),"Could not confirm sample changes. Check status before trying again.","warning")}
 edit=null;$("editor").close();render();if(operation.blocked)$("reconcile").focus();
}
async function refresh({reconcile=false}={}){
 if(loading||operation.pending)return;
 if(operation.blocked&&!reconcile){announce($("notice"),"Check sample status before further changes.","warning");return}
 loading=true;clearSelection();$("loading").hidden=false;$("refresh").disabled=true;$("reconcile").disabled=true;
 announce($("notice"),reconcile?"Checking simulated result…":"Refreshing samples…");render();
 try{
  rows=await store.read("products",async()=>{await wait(650);return copy(server)},{force:true});
  if(reconcile)operation.reconcile(true);announce($("notice"),reconcile?"Sample status checked. You can make changes again.":"Samples refreshed.","good");
 }catch{announce($("notice"),"Sample refresh failed.","danger")}
 finally{loading=false;$("loading").hidden=true;$("refresh").disabled=false;$("reconcile").disabled=false;render()}
}
document.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));
$("menu").addEventListener("click",()=>openDialog($("drawer"),$("menu")));
$("mobile-lab").addEventListener("click",()=>setView(view==="components"?"products":"components"));
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>b.dataset.close==="editor"?closeEditor():$(b.dataset.close).close()));
$("editor").addEventListener("cancel",e=>{e.preventDefault();closeEditor()});
$("search").addEventListener("input",()=>{clearSelection();render()});
document.querySelectorAll("[data-filter]").forEach(b=>b.addEventListener("click",()=>setFilter(b.dataset.filter)));
$("reset").addEventListener("click",()=>{$("search").value="";setFilter("All");$("search").focus()});
$("select").addEventListener("click",()=>{selecting=!selecting;selected.clear();render()});
$("cancel-select").addEventListener("click",()=>{clearSelection();render();$("select").focus()});
$("list").addEventListener("change",e=>{if(e.target.matches("[data-select]")){const id=e.target.dataset.select;e.target.checked?selected.add(id):selected.delete(id);batchState()}});
$("list").addEventListener("click",e=>{const b=e.target.closest("[data-edit]");if(b)beginEdit([b.dataset.edit],b)});
$("select-all").addEventListener("click",()=>{selected=new Set(visible().map(x=>x.id));render()});
$("batch-edit").addEventListener("click",()=>beginEdit([...selected],$("batch-edit")));
$("add").addEventListener("click",()=>{clearSelection();render();beginEdit([],$("add"))});
$("edit-form").addEventListener("submit",save);
$("refresh").addEventListener("click",()=>refresh());
$("reconcile").addEventListener("click",()=>refresh({reconcile:true}));
$("try-edit").addEventListener("click",()=>{setView("products");if(operation.blocked){$("reconcile").focus();return}clearSelection();render();beginEdit([rows[0].id],$("add"))});
$("show-loading").addEventListener("click",()=>{setView("products");refresh()});
document.querySelectorAll("[data-toast]").forEach(b=>b.addEventListener("click",()=>announce($("lab-notice"),b.dataset.toast+" acknowledged immediately.","good")));
$("danger-example").addEventListener("click",()=>openDialog($("confirm"),$("danger-example")));
$("confirm-delete").addEventListener("click",()=>{$("confirm").close();announce($("lab-notice"),"Sample-only confirmation complete. No records deleted.","good")});
$("media-example").addEventListener("change",e=>{$("media-caption").textContent=e.target.files.length+" local file(s) selected. Nothing uploaded."});
render();
