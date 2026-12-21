'use strict';

const cellHelp = `按同一份原液中的活细胞计数分组。填写已折算至原液的活细胞浓度，例如 1.99E+06。仪器已计入的稀释倍数和活率无需重复相乘。可用体积填当前实际剩余量。

每组填孔数、每孔需要的活细胞数和每孔实际分装的细胞悬液体积。新增组沿用上一组的用量，可逐项修改。

各组活细胞需求 = 每孔活细胞数 × 孔数 ×（1 + 预留比例）。
取原液量（µL）= 活细胞需求 ÷ 活细胞浓度 × 1000。
补培养基量 = 含预留的分装总体积 − 取原液量。

各组按表中用量分别配制。预留同时增加原液和培养基，每孔加液量保持原值。合计按未舍入数值计算，体积通常显示到 0.001 µL。Ctrl + Enter 计算。`;

const cellGroups = $('cellGroups');
const stockInputs = {
  concentration: $('cellConcentration'),
  available: $('cellAvailable'),
  extra: $('cellExtra')
};
const groupFields = {name: '组名', wells: '孔数', count: '每孔活细胞数', volume: '每孔加液量'};
let cellRevision = 0;

function invalidateCells() {
  cellRevision++;
  showNotice('stockError', null);
  showNotice('cellError', null);
  $('cellSummary').textContent = '';
  $('cellOutput').hidden = true;
  $('cellEmpty').hidden = false;
  $('cellEmpty').textContent = '填写活细胞浓度和每组用量后计算。';
}

function refreshCellGroups() {
  const rows = [...cellGroups.children];
  rows.forEach((row, index) => {
    const prefix = '第 ' + (index + 1) + ' 组';
    row.querySelector('input').placeholder = prefix;
    for (const input of row.querySelectorAll('input')) {
      input.setAttribute('aria-label', prefix + groupFields[input.dataset.field]);
    }
    const remove = row.querySelector('button');
    remove.disabled = rows.length === 1;
    remove.setAttribute('aria-label', '删除' + prefix);
  });
  $('cellGroupCount').textContent = '共 ' + rows.length + ' 组';
  invalidateCells();
}

function addCellGroup() {
  const previous = cellGroups.lastElementChild;
  const row = document.createElement('div');
  row.className = 'cell-grid';
  for (const key of Object.keys(groupFields)) {
    const input = document.createElement('input');
    input.dataset.field = key;
    input.autocomplete = 'off';
    if (key !== 'name') {
      input.className = 'numeric-input';
      if (key !== 'count') input.inputMode = key === 'wells' ? 'numeric' : 'decimal';
      if (previous) input.value = previous.querySelector('[data-field=' + key + ']').value;
    }
    row.append(input);
  }
  const remove = document.createElement('button');
  remove.className = 'remove';
  remove.textContent = '×';
  remove.addEventListener('click', () => {
    row.remove();
    refreshCellGroups();
  });
  row.append(remove);
  cellGroups.append(row);
  refreshCellGroups();
  if (previous) row.firstElementChild.focus();
}

function showCellResult(result) {
  $('cellEmpty').hidden = true;
  $('cellOutput').hidden = false;
  $('cellSummary').textContent = result.wells + ' 孔 · 需 ' + result.cells + ' 个活细胞';
  $('cellStock').textContent = result.stock + ' µL';
  $('cellMedium').textContent = result.medium + ' µL';
  $('cellVolume').textContent = result.volume + ' µL';
  const balance = $('cellBalance');
  balance.hidden = !result.balance;
  balance.className = result.shortage ? 'material-dilution-warning' : '';
  balance.textContent = result.balance + (result.shortage ? '，当前原液不足以配齐所有组。' : '');
  $('cellRows').replaceChildren(...result.rows.map(values => {
    const row = document.createElement('tr');
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    return row;
  }));
  $('cellNote').textContent = result.extra === '0' ? '按各组用量分别配制。' :
    '各组及合计已含 ' + result.extra + '% 预留，按各组用量分别配制。';
  if (!$('cellsPanel').hidden) $('cellOutput').scrollIntoView({block: 'nearest'});
}

async function calculateCells() {
  if ($('cellCalculate').disabled) return;
  invalidateCells();
  const revision = cellRevision;
  const data = {groups: []};
  for (const [key, input] of Object.entries(stockInputs)) data[key] = input.value.trim();
  for (const row of cellGroups.children) {
    const group = {};
    for (const input of row.querySelectorAll('input')) group[input.dataset.field] = input.value;
    data.groups.push(group);
  }
  $('cellCalculate').disabled = true;
  try {
    const result = await call('cells_calculate', data);
    if (revision === cellRevision) showCellResult(result);
  } catch (error) {
    if (revision !== cellRevision) return;
    const [key, index] = error.inputPath || [];
    const field = stockInputs[key] || cellGroups.children[index - 1]?.querySelector('[data-field=' + key + ']');
    const id = stockInputs[key] ? 'stockError' : 'cellError';
    const banner = $(id);
    const anchor = stockInputs[key] ? $('stockFields') : $('cellCalculate').parentElement;
    showNotice(id, error.message, anchor, field);
    $('cellEmpty').textContent = '请核对输入后重新计算。';
    if (!$('cellsPanel').hidden) {
      field?.focus();
      banner.scrollIntoView({block: 'nearest'});
    }
  } finally {
    $('cellCalculate').disabled = false;
  }
}

$('cellsPanel').addEventListener('input', invalidateCells);
$('cellAdd').addEventListener('click', addCellGroup);
$('cellCalculate').addEventListener('click', calculateCells);
document.addEventListener('keydown', event => {
  if (document.body.dataset.module === 'cells' && !$('modal').open && event.ctrlKey && event.key === 'Enter') {
    event.preventDefault();
    calculateCells();
  }
});
addCellGroup();
