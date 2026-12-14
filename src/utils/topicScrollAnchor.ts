export interface AnchorCompensationInput {
  currentScrollY: number;
  prevViewportTop: number;
  newViewportTop: number;
}

export interface HeaderTargetScrollInput {
  currentScrollY: number;
  cardViewportTop: number;
  headerBottom: number;
  gap?: number;
}

export function computeTopicAnchorCompensation({
  currentScrollY,
  prevViewportTop,
  newViewportTop,
}: AnchorCompensationInput): number {
  const delta = newViewportTop - prevViewportTop;
  return Math.max(0, currentScrollY + delta);
}

export function computeTopicHeaderTargetScroll({
  currentScrollY,
  cardViewportTop,
  headerBottom,
  gap = 12,
}: HeaderTargetScrollInput): number {
  return Math.max(0, currentScrollY + cardViewportTop - (headerBottom + gap));
}

export function isClampedTextOverflowing(
  scrollHeight: number,
  clientHeight: number,
  tolerancePx = 12
): boolean {
  if (clientHeight <= 0) return false;
  return scrollHeight > clientHeight + tolerancePx;
}
