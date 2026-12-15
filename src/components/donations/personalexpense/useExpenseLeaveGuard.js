"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import UnsavedChangesModal from "@/components/modals/UnsavedChangesModal";
import { useLanguage } from "@/context/LanguageContext";

/*
 * Stops someone leaving the expense grid with changes they have not saved.
 *
 *   const { requestLeave, leaveModal } = useExpenseLeaveGuard(dirty, save);
 *
 * - Any in-app link (sidebar, the Finance tabs, header) opens the
 *   save / discard / cancel popup first while `dirty` is true.
 * - `requestLeave(fn)` does the same for a button the page owns (Back).
 * - Closing or reloading the browser tab shows the browser's own warning.
 *
 * `save` must resolve to true when everything was saved, false otherwise.
 */
export default function useExpenseLeaveGuard(dirty, save) {
  const router = useRouter();
  const { t } = useLanguage();

  const [pending, setPending] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const dirtyRef = useRef(dirty);
  const saveRef = useRef(save);

  useEffect(() => {
    dirtyRef.current = dirty;
    saveRef.current = save;
  }, [dirty, save]);

  // Closing / reloading the tab.
  useEffect(() => {
    if (!dirty) return undefined;

    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", warn);

    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Clicking a link: caught before Next's router sees it.
  useEffect(() => {
    if (!dirty) return undefined;

    const intercept = (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;

      if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) {
        return;
      }

      const url = new URL(anchor.href, window.location.href);

      if (url.origin !== window.location.origin) return;

      const here = window.location.pathname + window.location.search;

      if (url.pathname + url.search === here) return;

      event.preventDefault();
      event.stopPropagation();

      setError("");
      setPending(() => () => router.push(url.pathname + url.search + url.hash));
    };

    document.addEventListener("click", intercept, true);

    return () => document.removeEventListener("click", intercept, true);
  }, [dirty, router]);

  const requestLeave = useCallback((leave) => {
    if (!dirtyRef.current) {
      leave();
      return;
    }

    setError("");
    setPending(() => leave);
  }, []);

  const cancel = useCallback(() => {
    if (saving) return;

    setPending(null);
    setError("");
  }, [saving]);

  const discard = useCallback(() => {
    const leave = pending;

    setPending(null);
    setError("");
    leave?.();
  }, [pending]);

  const saveAndContinue = useCallback(async () => {
    const leave = pending;

    setSaving(true);
    setError("");

    try {
      const saved = await saveRef.current?.();

      if (saved === false) {
        setError(t("donationPage.expenseSaveFailed"));
        return;
      }

      setPending(null);
      leave?.();
    } catch {
      setError(t("donationPage.expenseSaveFailed"));
    } finally {
      setSaving(false);
    }
  }, [pending, t]);

  const leaveModal = (
    <UnsavedChangesModal
      open={Boolean(pending)}
      saving={saving}
      error={error}
      message={t("donationPage.expenseLeaveMessage")}
      onCancel={cancel}
      onDiscard={discard}
      onSaveAndContinue={saveAndContinue}
    />
  );

  return { requestLeave, leaveModal };
}
