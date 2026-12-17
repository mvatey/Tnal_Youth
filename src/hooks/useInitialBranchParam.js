"use client";

import { useEffect } from "react";

/*
 * Lets a link such as /donation?branch=12 open a donation page with that
 * branch already picked in the page's own branch filter (the report's Detail
 * buttons use it). `setBranch` is the page's own setter for that filter.
 */
export default function useInitialBranchParam(setBranch) {
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("branch");

    if (id && /^\d+$/.test(id)) {
      setBranch(id);
    }
    // Only the address the page was opened with matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
