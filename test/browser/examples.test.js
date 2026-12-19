import { test, expect } from 'bun:test';
import { fezCode, useBrowser } from './browser-env.js';

const { newContext } = useBrowser();
const source = (name) => Bun.file(`pages_src/root/${name}.fez`).text();

async function withPage(check) {
  const context = await newContext();
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('https://example.test/fez/examples.html*', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<base href="./"><body></body>' }),
    );
    await page.goto('https://example.test/fez/examples.html?test=1');
    await page.addScriptTag({ content: fezCode });
    await check(page);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
}

for (const scoped of [true, false]) {
  test(`slotted tab panels hide independently and keep edits (scoped=${scoped})`, () =>
    withPage(async (page) => {
      await page.evaluate(
        ({ tabs, scoped }) => {
          Fez.css.scoped = scoped;
          Fez.compile('ui-tabs', tabs);
          Fez(
            'demo-host',
            class {
              HTML = `<ui-tabs>
            <div title="Info"><ui-tabs>
              <div title="First">First</div>
              <div title="Second"><input></div>
            </ui-tabs></div>
            <div title="Unavailable" disabled>Disabled</div>
            <div title="Source">Code</div>
          </ui-tabs>`;
            },
          );
          document.body.innerHTML = '<demo-host></demo-host>';
        },
        { tabs: await source('fez/ui-tabs'), scoped },
      );
      const tab = (name) => page.getByRole('tab', { name });
      await tab('Second').click();
      await page.locator('input').fill('keep');
      await tab('Info').press('ArrowRight');
      expect(await tab('Source').getAttribute('aria-selected')).toBe('true');
      expect(await page.getByRole('tabpanel').allTextContents()).toEqual(['Code']);
      await tab('Source').press('Home');
      expect(await page.locator('input').isVisible()).toBe(true);
      expect(await page.locator('input').inputValue()).toBe('keep');
      expect(await page.getByRole('tabpanel').count()).toBe(2);
    }));
}

for (const variant of ['built-in', 'site']) {
  test(`the ${variant} picker without a catalog finds late registrations on open`, () =>
    withPage(async (page) => {
      await page.evaluate(
        (picker) => {
          if (picker) Fez.compile('fez-demo-nav', picker);
          document.body.innerHTML = '<fez-demo-nav></fez-demo-nav>';
        },
        variant === 'site' ? await source('fez/fez-demo-nav') : null,
      );
      const toggle = page.getByRole('button', { name: 'Components' });
      await toggle.waitFor();
      await page.evaluate(() => {
        Fez.index.ensure('late-demo').demo = 'Example';
      });
      await toggle.click();
      await page.getByRole('link', { name: 'late-demo' }).waitFor();
      const filter = page.getByRole('textbox', { name: 'Filter components' });
      await filter.fill('late');
      await filter.press('Escape');
      expect(await filter.inputValue()).toBe('');
      await filter.press('Escape');
      await filter.waitFor({ state: 'hidden' });
    }));

  test(`the ${variant} picker searches before demos register and keeps the page URL`, () =>
    withPage(async (page) => {
      await page.route('**/fez-site.json', (route) =>
        route.fulfill({ json: { demos: ['first-demo', 'input-date'], helpers: [] } }),
      );
      let release;
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      await page.route('**/fez/*.fez', async (route) => {
        await gate;
        await route.fulfill({ body: '<info>Details</info>\n<demo>Example</demo>\n<p>Body</p>' });
      });
      await page.evaluate(
        ({ picker, blocks, tabs }) => {
          if (picker) Fez.compile('fez-demo-nav', picker);
          Fez.compile('ui-tabs', tabs);
          Fez.compile('system-blocks', blocks);
          document.body.innerHTML = '<promo-blocks></promo-blocks>';
        },
        {
          picker: variant === 'site' ? await source('fez/fez-demo-nav') : null,
          blocks: await source('system-blocks'),
          tabs: await source('fez/ui-tabs'),
        },
      );
      try {
        await page.getByRole('button', { name: 'Components' }).click();
        const filter = page.getByRole('textbox', { name: 'Filter components' });
        await filter.fill('date');
        const url = 'https://example.test/fez/examples.html?test=1#fez-demo-input-date';
        const link = page.getByRole('link', { name: 'input-date' });
        expect(await link.evaluate((a) => a.href)).toBe(url);
        // Deliver input and Enter in the same frame, before the list re-renders.
        await filter.evaluate((node) => {
          node.value = '';
          node.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await page.getByRole('link', { name: 'first-demo' }).waitFor();
        await filter.evaluate((node) => {
          node.value = 'date';
          node.dispatchEvent(new Event('input', { bubbles: true }));
          node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        });
        expect(page.url()).toBe(url);
        expect(await page.locator('[id^="body-"]').count()).toBe(0);
      } finally {
        release();
      }
      await page.locator('#body-input-date').waitFor();
      expect(await page.locator('#body-input-date').innerText()).toBe('Example');
      await page.getByRole('button', { name: 'Clear selection' }).click();
      expect(page.url()).toBe('https://example.test/fez/examples.html?test=1');
    }));
}

test('map themes use attributed OpenStreetMap tiles and warn on tile errors', () =>
  withPage(async (page) => {
    await page.route('https://cdn.jsdelivr.net/**', (route) => {
      if (route.request().resourceType() === 'stylesheet') {
        return route.fulfill({ contentType: 'text/css', body: '' });
      }
      return route.fulfill({
        contentType: 'text/javascript',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: `export default {
          map: container => ({ getPane: () => container, remove() {} }),
          tileLayer(url, options) {
            window.layer = { url, options };
            return {
              on(event, handler) { window.layer[event] = handler },
              addTo() {}
            };
          }
        }`,
      });
    });
    await page.evaluate(
      (map) => {
        Fez.compile('ui-map-route', map);
        document.body.innerHTML = '<ui-map-route theme="dark"></ui-map-route>';
      },
      await source('fez/ui-map-route'),
    );
    await page.waitForFunction(() => window.layer?.tileerror);
    const warning = page.locator('.tile-warning');
    expect(await page.evaluate(() => window.layer.url)).toContain('tile.openstreetmap.org');
    expect(await page.evaluate(() => window.layer.options.attribution)).toContain('OpenStreetMap');
    expect(await page.locator('.map-container').evaluate((node) => node.style.filter)).toContain(
      'invert',
    );
    expect(await warning.isVisible()).toBe(false);
    await page.evaluate(() => window.layer.tileerror());
    expect(await warning.isVisible()).toBe(true);
    await page.evaluate(() => window.layer.loading());
    expect(await warning.isVisible()).toBe(false);
  }));

test('homepage demos update totals and share a maximum starting at zero', () =>
  withPage(async (page) => {
    await page.evaluate(
      ({ tip, counter }) => {
        Fez.compile('ui-tip', tip);
        Fez.compile('ui-counter', counter);
        document.body.innerHTML =
          '<ui-tip bill="48"></ui-tip><ui-counter></ui-counter><ui-counter></ui-counter>';
      },
      { tip: await source('fez/ui-tip'), counter: await source('fez/ui-counter') },
    );
    await page.getByRole('spinbutton').fill('100');
    await page.getByText('$118.00').waitFor();
    await page.getByRole('slider').press('ArrowRight');
    await page.getByText('$119.00').waitFor();
    const counters = page.locator('.ui-counter-fez');
    expect(await counters.filter({ hasText: 'global max: 0' }).count()).toBe(2);
    await counters.first().getByRole('button', { name: '+' }).click();
    await counters.last().filter({ hasText: 'global max: 1' }).waitFor();
  }));

test('Playground keeps the picker, preview and draft in sync across full page loads', () =>
  withPage(async (page) => {
    // Exercise the runtime compiler with the real consecutive imports, offline.
    await page.route('https://esm.sh/**', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: `export const basicSetup = [], keymap = { of: () => [] }, indentWithTab = {},
          html = () => [], oneDark = {};
          export class EditorView {
            static updateListener = { of: fn => fn }
            static theme() {}
            state = { doc: '' }
            dispatch({ changes }) { this.state.doc = changes.insert }
          }`,
      }),
    );
    await page.route('**/fez-site.json', (route) =>
      route.fulfill({ json: { demos: ['ui-clock', 'ui-tip'], helpers: ['helper-only'] } }),
    );
    await page.route('**/fez/*.fez', async (route) => {
      const file = route.request().url().split('/').pop();
      const available = ['ui-clock.fez', 'ui-tip.fez', 'ui-toast.fez'];
      if (!available.includes(file)) return route.fulfill({ status: 404 });
      await route.fulfill({ body: await Bun.file('pages_src/root/fez/' + file).text() });
    });
    const url = 'https://example.test/fez/playground.html';
    await page.route(url + '*', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<script>${fezCode}</script><fez-playground></fez-playground><script fez="./playground.fez"></script>`,
      }),
    );
    const playground = await source('playground');
    await page.route('**/playground.fez', (route) => route.fulfill({ body: playground }));
    await page.goto(url);
    const picker = page.getByRole('combobox', { name: 'Component' });
    await page.locator('.stage-out .ui-clock-fez').first().waitFor();
    expect(await picker.inputValue()).toBe('ui-clock');
    expect(await picker.locator('option').allTextContents()).toEqual([
      'New component', 'ui-clock', 'ui-tip',
    ]);
    await picker.selectOption('ui-tip');
    await page.locator('.stage-out .ui-tip-fez').waitFor();
    expect(await picker.inputValue()).toBe('ui-tip');
    await picker.selectOption('new');
    await page.locator('.stage-out .my-component-fez').waitFor();
    expect(await picker.inputValue()).toBe('new');
    await page.evaluate(() => {
      const pg = window.fezPlayground;
      pg.setDoc(pg.sourceView, pg.doc(pg.sourceView) + '<p>Draft</p>');
      pg.changed('source');
    });
    await page.goto(url + '?fez=missing-file');
    await page.locator('.stage-out .ui-clock-fez').first().waitFor();
    expect(await picker.inputValue()).toBe('ui-clock');
    expect(page.url()).toBe(url);
    await picker.selectOption('new');
    await page.getByText('Draft', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Reset' }).click();
    await page.getByText('Draft', { exact: true }).waitFor({ state: 'detached' });
    expect(await page.locator('.stage-out').innerText()).toBe('Hello, Fez!');
  }));
