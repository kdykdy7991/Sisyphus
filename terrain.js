// Project a regular grid through three Gaussian ridges into an isometric landscape.
export function terrain(canvas) {
  const w = 700,
    h = 300,
    dpr = 2;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);
  const bump = (x, y, a, b, s, t) =>
    Math.exp(-((x - a) ** 2 / s + (y - b) ** 2 / t));
  function point(x, y) {
    const z =
      125 * bump(x, y, 0.14, -0.15, 0.1, 0.21) +
      76 * bump(x, y, -0.5, 0.05, 0.08, 0.15) +
      57 * bump(x, y, 0.67, 0.21, 0.08, 0.09);
    return [
      405 + 205 * x + 119 * y,
      200 + 39 * x - 67 * y - z + 2 * Math.sin(x * 14 + y * 7),
    ];
  }
  for (let i = 0; i <= 60; i++)
    for (let j = 0; j <= 46; j++) {
      const x = i / 30 - 1,
        y = j / 23 - 1,
        p = point(x, y),
        a = point(x + 1 / 30, y),
        b = point(x, y + 1 / 23),
        edge = Math.min(1, (1.05 - Math.abs(x)) * 3, (1.05 - Math.abs(y)) * 3);
      c.strokeStyle = "rgba(165,125,255," + 0.48 * edge + ")";
      c.lineWidth = 0.65;
      c.beginPath();
      c.moveTo(...a);
      c.lineTo(...p);
      c.lineTo(...b);
      c.stroke();
      if (i % 5 === 0 && j % 4 === 0) {
        c.fillStyle = "#c4aaff";
        c.fillRect(...p, 1.6, 1.6);
      }
    }
  for (let i = 0; i < 46; i++) {
    let x = ((i * 193) % 650) + 25,
      y = (i * 97) % 280;
    c.fillStyle = i % 4 ? "#665681" : "#b399f0";
    c.fillRect(x, y, i % 4 ? 1 : 2, 1.5);
  }
}
