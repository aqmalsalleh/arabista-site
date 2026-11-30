/* Memory-only read cache. Instance belongs to one verified session/environment.
   Key must include module, relevant IDs/query and projection. No auth verdicts.
   Invalidation also suppresses results from obsolete in-flight requests. */
export function createReadStore({now=()=>Date.now()}={}){
  const entries=new Map(),pending=new Map();
  function invalidate(key){entries.delete(key);pending.delete(key)}
  function clear(){entries.clear();pending.clear()}
  function read(key,loader,{maxAgeMs=0,force=false}={}){
    if(typeof key!=="string"||!key||typeof loader!=="function"||!Number.isFinite(maxAgeMs)||maxAgeMs<0)throw new TypeError("Invalid read options");
    if(!force){
      if(pending.has(key))return pending.get(key).promise;
      const item=entries.get(key),age=item?now()-item.at:-1;
      if(item&&maxAgeMs>0&&age>=0&&age<maxAgeMs)return Promise.resolve(item.value);
    }else invalidate(key);
    const token={};
    token.promise=Promise.resolve().then(loader).then(value=>{
      if(pending.get(key)!==token)throw new Error("Read invalidated");
      entries.set(key,{at:now(),value});return value;
    }).finally(()=>{if(pending.get(key)===token)pending.delete(key)});
    pending.set(key,token);return token.promise;
  }
  return {read,invalidate,clear};
}
