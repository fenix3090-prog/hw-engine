// HW Engine v20.0 — Голосовой ввод (SpeechRecognition) и быстрая озвучка реплик (Web Speech API)

let _rec = null;
let _listening = false;

export function isVoiceInputSupported() {
    return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function isVoiceListening() { return _listening; }

export function toggleVoiceInput({ onText, onStateChange, onError, lang = 'ru-RU' }) {
    if (!isVoiceInputSupported()) {
        onError?.('Ваш браузер не поддерживает голосовой ввод (SpeechRecognition)');
        return;
    }
    if (_listening && _rec) {
        try { _rec.stop(); } catch (_) {}
        _listening = false;
        onStateChange?.(false);
        return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = false;
    rec.continuous = false;
    _rec = rec;
    _listening = true;
    onStateChange?.(true);

    rec.onresult = (ev) => {
        const transcript = Array.from(ev.results || []).map(r => r[0]?.transcript || '').join(' ').trim();
        if (transcript) onText?.(transcript);
    };
    rec.onerror = (ev) => {
        _listening = false;
        onStateChange?.(false);
        if (ev?.error && ev.error !== 'aborted' && ev.error !== 'no-speech') {
            onError?.('Голосовой ввод: ' + ev.error);
        }
    };
    rec.onend = () => {
        _listening = false;
        onStateChange?.(false);
    };
    try { rec.start(); } catch (e) {
        _listening = false;
        onStateChange?.(false);
        onError?.(e?.message || 'Не удалось запустить микрофон');
    }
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
