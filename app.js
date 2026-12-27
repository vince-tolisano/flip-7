import {
  MIN_PLAYERS, MAX_PLAYERS, newState, nameError, addPlayer, removePlayer, renamePlayer,
  startGame, setEntry, setScore, finishRound, editPlayers, standings,
} from './game.js';

const STORAGE_KEY = 'flip7-tracker';
const FEEDBACK_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfhp7pLzkAfooZzUGhI9AwoMeQlSGsgYemQzARXz2yswEdbog/viewform';
// Taglines for certain names (lowercase), shown when the player has no win streak.
const TAGLINES = [
  { names: ['vince', 'chenz', 'chenzo'], emoji: '🐐', text: 'Devilishly handsome' },
  { names: ['ron', 'rondo', 'ronson'], emoji: '🍟', text: 'Such a peeb' },
];
const root = document.getElementById('app');

let state = load();
// Screen state that doesn't need to survive a refresh.
let ui = { newName: '', editingId: null, editName: '', error: '', cheating: false };

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.players)) return { ...newState(), ...saved };
  } catch {
    // Missing or unreadable storage: start fresh.
  }
  return newState();
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable: the game still works, it just won't survive a refresh.
  }
}

function update(next) {
  const newView = next.screen !== state.screen || next.round !== state.round;
  if (next.screen !== 'game') ui.cheating = false;
  state = next;
  save();
  render();
  if (newView) window.scrollTo(0, 0);
}

// Small DOM builder. Strings become text nodes, so names are never parsed as HTML.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value);
  }
  el.append(...children.flat().filter(Boolean));
  return el;
}

function button(label, className, onclick, props = {}) {
  return h('button', { type: 'button', class: className, onclick, ...props }, label);
}

function playerName(player) {
  const tagline = player.streak > 0
    ? { emoji: '👑', text: `Win streak: ${player.streak}` }
    : TAGLINES.find(({ names }) => names.includes(player.name.toLowerCase()));
  return h('div', { class: 'who' },
    h('div', { class: 'name' }, player.name, tagline && ` ${tagline.emoji}`),
    tagline && h('div', { class: 'streak' }, tagline.text)
  );
}

// --- Setup -----------------------------------------------------------------

// Save whatever is typed in the open edit field. Returns false if it's invalid.
function commitEdit() {
  if (ui.editingId === null) return true;
  ui.error = nameError(state, ui.editName, ui.editingId);
  if (ui.error) return false;
  state = renamePlayer(state, ui.editingId, ui.editName);
  ui.editingId = null;
  return true;
}

function commitNewName() {
  ui.error = nameError(state, ui.newName);
  if (!ui.error && state.players.length >= MAX_PLAYERS) ui.error = `Up to ${MAX_PLAYERS} players can play.`;
  if (ui.error) return false;
  state = addPlayer(state, ui.newName);
  ui.newName = '';
  return true;
}

function onAdd(event) {
  event.preventDefault();
  if (commitEdit()) commitNewName();
  update(state);
  document.getElementById('new-name')?.focus();
}

function onSaveEdit(event) {
  event.preventDefault();
  const saved = commitEdit();
  update(state);
  if (!saved) document.getElementById('edit-name').focus();
}

function onEdit(player) {
  if (commitEdit()) ui = { ...ui, error: '', editingId: player.id, editName: player.name };
  update(state);
  document.getElementById('edit-name').select();
}

function onRemove(player) {
  ui.error = '';
  update(removePlayer(state, player.id));
}

function onStart() {
  // A name still sitting in the "add" box counts as added.
  const valid = commitEdit() && (!ui.newName.trim() || commitNewName());
  if (valid) ui.error = '';
  update(valid ? startGame(state) : state);
}

function setupRow(player) {
  if (player.id === ui.editingId) {
    return h('li', { class: 'row' },
      h('form', { class: 'inline-form', onsubmit: onSaveEdit },
        h('input', {
          id: 'edit-name', class: 'text', value: ui.editName, maxlength: 20, autocomplete: 'off',
          'aria-label': `New name for ${player.name}`,
          oninput: (e) => { ui.editName = e.target.value; },
        }),
        h('button', { type: 'submit', class: 'small' }, 'Save')
      )
    );
  }
  return h('li', { class: 'row' },
    playerName(player),
    button('Edit', 'small', () => onEdit(player), { 'aria-label': `Edit ${player.name}` }),
    button('Remove', 'small danger', () => onRemove(player), { 'aria-label': `Remove ${player.name}` })
  );
}

function setupScreen() {
  const full = state.players.length >= MAX_PLAYERS;
  return [
    h('header', {},
      h('h1', {}, 'Flip 7'),
      h('p', {}, `Who's playing? Add ${MIN_PLAYERS}–${MAX_PLAYERS} players.`)
    ),
    state.players.length > 0 && h('ul', { class: 'list' }, state.players.map(setupRow)),
    full
      ? h('p', { class: 'note' }, `That's the maximum of ${MAX_PLAYERS} players.`)
      : h('form', { class: 'inline-form add', onsubmit: onAdd },
          h('input', {
            id: 'new-name', class: 'text', value: ui.newName, maxlength: 20, autocomplete: 'off',
            placeholder: 'Player name', 'aria-label': 'Player name', enterkeyhint: 'done',
            oninput: (e) => { ui.newName = e.target.value; },
          }),
          h('button', { type: 'submit', class: 'small' }, 'Add')
        ),
    ui.error && h('p', { class: 'error', role: 'alert' }, ui.error),
    h('footer', {},
      button('Start game', 'primary', onStart, state.players.length < MIN_PLAYERS ? { disabled: '' } : {}),
      h('div', { class: 'links' },
        button('Add feedback', 'link', () => window.open(FEEDBACK_URL, '_blank', 'noopener'))
      )
    ),
  ];
}

// --- Game ------------------------------------------------------------------

function onScoreInput(event, player) {
  // Save without re-rendering so the keyboard stays open.
  state = setEntry(state, player.id, event.target.value);
  const { entry } = state.players.find((p) => p.id === player.id);
  if (event.target.value !== entry) event.target.value = entry;
  save();
}

function onTotalInput(event, player) {
  const digits = event.target.value.replace(/\D/g, '').slice(0, 3);
  if (event.target.value !== digits) event.target.value = digits;
  state = setScore(state, player.id, digits);
  save();
}

function onCheats() {
  ui.cheating = !ui.cheating;
  render();
}

function onScoreKey(event) {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  const inputs = [...document.getElementsByClassName(event.target.className)];
  const next = inputs[inputs.indexOf(event.target) + 1];
  if (next) next.focus();
  else event.target.blur();
}

function onQuit() {
  if (confirm('Quit this game? The current scores will be lost.')) update(editPlayers(state));
}

function gameRow(player) {
  return h('li', { class: 'row' },
    playerName(player),
    ui.cheating
      ? h('input', {
          class: 'text total-input', type: 'text', inputmode: 'numeric', pattern: '[0-9]*',
          autocomplete: 'off', placeholder: '0', value: player.score,
          'aria-label': `Total score for ${player.name}`,
          oninput: (e) => onTotalInput(e, player), onkeydown: onScoreKey,
        })
      : h('div', { class: 'total' }, String(player.score)),
    h('input', {
      class: 'text score-input', type: 'text', inputmode: 'numeric', pattern: '[0-9]*',
      autocomplete: 'off', placeholder: '0', value: player.entry,
      'aria-label': `Round ${state.round} score for ${player.name}`,
      oninput: (e) => onScoreInput(e, player), onkeydown: onScoreKey,
      ...(ui.cheating ? { disabled: '' } : {}),
    })
  );
}

function gameScreen() {
  return [
    h('header', {},
      h('h1', {}, `Round ${state.round}`),
      state.tieBreak && h('p', { class: 'tie', role: 'status' }, 'Tied for first! Play another round.')
    ),
    h('div', { class: 'columns', 'aria-hidden': 'true' },
      h('span', {}, 'Player'), h('span', {}, 'Total'), h('span', {}, 'This round')),
    h('ul', { class: 'list' }, state.players.map(gameRow)),
    h('footer', {},
      button('Next round', 'primary', () => update(finishRound(state)), ui.cheating ? { disabled: '' } : {}),
      h('div', { class: 'links' },
        button(ui.cheating ? 'Done cheating' : 'Cheats', 'link', onCheats),
        button('Quit game', 'link', onQuit)
      )
    ),
  ];
}

// --- Winner ----------------------------------------------------------------

function winnerScreen() {
  const players = standings(state);
  const winner = players[0];
  return [
    h('header', { class: 'winner' },
      h('div', { class: 'crown', 'aria-hidden': 'true' }, '👑'),
      h('h1', {}, `${winner.name} has won!`),
      h('p', {}, `${winner.score} points`),
      h('p', { class: 'streak' }, `Win streak: ${winner.streak}`)
    ),
    h('ul', { class: 'list standings' }, players.map((p) =>
      h('li', { class: p === winner ? 'row first' : 'row' },
        h('div', { class: 'position' }, String(p.position)),
        playerName(p),
        h('div', { class: 'total' }, String(p.score))
      )
    )),
    h('footer', {},
      button('New game', 'primary', () => update(startGame(state))),
      button('Edit players', 'secondary', () => update(editPlayers(state)))
    ),
  ];
}

function render() {
  const screens = { setup: setupScreen, game: gameScreen, winner: winnerScreen };
  root.replaceChildren(...screens[state.screen]().filter(Boolean));
}

render();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
