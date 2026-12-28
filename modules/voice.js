// Распознавание в браузере или по явному выбору на том же сервере SillyTavern.
// Звук и результат не записываются в журнал и не запускают генерацию.
let active=null,worker=null,workerTimer;
function unload(){
    clearTimeout(workerTimer);
    worker?.terminate();
    worker=null;
}
export function localVoiceReady(){
    return canRecordVoice()&&typeof globalThis.Worker==='function';
}
function recognizeLocal(s,pcm){
    if(!localVoiceReady())return fail(s,'Браузер не поддерживает локальный режим. Поставь курсор в поле сообщения и нажми Win + H.',true);
    phase(s,'loading',300000);
    const broken=()=>{
        if(s===active)fail(s,'Браузер не смог запустить Whisper или загрузить файлы модели. Проверь доступ к jsDelivr и Hugging Face или выбери диктовку Windows.',true);
    };
    try{
        clearTimeout(workerTimer);
        worker??=new globalThis.Worker(new URL('./dictation-worker.js',import.meta.url),{type:'module',name:'hw-whisper'});
        s.localWorker=worker;
        worker.onerror=ev=>{ev.preventDefault?.();broken();};
        worker.onmessageerror=broken;
        worker.onmessage=({data})=>{
            if(s!==active)return;
            if(data?.error)return broken();
            if(data?.running)return phase(s,'recognizing',180000);
            if(data?.loading!=null){
                const step=10*Math.floor(data.loading/10);
                if(step!==s.progress){s.progress=step;s.onStateChange?.(true);}
                return;
            }
            s.localWorker=null;
            worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;
            workerTimer=setTimeout(unload,90000);
            workerTimer.unref?.();
            result(s,data?.text);
        };
        worker.postMessage(pcm,[pcm.buffer]);
    }catch{broken();}
}
export function voiceProgress(){return active?.progress;}
const browser=()=>globalThis.window?.SpeechRecognition||globalThis.window?.webkitSpeechRecognition;
const audioSystem=()=>globalThis.window?.AudioContext||globalThis.window?.webkitAudioContext;
const devices=()=>globalThis.navigator?.mediaDevices;
export function canRecordVoice(){
    return !!(devices()?.getUserMedia&&audioSystem()&&globalThis.window?.MediaRecorder);
}
export function isVoiceInputSupported(){return !!browser()||canRecordVoice();}
export function isVoiceListening(){return !!active;}
export function voicePhase(){return active?.phase||'';}
function releaseMic(s){
    clearTimeout(s.limit);
    if(s.recorder?.state==='recording')try{s.recorder.stop();}catch{}
    s.stream?.getTracks().forEach(t=>t.stop());
    s.stream=null;
}
function finish(s){
    if(s!==active)return false;
    active=null;
    if(s.localWorker)unload();
    clearTimeout(s.timeout);
    releaseMic(s);
    s.controller.abort();
    try{s.rec?.abort();}catch{}
    try{s.audio?.close()?.catch(()=>{});}catch{}
    s.onStateChange?.(false);
    return true;
}
export function cancelVoiceInput(){if(active)finish(active);}
function fail(s,msg,offer=false,pcm){
    if(!finish(s)||s.valid?.()===false)return;
    if(offer&&s.onFallback)s.onFallback(msg,pcm);
    else s.onError?.(msg);
}
function result(s,raw){
    const text=typeof raw==='string'?raw.trim():'';
    if(!text)return fail(s,'Не удалось разобрать речь. Попробуй ещё раз ближе к микрофону.');
    if(finish(s)&&s.valid?.()!==false)s.onText?.(text);
}
function phase(s,name,ms){
    s.phase=name;
    clearTimeout(s.timeout);
    s.timeout=setTimeout(()=>fail(s,name==='loading'||name==='recognizing'&&s.mode==='device'?'Время ожидания локальной модели истекло. Попробуй диктовку Windows.':name==='recognizing'?'Whisper не ответил за три минуты. Проверь сервер SillyTavern и загрузку модели.':'Время ожидания микрофона истекло. Попробуй ещё раз.'),ms);
    s.onStateChange?.(true);
}
const permission='Браузер не разрешил доступ к микрофону. Проверь разрешение для этой страницы и открывай её через HTTPS или localhost.';
const noMic='Не удалось открыть микрофон. Проверь устройство и доступ к нему в браузере.';
const errors={
    network:'Браузер не смог связаться со службой распознавания речи.',
    'audio-capture':noMic,'not-allowed':permission,
    'no-speech':'Микрофон не уловил речь. Повтори диктовку.',
    'language-not-supported':'Браузер не поддерживает выбранный язык диктовки.',
    'service-not-allowed':'Браузер заблокировал службу распознавания речи.'
};
function startBrowser(s){
    const SR=browser();
    if(!SR)return fail(s,'В этом браузере нет встроенного распознавания речи.',true);
    try{
        const r=s.rec=new SR();
        r.lang=s.lang;r.interimResults=false;r.continuous=false;
        r.onresult=ev=>result(s,Array.from(ev.results||[]).map(row=>row[0]?.transcript||'').join(' '));
        r.onerror=ev=>{
            if(ev.error==='aborted')finish(s);
            else fail(s,errors[ev.error]||'Встроенное распознавание речи недоступно.',
                ['network','service-not-allowed','language-not-supported'].includes(ev.error));
        };
        r.onend=()=>finish(s);
        phase(s,'browser',65000);
        r.start();
    }catch{fail(s,'Браузер не запустил распознавание речи.',true);}
}
// Моно PCM16, 16 кГц. Передаём WAV в том же формате, что и клиент ST.
export function voiceWav(buffer,floatOnly=false){
    const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
    const rate=16000,ratio=buffer.sampleRate/rate;
    const count=Math.floor(buffer.length/ratio);
    if(!channels.length||!Number.isFinite(count)||count<2400||count>rate*65)return '';
    const bytes=new Uint8Array(44+count*2),view=new DataView(bytes.buffer);
    const tag=(i,str)=>bytes.set(Array.from(str,ch=>ch.charCodeAt(0)),i);
    const word=(i,n)=>view.setUint16(i,n,true),long=(i,n)=>view.setUint32(i,n,true);
    tag(0,'RIFF');long(4,bytes.length-8);tag(8,'WAVEfmt ');long(16,16);
    word(20,1);word(22,1);long(24,rate);long(28,rate*2);word(32,2);word(34,16);
    tag(36,'data');long(40,count*2);
    let loud=0;
    for(let i=0;i<count;i++){
        const start=Math.floor(i*ratio),end=Math.max(start+1,Math.floor((i+1)*ratio));
        let sample=0;
        for(let j=start;j<end;j++)for(const samples of channels)sample+=samples[j];
        sample=Math.max(-1,Math.min(1,sample/((end-start)*channels.length)));
        if(Math.abs(sample)>.002)loud++;
        view.setInt16(44+2*i,Math.round(sample*32767),true);
    }
    if(loud<100)return '';
    if(floatOnly)return Float32Array.from({length:count},(_,i)=>view.getInt16(44+2*i,true)/32768);
    let str='';
    for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return 'data:audio/wav;base64,'+btoa(str);
}
async function transcribe(s,chunks){
    if(active!==s)return;
    releaseMic(s);
    if(s.valid?.()===false)return finish(s);
    phase(s,'recognizing',180000);
    let audio,buffer;
    try{
        const file=new Blob(chunks,{type:s.recorder.mimeType});
        if(!file.size)return fail(s,errors['no-speech']);
        buffer=await s.audio.decodeAudioData(await file.arrayBuffer());
        audio=voiceWav(buffer,s.mode==='device');
    }catch{return fail(s,'Не удалось прочитать запись в этом браузере. Попробуй другую программу или системную диктовку.');}
    if(active!==s)return;
    if(!audio)return fail(s,errors['no-speech']);
    if(s.valid?.()===false)return finish(s);
    try{
        if(s.mode==='device')return recognizeLocal(s,audio);
        const response=await fetch('/api/speech/recognize',{method:'POST',headers:s.headers(),redirect:'error',
            body:JSON.stringify({audio,lang:s.lang.split('-')[0],model:'Xenova/whisper-base'}),signal:s.controller.signal});
        if(!response.ok){
            if([502,503,504].includes(response.status)){
                const msg='Whisper · HTTP '+response.status+'. Сервер распознавания не ответил через шлюз. Можно обработать эту запись на компьютере, не отправляя её повторно.';
                return fail(s,msg,true,localVoiceReady()?voiceWav(buffer,true):undefined);
            }
            const hint=response.status===404?'На сервере SillyTavern нет маршрута распознавания речи.':
                [401,403].includes(response.status)?'Обнови страницу SillyTavern и проверь доступ к серверу.':
                'Проверь журнал SillyTavern и загрузку модели Whisper.';
            return fail(s,'Whisper · HTTP '+response.status+'. '+hint,true);
        }
        const data=await response.json().catch(()=>null);
        if(typeof data?.text!=='string')return fail(s,'Сервер SillyTavern не вернул текст распознавания.');
        result(s,data.text);
    }catch{fail(s,'Не удалось связаться с сервером SillyTavern для распознавания речи. Проверь соединение.');}
}
async function startServer(s){
    if(!canRecordVoice()||s.mode!=='device'&&typeof s.headers!=='function')return fail(s,'Запись недоступна. Для неё нужен браузер с доступом к микрофону по HTTPS или localhost и поддержка Whisper в SillyTavern.');
    phase(s,'opening',45000);
    try{
        const Audio=audioSystem();
        s.audio=new Audio();
        const stream=await devices().getUserMedia({audio:true});
        if(active!==s){stream.getTracks().forEach(t=>t.stop());return;}
        s.stream=stream;
        if(s.valid?.()===false)return finish(s);
        const rec=s.recorder=new window.MediaRecorder(stream),chunks=[];
        rec.ondataavailable=ev=>{if(active===s&&ev.data.size)chunks.push(ev.data);};
        rec.onerror=()=>fail(s,noMic);
        rec.onstop=()=>void transcribe(s,chunks);
        rec.start();
        phase(s,'recording',70000);
        s.limit=setTimeout(()=>stop(s),60000);
    }catch(e){fail(s,['NotAllowedError','SecurityError'].includes(e.name)?permission:noMic);}
}
function stop(s){
    if(active!==s)return;
    try{
        if(s.phase==='browser'){phase(s,'waiting',8000);s.rec.stop();}
        else if(s.phase==='recording'){phase(s,'waiting',8000);releaseMic(s);}
        else finish(s);
    }catch{finish(s);}
}
export function toggleVoiceInput(options={}){
    if(active)return stop(active);
    const s=active={lang:'ru-RU',...options,controller:new AbortController()};
    if(s.mode==='device'&&s.recording instanceof Float32Array)return recognizeLocal(s,s.recording);
    return ['device','whisper'].includes(s.mode)?startServer(s):startBrowser(s);
}

let _speakingId = null;

export function toggleSpeakText(mesId, rawText, onEnd) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return false;
    const synth = window.speechSynthesis;
    if (synth.speaking && _speakingId === mesId) {
        synth.cancel();
        _speakingId = null;
        onEnd?.();
        return false;
    }
    synth.cancel();
    const clean = String(rawText || '').replace(/\[[^\]]+\]/g, ' ').replace(/[*_~`#<>]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return false;
    const utt = new SpeechSynthesisUtterance(clean.slice(0, 4000));
    utt.lang = 'ru-RU';
    utt.rate = 1.03;
    _speakingId = mesId;
    utt.onend = utt.onerror = () => { _speakingId = null; onEnd?.(); };
    synth.speak(utt);
    return true;
}
