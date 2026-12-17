import Axe from '@axe-core/playwright'
import { expect, test, type Browser, type Page } from '@playwright/test'

/** A separate browser profile: its own storage, like another phone. */
async function phone(browser: Browser, problems: string[]) {
  const page = await (await browser.newContext()).newPage()
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()) }); page.on('pageerror', (e) => problems.push(String(e)))
  await page.goto('/')
  return page
}
const tab = (p: Page, name: string) => p.getByRole('navigation').getByRole('button', { name }).click()
const asText = async (p: Page) => { await p.getByText('As text').click(); return p.getByRole('textbox', { name: 'As text' }).inputValue() }
const paste = async (p: Page, text: string) => { const box = p.getByRole('textbox', { name: 'Paste a text' }); if (!(await box.isVisible())) await p.getByText('Paste a text').click(); await box.fill(text); await p.getByRole('button', { name: 'Use it' }).click() }
async function give(from: Page, to: Page) {
  await tab(from, 'Exchange')
  const wait = from.waitForEvent('download'); await from.getByRole('button', { name: 'Send as a file' }).click()
  const file = await (await wait).path()
  if (await to.getByRole('navigation').isVisible()) { await tab(to, 'Exchange'); await to.getByRole('button', { name: 'Take changes' }).click() }
  await to.getByLabel('Open a file').setInputFiles({ name: 'x.patrolbook', mimeType: 'application/octet-stream', buffer: (await import('node:fs')).readFileSync(file) })
  await expect(to.getByRole('status').or(to.getByRole('navigation')).first()).toBeVisible()
}
const close = async (p: Page) => { const b = p.getByRole('button', { name: 'Close' }); if (await b.isVisible()) await b.click() }
async function note(p: Page, child: string, text: string) { await tab(p, 'Children'); await p.getByRole('button', { name: child }).click(); await p.getByLabel('Allergies').fill(text); await p.getByRole('button', { name: 'Save' }).click(); await expect(p.getByRole('dialog')).toHaveCount(0) }

test('three phones, no network between them', async ({ browser }) => {
  const problems: string[] = [], amal = await phone(browser, problems)
  await amal.getByRole('button', { name: 'Start a group' }).click()
  await amal.getByLabel('Name of the group').fill('Wolves'); await amal.getByLabel('Your name').fill('Amal'); await amal.getByRole('button', { name: 'Start' }).click()
  const recovery = (await amal.getByTestId('recovery').locator('span').allTextContents()).join('-')
  expect(recovery).toHaveLength(63)
  await amal.getByRole('button', { name: 'I wrote it down' }).click()
  await tab(amal, 'Children'); await amal.getByRole('button', { name: 'Add a child' }).click()
  await amal.getByLabel('Name').fill('Sami'); await amal.getByLabel('Patrol').fill('Owls'); await amal.getByRole('button', { name: 'Save' }).click()

  // Badr joins as a leader, Chadi as an assistant.
  const joined: Page[] = []
  for (const [name, role] of [['Badr', 'As a leader'], ['Chadi', 'As an assistant']] as const) {
    const p = await phone(browser, problems); joined.push(p)
    await p.getByRole('button', { name: 'Join a group' }).click(); await p.getByLabel('Your name').fill(name); await p.getByRole('button', { name: 'Next' }).click()
    const card = await asText(p)
    await tab(amal, 'Exchange'); await amal.getByRole('button', { name: 'Take changes' }).click(); await paste(amal, card)
    await amal.getByRole('button', { name: role }).click()
    const invite = await asText(amal); await close(amal)
    await paste(p, invite); await expect(p.getByText('Invitation accepted')).toBeVisible()
    await give(amal, p); await expect(p.getByText('Wolves')).toBeVisible()
  }
  const [badr, chadi] = joined as [Page, Page]

  // Both leaders write an allergy note without knowing about each other.
  await note(amal, 'Sami', 'Peanuts'); await note(badr, 'Sami', 'None known')
  await give(badr, amal); await expect(amal.getByText(/new changes from Badr/)).toBeVisible(); await close(amal)
  await tab(amal, 'Headcount'); await expect(amal.getByText('1 medical notes disagree')).toBeVisible()
  await tab(amal, 'Children'); await amal.getByRole('button', { name: /Sami.*Notes disagree/ }).click()
  await expect(amal.getByText('Peanuts', { exact: true })).toBeVisible(); await expect(amal.getByText('None known', { exact: true })).toBeVisible()
  await amal.locator('.version', { hasText: 'Peanuts' }).getByRole('button', { name: 'Keep this one' }).click()
  await expect(amal.getByText('which note is right')).toHaveCount(0); await close(amal)

  // The assistant learns that there is a note, not what it says, and can count.
  await give(amal, chadi); await close(chadi); await tab(chadi, 'Children'); await chadi.getByRole('button', { name: /Sami/ }).click()
  await expect(chadi.getByText('There is a note about: allergies')).toBeVisible(); expect(await chadi.content()).not.toContain('Peanuts'); await close(chadi)
  await tab(chadi, 'Headcount'); await chadi.getByRole('button', { name: 'New headcount' }).click(); await chadi.getByRole('button', { name: 'Sami' }).click()
  await expect(chadi.getByText('All here')).toBeVisible()
  await give(chadi, amal); await close(amal); await tab(amal, 'Headcount'); await expect(amal.getByText('All here')).toBeVisible()

  // Amal's phone is lost. A new phone, the paper and Badr are enough.
  await give(amal, badr); await close(badr)
  const spare = await phone(browser, problems); await spare.getByRole('button', { name: 'I have a recovery code' }).click()
  await spare.getByLabel('Recovery code').fill(recovery.replace(/.$/, (c) => (c === '7' ? '8' : '7'))); await spare.getByRole('button', { name: 'Next' }).click(); await expect(spare.getByText('This code has a mistake')).toBeVisible()
  await spare.getByLabel('Recovery code').fill(recovery); await spare.getByRole('button', { name: 'Next' }).click()
  await badr.getByRole('button', { name: 'Show the invitation' }).click(); await paste(spare, await asText(badr)); await close(badr); await give(badr, spare)
  await tab(spare, 'Exchange'); await expect(spare.getByText('owner').first()).toBeVisible(); await tab(spare, 'Children'); await spare.getByRole('button', { name: /Sami/ }).click(); await expect(spare.getByLabel('Allergies')).toHaveValue('Peanuts')
  expect(problems).toEqual([])
})

test('works offline after the first visit, and keeps what was written', async ({ page, context }) => {
  await page.goto('/'); await page.evaluate(() => navigator.serviceWorker.ready)
  await page.getByRole('button', { name: 'Try it with made-up people' }).click(); await expect(page.getByText('of 15 here, 6 missing')).toBeVisible()
  await context.setOffline(true); await page.reload()
  await page.getByRole('button', { name: 'Rayen Hamdi' }).click(); await expect(page.getByText('9', { exact: true })).toHaveCount(0)
  const count = await page.locator('.count b').textContent(); await page.reload(); await expect(page.locator('.count b')).toHaveText(count!)
})

test('a second window does not write as the same device', async ({ page, context }) => {
  await page.goto('/'); await expect(page.getByRole('heading', { name: 'PatrolBook' })).toBeVisible()
  const second = await context.newPage(); await second.goto('/'); await expect(second.getByText('already open in another window')).toBeVisible()
  await page.close(); await expect(second.getByRole('button', { name: 'Start a group' })).toBeVisible()
})

for (const width of [360, 1280]) test(`no sideways scrolling at ${width} px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 }); await page.goto('/'); await page.getByRole('button', { name: 'Try it with made-up people' }).click(); await expect(page.locator('.count')).toBeVisible()
  for (const name of ['Headcount', 'Children', 'Programme', 'Exchange']) { await tab(page, name); expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(width) }
})

const WORDS = { 'en-GB': ['Try it with', 'Headcount', 'Children', 'Programme', 'Exchange', 'Yassine Trabelsi', 'Solar power'], 'fr-FR': ['Essayer avec', 'Appel', 'Enfants', 'Programme', 'Échange', 'Yassine Trabelsi', 'Énergie solaire'], 'ar-TN': ['جرّبه', 'المناداة', 'الأطفال', 'البرنامج', 'التبادل', 'ياسين الطرابلسي', 'الطاقة الشمسية'] }
for (const colorScheme of ['light', 'dark'] as const) for (const [locale, [sample, ...words]] of Object.entries(WORDS)) test(`axe finds nothing and nothing sticks out, ${colorScheme}, ${locale}`, async ({ browser }) => {
  const page = await (await browser.newContext({ colorScheme, locale, viewport: { width: 360, height: 800 } })).newPage(), child = words[4]!, solar = words[5]!
  const check = async (where: string) => {
    expect((await new Axe({ page }).analyze()).violations.map((v) => `${where}: ${v.id} ${v.nodes[0]!.html}`)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth), where).toBeLessThanOrEqual(360)
  }
  await page.goto('/'); await expect(page.getByRole('heading', { name: 'PatrolBook' })).toBeVisible(); await check('start')
  await page.getByRole('button', { name: sample }).click(); await expect(page.locator('.count')).toBeVisible()
  for (const name of words.slice(0, 4)) { await tab(page, name); await check(name) }
  await tab(page, words[2]!); await page.getByRole('button', { name: solar }).click(); await check(solar)
  await tab(page, words[1]!); await page.getByRole('button', { name: child }).click(); await expect(page.getByRole('dialog')).toBeVisible(); await check('child')
  expect(await page.locator('a.call').getAttribute('href')).toBe('tel:+21600000001')
})

test('Arabic runs from right to left, but phone numbers and codes do not', async ({ page }) => {
  await page.goto('/'); await page.getByLabel('Language').selectOption('العربية'); await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await page.getByRole('button', { name: 'جرّبه' }).click()
  const x = async (name: string) => (await page.getByRole('navigation').getByRole('button', { name }).boundingBox())!.x
  expect(await x('المناداة')).toBeGreaterThan(await x('التبادل'))
  await tab(page, 'الأطفال'); await page.getByRole('button', { name: 'ياسين الطرابلسي' }).click()
  // Where the first and the last digits really are on the screen.
  const [first, last] = await page.locator('a.call bdo').evaluate((el) => { const n = el.firstChild!, at = (i: number) => { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); return r.getBoundingClientRect().x }; return [at(0), at(n.textContent!.length - 1)] })
  expect(first).toBeLessThan(last!)
})

test('the solar planner: a number for the shop, shared like everything else', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Try it with' }).click(); await tab(page, 'Programme'); await page.getByRole('button', { name: 'Solar power' }).click()
  await page.getByLabel('Nearest town').selectOption('Tozeur'); await page.getByLabel('Month').selectOption('6')
  const cell = (name: string) => page.locator('.result div', { hasText: name }).locator('dd').first()
  await expect(cell('Used each day')).toHaveText('350 Wh'); await expect(cell('Battery')).toHaveText('700 Wh')
  const before = parseInt((await cell('Panel').textContent())!)
  await page.getByRole('button', { name: 'Add a device' }).click(); await page.getByRole('button', { name: 'Laptop' }).click(); await page.getByRole('button', { name: 'Save' }).click()
  await expect(cell('Used each day')).toHaveText('450 Wh'); expect(parseInt((await cell('Panel').textContent())!)).toBeGreaterThan(before)
  await page.getByLabel('Month').selectOption('11'); await expect(cell('Battery')).toHaveText('1,350 Wh')
  expect((await new Axe({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await page.reload(); await tab(page, 'Programme'); await page.getByRole('button', { name: 'Solar power' }).click(); await expect(page.getByLabel('Nearest town')).toHaveValue('Tozeur')
  await page.setViewportSize({ width: 360, height: 800 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('taps faster than the storage are all counted', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Try it with' }).click(); await expect(page.locator('.count b')).toHaveText('9')
  // All six missing children, a few milliseconds apart: the screen redraws in between, the storage is still busy.
  await page.evaluate(async () => { for (const b of document.querySelectorAll<HTMLElement>('.tile[aria-pressed=false]')) { b.click(); await new Promise((ok) => setTimeout(ok, 2)) } }); await expect(page.locator('.count b')).toHaveText('15')
  // One child twice: the second tap takes the first back.
  await page.getByRole('button', { name: 'Rayen Hamdi' }).evaluate((b: HTMLElement) => { b.click(); b.click() }); await page.getByRole('button', { name: 'Omar Jlassi' }).click(); await expect(page.locator('.count b')).toHaveText('14')
  await page.reload(); await expect(page.locator('.count b')).toHaveText('14')
})
