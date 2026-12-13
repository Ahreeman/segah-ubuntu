const SITE = 'https://www.time.ir';
export const TODAY_URL = SITE + '/today';

const hijriMonths = [
    'محرم', 'صفر', 'ربیع‌الاول', 'ربیع‌الثانی', 'جمادی‌الاول', 'جمادی‌الثانی',
    'رجب', 'شعبان', 'رمضان', 'شوال', 'ذی‌القعده', 'ذی‌الحجه',
];
const persianNumber = new Intl.NumberFormat('fa-IR', {useGrouping: false});
const formatters = {
    solar: new Intl.DateTimeFormat('fa-IR', {
        calendar: 'persian', day: 'numeric', month: 'long', year: 'numeric',
    }),
    solarDay: new Intl.DateTimeFormat('fa-IR', {calendar: 'persian', day: 'numeric'}),
    gregorian: new Intl.DateTimeFormat('fa-IR', {
        calendar: 'gregory', day: 'numeric', month: 'long', year: 'numeric',
    }),
    hijri: new Intl.DateTimeFormat('fa-IR', {
        calendar: 'islamic-civil', day: 'numeric', month: 'long', year: 'numeric',
    }),
    weekday: new Intl.DateTimeFormat('fa-IR', {weekday: 'long'}),
};

export function dayKey(date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-');
}

export function localDates(date) {
    return Object.fromEntries(Object.entries(formatters)
        .map(([key, formatter]) => [key, formatter.format(date)]));
}

function textOf(html) {
    const entities = {amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', zwnj: '\u200c'};
    return html.replace(/<!--[\s\S]*?-->|<[^>]+>/g, '')
        .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, name) => {
            if (!name.startsWith('#'))
                return Object.hasOwn(entities, name.toLowerCase()) ? entities[name.toLowerCase()] : match;

            const hex = name[1].toLowerCase() === 'x';
            const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
            return code <= 0x10ffff ? String.fromCodePoint(code) : '';
        })
        .replace(/[\s\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, ' ')
        .trim();
}

function dateNumbers(text) {
    const ascii = text.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 0xf));
    const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(ascii);
    if (!match)
        return null;
    const parts = match.slice(1).map(Number);
    return parts[1] >= 1 && parts[1] <= 12 && parts[2] >= 1 && parts[2] <= 31
        ? parts : null;
}

// Read one div or anchor, balancing nested tags of the same kind.
function elementAtStart(html, start, tagName) {
    const tags = new RegExp(`<(/?)${tagName}\\b(?:[^"'<>]|"[^"]*"|'[^']*')*>`, 'gi');
    tags.lastIndex = start;
    const opening = tags.exec(html);
    if (!opening || opening.index !== start || opening[1])
        return null;

    const contentStart = tags.lastIndex;
    let depth = 1;
    for (let tag; (tag = tags.exec(html));) {
        depth += tag[1] ? -1 : 1;
        if (depth === 0)
            return {tag: opening[0], start: contentStart, end: tag.index, next: tags.lastIndex};
    }
    return null;
}

function occasionLink(tag) {
    const value = /\shref="([^"]+)"/i.exec(tag)?.[1];
    if (!value)
        return null;
    const href = textOf(value);
    // Only open links from the same HTTPS site when the user clicks.
    if (/^\/(?![\/\\])[^\\\s]*$/u.test(href))
        return SITE + href;
    if (/^https:\/\/www\.time\.ir\/[^\\\s]*$/u.test(href))
        return href;
    return null;
}

function parseOccasions(html) {
    const heading = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)]
        .find(match => /^مناسبت[\s\u200c]*های امروز$/u.test(textOf(match[1])));
    if (!heading)
        return null;
    const rest = html.slice(heading.index + heading[0].length)
        .replace(/^(?:\s|<!--[\s\S]*?-->)+/, '');
    const list = elementAtStart(rest, 0, 'div');
    if (!list)
        return null;

    const children = rest.slice(list.start, list.end);
    const occasions = [];
    let cursor = 0;
    const skipSpace = /(?:\s|<!--[\s\S]*?-->)+/y;
    const openingTag = /<(div|a)\b/iy;
    while (cursor < children.length) {
        skipSpace.lastIndex = cursor;
        if (skipSpace.exec(children))
            cursor = skipSpace.lastIndex;
        if (cursor === children.length)
            break;
        openingTag.lastIndex = cursor;
        const tagName = openingTag.exec(children)?.[1].toLowerCase();
        const item = tagName && elementAtStart(children, cursor, tagName);
        if (!item)
            return null;
        cursor = item.next;

        const titleHtml = children.slice(item.start, item.end).trimStart();
        const title = elementAtStart(titleHtml, 0, 'div');
        if (!title)
            continue;
        const text = textOf(titleHtml.slice(title.start, title.end))
            .replace(/\s*\[[^\]]*\]\s*$/u, '');
        if (text) {
            occasions.push({
                text: text.slice(0, 240),
                holiday: /__holiday\b/.test(item.tag),
                url: tagName === 'a' ? occasionLink(item.tag) : null,
            });
        }
    }
    return occasions.sort((a, b) => Number(b.holiday) - Number(a.holiday));
}

export function parseTodayPage(html, date) {
    const paragraphs = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)];
    function readDate(label) {
        const index = paragraphs.findIndex(match => textOf(match[1]) === label);
        const current = paragraphs[index];
        const next = paragraphs[index + 1];
        if (index < 0 || !next || html.slice(current.index + current[0].length, next.index).trim())
            return null;
        return dateNumbers(textOf(next[1]));
    }

    const gregorian = readDate('تاریخ میلادی');
    // Today's events must match the machine's current local Gregorian day.
    if (!gregorian || gregorian.join('-') !== dayKey(date))
        return null;

    const hijri = readDate('تاریخ قمری');
    return {
        hijri: hijri ? `${persianNumber.format(hijri[2])} ${hijriMonths[hijri[1] - 1]} ${persianNumber.format(hijri[0])}` : null,
        occasions: parseOccasions(html),
    };
}
