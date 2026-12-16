function hashString(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function createPRNG(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hashString(seed);
  if (a === 0) a = 0x9e3779b9;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(min, max, rng) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function shuffle(arr, rng) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function todayDateKey(date) {
  const d0 = date || new Date();
  const y = d0.getFullYear();
  const m = String(d0.getMonth() + 1).padStart(2, '0');
  const d = String(d0.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

module.exports = {
  hashString,
  createPRNG,
  randInt,
  shuffle,
  todayDateKey,
};
