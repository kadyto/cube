import { expect, type Locator } from '@playwright/test';

// A real 3×3 after a single clockwise turn of the right face.
const scrambled = {
  U: 'wwgwwgwwg',
  L: 'ooooooooo',
  F: 'ggyggyggy',
  R: 'rrrrrrrrr',
  B: 'wbbwbbwbb',
  D: 'yybyybyyb',
};
const instructions = {
  w: ['Blanco', 'white'],
  o: ['Naranja', 'orange'],
  g: ['Verde', 'green'],
  r: ['Rojo', 'red'],
  b: ['Azul', 'blue'],
  y: ['Amarillo', 'yellow'],
};

export async function enterCube(solver: Locator, action: 'click' | 'tap') {
  for (const [letter, [name]] of Object.entries(instructions)) {
    await solver.getByRole('button', { name, exact: true })[action]();
    for (const [face, colors] of Object.entries(scrambled)) {
      for (const [index, color] of [...colors].entries()) {
        if (index !== 4 && color === letter) {
          await solver.locator(`[data-sticker="${face}${index + 1}"]`)[action]();
        }
      }
    }
  }
}

export async function verifySolution(solver: Locator, action: 'click' | 'tap') {
  await solver.getByRole('button', { name: 'Calcular solución' })[action]();
  await expect(solver.getByRole('heading', { name: 'Solución' })).toBeVisible();
  const sequence = solver.getByRole('list', { name: 'Secuencia de giros' });
  const total = await sequence.getByRole('listitem').count();
  expect(total).toBeGreaterThan(0);
  const forward = solver.getByRole('button', { name: 'Siguiente giro' });
  const back = solver.getByRole('button', { name: 'Giro anterior' });
  const peg = solver.locator('[data-sticker="U3"]');
  await expect(peg).toHaveAttribute('data-color', 'green');
  await expect(back).toBeDisabled();
  await forward[action]();
  await expect(solver.getByText(`Giro 1 de ${total}`)).toBeVisible();
  await back[action]();
  await expect(solver.getByText(`Giro 0 de ${total}`)).toBeVisible();
  await expect(peg).toHaveAttribute('data-color', 'green');

  for (let step = 1; step <= total; step++) await forward[action]();
  await expect(forward).toBeDisabled();
  await expect(solver.getByRole('status')).toHaveText('Cubo resuelto.');
  for (const [face, colors] of Object.entries(scrambled)) {
    const [, center] = instructions[colors[4] as keyof typeof instructions];
    await expect(solver.locator(`[data-sticker^="${face}"][data-color="${center}"]`)).toHaveCount(
      9,
    );
  }
  await solver.getByRole('button', { name: 'Editar colores' })[action]();
  await expect(peg).toHaveAttribute('data-color', 'green');
  await expect(solver.locator('button[data-sticker]')).toHaveCount(54);
}
