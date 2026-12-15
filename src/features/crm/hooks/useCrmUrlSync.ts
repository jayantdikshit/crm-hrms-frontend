"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function useCrmSearchParamsSync(
  paramsMap: Record<string, string | number | boolean | undefined | null>,
): void {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastSerializedRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const next = new URLSearchParams();
    for (const [key, rawVal] of Object.entries(paramsMap)) {
      if (
        rawVal === undefined ||
        rawVal === null ||
        rawVal === "" ||
        rawVal === false
      ) {
        continue;
      }
      next.set(key, String(rawVal));
    }

    const nextStr = next.toString();
    const currStr = searchParams.toString();
    if (nextStr === currStr || lastSerializedRef.current === nextStr) {
      lastSerializedRef.current = nextStr;
      return;
    }

    lastSerializedRef.current = nextStr;
    const targetUrl = nextStr ? `${pathname}?${nextStr}` : pathname;
    router.replace(targetUrl, { scroll: false });
  }, [paramsMap, pathname, router, searchParams]);
}
