/**
 * Fork addition (Power Flow Multi Card Plus): consumers in home's main ring.
 *
 * Upstream draws home's thick outer ring in the colours of where its power comes from (solar,
 * battery, grid) and the consumers' shares in a thin inner ring. With `home.consumers_in_main_ring`,
 * the outer ring starts (clockwise from the top) with an arc per visible consumer, sized by its share
 * of home, and the rest of the ring keeps the source colours in their proportions. It is independent of
 * the inner ring (`home.show_consumers`): either, both or neither can be on.
 */

export interface Arc { share: number; color: string }

/**
 * The outer ring's arcs, as shares of the whole ring. Consumers come first, capped together at the
 * whole ring; the sources share what is left, in proportion. A home of 0 or unknown has no
 * consumer arcs, and sources with no power leave the rest of the ring empty (grey).
 */
export function homeArcs(
  sources: { w: number; color: string }[],
  consumers: { w: number | null; color: string }[],
  homeW: number | null,
): Arc[] {
  const arcs: Arc[] = [];
  let used = 0;
  if (homeW !== null && homeW > 0) {
    for (const c of consumers) {
      const share = Math.min(Math.max((c.w ?? 0) / homeW, 0), 1 - used);
      if (share <= 0) continue;
      arcs.push({ share, color: c.color });
      used += share;
    }
  }
  const total = sources.reduce((a, s) => a + Math.max(s.w, 0), 0);
  if (total > 0 && used < 1) {
    for (const s of sources) if (s.w > 0) arcs.push({ share: (s.w / total) * (1 - used), color: s.color });
  }
  return arcs;
}
