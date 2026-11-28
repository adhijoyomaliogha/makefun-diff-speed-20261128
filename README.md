# makefun-diff-speed-20261128

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/adhijoyomaliogha/makefun-diff-speed-20261128/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/adhijoyomaliogha/makefun-diff-speed-20261128/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

Exact drop-in replacement for `makefun-diff` 1.0.0 built for [make.fun](https://make.fun/bounty/diff-speed-01-run-20261126).

## Approach

- Zero-allocation Myers search using flat typed trace buffers (`Uint16Array` / `Int32Array`) and sentinel-terminated integer line IDs.
- Exact $O(N)$ Patience LIS + small-gap Myers upper bound paired with admissible unique-line suffix lower-bound pruning to shrink the diagonal search space while preserving exact `makefun-diff` tie-breaks.
- Direct prefix/suffix line slicing without intermediate `\n` string allocations.

## Run

```bash
node main.ts
```
