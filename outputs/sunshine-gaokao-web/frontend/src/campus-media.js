// Accept same-origin campus assets and public HTTPS images only.
export function validMediaUrl(url) {
 if (typeof url !== 'string') return false;
 if (/^\/campus\/[a-zA-Z0-9._-]+$/.test(url)) return true;
 try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password; }
 catch { return false; }
}
export function campusSources(photo, variant = 'card', base = '') {
 if (!photo) return [];
 const primary = (variant === 'hero' ? photo.heroSrc : variant === 'thumb' ? photo.thumbSrc : null) || photo.src;
 const sources = [primary, photo.src, ...(photo.fallbackSrcs || [])].filter(validMediaUrl);
 const assetBase = base.replace(/\/+$/, '');
 return [...new Set(sources)].map(url => url.startsWith('/') && validMediaUrl(assetBase) ? assetBase + url : url);
}
