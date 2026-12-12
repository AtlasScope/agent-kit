#!/usr/bin/env node
// Print one expression for the open page. Measure chosen units, never guess their importance.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

async function frame(selectors) {
  const groups = selectors.map(selector => [...document.querySelectorAll(selector)]);
  const elements = new Set(groups.flat());
  const seen = new Map();
  if (elements.size) await new Promise((resolve, reject) => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) seen.set(entry.target, entry);
      if (seen.size === elements.size) {
        clearTimeout(timer);
        observer.disconnect();
        resolve();
      }
    }, { threshold: [0, 1] });
    const timer = setTimeout(() => {
      observer.disconnect();
      reject(new Error("No complete frame. Bring the page to the foreground and retry."));
    }, 5000);
    elements.forEach(el => observer.observe(el));
  });

  return {
    width: document.documentElement.clientWidth, height: document.documentElement.clientHeight,
    scrollX, scrollY, coarse: matchMedia("(pointer: coarse)").matches,
    groups: groups.map((items, i) => {
      const result = { selector: selectors[i], matched: items.length, noBox: 0, outside: 0,
        partial: 0, full: 0, hitMisses: [], medianHeight: null, first: null };
      const heights = [];
      items.forEach((el, index) => {
        const { boundingClientRect: box, intersectionRatio: fraction } = seen.get(el);
        if (!box.width || !box.height) { result.noBox++; return; }
        heights.push(box.height);
        if (!index) result.first = { top: box.top, left: box.left, fraction };
        if (fraction === 0) result.outside++;
        else if (fraction < 1) result.partial++;
        else {
          result.full++;
          // Catch sticky bars that cover only an edge, even when the centre still works.
          const x = box.left + box.width / 2, y = box.top + box.height / 2;
          const dx = Math.min(2, box.width / 2), dy = Math.min(2, box.height / 2);
          const points = { centre: [x, y], top: [x, box.top + dy], bottom: [x, box.bottom - dy],
            left: [box.left + dx, y], right: [box.right - dx, y] };
          const missed = Object.keys(points).filter(key => !el.contains(document.elementFromPoint(...points[key])));
          if (missed.length) result.hitMisses.push({ index, missed });
        }
      });
      heights.sort((a, b) => a - b);
      const n = heights.length;
      if (n) result.medianHeight = (heights[Math.floor((n - 1) / 2)] + heights[Math.floor(n / 2)]) / 2;
      return result;
    }),
  };
}

export function pageScript(selectors) {
  if (!selectors.length) throw new Error("Pass at least one CSS selector, e.g. node frame.mjs 'tbody tr'");
  return `(${frame})(${JSON.stringify(selectors)})`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  console.log(pageScript(process.argv.slice(2)));
}
