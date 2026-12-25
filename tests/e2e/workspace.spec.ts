import { expect, test } from '@playwright/test'

test('the logo expands the rail and account access stays on the current page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Expand navigation' }).click()
  await expect(page.locator('.workspace-sidebar').getByRole('navigation', { name: 'Explore workspace' })).toBeVisible()
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: 'Account access' })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByRole('heading', { name: 'Sign in to VUDesk' })).toBeVisible()
  await drawer.getByRole('tab', { name: 'Create account' }).click()
  await expect(drawer.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer).toHaveCount(0)
  await expect(page.getByRole('heading', { name: /Find IMVU creators.*Find creative work/i })).toBeVisible()
})

test('phone navigation opens as a drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open navigation' }).click()
  const drawer = page.getByRole('dialog', { name: 'Workspace navigation' })
  await expect(drawer).toBeVisible()
  await drawer.getByRole('link', { name: 'Find jobs' }).click()
  await expect(drawer).toHaveCount(0)
  await expect(page).toHaveURL(/\/jobs$/)
})
