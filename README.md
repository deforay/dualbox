# Dualbox

Two lists side by side to choose many options, for jQuery pages. Based on [crlcu/multiselect](https://github.com/crlcu/multiselect).

- One `<select multiple>` is enough. Dualbox draws the lists, the buttons, the search boxes and the counts.
- The select stays the field of the form. Submit, reset and validation work as before.
- Works from the keyboard and with a barcode scanner.
- Undo and redo.
- Fast with 20,000 options.
- Works with jQuery 3 and 4. Needs no other library.

Try each feature in the [live demo](https://deforay.github.io/dualbox/demo/). The same page is at `demo/index.html`.

## Install

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/deforay/dualbox@3.1.0/dist/dualbox.css">
<script src="https://cdn.jsdelivr.net/gh/deforay/dualbox@3.1.0/dist/dualbox.min.js"></script>
```

Load jQuery before Dualbox.

## Use

Add `data-dualbox` to a select.

```html
<select name="samples[]" multiple data-dualbox>
  <option value="1">Sample 1</option>
  <option value="2" selected>Sample 2</option>
</select>
```

For a select that the page adds later, call `.dualbox()`:

```js
$('#samples').dualbox();
```

That is all. Work with the select as usual:

| To do this | Write |
| --- | --- |
| Read the choice | `$('#samples').val()` |
| Set the choice | `$('#samples').val(['1', '2']).trigger('change')` |
| Know when it changes | `$('#samples').on('change', ...)` |
| Replace the options | `$('#samples').html(options)` |
| Disable it | `$('#samples').prop('disabled', true)` |

Each move sends `change` once.

## Send the choice as one field

A form sends a multiple select as one field for each option. PHP reads 1,000 fields by default and drops the rest. For a long list, add `data-submit-as="json"`:

```html
<select name="samples" multiple data-dualbox data-submit-as="json">
```

The form then sends one field for any number of options:

| Chosen | Sent |
| --- | --- |
| None | `samples=[]` |
| One | `samples=["1"]` |
| 1,000 | `samples=["1","2", ...]` |

Read it on the server:

```php
$samples = json_decode($_POST['samples'] ?? '[]', true);
```

Check the values on the server, as with any field. If the name of the select ends in `[]`, the field has the name without it.

## Methods

`.dualbox('addAll')`, `.dualbox('removeAll')`, `.dualbox('undo')`, `.dualbox('redo')`, `.dualbox('destroy')`.

## Keyboard

| Key | Place | Action |
| --- | --- | --- |
| `Enter` | Left list | Adds the highlighted options |
| `Enter`, `Delete`, `Backspace` | Right list | Removes the highlighted options |
| `Enter` | Search box | Moves the option if it is the only match |
| `Ctrl+Z`, `Ctrl+Shift+Z` | Lists | Undo, redo |

"Add all" and "Remove all" move only the options that the search shows.

## Text

Set your language once:

```js
$.extend($.fn.dualbox.texts, { available: 'Disponibles', selected: 'Choisis', search: 'Rechercher' });
```

The other names are `rightSelected`, `rightAll`, `leftSelected`, `leftAll`, `undo` and `redo`. The counts below the lists are `availableCount` (`'%s available'`) and `selectedCount` (`'%s selected'`). For one list, pass `.dualbox({ texts: { available: 'Samples' } })`.

## Advanced options

You need none of these to start. Pass them to one list with `.dualbox({ ... })`, or set them for every list:

```js
$.fn.dualbox.defaults.fireSearch = (text) => text.length > 2;
```

### Behaviour

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `sort` | function, object or `false` | Order of the select | Compares two options. An object has a `left` and a `right` function. `false` never sorts |
| `fireSearch` | function | `(text) => text.length > 0` | The search starts when this returns `true` |
| `autoSelectNext` | boolean | `true` | Highlights the next option after a move |
| `ignoreDisabled` | boolean | `false` | Leaves disabled options in place |
| `submitAs` | `'json'` or `null` | `null` | `'json'` sends the choice of one select as one field |

### Callbacks

`$left` and `$right` are the two lists. `$options` are the options of the move.

| Name | Arguments | Called |
| --- | --- | --- |
| `beforeMoveToRight`, `beforeMoveToLeft` | `$left, $right, $options` | Before a move. Return `false` to stop it |
| `afterMoveToRight`, `afterMoveToLeft` | `$left, $right, $options` | After a move |
| `updateCounts` | `$left, $right` | At the start and after each move |
| `afterInit` | none | At the start |

This list takes ten options at most:

```js
$('#samples').dualbox({
  beforeMoveToRight: ($left, $right, $options) => $right.find('option').length + $options.length <= 10,
});
```

The event `dualbox:updateCounts` gives the same `$left` and `$right`.

### Your own layout

Dualbox keeps the layout of the page if it finds one of your buttons.

| Name | Default | Description |
| --- | --- | --- |
| `rightAll`, `rightSelected`, `leftSelected`, `leftAll`, `undo`, `redo` | `#ID_rightAll` and so on | Selectors of your buttons. `ID` is the ID of the select |
| `search` | none | HTML of your search boxes: `{ left: '<input>', right: '<input>' }` |

### Two selects

Give the second select the ID of the first plus `_to`. Dualbox moves the options between them.

| Name | Default | Description |
| --- | --- | --- |
| `right` | `#ID_to` | Selector of the second select |
| `submitAllLeft`, `submitAllRight` | `true` | On submit, sends every option of the list |
| `startUp` | Removes them | Called first with `$left, $right`. Removes the left options that the right list already has |
| `moveUp`, `moveDown` | `#ID_move_up`, `#ID_move_down` | Selectors of buttons that order the right list |
| `beforeMoveUp`, `afterMoveUp`, `beforeMoveDown`, `afterMoveDown` | none | Called with `$options` |

## Style

Set these CSS variables on `:root` or on a parent: `--dualbox-height`, `--dualbox-text`, `--dualbox-muted`, `--dualbox-surface`, `--dualbox-border`, `--dualbox-radius`, `--dualbox-accent`, `--dualbox-hover`.

The bars with the counts have their own: `--dualbox-count-text`, `--dualbox-count-surface`, `--dualbox-selected-count-text`, `--dualbox-selected-count-surface`.

## Upgrade from version 2

Your pages keep working. `.deforayDualBox()` takes the same options, element IDs and callbacks, with the defaults of version 2.

- The files are in `dist/`.
- The callbacks `moveToRight` and `moveFromAtoB` are gone. Use the `before` and `after` callbacks.
- The helpers `$.fn.move`, `$.fn.mSort`, `$.fn.mShow`, `$.fn.mHide`, `$.fn.attachIndex` and `$.fn.removeIfEmpty` are gone.

To move a page to version 3, keep one select, remove the buttons, and add `data-dualbox`.

## Develop

```sh
npm install
npm test
```

`npm test` checks the code style, builds `dist/` and runs the tests with jQuery 3 and 4.

## License

MIT
