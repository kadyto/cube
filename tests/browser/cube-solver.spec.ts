import { expect, test } from '@playwright/test';
import { enterCube, verifySolution } from './cube-solver.helpers';

test('the public Cube resolver validates the entered colors and solves step by step', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Navegación principal' })
    .getByRole('button', { name: 'Resolver' })
    .click();
  await expect(page).toHaveURL(/#\/resolver$/);
  const solver = page.locator('.cube-solver');
  await expect(solver.getByRole('heading', { name: 'Resolver 3×3' })).toBeVisible();
  await solver.getByRole('button', { name: 'Calcular solución' }).press('Enter');
  await expect(solver.getByRole('alert')).toContainText('Colorea las 54 pegatinas');
  await enterCube(solver, 'click');
  await verifySolution(solver, 'click');
  await solver.getByRole('button', { name: 'Borrar pegatina' }).click();
  await solver.locator('[data-sticker="U3"]').click();
  await expect(solver.locator('[data-sticker="U3"]')).toHaveAttribute('data-color', 'empty');
  await solver.getByRole('button', { name: 'Reiniciar colores' }).click();
  await expect(solver.locator('[data-color="empty"]')).toHaveCount(48);
  await page.reload();
  await expect(solver.getByRole('heading', { name: 'Resolver 3×3' })).toBeVisible();
  expect(errors).toEqual([]);
});
