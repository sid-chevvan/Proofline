// Rounded highlight boxes drawn over editor text. CSS custom highlights cannot
// round their corners, so grammar marks and correction flashes use a fixed
// overlay of translucent boxes that follow the range rectangles.

const MAX_BOXES = 240;

export function rangeFor(view, from, to) {
  const start = view.domAtPos(from, 1);
  const end = view.domAtPos(to, -1);
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
}

// marks: [{ from, to, className }] in ProseMirror positions.
export function paintInk(layer, view, marks) {
  if (!layer) return;
  const boxes = [];
  outer: for (const mark of marks) {
    if (mark.to <= mark.from) continue;
    let rects;
    try { rects = rangeFor(view, mark.from, mark.to).getClientRects(); } catch { continue; }
    for (const rect of rects) {
      if (rect.width < 1 || rect.height < 1) continue;
      const box = document.createElement('span');
      box.className = 'ink-box ' + (mark.className || 'ink-grammar');
      box.style.left = Math.round(rect.left) + 'px';
      box.style.top = Math.round(rect.top) + 'px';
      box.style.width = Math.round(rect.width) + 'px';
      box.style.height = Math.round(rect.height) + 'px';
      boxes.push(box);
      if (boxes.length >= MAX_BOXES) break outer;
    }
  }
  layer.replaceChildren(...boxes);
}
