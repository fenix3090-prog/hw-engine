// HW Engine v19.4 — Клиентское WebP-сжатие изображений перед загрузкой (экономия места и трафика)

export async function compressB64ToWebp(pureB64, { maxSide = 1280, quality = 0.86 } = {}) {
    if (!pureB64 || typeof document === 'undefined') return null;
    const srcMime = pureB64.startsWith('/9j/') ? 'image/jpeg' : (pureB64.startsWith('UklGR') ? 'image/webp' : 'image/png');
    return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            try {
                let w = img.naturalWidth || img.width;
                let h = img.naturalHeight || img.height;
                if (!w || !h) { resolve(null); return; }
                const scale = Math.min(1, maxSide / Math.max(w, h));
                w = Math.max(1, Math.round(w * scale));
                h = Math.max(1, Math.round(h * scale));
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                if (!ctx) { resolve(null); return; }
                ctx.drawImage(img, 0, 0, w, h);
                const dataUrl = canvas.toDataURL('image/webp', quality);
                if (!dataUrl || !dataUrl.startsWith('data:image/webp;base64,')) { resolve(null); return; }
                const outB64 = dataUrl.slice('data:image/webp;base64,'.length);
                // Возвращаем WebP только если он реально компактнее исходника
                if (outB64.length < pureB64.length) resolve({ b64: outB64, fmt: 'webp' });
                else resolve(null);
            } catch (_) {
                resolve(null);
            }
        };
        img.onerror = () => resolve(null);
        img.src = `data:${srcMime};base64,${pureB64}`;
    });
}
