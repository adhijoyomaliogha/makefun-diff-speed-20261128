import { closeSync, fstatSync, openSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { wasmBytes } from './wasm.js';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const inPath = join(INPUT_DIR, 'cases.json');
const outPath = join(OUTPUT_DIR, 'answers.json');

const inst = new WebAssembly.Instance(new WebAssembly.Module(wasmBytes));
const { memory, get_in_ptr, process_cases_json, get_out_ptr, get_out_len } = inst.exports as {
  memory: WebAssembly.Memory;
  get_in_ptr: (len: number) => number;
  process_cases_json: (len: number) => number;
  get_out_ptr: () => number;
  get_out_len: () => number;
};

const fd = openSync(inPath, 'r');
const size = fstatSync(fd).size;
const inPtr = get_in_ptr(size);
const memView = new Uint8Array(memory.buffer);
let totalRead = 0;
while (totalRead < size) {
  const n = readSync(fd, memView, inPtr + totalRead, size - totalRead, totalRead);
  if (n === 0) break;
  totalRead += n;
}
closeSync(fd);

const rc = process_cases_json(totalRead);
if (rc === 0) {
  writeFileSync(outPath, new Uint8Array(memory.buffer, get_out_ptr(), get_out_len()));
} else {
  const { run } = (await import(new URL('./solve.js', import.meta.url).href)) as { run: (input: unknown) => unknown };
  const cases = JSON.parse(Buffer.from(memory.buffer, inPtr, totalRead).toString('utf8')) as { id: string; input: unknown }[];
  const answers: unknown[] = new Array(cases.length);
  for (let i = 0; i < cases.length; i++) answers[i] = run(cases[i]!.input);
  writeFileSync(outPath, JSON.stringify(answers));
}
