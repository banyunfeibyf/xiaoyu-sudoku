const { hashString } = require('./prng');

const B64_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function utf8ToBytes(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code < 0x10000) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return bytes;
}

function bytesToUtf8(bytes) {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0) {
      const b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      const off = cp - 0x10000;
      out += String.fromCharCode(0xd800 + (off >> 10), 0xdc00 + (off & 0x3ff));
    }
  }
  return out;
}

function toBase64Url(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += B64_ALPHA[(triplet >> 18) & 0x3f];
    out += B64_ALPHA[(triplet >> 12) & 0x3f];
    if (has1) out += B64_ALPHA[(triplet >> 6) & 0x3f];
    if (has2) out += B64_ALPHA[triplet & 0x3f];
  }
  return out.replace(/\+/g, '-').replace(/\//g, '_');
}

function fromBase64Url(b64url) {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const bytes = [];
  for (let i = 0; i < b64.length; i += 4) {
    const c0 = B64_ALPHA.indexOf(b64[i]);
    const c1 = i + 1 < b64.length ? B64_ALPHA.indexOf(b64[i + 1]) : -1;
    const c2 = i + 2 < b64.length ? B64_ALPHA.indexOf(b64[i + 2]) : -1;
    const c3 = i + 3 < b64.length ? B64_ALPHA.indexOf(b64[i + 3]) : -1;
    if (c0 < 0 || c1 < 0) throw new Error('Invalid base64');
    bytes.push((c0 << 2) | (c1 >> 4));
    if (c2 >= 0) bytes.push(((c1 & 0x0f) << 4) | (c2 >> 2));
    if (c3 >= 0) bytes.push(((c2 & 0x03) << 6) | c3);
  }
  return bytes;
}

function checksumHex(payload) {
  return hashString(`xiaoyu-sync:${payload}`).toString(16).padStart(8, '0');
}

function encodeSyncCode(account) {
  const compact = {
    v: 1,
    name: account.name,
    pinHash: account.pinHash || null,
    theme: account.theme || 'ivory',
    soundEnabled: account.soundEnabled !== false,
    mistakeLimitEnabled: account.mistakeLimitEnabled !== false,
    autoRemoveNotes: account.autoRemoveNotes !== false,
    highlightSameDigits: account.highlightSameDigits !== false,
    honorStart3000: Boolean(account.honorStart3000),
    levels: account.levels || { classic: 1, killer: 1, diagonal: 1 },
    dailyCompleted: account.dailyCompleted || {},
    stats: account.stats || {},
  };
  const json = JSON.stringify(compact);
  const payload = toBase64Url(utf8ToBytes(json));
  const sum = checksumHex(payload);
  return `XY1-${payload}.${sum}`;
}

function decodeSyncCode(rawInput) {
  const trimmed = String(rawInput || '').trim().replace(/\s+/g, '');
  if (!trimmed.startsWith('XY1-')) {
    throw new Error('同步码格式不正确（需以 XY1- 开头）');
  }
  const body = trimmed.slice(4);
  const dotIdx = body.lastIndexOf('.');
  if (dotIdx <= 0) {
    throw new Error('同步码不完整，请检查是否完整复制');
  }
  const payload = body.slice(0, dotIdx);
  const sum = body.slice(dotIdx + 1).toLowerCase();
  if (checksumHex(payload) !== sum) {
    throw new Error('同步码校验失败，可能存在字符缺失或被修改');
  }

  let data;
  try {
    const bytes = fromBase64Url(payload);
    data = JSON.parse(bytesToUtf8(bytes));
  } catch {
    throw new Error('同步码解析失败，内容已损坏');
  }

  if (!data || data.v !== 1 || typeof data.name !== 'string' || !data.name.trim()) {
    throw new Error('同步码版本或账号数据无效');
  }

  return data;
}

module.exports = {
  encodeSyncCode,
  decodeSyncCode,
};
