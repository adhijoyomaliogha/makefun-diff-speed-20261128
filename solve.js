const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;

/**
 * Computes a fast upper bound on edit distance via Patience LIS on unique shared lines + exact small-gap Myers.
 */
function computePatienceUB(A, B, midLenA, midLenB, nextId) {
  const cntA = new Int32Array(nextId);
  for (let i = 0; i < midLenA; i++) cntA[A[i]]++;
  const cntB = new Int32Array(nextId);
  const posB = new Int32Array(nextId);
  for (let j = 0; j < midLenB; j++) {
    const id = B[j];
    if (id > 0) {
      cntB[id]++;
      posB[id] = j;
    }
  }

  const tailVal = new Int32Array(midLenA + 1);
  const tailIdxA = new Int32Array(midLenA + 1);
  const parentA = new Int32Array(midLenA);
  let tailLen = 0;

  for (let i = 0; i < midLenA; i++) {
    const id = A[i];
    if (cntA[id] === 1 && cntB[id] === 1) {
      const bIdx = posB[id];
      if (tailLen === 0 || bIdx > tailVal[tailLen - 1]) {
        parentA[i] = tailLen > 0 ? tailIdxA[tailLen - 1] : -1;
        tailVal[tailLen] = bIdx;
        tailIdxA[tailLen] = i;
        tailLen++;
      } else {
        let lo = 0;
        let hi = tailLen - 1;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if (tailVal[mid] < bIdx) lo = mid + 1;
          else hi = mid;
        }
        parentA[i] = lo > 0 ? tailIdxA[lo - 1] : -1;
        tailVal[lo] = bIdx;
        tailIdxA[lo] = i;
      }
    }
  }

  const anchorsA = new Int32Array(tailLen + 1);
  const anchorsB = new Int32Array(tailLen + 1);
  let cur = tailLen > 0 ? tailIdxA[tailLen - 1] : -1;
  for (let k = tailLen - 1; k >= 0; k--) {
    anchorsA[k] = cur;
    anchorsB[k] = posB[A[cur]];
    cur = parentA[cur];
  }
  anchorsA[tailLen] = midLenA;
  anchorsB[tailLen] = midLenB;

  let ub = 0;
  let prevA = 0;
  let prevB = 0;
  const gv = new Int32Array(516);

  for (let k = 0; k <= tailLen; k++) {
    const endA = anchorsA[k];
    const endB = anchorsB[k];
    let pA = prevA;
    let pB = prevB;
    while (pA < endA && pB < endB && A[pA] === B[pB]) {
      pA++;
      pB++;
    }
    let sA = endA;
    let sB = endB;
    while (sA > pA && sB > pB && A[sA - 1] === B[sB - 1]) {
      sA--;
      sB--;
    }
    const gA = sA - pA;
    const gB = sB - pB;
    if (gA === 0) {
      ub += gB;
    } else if (gB === 0) {
      ub += gA;
    } else if (gA + gB <= 250) {
      const maxG = gA + gB;
      const off = maxG + 1;
      let x = -1;
      let y = -1;
      while (x + 1 < gA && y + 1 < gB && A[pA + x + 1] === B[pB + y + 1]) {
        x++;
        y++;
      }
      gv[off] = x;
      if (x + 1 < gA || y + 1 < gB) {
        let gd = maxG;
        gloop: for (let d = 1; d <= maxG; d++) {
          for (let dk = -d; dk <= d; dk += 2) {
            const rx = dk > -d ? gv[off + dk - 1] : -2;
            const ax = dk < d ? gv[off + dk + 1] : -2;
            const canR = rx !== -2 && rx + 1 < gA;
            const canA = ax !== -2 && ax - dk < gB;
            if (!canR && !canA) {
              gv[off + dk] = -2;
              continue;
            }
            let gx = (canR ? rx + 1 : -2) >= (canA ? ax : -2) ? rx + 1 : ax;
            let gy = gx - dk;
            while (gx + 1 < gA && gy + 1 < gB && A[pA + gx + 1] === B[pB + gy + 1]) {
              gx++;
              gy++;
            }
            if (gx + 1 >= gA && gy + 1 >= gB) {
              gd = d;
              break gloop;
            }
            gv[off + dk] = gx;
          }
        }
        ub += gd;
      }
    } else {
      ub += gA + gB;
    }
    prevA = endA + 1;
    prevB = endB + 1;
  }
  return ub;
}

/** Exact Myers search with admissible lower-bound pruning and flat typed trace buffer. */
function myersSearch(A, B, remUniqA, remUniqB, midLenA, midLenB, x0, UB, useU16, prefix, changes) {
  const kTarget = midLenA - midLenB;
  const endA = midLenA - 1;

  let cap = Math.min(4_000_000, Math.max(65536, UB * 600));
  let trace = useU16 ? new Uint16Array(cap) : new Int32Array(cap);
  const rowBase = new Int32Array(UB + 2);
  const rowLo = new Int32Array(UB + 2);
  const rowHi = new Int32Array(UB + 2);

  let prevV = new Int32Array(UB + 4).fill(-2);
  let currV = new Int32Array(UB + 4).fill(-2);
  prevV[1] = x0;

  trace[0] = x0 + 2;
  rowBase[0] = 0;
  rowLo[0] = 0;
  rowHi[0] = 0;
  let traceLen = 1;

  let prevLoJ = 0;
  let prevHiJ = 0;
  let finalD = -1;
  let finalJ = -1;
  let finalX = -1;

  outer: for (let d = 1; d <= UB; d++) {
    const remEdits = UB - d;
    const minJBound = Math.ceil((kTarget - remEdits + d) / 2);
    const maxJBound = Math.floor((kTarget + remEdits + d) / 2);

    const loJ = Math.max(prevLoJ, minJBound, 0);
    const hiJ = Math.min(prevHiJ + 1, maxJBound, d);
    const span = hiJ - loJ + 1;
    if (span <= 0) break;

    if (traceLen + span > cap) {
      let newCap = cap * 2;
      while (newCap < traceLen + span) newCap *= 2;
      const nextTrace = useU16 ? new Uint16Array(newCap) : new Int32Array(newCap);
      nextTrace.set(trace);
      trace = nextTrace;
      cap = newCap;
    }

    const currBase = traceLen;
    rowBase[d] = currBase;
    rowLo[d] = loJ;
    rowHi[d] = hiJ;
    traceLen += span;

    let nextLoJ = d + 1;
    let nextHiJ = -1;
    let k = 2 * loJ - d;
    const tOff = currBase - loJ;

    if (prevLoJ <= prevHiJ) {
      prevV[prevLoJ] = -2;
      prevV[prevHiJ + 2] = -2;
    }

    for (let j = loJ; j <= hiJ; j++, k += 2) {
      const remX = prevV[j];
      const addX = prevV[j + 1];

      const canRem = remX !== -2 && remX < endA;
      const canAdd = addX !== -2 && addX - k < midLenB;
      if (!canRem && !canAdd) {
        currV[j + 1] = -2;
        trace[tOff + j] = 0;
        continue;
      }

      const byDel = canRem ? remX + 1 : -2;
      const byIns = canAdd ? addX : -2;
      let x = byDel >= byIns ? byDel : byIns;
      let y = x - k;

      while (A[x + 1] === B[y + 1]) {
        x++;
        y++;
      }

      if (x === endA && k === kTarget) {
        finalD = d;
        finalJ = j;
        finalX = x;
        break outer;
      }

      const da = remUniqA[x + 1];
      const db = remUniqB[y + 1];
      const remDiag = (kTarget - k) - (da - db);
      const lb = da + db + (remDiag >= 0 ? remDiag : -remDiag);
      if (d + lb > UB) {
        currV[j + 1] = -2;
        trace[tOff + j] = 0;
        continue;
      }

      currV[j + 1] = x;
      trace[tOff + j] = x + 2;
      if (j < nextLoJ) nextLoJ = j;
      nextHiJ = j;
    }

    prevLoJ = nextLoJ;
    prevHiJ = nextHiJ;
    const tmp = prevV;
    prevV = currV;
    currV = tmp;
  }

  return reconstructChanges(trace, rowBase, rowLo, rowHi, finalD, finalJ, finalX, midLenA, midLenB, prefix, changes);
}

/** Backtracks exact forward Myers trace into merged change runs. */
function reconstructChanges(trace, rowBase, rowLo, rowHi, finalD, finalJ, finalX, midLenA, midLenB, prefix, changes) {
  const opsKind = new Uint8Array(finalD * 2 + 2);
  const opsCount = new Int32Array(finalD * 2 + 2);
  let opLen = 0;

  const pushRevOp = (kind, count) => {
    if (count <= 0) return;
    if (opLen > 0 && opsKind[opLen - 1] === kind) {
      opsCount[opLen - 1] += count;
    } else {
      opsKind[opLen] = kind;
      opsCount[opLen] = count;
      opLen++;
    }
  };

  let d = finalD;
  let j = finalJ;
  let x = finalX;
  let k = 2 * j - d;

  while (d > 0) {
    const pd = d - 1;
    const pBase = rowBase[pd];
    const pLo = rowLo[pd];
    const pHi = rowHi[pd];

    const remVal = (j - 1 >= pLo && j - 1 <= pHi) ? trace[pBase + (j - 1 - pLo)] : 0;
    const addVal = (j >= pLo && j <= pHi) ? trace[pBase + (j - pLo)] : 0;
    const remX = remVal - 2;
    const addX = addVal - 2;

    const canRem = remVal !== 0 && remX + 1 < midLenA;
    const canAdd = addVal !== 0 && addX - k < midLenB;
    const byDel = canRem ? remX + 1 : -2;
    const byIns = canAdd ? addX : -2;

    if (byDel >= byIns) {
      pushRevOp(0, x - byDel);
      pushRevOp(1, 1);
      j = j - 1;
      k = k - 1;
      x = remX;
    } else {
      pushRevOp(0, x - byIns);
      pushRevOp(2, 1);
      k = k + 1;
      x = addX;
    }
    d = pd;
  }
  pushRevOp(0, x + 1);

  let o = prefix;
  let p = prefix;
  let deleted = 0;
  let inserted = 0;
  let curChange = null;
  for (let idx = opLen - 1; idx >= 0; idx--) {
    const kind = opsKind[idx];
    const count = opsCount[idx];
    if (kind === 0) {
      o += count;
      p += count;
      curChange = null;
    } else {
      if (curChange === null) {
        curChange = { o, p, dels: 0, ins: 0 };
        changes.push(curChange);
      }
      if (kind === 1) {
        curChange.dels += count;
        o += count;
        deleted += count;
      } else {
        curChange.ins += count;
        p += count;
        inserted += count;
      }
    }
  }
  return [deleted, inserted];
}

/** makefun-diff 1.0.0 exact drop-in replacement. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }

  const oldText = input.old;
  const newText = input.new;

  const aParts = oldText.split('\n');
  const bParts = newText.split('\n');
  const aBare = aParts[aParts.length - 1] !== '';
  const bBare = bParts[bParts.length - 1] !== '';
  const n = aBare ? aParts.length : aParts.length - 1;
  const m = bBare ? bParts.length : bParts.length - 1;

  if (oldText === newText) {
    return `${FORMAT} old=${n} new=${m} hunks=0 deleted=0 inserted=0\n`;
  }

  const aNonBareEnd = aBare ? n - 1 : n;
  const bNonBareEnd = bBare ? m - 1 : m;
  const minNonBare = aNonBareEnd < bNonBareEnd ? aNonBareEnd : bNonBareEnd;
  let prefix = 0;
  while (prefix < minNonBare && aParts[prefix] === bParts[prefix]) prefix++;
  if (prefix === minNonBare && n === m && aBare === bBare && aBare && aParts[n - 1] === bParts[m - 1]) {
    prefix++;
  }

  let suffix = 0;
  const remA = n - prefix;
  const remB = m - prefix;
  const maxSuf = remA < remB ? remA : remB;
  if (maxSuf > 0 && aBare === bBare) {
    while (suffix < maxSuf && aParts[n - 1 - suffix] === bParts[m - 1 - suffix]) suffix++;
  }

  const midLenA = n - prefix - suffix;
  const midLenB = m - prefix - suffix;

  const changes = [];
  let deleted = 0;
  let inserted = 0;

  if (midLenA === 0 && midLenB === 0) {
    // identical
  } else if (midLenA === 0) {
    changes.push({ o: prefix, p: prefix, dels: 0, ins: midLenB });
    inserted = midLenB;
  } else if (midLenB === 0) {
    changes.push({ o: prefix, p: prefix, dels: midLenA, ins: 0 });
    deleted = midLenA;
  } else {
    const useU16 = midLenA <= 65533 && midLenB <= 65535;
    const A = useU16 ? new Uint16Array(midLenA + 1) : new Int32Array(midLenA + 1);
    const B = useU16 ? new Uint16Array(midLenB + 1) : new Int32Array(midLenB + 1);

    const lineMap = new Map();
    let nextId = 1;
    const aMidBare = aBare && suffix === 0 ? midLenA - 1 : -1;
    const bMidBare = bBare && suffix === 0 ? midLenB - 1 : -1;
    const aMapEnd = aMidBare >= 0 ? midLenA - 1 : midLenA;
    for (let i = 0; i < aMapEnd; i++) {
      const s = aParts[prefix + i];
      let id = lineMap.get(s);
      if (id === undefined) {
        id = nextId++;
        lineMap.set(s, id);
      }
      A[i] = id;
    }
    let bareId = 0;
    if (aMidBare >= 0) {
      bareId = nextId++;
      A[aMidBare] = bareId;
    }
    const bMapEnd = bMidBare >= 0 ? midLenB - 1 : midLenB;
    for (let j = 0; j < bMapEnd; j++) {
      const id = lineMap.get(bParts[prefix + j]);
      B[j] = id === undefined ? 0 : id;
    }
    if (bMidBare >= 0) {
      B[bMidBare] = (aMidBare >= 0 && aParts[n - 1] === bParts[m - 1]) ? bareId : 0;
    }
    A[midLenA] = nextId;
    B[midLenB] = nextId + 1;

    const inB = new Uint8Array(nextId);
    for (let j = 0; j < midLenB; j++) {
      const id = B[j];
      if (id > 0) inB[id] = 1;
    }
    const remUniqA = useU16 ? new Uint16Array(midLenA + 1) : new Int32Array(midLenA + 1);
    let ua = 0;
    for (let i = midLenA - 1; i >= 0; i--) {
      if (inB[A[i]] === 0) ua++;
      remUniqA[i] = ua;
    }
    const remUniqB = useU16 ? new Uint16Array(midLenB + 1) : new Int32Array(midLenB + 1);
    let ubCount = 0;
    for (let j = midLenB - 1; j >= 0; j--) {
      if (B[j] === 0) ubCount++;
      remUniqB[j] = ubCount;
    }

    let x0 = -1;
    let y0 = -1;
    while (A[x0 + 1] === B[y0 + 1]) {
      x0++;
      y0++;
    }

    if (x0 < midLenA - 1 || y0 < midLenB - 1) {
      const maxEdit = midLenA + midLenB;
      const UB = Math.min(maxEdit, computePatienceUB(A, B, midLenA, midLenB, nextId));
      const res = myersSearch(A, B, remUniqA, remUniqB, midLenA, midLenB, x0, UB, useU16, prefix, changes);
      deleted = res[0];
      inserted = res[1];
    }
  }

  const hunks = [];
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    if (hunks.length > 0) {
      const h = hunks[hunks.length - 1];
      const prev = h[h.length - 1];
      if (c.o - (prev.o + prev.dels) <= 2 * CONTEXT) {
        h.push(c);
        continue;
      }
    }
    hunks.push([c]);
  }

  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (let hi = 0; hi < hunks.length; hi++) {
    const h = hunks[hi];
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = first.o > CONTEXT ? first.o - CONTEXT : 0;
    const newStart = first.p - (first.o - oldStart);
    const remAfter = n - (last.o + last.dels);
    const after = remAfter < CONTEXT ? remAfter : CONTEXT;
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (let ci = 0; ci < h.length; ci++) {
      const c = h[ci];
      for (; at < c.o; at++) {
        out.push(aBare && at === n - 1 ? `=${aParts[at]}\n%\n` : `=${aParts[at]}\n`);
      }
      for (let i = 0; i < c.dels; i++) {
        const idx = c.o + i;
        out.push(aBare && idx === n - 1 ? `-${aParts[idx]}\n%\n` : `-${aParts[idx]}\n`);
      }
      for (let i = 0; i < c.ins; i++) {
        const idx = c.p + i;
        out.push(bBare && idx === m - 1 ? `+${bParts[idx]}\n%\n` : `+${bParts[idx]}\n`);
      }
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) {
      out.push(aBare && at === n - 1 ? `=${aParts[at]}\n%\n` : `=${aParts[at]}\n`);
    }
  }
  return out.join('');
}
