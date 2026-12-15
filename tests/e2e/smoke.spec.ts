import { expect, test } from '@playwright/test'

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
