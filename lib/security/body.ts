export class BodyTooLarge extends Error {}
export async function readBoundedBody(request:Request,maximum:number,signal?:AbortSignal){
  if(Number(request.headers.get('content-length'))>maximum)throw new BodyTooLarge();
  if(!request.body)return '';
  const reader=request.body.getReader();const chunks:Uint8Array[]=[];let size=0;
  let abort=()=>{};
  const cancelled=new Promise<never>((_,reject)=>{
    abort=()=>{reject(new DOMException('Request aborted','AbortError'));void reader.cancel().catch(()=>{});};
    if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  });
  try{
    for(;;){
      const {value,done}=await Promise.race([reader.read(),cancelled]);if(done)break;
      size+=value.byteLength;
      if(size>maximum){void reader.cancel().catch(()=>{});throw new BodyTooLarge();}
      chunks.push(value);
    }
    const bytes=new Uint8Array(size);let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    return new TextDecoder().decode(bytes);
  }finally{signal?.removeEventListener('abort',abort);reader.releaseLock();}
}
