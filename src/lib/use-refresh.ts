"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useTransition } from "react";

/**
 * Reads the page again, one read at a time: asked while one is on its way, it reads once more when that has landed.
 *
 * Next loads the whole document anew when a second refresh starts before the first has landed on an address the page
 * itself put there (`history.pushState`), as a part of Settings opened on a phone has. Two quick choices there lost an
 * open menu and flashed the page.
 */
export function useRefresh(): () => void {
  const router = useRouter();
  const [pending, start] = useTransition();
  const reading = useRef(false);
  const again = useRef(false);

  const read = useCallback(() => {
    if (reading.current) {
      again.current = true;
      return;
    }
    reading.current = true;
    start(() => router.refresh());
  }, [router]);

  useEffect(() => {
    if (pending || !reading.current) return;
    reading.current = false;
    if (!again.current) return;
    again.current = false;
    read();
  }, [pending, read]);

  return read;
}
