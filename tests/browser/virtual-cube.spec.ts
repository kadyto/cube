import { expect, test, type Locator } from '@playwright/test';
import { initialCamera, projectSticker } from '../../src/virtual-cube/cubeScene';

const pixels = (canvas: Locator) =>
  canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());

test('virtual cube opens from navigation, orbits, and solves an entered algorithm by mouse', async ({
  page,
}) => {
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
  expect(await pixels(canvas)).not.toBe(startingView);
  await expect(cube.getByText('0 giros', { exact: true })).toBeVisible();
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
  const start = projectSticker(view.width, view.height, initialCamera, {
    face: 'F',
    position: [1, 0, 1],
  });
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
    const rect = (await canvas.boundingBox())!;
    const start = projectSticker(rect.width, rect.height, initialCamera, {
      face: 'F',
      position: [0, 0, 1],
    });
    const touch = await context.newCDPSession(page);
    const point = { x: rect.x + start.x, y: rect.y + start.y };
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    for (const amount of [15, 32, 54]) {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: point.x, y: point.y + amount }],
      });
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(cube.getByText('Cubo resuelto.', { exact: true })).toBeVisible();
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', 390);
    expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
    expect(requests.some((path) => /^\/api\/(solves|profile|scramble|login)\b/.test(path))).toBe(
      false,
    );
  });
});
