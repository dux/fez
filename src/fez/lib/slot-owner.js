// Slot content keeps the component whose template rendered it. When a child
// takes it in (connect.js, a live slot in fez-morph.js), its top-level elements
// get fez-slot="<owner>". Scoped CSS (utils/flatten_css.js) makes those nodes
// scope roots of the owner and scope limits of everyone else, so the owner's
// rules reach its slot content inside a child and the child's rules do not.

/**
 * The name of the component whose template rendered `node`: the owner of the
 * slot content it heads or sits in, else the component it sits in. null for
 * page markup outside any component.
 */
export function slotOwner(node) {
  if (node.hasAttribute?.('fez-slot')) {
    return node.getAttribute('fez-slot');
  }
  const host = node.parentElement?.closest('.fez, [fez-slot]');
  if (!host) {
    return null;
  }
  return host.classList.contains('fez') ? host.fez?.fezName || null : host.getAttribute('fez-slot');
}

/**
 * Mark the top-level elements of `parent` as slot content of `owner`.
 */
export function markSlotContent(parent, owner) {
  if (!owner) {
    return;
  }
  for (const child of parent.children) {
    child.setAttribute('fez-slot', owner);
  }
}
