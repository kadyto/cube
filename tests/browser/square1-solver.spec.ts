import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('Square-1 copies a shape on touch and replays its solution', async ({ page }) => {
  await page.goto('/#/resolver');
  const solver = page.locator('.cube-solver');
  await solver.getByRole('button', { name: 'Square-1', exact: true }).tap();
  await expect(solver.getByRole('heading', { name: 'Resolver Square-1' })).toBeVisible();
  const calculate = solver.getByRole('button', { name: 'Calcular solución' });
  await calculate.tap();
  await expect(solver.getByRole('alert')).toContainText('Coloca las 16 piezas');

  const piece = (id: number) => solver.locator(`button[data-piece="${id}"]`);
  const undo = solver.getByRole('button', { name: 'Quitar última pieza' });
  await piece(5).tap();
  await expect(piece(5)).toBeDisabled();
  await undo.tap();
  await expect(piece(5)).toBeEnabled();

  // (0, 2) / (2, -1). Both starting corners cross the diagram's zero angle.
  await solver.getByRole('button', { name: 'Ajustar capa superior +30°' }).tap();
  for (const id of [10, 0, 1, 2, 3, 15, 8, 9]) await piece(id).tap();
  await solver.getByRole('button', { name: 'Ajustar capa inferior +30°' }).tap();
  for (const id of [5, 6, 7, 11, 12, 13, 14, 4]) await piece(id).tap();
  await solver.getByRole('button', { name: 'Girada', exact: true }).tap();
  await expect(solver.getByText('16 de 16 piezas')).toBeVisible();
  await expect(solver.getByRole('img', { name: 'Franja central girada' })).toBeVisible();
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);

  const upper = solver.getByRole('img', { name: 'Capa superior' });
  await expect(upper.locator('[data-slot="1"]')).toHaveAttribute('data-piece', '10');
  await calculate.tap();
  await expect(solver.getByRole('heading', { name: 'Solución' })).toBeVisible();
  const forward = solver.getByRole('button', { name: 'Siguiente giro' });
  await forward.tap();
  await solver.getByRole('button', { name: 'Giro anterior' }).tap();
  await expect(upper.locator('[data-slot="1"]')).toHaveAttribute('data-piece', '10');

  const moves = solver.getByRole('list', { name: 'Secuencia de giros' }).getByRole('listitem');
  await expect(moves.filter({ hasText: /^\/$/ })).toHaveCount(1);
  for (let i = 0, total = await moves.count(); i < total; i++) await forward.tap();
  await expect(solver.getByRole('status')).toHaveText('Square-1 resuelto.');
  await expect(solver.getByRole('img', { name: 'Franja central alineada' })).toBeVisible();
  await expect(upper.locator('g[data-piece] > polygon:first-child[data-color=yellow]')).toHaveCount(
    8,
  );
  await expect(
    solver
      .getByRole('img', { name: 'Capa inferior' })
      .locator('g[data-piece] > polygon:first-child[data-color=white]'),
  ).toHaveCount(8);
  await solver.getByRole('button', { name: 'Editar posición' }).tap();
  await expect(solver.getByRole('img', { name: 'Franja central girada' })).toBeVisible();
  await expect(upper.locator('[data-slot="1"]')).toHaveAttribute('data-piece', '10');
});
