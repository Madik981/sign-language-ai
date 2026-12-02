import { randomUUID } from 'node:crypto';
import { expect, test as base } from '@playwright/test';

const clientHeaders = { 'X-Signa-Client': 'web' };

const test = base.extend({
  account: async ({ request }, use) => {
    const credentials = {
      email: `e2e-history-${randomUUID()}@example.test`,
      password: randomUUID(),
    };
    // This API request context owns its own cookie jar. The page starts signed out.
    const registration = await request.post('/api/auth/register', {
      headers: clientHeaders,
      data: { ...credentials, display_name: 'History browser test' },
    });
    expect(registration.status(), 'Create an isolated test account').toBe(201);

    try {
      await use(credentials);
    } finally {
      const removal = await request.delete('/api/account', { headers: clientHeaders });
      expect(removal.status(), 'Remove the test account and its data').toBe(200);
    }
  },
});

test('signed-in user can save, edit and delete a history entry', async ({ page, account }) => {
  const originalText = 'Здравствуйте! Это браузерный тест.';
  const editedText = 'Исправленное сообщение для браузерного теста.';
  const main = page.getByRole('main');

  await test.step('Sign in through the browser', async () => {
    await page.goto('/translate');
    await page.getByRole('button', { name: 'Войти', exact: true }).click();
    const login = page.getByRole('dialog', { name: 'Рады видеть вас' });
    await login.getByLabel('Электронная почта').fill(account.email);
    await login.getByLabel(/^Пароль/).fill(account.password);
    await login.getByRole('button', { name: 'Войти', exact: true }).click();
    await expect(login).toBeHidden();
    await expect(page.getByRole('button', { name: 'Меню аккаунта' })).toBeVisible();
  });

  await test.step('Opt in to history from its default off state', async () => {
    await main.getByRole('link', { name: 'История выключена', exact: true }).click();
    const historyPreference = main.getByRole('checkbox', { name: /Сохранять историю/ });
    await expect(historyPreference).toBeVisible();
    await expect(historyPreference).not.toBeChecked();
    await historyPreference.click();
    await expect(historyPreference).toBeChecked();
    const navigation = page.getByRole('navigation', { name: 'Главная навигация' });
    await navigation.getByRole('link', { name: /^Переводчик/ }).click();
    await expect(main.getByRole('link', { name: 'История включена', exact: true })).toBeVisible();
  });

  const entries = main.getByRole('article');
  const original = entries.filter({ has: page.getByText(originalText, { exact: true }) });
  const edited = entries.filter({ has: page.getByText(editedText, { exact: true }) });

  await test.step('Save a manual message and find it in history', async () => {
    await main.getByRole('textbox', { name: 'Текст для собеседника' }).fill(originalText);
    await main.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Сообщение сохранено в истории' }),
    ).toBeVisible();
    await main.getByRole('link', { name: 'История', exact: true }).click();
    await expect(original.getByText(originalText, { exact: true })).toBeVisible();
  });

  await test.step('Edit the saved message', async () => {
    await original.getByRole('button', { name: 'Изменить', exact: true }).click();
    const edit = page.getByRole('dialog', { name: 'Изменить сообщение' });
    const editor = edit.getByRole('textbox', { name: 'Текст сообщения' });
    await expect(editor).toHaveValue(originalText);
    await editor.fill(editedText);
    await edit.getByRole('button', { name: 'Сохранить изменения' }).click();
    await expect(edited.getByText(editedText, { exact: true })).toBeVisible();
    await expect(original).toHaveCount(0);
  });

  const emptyHistory = main.getByRole('heading', { name: 'Пока чистый лист' });
  await test.step('Confirm deletion of that entry', async () => {
    await edited.getByRole('button', { name: 'Удалить', exact: true }).click();
    const confirmation = page.getByRole('dialog', { name: 'Удалить сообщение?' });
    await confirmation.getByRole('button', { name: 'Удалить', exact: true }).click();
    await expect(confirmation).toBeHidden();
    await expect(emptyHistory).toBeVisible();
    await expect(entries).toHaveCount(0);
  });

  await test.step('Reload and verify that history is still empty', async () => {
    const historyFetched = page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        new URL(response.url()).pathname === '/api/translation-results',
    );
    await page.reload();
    const history = await historyFetched;
    expect(history.status()).toBe(200);
    expect(await history.json()).toMatchObject({ total: 0, items: [] });
    await expect(emptyHistory).toBeVisible();
    await expect(entries).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Меню аккаунта' })).toBeVisible();
  });
});
