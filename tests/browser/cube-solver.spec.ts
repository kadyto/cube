import { expect, test, type Locator } from '@playwright/test';
import { colorNames } from '../../shared/cube-solver';
import { colorCodes, sideEventPositions } from '../fixtures/solver-positions.js';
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

const cornerTargets = [
  [0.25, 0.25],
  [0.75, 0.25],
  [0.25, 0.75],
  [0.75, 0.75],
  [0.5, 0.5],
];

async function tapSticker(sticker: Locator, event: string, index: number) {
  if (event === '222') {
    await sticker.tap();
    return;
  }
  const size = await sticker.boundingBox();
  if (!size) throw new Error('Sticker is not visible');
  const [x, y] =
    event === 'skewb'
      ? cornerTargets[index]
      : [0.5, (await sticker.getAttribute('data-triangle')) === 'up' ? 0.65 : 0.35];
  await sticker.tap({ position: { x: size.width * x, y: size.height * y } });
}

test.describe('solvers for 2×2, Pyraminx and Skewb', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  for (const { event, name, faces } of sideEventPositions) {
    test(`${name} can be painted, solved and replayed by touch`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const response = await page.goto('/#/resolver');
      expect(response?.headers()['content-security-policy']).toContain("script-src 'self';");
      const solver = page.locator('.cube-solver');
      const selector = solver.getByRole('group', { name: 'Elige un puzzle' });
      await selector.getByRole('button', { name, exact: true }).tap();
      await expect(solver.getByRole('heading', { name: `Resolver ${name}` })).toBeVisible();
      const stickerCount = Object.values(faces).reduce((sum, face) => sum + face.length, 0);
      const paintCells = solver.locator('button[data-sticker]');
      await expect(paintCells).toHaveCount(stickerCount);
      const solve = solver.getByRole('button', { name: 'Calcular solución' });
      await solve.tap();
      await expect(solver.getByRole('alert')).toContainText(
        `Colorea las ${stickerCount} pegatinas`,
      );

      const byId = new Map<string, string>();
      const brushNames = solver.getByRole('group', { name: 'Colores de las pegatinas' });
      for (const [code, color] of Object.entries(colorCodes)) {
        const locations = Object.entries(faces).flatMap(([face, entries]) =>
          [...entries].flatMap((value, index) => (value === code ? [{ face, index }] : [])),
        );
        if (!locations.length) continue;
        await brushNames.getByRole('button', { name: colorNames[color], exact: true }).tap();
        for (const { face, index } of locations) {
          const id = `${face}${index + 1}`;
          const sticker = paintCells.and(solver.locator(`[data-sticker="${id}"]`));
          await tapSticker(sticker, event, index);
          await expect(sticker).toHaveAttribute('data-color', color);
          byId.set(id, color);
        }
      }
      await expect(solver.locator('[data-color="empty"]')).toHaveCount(0);
      await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);

      const worker = event === '222' ? page.waitForEvent('worker') : null;
      await solve.tap();
      await expect(solver.getByRole('heading', { name: 'Solución' })).toBeVisible();
      if (worker) {
        const script = await page.request.get((await worker).url());
        expect(script.headers()['content-security-policy']).toContain("'wasm-unsafe-eval'");
      }
      const sequence = solver.getByRole('list', { name: 'Secuencia de giros' });
      const total = await sequence.getByRole('listitem').count();
      expect(total).toBeGreaterThan(0);
      const forward = solver.getByRole('button', { name: 'Siguiente giro' });
      const back = solver.getByRole('button', { name: 'Giro anterior' });
      await expect(back).toBeDisabled();
      await forward.tap();
      await expect(solver.getByText(`Giro 1 de ${total}`)).toBeVisible();
      await back.tap();
      await expect(solver.getByText(`Giro 0 de ${total}`)).toBeVisible();

      let tipWasShown = false;
      for (let i = 0; i < total; i++) {
        const instruction = await solver.getByRole('status').innerText();
        expect(instruction).toMatch(event === '222' ? /90°|180°/ : /120°/);
        if (instruction.includes('solo la punta')) tipWasShown = true;
        await forward.tap();
      }
      if (event === 'pyram') expect(tipWasShown).toBe(true);
      await expect(forward).toBeDisabled();
      await expect(solver.getByRole('status')).toHaveText(/\bresuelto\.$/);
      for (const face of Object.keys(faces)) {
        const tiles = solver.locator(`[data-sticker^="${face}"]`);
        expect(
          new Set(
            await tiles.evaluateAll((elements) =>
              elements.map((tile) => tile.getAttribute('data-color')),
            ),
          ).size,
        ).toBe(1);
      }
      await solver.getByRole('button', { name: 'Editar colores' }).tap();
      for (const [id, color] of byId) {
        await expect(paintCells.and(solver.locator(`[data-sticker="${id}"]`))).toHaveAttribute(
          'data-color',
          color,
        );
      }
      await selector.getByRole('button', { name: '3×3', exact: true }).tap();
      await expect(solver.getByRole('heading', { name: 'Resolver 3×3' })).toBeVisible();
      await expect(paintCells).toHaveCount(54);
      expect(errors).toEqual([]);
    });
  }
});
