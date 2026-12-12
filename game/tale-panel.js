(() => {
 'use strict';

 const columns = [
  ['event', 'World event'],
  ['observation', 'Observation'],
  ['hypothesis', 'Relative hypothesis weights'],
  ['association', 'Retained associations'],
  ['eligibility', 'Eligibility result'],
  ['expression', 'Chosen expression']
 ];
 const directorColumns = [
  ['time', 'Time'], ['beat', 'Beat'], ['pressure', 'Pressure'], ['act', 'Act']
 ];

 function makeTraceTable(fields, label, emptyMessage) {
  const view = document.createElement('div');
  view.className = 'tale-trace-scroll';
  const table = document.createElement('table');
  table.setAttribute('aria-label', label);
  const header = table.createTHead().insertRow();
  for (const [, title] of fields) {
   const cell = document.createElement('th');
   cell.scope = 'col';
   cell.textContent = title;
   header.append(cell);
  }
  const body = table.createTBody();
  view.append(table);
  let previousRows, previousFirst, previousLast, previousLength;

  function update(rows) {
   const last = rows.at(-1);
   if (rows === previousRows && rows[0] === previousFirst &&
       last === previousLast && rows.length === previousLength) return;
   previousRows = rows;
   previousFirst = rows[0];
   previousLast = last;
   previousLength = rows.length;

   const fragment = document.createDocumentFragment();
   for (let index = rows.length - 1; index >= 0; index--) {
    const row = document.createElement('tr');
    for (const [field] of fields) {
     row.insertCell().textContent = rows[index][field] ?? '—';
    }
    fragment.append(row);
   }
   if (!rows.length) {
    const row = document.createElement('tr');
    const cell = row.insertCell();
    cell.colSpan = fields.length;
    cell.textContent = emptyMessage;
    fragment.append(row);
   }
   body.replaceChildren(fragment);
  }

  return {view, update};
 }

 window.installTalePanel = function (recorder, getDirector) {
  if (!recorder.debug ||
      document.getElementById('tale-trace')) return;

  const style = document.createElement('style');
  style.textContent = `
   #tale-trace {
    position: fixed; z-index: 40; left: 10px; bottom: 10px;
    max-width: calc(100vw - 20px); color: #eee9d8; background: #151a16;
    border: 1px solid #657468; border-radius: 4px;
    font: 12px/1.4 ui-monospace, Consolas, monospace;
   }
   #tale-trace[open] { width: min(1050px, calc(100vw - 20px)); }
   #tale-trace summary { cursor: pointer; padding: 6px 9px; font-weight: 700; }
   #tale-trace summary:focus-visible { outline: 2px solid #ead39b; outline-offset: 2px; }
   #tale-trace .tale-trace-content { padding: 0 8px 8px; }
   #tale-trace p { margin: 4px 0; color: #c6d2c7; }
   #tale-trace .tale-trace-scroll { max-height: 20vh; overflow: auto; }
   #tale-trace .tale-trace-scroll:last-child { max-height: 12vh; }
   #tale-trace table { width: 100%; min-width: 660px; border-spacing: 0; }
   #tale-trace .tale-trace-scroll:last-child table { min-width: 240px; }
   #tale-trace th, #tale-trace td {
    padding: 3px 7px; text-align: left; vertical-align: top;
    border-bottom: 1px solid #435047; overflow-wrap: anywhere;
   }
   #tale-trace th { position: sticky; top: 0; background: #2c3a31; color: #f3ddb1; }
   #tale-trace tbody tr:nth-child(even) { background: #202922; }
  `;
  document.head.append(style);

  const panel = document.createElement('details');
  panel.id = 'tale-trace';
  const summary = document.createElement('summary');
  summary.textContent = 'Tale trace';
  const content = document.createElement('div');
  content.className = 'tale-trace-content';
  const status = document.createElement('p');
  const directorTitle = document.createElement('p');
  directorTitle.textContent = 'Director trace';
  const tales = makeTraceTable(columns, 'Tale trace, newest first', 'Waiting for a tale event.');
  const director = makeTraceTable(directorColumns, 'Director trace, newest first', 'Waiting for a director event.');
  const retained = document.createElement('details');
  const heading = document.createElement('summary');
  heading.textContent = 'Retained memories';
  const bank = makeTraceTable([['time','#'],['place','Place'],['kind','Event'],['tags','Tags'],
   ['outcome','Outcome code'],['uses','Uses'],['interest','Interest']], 'Retained memories', 'Empty bank');
  retained.append(heading,bank.view);
  content.append(status, tales.view, retained, directorTitle, director.view);
  panel.append(summary, content);
  document.body.append(panel);

  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'wheel', 'contextmenu']) {
   panel.addEventListener(type, event => event.stopPropagation());
  }
  for (const type of /** @type {const} */ (['keydown', 'keyup'])) {
   summary.addEventListener(type, event => {
    if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
   });
  }

  const empty = [];
  let timer, lastClock;
  function refresh() {
   const count = recorder.records.length;
   const storage = recorder.persistent ? 'Scratch memory' : 'Volatile memory';
   const label = `Seed ${recorder.seed} · ${storage} · ${count} ${count === 1 ? 'record' : 'records'}`;
   if (status.textContent !== label) status.textContent = label;
   if (retained.open && lastClock !== recorder.clock) {
    bank.update(recorder.inventory());
    lastClock = recorder.clock;
   }
   tales.update(recorder.trace);
   director.update(getDirector()?.trace ?? empty);
  }
  panel.addEventListener('toggle', () => {
   clearInterval(timer);
   if (panel.open) {
    refresh();
    timer = setInterval(refresh, 250);
   }
  });
 };
})();
