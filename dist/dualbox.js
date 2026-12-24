/*! Dualbox 3.1.0 | MIT License | https://github.com/deforay/dualbox | Based on crlcu/multiselect */
(function (factory) {
  if (typeof define === 'function' && define.amd) define(['jquery'], factory);
  else if (typeof module === 'object' && module.exports) module.exports = factory(require('jquery'));
  else factory(jQuery);
}(function ($) {
  'use strict';

  if ($.fn.dualbox) return $.fn.dualbox;

  const KEY = 'dualbox';
  // What a data attribute may set on a page of version 2: no HTML and no callbacks.
  const SWITCHES = ['submitAllLeft', 'submitAllRight', 'ignoreDisabled', 'autoSelectNext', 'keepRenderingSort'];
  const BUTTONS = ['rightAll', 'rightSelected', 'leftSelected', 'leftAll', 'undo', 'redo'];
  const yes = () => true;
  const nothing = () => {};

  // Text on the page. Set it once for every list with $.fn.dualbox.texts.
  const texts = {
    available: 'Available',
    selected: 'Selected',
    search: 'Search',
    rightSelected: 'Add',
    rightAll: 'Add all',
    leftSelected: 'Remove',
    leftAll: 'Remove all',
    undo: 'Undo',
    redo: 'Redo',
    // Below each list. %s is the number of options.
    availableCount: '%s available',
    selectedCount: '%s selected',
  };

  // Every option has a default. Change one for every list with $.fn.dualbox.defaults.
  const defaults = {
    texts,
    // The search starts when this returns true.
    fireSearch: (text) => text.length > 0,
    autoSelectNext: true,
    ignoreDisabled: false,
    // One select: 'json' sends the whole choice in one field, for any number of options.
    submitAs: null,
    // On submit, two selects send every option of a list, or none.
    submitAllLeft: true,
    submitAllRight: true,
    // Two selects: removes the options of the left list that the right list already has.
    startUp: removeChosen,
    afterInit: nothing,
    beforeMoveToRight: yes,
    afterMoveToRight: nothing,
    beforeMoveToLeft: yes,
    afterMoveToLeft: nothing,
    beforeMoveUp: yes,
    afterMoveUp: nothing,
    beforeMoveDown: yes,
    afterMoveDown: nothing,
  };

  // What .deforayDualBox() of version 2 adds or does in another way.
  const version2 = {
    fireSearch: (text) => text.length > 1,
    autoSelectNext: false,
    sort: (a, b) => a.text.localeCompare(b.text, undefined, { numeric: true }),
    updateCounts($left, $right) {
      $('#unselectedCount').text($left.find('option').length);
      $('#selectedCount').text($right.find('option').length);
    },
  };

  const groupOf = (option) => (option.parentNode?.nodeName === 'OPTGROUP' ? option.parentNode : null);
  const keyOf = (option, label = groupOf(option)?.label ?? '') => JSON.stringify([label, option.value]);
  const optionsOf = (list) => Array.from(list.options);
  const isShown = (option) => !option.hidden;

  function removeChosen($left, $right) {
    const inGroup = new Set();
    const anywhere = new Set();
    for (const list of $right.get()) {
      for (const option of list.options) {
        if (groupOf(option)) inGroup.add(keyOf(option));
        else anywhere.add(option.value);
      }
    }
    for (const option of optionsOf($left[0])) {
      if (anywhere.has(option.value) || inGroup.has(keyOf(option))) {
        const group = groupOf(option);
        option.remove();
        if (group && !group.children.length) group.remove();
      }
    }
  }

  function element(tag, className, attributes = {}) {
    const node = document.createElement(tag);
    node.className = className;
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  }

  class DualBox {
    constructor(select, options) {
      this.options = options;
      this.events = `.${KEY}${DualBox.count = (DualBox.count ?? 0) + 1}`;
      this.undoStack = [];
      this.redoStack = [];
      this.positions = new WeakMap();
      this.search = {};
      this.buttons = {};

      const find = (name, suffix = name) => {
        // A string is a selector, never HTML.
        const given = typeof options[name] === 'string' ? $(document).find(options[name]) : $(options[name] ?? []);
        return given.length ? given : $(select.id ? `#${CSS.escape(`${select.id}_${suffix}`)}` : []);
      };
      const $right = find('right', 'to');
      for (const name of BUTTONS) this.buttons[name] = find(name);
      this.buttons.moveUp = find('moveUp', 'move_up');
      this.buttons.moveDown = find('moveDown', 'move_down');

      // One select: it stays the field of the form, and two lists show it.
      this.source = $right.length ? null : select;
      this.$left = $right.length ? $(select) : $(this.copyOf(select));
      this.$right = $right.length ? $right.first() : $(this.copyOf(select));
      if (this.source) this.fill();
      if (this.source && (options.submitAs ?? select.dataset.submitAs) === 'json') this.addField();

      // The page has its own buttons: keep its layout.
      this.isDrawn = !BUTTONS.some((name) => this.buttons[name].length);
      this.$left.add(this.$right).addClass('dualbox-list');
      if (this.isDrawn) this.draw(select);
      else this.addSearchBoxes();

      if (!this.source) options.startUp(this.$left, this.$right);
      this.setOrder();
      this.listen();
      options.afterInit();
      this.changed();
    }

    copyOf(select) {
      const list = element('select', select.className, { size: Math.max(select.size, 8) });
      list.multiple = true;
      list.classList.remove('isRequired');
      list.disabled = select.disabled;
      return list;
    }

    // Fills the two lists from the one select.
    fill() {
      const lists = [document.createDocumentFragment(), document.createDocumentFragment()];
      this.originals = new WeakMap();
      const add = (option, parent) => {
        const copy = option.cloneNode(true);
        copy.selected = false;
        this.originals.set(copy, option);
        parent.append(copy);
      };
      for (const child of this.source.children) {
        if (child.nodeName !== 'OPTGROUP') {
          add(child, lists[Number(child.selected)]);
          continue;
        }
        const groups = [child.cloneNode(false), child.cloneNode(false)];
        for (const option of child.children) add(option, groups[Number(option.selected)]);
        groups.forEach((group, side) => group.children.length && lists[side].append(group));
      }
      this.$left[0].replaceChildren(lists[0]);
      this.$right[0].replaceChildren(lists[1]);
    }

    // A hidden field takes the name of the select, so every way to send the form sends it.
    addField() {
      this.sourceName = this.source.getAttribute('name');
      if (!this.sourceName) return;
      this.field = element('input', 'dualbox-field', { type: 'hidden', name: this.sourceName.replace(/\[\]$/, '') });
      if (this.source.hasAttribute('form')) this.field.setAttribute('form', this.source.getAttribute('form'));
      this.source.removeAttribute('name');
      this.source.after(this.field);
      this.writeField();
    }

    writeField() {
      if (!this.field) return;
      this.field.value = JSON.stringify($(this.source).val());
      this.field.disabled = this.source.disabled;
    }

    draw(select) {
      const { texts } = this.options;
      const box = element('div', 'dualbox');
      this.box = box;
      this.home = document.createComment('');
      this.rightHome = document.createComment('');
      select.before(this.home);
      if (!this.source) this.$right.before(this.rightHome);
      this.home.after(box);

      const panes = [['left', this.$left[0], texts.available], ['right', this.$right[0], texts.selected]].map(([side, list, title]) => {
        const pane = element('div', `dualbox-pane dualbox-${side}`);
        const name = element('div', 'dualbox-title');
        const count = element('div', 'dualbox-count', { 'aria-live': 'polite' });
        const search = element('input', 'dualbox-search', { type: 'search', placeholder: texts.search, 'aria-label': `${texts.search}: ${title}`, autocomplete: 'off' });
        name.textContent = title;
        list.setAttribute('aria-label', title);
        this.search[side] = $(search);
        pane.append(name, search, list, count);
        return pane;
      });

      const middle = element('div', 'dualbox-buttons');
      for (const name of BUTTONS) {
        const button = element('button', `dualbox-button dualbox-${name}`, { type: 'button', title: texts[name], 'aria-label': texts[name] });
        this.buttons[name] = $(button);
        middle.append(button);
      }
      box.append(panes[0], middle, panes[1]);
      if (this.source) {
        this.wasTabIndex = select.getAttribute('tabindex');
        select.classList.add('dualbox-source');
        select.tabIndex = -1;
        select.setAttribute('aria-hidden', 'true');
        box.append(select);
      }
    }

    addSearchBoxes() {
      const { search } = this.options;
      if (!search) return;
      for (const side of ['left', 'right']) {
        if (!search[side]) continue;
        this.search[side] = $(search[side]).addClass('dualbox-search').attr('autocomplete', 'off');
        this[`$${side}`].before(this.search[side]);
      }
    }

    setOrder() {
      const { sort, keepRenderingSort = sort === undefined } = this.options;
      if (keepRenderingSort && sort !== false) {
        const byPosition = (a, b) => (this.positions.get(a) ?? 0) - (this.positions.get(b) ?? 0);
        this.order = { left: byPosition, right: byPosition };
        this.remember();
        return;
      }
      this.order = typeof sort === 'function' ? { left: sort, right: sort } : (sort || {});
      this.sort('left');
      this.sort('right');
    }

    // With one select, both lists follow its order. With two, each option keeps the place it had in its own list.
    remember() {
      const number = (parent, of = (node) => node) => Array.from(parent.children).forEach((child, index) => {
        this.positions.set(of(child), index);
        if (child.nodeName === 'OPTGROUP') number(child, of);
      });
      if (!this.source) {
        number(this.$left[0]);
        number(this.$right[0]);
        return;
      }
      number(this.source);
      const groups = new Map(Array.from(this.source.querySelectorAll('optgroup'), (group) => [group.label, group]));
      for (const list of [this.$left[0], this.$right[0]]) {
        for (const option of list.options) this.positions.set(option, this.positions.get(this.originals.get(option)));
        for (const group of list.querySelectorAll('optgroup')) this.positions.set(group, this.positions.get(groups.get(group.label)));
      }
    }

    sort(side) {
      const order = this.order[side];
      if (typeof order !== 'function') return;
      const arrange = (parent) => {
        const children = Array.from(parent.children);
        const sorted = children.slice().sort(order);
        if (sorted.some((child, index) => child !== children[index])) {
          const all = document.createDocumentFragment();
          sorted.forEach((child) => all.append(child));
          parent.append(all);
        }
        for (const child of sorted) if (child.nodeName === 'OPTGROUP') arrange(child);
      };
      arrange(this[`$${side}`][0]);
    }

    listen() {
      const { events } = this;
      const on = ($target, names, handler) => $target.on(names.split(' ').map((name) => name + events).join(' '), handler);
      const chosen = (side) => optionsOf(this[`$${side}`][0]).filter((option) => option.selected && isShown(option));
      const shown = (side) => optionsOf(this[`$${side}`][0]).filter(isShown);
      const press = (name, action) => on(this.buttons[name], 'click', (event) => {
        event.preventDefault();
        action(event);
      });

      press('rightSelected', (event) => this.moveToRight(chosen('left'), event));
      press('leftSelected', (event) => this.moveToLeft(chosen('right'), event));
      press('rightAll', (event) => this.moveToRight(shown('left'), event));
      press('leftAll', (event) => this.moveToLeft(shown('right'), event));
      press('undo', (event) => this.undo(event));
      press('redo', (event) => this.redo(event));
      press('moveUp', () => this.moveUp(chosen('right')));
      press('moveDown', () => this.moveDown(chosen('right')));

      for (const [side, move, keys] of [['left', 'moveToRight', ['Enter']], ['right', 'moveToLeft', ['Enter', 'Delete', 'Backspace']]]) {
        const $list = this[`$${side}`];
        on($list, 'dblclick', (event) => {
          if (event.target.nodeName !== 'OPTION') return;
          event.preventDefault();
          this[move]([event.target], event);
        });
        on($list, 'click', (event) => {
          if (event.target.nodeName === 'OPTGROUP') Array.from(event.target.children).forEach((option) => { option.selected = true; });
        });
        on($list, 'keydown', (event) => {
          if (keys.includes(event.key)) {
            event.preventDefault();
            this[move](chosen(side), event);
          } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
            event.preventDefault();
            this[event.shiftKey ? 'redo' : 'undo'](event);
          }
        });

        const $search = this.search[side];
        if (!$search) continue;
        on($search, 'input keyup search', () => this.filter(side));
        // Enter moves the one option that is left. A scanner types a code and sends Enter.
        on($search, 'keydown', (event) => {
          if (event.key !== 'Enter' || event.originalEvent?.isComposing) return;
          event.preventDefault();
          this.filter(side, true);
          const found = shown(side);
          if (!this.isFiltered(side) || found.length !== 1) return;
          this[move](found, event);
          $search.val('');
          this.filter(side);
        });
      }

      const $form = $((this.source ?? this.$right[0]).form ?? []);
      on($form, 'submit', () => {
        this.writeField();
        if (this.source || !this.$right[0].isConnected) return;
        for (const side of ['left', 'right']) {
          this.search[side]?.val('');
          this.filter(side);
        }
        optionsOf(this.$left[0]).forEach((option) => { option.selected = this.options.submitAllLeft; });
        optionsOf(this.$right[0]).forEach((option) => { option.selected = this.options.submitAllRight; });
      });
      if (this.source) {
        // The browser resets the select after this event.
        on($form, 'reset', () => setTimeout(() => this.refresh()));
        // The page changed the value, the options or the state of the select.
        on($(this.source), 'change', () => this.refresh());
        this.observer = new MutationObserver(() => this.refresh());
        this.observer.observe(this.source, { childList: true, subtree: true, attributeFilter: ['disabled'] });
      }
    }

    isFiltered(side) {
      const text = String(this.search[side]?.val() ?? '').trim();
      return text !== '' && Boolean(this.options.fireSearch(text));
    }

    filter(side) {
      const text = this.isFiltered(side) ? String(this.search[side].val()).trim().toLowerCase() : '';
      const list = this[`$${side}`][0];
      const show = (node, isVisible) => {
        if (node.hidden === !isVisible) return;
        node.hidden = !isVisible;
        node.classList.toggle('hidden', !isVisible);
        if (!isVisible) node.selected = false;
      };
      for (const option of list.options) show(option, option.text.toLowerCase().includes(text));
      for (const group of list.querySelectorAll('optgroup')) show(group, Array.from(group.children).some(isShown));
      this.showCounts();
    }

    showCounts() {
      if (this.isDrawn) {
        const { texts } = this.options;
        for (const [side, text] of [['left', texts.availableCount], ['right', texts.selectedCount]]) {
          const all = this[`$${side}`][0].options;
          const number = this.isFiltered(side) ? `${Array.from(all).filter(isShown).length} / ${all.length}` : String(all.length);
          const count = text.replace('%s', () => number);
          const place = this.box.querySelector(`.dualbox-${side} .dualbox-count`);
          if (place.textContent !== count) place.textContent = count;
        }
        const isOff = this.$left[0].disabled;
        this.buttons.rightAll.add(this.buttons.rightSelected).prop('disabled', isOff || !this.$left[0].options.length);
        this.buttons.leftAll.add(this.buttons.leftSelected).prop('disabled', isOff || !this.$right[0].options.length);
      }
      this.buttons.undo.prop('disabled', !this.undoStack.length);
      this.buttons.redo.prop('disabled', !this.redoStack.length);
    }

    changed() {
      this.showCounts();
      this.options.updateCounts?.(this.$left, this.$right);
      $(this.source ?? this.$left[0]).trigger('dualbox:updateCounts', [this.$left, this.$right]);
    }

    move(side, given, event, isReplay) {
      const [from, to] = side === 'right' ? [this.$left[0], this.$right[0]] : [this.$right[0], this.$left[0]];
      const name = side === 'right' ? 'MoveToRight' : 'MoveToLeft';
      const options = $(given).get()
        .flatMap((node) => (node.nodeName === 'OPTGROUP' ? Array.from(node.children) : [node]))
        .filter((option) => from.contains(option) && !(this.options.ignoreDisabled && option.disabled));
      if (!options.length || this.options[`before${name}`](this.$left, this.$right, $(options)) === false) return false;

      const next = optionsOf(from).filter(isShown).indexOf(options.at(-1)) - options.length + 1;
      const groups = new Map(Array.from(to.querySelectorAll('optgroup'), (group) => [group.label, group]));
      const parts = new Map();
      for (const option of options) {
        const group = groupOf(option);
        let target = to;
        if (group) {
          target = groups.get(group.label);
          if (!target) {
            target = group.cloneNode(false);
            this.positions.set(target, this.positions.get(group));
            groups.set(group.label, target);
            to.append(target);
          }
        }
        if (!parts.has(target)) parts.set(target, document.createDocumentFragment());
        parts.get(target).append(option);
        option.selected = false;
        if (group && !group.children.length) group.remove();
      }
      for (const option of to.options) option.selected = false;
      parts.forEach((part, target) => target.append(part));

      if (!isReplay) {
        this.undoStack.push([side, options]);
        this.redoStack = [];
      }
      this.sort(side);
      this.filter('left');
      this.filter('right');
      if (this.options.autoSelectNext) {
        const left = optionsOf(from).filter(isShown);
        for (const option of from.options) option.selected = false;
        if (left.length) left[Math.min(Math.max(next, 0), left.length - 1)].selected = true;
      }
      if (this.source) this.save(options, side === 'right');
      this.options[`after${name}`](this.$left, this.$right, $(options));
      this.changed();
      return this;
    }

    // Writes the choice to the one select, which the form sends.
    save(options, isChosen) {
      for (const option of options) this.originals.get(option).selected = isChosen;
      this.writeField();
      this.isSaving = true;
      this.source.dispatchEvent(new Event('input', { bubbles: true }));
      this.source.dispatchEvent(new Event('change', { bubbles: true }));
      this.isSaving = false;
    }

    moveToRight(options, event) { return this.move('right', options, event); }

    moveToLeft(options, event) { return this.move('left', options, event); }

    addAll() { return this.moveToRight(optionsOf(this.$left[0])); }

    removeAll() { return this.moveToLeft(optionsOf(this.$right[0])); }

    replay(from, to, isUndo, event) {
      const last = from.pop();
      if (!last) return;
      const [side, options] = last;
      const back = side === 'right' ? 'left' : 'right';
      to.push(last);
      this.move(isUndo ? back : side, options, event, true);
      this.showCounts();
    }

    undo(event) { this.replay(this.undoStack, this.redoStack, true, event); }

    redo(event) { this.replay(this.redoStack, this.undoStack, false, event); }

    moveUp(given) {
      const options = $(given).get();
      const before = options[0]?.previousElementSibling;
      if (!before || this.options.beforeMoveUp($(options)) === false) return;
      before.before(...options);
      this.order.right = null; // The user orders the list now.
      this.options.afterMoveUp($(options));
    }

    moveDown(given) {
      const options = $(given).get();
      const after = options.at(-1)?.nextElementSibling;
      if (!after || this.options.beforeMoveDown($(options)) === false) return;
      after.after(...options);
      this.order.right = null;
      this.options.afterMoveDown($(options));
    }

    // Draws the lists again from the select.
    refresh() {
      if (this.isSaving) return;
      this.undoStack = [];
      this.redoStack = [];
      this.fill();
      this.writeField();
      for (const list of [this.$left[0], this.$right[0]]) list.disabled = this.source.disabled;
      this.setOrder();
      this.filter('left');
      this.filter('right');
      this.changed();
    }

    destroy() {
      const { events } = this;
      for (const $target of [this.$left, this.$right, ...Object.values(this.buttons)]) $target.off(events);
      for (const side of ['left', 'right']) {
        this.search[side]?.val('');
        this.filter(side);
        this.search[side]?.off(events).remove();
      }
      $((this.source ?? this.$right[0]).form ?? []).off(events);
      this.$left.add(this.$right).removeClass('dualbox-list');
      if (this.isDrawn) this.$left.add(this.$right).removeAttr('aria-label');
      if (this.source) {
        this.observer.disconnect();
        if (this.field) {
          this.source.setAttribute('name', this.sourceName);
          this.field.remove();
        }
        $(this.source).off(events);
        this.source.classList.remove('dualbox-source');
        this.source.removeAttribute('aria-hidden');
        if (this.wasTabIndex === null) this.source.removeAttribute('tabindex');
        else this.source.setAttribute('tabindex', this.wasTabIndex);
      }
      if (this.isDrawn) {
        this.home.replaceWith(this.source ?? this.$left[0]);
        if (!this.source) this.rightHome.replaceWith(this.$right[0]);
        this.box.remove();
      }
      $(this.source ?? this.$left[0]).removeData(KEY);
    }
  }

  const METHODS = ['addAll', 'removeAll', 'undo', 'redo', 'destroy'];
  const start = (select, options) => {
    if (!$(select).data(KEY)) $(select).data(KEY, new DualBox(select, { ...defaults, ...options, texts: { ...defaults.texts, ...options?.texts } }));
  };

  $.fn.dualbox = function (action) {
    if (typeof action !== 'string') return this.each(function () { start(this, action); });
    if (!METHODS.includes(action)) throw new Error(`dualbox has no method ${action}`);
    return this.each(function () { $(this).data(KEY)?.[action](); });
  };
  $.fn.dualbox.defaults = defaults;
  $.fn.dualbox.texts = texts;
  $.fn.dualbox.version = '3.1.0';

  // Pages of version 2: the same call, its defaults, and the object that it returns.
  $.deforayDualBox = { defaults: version2, version: '3.1.0' };
  const SELECTORS = ['right', ...BUTTONS, 'moveUp', 'moveDown'];
  const fromData = (select) => Object.fromEntries(Object.entries($(select).data()).filter(([name, value]) => (
    (SWITCHES.includes(name) && typeof value === 'boolean') || (SELECTORS.includes(name) && typeof value === 'string')
  )));
  $.fn.deforayDualBox = function (options) {
    this.each(function () { start(this, { ...version2, ...fromData(this), ...options }); });
    return this.data(KEY) ?? this;
  };

  $(() => $('select[data-dualbox]').dualbox());

  return $.fn.dualbox;
}));
