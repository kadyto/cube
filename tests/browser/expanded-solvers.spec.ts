import { expect, test, type Locator } from '@playwright/test';
import { colorNames, cubeColors } from '../../shared/cube-solver';
import { expandedStickers } from '../../shared/expanded-solver';
import { createExpandedStickers, loadSolverGeometry } from '../../shared/solver-geometry';
import { ftoColors } from '../fixtures/solver-positions';

async function tapPolygonSticker(sticker: Locator) {
  const position = await sticker.evaluate((element: HTMLButtonElement) => {
    const coords = element.style.clipPath.match(/[\d.]+(?=%)/g)!.map(Number);
    const rect = element.getBoundingClientRect();
    const sum = (axis: number) =>
      coords.filter((_, i) => i % 2 === axis).reduce((a, b) => a + b, 0) /
      (coords.length / 2) /
      100;
    return { x: sum(0) * rect.width, y: sum(1) * rect.height };
  });
  await sticker.tap({ position });
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

for (const [event, name, scramble, instruction] of [
  ['444', '4×4', '2R', /capa 2.*90°/],
  ['555', '5×5', 'Rw', /capas.*90°/],
  ['666', '6×6', '3R', /capa 3.*90°/],
  ['minx', 'Megaminx', 'U F', /72°/],
  ['fto', 'FTO', 'F', /cara F 120° en sentido antihorario/],
] as const) {
  test(`${name} can paint every face and replay an entered position on mobile`, async ({
    page,
  }) => {
    const geometry = await loadSolverGeometry(event);
    const empty = createExpandedStickers(geometry);
    const scheme =
      event === 'minx'
        ? Object.fromEntries(
            geometry.faces.map((face) => [face, empty[face][geometry.drawings[face].center]!]),
          )
        : event === 'fto'
          ? ftoColors
          : cubeColors;
    const expected = expandedStickers(
      geometry.model.defaultPattern().applyAlg(scramble),
      geometry,
      scheme,
    );
    await page.goto('/#/resolver');
    const solver = page.locator('.cube-solver');
    await solver.getByRole('button', { name, exact: true }).tap();
    await expect(solver.getByRole('heading', { name: `Resolver ${name}` })).toBeVisible();
    const faceSelect = solver.getByRole('combobox', { name: 'Cara', exact: true });
    await expect(faceSelect).toHaveValue('F');
    const calculate = solver.getByRole('button', { name: 'Calcular solución' });
    await calculate.tap();
    await expect(solver.getByRole('alert')).toContainText(
      `Colorea las ${geometry.perFace * geometry.faces.length} pegatinas`,
    );
    const pickColor = solver.getByRole('group', { name: 'Colores de las pegatinas' });
    for (const face of geometry.faces) {
      await faceSelect.selectOption(face);
      const grid = solver.getByRole('group', { name: 'Dibujo del puzzle' });
      await expect(grid.locator('button[data-sticker]')).toHaveCount(geometry.perFace);
      for (const color of new Set(expected[face])) {
        if (
          !color ||
          !expected[face].some((entry, i) => entry === color && entry !== empty[face][i])
        )
          continue;
        await pickColor.getByRole('button', { name: colorNames[color], exact: true }).tap();
        for (const [i, wanted] of expected[face].entries()) {
          if (wanted !== color || wanted === empty[face][i]) continue;
          const sticker = grid.locator(`[data-sticker="${face}${i + 1}"]`);
          if (geometry.drawings[face].clips) await tapPolygonSticker(sticker);
          else await sticker.tap();
          await expect(sticker).toHaveAttribute('data-color', color);
        }
      }
    }
    const count = geometry.perFace * geometry.faces.length;
    await expect(solver.getByText(`${count} de ${count} pegatinas`)).toBeVisible();
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
    await calculate.tap();
    const current = solver.getByRole('status');
    await expect(current).toContainText(instruction, { timeout: 15000 });
    const total = await solver
      .getByRole('list', { name: 'Secuencia de giros' })
      .getByRole('listitem')
      .count();
    const next = solver.getByRole('button', { name: 'Siguiente giro' });
    await next.tap();
    await expect(solver.getByText(`Giro 1 de ${total}`)).toBeVisible();
    await solver.getByRole('button', { name: 'Giro anterior' }).tap();
    await expect(solver.getByText(`Giro 0 de ${total}`)).toBeVisible();
    for (let i = 0; i < total; i++) await next.tap();
    await expect(current).toContainText('resuelto.');
    const final = await solver
      .locator('[data-sticker]')
      .evaluateAll((tiles) =>
        Object.fromEntries(
          tiles.map((tile) => [
            (tile as HTMLElement).dataset.sticker,
            (tile as HTMLElement).dataset.color,
          ]),
        ),
      );
    for (const face of geometry.faces) {
      const values = Array.from({ length: geometry.perFace }, (_, i) => final[`${face}${i + 1}`]);
      expect(values.every((value) => value && value === values[0])).toBe(true);
    }
    await solver.getByRole('button', { name: 'Editar colores' }).tap();
    await faceSelect.selectOption('F');
    for (const [i, color] of expected.F.entries()) {
      await expect(solver.locator(`[data-sticker="F${i + 1}"]`)).toHaveAttribute(
        'data-color',
        color!,
      );
    }
  });
}
