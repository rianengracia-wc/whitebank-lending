# Layout check

A mechanical check for the basic UI failures a screenshot review misses: sideways scroll, content that stops short of the right edge on a wide monitor, a header action that floats away from its content, targets under 44 px, and clickable things that do not show a pointer cursor. Run it in `/ship-change` step 5 for every screen a slice adds or changes, with the real API running and signed in as a role that can see the screen.

Run it with the Playwright MCP `browser_run_code_unsafe` tool: paste the function below and change `ROUTES`. It prints only the failures. An empty `failures` list is a pass. Do not skip a width: the 1920 and 2560 px runs are the ones that show a "cut" or left-aligned layout.

Rules it enforces (see `DESIGN.md` Layout):
- No horizontal page scroll at any width.
- A list, queue or case fills the shell's content column (`[data-content-column]`, at most 1600 px wide): the content's right edge is within 48 px of the column's right edge. A page with a form is exempt (forms stay narrow by design).
- On a monitor wider than the column the column is centred: equal space left and right (within 2 px). A cap that is not centred, or a screen that sets its own narrow cap, fails.
- The last item in the page header (its action or status) lines up with the right edge of the content below it, unless the header wrapped onto two lines on a narrow screen.
- Every interactive element is at least 44 px tall, except the skip link.
- Exactly one `h1`.
- No card or list item in the content is narrower than 240 px (a side-by-side layout inside a narrow column can squeeze it to a sliver that still passes the overflow check).
- Everything clickable (links, buttons, summaries, selects, checkboxes, and the labels around checkboxes) shows `cursor: pointer`; disabled controls show `not-allowed`.

An empty queue shows a short empty-state line and no list, so the "content stops short" check reports it as a false failure; seed at least one row before running the check on a queue.

It measures sections, lists, forms and definition lists, not tables: a wide table scrolls inside its own container and would overstate the content's width.

```js
async (page) => {
  const ROUTES = ['/applications', '/applications/new', '/booking']; // add a case: '/applications/<id>'
  const WIDTHS = [375, 768, 1280, 1920, 2560];
  const BASE = 'http://localhost:3000';
  const failures = [];
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 900 });
    for (const route of ROUTES) {
      await page.goto(BASE + route);
      await page.waitForTimeout(2500);
      const r = await page.evaluate(() => {
        const main = document.querySelector('main');
        const col = main.querySelector('[data-content-column]');
        const cr = col.getBoundingClientRect();
        const mr = main.getBoundingClientRect();
        const mcs = getComputedStyle(main);
        const innerLeft = mr.left + parseFloat(mcs.paddingLeft), innerRight = mr.right - parseFloat(mcs.paddingRight);
        const centred = Math.abs((cr.left - innerLeft) - (innerRight - cr.right)) <= 2;
        const columnRight = cr.right;
        const visible = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
        const content = [...main.querySelectorAll('section, ul, form, dl')].filter(visible);
        const contentRight = content.length ? Math.max(...content.map((e) => e.getBoundingClientRect().right)) : 0;
        const h1 = main.querySelector('h1');
        const headRow = h1 && h1.parentElement;
        const last = headRow && headRow.lastElementChild !== h1 ? headRow.lastElementChild : null;
        const small = [...main.querySelectorAll('a, button, input, select, summary, [role=button]')]
          .filter(visible)
          .filter((e) => !(e.tagName === 'INPUT' && e.type === 'checkbox'))
          .filter((e) => e.getBoundingClientRect().height < 43.5)
          .map((e) => `${e.tagName.toLowerCase()} "${(e.textContent || e.name || '').trim().slice(0, 24)}" ${Math.round(e.getBoundingClientRect().height)}px`);
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          hasForm: !!main.querySelector('form'),
          centred,
          gap: Math.round(columnRight - contentRight),
          wrapped: !!(last && h1 && last.getBoundingClientRect().top >= h1.getBoundingClientRect().bottom - 2),
          headerGap: last && content.length ? Math.round(contentRight - last.getBoundingClientRect().right) : 0,
          h1s: main.querySelectorAll('h1').length,
          badCursor: [...document.querySelectorAll('a[href], button, summary, select, [role=button], input[type=checkbox], input[type=radio], label')]
            .filter(visible)
            .filter((e) => e.tagName !== 'LABEL' || e.querySelector('input[type=checkbox], input[type=radio]'))
            .filter((e) => { const c = getComputedStyle(e).cursor; return e.disabled || e.getAttribute('aria-disabled') === 'true' ? c !== 'not-allowed' : c !== 'pointer'; })
            .map((e) => `${e.tagName.toLowerCase()} "${(e.textContent || e.name || '').trim().slice(0, 24)}" cursor ${getComputedStyle(e).cursor}`),
          small,
          narrow: [...main.querySelectorAll('[role=group], li')].filter(visible).filter((e) => e.getBoundingClientRect().width < 240)
            .map((e) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24)}" ${Math.round(e.getBoundingClientRect().width)}px wide`),
        };
      });
      const at = `${route} @${w}`;
      if (r.overflow) failures.push(`${at}: horizontal overflow`);
      if (!r.hasForm && r.gap > 48) failures.push(`${at}: content stops ${r.gap}px short of the right edge`);
      if (!r.centred) failures.push(`${at}: content column is not centred`);
      if (!r.hasForm && !r.wrapped && Math.abs(r.headerGap) > 8) failures.push(`${at}: header action is ${r.headerGap}px from the content's right edge`);
      if (r.h1s !== 1) failures.push(`${at}: ${r.h1s} h1 elements`);
      for (const s of r.small) failures.push(`${at}: target under 44px: ${s}`);
      for (const s of r.narrow) failures.push(`${at}: narrower than 240px: ${s}`);
      for (const s of r.badCursor) failures.push(`${at}: wrong cursor: ${s}`);
    }
  }
  return { checked: ROUTES.length * WIDTHS.length, failures };
}
```
