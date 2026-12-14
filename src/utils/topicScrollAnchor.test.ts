import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTopicAnchorCompensation,
  computeTopicHeaderTargetScroll,
  isClampedTextOverflowing,
} from './topicScrollAnchor';

test('computeTopicAnchorCompensation keeps clicked card pinned at previous viewport Y when above topic collapses', () => {
  const scrollY = computeTopicAnchorCompensation({
    currentScrollY: 800,
    prevViewportTop: 200,
    newViewportTop: -600,
  });
  assert.equal(scrollY, 0);
});

test('computeTopicAnchorCompensation preserves non-zero scrollY for lower topics', () => {
  const scrollY = computeTopicAnchorCompensation({
    currentScrollY: 2400,
    prevViewportTop: 400,
    newViewportTop: -400,
  });
  assert.equal(scrollY, 1600);
});

test('computeTopicAnchorCompensation clamps at 0 when collapsed height exceeds currentScrollY', () => {
  const scrollY = computeTopicAnchorCompensation({
    currentScrollY: 350,
    prevViewportTop: 650,
    newViewportTop: -70,
  });
  assert.equal(scrollY, 0);
});

test('computeTopicHeaderTargetScroll places topic card top directly below fixed header with gap', () => {
  const target = computeTopicHeaderTargetScroll({
    currentScrollY: 1600,
    cardViewportTop: 400,
    headerBottom: 104,
    gap: 12,
  });
  assert.equal(target, 1884);
});

test('computeTopicHeaderTargetScroll clamps near top of page', () => {
  const target = computeTopicHeaderTargetScroll({
    currentScrollY: 0,
    cardViewportTop: 80,
    headerBottom: 104,
    gap: 12,
  });
  assert.equal(target, 0);
});

test('isClampedTextOverflowing ignores minor tashkeel overhang and detects real 7+ line overflow', () => {
  assert.equal(isClampedTextOverflowing(204, 200), false);
  assert.equal(isClampedTextOverflowing(212, 200), false);
  assert.equal(isClampedTextOverflowing(242, 200), true);
  assert.equal(isClampedTextOverflowing(100, 0), false);
});
