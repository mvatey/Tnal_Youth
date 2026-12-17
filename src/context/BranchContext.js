"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/context/AuthContext";
import { usePathname } from "next/navigation";
import { getEffectiveRole } from "@/lib/navigation";
import BranchSwitchConfirmModal from "@/components/popup/BranchSwitchConfirmModal";

const BranchContext = createContext(null);

export function BranchProvider({ children, branches = [] }) {
  const { user, isLoggedIn, authLoading } = useAuth();
  const [selectedBranch, setSelectedBranchState] = useState("all");
  const [accessibleBranches, setAccessibleBranches] = useState(() =>
    normalizeBranches(branches),
  );
  // False until selectedBranch has settled on its real value (the saved
  // preference, or a secretary/branch-leader's own branch) instead of the
  // "all" it starts as. A page reading selectedBranch before this flips can
  // fetch once against that placeholder and again moments later against
  // the real value -- a visible flash of the wrong numbers, worst for a
  // secretary/branch-leader since their real value is never "all".
  const [branchesReady, setBranchesReady] = useState(false);
  // Set only for staff of the single country-level branch ("semi-admin"):
  // { branchId, nameKm, nameEn }. They get two sidebar choices -- "all
  // branches" (reads everything, like an admin) and their own country
  // branch (an ordinary secretary/leader view) -- instead of the usual
  // single-branch-only switcher.
  const [countryScope, setCountryScope] = useState(null);

  // The currently-mounted page/form registers itself here (see
  // registerBranchChangeGuard below) to report whether it has unsaved
  // progress. Only ever one guard active at a time -- whatever main-content
  // page is currently on screen. A plain ref (not state) because
  // registering must never itself trigger a re-render.
  const branchChangeGuardRef = useRef(null);
  const [pendingBranch, setPendingBranch] = useState(null);
  const [branchSwitchBusy, setBranchSwitchBusy] = useState(false);
  const [branchSwitchError, setBranchSwitchError] = useState("");

  const role = getEffectiveRole(user);
  const pathname = usePathname();

  const branchStorageKey = user?.id
    ? `tnal:selectedBranch:${user.id}`
    : "tnal:selectedBranch";

  // SECRETARY and BRANCH_LEADER are always scoped to exactly one branch at
  // a time -- never the combined "all branches" aggregate -- even when
  // they're staff of more than one branch (e.g. a secretary covering two
  // branches). The sidebar's branch dropdown is what switches which single
  // branch is active for them; it never offers an "all" option (see
  // components/navigation/sidebar.js). ADMIN/VIEWER keep the old
  // behavior: default to the aggregate "all branches" view unless they
  // only have access to exactly one branch.
  const isStaffRole = role === "secretary" || role === "branch_leader";
  const isBranchScopedRole = isStaffRole;

  useEffect(() => {
    let cancelled = false;

    if (authLoading) return undefined;

    if (!isLoggedIn) {
      setAccessibleBranches(normalizeBranches(branches));
      setSelectedBranchState("all");
      setBranchesReady(true);
      return undefined;
    }

    async function loadAccessibleBranches() {
      try {
        // branch-areas is the same accessible-branch list plus each
        // branch's level, which lets the sidebar list provinces before
        // districts before communes. Falls back to the plain list so a
        // failure there never leaves the switcher empty.
        // Staff of the country-level branch are told apart from other
        // secretaries/leaders by the backend; a failure just leaves them
        // as ordinary single-branch staff.
        let nextCountryScope = null;

        if (isStaffRole) {
          try {
            const scopeResponse = await fetch("/api/lookups/country-scope", {
              credentials: "include",
              cache: "no-store",
            });

            if (scopeResponse.ok) {
              const scope = await scopeResponse.json();

              if (scope?.country_staff && scope?.branch_id != null) {
                nextCountryScope = {
                  branchId: String(scope.branch_id),
                  nameKm: scope.name_km || "",
                  nameEn: scope.name_en || "",
                };
              }
            }
          } catch {
            nextCountryScope = null;
          }
        }

        if (!cancelled) setCountryScope(nextCountryScope);

        let response = await fetch("/api/lookups/branch-areas", {
          credentials: "include",
          cache: "no-store",
        });

        if (!response.ok) {
          response = await fetch("/api/lookups/branches", {
            credentials: "include",
            cache: "no-store",
          });
        }

        if (!response.ok) return;

        const body = await response.json();
        const normalized = normalizeBranches(body);

        if (cancelled) return;

        setAccessibleBranches(normalized);

        let savedBranch = null;
        try {
          savedBranch = window.localStorage.getItem(branchStorageKey);
        } catch {
          savedBranch = null;
        }

        setSelectedBranchState((current) => {
          // Country-level staff only ever choose between "all" and their
          // own country branch, whatever else they could technically read.
          const isSelectable = (value) =>
            nextCountryScope
              ? value === "all" || String(value) === nextCountryScope.branchId
              : value === "all" ||
                normalized.some((branch) => String(branch.id) === String(value));

          const savedIsValid = savedBranch != null && isSelectable(savedBranch);

          const currentIsValid = isSelectable(current);

          if (isBranchScopedRole && !nextCountryScope) {
            // A secretary/branch leader must always have one concrete
            // branch selected. Restore the last branch for this user
            // when it is still accessible; otherwise use the first one.
            if (savedIsValid && savedBranch !== "all") {
              return String(savedBranch);
            }

            if (currentIsValid && current !== "all") {
              return String(current);
            }

            return normalized.length > 0 ? String(normalized[0].id) : "all";
          }

          // ADMIN/VIEWER can use the aggregate "all" selection. Restore
          // their previous branch selection when it is still accessible.
          if (savedIsValid) {
            return String(savedBranch);
          }

          if (currentIsValid) {
            return String(current);
          }

          return normalized.length === 1 ? String(normalized[0].id) : "all";
        });
      } catch {
        // Authentication pages can render before a user is logged in.
        // Keep the provider empty there instead of showing a global error.
      } finally {
        if (!cancelled) {
          setBranchesReady(true);
        }
      }
    }

    loadAccessibleBranches();

    return () => {
      cancelled = true;
    };
  }, [authLoading, isLoggedIn, isStaffRole, isBranchScopedRole, branchStorageKey]);

  // A page/form with in-progress, unsaved edits calls this (typically from
  // a useEffect keyed on whatever "am I dirty" state it already tracks) to
  // report itself as the thing that must be asked about before the sidebar
  // switches branches out from under it. guard: { isDirty, onSave, onReset }.
  // Registering again (e.g. the guard identity changes on re-render) simply
  // replaces the previous one; unregistering only clears the ref if it's
  // still the same guard, so an unmount race can't clobber whichever page
  // mounted after it.
  const registerBranchChangeGuard = useCallback((guard) => {
    branchChangeGuardRef.current = guard;
    return () => {
      if (branchChangeGuardRef.current === guard) {
        branchChangeGuardRef.current = null;
      }
    };
  }, []);

  const persistAndReloadForBranch = useCallback(
    (nextBranch) => {
      const next = String(nextBranch);

      try {
        window.localStorage.setItem(
          branchStorageKey,
          next,
        );
      } catch {
        // localStorage may be unavailable in private/restricted browser modes.
      }

      setSelectedBranchState(next);

      // A detail page represents one concrete record. Keeping its old URL
      // after a branch switch is dangerous because the record may belong to
      // the previous branch. Return to that feature's list, which will load
      // using the newly selected branch. List pages can simply reload in place.
      const targetPath = getBranchSwitchTarget(pathname);
      const target = targetPath || pathname || "/dashboard";

      window.location.assign(target);
    },
    [branchStorageKey, pathname],
  );

  // Makes `nextBranch` the sidebar's selected branch (remembered, like any
  // sidebar switch) and opens `targetPath`, for a link that has to land on a
  // page already showing that one branch -- e.g. a report row's Detail
  // button. Nothing is mid-edit when it is used, so it skips the
  // unsaved-changes guard.
  const switchBranchAndOpen = useCallback(
    (nextBranch, targetPath) => {
      try {
        window.localStorage.setItem(branchStorageKey, String(nextBranch));
      } catch {
        // localStorage may be unavailable in private/restricted browser modes.
      }

      setSelectedBranchState(String(nextBranch));
      window.location.assign(targetPath);
    },
    [branchStorageKey],
  );

  const requestBranchChange = useCallback((next) => {
    const guard = branchChangeGuardRef.current;
    if (!guard?.isDirty?.()) {
      persistAndReloadForBranch(next);
      return;
    }
    setBranchSwitchError("");
    setPendingBranch(next);
  }, [persistAndReloadForBranch]);

  const cancelPendingBranchChange = useCallback(() => {
    setPendingBranch(null);
    setBranchSwitchError("");
  }, []);

  const discardAndSwitchBranch = useCallback(() => {
    branchChangeGuardRef.current?.onReset?.();
    const next = pendingBranch;
    setPendingBranch(null);
    setBranchSwitchError("");
    if (next != null) {
      persistAndReloadForBranch(next);
    }
  }, [pendingBranch, persistAndReloadForBranch]);

  const saveAndSwitchBranch = useCallback(async () => {
    const guard = branchChangeGuardRef.current;
    if (!guard?.onSave) {
      discardAndSwitchBranch();
      return;
    }
    setBranchSwitchBusy(true);
    setBranchSwitchError("");
    try {
      const saved = await guard.onSave();
      if (!saved) {
        setBranchSwitchError(
          "មិនអាចរក្សាទុកបានទេ។ សូមព្យាយាមម្តងទៀត ឬបោះបង់ការកែប្រែ។",
        );
        return;
      }
      guard.onReset?.();
      const next = pendingBranch;
      setPendingBranch(null);
      if (next != null) {
        persistAndReloadForBranch(next);
      }
    } catch (error) {
      setBranchSwitchError(error?.message || "មិនអាចរក្សាទុកបានទេ។");
    } finally {
      setBranchSwitchBusy(false);
    }
  }, [pendingBranch, discardAndSwitchBranch, persistAndReloadForBranch]);

  const isCountryStaff = countryScope != null;

  // What the sidebar's switcher lists: for country-level staff just their
  // own branch, then "all branches"; everyone else the accessible list.
  const sidebarBranches = useMemo(
    () =>
      countryScope
        ? [
            {
              id: countryScope.branchId,
              levelCode: "COUNTRY",
              nameKm: countryScope.nameKm || countryScope.nameEn,
              nameEn: countryScope.nameEn || countryScope.nameKm,
            },
            {
              id: "all",
              nameKm: "សាខាទាំងអស់",
              nameEn: "All branches",
              isAllOption: true,
            },
          ]
        : accessibleBranches,
    [countryScope, accessibleBranches],
  );

  // True while the account is working inside one concrete branch --
  // always for a normal secretary/leader, and for country-level staff only
  // while their own branch (not "all branches") is selected. Pages use this
  // instead of deriving it from the role, so the "all branches" view of a
  // country-level account behaves like an admin's.
  const isBranchScoped =
    isStaffRole && !(isCountryStaff && selectedBranch === "all");

  // Country-level staff looking at "all branches": everything is readable,
  // but activities, donations and documents can only be created in their
  // own branch, so those pages hide their create actions here.
  const isAllBranchesView = isCountryStaff && selectedBranch === "all";

  const value = useMemo(
    () => ({
      branches: accessibleBranches,
      sidebarBranches,
      selectedBranch,
      branchesReady,
      isCountryStaff,
      countryBranchId: countryScope?.branchId ?? null,
      isBranchScoped,
      isAllBranchesView,
      setSelectedBranch: requestBranchChange,
      switchBranchAndOpen,
      registerBranchChangeGuard,
    }),
    [
      accessibleBranches,
      sidebarBranches,
      selectedBranch,
      branchesReady,
      isCountryStaff,
      countryScope,
      isBranchScoped,
      isAllBranchesView,
      requestBranchChange,
      switchBranchAndOpen,
      registerBranchChangeGuard,
    ],
  );

  return (
    <BranchContext.Provider value={value}>
      {children}
      <BranchSwitchConfirmModal
        open={pendingBranch != null}
        busy={branchSwitchBusy}
        error={branchSwitchError}
        onCancel={cancelPendingBranchChange}
        onDiscard={discardAndSwitchBranch}
        onSave={saveAndSwitchBranch}
      />
    </BranchContext.Provider>
  );
}

function getBranchSwitchTarget(pathname) {
  const path = pathname || "/dashboard";

  // Entity/detail pages must not keep showing a record from the previous
  // branch after the sidebar branch changes. Return to the feature list so
  // the list reloads with the new branch selection.
  if (path.startsWith("/member/memberInfo/")) {
    return "/member";
  }

  if (path.startsWith("/activity/") && !path.startsWith("/activity/create")) {
    return "/activity";
  }

  if (path.startsWith("/branch/") && path !== "/branch/") {
    return "/branch";
  }

  if (path.startsWith("/donation/eventdonation/detail")) {
    return "/donation/eventdonation";
  }

  if (path.startsWith("/donation/sponsor/edit")) {
    return "/donation/sponsor";
  }

  return path;
}

function normalizeBranches(value) {
  if (!Array.isArray(value)) return [];

  return value
    .map((branch) => {
      if (typeof branch === "string") {
        return {
          id: branch,
          nameKm: branch,
          nameEn: branch,
        };
      }

      const id = branch?.value ?? branch?.id ?? branch?.branchId;

      if (id == null) return null;

      return {
        id: String(id),
        levelCode: String(branch.levelCode || "").toUpperCase(),
        nameKm:
          branch.labelKm ??
          branch.nameKm ??
          branch.branchNameKm ??
          branch.label ??
          branch.code ??
          `សាខា ${id}`,
        nameEn:
          branch.labelEn ??
          branch.nameEn ??
          branch.branchNameEn ??
          branch.label ??
          branch.code ??
          `Branch ${id}`,
      };
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        branchLevelRank(a.levelCode) - branchLevelRank(b.levelCode) ||
        a.nameKm.localeCompare(b.nameKm),
    );
}

// Provinces first, then districts, then communes; anything without a
// known level keeps its place after them.
function branchLevelRank(levelCode) {
  return { COUNTRY: -1, PROVINCE: 0, DISTRICT: 1, COMMUNE: 2 }[levelCode] ?? 3;
}

export function useBranch() {
  const context = useContext(BranchContext);

  if (!context) {
    return {
      branches: [],
      sidebarBranches: [],
      selectedBranch: "all",
      branchesReady: true,
      isCountryStaff: false,
      countryBranchId: null,
      isBranchScoped: false,
      isAllBranchesView: false,
      setSelectedBranch: () => {},
      registerBranchChangeGuard: () => () => {},
    };
  }

  return context;
}

// Convenience wrapper around registerBranchChangeGuard for a page/form with
// its own in-progress editing state. isDirty/onSave/onReset are read fresh
// on every call (via a ref) so the caller can pass plain inline functions
// without needing to memoize them themselves.
//
//   useBranchChangeGuard({
//     isDirty: () => hasUnsavedEdits,
//     onSave: async () => handleSave(members),   // must resolve truthy on success
//     onReset: () => { /* clear the form back to its starting state */ },
//   });
export function useBranchChangeGuard({ isDirty, onSave, onReset }) {
  const { registerBranchChangeGuard } = useBranch();
  const latestRef = useRef({ isDirty, onSave, onReset });
  latestRef.current = { isDirty, onSave, onReset };

  useEffect(() => {
    const guard = {
      isDirty: () => latestRef.current.isDirty?.() ?? false,
      onSave: (...args) => latestRef.current.onSave?.(...args),
      onReset: (...args) => latestRef.current.onReset?.(...args),
    };
    return registerBranchChangeGuard(guard);
  }, [registerBranchChangeGuard]);
}
