// Project a short distance past the release point so a quick flick works
// without requiring a long drag. These functions also run on the UI thread.
export function opensMoments(
  progress: number,
  velocityY: number,
  height: number,
  canceled: boolean,
) {
  "worklet";
  return (
    !canceled &&
    progress * height - velocityY * 0.12 > Math.min(height * 0.23, 142)
  );
}

export function nextMomentIndex(
  index: number,
  last: number,
  position: number,
  velocityY: number,
  height: number,
  canceled: boolean,
) {
  "worklet";
  const projected = position - index - (velocityY * 0.11) / height;
  if (canceled || Math.abs(projected) < 0.18) return index;
  return Math.max(0, Math.min(last, index + Math.sign(projected)));
}
