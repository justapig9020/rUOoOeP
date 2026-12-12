import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initSync, WebMachine } from '../../dist/pkg/advanced_pipeline.js';
import { examples } from '../examples.js';

initSync({ module: await readFile(new URL('../../dist/pkg/advanced_pipeline_bg.wasm', import.meta.url)) });

function run(source, units = 2) {
  const machine = new WebMachine(source, units);
  try {
    const snapshots = [JSON.parse(machine.snapshot())];
    for (let cycle = 0; cycle < 1000; cycle += 1) {
      if (snapshots.at(-1).done) return snapshots;
      machine.step(); snapshots.push(JSON.parse(machine.snapshot()));
    }
    assert.fail('Program did not complete within 1000 cycles');
  } finally { machine.free(); }
}

for (const [key, example] of Object.entries(examples)) {
  for (const units of [1, 2, 4]) {
    test(`${key} produces correct results with ${units} ALUs through WebAssembly`, () => {
      const snapshots = run(example.source, units);
      const result = snapshots.at(-1);
      assert.ok(result.done);
      for (const [index, value] of Object.entries(example.expected.registers)) {
        assert.equal(result.processor.registers[index].value, value, `R${index}`);
      }
      const memory = new DataView(Uint8Array.from(result.memory).buffer);
      for (const [address, value] of Object.entries(example.expected.memory)) {
        assert.equal(memory.getUint32(Number(address), false), value, `memory ${address}`);
      }
      assert.ok(result.processor.units.every((unit) => !unit.busy));
      assert.equal(result.processor.bus, null);
    });
  }
}

test('independent arithmetic completes while an earlier instruction waits', () => {
  const snapshots = run(examples.independent.source);
  assert.ok(snapshots.some(({ processor }) => processor.registers[3].value === 7 && processor.registers[2].tag));
});

test('invalid editor input is rejected without trapping WebAssembly', () => {
  for (const source of ['', 'lw R1', 'nop R1', 'addi R1, R0, #-1', 'add R1, R99, R0', 'mul R1, R0, R0']) {
    assert.throws(() => new WebMachine(source, 2), undefined, source);
  }
  assert.equal(run('addi R1, R0, #9').at(-1).processor.registers[1].value, 9);
});

test('out-of-bounds memory access is recoverable by replacing the machine', () => {
  const machine = new WebMachine('lw R1, R0, #255', 2);
  try { assert.throws(() => { for (let i = 0; i < 100; i += 1) machine.step(); }, /exceeds/); }
  finally { machine.free(); }
  assert.equal(run('nop').at(-1).done, true);
});

test('snapshot history is deterministic and can be retained for replay', () => {
  assert.deepEqual(run(examples.independent.source), run(examples.independent.source));
});
