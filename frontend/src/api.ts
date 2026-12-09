export const session = () => {
  try {
    const access = new URLSearchParams(location.hash.slice(1)).get('access');
    if(access && /^[A-Za-z0-9_-]{32,100}$/.test(access)) {
      sessionStorage.setItem('ushield-session',JSON.stringify({token:access,role:'field'}));
      history.replaceState(null,'',location.pathname+location.search);
    }
    const saved=JSON.parse(sessionStorage.getItem('ushield-session') || 'null');
    return saved?.role==='marshal'?{...saved,role:'field'}:saved;
  } catch { return null; }
};
export async function api(path:string,method='GET',body?:unknown){
  const token=session()?.token;
  const binary=body instanceof Blob;
  const r=await fetch(`/api${path}`,{method,headers:{...(token?{Authorization:`Bearer ${token}`} : {}),'Content-Type':binary?(body as Blob).type:'application/json'},body:body===undefined?undefined:binary?body as Blob:JSON.stringify(body)});
  if(r.status===401&&path!=='/session/operator')window.dispatchEvent(new Event('ushield-session-ended'));
  if(!r.ok){let error:any;try{error=await r.json()}catch{}throw new Error(typeof error?.detail==='string'?error.detail:`Request failed (${r.status})`)}
  return r.json();
}
export async function openAttachment(id:string){
 const r=await fetch(`/api/attachments/${encodeURIComponent(id)}`,{headers:{Authorization:`Bearer ${session()?.token}`}});
 if(!r.ok)throw new Error('Cannot open evidence attachment');
 const blob=await r.blob();const extension=blob.type==='video/mp4'?'mp4':blob.type==='video/webm'?'webm':blob.type==='image/png'?'png':'jpg';const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`${id}.${extension}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
export const key=()=>crypto.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
