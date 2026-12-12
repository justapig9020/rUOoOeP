import { examples } from './examples.js';
import { getLanguage, messages } from './i18n.js';

const $ = (id) => document.getElementById(id);
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const hex = (value, width = 2) => value.toString(16).toUpperCase().padStart(width, '0');
const pad = (value) => String(value).padStart(3, '0');
const language = getLanguage(document.documentElement.lang);
const copy = messages[language];
const stateLabels = copy.states;
let WebMachine;
let machine;
let source = examples.independent.source;
let history = [];
let cursor = 0;
let timer = null;
let playing = false;
let editing = false;
let failure = false;

function showError(message) { $('error').textContent = message; $('error').hidden = false; }
function clearError() { $('error').hidden = true; $('error').textContent = ''; }
function stop() { playing = false; clearTimeout(timer); timer = null; updateControls(); }
function current() { return history[cursor]; }
function updateControls() {
  const ready = Boolean(machine) && !editing;
  const canAdvance = ready && (cursor < history.length - 1 || (!current().done && !failure));
  $('play').disabled = !canAdvance;
  $('play').innerHTML = `<span aria-hidden="true">${playing ? 'Ⅱ' : '▶'}</span> ${playing ? copy.pause : copy.run}`;
  $('step').disabled = !canAdvance || playing;
  $('back').disabled = !ready || cursor === 0 || playing;
  $('reset').disabled = !machine || editing;
  $('edit').disabled = !machine || editing;
  $('export').disabled = !machine;
  $('unit-count').disabled = !machine || editing;
  $('example').disabled = !WebMachine || editing;
  $('history').disabled = !ready || history.length < 2;
  if (machine) {
    $('run-status').textContent = failure && cursor === history.length - 1 ? copy.status.error : current().done ? copy.status.complete : playing ? copy.status.running : cursor < history.length - 1 ? copy.status.replay : cursor ? copy.status.paused : copy.status.ready;
  }
}

function loadProgram(nextSource) {
  stop();
  try {
    // Construct first so invalid input cannot destroy the current simulation.
    const nextMachine = new WebMachine(nextSource, Number($('unit-count').value));
    const initial = JSON.parse(nextMachine.snapshot());
    if (machine) machine.free();
    machine = nextMachine;
    source = nextSource;
    history = [initial]; cursor = 0; failure = false;
    clearError();
    render();
    return true;
  } catch (error) {
    showError(copy.loadError(String(error)));
    updateControls();
    return false;
  }
}

function advance() {
  if (cursor < history.length - 1) { cursor += 1; render(); return true; }
  if (!machine || current().done || failure) return false;
  try {
    machine.step();
    history.push(JSON.parse(machine.snapshot()));
    cursor = history.length - 1;
    render();
    if (current().done) { stop(); return false; }
    return true;
  } catch (error) {
    failure = true;
    stop();
    showError(copy.runtimeError(String(error)));
    return false;
  }
}

function tick() {
  if (!playing) return;
  if (!advance()) { stop(); return; }
  timer = setTimeout(tick, Number($('speed').value));
}
function togglePlayback() {
  if (playing) { stop(); return; }
  if ($('play').disabled) return;
  playing = true; updateControls(); tick();
}

function render() {
  const snapshot = current();
  const previous = history[Math.max(0, cursor - 1)];
  const { processor: core } = snapshot;
  const slots = core.units.flatMap((unit) => unit.slots);
  const occupied = slots.filter((slot) => slot.state !== 'empty').length;
  $('cycle').textContent = pad(snapshot.cycle);
  $('issued').innerHTML = `${Math.min(core.pc, snapshot.program.length)} <em>/ ${snapshot.program.length}</em>`;
  $('occupied').innerHTML = `${occupied} <em>/ ${slots.length}</em>`;
  $('instruction-count').textContent = copy.instructionCount(snapshot.program.length);
  $('program-list').innerHTML = snapshot.program.map((instruction, index) => {
    const [opcode, ...operands] = instruction.split(' ');
    return `<div class="instruction ${index < core.pc ? 'issued' : index === core.pc ? 'next' : ''}" ${index === core.pc ? 'aria-current="step"' : ''}><span class="line-number">${String(index + 1).padStart(2, '0')}</span><code><span class="opcode">${escape(opcode.padEnd(4))}</span> ${escape(operands.join(' ').replace(/r(\d+)/g, 'R$1'))}</code></div>`;
  }).join('');
  const nextInstruction = $('program-list').querySelector('.next');
  if (nextInstruction && !editing) {
    const listBounds = $('program-list').getBoundingClientRect();
    const rowBounds = nextInstruction.getBoundingClientRect();
    if (rowBounds.bottom > listBounds.bottom) $('program-list').scrollTop += rowBounds.bottom - listBounds.bottom + 8;
    if (rowBounds.top < listBounds.top) $('program-list').scrollTop -= listBounds.top - rowBounds.top;
  }
  $('units').innerHTML = core.units.map((unit, index) => {
    const isMemory = unit.kind === 'mem_access';
    return `<article class="unit ${isMemory ? 'memory-unit' : ''} ${unit.busy ? 'busy' : ''}"><div class="unit-head"><h4>${isMemory ? 'LOAD / STORE' : `ALU ${index + 1}`} <span class="small-label">${escape(unit.name)}</span></h4><span class="unit-state">${unit.busy ? copy.busy : copy.idle}</span></div><div class="slot-list">${unit.slots.map((slot, i) => `<div class="slot ${slot.state}" title="${escape(`${slot.tag} · ${stateLabels[slot.state]} · ${slot.instruction} ${slot.operands.join(', ')}`)}"><span class="slot-index">${isMemory ? (i < 4 ? `L${i}` : `S${i - 4}`) : String(i).padStart(2, '0')}</span><span class="slot-content">${slot.state === 'empty' ? '—' : `${escape(slot.instruction)} ${slot.operands.map(escape).join(', ')}`}</span><span class="slot-state">${slot.state === 'empty' ? '' : stateLabels[slot.state]}</span></div>`).join('')}</div></article>`;
  }).join('');
  $('registers').innerHTML = core.registers.map((register, index) => {
    const before = previous.processor.registers[index];
    const changed = before.value !== register.value || before.tag !== register.tag;
    const value = register.tag || register.value;
    return `<div class="register ${register.tag ? 'pending' : ''} ${changed && !register.tag ? 'changed' : ''}" title="${escape(`${register.name}: ${value}`)}"><span class="register-name">${register.name}</span><span class="register-value">${escape(value)}</span></div>`;
  }).join('');
  $('bus-value').textContent = core.bus || copy.waitingForResult;
  $('bus').classList.toggle('active', Boolean(core.bus));
  $('memory-activity').textContent = snapshot.memory_activity ? `DRAM · ${snapshot.memory_activity}` : core.memory_queue.length ? copy.memoryQueue(core.memory_queue.length) : copy.memoryIdle;
  $('flow-issue').classList.toggle('on', snapshot.cycle > 0 && core.pc !== previous.processor.pc && previous.processor.pc < snapshot.program.length);
  $('flow-wait').classList.toggle('on', slots.some((slot) => ['waiting', 'reserved', 'ready'].includes(slot.state)));
  $('flow-exec').classList.toggle('on', slots.some((slot) => slot.state === 'executing'));
  $('flow-write').classList.toggle('on', Boolean(core.bus));
  $('history').max = history.length - 1; $('history').value = cursor;
  $('history-current').textContent = pad(snapshot.cycle); $('history-max').textContent = pad(history.length - 1);
  $('history-mode').textContent = cursor < history.length - 1 ? copy.replay : copy.live;
  renderMemory(); renderEvents(); updateControls();
}

function renderMemory() {
  if (!machine) return;
  const snapshot = current();
  const previous = history[Math.max(0, cursor - 1)];
  const start = Number($('memory-page').value);
  $('memory').innerHTML = Array.from({ length: 8 }, (_, row) => {
    const address = start + row * 8;
    return `<tr><th scope="row">0x${hex(address)}</th>${Array.from({ length: 8 }, (_, col) => {
      const index = address + col; const value = snapshot.memory[index];
      return `<td class="${value ? 'nonzero' : ''} ${value !== previous.memory[index] ? 'changed' : ''}" title="${escape(copy.byteTitle(index, value))}">${hex(value)}</td>`;
    }).join('')}</tr>`;
  }).join('');
}

function renderEvents() {
  if (!cursor) { $('events').innerHTML = `<li class="empty-message">${escape(copy.emptyEvents)}</li>`; return; }
  $('events').innerHTML = history.slice(Math.max(1, cursor - 4), cursor + 1).map((snapshot) => {
    const previous = history[snapshot.cycle - 1];
    const core = snapshot.processor;
    const changed = core.registers.filter((reg, i) => reg.value !== null && reg.value !== previous.processor.registers[i].value);
    const title = snapshot.done ? copy.allComplete : previous.processor.pc < snapshot.program.length ? core.pc > previous.processor.pc ? copy.issued(snapshot.program[previous.processor.pc].toUpperCase()) : copy.stalled : copy.draining;
    const details = changed.length ? changed.map((reg) => `${reg.name} = ${reg.value}`).join(' · ') : core.bus || copy.processing;
    return `<li><span class="event-cycle">C${pad(snapshot.cycle)}</span><div>${escape(title)}<p class="event-detail">${escape(details)}</p></div></li>`;
  }).reverse().join('');
}

function setEditing(value) {
  stop(); editing = value;
  $('editor-panel').hidden = !value; $('program-list').hidden = value;
  if (value) { $('editor').value = source; $('editor').focus(); }
  updateControls();
}

$('play').addEventListener('click', togglePlayback);
$('step').addEventListener('click', advance);
$('back').addEventListener('click', () => { stop(); cursor = Math.max(0, cursor - 1); render(); });
$('reset').addEventListener('click', () => loadProgram(source));
$('history').addEventListener('input', () => { stop(); cursor = Number($('history').value); render(); });
$('speed').addEventListener('change', () => { if (playing) { clearTimeout(timer); timer = setTimeout(tick, Number($('speed').value)); } });
$('unit-count').addEventListener('change', () => loadProgram(source));
$('memory-page').addEventListener('change', renderMemory);
$('example').addEventListener('change', () => {
  const example = examples[$('example').value];
  if (example && loadProgram(example.source)) $('example-description').textContent = example.description[language];
});
$('edit').addEventListener('click', () => setEditing(true));
$('cancel-edit').addEventListener('click', () => { clearError(); setEditing(false); });
$('apply').addEventListener('click', () => {
  if (!loadProgram($('editor').value)) return;
  $('example').value = 'custom'; $('example-description').textContent = copy.customDescription;
  setEditing(false);
});
$('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(current(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = `ruoooep-cycle-${current().cycle}.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.addEventListener('keydown', (event) => {
  if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(event.target.tagName) || event.target.isContentEditable || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === 'Space') { event.preventDefault(); togglePlayback(); }
  if (event.key.toLowerCase() === 'n' && !$('step').disabled) { event.preventDefault(); advance(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
$('example-description').textContent = examples.independent.description[language];
updateControls();

try {
  const wasm = await import('./pkg/advanced_pipeline.js');
  await wasm.default();
  WebMachine = wasm.WebMachine;
  if (loadProgram(source)) $('engine-status').textContent = copy.engineReady;
} catch (error) {
  $('engine-status').textContent = copy.engineFailed;
  $('engine-status').style.color = 'var(--accent)';
  showError(copy.engineError(String(error)));
}
