export function neighbors({ cols, rows }, i) {
  const x = i % cols;
  const y = Math.floor(i / cols);
  return [
    x > 0 && i - 1,
    x < cols - 1 && i + 1,
    y > 0 && i - cols,
    y < rows - 1 && i + cols,
  ].filter((n) => n !== false);
}

export function boardLines({ cols, rows }) {
  const lines = [];
  for (let y = 0; y < rows; y++) lines.push({ id: `r${y}`, cells: Array.from({ length: cols }, (_, x) => y * cols + x) });
  for (let x = 0; x < cols; x++) lines.push({ id: `c${x}`, cells: Array.from({ length: rows }, (_, y) => y * cols + x) });
  return lines;
}
