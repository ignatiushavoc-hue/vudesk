import { expect, test } from '@playwright/test'

test('landing page opens discovery destinations', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Find IMVU creators\. Find creative work\./i })).toBeVisible()
  await page.getByRole('button', { name: 'Find creators', exact: true }).first().click()
  await expect(page).toHaveURL(/\/creators$/)
  await expect(page.getByRole('heading', { name: 'Find the right creative.' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: /Find IMVU creators.*Find creative work/i })).toBeVisible()
  await page.getByRole('button', { name: 'Find creators', exact: true }).first().click()
  if ((page.viewportSize()?.width ?? 1440) < 768) {
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await page.getByRole('dialog', { name: 'Workspace navigation' }).getByRole('link', { name: 'Home', exact: true }).click()
  } else {
    await page.getByRole('link', { name: 'Home', exact: true }).click()
  }
  await expect(page).toHaveURL(/\/$/)
})

test('the application renders instead of showing a blank screen', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))

  const response = await page.goto('/')
  expect(response?.ok()).toBeTruthy()
  await expect(page.locator('#root')).not.toBeEmpty()
  await expect(page.locator('body')).toContainText(/VUDesk/i)
  await expect(page).toHaveTitle(/VUDesk/i)
  expect(pageErrors, 'uncaught browser errors').toEqual([])
})

test('the page does not overflow horizontally on a phone-sized viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.locator('#root')).not.toBeEmpty()

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }))
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1)
})

test('a direct portfolio link restores the page and prompts signed-out visitors to sign in', async ({ page }) => {
  await page.goto('/portfolio')
  await expect(page.getByText('Sign in to manage your portfolio', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/portfolio$/)
})

test('signed-out visitors get a sign-in prompt on the applications deep link', async ({ page }) => {
  await page.goto('/applications')
  await expect(page.getByText('Sign in to view your applications', { exact: true })).toBeVisible()
})

test('signed-out visitors get a sign-in prompt on the messages deep link', async ({ browser }) => {
  const page = await browser.newPage()
  await page.goto('/messages')
  await expect(page.getByText('Sign in to view your messages', { exact: true })).toBeVisible()
  await page.close()
})
