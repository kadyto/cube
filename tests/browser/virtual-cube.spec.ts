import { createHash } from 'node:crypto';
import { expect, test, type CDPSession, type Locator } from '@playwright/test';
import type { Face } from '../../shared/cube-solver';
import { rotate, type VirtualEvent, type VirtualMoveName } from '../../shared/virtual-cube';
import { puzzleGeometry } from '../../src/virtual-cube/puzzleGeometry';
import { projectSticker } from '../../src/virtual-cube/puzzleScene';

async function pixels(canvas: Locator) {
  const image = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  return createHash('sha256').update(image).digest('hex');
}

function facelet(event: VirtualEvent, face: Face, index: number) {
  return puzzleGeometry[event].surfaces.find(
    (surface) => surface.sticker?.face === face && surface.sticker.index === index,
  )!.sticker!;
}

test('virtual square cubes show yellow above and white below', async ({ page }) => {
  await page.goto('/#/cubo-virtual');
  const cube = page.locator('.virtual-cube');
  await cube.getByRole('button', { name: 'Algoritmo propio' }).click();
  const canvas = cube.getByLabel('Cubo 3D', { exact: true });
  const camera = cube.getByRole('button', { name: 'Mover vista', exact: true });

  for (const [event, name, index] of [
    ['333', '3×3', 4],
    ['222', '2×2', 3],
  ] as const) {
    await cube.getByRole('button', { name, exact: true }).click();
    await expect(canvas).toBeVisible();
    const view = puzzleGeometry[event].camera;
    const { width, height } = (await canvas.boundingBox())!;
    const readSticker = (face: Face, pitch: number) => {
      const point = projectSticker(width, height, { ...view, pitch }, facelet(event, face, index));
      return canvas.evaluate((element: HTMLCanvasElement, { x, y }) => {
        const px = Math.round((x * element.width) / element.clientWidth);
        const py = Math.round((y * element.height) / element.clientHeight);
        return Array.from(element.getContext('2d')!.getImageData(px, py, 1, 1).data);
      }, point);
    };

    const [red, green, blue, alpha] = await readSticker('U', view.pitch);
    expect(alpha).toBe(255);
    expect(red - blue).toBeGreaterThan(100);
    expect(green - blue).toBeGreaterThan(100);

    for (let step = 0; step < 5; step++) await camera.press('ArrowDown');
    const [r, g, b, opacity] = await readSticker('D', view.pitch - 5 * 0.24);
    expect(opacity).toBe(255);
    expect(Math.min(r, g, b)).toBeGreaterThan(175);
  }
});

async function touchDrag(
  touch: CDPSession,
  start: { x: number; y: number },
  move: { x: number; y: number },
) {
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  for (const step of [0.27, 0.6, 1]) {
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: start.x + move.x * step, y: start.y + move.y * step }],
    });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function touchTurn(
  touch: CDPSession,
  canvas: Locator,
  event: VirtualEvent,
  face: Face,
  index: number,
  name: VirtualMoveName,
) {
  await canvas.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await canvas.boundingBox())!;
  const puzzle = puzzleGeometry[event];
  const sticker = facelet(event, face, index);
  const start = projectSticker(width, height, puzzle.camera, sticker);
  const after = projectSticker(width, height, puzzle.camera, {
    center: rotate(sticker.center, puzzle.motions[name]!.axis, 0.02),
  });
  const dx = after.x - start.x;
  const dy = after.y - start.y;
  const factor = 52 / Math.hypot(dx, dy);
  await touchDrag(
    touch,
    { x: x + start.x, y: y + start.y },
    {
      x: dx * factor,
      y: dy * factor,
    },
  );
}

test('virtual cube separates mouse perspective controls from piece turns', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Cubo virtual' }).click();
  await expect(page).toHaveURL(/#\/cubo-virtual$/);
  const cube = page.locator('.virtual-cube');
  await expect(cube.getByLabel('Mezcla actual')).not.toBeEmpty();
  const canvas = cube.getByLabel('Cubo 3D', { exact: true });
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const startingView = await pixels(canvas);
  await page.mouse.move(box.x + 12, box.y + 16);
  await page.mouse.down();
  await page.mouse.move(box.x + 85, box.y + 35, { steps: 6 });
  await page.mouse.up();
  expect(await pixels(canvas)).toBe(startingView);
  const camera = cube.getByRole('button', { name: 'Mover vista', exact: true });
  const handle = (await camera.boundingBox())!;
  const grip = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 };
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move(grip.x - 66, grip.y + 33, { steps: 6 });
  await page.mouse.up();
  expect(await pixels(canvas)).not.toBe(startingView);
  await expect(cube.getByText('0 giros', { exact: true })).toBeVisible();
  await expect(cube.getByLabel('Tiempo de práctica')).toHaveText('0.00');
  await cube.getByRole('button', { name: 'Centrar vista' }).click();
  expect(await pixels(canvas)).toBe(startingView);

  await cube.getByRole('button', { name: 'Algoritmo propio' }).click();
  const field = cube.getByRole('textbox', { name: 'Tu algoritmo' });
  const prepare = cube.getByRole('button', { name: 'Preparar algoritmo' });
  await field.fill('R Q');
  await prepare.click();
  await expect(cube.getByRole('alert')).toContainText('Revisa la notación');
  await field.fill('R');
  await prepare.click();
  await expect(cube.getByLabel('Algoritmo en práctica')).toHaveText('R');
  await canvas.scrollIntoViewIfNeeded();
  const view = (await canvas.boundingBox())!;
  const start = projectSticker(
    view.width,
    view.height,
    puzzleGeometry['333'].camera,
    facelet('333', 'F', 5),
  );
  const prepared = await pixels(canvas);
  await page.mouse.move(view.x + start.x, view.y + start.y);
  await page.mouse.down();
  await page.mouse.move(view.x + start.x, view.y + start.y - 54, { steps: 7 });
  await page.mouse.up();
  await expect(cube.getByText('Cubo resuelto.', { exact: true })).toBeVisible();
  await expect(cube.getByText('1 giro', { exact: true })).toBeVisible();
  const clock = cube.getByLabel('Tiempo de práctica');
  const finishedTime = await clock.textContent();
  expect(finishedTime).not.toBe('0.00');
  await cube.getByRole('button', { name: 'Deshacer' }).click();
  await expect(cube.getByText('Cubo resuelto.', { exact: true })).toHaveCount(0);
  await expect.poll(() => pixels(canvas)).toBe(prepared);
  await cube.getByRole('button', { name: 'Repetir algoritmo' }).click();
  await expect(clock).toHaveText('0.00');
  await cube.getByRole('checkbox', { name: 'Cronómetro' }).uncheck();
  await expect(clock).toHaveCount(0);
});

test.describe('mobile virtual cube', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('the case catalogue and a touch drag through the middle layer work in the anonymous view', async ({
    page,
    context,
  }) => {
    const requests: string[] = [];
    page.on('request', (request) => requests.push(new URL(request.url()).pathname));
    await page.goto('/?caso=oll-01#/cubo-virtual');
    const cube = page.locator('.virtual-cube');
    const group = cube.getByRole('combobox', { name: 'Grupo', exact: true });
    const cases = cube.getByRole('combobox', { name: 'Caso', exact: true });
    await expect(group).toHaveValue('oll');
    await expect(cases).toHaveValue('oll-01');
    const show = cube.getByRole('button', { name: 'Ver algoritmo', exact: true });
    await show.tap();
    await expect(cube.getByLabel('Algoritmo del caso')).toBeVisible();
    await cube.getByRole('button', { name: 'Repetir caso' }).tap();
    await expect(cube.getByLabel('Algoritmo del caso')).toHaveCount(0);
    await group.selectOption('pll');
    await expect(cases.locator('option')).toHaveCount(21);
    await group.selectOption('f2l');
    await expect(cases.locator('option')).toHaveCount(41);

    await cube.getByRole('button', { name: 'Algoritmo propio' }).tap();
    await cube.getByRole('textbox', { name: 'Tu algoritmo' }).fill('M');
    await cube.getByRole('button', { name: 'Preparar algoritmo' }).tap();
    const canvas = cube.getByLabel('Cubo 3D', { exact: true });
    await canvas.scrollIntoViewIfNeeded();
    const touch = await context.newCDPSession(page);
    await touchTurn(touch, canvas, '333', 'F', 4, 'M');
    await expect(cube.getByText('Cubo resuelto.', { exact: true })).toBeVisible();
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
    expect(requests.some((path) => /^\/api\/(solves|profile|scramble|login)\b/.test(path))).toBe(
      false,
    );
  });

  test('2×2 uses its own cases, scrambles and touch twists', async ({ page, context }) => {
    await page.goto('/?caso=eg2-01#/cubo-virtual');
    const cube = page.locator('.virtual-cube');
    await expect(cube.getByRole('button', { name: '2×2', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const group = cube.getByRole('combobox', { name: 'Grupo', exact: true });
    await expect(group).toHaveValue('eg2');
    await group.selectOption('cll');
    await expect(
      cube.getByRole('combobox', { name: 'Caso', exact: true }).locator('option'),
    ).toHaveCount(42);
    await cube.getByRole('button', { name: 'Mezcla completa' }).tap();
    await expect(cube.getByLabel('Mezcla actual')).not.toBeEmpty();

    await cube.getByRole('button', { name: 'Algoritmo propio' }).tap();
    await cube.getByRole('textbox', { name: 'Tu algoritmo' }).fill('R');
    await cube.getByRole('button', { name: 'Preparar algoritmo' }).tap();
    const canvas = cube.getByLabel('Cubo 3D', { exact: true });
    const touch = await context.newCDPSession(page);
    await touchTurn(touch, canvas, '222', 'F', 1, 'R');
    await expect(cube.getByText('Cubo resuelto.', { exact: true })).toBeVisible();
    await cube.getByRole('button', { name: 'Repetir algoritmo' }).tap();
    await expect(cube.getByLabel('Tiempo de práctica')).toHaveText('0.00');
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
  });

  test('Pyraminx distinguishes the camera, a full layer and a tip during touch practice', async ({
    page,
    context,
  }) => {
    await page.goto('/?caso=l4e-01#/cubo-virtual');
    const cube = page.locator('.virtual-cube');
    await expect(cube.getByRole('button', { name: 'Pyraminx', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(cube.getByRole('combobox', { name: 'Grupo', exact: true })).toHaveValue('l4e');
    await cube.getByRole('button', { name: 'Mezcla completa' }).tap();
    await expect(cube.getByLabel('Mezcla actual')).not.toBeEmpty();
    const canvas = cube.getByLabel('Pyraminx 3D', { exact: true });
    const touch = await context.newCDPSession(page);
    const camera = cube.getByRole('button', { name: 'Mover vista', exact: true });
    await camera.scrollIntoViewIfNeeded();
    const rect = (await camera.boundingBox())!;
    const startingView = await pixels(canvas);
    await touchDrag(
      touch,
      { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
      { x: -55, y: 25 },
    );
    expect(await pixels(canvas)).not.toBe(startingView);
    await expect(cube.getByText('0 giros', { exact: true })).toBeVisible();
    await cube.getByRole('button', { name: 'Centrar vista' }).tap();
    expect(await pixels(canvas)).toBe(startingView);

    await cube.getByRole('button', { name: 'Algoritmo propio' }).tap();
    await cube.getByRole('textbox', { name: 'Tu algoritmo' }).fill('U u');
    await cube.getByRole('button', { name: 'Preparar algoritmo' }).tap();
    await touchTurn(touch, canvas, 'pyram', 'F', 2, 'U');
    await expect(cube.getByText('1 giro', { exact: true })).toBeVisible();
    await expect(cube.getByText('Pyraminx resuelto.', { exact: true })).toHaveCount(0);
    await touchTurn(touch, canvas, 'pyram', 'F', 0, 'u');
    await expect(cube.getByText('Pyraminx resuelto.', { exact: true })).toBeVisible();
    await expect(cube.getByText('2 giros', { exact: true })).toBeVisible();
  });
});
