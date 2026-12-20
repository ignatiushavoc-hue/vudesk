import { expect, test } from '@playwright/test'

const viewports = [
  [320, 640], [390, 844], [768, 1024], [844, 390],
  [1280, 800], [1440, 900], [1920, 1080], [640, 450],
] as const

for (const [width, height] of viewports) {
  test(`landing layout at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /Find IMVU creators.*Find creative work/i })).toBeVisible()
    const bounds = await page.locator('.site-header, .landing > section').evaluateAll(elements =>
      elements.map(element => {
        const rect = element.getBoundingClientRect()
        return { left: rect.left, right: rect.right }
      }))
    for (const rect of bounds) {
      expect(rect.left).toBeGreaterThanOrEqual(-1)
      expect(rect.right).toBeLessThanOrEqual(width + 1)
    }
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }))
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1)
  })
}

test('category select supports keyboard navigation and Escape', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#jobs')
  const trigger = page.getByRole('button', { name: 'All categories' })
  await trigger.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(trigger).toBeFocused()
})
