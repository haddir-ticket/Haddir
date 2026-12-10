// Minimal QR Code encoder: byte mode, error correction level L, versions 1-5.
// No dependencies. Returns rows of modules, true = dark.

const ECC_PER_BLOCK: number[] = [0, 7, 10, 15, 20, 26];
const DATA_CODEWORDS: number[] = [0, 19, 34, 55, 80, 108];

const EXP: number[] = [];
const LOG: number[] = [];

(function buildTables() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x = x << 1;
    if ((x & 0x100) !== 0) x = x ^ 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsEcc(data: number[], degree: number): number[] {
  let gen: number[] = [1];
  for (let i = 0; i < degree; i++) {
    const next: number[] = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], EXP[i]);
    }
    gen = next;
  }
  const rem: number[] = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.shift();
    rem.push(0);
    for (let i = 0; i < degree; i++) rem[i] ^= gfMul(gen[i + 1], factor);
  }
  return rem;
}

function buildCodewords(bytes: number[], version: number): number[] {
  const capacityBits = DATA_CODEWORDS[version] * 8;
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(4, 4);
  push(bytes.length, 8);
  for (const byte of bytes) push(byte, 8);
  push(0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    words.push(byte);
  }
  let padIndex = 0;
  while (words.length < DATA_CODEWORDS[version]) {
    words.push(padIndex % 2 === 0 ? 0xec : 0x11);
    padIndex++;
  }
  return words;
}

function setModule(modules: boolean[][], isFunction: boolean[][], col: number, row: number, dark: boolean) {
  modules[row][col] = dark;
  isFunction[row][col] = true;
}

function buildBase(version: number) {
  const size = version * 4 + 17;
  const modules: boolean[][] = [];
  const isFunction: boolean[][] = [];
  for (let row = 0; row < size; row++) {
    modules.push(new Array(size).fill(false));
    isFunction.push(new Array(size).fill(false));
  }

  const finder = (col: number, row: number) => {
    for (let dy = -1; dy <= 7; dy++) {
      for (let dx = -1; dx <= 7; dx++) {
        const x = col + dx;
        const y = row + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const inner = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
        const dark = inner && (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
        setModule(modules, isFunction, x, y, dark);
      }
    }
  };
  finder(0, 0);
  finder(size - 7, 0);
  finder(0, size - 7);

  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    setModule(modules, isFunction, i, 6, dark);
    setModule(modules, isFunction, 6, i, dark);
  }

  if (version >= 2) {
    const center = size - 7;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const dark = Math.max(Math.abs(dx), Math.abs(dy)) !== 1;
        setModule(modules, isFunction, center + dx, center + dy, dark);
      }
    }
  }

  for (let i = 0; i <= 8; i++) {
    if (!isFunction[8][i]) setModule(modules, isFunction, i, 8, false);
    if (!isFunction[i][8]) setModule(modules, isFunction, 8, i, false);
  }
  for (let i = 0; i < 8; i++) {
    if (!isFunction[8][size - 1 - i]) setModule(modules, isFunction, size - 1 - i, 8, false);
    if (!isFunction[size - 1 - i][8]) setModule(modules, isFunction, 8, size - 1 - i, false);
  }
  setModule(modules, isFunction, 8, size - 8, true);

  return { size, modules, isFunction };
}

function placeData(modules: boolean[][], isFunction: boolean[][], codewords: number[], size: number) {
  const totalBits = codewords.length * 8;
  let bitIndex = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        const upward = ((right + 1) & 2) === 0;
        const row = upward ? size - 1 - vert : vert;
        if (isFunction[row][col]) continue;
        if (bitIndex < totalBits) {
          const word = codewords[bitIndex >>> 3];
          const bit = (word >>> (7 - (bitIndex & 7))) & 1;
          modules[row][col] = bit === 1;
          bitIndex++;
        }
      }
    }
  }
}

function maskBit(mask: number, col: number, row: number): boolean {
  switch (mask) {
    case 0: return (col + row) % 2 === 0;
    case 1: return row % 2 === 0;
    case 2: return col % 3 === 0;
    case 3: return (col + row) % 3 === 0;
    case 4: return (Math.floor(col / 3) + Math.floor(row / 2)) % 2 === 0;
    case 5: return ((col * row) % 2) + ((col * row) % 3) === 0;
    case 6: return (((col * row) % 2) + ((col * row) % 3)) % 2 === 0;
    default: return (((col + row) % 2) + ((col * row) % 3)) % 2 === 0;
  }
}

function formatBits(mask: number): number {
  const data = (1 << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ (((rem >>> 9) & 1) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

function drawFormat(modules: boolean[][], isFunction: boolean[][], size: number, mask: number) {
  const bits = formatBits(mask);
  const bit = (index: number) => ((bits >>> index) & 1) === 1;
  for (let i = 0; i <= 5; i++) setModule(modules, isFunction, 8, i, bit(i));
  setModule(modules, isFunction, 8, 7, bit(6));
  setModule(modules, isFunction, 8, 8, bit(7));
  setModule(modules, isFunction, 7, 8, bit(8));
  for (let i = 9; i < 15; i++) setModule(modules, isFunction, 14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) setModule(modules, isFunction, size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) setModule(modules, isFunction, 8, size - 15 + i, bit(i));
  setModule(modules, isFunction, 8, size - 8, true);
}

function penalty(modules: boolean[][], size: number): number {
  let score = 0;

  for (let row = 0; row < size; row++) {
    let run = 1;
    for (let col = 1; col <= size; col++) {
      if (col < size && modules[row][col] === modules[row][col - 1]) {
        run++;
        continue;
      }
      if (run >= 5) score += 3 + (run - 5);
      run = 1;
    }
  }
  for (let col = 0; col < size; col++) {
    let run = 1;
    for (let row = 1; row <= size; row++) {
      if (row < size && modules[row][col] === modules[row - 1][col]) {
        run++;
        continue;
      }
      if (run >= 5) score += 3 + (run - 5);
      run = 1;
    }
  }

  for (let row = 0; row < size - 1; row++) {
    for (let col = 0; col < size - 1; col++) {
      const value = modules[row][col];
      if (value === modules[row][col + 1] && value === modules[row + 1][col] && value === modules[row + 1][col + 1]) score += 3;
    }
  }

  const patternA = [true, false, true, true, true, false, true, false, false, false, false];
  const patternB = [false, false, false, false, true, false, true, true, true, false, true];
  const matches = (read: (index: number) => boolean, start: number, pattern: boolean[]) => {
    for (let i = 0; i < pattern.length; i++) if (read(start + i) !== pattern[i]) return false;
    return true;
  };
  for (let row = 0; row < size; row++) {
    for (let col = 0; col + 11 <= size; col++) {
      if (matches((i) => modules[row][i], col, patternA)) score += 40;
      if (matches((i) => modules[row][i], col, patternB)) score += 40;
    }
  }
  for (let col = 0; col < size; col++) {
    for (let row = 0; row + 11 <= size; row++) {
      if (matches((i) => modules[i][col], row, patternA)) score += 40;
      if (matches((i) => modules[i][col], row, patternB)) score += 40;
    }
  }

  let dark = 0;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) if (modules[row][col]) dark++;
  }
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

export function qrMatrix(text: string): boolean[][] {
  const bytes: number[] = [];
  for (const byte of new TextEncoder().encode(text)) bytes.push(byte);

  let version = 0;
  for (let candidate = 1; candidate <= 5; candidate++) {
    if (bytes.length <= DATA_CODEWORDS[candidate] - 2) {
      version = candidate;
      break;
    }
  }
  if (version === 0) throw new Error("QR payload is too long");

  const base = buildBase(version);
  const dataWords = buildCodewords(bytes, version);
  const codewords = dataWords.concat(rsEcc(dataWords, ECC_PER_BLOCK[version]));
  placeData(base.modules, base.isFunction, codewords, base.size);

  let best: boolean[][] | null = null;
  let bestScore = Number.MAX_SAFE_INTEGER;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.modules.map((row) => row.slice());
    const candidateFunction = base.isFunction.map((row) => row.slice());
    for (let row = 0; row < base.size; row++) {
      for (let col = 0; col < base.size; col++) {
        if (!candidateFunction[row][col] && maskBit(mask, col, row)) candidate[row][col] = !candidate[row][col];
      }
    }
    drawFormat(candidate, candidateFunction, base.size, mask);
    const score = penalty(candidate, base.size);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best as boolean[][];
}
