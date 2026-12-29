import { expect, test } from '@playwright/test';
import { freezeTime, ticketPdf } from './fixtures';

// Browser translators such as Chrome's Google Translate replace each text node with
// <font> elements holding the translation. React apps often crash when they later
// update or remove those text nodes. This does the same rewrite, marking translated
// text with « », and checks the page keeps working and leaves amounts and codes alone.
const translateLikeChrome = () => {
  const translate = (root: Node) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
      const parent = node.parentElement;
      if (!parent || !node.data.trim() || parent.closest('[translate="no"], script, style, font, svg')) continue;
      const outer = document.createElement('font');
      const inner = document.createElement('font');
      inner.textContent = `«${node.data}»`;
      outer.append(inner);
      parent.replaceChild(outer, node);
    }
  };
  // Like Chrome, start once the page has loaded, then keep translating new text.
  addEventListener('load', () => setTimeout(() => {
    translate(document.body);
    new MutationObserver((records) => records.forEach((r) => {
      if (r.type === 'characterData') translate(r.target.parentNode ?? r.target);
      r.addedNodes.forEach(translate);
    })).observe(document.body, { childList: true, subtree: true, characterData: true });
  }, 300));
};

test('the page keeps working when the browser translates it', async ({ page, browser }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await freezeTime(page, '2027-01-01T10:00');
  await page.addInitScript(translateLikeChrome);

  await page.goto('/');
  await expect(page.getByText('«Check»')).toBeVisible();
  await page.locator('input[type=file]').first().setInputFiles(await ticketPdf(browser));
  await expect(page.getByText('«Cancel now and get back»')).toBeVisible();
  // Amounts, station codes and train names stay as they are.
  await expect(page.getByText('₹7,270', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('NDLS', { exact: true })).toBeVisible();
  await expect(page.getByText('Tejas', { exact: true })).toBeVisible();

  await page.locator('summary').click();
  await expect(page.getByText('«If you cancel now»')).toBeVisible();
  await page.locator('select').selectOption('Credit Card');
  await expect(page.getByText('₹7,193.10', { exact: true }).first()).toBeVisible();
  await page.locator('select').selectOption('UPI');
  await expect(page.getByText('₹7,270', { exact: true }).first()).toBeVisible();

  await page.locator('button', { hasText: 'Check another ticket' }).click();
  await expect(page.getByPlaceholder('Enter your 10-digit PNR')).toBeVisible();
  await page.getByPlaceholder('Enter your 10-digit PNR').fill('123');
  expect(errors).toEqual([]);
});
