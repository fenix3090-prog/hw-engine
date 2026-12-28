// HW Engine v20.0 — Браузерное gzip-сжатие JSON-снимков (сейвов и свайпов) для лёгкого chat.jsonl

function bytesToB64(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
}

function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

export async function compressJsonObj(obj) {
    const raw = JSON.stringify(obj);
    if (typeof CompressionStream !== 'function' || raw.length < 512) return null;
    try {
        const stream = new Blob([new TextEncoder().encode(raw)]).stream().pipeThrough(new CompressionStream('gzip'));
        const buf = await new Response(stream).arrayBuffer();
        const b64 = bytesToB64(new Uint8Array(buf));
        return b64.length < raw.length ? b64 : null;
    } catch (_) {
        return null;
    }
}

export async function decompressJsonObj(gzB64) {
    if (!gzB64 || typeof DecompressionStream !== 'function') return null;
    try {
        const stream = new Blob([b64ToBytes(gzB64)]).stream().pipeThrough(new DecompressionStream('gzip'));
        const text = await new Response(stream).text();
        return JSON.parse(text);
    } catch (_) {
        return null;
    }
}
