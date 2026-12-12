export const uniqueDice = {
  bud: { name: 'Brote', mark: '✿', faces: [1, 1, 2, 2, 3, 3], text: 'Deja una copia temporal de piedra en cada hueco ortogonal libre y suma +3 puntos base por brote.' },
  matrix: { name: 'Matriz', mark: '═', faces: [1, 2, 2, 3, 3, 4], text: 'Los dados de su fila, incluidas las piedras, toman el número de este dado.' },
  glass: { name: 'Vitral', mark: '✧', faces: [1, 2, 3, 4, 5, 6], text: 'Vuelve multicolor los dados activos en ambas diagonales que pasan por esta casilla, incluido el Vitral.' },
  twin: { name: 'Gemelos', mark: '◈', faces: [1, 1, 2, 2, 3, 4], text: 'Dos dados en la misma casilla. El segundo tiene un punto más. Ambos puntúan y pueden entrar en los combos.' },
  steps: { name: 'Peldaño', mark: '⇵', faces: [2, 2, 3, 3, 4, 4], text: 'Reescribe su columna en escalera. Por cada casilla hacia abajo suma 1 y hacia arriba resta 1. Del 6 vuelve al 1.' },
  kiln: { name: 'Ascua', mark: '▲', faces: [1, 2, 2, 3, 3, 4], text: 'Las piedras ortogonales vecinas recuperan su color y vuelven a puntuar durante esta jugada.' },
  compass: { name: 'Rosa de los vientos', mark: '✣', faces: [1, 2, 3, 3, 4, 5], text: 'Añade +0,1× al multiplicador por cada casilla ortogonal vecina ocupada.' },
  invert: { name: 'Reverso', mark: '↔', faces: [1, 2, 3, 4, 5, 6], text: 'Invierte el número de los vecinos ortogonales (1↔6, 2↔5, 3↔4), también si son piedra, y suma +3 puntos base por cada uno.' },
  bridge: { name: 'Puente', mark: '∩', faces: [1, 2, 3, 4, 5, 6], text: 'Entre dos vecinos opuestos con el mismo número, copia ese número y suma +12 base y +0,15× al multiplicador por pareja. Si se activan las dos parejas, usa el valor de la fila.' },
  imprint: { name: 'Impronta', mark: '❖', nonNumeric: true, noColor: true, faces: ['fragile', 'double', 'gold', 'glaze:0', 'glaze:1', 'glaze:2'], text: 'No cuenta como color ni número. Desaparece al puntuar y graba en la casilla el efecto de su cara.' },
  colossus: { name: 'Coloso', mark: '✦', nonNumeric: true, faces: [15, 20, 25, 30, 35, 45], text: 'Caras altas de 15 a 45 puntos base. Nunca forma combos numéricos.' },
  mult: { name: 'Áureo', mark: '×', nonNumeric: true, faces: [15, 20, 25, 30, 35, 50], text: 'Sus caras suman de +0,15× a +0,50× al multiplicador. Nunca forma combos numéricos.' },
  pick: { name: 'Pico', mark: '⛏', nonNumeric: true, faces: ['left', 'right', 'up', 'down', 'cross', 'row'], text: 'Sin valor numérico. Al puntuar, rompe las piedras en la dirección de su cara (o una piedra adyacente si no hay ninguna) y suma +6 puntos base por piedra rota.' },
  merchant: { name: 'Mercader', mark: '◉', nonNumeric: true, faces: [1, 2, 2, 3, 3, 4], text: 'Sin valor numérico. Otorga de +1 a +4 de oro al puntuar.' },
  brush: { name: 'Brocha', mark: '🖌', nonNumeric: true, faces: ['row:0', 'row:1', 'row:2', 'row:3', 'row:rainbow', 'col:rainbow'], text: 'Sin valor numérico. Tiñe los dados activos de su fila o columna según su cara.' },
};

export function pickTargets(board, rows, cols, cell, dir) {
  const row = Math.floor(cell / cols), col = cell % cols;
  const targets = dir === 'left' ? (col > 0 ? [cell - 1] : [])
    : dir === 'right' ? (col < cols - 1 ? [cell + 1] : [])
    : dir === 'up' ? (row > 0 ? [cell - cols] : [])
    : dir === 'down' ? (row < rows - 1 ? [cell + cols] : [])
    : dir === 'cross' ? [col > 0 ? cell - 1 : -1, col < cols - 1 ? cell + 1 : -1, row > 0 ? cell - cols : -1, row < rows - 1 ? cell + cols : -1]
    : dir === 'row' ? Array.from({ length: cols }, (_, x) => row * cols + x).filter(i => i !== cell)
    : [];
  const stones = targets.filter(tCell => tCell >= 0 && board[tCell]?.stone);
  if (stones.length) return stones;
  const adj = [col > 0 ? cell - 1 : -1, col < cols - 1 ? cell + 1 : -1, row > 0 ? cell - cols : -1, row < rows - 1 ? cell + cols : -1];
  const fallback = adj.find(tCell => tCell >= 0 && board[tCell]?.stone);
  return fallback != null ? [fallback] : [];
}

export function projectBoard(state) {
  const { rows, cols } = state;
  const sources = state.board.flatMap((die, cell) => {
    if (!die || die.fixed) return [];
    const spec = die.isUnique ? state.uniques?.[die.uniqueIndex] : state.bag?.[die.id];
    return spec?.unique ? [{ die, cell, key: spec.unique }] : [];
  });
  const numberSteps = [], colorSteps = [];
  const hasGlazeCells = Array.isArray(state.cellMods) && state.cellMods.some(mod => mod?.type === 'glaze');
  if (!sources.length && !hasGlazeCells) return { board: state.board, numberSteps, colorSteps };
  const board = state.board.map(die => die ? { ...die } : null);
  const index = (row, col) => row >= 0 && row < rows && col >= 0 && col < cols ? row * cols + col : -1;
  const adjacent = (row, col) => [index(row, col - 1), index(row, col + 1), index(row - 1, col), index(row + 1, col)];
  const uniqueMeta = target => {
    const sp = target?.isUnique ? state.uniques?.[target.uniqueIndex] : state.bag?.[target?.id];
    return sp?.unique ? uniqueDice[sp.unique] : null;
  };
  const setNumber = (target, value) => {
    if (!target || uniqueMeta(target)?.nonNumeric) return;
    target.value = value;
    if (target.extra != null) target.extra = (value % 6) + 1;
    target.numberChanged = true;
  };

  for (const { die, cell, key } of sources) {
    if (key === 'twin') board[cell].extra = (die.value % 6) + 1;
    if (key !== 'bud') continue;
    let spawned = 0;
    for (const neighbor of adjacent(Math.floor(cell / cols), cell % cols)) {
      if (neighbor >= 0 && !board[neighbor]) {
        board[neighbor] = { ...die, echo: true, stone: true };
        spawned++;
      }
    }
    if (spawned) numberSteps.push({ name: uniqueDice.bud.name, points: spawned * 3, cells: [cell] });
  }

  if (hasGlazeCells) {
    state.cellMods.forEach((mod, cell) => {
      const target = board[cell];
      if (mod?.type === 'glaze' && target && !target.stone && !target.fixed) target.tint = mod.color;
    });
  }

  for (const { die, cell, key } of sources) {
    const row = Math.floor(cell / cols), col = cell % cols;
    switch (key) {
      case 'matrix':
        for (let x = 0; x < cols; x++) setNumber(board[index(row, x)], die.value);
        break;
      case 'steps':
        for (let y = 0; y < rows; y++) setNumber(board[index(y, col)], ((die.value - 1 + (y - row)) % 6 + 6) % 6 + 1);
        break;
      case 'invert': {
        let flipped = 0;
        for (const neighbor of adjacent(row, col)) {
          const target = board[neighbor];
          if (!target || uniqueMeta(target)?.nonNumeric) continue;
          target.value = 7 - target.value;
          if (target.extra != null) target.extra = 7 - target.extra;
          target.numberChanged = true;
          flipped++;
        }
        if (flipped) numberSteps.push({ name: uniqueDice.invert.name, points: flipped * 3, cells: [cell] });
        break;
      }
      case 'glass':
        board.forEach((target, at) => {
          if (target && !uniqueMeta(target)?.noColor && Math.abs(Math.floor(at / cols) - row) === Math.abs(at % cols - col)) {
            target.tintRainbow = true;
            target.tint = null;
          }
        });
        break;
      case 'kiln':
        for (const neighbor of adjacent(row, col)) if (board[neighbor]?.stone) board[neighbor].stone = false;
        break;
      case 'brush': {
        const [axis, shade] = String(die.value || '').split(':');
        const line = axis === 'row'
          ? Array.from({ length: cols }, (_, x) => index(row, x))
          : Array.from({ length: rows }, (_, y) => index(y, col));
        for (const at of line) {
          const target = board[at];
          if (!target || target.stone || uniqueMeta(target)?.noColor) continue;
          if (shade === 'rainbow') { target.tintRainbow = true; target.tint = null; }
          else { target.tint = Number(shade) || 0; target.tintRainbow = false; }
        }
        break;
      }
    }
  }

  for (const { die, cell, key } of sources) {
    const neighbors = adjacent(Math.floor(cell / cols), cell % cols);
    if (key === 'compass') {
      const occupied = neighbors.filter(neighbor => board[neighbor]);
      if (occupied.length) colorSteps.push({ name: uniqueDice[key].name, add: occupied.length * 10, cells: [cell, ...occupied] });
    } else if (key === 'mult') {
      colorSteps.push({ name: uniqueDice.mult.name, add: board[cell].value, cells: [cell] });
    } else if (key === 'pick') {
      const broken = pickTargets(board, rows, cols, cell, die.value);
      if (broken.length) numberSteps.push({ name: uniqueDice.pick.name, points: broken.length * 6, cells: [cell, ...broken] });
    } else if (key === 'bridge') {
      const opposite = [neighbors.slice(0, 2), neighbors.slice(2)].filter(([a, b]) =>
        board[a] && !uniqueMeta(board[a])?.nonNumeric && !uniqueMeta(board[b])?.nonNumeric && board[a].value === board[b]?.value);
      if (opposite.length) {
        setNumber(board[cell], board[opposite[0][0]].value);
        numberSteps.push({ name: uniqueDice[key].name, points: opposite.length * 12, cells: [cell, ...opposite.flat()] });
        colorSteps.push({ name: uniqueDice[key].name, add: opposite.length * 15, cells: [cell, ...opposite.flat()] });
      }
    }
  }
  return { board, numberSteps, colorSteps };
}
