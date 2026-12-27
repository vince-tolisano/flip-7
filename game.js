// Pure game rules. Every function returns a new state and never touches the DOM.

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const TARGET_SCORE = 200;

export function newState() {
  return { screen: 'setup', round: 1, nextId: 1, players: [], tieBreak: false };
}

// Returns an error message, or '' if the name can be used.
export function nameError(state, name, ignoreId = null) {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return 'Enter a name.';
  const taken = state.players.some((p) => p.id !== ignoreId && p.name.toLowerCase() === wanted);
  return taken ? `${name.trim()} is already playing.` : '';
}

export function addPlayer(state, name) {
  const player = { id: state.nextId, name: name.trim(), score: 0, entry: '', streak: 0 };
  return { ...state, nextId: state.nextId + 1, players: [...state.players, player] };
}

export function removePlayer(state, id) {
  return { ...state, players: state.players.filter((p) => p.id !== id) };
}

// Changing a name makes it a different player, so the win streak is lost.
export function renamePlayer(state, id, name) {
  const next = name.trim();
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === id && p.name !== next ? { ...p, name: next, streak: 0 } : p
    ),
  };
}

export function startGame(state) {
  return {
    ...state,
    screen: 'game',
    round: 1,
    tieBreak: false,
    players: state.players.map((p) => ({ ...p, score: 0, entry: '' })),
  };
}

export function setEntry(state, id, text) {
  const entry = text.replace(/\D/g, '').slice(0, 3);
  return { ...state, players: state.players.map((p) => (p.id === id ? { ...p, entry } : p)) };
}

// Overwrites a player's total. The game still only ends when a round is finished.
export function setScore(state, id, text) {
  const score = Number(text.replace(/\D/g, '').slice(0, 3));
  return { ...state, players: state.players.map((p) => (p.id === id ? { ...p, score } : p)) };
}

// Adds the entered scores (blank counts as zero), then either ends the game or
// moves to the next round. A tie for first at 200+ is settled by another round.
export function finishRound(state) {
  const players = state.players.map((p) => ({ ...p, score: p.score + Number(p.entry), entry: '' }));
  const best = Math.max(...players.map((p) => p.score));
  const leaders = players.filter((p) => p.score === best);

  if (best < TARGET_SCORE || leaders.length > 1) {
    return { ...state, players, round: state.round + 1, tieBreak: best >= TARGET_SCORE };
  }
  return {
    ...state,
    screen: 'winner',
    tieBreak: false,
    players: players.map((p) => ({ ...p, streak: p === leaders[0] ? p.streak + 1 : 0 })),
  };
}

export function editPlayers(state) {
  return { ...state, screen: 'setup' };
}

// Highest score first. Players on the same score share a position.
export function standings(state) {
  return state.players
    .map((p) => ({ ...p, position: 1 + state.players.filter((o) => o.score > p.score).length }))
    .sort((a, b) => a.position - b.position);
}
