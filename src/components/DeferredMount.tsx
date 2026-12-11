import { useRef, type ReactNode } from 'react';

/** Avoid building closed panels; retain opened ones for native dismissal callbacks. */
export function DeferredMount({ open, children }: { open: boolean; children: ReactNode }) {
  const mounted = useRef(false);
  if (open) mounted.current = true;
  return mounted.current ? children : null;
}
