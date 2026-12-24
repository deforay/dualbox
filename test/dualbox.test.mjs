import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const require = createRequire(import.meta.url);
const script = readFileSync('dist/dualbox.min.js', 'utf8');
const jquery = (name) => readFileSync(require.resolve(name).replace(/dist.*/, 'dist/jquery.js'), 'utf8');

function open(body, version) {
  const { window } = new JSDOM(`<!DOCTYPE html><body>${body}</body>`, { runScripts: 'outside-only' });
  window.CSS ??= {};
  window.CSS.escape ??= (text) => text.replace(/[^\w-]/g, '\\$&');
  window.eval(jquery(version));
  window.eval(script);
  const $ = window.jQuery;
  const page = {
    window,
    $,
    left: () => texts($('.dualbox-left .dualbox-list')),
    right: () => texts($('.dualbox-right .dualbox-list')),
    count: (side) => $(`.dualbox-${side} .dualbox-count`).text(),
    sent: () => Array.from(new window.FormData(window.document.querySelector('form')).entries(), ([name, value]) => `${name}=${value}`).join('&'),
    key: (selector, key, more = {}) => $(selector)[0].dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })),
    type: (side, text) => $(`.dualbox-${side} .dualbox-search`).val(text).trigger('input'),
    pick: (side, ...values) => $(`.dualbox-${side} .dualbox-list`).val(values),
  };
  const texts = ($list) => $list.find('option:not(.hidden)').toArray().map((option) => option.text).join();
  page.texts = texts;
  return page;
}

function check(name, body, run) {
  for (const version of ['jquery3', 'jquery4']) test(`${name} (${version})`, () => run(open(body, version)));
}

const option = (text, more = '') => `<option value="${text}" ${more}>${text}</option>`;
const ONE = `<form><label for="one">Samples</label><select id="one" name="one[]" class="form-control isRequired" multiple>${option('A')}${option('B', 'selected')}${option('C')}${option('D')}</select></form>`;
const BUTTONS = ['rightAll', 'rightSelected', 'leftSelected', 'leftAll', 'undo', 'redo'].map((name) => `<button type="button" id="old_${name}">x</button>`).join('');
const TWO = `<form><select id="old" name="from[]" multiple>${['C', 'A', 'B'].map((text) => option(text)).join('')}</select>${BUTTONS}<select id="old_to" name="to[]" multiple>${option('A')}</select></form><i id="unselectedCount"></i><i id="selectedCount"></i>`;
const V2 = { search: { left: '<input id="ls">', right: '<input id="rs">' }, fireSearch: (text) => text.length > 2, autoSelectNext: true, keepRenderingSort: true };

check('one select shows as two lists and stays the field of the form', ONE, (page) => {
  const { $ } = page;
  $('#one').dualbox();
  assert.equal(page.left(), 'A,C,D');
  assert.equal(page.right(), 'B');
  assert.equal(page.count('left'), '3 available');
  assert.equal(page.sent(), 'one[]=B');
  assert.equal($('.dualbox-list[name], .dualbox-list.isRequired, .dualbox-list[id]').length, 0);
});

check('a move keeps the order of the select and tells the page once', ONE, (page) => {
  const { $ } = page;
  let changes = 0;
  $('#one').on('change', () => { changes += 1; }).dualbox();
  page.pick('left', 'D', 'A');
  $('.dualbox-rightSelected').trigger('click');
  assert.equal(page.right(), 'A,B,D');
  assert.equal($('#one').val().join(), 'A,B,D');
  assert.equal(changes, 1);
  page.pick('right', 'B');
  $('.dualbox-leftSelected').trigger('click');
  assert.equal(page.left(), 'B,C');
  assert.equal(page.sent(), 'one[]=A&one[]=D');
});

check('add all, remove all, undo and redo', ONE, (page) => {
  const { $ } = page;
  $('#one').dualbox();
  assert.equal($('.dualbox-undo').prop('disabled'), true);
  $('.dualbox-rightAll').trigger('click');
  assert.equal(page.right(), 'A,B,C,D');
  assert.equal($('.dualbox-rightAll').prop('disabled'), true);
  $('.dualbox-undo').trigger('click');
  assert.equal(page.right(), 'B');
  assert.equal(page.sent(), 'one[]=B');
  $('.dualbox-redo').trigger('click');
  assert.equal(page.right(), 'A,B,C,D');
  assert.equal($('.dualbox-redo').prop('disabled'), true);
  $('.dualbox-leftAll').trigger('click');
  assert.equal(page.sent(), '');
});

check('search takes any text, and add all moves what it shows', `<form><select id="one" name="one[]" multiple>${['5" tube', 'a\\b', '[x]', 'Tube 2'].map((text) => `<option>${text.replace('"', '&quot;')}</option>`).join('')}</select></form>`, (page) => {
  const { $ } = page;
  $('#one').dualbox();
  for (const [text, found] of [['5"', '5" tube'], ['\\', 'a\\b'], ['[x', '[x]'], ['")', ''], ['TUBE', '5" tube,Tube 2']]) {
    page.type('left', text);
    assert.equal(page.left(), found);
  }
  assert.equal(page.count('left'), '2 / 4 available');
  $('.dualbox-rightAll').trigger('click');
  assert.equal(page.right(), '5" tube,Tube 2');
  page.type('left', '');
  assert.equal(page.left(), 'a\\b,[x]');
});

check('a hidden option is never moved by its old selection', ONE, (page) => {
  const { $ } = page;
  $('#one').dualbox();
  page.pick('left', 'A', 'C');
  page.type('left', 'c');
  $('.dualbox-rightSelected').trigger('click');
  assert.equal(page.sent(), 'one[]=B&one[]=C');
});

check('Enter in the search moves the only match and never sends the form', `<form><select id="one" name="one[]" multiple>${option('S-1')}${option('S-10')}${option('S-2')}</select></form>`, (page) => {
  const { $ } = page;
  $('#one').dualbox();
  const search = '.dualbox-left .dualbox-search';
  $(search).val('S-1');
  assert.equal(page.key(search, 'Enter'), false);
  assert.equal(page.sent(), '');
  $(search).val('');
  page.key(search, 'Enter');
  assert.equal(page.sent(), '');
  $(search).val('S-2');
  page.key(search, 'Enter');
  assert.equal(page.sent(), 'one[]=S-2');
  assert.equal($(search).val(), '');
  assert.equal(page.left(), 'S-1,S-10');
});

check('the lists work from the keyboard', ONE, (page) => {
  {
    const { $ } = page;
    $('#one').dualbox();
    page.pick('left', 'C');
    page.key('.dualbox-left .dualbox-list', 'Enter');
    assert.equal(page.right(), 'B,C');
    assert.equal($('.dualbox-left .dualbox-list').val().join(), 'D');
    page.key('.dualbox-left .dualbox-list', 'z', { ctrlKey: true });
    assert.equal(page.right(), 'B');
    page.key('.dualbox-left .dualbox-list', 'Z', { ctrlKey: true, shiftKey: true });
    assert.equal(page.right(), 'B,C');
    page.pick('right', 'B');
    page.key('.dualbox-right .dualbox-list', 'Delete');
    assert.equal(page.sent(), 'one[]=C');
  }
});

check('groups move with their options, and go when empty', `<form><select id="one" name="one[]" multiple><optgroup label="G1">${option('A')}${option('B')}</optgroup><optgroup label="G2">${option('A')}</optgroup></select></form>`, (page) => {
  const { $ } = page;
  $('#one').dualbox();
  const groups = (side) => $(`.dualbox-${side} optgroup`).toArray().map((group) => `${group.label}:${group.children.length}`).join();
  $('.dualbox-left option').eq(2).trigger('dblclick');
  assert.equal(groups('left'), 'G1:2');
  assert.equal(groups('right'), 'G2:1');
  $('.dualbox-left option').eq(1).trigger('dblclick');
  assert.equal(groups('right'), 'G1:1,G2:1');
  assert.equal($('#one option').toArray().map((node) => Number(node.selected)).join(''), '011');
  page.type('left', 'zzz');
  assert.equal($('.dualbox-left optgroup.hidden').length, 1);
});

check('text is never read as HTML', `<form><select id="one" multiple><option>&lt;img src=x&gt;</option></select></form>`, (page) => {
  const { $ } = page;
  $('#one').dualbox({ texts: { available: '<b>Left</b>', rightAll: '"><i>' } });
  $('.dualbox-rightAll').trigger('click');
  assert.equal($('.dualbox img, .dualbox b, .dualbox i').length, 0);
  assert.equal($('.dualbox-left .dualbox-title').text(), '<b>Left</b>');
  assert.equal($('.dualbox-left .dualbox-search').attr('placeholder'), 'Search');
});

check('destroy leaves the page as it was', ONE, (page) => {
  const { $ } = page;
  const before = $('form').html();
  $('#one').dualbox().val(['A', 'C']).trigger('change');
  assert.equal(page.right(), 'A,C');
  $('#one').val(['B']).dualbox('destroy');
  assert.equal($('form').html(), before);
  $('#one').trigger('change').dualbox();
  assert.equal(page.right(), 'B');
  assert.throws(() => $('#one').dualbox('constructor'));
});

test('new options and a new state of the select show without a call', async () => {
  const page = open(ONE, 'jquery4');
  const { $ } = page;
  const wait = () => new Promise((resolve) => { setTimeout(resolve, 5); });
  $('#one').dualbox().append('<option selected>E</option>').prop('disabled', true);
  await wait();
  assert.equal(page.right(), 'B,E');
  assert.equal($('.dualbox-list:disabled').length, 2);
  $('#one').html('<option>X</option>').prop('disabled', false);
  await wait();
  assert.equal(page.left() + page.right(), 'X');
  $('.dualbox-rightAll').trigger('click');
  await wait();
  assert.equal($('.dualbox-undo').prop('disabled'), false, 'a move is not a change by the page');
});

test('data-dualbox needs no script', async () => {
  const page = open(ONE.replace('id="one"', 'id="one" data-dualbox'), 'jquery4');
  await new Promise((resolve) => { setTimeout(resolve, 20); });
  assert.equal(page.right(), 'B');
});

check('the text of every list is set once', ONE, (page) => {
  const { $ } = page;
  $.fn.dualbox.texts.available = 'Disponibles';
  $('#one').dualbox({ texts: { selected: 'Choisis' } });
  assert.equal($('.dualbox-title').toArray().map((node) => node.textContent).join(), 'Disponibles,Choisis');
});

test('a form reset brings the first choice back', async () => {
  const page = open(ONE, 'jquery3');
  page.$('#one').dualbox().dualbox('addAll');
  page.window.document.querySelector('form').reset();
  await new Promise((resolve) => { setTimeout(resolve, 20); });
  assert.equal(page.right(), 'B');
});

check('a disabled select cannot be changed', ONE.replace('multiple', 'multiple disabled'), (page) => {
  const { $ } = page;
  $('#one').dualbox();
  assert.equal($('.dualbox-list:disabled').length, 2);
  assert.equal($('.dualbox-button:disabled').length, 6);
});

check('version 2: the page keeps its own buttons, search boxes and counts', TWO, (page) => {
  const { $ } = page;
  const seen = [];
  $('#old').on('dualbox:updateCounts', (event, $left, $right) => seen.push(`${$left.find('option').length}/${$right.find('option').length}`));
  $('#old').deforayDualBox(V2);
  assert.equal($('.dualbox').length, 0);
  assert.equal(page.texts($('#old')), 'C,B');
  assert.equal($('#unselectedCount').text() + $('#selectedCount').text(), '21');
  $('#ls').val('zz').trigger('keyup');
  assert.equal(page.texts($('#old')), 'C,B');
  $('#ls').val('zzz').trigger('keyup');
  assert.equal(page.texts($('#old')), '');
  $('#ls').val('').trigger('keyup');
  $('#old').val(['C']);
  $('#old_rightSelected').trigger('click');
  assert.equal($('#old').val().join(), 'B');
  assert.equal($('#old_to option').length, 2);
  $('#old_undo').trigger('click');
  assert.equal(page.texts($('#old')), 'C,B');
  $('#old_rightAll').trigger('click');
  assert.deepEqual(seen, ['2/1', '1/2', '2/1', '0/3']);
});

check('version 2: submit sends both lists, also the options that a search hides', TWO, (page) => {
  const { $ } = page;
  $('#old').deforayDualBox(V2);
  $('#ls').val('zzz').trigger('keyup');
  $('form').on('submit', (event) => event.preventDefault()).trigger('submit');
  assert.equal(page.sent(), 'from[]=C&from[]=B&to[]=A');
});

check('version 2: sorts by text by default, and a callback can stop a move', TWO, (page) => {
  const { $ } = page;
  const box = $('#old').deforayDualBox({ beforeMoveToRight: ($left, $right, $options) => $options.val() !== 'C' });
  assert.equal(page.texts($('#old')), 'B,C');
  box.moveToRight($('#old option[value="C"]'));
  assert.equal(page.texts($('#old_to')), 'A');
  box.moveToRight($('#old option[value="B"]'));
  assert.equal(page.texts($('#old_to')), 'A,B');
  assert.equal($('#old').deforayDualBox(), box);
});

check('two selects without buttons get the full layout', TWO.replace(BUTTONS, ''), (page) => {
  const { $ } = page;
  const before = $('form').html();
  $('#old').dualbox({ startUp() {} });
  assert.equal($('.dualbox-button').length, 6);
  $('.dualbox-rightAll').trigger('click');
  assert.equal(page.right(), 'A,C,A,B');
  $('.dualbox-undo').trigger('click');
  $('#old').dualbox('destroy');
  assert.equal($('form').html().replaceAll(' class=""', ''), before);
});

check('up and down order the chosen list, and a later move keeps that order', `${TWO}<button id="old_move_up"></button>`, (page) => {
  const { $ } = page;
  $('#old').deforayDualBox(V2);
  $('#old_rightAll').trigger('click');
  $('#old_leftAll').trigger('click');
  $('#old').val(['A', 'B']);
  $('#old_rightSelected').trigger('click');
  $('#old_to').val([$('#old_to option').last().val()]);
  $('#old_move_up').trigger('click');
  const order = page.texts($('#old_to'));
  $('#old_rightAll').trigger('click');
  assert.equal(page.texts($('#old_to')), `${order},C`);
});

check('sort, ignoreDisabled and the callbacks work with one select', `<form><select id="one" name="one[]" multiple>${option('C')}${option('A')}${option('B', 'disabled')}${option('D')}</select></form>`, (page) => {
  const { $ } = page;
  const seen = [];
  $('#one').dualbox({
    sort: (a, b) => b.text.localeCompare(a.text),
    ignoreDisabled: true,
    beforeMoveToRight: ($left, $right, $options) => $options.length < 4 && $right.find('option').length + $options.length <= 2,
    afterMoveToRight: ($left, $right, $options) => seen.push(page.texts($options.parent())),
    updateCounts: ($left, $right) => seen.push($right.find('option').length),
  });
  assert.equal(page.left(), 'D,C,B,A');
  $('.dualbox-rightAll').trigger('click');
  assert.equal(page.sent(), '', 'the callback stops three options');
  page.pick('left', 'A', 'D');
  $('.dualbox-rightSelected').trigger('click');
  assert.equal(page.right(), 'D,A');
  assert.equal(seen.join(), '0,D,A,2');
});

check('a default holds for every list, and a call can change it', ONE, (page) => {
  const { $ } = page;
  $.fn.dualbox.defaults.fireSearch = (text) => text.length > 1;
  $.fn.dualbox.defaults.autoSelectNext = false;
  $('#one').dualbox();
  page.type('left', 'c');
  assert.equal(page.left(), 'A,C,D');
  page.pick('left', 'A');
  $('.dualbox-rightSelected').trigger('click');
  assert.equal($('.dualbox-left .dualbox-list').val().length, 0);
  $('#one').dualbox('destroy').dualbox({ fireSearch: () => true });
  page.type('left', 'c');
  assert.equal(page.left(), 'C');
});

check('your own buttons and search boxes work with .dualbox() too', TWO, (page) => {
  const { $ } = page;
  $('form').append('<select id="mine" multiple></select><button type="button" class="go">Go</button>');
  $('#old').dualbox({ right: '#mine', rightAll: '.go', search: { left: '<input id="ls">' } });
  assert.equal($('.dualbox').length, 0);
  $('#ls').val('b').trigger('input');
  $('.go').trigger('click');
  assert.equal(page.texts($('#mine')), 'B');
});

const IMAGE = '&lt;img class=bad src=x onerror=1&gt;';

check('a data attribute sets a switch, and never HTML or a callback', TWO.replace('id="old"', `id="old" data-search='{"left":"${IMAGE}"}' data-submit-all-left="false" data-after-init="x"`), (page) => {
  const { $ } = page;
  $('#old').deforayDualBox();
  assert.equal($('.bad').length, 0);
  $('form').on('submit', (event) => event.preventDefault()).trigger('submit');
  assert.equal(page.sent(), 'to[]=A');
});

check('a selector is never read as HTML', TWO.replace('id="old"', `id="old" data-right-all="${IMAGE}"`), (page) => {
  const { $, window } = page;
  const made = [];
  const create = window.document.createElement;
  window.document.createElement = function (name) { made.push(name.toLowerCase()); return create.call(this, name); };
  assert.throws(() => $('#old').deforayDualBox());
  assert.throws(() => $('#old_to').dualbox({ right: '<img class=bad src=x>' }));
  assert.equal(made.includes('img') || $('.bad').length > 0, false);
});

const JSON_FORM = '<form><select id="many" name="many[]" multiple data-submit-as="json"></select></form>';

for (const size of [0, 1, 1000, 5000]) {
  check(`json: ${size} chosen options are one field`, JSON_FORM, (page) => {
    const { $, window } = page;
    const values = Array.from({ length: 5000 }, (_, index) => String(index));
    $('#many').append(values.map((value) => new window.Option(value, value)));
    $('#many').dualbox().val(values.slice(0, size)).trigger('change');
    const sent = [...new window.FormData($('form')[0]).entries()];
    assert.equal(sent.length, 1);
    assert.equal(sent[0][0], 'many');
    assert.deepEqual(JSON.parse(sent[0][1]), values.slice(0, size));
  });
}

check('json: the field follows moves, undo, reset and disabled', ONE, async (page) => {
  const { $ } = page;
  const heard = [];
  $('#one').on('change', () => heard.push($('form').serialize())).dualbox({ submitAs: 'json' });
  assert.equal(page.sent(), 'one=["B"]');
  $('.dualbox-rightAll').trigger('click');
  assert.equal(page.sent(), 'one=["A","B","C","D"]');
  assert.equal(decodeURIComponent(heard[0]), 'one=["A","B","C","D"]');
  $('#one').dualbox('undo');
  assert.equal(page.sent(), 'one=["B"]');
  $('#one').dualbox('removeAll');
  assert.equal(page.sent(), 'one=[]');
  $('form')[0].reset();
  await new Promise((resolve) => { setTimeout(resolve, 10); });
  assert.equal(page.sent(), 'one=["B"]');
  $('#one').prop('disabled', true);
  await new Promise((resolve) => { setTimeout(resolve, 10); });
  assert.equal(page.sent(), '');
});

check('json: any text is safe, and destroy gives the select its name back', ONE, (page) => {
  const { $, window } = page;
  const text = 'a,"b" & <c> é\n';
  $('#one').append(new window.Option('x', text, true, true)).dualbox({ submitAs: 'json' });
  assert.deepEqual(JSON.parse($('.dualbox-field').val()), ['B', text]);
  $('#one').dualbox('destroy');
  assert.equal($('.dualbox-field').length, 0);
  assert.equal($('#one').attr('name'), 'one[]');
});
