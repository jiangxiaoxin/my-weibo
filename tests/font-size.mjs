import assert from 'node:assert/strict'

export async function checkFontSize(page, checkDialog) {
  const settings = page.getByRole('button', { name: '设置', exact: true })
  const size = page.getByLabel('字号')
  const font = (selector) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).fontSize)
  const checkWidth = async () => {
    const overflow = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          'html, .toolbar, .tree, .scroll, .content, .settings, .actions',
        ),
      ]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.className || el.tagName),
    )
    assert.deepEqual(overflow, [])
  }
  await settings.click()
  assert.equal(await size.inputValue(), 'default')
  for (const [label, px] of [
    ['默认', 12],
    ['大', 15],
    ['超大', 18],
  ]) {
    await size.selectOption({ label })
    for (const selector of ['.preview span', '.detail .body', '.reply', '.settings select'])
      assert.equal(await font(selector), px + 'px', selector)
    assert.equal(await font('h2'), px + 1 + 'px')
    assert.equal(await font('.detail .name'), px + 2 + 'px')
    await checkDialog()
  }
  await page.locator('.dialog').screenshot({ path: 'test-results/font-settings.png' })
  await checkWidth()
  assert.ok(
    await page.locator('.dialog .content').evaluate((el) => el.scrollHeight <= el.clientHeight),
  )
  await page.getByRole('button', { name: '确定', exact: true }).click()
  await page.reload()
  await page
    .locator('.photos img')
    .first()
    .evaluate((img) => img.decode())
  assert.equal(await font('.detail .body'), '18px')
  await page.screenshot({ path: 'test-results/font-extra-large.png' })
  await checkWidth()
  assert.ok(
    await page
      .locator('.folder span')
      .first()
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  )
  await page.locator('.photos button').first().click()
  await page.locator('.viewer img').evaluate((img) => img.decode())
  assert.ok(await page.locator('.viewer').evaluate((el) => el.scrollHeight <= el.clientHeight))
  await page.keyboard.press('Escape')
  await page.locator('.viewer').waitFor({ state: 'detached' })
  await page.getByRole('button', { name: '发微博', exact: true }).click()
  assert.equal(await font('textarea'), '18px')
  await checkWidth()
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await settings.click()
  assert.equal(await size.inputValue(), 'extra-large')
  await size.selectOption({ label: '默认' })
  await page.getByRole('button', { name: '确定', exact: true }).click()
  assert.equal(await font('.detail .body'), '12px')
  console.log('Font sizes, persistence and minimum window layout passed')
}
