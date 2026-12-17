// Phase 0b: the prototype's versions of bench-one-cell, bench-reorder,
// bench-small and bench-skip (same tag names, state and actions as
// benchmark/cases), rendered by benchmark/proto/parts.js on the stock runtime.
// values() reads every value through the component's reactive store, like
// production code would: the full values array on every render.

import { define, partsRenderPass } from './parts.js';

const Fez = window.Fez;

// --- bench-one-cell -------------------------------------------------------
{
  const ROWS = Array.from({ length: 1000 }, (_, i) => ({ id: i, a: `a${i}`, b: `b${i}`, c: `c${i}`, d: `d${i}`, e: 0 }));
  const row = define('<tr><td><!--t--></td><td><!--t--></td><td><!--t--></td><td><!--t--></td><td><!--t--></td></tr>');
  const def = define('<table><tbody><!--e--></tbody></table>', [row]);

  Fez(
    'bench-one-cell',
    class {
      fezHtmlFunc = () => '';
      fezRenderPass = partsRenderPass(def, function () {
        const rows = this.state.rows;
        return [{ keys: rows.map((_, i) => i), rows: rows.map((r) => [r.a, r.b, r.c, r.d, r.e]) }];
      });

      init() {
        this.state.rows = ROWS.map((r) => ({ ...r }));
        window.benchCase = this;
      }

      act_cell() {
        this.state.rows[500].e++;
      }
    },
  );
}

// --- bench-reorder --------------------------------------------------------
{
  const ROWS = Array.from({ length: 1000 }, (_, i) => ({ id: i, label: `item ${i}`, note: `note ${i}` }));
  const row = define('<li class="row"><span class="label"><!--t--></span> <small><!--t--></small></li>');
  const def = define('<ul><!--e--></ul>', [row]);

  Fez(
    'bench-reorder',
    class {
      fezHtmlFunc = () => '';
      fezRenderPass = partsRenderPass(def, function () {
        const rows = this.state.rows;
        return [{ keys: rows.map((r) => r.id), rows: rows.map((r) => [r.label, r.note]) }];
      });

      init() {
        this.state.order = ROWS.map((r) => r.id);
        this.state.rows = ROWS.slice();
        window.benchCase = this;
      }

      show(order) {
        this.state.order = order;
        this.state.rows = order.map((id) => ROWS[id]);
      }

      act_swap() {
        const order = this.state.order.slice();
        [order[1], order[998]] = [order[998], order[1]];
        this.show(order);
      }

      act_reverse() {
        this.show(this.state.order.slice().reverse());
      }

      act_remove() {
        const order = this.state.order.slice();
        order.splice(500, 1);
        this.show(order);
      }

      reset() {
        this.show(ROWS.map((r) => r.id));
      }
    },
  );
}

// --- bench-small ----------------------------------------------------------
{
  const def = define('<button><!--t--></button><span>x</span>');

  Fez(
    'bench-small',
    class {
      fezHtmlFunc = () => '';
      fezRenderPass = partsRenderPass(def, function () {
        return [this.state.n];
      });

      init() {
        this.state.n = 0;
        window.benchCase = this;
      }

      act_inc() {
        this.state.n++;
      }
    },
  );
}

// --- bench-skip (no child component, no handlers: see parts.js) ------------
{
  const ITEMS = Array.from({ length: 100 }, (_, i) => `item ${i}`);
  const item = define('<li><b><!--t--></b> <span><!--t--></span></li>');
  const handler = define('<i><!--t--></i>');
  const def = define('<ul><!--e--></ul><div class="handlers"><!--e--></div><em><!--t--></em>', [item, handler]);

  Fez(
    'bench-skip',
    class {
      fezHtmlFunc = () => '';
      fezRenderPass = partsRenderPass(def, function () {
        const label = this.state.label;
        const list = this.state.list;
        return [
          { keys: ITEMS.map((_, i) => i), rows: ITEMS.map((it) => [it, label]) },
          { keys: list.map((_, i) => i), rows: list.map((x) => [x.name]) },
          this.state.obj.v,
        ];
      });

      init() {
        this.state.label = 'L';
        this.state.hidden = 0;
        this.state.obj = { v: 'same' };
        this.state.list = Array.from({ length: 30 }, (_, i) => ({ name: `n${i}` }));
        window.benchCase = this;
      }

      act_unread() {
        this.state.hidden++;
      }

      act_refresh() {
        this.refresh();
      }

      act_back() {
        this.state.label = 'tmp';
        this.state.label = 'L';
      }

      act_handlers() {
        this.state.list = this.state.list.map((x) => ({ name: x.name }));
      }

      act_prop() {
        this.state.obj = { v: 'same' };
      }
    },
  );
}
