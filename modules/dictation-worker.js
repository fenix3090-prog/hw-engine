// Загружается только после выбора распознавания на устройстве.
// В процесс попадает одна монофоническая запись, без данных чата и профилей.
let model;
async function loadWhisper(){
    const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js');
    env.allowLocalModels=false;
    env.useBrowserCache=typeof globalThis.caches!=='undefined';
    env.backends.onnx.wasm.numThreads=1;
    return pipeline('automatic-speech-recognition','onnx-community/whisper-tiny',{
        device:'wasm',dtype:'q8',
        progress_callback:event=>{
            if(event.status==='progress'&&event.total>1000000)
                globalThis.postMessage({loading:Math.min(100,Math.floor(event.progress||0))});
        }
    });
}
globalThis.onmessage=async({data})=>{
    if(!(data instanceof Float32Array)||data.length>16000*65)return globalThis.postMessage({error:true});
    try{
        const recognize=await (model??=loadWhisper());
        globalThis.postMessage({running:true});
        const r=await recognize(data,{language:'russian',task:'transcribe',chunk_length_s:25,stride_length_s:4});
        globalThis.postMessage({text:String(r?.text||'')});
    }catch{globalThis.postMessage({error:true});}
};
