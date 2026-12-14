/**
 * Cross-device Sync Code encoder/decoder with FNV-1a checksum.
 * Format: XY1-<base64url-payload>.<8-hex-checksum>
 */

import { hashString } from '../engine/prng.js';

function utf8ToBytes(str) {
  return new TextEncoder().encode(str);
}

function bytesToUtf8(bytes) {
  return new TextDecoder().decode(bytes);
}

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url) {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  if (typeof atob === 'function') {
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  return new Uint8Array(Buffer.from(b64 + pad, 'base64'));
}

function checksumHex(payload) {
  return hashString(`xiaoyu-sync:${payload}`).toString(16).padStart(8, '0');
}

export function encodeSyncCode(account) {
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

export function decodeSyncCode(rawInput) {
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
