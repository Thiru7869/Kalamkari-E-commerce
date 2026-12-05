/**
 * Backport of a React hydration fix into the React that Next 15.5 bundles
 * (19.2.0-canary-0bdb9206-20250818).
 *
 * When an element suspends while it is being hydrated (its children are still
 * streaming in) and is then retried, that build does not move its place in the
 * server document back to the element. The retry claims the element's own first
 * child, which does not match, and React throws error 418 and rebuilds the page.
 * It happened at random on the shop and home pages. React 19.3 rewinds first;
 * these are its lines.
 *
 * A webpack loader rather than an edit under node_modules: nothing to re-apply
 * after an install, and a build cache cannot serve the unpatched module. If the
 * source no longer looks as expected the build fails, so a Next upgrade has to
 * decide again. `scripts/e2e/specs/hydration-replay.mjs` shows the failure and
 * the fix in a browser, and says when the backport is no longer needed.
 */
const REPLAY_CASE = /case 5:(\s+)resetHooksOnUnwind\((\w+)\);(\s+)default:/g;

module.exports = function backportHydrationReplay(source) {
  const found = source.match(REPLAY_CASE);
  if (!found || found.length !== 1) {
    throw new Error(
      `react-hydration-replay-loader: expected one replay case in react-dom, found ${found?.length ?? 0}. ` +
        'Next or React changed: check whether the backport is still needed.',
    );
  }
  return source.replace(
    REPLAY_CASE,
    (_, indent, fiber, last) =>
      `case 5:${indent}resetHooksOnUnwind(${fiber});` +
      `${indent}${fiber} === hydrationParentFiber &&` +
      `${indent}  (isHydrating` +
      `${indent}    ? (popToNextHostParent(${fiber}),` +
      `${indent}      5 === ${fiber}.tag && null != ${fiber}.stateNode && (nextHydratableInstance = ${fiber}.stateNode))` +
      `${indent}    : (popToNextHostParent(${fiber}), (isHydrating = !0)));` +
      `${last}default:`,
  );
};
