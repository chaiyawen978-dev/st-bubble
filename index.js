// 气泡工坊 · SillyTavern 扩展（由 build.py 生成，改 src/ 里的文件）
(function () {
'use strict';

/* ===== 00_core.js ===== */
/* ---------------- 基础 ---------------- */
const VERSION = '1.0.0';
const MODULE = 'st_bubble';
const CHANGELOG = [ // 每个版本一条，最新的在最前；改版本号时在最前面加一条
    { v: '1.0.0', d: '2026-12-14', items: [
        '气泡工坊上线：把酒馆聊天变成聊天软件一样的气泡',
        '四套一键预设：纯白简约、微信、iMessage、LINE，选好后还能继续细调',
        '可调圆角、小尾巴、头像位置 / 形状 / 大小、间距、内边距、最大宽度、字号、行高、气泡和文字颜色、聊天背景',
        '名字、时间、消息按钮可显示或隐藏；点一下气泡就能呼出编辑、翻页等按钮',
        '上方实时预览，改动同时作用到真实聊天；小窗模式可以边看聊天边调',
        '支持导出 / 导入设置，也可以只给当前角色单独设置',
    ] },
];

const ctx = () => { try { return (window.SillyTavern && window.SillyTavern.getContext && window.SillyTavern.getContext()) || {}; } catch (e) { return {}; } };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const clone = o => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------------- 预设 ---------------- */
// 字段：ub/uf 我的气泡/文字，cb/cf 角色气泡/文字，bg 聊天背景
const BASE = {
    preset: 'plain', ub: '#1a1a1a', uf: '#ffffff', cb: '#ffffff', cf: '#1a1a1a', bg: '#f7f7f8', useStBg: false,
    radius: 16, tail: 'none', py: 10, px: 14, maxw: 76, shadow: true,
    avatar: 'both', avAlign: 'top', avShape: 'circle', avSize: 36,
    fs: 15, lh: 1.6, gap: 14, sysFont: true,
    name: 'char', namePos: 'above', time: 'below', buttons: 'tap', group: true,
};
const PRESETS = {
    plain: { name: '纯白简约', cfg: Object.assign({}, BASE) },
    wechat: { name: '微信', cfg: Object.assign({}, BASE, {
        preset: 'wechat', ub: '#95ec69', uf: '#191919', cb: '#ffffff', cf: '#191919', bg: '#ededed',
        radius: 5, tail: 'triangle', py: 10, px: 12, maxw: 72, shadow: false,
        avatar: 'both', avAlign: 'top', avShape: 'square', avSize: 40,
        fs: 16, lh: 1.5, gap: 18, name: 'none', time: 'none', group: false,
    }) },
    imessage: { name: 'iMessage', cfg: Object.assign({}, BASE, {
        preset: 'imessage', ub: '#0a84ff', uf: '#ffffff', cb: '#e9e9eb', cf: '#000000', bg: '#ffffff',
        radius: 18, tail: 'curve', py: 7, px: 12, maxw: 75, shadow: false,
        avatar: 'none', avAlign: 'bottom', avShape: 'circle', avSize: 30,
        fs: 16, lh: 1.38, gap: 12, name: 'none', time: 'none', group: true,
    }) },
    line: { name: 'LINE', cfg: Object.assign({}, BASE, {
        preset: 'line', ub: '#06c755', uf: '#111111', cb: '#ffffff', cf: '#111111', bg: '#a9bfdc',
        radius: 18, tail: 'small', py: 9, px: 13, maxw: 70, shadow: false,
        avatar: 'char', avAlign: 'top', avShape: 'circle', avSize: 36,
        fs: 15, lh: 1.45, gap: 14, name: 'char', namePos: 'above', time: 'side', group: true,
    }) },
};
const PRESET_ORDER = ['plain', 'wechat', 'imessage', 'line'];

// 每个字段的合法范围；导入的设置会按这里清洗
const SPEC = {
    radius: [0, 24], py: [3, 20], px: [6, 24], maxw: [50, 95], avSize: [24, 56], fs: [12, 22], lh: [1.1, 2.2], gap: [0, 32],
    tail: ['none', 'small', 'curve', 'triangle'], avatar: ['both', 'char', 'none'], avAlign: ['top', 'bottom'], avShape: ['circle', 'square'],
    name: ['both', 'char', 'none'], namePos: ['above', 'inside'], time: ['none', 'side', 'below'], buttons: ['tap', 'always'],
    preset: PRESET_ORDER.concat(['custom']),
};
const COLORS = ['ub', 'uf', 'cb', 'cf', 'bg'];
const BOOLS = ['useStBg', 'shadow', 'sysFont', 'group'];
function sanitize(c) {
    const o = clone(BASE); if (!c || typeof c !== 'object') return o;
    for (const k of Object.keys(BASE)) {
        const v = c[k]; if (v === undefined) continue;
        if (COLORS.includes(k)) { if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim())) o[k] = v.trim().toLowerCase(); }
        else if (BOOLS.includes(k)) o[k] = !!v;
        else if (Array.isArray(SPEC[k]) && typeof SPEC[k][0] === 'number') { const n = Number(v); if (isFinite(n)) o[k] = clamp(n, SPEC[k][0], SPEC[k][1]); }
        else if (Array.isArray(SPEC[k])) { if (SPEC[k].includes(v)) o[k] = v; }
    }
    return o;
}

/* ---------------- 设置 ---------------- */
let _local = null; // 没有酒馆上下文时（测试）兜底
function S() {
    const c = ctx(); const es = c.extensionSettings || window.extension_settings || (_local = _local || {});
    if (!es[MODULE] || typeof es[MODULE] !== 'object') es[MODULE] = { enabled: true, seen: '', cfg: clone(BASE), chars: {} };
    const s = es[MODULE];
    if (typeof s.enabled !== 'boolean') s.enabled = true;
    if (!s.chars || typeof s.chars !== 'object') s.chars = {};
    if (!s._ok) { s.cfg = sanitize(s.cfg); Object.keys(s.chars).forEach(k => { s.chars[k] = sanitize(s.chars[k]); }); s._ok = 1; }
    return s;
}
const saveSettings = () => { try { ctx().saveSettingsDebounced(); } catch (e) { /* ignore */ } };

// 当前角色（群聊用群 id）
function charKey() {
    const c = ctx();
    try {
        if (c.groupId) return 'g:' + c.groupId;
        const ch = c.characters && c.characterId !== undefined && c.characterId !== null ? c.characters[c.characterId] : null;
        if (ch) return 'c:' + (ch.avatar || ch.name);
    } catch (e) { /* ignore */ }
    return '';
}
function charName() {
    const c = ctx();
    try {
        if (c.groupId && c.groups) { const g = c.groups.find(x => x.id === c.groupId); if (g) return g.name; }
        const ch = c.characters && c.characters[c.characterId]; if (ch) return ch.name;
    } catch (e) { /* ignore */ }
    return c.name2 || '';
}
// 当前生效的设置：角色单独设置优先
function effective() { const s = S(); const k = charKey(); return (k && s.chars[k]) ? s.chars[k] : s.cfg; }

/* ---------------- 颜色工具 ---------------- */
function rgb(h) { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function hex(a) { return '#' + a.map(x => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join(''); }
function mix(a, b, t) { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); }
function lum(h) { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
const isDark = h => lum(h) < 0.32;

/* ===== 10_css.js ===== */
/* ---------------- 根据设置生成聊天气泡 CSS ----------------
 * P 是作用范围：真实聊天用 'html body.bw-on #chat'，预览用 '#bw-root .bw-pv'
 * 只写样式、不改酒馆的 DOM：关掉时删掉这段 <style> 和 body 上的 bw-on 就完全恢复。
 */
const svgUrl = (vb, d) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${vb}' preserveAspectRatio='none'><path d='${d}' fill='black'/></svg>`)}")`;
// 尾巴都按「角色（左侧）」画，用户侧镜像
const TAILS = {
    // 微信：侧边中间的小三角
    triangle: { w: 7, h: 12, out: 6, vb: '0 0 7 12', d: 'M7 0 L1.1 5.1 Q0 6 1.1 6.9 L7 12 Z' },
    // LINE：顶部向外的小尖
    small: { w: 10, h: 12, out: 6, vb: '0 0 10 12', d: 'M10 0 H1.3 C0.2 0 -0.2 1.3 0.7 2 C3 3.9 5 7 6 12 H10 Z' },
    // iMessage：底部弯尾巴
    curve: { w: 12, h: 17, out: 7, vb: '0 0 12 17', d: 'M12 0 H7 C6.7 8 4.6 13.6 0.4 16.3 C0.1 16.5 0.2 17 0.6 17 H12 Z' },
};

function genCSS(c, P, real) {
    const M = `${P} .mes`;
    const U = `${M}[is_user="true"]`, C = `${M}:not([is_user="true"])`;
    const Ucont = `${P} .mes[is_user="true"] + .mes[is_user="true"]`;
    const Ccont = `${P} .mes:not([is_user="true"]) + .mes:not([is_user="true"])`;
    const Unext = `${U}:has(+ .mes[is_user="true"])`, Cnext = `${C}:has(+ .mes:not([is_user="true"]))`;
    const bgDark = !c.useStBg && isDark(c.bg);
    const sec = c.useStBg ? 'var(--SmartThemeEmColor, #8a8a8e)' : (bgDark ? 'rgba(255,255,255,.58)' : 'rgba(0,0,0,.45)');
    const nameCol = c.useStBg ? 'var(--SmartThemeBodyColor, #1a1a1a)' : (bgDark ? 'rgba(255,255,255,.72)' : 'rgba(0,0,0,.58)');
    const side = (bg, fg) => ({ em: mix(fg, bg, 0.3), soft: isDark(bg) ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.06)', line: isDark(bg) ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.18)' });
    const us = side(c.ub, c.uf), cs = side(c.cb, c.cf);
    const T = TAILS[c.tail];
    const gapX = T ? 8 + T.out : 8;
    const r = c.radius, av = c.avSize;
    const avR = c.avShape === 'circle' ? '50%' : Math.max(4, Math.round(av * 0.14)) + 'px';
    const font = c.sysFont ? 'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Noto Sans SC","Microsoft YaHei","Segoe UI",Roboto,sans-serif;' : '';
    const showU = c.name === 'both', showC = c.name !== 'none';
    const inside = c.namePos === 'inside';
    const userAv = c.avatar === 'both', charAv = c.avatar !== 'none';
    const L = 12 + (charAv ? av + gapX : 0); // 翻页按钮左边距
    const lineH = c.fs * c.lh;
    const o = [];
    const add = s => o.push(s);

    /* 容器 */
    add(`${P}{--bw-ub:${c.ub};--bw-uf:${c.uf};--bw-cb:${c.cb};--bw-cf:${c.cf};--bw-sec:${sec};${c.useStBg ? '' : `background:${c.bg} !important;background-image:none !important;`}text-shadow:none !important;}`);
    /* 每条消息：一行，左右对齐，去掉酒馆原来的块状外观 */
    add(`${M}{display:flex !important;flex-direction:row;align-items:flex-start;gap:${gapX}px;padding:${c.gap / 2}px 12px !important;margin:0 !important;background:none !important;border:0 !important;border-radius:0 !important;box-shadow:none !important;backdrop-filter:none !important;color:${c.useStBg ? 'inherit' : (bgDark ? '#f2f2f2' : '#1a1a1a')};text-shadow:none !important;flex-shrink:0;}`);
    add(`${U}{flex-direction:row-reverse;}`);
    add(`${M} *{text-shadow:none !important;}`);
    add(`${M}.selected{background:${bgDark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.05)'} !important;}`);
    /* 头像 */
    add(`${M} .mesAvatarWrapper{flex:0 0 auto;display:flex;flex-direction:column;padding:0 !important;margin:0 !important;align-self:${c.avAlign === 'top' ? 'flex-start' : 'flex-end'};}`);
    add(`${M} .mesAvatarWrapper>:not(.avatar){display:none !important;}`);
    add(`${M} .mesAvatarWrapper .avatar{width:${av}px !important;height:${av}px !important;min-width:${av}px;flex:0 0 auto;border-radius:${avR} !important;overflow:hidden;margin:0 !important;box-shadow:none !important;border:0 !important;}`);
    add(`${M} .mesAvatarWrapper .avatar img{width:100% !important;height:100% !important;object-fit:cover;border-radius:${avR} !important;border:0 !important;box-shadow:none !important;}`);
    if (c.avAlign === 'bottom' && c.time === 'below') add(`${M} .mesAvatarWrapper{margin-bottom:18px !important;}`);
    if (!userAv) add(`${U} .mesAvatarWrapper{display:none !important;}`);
    if (!charAv) add(`${C} .mesAvatarWrapper{display:none !important;}`);
    /* 气泡区：网格 —— 名字 / 思考 / 气泡+时间 / 下方时间 / 附件 / 按钮 */
    add(`${M} .mes_block{display:grid !important;grid-template-columns:minmax(0,max-content) max-content;grid-template-areas:"name ." "reason ." "bubble time" "tb ." "media ." "file ." "bias ." "btns .";justify-content:start;align-items:end;flex:0 1 auto;width:auto !important;max-width:${c.maxw}%;min-width:0;padding:0 !important;margin:0 !important;overflow:visible !important;background:none !important;border:0 !important;}`);
    add(`${U} .mes_block{grid-template-columns:max-content minmax(0,max-content);grid-template-areas:". name" ". reason" "time bubble" ". tb" ". media" ". file" ". bias" ". btns";justify-content:end;}`);
    add(`${M} .mes_block>.ch_name,${M} .mes_block>.ch_name>.flex-container,${M} .mes_block>.ch_name>.flex-container>.flex-container{display:contents !important;}`);
    /* 名字 */
    add(`${M} .name_text{grid-area:name;justify-self:start;max-width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px !important;line-height:1.4;font-weight:400;color:${nameCol} !important;margin:0 4px 4px;text-shadow:none;${font}}`);
    add(`${U} .name_text{justify-self:end;}`);
    add(`${M} .mes_ghost{grid-area:name;justify-self:end;font-size:11px;color:${sec};margin:0 2px 4px;align-self:center;}`);
    add(`${U} .mes_ghost{justify-self:start;}`);
    if (!showU) add(`${U} .name_text{display:none !important;}`);
    if (!showC) add(`${C} .name_text{display:none !important;}`);
    /* 时间 */
    if (c.time === 'none') add(`${M} .timestamp{display:none !important;}`);
    else {
        add(`${M} .timestamp{grid-area:${c.time === 'side' ? 'time' : 'tb'};justify-self:start;align-self:end;white-space:nowrap;font-size:11px !important;line-height:1.3;font-weight:400;color:${sec} !important;opacity:1;margin:${c.time === 'side' ? '0 6px 1px' : '4px 4px 0'};text-shadow:none;${font}}`);
        add(`${U} .timestamp{justify-self:end;}`);
        add(`${M} .timestamp[data-bw-t]{font-size:0 !important;}${M} .timestamp[data-bw-t]::after{content:attr(data-bw-t);font-size:11px;}`);
    }
    /* 思考过程、附件 */
    add(`${M} .mes_reasoning_details{grid-area:reason;justify-self:stretch;margin:0 0 6px !important;font-size:12.5px;color:${sec};max-width:100%;min-width:0;}`);
    add(`${M} .mes_media_wrapper{grid-area:media;justify-self:start;max-width:100%;}${U} .mes_media_wrapper{justify-self:end;}`);
    add(`${M} .mes_media_wrapper img,${M} .mes_media_wrapper video{max-width:100%;border-radius:12px;}`);
    add(`${M} .mes_file_wrapper{grid-area:file;justify-self:start;max-width:100%;}${U} .mes_file_wrapper{justify-self:end;}`);
    add(`${M} .mes_bias{grid-area:bias;justify-self:start;font-size:11px;color:${sec};}${U} .mes_bias{justify-self:end;}`);

    /* 气泡本体 */
    const B = `${M} .mes_text`;
    add(`${B}{grid-area:bubble;justify-self:start;position:relative;width:auto !important;max-width:100%;min-width:0;box-sizing:border-box;margin:0 !important;padding:${c.py}px ${c.px}px !important;border-radius:${r}px;background:var(--bw-cb) !important;color:var(--bw-cf) !important;font-size:${c.fs}px !important;line-height:${c.lh} !important;font-weight:400 !important;letter-spacing:normal;overflow-wrap:anywhere;word-break:break-word;text-shadow:none !important;text-align:left;${font}${c.shadow ? 'box-shadow:0 1px 2px rgba(0,0,0,.05),0 0 0 1px rgba(0,0,0,.035);' : 'box-shadow:none;'}}`);
    add(`${U} .mes_text{justify-self:end;background:var(--bw-ub) !important;color:var(--bw-uf) !important;}`);
    add(`${B}:empty{display:none !important;}`);
    /* 气泡里的 Markdown */
    add(`${B} p{margin:0 0 .45em !important;}${B} p:last-child{margin-bottom:0 !important;}${B}>:first-child{margin-top:0 !important;}${B}>:last-child{margin-bottom:0 !important;}`);
    add(`${B} br{margin:0 !important;display:inline !important;}`);
    add(`${B} q,${B} u,${B} strong,${B} b,${B} font[color] q,${B} h1,${B} h2,${B} h3,${B} h4{color:inherit !important;text-shadow:none !important;}`);
    add(`${B} strong,${B} b{font-weight:600 !important;}`);
    add(`${B} h1,${B} h2,${B} h3,${B} h4{font-size:1.06em !important;line-height:1.4;margin:.2em 0 .35em !important;font-weight:600 !important;}`);
    add(`${B} a{color:inherit !important;text-decoration:underline;text-underline-offset:2px;}`);
    add(`${C} .mes_text em,${C} .mes_text i{color:${cs.em} !important;}${U} .mes_text em,${U} .mes_text i{color:${us.em} !important;}`);
    add(`${B} q em,${B} q i{color:inherit !important;}`);
    add(`${B} code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Noto Sans Mono",monospace;font-size:.88em;padding:.1em .35em;border-radius:5px;background:${cs.soft};color:inherit;border:0;}${U} .mes_text code{background:${us.soft};}`);
    add(`${B} pre{margin:.4em 0 !important;max-width:100%;overflow:auto;border-radius:10px;background:${cs.soft} !important;border:0 !important;white-space:pre-wrap;}${U} .mes_text pre{background:${us.soft} !important;}`);
    add(`${B} pre code{display:block;padding:.65em .8em !important;background:none !important;font-size:.85em;line-height:1.5;color:inherit !important;white-space:pre-wrap;overflow-wrap:anywhere;}`);
    add(`${B} pre code *{color:inherit !important;}`);
    add(`${B} blockquote{margin:.35em 0 !important;padding:.05em 0 .05em .7em !important;border-left:3px solid ${cs.line} !important;background:none !important;opacity:.88;}${U} .mes_text blockquote{border-left-color:${us.line} !important;}`);
    add(`${B} img{max-width:100% !important;height:auto;border-radius:${Math.max(6, r - 6)}px;display:block;margin:.25em 0;}`);
    add(`${B} hr{border:0 !important;border-top:1px solid ${cs.line} !important;margin:.5em 0 !important;opacity:1;}${U} .mes_text hr{border-top-color:${us.line} !important;}`);
    add(`${B} ul,${B} ol{margin:.25em 0 !important;padding-left:1.35em !important;}${B} li{margin:.1em 0;}`);
    add(`${B} table{border-collapse:collapse;max-width:100%;display:block;overflow:auto;margin:.3em 0;}${B} td,${B} th{border:1px solid ${cs.line};padding:3px 8px;}`);
    add(`${B} .text_segment{color:inherit;}`);
    /* 编辑中：气泡撑满，文本框跟随气泡颜色 */
    add(`${M} .mes_block:has(.edit_textarea){flex:1 1 auto;grid-template-columns:minmax(0,1fr) max-content;}${U} .mes_block:has(.edit_textarea){grid-template-columns:max-content minmax(0,1fr);}`);
    add(`${B}:has(.edit_textarea){justify-self:stretch;}`);
    add(`${B} textarea,${B} .edit_textarea{width:100% !important;min-height:3.5em;box-sizing:border-box;background:transparent !important;color:inherit !important;border:0 !important;outline:0 !important;box-shadow:none !important;padding:0 !important;margin:0 !important;font:inherit !important;line-height:inherit !important;resize:vertical;}`);

    /* 名字放进气泡里 */
    if (inside) {
        const nIn = [];
        if (showC) nIn.push(C); if (showU) nIn.push(U);
        if (nIn.length) {
            add(`${nIn.map(s => s + ' .name_text').join(',')}{grid-area:bubble;align-self:start;justify-self:start;position:relative;z-index:2;pointer-events:none;margin:0 !important;padding:${c.py}px ${c.px}px 0;font-size:12.5px !important;font-weight:600;line-height:18px;}`);
            add(`${C} .name_text{color:${cs.em} !important;}${U} .name_text{color:${us.em} !important;}`);
            add(`${nIn.map(s => s + ' .mes_text').join(',')}{padding-top:${c.py + 19}px !important;justify-self:stretch;}`);
        }
    }
    /* 合并连续消息：只在第一条显示名字，头像只出现一次，间距收紧 */
    if (c.group) {
        add(`${Ucont} .name_text,${Ccont} .name_text{display:none !important;}`);
        if (inside) add(`${Ucont} .mes_text,${Ccont} .mes_text{padding-top:${c.py}px !important;justify-self:start;}${Ucont} .mes_text{justify-self:end;}`);
        if (c.avAlign === 'top') add(`${Ucont} .mesAvatarWrapper,${Ccont} .mesAvatarWrapper{visibility:hidden;}${Ucont} .mesAvatarWrapper .avatar,${Ccont} .mesAvatarWrapper .avatar{height:0 !important;}`);
        else add(`${Unext} .mesAvatarWrapper,${Cnext} .mesAvatarWrapper{visibility:hidden;}${Unext} .mesAvatarWrapper .avatar,${Cnext} .mesAvatarWrapper .avatar{height:0 !important;}`);
        add(`${Unext},${Cnext}{padding-bottom:1.5px !important;}${Ucont},${Ccont}{padding-top:1.5px !important;}`);
    }

    /* 小尾巴 */
    if (T) {
        const mask = svgUrl(T.vb, T.d);
        const top = c.tail === 'triangle' ? Math.round(c.py + lineH / 2 - T.h / 2) : 0;
        const pos = c.tail === 'curve' ? 'bottom:0;' : `top:${top}px;`;
        add(`${B}::before{content:"";position:absolute;${pos}left:${-T.out}px;width:${T.w}px;height:${T.h}px;background:var(--bw-cb);-webkit-mask:${mask} center/100% 100% no-repeat;mask:${mask} center/100% 100% no-repeat;pointer-events:none;}`);
        add(`${U} .mes_text::before{left:auto;right:${-T.out}px;background:var(--bw-ub);transform:scaleX(-1);}`);
        // 尾巴那一角收小，让尾巴和气泡连成一体
        if (c.tail === 'curve') { add(`${C} .mes_text{border-bottom-left-radius:${Math.min(r, 5)}px;}${U} .mes_text{border-bottom-right-radius:${Math.min(r, 5)}px;}`); }
        if (c.tail === 'small') { add(`${C} .mes_text{border-top-left-radius:${Math.min(r, 3)}px;}${U} .mes_text{border-top-right-radius:${Math.min(r, 3)}px;}`); }
        if (c.group) {
            if (c.tail === 'curve') add(`${Unext} .mes_text::before,${Cnext} .mes_text::before{display:none;}${Cnext} .mes_text{border-bottom-left-radius:${r}px;}${Unext} .mes_text{border-bottom-right-radius:${r}px;}`);
            else add(`${Ucont} .mes_text::before,${Ccont} .mes_text::before{display:none;}${Ccont} .mes_text{border-top-left-radius:${r}px;}${Ucont} .mes_text{border-top-right-radius:${r}px;}`);
        }
        // 编辑或名字在气泡里时，三角/小尖仍然贴着气泡
        add(`${B}:has(.edit_textarea)::before{display:none;}`);
    }

    /* 消息按钮（编辑、复制等） */
    add(`${M} .mes_buttons{grid-area:btns;justify-self:start;flex-wrap:wrap;align-items:center;gap:2px !important;max-width:100%;overflow:visible !important;padding:0 !important;margin:6px 0 0 !important;font-size:15px !important;height:auto !important;transition:none !important;}`);
    add(`${U} .mes_buttons{justify-self:end;justify-content:flex-end;}`);
    add(`${M} .mes_buttons .extraMesButtons{flex-wrap:wrap;gap:2px !important;padding:0 !important;overflow:visible !important;}`);
    add(`${M} .mes_buttons .mes_button,${M} .mes_buttons .extraMesButtons>div{width:34px;height:34px;line-height:34px;text-align:center;padding:0 !important;border-radius:9px;opacity:1 !important;filter:none !important;color:#3a3a3c !important;font-size:15px;box-sizing:border-box;text-shadow:none;}`);
    if (c.buttons === 'tap') {
        add(`${M} .mes_buttons{display:none;}`);
        add(`${M}.bw-open .mes_buttons{display:flex;background:#fff;border-radius:12px;padding:3px 4px !important;box-shadow:0 4px 16px rgba(0,0,0,.10),0 0 0 1px rgba(0,0,0,.04);}`);
        add(`${M}.bw-open .mes_buttons .mes_button:active,${M}.bw-open .mes_buttons .extraMesButtons>div:active{background:#f2f2f4;}`);
        add(`${M} .mes_text{cursor:pointer;}${M} .mes_text:has(.edit_textarea){cursor:auto;}`);
    } else {
        add(`${M} .mes_buttons{display:flex;margin-top:2px !important;}`);
        add(`${M} .mes_buttons .mes_button,${M} .mes_buttons .extraMesButtons>div{width:28px;height:28px;line-height:28px;font-size:13px;color:${sec} !important;}`);
    }
    add(`${M} .mes_edit_buttons{grid-area:btns;justify-self:start;float:none !important;flex-wrap:wrap;gap:6px;margin:8px 0 0 !important;padding:0 !important;filter:none !important;}${U} .mes_edit_buttons{justify-self:end;}`);
    add(`${M} .mes_edit_buttons .menu_button{width:34px;height:34px !important;border-radius:10px;opacity:1 !important;margin:0 !important;background:#fff;color:#3a3a3c;border:1px solid #eee;box-shadow:0 1px 3px rgba(0,0,0,.06);font-size:14px !important;}`);
    add(`${M} .mes_edit_buttons .mes_edit_done{background:#1a1a1a !important;color:#fff !important;border-color:#1a1a1a;}`);

    /* 翻页（swipe）放到气泡左下方：‹ 1/3 › */
    const swipeHost = [`${M}.last_mes:not([is_user="true"])`];
    if (real) swipeHost.push(`${P.replace('body.bw-on', 'body.bw-on.swipeAllMessages')} .mes:not([is_user="true"])`);
    add(`${swipeHost.join(',')}{padding-bottom:${c.gap / 2 + 30}px !important;}`);
    add(`${M} .swipe_left{position:absolute !important;left:${L - 4}px !important;right:auto !important;bottom:2px !important;top:auto !important;width:28px !important;height:28px !important;font-size:13px !important;display:flex;align-items:center;justify-content:center;color:${sec} !important;filter:none !important;}`);
    add(`${M} .swipeRightBlock{position:absolute !important;left:${L + 24}px !important;right:auto !important;bottom:2px !important;top:auto !important;flex-direction:row-reverse !important;align-items:center;height:28px;}`);
    add(`${M} .swipe_right{width:28px !important;height:28px !important;font-size:13px !important;display:flex;align-items:center;justify-content:center;color:${sec} !important;filter:none !important;position:static !important;}`);
    add(`${M} .swipes-counter{margin:0 !important;height:28px !important;min-width:30px;align-items:center;justify-content:center;font-size:12px !important;color:${sec} !important;font-family:inherit;}`);
    add(`${M}.last_mes .swipes-counter,${M}.last_mes .swipe_right,${M}.last_mes.swipes_visible .swipe_left{opacity:.85;}`);
    return o.join('\n');
}

/* ===== 20_chat.js ===== */
/* ---------------- 作用到真实聊天 ---------------- */
const REAL = 'html body.bw-on #chat';
let liveCfg = null;      // 正在编辑时用草稿，否则用已保存的设置
let obs = null, obsT = 0;

function styleTag() {
    let t = document.getElementById('bw-chat-css');
    if (!t) { t = document.createElement('style'); t.id = 'bw-chat-css'; document.head.appendChild(t); }
    return t;
}
function apply(cfg) {
    const s = S();
    if (!s.enabled) { removeAll(); return; }
    const c = cfg || liveCfg || effective();
    styleTag().textContent = genCSS(c, REAL, true);
    document.body.classList.add('bw-on');
    if (c.buttons !== 'tap') closeOpen();
    startObs();
}
// 关闭：删掉样式和我们加过的所有标记，酒馆恢复原样
function removeAll() {
    const t = document.getElementById('bw-chat-css'); if (t) t.remove();
    document.body.classList.remove('bw-on');
    closeOpen();
    document.querySelectorAll('#chat .timestamp[data-bw-t]').forEach(x => { x.removeAttribute('data-bw-t'); x.removeAttribute('data-bw-src'); });
    if (obs) { obs.disconnect(); obs = null; }
}
function closeOpen(except) { document.querySelectorAll('#chat .mes.bw-open').forEach(m => { if (m !== except) m.classList.remove('bw-open'); }); }

/* 时间只显示「时:分」：酒馆的时间戳是整段日期，太长 */
function shortTime(t) {
    t = String(t || '');
    const m = t.match(/(上午|下午|中午|晚上|凌晨|早上)?\s*(\d{1,2})[:：](\d{2})(?::\d{2})?\s*(am|pm|AM|PM|a\.m\.|p\.m\.)?/);
    if (!m) return '';
    let h = +m[2]; const mi = m[3]; const ap = (m[4] || '').toLowerCase(); const cn = m[1] || '';
    if ((ap.startsWith('p') || /下午|晚上/.test(cn)) && h < 12) h += 12;
    if ((ap.startsWith('a') || /凌晨|上午|早上/.test(cn)) && h === 12) h = 0;
    if (cn === '中午' && h < 11) h += 12;
    return String(h).padStart(2, '0') + ':' + mi;
}
function fixTimes(root) {
    (root || document).querySelectorAll('#chat .timestamp').forEach(x => {
        const src = x.textContent;
        if (x.getAttribute('data-bw-src') === src) return;
        const st = shortTime(src);
        x.setAttribute('data-bw-src', src);
        if (st) x.setAttribute('data-bw-t', st); else x.removeAttribute('data-bw-t');
    });
}
function startObs() {
    fixTimes();
    if (obs) return;
    const chat = document.getElementById('chat'); if (!chat) return;
    obs = new MutationObserver(() => { if (obsT) return; obsT = requestAnimationFrame(() => { obsT = 0; fixTimes(); }); });
    obs.observe(chat, { childList: true, subtree: true, characterData: true });
}

/* 点一下气泡 → 显示这条消息的按钮（编辑、复制、更多…），再点一下或点别处收起 */
function onChatClick(e) {
    const s = S(); if (!s.enabled || !document.body.classList.contains('bw-on')) return;
    const c = liveCfg || effective(); if (c.buttons !== 'tap') return;
    const t = e.target; if (!(t instanceof Element)) return;
    if (t.closest('#bw-root')) return;
    const mes = t.closest('#chat .mes');
    if (!mes) { if (!t.closest('.mes_buttons')) closeOpen(); return; }
    if (t.closest('.mes_buttons, .mes_edit_buttons, .swipe_left, .swipe_right, .swipes-counter, .del_checkbox, .for_checkbox')) return;
    if (mes.querySelector('.edit_textarea')) return;
    if (!t.closest('.mes_text, .name_text, .mes_media_wrapper')) { closeOpen(); return; }
    if (t.closest('a, button, input, textarea, select, summary, details, video, audio, [contenteditable="true"], .mes_img')) return;
    const sel = window.getSelection && window.getSelection();
    if (sel && !sel.isCollapsed && String(sel).trim()) return;
    const open = !mes.classList.contains('bw-open');
    closeOpen(mes);
    mes.classList.toggle('bw-open', open);
    // 最后几条消息的按钮可能在屏幕外，滚一下让它露出来
    if (open) requestAnimationFrame(() => {
        const chat = document.getElementById('chat'); const b = mes.querySelector('.mes_buttons');
        try {
            if (mes.classList.contains('last_mes') && chat) chat.scrollTo({ top: chat.scrollHeight, behavior: 'smooth' });
            else if (b && b.offsetParent) b.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        } catch (er) { /* ignore */ }
    });
}

/* ===== 30_editor.js ===== */
/* ---------------- 图标（线条） ---------------- */
const sv = b => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
const I = {
    close: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
    mini: sv('<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><rect x="11" y="11.5" width="7" height="5.5" rx="1.5"/>'),
    full: sv('<path d="M9 4.5H6A1.5 1.5 0 0 0 4.5 6v3M15 4.5h3A1.5 1.5 0 0 1 19.5 6v3M19.5 15v3a1.5 1.5 0 0 1-1.5 1.5h-3M4.5 15v3A1.5 1.5 0 0 0 6 19.5h3"/>'),
    down: sv('<path d="M12 4.5v10M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>'),
    up: sv('<path d="M12 15V4.5M7.5 9L12 4.5 16.5 9M5 19.5h14"/>'),
    undo: sv('<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/>'),
    chev: sv('<path d="M9.5 6l6 6-6 6"/>'),
    list: sv('<path d="M8.5 7h11M8.5 12h11M8.5 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01"/>'),
    check: sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
};
const AV_C = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#e8e8ea"/><circle cx="40" cy="31" r="13" fill="#c4c4c8"/><path d="M15 72c3-14 13-22 25-22s22 8 25 22z" fill="#c4c4c8"/></svg>');
const AV_U = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#dcdce0"/><circle cx="40" cy="31" r="13" fill="#b4b4ba"/><path d="M15 72c3-14 13-22 25-22s22 8 25 22z" fill="#b4b4ba"/></svg>');

/* ---------------- 控件定义 ---------------- */
const GROUPS = [
    { t: '气泡', rows: [
        { k: 'radius', type: 'range', label: '圆角', min: 0, max: 24, unit: 'px' },
        { k: 'tail', type: 'seg', label: '小尾巴', opts: [['none', '无'], ['small', '小尖'], ['curve', 'iMessage'], ['triangle', '微信']] },
        { k: 'py', type: 'range', label: '上下内边距', min: 3, max: 20, unit: 'px' },
        { k: 'px', type: 'range', label: '左右内边距', min: 6, max: 24, unit: 'px' },
        { k: 'maxw', type: 'range', label: '最大宽度', min: 50, max: 95, unit: '%' },
        { k: 'shadow', type: 'switch', label: '柔和阴影' },
    ] },
    { t: '颜色', rows: [
        { k: 'ub', type: 'color', label: '我的气泡' },
        { k: 'uf', type: 'color', label: '我的文字' },
        { k: 'cb', type: 'color', label: '角色气泡' },
        { k: 'cf', type: 'color', label: '角色文字' },
        { k: 'bg', type: 'color', label: '聊天背景', dis: c => c.useStBg },
        { k: 'useStBg', type: 'switch', label: '使用酒馆背景图', sub: '打开后聊天背景透明' },
    ] },
    { t: '头像', rows: [
        { k: 'avatar', type: 'seg', label: '显示', opts: [['both', '双方'], ['char', '仅角色'], ['none', '隐藏']] },
        { k: 'avAlign', type: 'seg', label: '对齐', opts: [['top', '顶部对齐'], ['bottom', '底部对齐']], dis: c => c.avatar === 'none' },
        { k: 'avShape', type: 'seg', label: '形状', opts: [['circle', '圆形'], ['square', '圆角方形']], dis: c => c.avatar === 'none' },
        { k: 'avSize', type: 'range', label: '大小', min: 24, max: 56, unit: 'px', dis: c => c.avatar === 'none' },
    ] },
    { t: '文字与间距', rows: [
        { k: 'fs', type: 'range', label: '字号', min: 12, max: 22, unit: 'px' },
        { k: 'lh', type: 'range', label: '行高', min: 1.1, max: 2.2, step: 0.05 },
        { k: 'gap', type: 'range', label: '消息间距', min: 0, max: 32, unit: 'px' },
        { k: 'sysFont', type: 'switch', label: '系统字体', sub: '关掉则沿用酒馆字体' },
    ] },
    { t: '显示', rows: [
        { k: 'name', type: 'seg', label: '名字', opts: [['both', '双方'], ['char', '仅角色'], ['none', '隐藏']] },
        { k: 'namePos', type: 'seg', label: '名字位置', opts: [['above', '气泡上方'], ['inside', '气泡内']], dis: c => c.name === 'none' },
        { k: 'time', type: 'seg', label: '时间', opts: [['none', '隐藏'], ['side', '气泡旁'], ['below', '气泡下方']] },
        { k: 'buttons', type: 'seg', label: '消息按钮', opts: [['tap', '点气泡显示'], ['always', '一直显示']] },
        { k: 'group', type: 'switch', label: '合并连续消息', sub: '连续几条只显示一次头像和名字' },
    ] },
];

/* ---------------- 编辑器 ---------------- */
let root = null, ed = null, draft = null, dirty = false, target = 'global', mini = false, winPos = null;

function ensureRoot() {
    if (root && root.isConnected) return root;
    root = el('<div id="bw-root"><div class="bw-layer"></div></div>');
    document.body.appendChild(root);
    // 编辑器里的点击不要传给酒馆（防止酒馆关掉抽屉等）
    ['click', 'mousedown', 'touchstart', 'pointerdown', 'keydown', 'wheel'].forEach(t => root.addEventListener(t, e => e.stopPropagation()));
    return root;
}
const layer = () => ensureRoot().querySelector('.bw-layer');

function dialog(o) {
    return new Promise(res => {
        const btns = o.buttons || [{ t: '确定', v: true, pri: true }];
        const ov = el(`<div class="bw-ov"><div class="bw-dlg" role="dialog"><div class="bw-dlg-t">${esc(o.title || '')}</div>${o.html ? `<div class="bw-dlg-x">${o.html}</div>` : ''}<div class="bw-dlg-b">${btns.map((b, i) => `<button type="button" class="bw-btn ${b.pri ? 'bw-pri' : ''}" data-i="${i}">${esc(b.t)}</button>`).join('')}</div></div></div>`);
        layer().appendChild(ov);
        const done = v => { ov.classList.remove('bw-in'); setTimeout(() => ov.remove(), 180); res(v); };
        ov.querySelectorAll('.bw-dlg-b button').forEach(b => b.addEventListener('click', () => done(btns[+b.dataset.i].v)));
        ov.addEventListener('click', e => { if (e.target === ov) done(o.dismiss); });
        requestAnimationFrame(() => ov.classList.add('bw-in'));
    });
}
function toast(msg) {
    ensureRoot().querySelectorAll('.bw-toast').forEach(x => x.remove());
    const t = el(`<div class="bw-toast">${esc(msg)}</div>`);
    (ed || ensureRoot()).appendChild(t);
    requestAnimationFrame(() => t.classList.add('bw-in'));
    setTimeout(() => t.classList.remove('bw-in'), 1600);
    setTimeout(() => t.remove(), 1900);
}

/* 预览：用和酒馆一样的消息结构，套同一份 CSS */
function pvMes(o) {
    return `<div class="mes${o.last ? ' last_mes swipes_visible' : ''}" is_user="${o.user ? 'true' : 'false'}" is_system="false">
<div class="mesAvatarWrapper"><div class="avatar"><img src="${esc(o.av)}" alt=""></div></div>
<div class="swipe_left fa-solid fa-chevron-left"></div>
<div class="mes_block"><div class="ch_name flex-container justifySpaceBetween"><div class="flex-container flex1 alignitemscenter"><div class="flex-container alignItemsBaseline"><span class="name_text">${esc(o.name)}</span><small class="timestamp" data-bw-t="${o.time}">${o.time}</small></div></div></div>
<div class="mes_text">${o.html}</div><div class="mes_media_wrapper"></div></div>
<div class="flex-container swipeRightBlock flexFlowColumn flexNoGap"><div class="swipe_right fa-solid fa-chevron-right"></div><div class="swipes-counter">2/3</div></div></div>`;
}
function realAvatar(user) {
    try {
        const im = document.querySelector(`#chat .mes[is_user="${user ? 'true' : 'false'}"] .avatar img`);
        if (im && im.getAttribute('src')) return im.src;
    } catch (e) { /* ignore */ }
    return user ? AV_U : AV_C;
}
function previewHTML() {
    const c = ctx(); const cn = charName() || c.name2 || '角色'; const un = c.name1 || '我';
    const ca = realAvatar(false), ua = realAvatar(true);
    return [
        pvMes({ name: cn, av: ca, time: '08:12', html: '<p>早呀，今天醒得好早。</p>' }),
        pvMes({ user: 1, name: un, av: ua, time: '08:13', html: '<p>刚醒，昨晚梦到你了</p>' }),
        pvMes({ user: 1, name: un, av: ua, time: '08:13', html: '<p>真的！</p>' }),
        pvMes({ last: 1, name: cn, av: ca, time: '08:14', html: '<p><em>愣了一下，耳尖悄悄红了</em> <q>“……梦到我什么了？说来听听。”</q></p>' }),
    ].join('');
}
function renderPreview() {
    if (!ed) return;
    let t = document.getElementById('bw-pv-css');
    if (!t) { t = document.createElement('style'); t.id = 'bw-pv-css'; document.head.appendChild(t); }
    t.textContent = genCSS(draft, '#bw-root .bw-pv', false) + (draft.useStBg ? '\n#bw-root .bw-pv{background:#ececee !important;}' : '');
    const pv = ed.querySelector('.bw-pv'); if (pv) pv.scrollTop = pv.scrollHeight;
}

/* 控件 HTML */
function fmt(r, v) { return (r.step && r.step < 1 ? Number(v).toFixed(2).replace(/0$/, '') : Math.round(v)) + (r.unit || ''); }
function rowHTML(r) {
    const v = draft[r.k];
    const sub = r.sub ? `<small>${esc(r.sub)}</small>` : '';
    if (r.type === 'range') return `<div class="bw-row bw-rg" data-k="${r.k}"><div class="bw-rl"><span>${esc(r.label)}</span><em class="bw-val">${fmt(r, v)}</em></div><input type="range" min="${r.min}" max="${r.max}" step="${r.step || 1}" value="${v}"></div>`;
    if (r.type === 'seg') return `<div class="bw-row bw-sg" data-k="${r.k}"><div class="bw-rl"><span>${esc(r.label)}</span></div><div class="bw-seg">${r.opts.map(([ov, ol]) => `<button type="button" data-v="${ov}" class="${ov === v ? 'bw-on' : ''}">${esc(ol)}</button>`).join('')}</div></div>`;
    if (r.type === 'switch') return `<div class="bw-row bw-sw-row" data-k="${r.k}"><div class="bw-rt"><span>${esc(r.label)}</span>${sub}</div><button type="button" class="bw-sw ${v ? 'bw-on' : ''}" role="switch" aria-checked="${!!v}"><i></i></button></div>`;
    if (r.type === 'color') return `<div class="bw-row bw-colr" data-k="${r.k}"><div class="bw-rt"><span>${esc(r.label)}</span></div><label class="bw-color"><em>${esc(v)}</em><i style="background:${v}"></i><input type="color" value="${v}"></label></div>`;
    return '';
}
function presetsHTML() {
    return `<div class="bw-presets">${PRESET_ORDER.map(id => { const p = PRESETS[id].cfg; return `<button type="button" class="bw-pre ${draft.preset === id ? 'bw-on' : ''}" data-p="${id}"><span class="bw-thumb" style="background:${p.bg}"><i style="background:${p.cb};${isDark(p.bg) || p.cb.toLowerCase() === p.bg.toLowerCase() || lum(p.cb) > 0.9 && lum(p.bg) > 0.9 ? 'box-shadow:0 0 0 1px rgba(0,0,0,.06)' : ''};border-radius:${Math.min(p.radius, 8)}px"></i><i style="background:${p.ub};border-radius:${Math.min(p.radius, 8)}px"></i><i style="background:${p.cb};${lum(p.cb) > 0.9 && lum(p.bg) > 0.9 ? 'box-shadow:0 0 0 1px rgba(0,0,0,.06)' : ''};border-radius:${Math.min(p.radius, 8)}px"></i></span><b>${esc(PRESETS[id].name)}</b></button>`; }).join('')}</div>`;
}
function bodyHTML() {
    const s = S(); const k = charKey(); const cn = charName();
    return `<div class="bw-card bw-first"><div class="bw-row bw-sw-row" data-act="enable"><div class="bw-rt"><span>启用气泡样式</span><small>${s.enabled ? '聊天已换成气泡' : '关闭时聊天保持酒馆原样'}</small></div><button type="button" class="bw-sw ${s.enabled ? 'bw-on' : ''}" role="switch" aria-checked="${s.enabled}"><i></i></button></div></div>
<div class="bw-h">预设</div><div class="bw-card bw-pcard">${presetsHTML()}</div>
${GROUPS.map(g => `<div class="bw-h">${esc(g.t)}</div><div class="bw-card">${g.rows.map(rowHTML).join('')}</div>`).join('')}
<div class="bw-h">应用范围</div><div class="bw-card"><div class="bw-row bw-sw-row ${k ? '' : 'bw-dis'}" data-act="perchar"><div class="bw-rt"><span>仅当前角色</span><small>${k ? (target === 'char' ? `只用于「${esc(cn)}」，其他角色用通用设置` : `打开后单独给「${esc(cn)}」设置`) : '还没有打开角色聊天'}</small></div><button type="button" class="bw-sw ${target === 'char' ? 'bw-on' : ''}" role="switch" aria-checked="${target === 'char'}"><i></i></button></div></div>
<div class="bw-h">设置数据</div><div class="bw-card">
<button type="button" class="bw-row bw-link" data-act="export"><i class="bw-li">${I.down}</i><span>导出设置</span><i class="bw-chev">${I.chev}</i></button>
<button type="button" class="bw-row bw-link" data-act="import"><i class="bw-li">${I.up}</i><span>导入设置</span><i class="bw-chev">${I.chev}</i></button>
<button type="button" class="bw-row bw-link" data-act="defaults"><i class="bw-li">${I.undo}</i><span>恢复全部默认</span><i class="bw-chev">${I.chev}</i></button>
<button type="button" class="bw-row bw-link" data-act="log"><i class="bw-li">${I.list}</i><span>更新记录</span><i class="bw-chev">${I.chev}</i></button>
</div><p class="bw-note">气泡工坊 v${VERSION}</p><input type="file" accept=".json,application/json" class="bw-file" hidden>`;
}

function syncDisabled() {
    if (!ed) return;
    GROUPS.forEach(g => g.rows.forEach(r => { if (!r.dis) return; const row = ed.querySelector(`.bw-row[data-k="${r.k}"]`); if (row) row.classList.toggle('bw-dis', !!r.dis(draft)); }));
}
function syncControls() {
    if (!ed) return;
    GROUPS.forEach(g => g.rows.forEach(r => {
        const row = ed.querySelector(`.bw-row[data-k="${r.k}"]`); if (!row) return; const v = draft[r.k];
        if (r.type === 'range') { row.querySelector('input').value = v; row.querySelector('.bw-val').textContent = fmt(r, v); }
        if (r.type === 'seg') row.querySelectorAll('.bw-seg button').forEach(b => b.classList.toggle('bw-on', b.dataset.v === v));
        if (r.type === 'switch') { const b = row.querySelector('.bw-sw'); b.classList.toggle('bw-on', !!v); b.setAttribute('aria-checked', !!v); }
        if (r.type === 'color') { row.querySelector('em').textContent = v; row.querySelector('i').style.background = v; row.querySelector('input').value = v; }
    }));
    ed.querySelectorAll('.bw-pre').forEach(b => b.classList.toggle('bw-on', b.dataset.p === draft.preset));
    syncDisabled();
}
function changed() {
    dirty = true; liveCfg = draft;
    renderPreview(); apply(draft); syncDisabled();
    ed.querySelectorAll('.bw-pre').forEach(b => b.classList.toggle('bw-on', b.dataset.p === draft.preset));
}
function setVal(k, v) { draft[k] = v; changed(false); }

function savedCfg() { const s = S(); const k = charKey(); return target === 'char' && k && s.chars[k] ? s.chars[k] : s.cfg; }
function doSave() {
    const s = S(); const k = charKey();
    if (target === 'char' && k) s.chars[k] = clone(draft); else s.cfg = clone(draft);
    saveSettings(); dirty = false; toast('已保存');
}

function bindBody() {
    const b = ed.querySelector('.bw-body');
    b.addEventListener('input', e => {
        const row = e.target.closest('.bw-row[data-k]'); if (!row) return; const k = row.dataset.k;
        const r = GROUPS.flatMap(g => g.rows).find(x => x.k === k);
        if (r.type === 'range') { const v = Number(e.target.value); row.querySelector('.bw-val').textContent = fmt(r, v); setVal(k, v); }
        if (r.type === 'color') { const v = e.target.value.toLowerCase(); row.querySelector('em').textContent = v; row.querySelector('i').style.background = v; setVal(k, v); }
    });
    b.addEventListener('click', async e => {
        const pre = e.target.closest('.bw-pre');
        if (pre) { draft = Object.assign(clone(PRESETS[pre.dataset.p].cfg)); syncControls(); changed(true); return; }
        const sg = e.target.closest('.bw-seg button');
        if (sg) { const row = sg.closest('.bw-row'); if (row.classList.contains('bw-dis')) return; row.querySelectorAll('.bw-seg button').forEach(x => x.classList.toggle('bw-on', x === sg)); setVal(row.dataset.k, sg.dataset.v); return; }
        const sw = e.target.closest('.bw-sw-row');
        if (sw && !e.target.closest('.bw-color')) {
            if (sw.classList.contains('bw-dis')) return;
            const btn = sw.querySelector('.bw-sw');
            if (sw.dataset.act === 'enable') { setEnabled(!S().enabled); return; }
            if (sw.dataset.act === 'perchar') { togglePerChar(); return; }
            const v = !draft[sw.dataset.k]; btn.classList.toggle('bw-on', v); btn.setAttribute('aria-checked', v); setVal(sw.dataset.k, v); return;
        }
        const act = e.target.closest('[data-act]'); if (!act) return;
        if (act.dataset.act === 'export') exportCfg();
        if (act.dataset.act === 'import') ed.querySelector('.bw-file').click();
        if (act.dataset.act === 'defaults') {
            const ok = await dialog({ title: '恢复全部默认？', html: '<p>会换回「纯白简约」的默认样式（保存后生效）。</p>', buttons: [{ t: '取消', v: false }, { t: '恢复', v: true, pri: true }] });
            if (ok) { draft = clone(BASE); syncControls(); changed(true); }
        }
        if (act.dataset.act === 'log') showLog(true);
    });
    ed.querySelector('.bw-file').addEventListener('change', async e => {
        const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
        try {
            const j = JSON.parse(await f.text());
            const c = j && j.cfg ? j.cfg : j;
            if (!c || typeof c !== 'object' || !Object.keys(BASE).some(k => k in c)) throw new Error('不是气泡工坊的设置文件');
            draft = sanitize(c); syncControls(); changed(true); toast('已导入，记得保存');
        } catch (er) { dialog({ title: '导入失败', html: `<p>${esc(er.message || er)}</p>`, buttons: [{ t: '知道了', v: 1, pri: true }] }); }
    });
}
function exportCfg() {
    const data = JSON.stringify({ type: 'st-bubble', version: VERSION, cfg: draft }, null, 2);
    const name = `气泡工坊-${(PRESETS[draft.preset] || { name: '自定义' }).name}.json`;
    try {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name;
        document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        toast('已导出');
    } catch (e) { toast('导出失败'); }
}
function setEnabled(v) {
    const s = S(); s.enabled = v; saveSettings();
    if (v) apply(liveCfg || effective()); else removeAll();
    if (ed) { const row = ed.querySelector('[data-act="enable"]'); row.querySelector('.bw-sw').classList.toggle('bw-on', v); row.querySelector('.bw-sw').setAttribute('aria-checked', v); row.querySelector('small').textContent = v ? '聊天已换成气泡' : '关闭时聊天保持酒馆原样'; }
    const cb = document.getElementById('bw-enable'); if (cb) cb.checked = v;
}
function togglePerChar() {
    const s = S(); const k = charKey(); if (!k) return;
    if (target === 'char') { delete s.chars[k]; target = 'global'; draft = clone(s.cfg); toast('已改回通用设置'); }
    else { s.chars[k] = clone(draft); target = 'char'; toast(`已单独保存给「${charName()}」`); }
    saveSettings(); dirty = false; liveCfg = draft;
    const row = ed.querySelector('[data-act="perchar"]');
    row.querySelector('.bw-sw').classList.toggle('bw-on', target === 'char');
    row.querySelector('small').textContent = target === 'char' ? `只用于「${charName()}」，其他角色用通用设置` : `打开后单独给「${charName()}」设置`;
    syncControls(); renderPreview(); apply(draft);
}

function open() {
    ensureRoot();
    const s = S(); const k = charKey();
    target = k && s.chars[k] ? 'char' : 'global';
    draft = clone(savedCfg()); dirty = false; liveCfg = draft;
    if (ed) ed.remove();
    ed = el(`<div class="bw-ed${mini ? ' bw-mini' : ''}">
<div class="bw-hd"><button type="button" class="bw-ib bw-x" title="关闭">${I.close}</button><div class="bw-ttl"><span class="bw-grip"></span><b>气泡工坊</b></div><button type="button" class="bw-ib bw-mini-btn" title="小窗">${mini ? I.full : I.mini}</button></div>
<div class="bw-pvwrap"><div class="bw-pv">${previewHTML()}</div></div>
<div class="bw-body">${bodyHTML()}</div>
<div class="bw-ft"><button type="button" class="bw-btn bw-reset">重置</button><button type="button" class="bw-btn bw-pri bw-save">保存</button></div>
</div>`);
    root.insertBefore(ed, layer());
    bindBody();
    ed.querySelector('.bw-x').addEventListener('click', tryClose);
    ed.querySelector('.bw-mini-btn').addEventListener('click', () => setMini(!mini));
    ed.querySelector('.bw-save').addEventListener('click', doSave);
    ed.querySelector('.bw-reset').addEventListener('click', () => {
        const p = PRESETS[draft.preset]; draft = clone(p ? p.cfg : savedCfg()); syncControls(); changed(true); toast(p ? `已重置为「${p.name}」` : '已重置');
    });
    bindDrag();
    syncDisabled(); renderPreview(); apply(draft); placeMini();
    requestAnimationFrame(() => ed.classList.add('bw-in'));
    if (s.seen !== VERSION) setTimeout(() => showLog(false), 350);
}
async function tryClose() {
    if (dirty) {
        const v = await dialog({ title: '还没保存', html: '<p>刚才的修改还没保存，要保存吗？</p>', buttons: [{ t: '不保存', v: 'drop' }, { t: '保存', v: 'save', pri: true }] });
        if (!v) return;
        if (v === 'save') doSave();
    }
    close();
}
function close() {
    if (!ed) return;
    liveCfg = null; dirty = false;
    const e = ed; ed = null; e.classList.remove('bw-in'); setTimeout(() => e.remove(), 200);
    const t = document.getElementById('bw-pv-css'); if (t) t.remove();
    apply();
}

/* 小窗：可拖动，后面能看到真实聊天 */
function setMini(v) {
    mini = v; if (!ed) return;
    ed.classList.toggle('bw-mini', v);
    ed.querySelector('.bw-mini-btn').innerHTML = v ? I.full : I.mini;
    ed.querySelector('.bw-mini-btn').title = v ? '全屏' : '小窗';
    placeMini(); if (!v) renderPreview();
}
function placeMini() {
    if (!ed) return;
    if (!mini) { ed.style.left = ed.style.top = ''; return; }
    const w = ed.offsetWidth || 340, h = ed.offsetHeight || 420;
    const vw = window.innerWidth, vh = window.innerHeight;
    if (!winPos) winPos = { x: Math.round((vw - w) / 2), y: Math.max(8, vh - h - 12) };
    winPos.x = clamp(winPos.x, 4, Math.max(4, vw - w - 4)); winPos.y = clamp(winPos.y, 4, Math.max(4, vh - h - 4));
    ed.style.left = winPos.x + 'px'; ed.style.top = winPos.y + 'px';
}
function bindDrag() {
    const h = ed.querySelector('.bw-hd');
    h.addEventListener('pointerdown', e => {
        if (!mini || e.target.closest('button')) return;
        const sx = e.clientX, sy = e.clientY, ox = winPos.x, oy = winPos.y; let moved = false;
        const mv = ev => { const dx = ev.clientX - sx, dy = ev.clientY - sy; if (Math.abs(dx) + Math.abs(dy) > 4) moved = true; winPos = { x: ox + dx, y: oy + dy }; placeMini(); ev.preventDefault(); };
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (!moved) setMini(false); };
        window.addEventListener('pointermove', mv, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
        e.preventDefault();
    });
    window.addEventListener('resize', placeMini);
}

/* 此次更新了什么（每个版本一次）/ 更新记录 */
function logList(x) { return `<div class="bw-cl-v">v${esc(x.v)}<small>${esc(x.d || '')}</small></div><ul class="bw-cl">${x.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`; }
function showLog(all) {
    const s = S();
    const cur = CHANGELOG.find(x => x.v === VERSION) || CHANGELOG[0];
    const html = all ? CHANGELOG.map(logList).join('') : logList(cur);
    return dialog({ title: all ? '更新记录' : '此次更新了什么', html, buttons: [{ t: '知道了', v: 1, pri: true }], dismiss: 1 }).then(() => { if (s.seen !== VERSION) { s.seen = VERSION; saveSettings(); } });
}

/* ===== 90_init.js ===== */
/* ---------------- 入口 ---------------- */
function addMenuItem() {
    if (document.getElementById('bw-menu')) return;
    const menu = document.getElementById('extensionsMenu'); if (!menu) return;
    const it = el('<div id="bw-menu" class="list-group-item flex-container flexGap5 interactable" tabindex="0" title="气泡工坊"><div class="fa-solid fa-comment-dots extensionsMenuExtensionButton"></div><span>气泡工坊</span></div>');
    it.addEventListener('click', () => { try { menu.style.display = 'none'; } catch (e) { /* ignore */ } open(); });
    menu.appendChild(it);
}
function addSettingsPanel() {
    if (document.getElementById('bw-settings')) return;
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings'); if (!host) return;
    const s = S();
    const box = el(`<div id="bw-settings" class="inline-drawer"><div class="inline-drawer-toggle inline-drawer-header"><b>气泡工坊</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div><div class="inline-drawer-content">
<label class="checkbox_label" for="bw-enable"><input type="checkbox" id="bw-enable" ${s.enabled ? 'checked' : ''}><span>启用（把聊天换成气泡样式）</span></label>
<p style="margin:6px 0;opacity:.8">预设、颜色、头像、间距等在工坊里调整，改动会实时显示在聊天里。</p>
<div class="menu_button bw-st-open" style="display:inline-flex">打开工坊</div></div></div>`);
    box.querySelector('#bw-enable').addEventListener('change', e => setEnabled(e.target.checked));
    box.querySelector('.bw-st-open').addEventListener('click', () => open());
    host.appendChild(box);
}
function onChatChanged() {
    if (ed) { // 编辑中换了角色：按新角色重新载入
        const s = S(); const k = charKey(); target = k && s.chars[k] ? 'char' : 'global';
        draft = clone(savedCfg()); dirty = false; liveCfg = draft;
        ed.querySelector('.bw-body').innerHTML = bodyHTML();
        ed.querySelector('.bw-pv').innerHTML = previewHTML();
        syncDisabled(); renderPreview();
    }
    apply();
}
function init() {
    S();
    const ui = () => { addMenuItem(); addSettingsPanel(); };
    ui();
    let tries = 0;
    const t = setInterval(() => { ui(); if ((document.getElementById('bw-menu') && document.getElementById('bw-settings')) || ++tries > 30) clearInterval(t); }, 1000);
    document.addEventListener('click', onChatClick);
    apply();
    try {
        const { eventSource, eventTypes: E } = ctx();
        if (eventSource && E) {
            if (E.APP_READY) eventSource.on(E.APP_READY, () => { ui(); apply(); });
            if (E.CHAT_CHANGED) eventSource.on(E.CHAT_CHANGED, onChatChanged);
        }
    } catch (e) { /* ignore */ }
    window.BubbleWorkshop = { open, close, apply, disable: () => setEnabled(false), enable: () => setEnabled(true), version: VERSION, _css: genCSS, _short: shortTime };
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

})();
