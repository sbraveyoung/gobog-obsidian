// Pure JS/Web-API helpers shared by both desktop and mobile runtimes.
// Keep this module free of Node/Electron imports (verified by tests/mobile-load.test.cjs).

let crcTable: Uint32Array | null = null;

function getCrcTable(): Uint32Array {
    if (crcTable) return crcTable;
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
            c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[i] = c >>> 0;
    }
    crcTable = table;
    return table;
}

/**
 * Compute IEEE 802.3 CRC32 over UTF-8 bytes and format as lowercase hex without zero-padding,
 * matching Go's `strconv.FormatUint(uint64(crc32.ChecksumIEEE([]byte(s))), 16)`.
 */
export function crc32Hex(input: string): string {
    const bytes = new TextEncoder().encode(input);
    const table = getCrcTable();
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
        crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return ((crc ^ 0xffffffff) >>> 0).toString(16);
}

/**
 * Derive a kebab-case ASCII slug or stable CRC32 hex fallback matching Go's `article.SlugOrHash`.
 */
export function slugify(s: string): string {
    let out = '';
    let prevDash = true;
    for (let i = 0; i < s.length; i++) {
        const code = s.charCodeAt(i);
        if (code >= 65 && code <= 90) {
            out += String.fromCharCode(code + 32);
            prevDash = false;
        } else if ((code >= 97 && code <= 122) || (code >= 48 && code <= 57)) {
            out += s[i];
            prevDash = false;
        } else if (code === 45 || code === 95 || code === 32 || code === 46) {
            // '-', '_', ' ', '.'
            if (!prevDash && out.length > 0) {
                out += '-';
                prevDash = true;
            }
        }
    }
    if (out.endsWith('-')) out = out.slice(0, -1);
    return out || crc32Hex(s);
}

/**
 * Render a commit message template supporting `{{date}}`, `{{count}}`, and `{{paths}}`.
 */
export function renderCommitMessage(
    tpl: string,
    summary: { changedCount: number; changedPaths: string[] },
): string {
    const iso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    return tpl
        .replace(/\{\{date\}\}/g, iso)
        .replace(/\{\{count\}\}/g, String(summary.changedCount))
        .replace(/\{\{paths\}\}/g, summary.changedPaths.slice(0, 4).join(', '));
}
