// Phase 0 floor: hand-written DOM code for bench-one-cell, bench-reorder and
// bench-small, no framework. Updates run in the next animation frame like
// Fez renders, and report their CPU through __fezBench.begin/end.

const bench = globalThis.__fezBench;

function schedule(el, fn) {
  bench.external.pending = true;
  requestAnimationFrame(() => {
    const t = bench.begin({ fezName: el.localName });
    fn();
    bench.end(t);
    bench.external.pending = false;
  });
}

customElements.define(
  'bench-one-cell',
  class extends HTMLElement {
    connectedCallback() {
      this.rows = Array.from({ length: 1000 }, (_, i) => ({ a: `a${i}`, b: `b${i}`, c: `c${i}`, d: `d${i}`, e: 0 }));
      const tbody = document.createElement('tbody');
      this.cells = this.rows.map((row) => {
        const tr = document.createElement('tr');
        const tds = ['a', 'b', 'c', 'd', 'e'].map((k) => {
          const td = document.createElement('td');
          td.textContent = row[k];
          tr.appendChild(td);
          return td;
        });
        tbody.appendChild(tr);
        return tds;
      });
      const table = document.createElement('table');
      table.appendChild(tbody);
      this.appendChild(table);
      window.benchCase = this;
    }

    act_cell() {
      const row = this.rows[500];
      row.e++;
      schedule(this, () => (this.cells[500][4].textContent = row.e));
    }
  },
);

customElements.define(
  'bench-reorder',
  class extends HTMLElement {
    connectedCallback() {
      this.ul = document.createElement('ul');
      this.items = Array.from({ length: 1000 }, (_, i) => {
        const li = document.createElement('li');
        li.className = 'row';
        li.innerHTML = `<span class="label">item ${i}</span> <small>note ${i}</small>`;
        this.ul.appendChild(li);
        return li;
      });
      this.order = this.items.map((_, i) => i);
      this.appendChild(this.ul);
      window.benchCase = this;
    }

    act_swap() {
      const [a, b] = [this.order[1], this.order[998]];
      [this.order[1], this.order[998]] = [b, a];
      schedule(this, () => {
        const nodeA = this.items[a];
        const nodeB = this.items[b];
        const afterB = nodeB.nextSibling;
        this.ul.insertBefore(nodeB, nodeA);
        this.ul.insertBefore(nodeA, afterB);
      });
    }

    act_reverse() {
      this.order.reverse();
      schedule(this, () => {
        const fragment = document.createDocumentFragment();
        for (const i of this.order) {
          fragment.appendChild(this.items[i]);
        }
        this.ul.appendChild(fragment);
      });
    }

    act_remove() {
      const [i] = this.order.splice(500, 1);
      schedule(this, () => this.items[i].remove());
    }

    reset() {
      this.order = this.items.map((_, i) => i);
      const fragment = document.createDocumentFragment();
      for (const li of this.items) {
        fragment.appendChild(li);
      }
      this.ul.appendChild(fragment);
    }
  },
);

customElements.define(
  'bench-small',
  class extends HTMLElement {
    connectedCallback() {
      this.n = 0;
      this.innerHTML = '<button>0</button><span>x</span>';
      this.button = this.firstChild;
      window.benchCase = this;
    }

    act_inc() {
      this.n++;
      schedule(this, () => (this.button.textContent = this.n));
    }
  },
);
