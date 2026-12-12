import { examples } from './examples.js';

const $ = (id) => document.getElementById(id);
const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const hex = (value, width = 2) => value.toString(16).toUpperCase().padStart(width, '0');
const pad = (value) => String(value).padStart(3, '0');
const stateLabels = { empty: '空閒', reserved: '位址', waiting: '等待', ready: '就緒', executing: '執行' };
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
  $('play').innerHTML = playing ? '<span aria-hidden="true">Ⅱ</span> 暫停' : '<span aria-hidden="true">▶</span> 執行';
  $('step').disabled = !canAdvance || playing;
  $('back').disabled = !ready || cursor === 0 || playing;
  $('reset').disabled = !machine || editing;
  $('edit').disabled = !machine || editing;
  $('export').disabled = !machine;
  $('unit-count').disabled = !machine || editing;
  $('example').disabled = !WebMachine || editing;
  $('history').disabled = !ready || history.length < 2;
  if (machine) {
    $('run-status').textContent = failure && cursor === history.length - 1 ? '執行錯誤' : current().done ? '執行完成' : playing ? '執行中' : cursor < history.length - 1 ? '回看中' : cursor ? '已暫停' : '準備就緒';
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
    showError(`程式無法載入：${String(error)}`);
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
    showError(`模擬已停止：${String(error)}。請編輯程式或重設後再試。`);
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
  $('instruction-count').textContent = `${snapshot.program.length} instructions`;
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
    return `<article class="unit ${isMemory ? 'memory-unit' : ''} ${unit.busy ? 'busy' : ''}"><div class="unit-head"><h4>${isMemory ? 'LOAD / STORE' : `ALU ${index + 1}`} <span class="small-label">${escape(unit.name)}</span></h4><span class="unit-state">${unit.busy ? '使用中' : '閒置'}</span></div><div class="slot-list">${unit.slots.map((slot, i) => `<div class="slot ${slot.state}" title="${escape(`${slot.tag} · ${stateLabels[slot.state]} · ${slot.instruction} ${slot.operands.join(', ')}`)}"><span class="slot-index">${isMemory ? (i < 4 ? `L${i}` : `S${i - 4}`) : String(i).padStart(2, '0')}</span><span class="slot-content">${slot.state === 'empty' ? '—' : `${escape(slot.instruction)} ${slot.operands.map(escape).join(', ')}`}</span><span class="slot-state">${slot.state === 'empty' ? '' : stateLabels[slot.state]}</span></div>`).join('')}</div></article>`;
  }).join('');
  $('registers').innerHTML = core.registers.map((register, index) => {
    const before = previous.processor.registers[index];
    const changed = before.value !== register.value || before.tag !== register.tag;
    const value = register.tag || register.value;
    return `<div class="register ${register.tag ? 'pending' : ''} ${changed && !register.tag ? 'changed' : ''}" title="${escape(`${register.name}: ${value}`)}"><span class="register-name">${register.name}</span><span class="register-value">${escape(value)}</span></div>`;
  }).join('');
  $('bus-value').textContent = core.bus || '等待執行結果';
  $('bus').classList.toggle('active', Boolean(core.bus));
  $('memory-activity').textContent = snapshot.memory_activity ? `DRAM · ${snapshot.memory_activity}` : core.memory_queue.length ? `記憶體佇列 · ${core.memory_queue.length} 個請求等待中` : '記憶體匯流排閒置';
  $('flow-issue').classList.toggle('on', snapshot.cycle > 0 && core.pc !== previous.processor.pc && previous.processor.pc < snapshot.program.length);
  $('flow-wait').classList.toggle('on', slots.some((slot) => ['waiting', 'reserved', 'ready'].includes(slot.state)));
  $('flow-exec').classList.toggle('on', slots.some((slot) => slot.state === 'executing'));
  $('flow-write').classList.toggle('on', Boolean(core.bus));
  $('history').max = history.length - 1; $('history').value = cursor;
  $('history-current').textContent = pad(snapshot.cycle); $('history-max').textContent = pad(history.length - 1);
  $('history-mode').textContent = cursor < history.length - 1 ? '回看' : '即時';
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
      return `<td class="${value ? 'nonzero' : ''} ${value !== previous.memory[index] ? 'changed' : ''}" title="位址 ${index} · 十進位 ${value}">${hex(value)}</td>`;
    }).join('')}</tr>`;
  }).join('');
}

function renderEvents() {
  if (!cursor) { $('events').innerHTML = '<li class="empty-message">從「單步」開始，觀察一條指令如何進入保留站。<br>等待資料時，其他指令還能繼續執行嗎？</li>'; return; }
  $('events').innerHTML = history.slice(Math.max(1, cursor - 4), cursor + 1).map((snapshot) => {
    const previous = history[snapshot.cycle - 1];
    const core = snapshot.processor;
    const changed = core.registers.filter((reg, i) => reg.value !== null && reg.value !== previous.processor.registers[i].value);
    let title = snapshot.done ? '所有指令已完成，管線已清空' : previous.processor.pc < snapshot.program.length ? core.pc > previous.processor.pc ? `發射 ${snapshot.program[previous.processor.pc].toUpperCase()}` : '保留站忙碌，暫停發射' : '繼續執行，等待管線清空';
    const details = changed.length ? changed.map((reg) => `${reg.name} = ${reg.value}`).join(' · ') : core.bus || '處理相依與執行中的指令';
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
  if (example && loadProgram(example.source)) $('example-description').textContent = example.description;
});
$('edit').addEventListener('click', () => setEditing(true));
$('cancel-edit').addEventListener('click', () => { clearError(); setEditing(false); });
$('apply').addEventListener('click', () => {
  if (!loadProgram($('editor').value)) return;
  $('example').value = 'custom'; $('example-description').textContent = '自訂程式 · 觀察資料相依、保留站與執行結果。變更運算單元數量會重設模擬。';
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
$('example-description').textContent = examples.independent.description;
updateControls();

try {
  const wasm = await import('./pkg/advanced_pipeline.js');
  await wasm.default();
  WebMachine = wasm.WebMachine;
  if (loadProgram(source)) $('engine-status').textContent = '運算核心已就緒';
} catch (error) {
  $('engine-status').textContent = '核心載入失敗';
  $('engine-status').style.color = 'var(--accent)';
  showError(`無法載入 WebAssembly。請確認網站已完整建置，並透過 HTTP 伺服器開啟。${String(error)}`);
}
