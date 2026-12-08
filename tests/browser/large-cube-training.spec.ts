import { expect, test } from '@playwright/test';

test('private training saves times with the matching scramble and event', async ({ page }) => {
  const login = await page.request.post('/api/login', {
    headers: { 'X-Cube-Request': '1' },
    data: { password: 'a' },
  });
  expect(login.ok()).toBe(true);
  await page.goto('/#/entrenar');
  await expect(page.getByRole('heading', { name: 'Hora de resolver.' })).toBeVisible();
  for (const [event, puzzle, time] of [
    ['444', '4×4×4', '43.26'],
    ['555', '5×5×5', '65.44'],
    ['666', '6×6×6', '156.22'],
    ['minx', 'Megaminx', '125.48'],
    ['sq1', 'Square-1', '35.22'],
    ['fto', 'FTO', '72.26'],
  ]) {
    await page
      .getByRole('group', { name: 'Elige un puzzle' })
      .getByRole('button', { name: new RegExp(`^${puzzle}`) })
      .click();
    const diagram = page.locator('.scramble-picture');
    await expect(diagram).toHaveAttribute('data-event', event);
    await expect(diagram).toHaveAttribute('data-state', 'ready', { timeout: 15000 });
    const scramble = await page.getByLabel('Mezcla actual').textContent();
    await page.getByRole('button', { name: 'A mano', exact: true }).click();
    await page.getByLabel('Tu tiempo, con tu cronómetro').fill(time);
    await page.getByRole('button', { name: 'Guardar tiempo', exact: true }).click();
    await expect(page.locator('.timer-footer')).toContainText('guardado en privado');
    const response = await page.request.get('/api/export');
    expect((await response.json()).solves).toContainEqual(
      expect.objectContaining({
        event,
        scramble,
        timeCs: Math.round(Number(time) * 100),
        source: 'manual',
      }),
    );
  }
});
