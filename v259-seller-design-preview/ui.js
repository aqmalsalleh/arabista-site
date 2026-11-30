/* Small, transport-neutral UI primitives. Never decides authorization. */
export function announce(node,text,tone=""){node.textContent=text;node.dataset.tone=tone}
export function openDialog(dialog,trigger=document.activeElement){
  if(dialog.open)return;
  const restore=()=>{if(trigger?.isConnected&&!trigger.disabled)trigger.focus();else {const fallback=[...document.querySelectorAll("[data-focus-fallback]")].find(x=>!x.disabled&&x.getClientRects().length);fallback?.focus()}};
  dialog.addEventListener("close",restore,{once:true});
  dialog.showModal();
}
export function setButtonBusy(button,busy,label="Working…"){
  if(busy){
    if(button.dataset.busy==="true")return;
    button.dataset.originalLabel=button.textContent;
    button.dataset.busy="true";button.disabled=true;button.setAttribute("aria-busy","true");
    const spinner=document.createElement("span");spinner.className="sc-spinner";spinner.setAttribute("aria-hidden","true");
    button.replaceChildren(spinner,document.createTextNode(label));
  }else if(button.dataset.busy==="true"){
    button.textContent=button.dataset.originalLabel;delete button.dataset.originalLabel;delete button.dataset.busy;
    button.disabled=false;button.removeAttribute("aria-busy");
  }
}
/* A caller must map its authoritative contract to one of these states.
   Throwing, missing evidence, or an unfamiliar result is uncertain, not success. */
export function classifyOperation(result){
  if(result?.confirmed===true&&result?.refused===true)return "uncertain";
  if(result?.confirmed===true&&result?.projectionFresh===true)return "confirmed";
  if(result?.confirmed===true)return "confirmed-stale";
  if(result?.refused===true&&result?.confirmed!==true)return "rejected";
  return "uncertain";
}
export function createOperation(){
  let pending=false,blocked=false;
  return {
    get pending(){return pending},get blocked(){return blocked},
    async run(invoke){
      if(pending||blocked)return {state:"blocked"};
      pending=true;
      try{
        const result=await invoke(),state=classifyOperation(result);
        blocked=state==="uncertain"||state==="confirmed-stale";
        return {state,result};
      }catch(error){blocked=true;return {state:"uncertain",error}}
      finally{pending=false}
    },
    /* Call ONLY after contract-specific authoritative readback, not on timeout. */
    reconcile(verified){if(!pending&&verified===true){blocked=false;return true}return false}
  };
}
