"use client";

import { useEffect, useMemo, useState } from "react";

import SearchableSelect from "@/components/forms/SearchableSelect";
import { useLanguage } from "@/context/LanguageContext";

import { getJson, toOptions } from "./reportShared";

// Branch level ids (see branch_levels): 1 province, 2 district, 3 commune.
const LEVEL_PROVINCE = "1";
const LEVEL_DISTRICT = "2";
const LEVEL_COMMUNE = "3";

const withAll = (options, allLabel) => [
  { value: "", labelKm: allLabel, labelEn: allLabel },
  ...options,
];

/*
 * The branch level + province / district / commune filters shared by the
 * Branches and Finance report tabs.
 *
 * - A level decides which pickers apply: a province branch only a province, a
 *   district branch a province and district, a commune branch all three. With
 *   no level every picker is there to narrow the full list.
 * - `query` is the filter as URL parameters, for the table and the Excel file.
 */
export function useBranchLocationFilters() {
  const { t } = useLanguage();

  const [level, setLevel] = useState("");
  const [provinceId, setProvinceId] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [communeId, setCommuneId] = useState("");

  const [provinces, setProvinces] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [communes, setCommunes] = useState([]);

  const showDistrict = level !== LEVEL_PROVINCE;
  const showCommune = level === "" || level === LEVEL_COMMUNE;

  useEffect(() => {
    let cancelled = false;

    getJson("/api/lookups/provinces", t("reportPage.loadFailed"))
      .then((data) => {
        if (!cancelled) setProvinces(toOptions(data));
      })
      .catch(() => {
        if (!cancelled) setProvinces([]);
      });

    return () => {
      cancelled = true;
    };
  }, [t]);

  useEffect(() => {
    let cancelled = false;

    if (!provinceId) {
      setDistricts([]);
      return undefined;
    }

    getJson(
      `/api/lookups/districts?provinceId=${encodeURIComponent(provinceId)}`,
      t("reportPage.loadFailed"),
    )
      .then((data) => {
        if (!cancelled) setDistricts(toOptions(data));
      })
      .catch(() => {
        if (!cancelled) setDistricts([]);
      });

    return () => {
      cancelled = true;
    };
  }, [provinceId, t]);

  useEffect(() => {
    let cancelled = false;

    if (!districtId) {
      setCommunes([]);
      return undefined;
    }

    getJson(
      `/api/lookups/communes?districtId=${encodeURIComponent(districtId)}`,
      t("reportPage.loadFailed"),
    )
      .then((data) => {
        if (!cancelled) setCommunes(toOptions(data));
      })
      .catch(() => {
        if (!cancelled) setCommunes([]);
      });

    return () => {
      cancelled = true;
    };
  }, [districtId, t]);

  const query = useMemo(() => {
    const params = new URLSearchParams();

    if (level) params.set("levelId", level);
    if (provinceId) params.set("provinceId", provinceId);
    if (showDistrict && districtId) params.set("districtId", districtId);
    if (showCommune && communeId) params.set("communeId", communeId);

    return params.toString();
  }, [level, provinceId, districtId, communeId, showDistrict, showCommune]);

  return {
    level,
    setLevel,
    provinceId,
    setProvinceId,
    districtId,
    setDistrictId,
    communeId,
    setCommuneId,
    provinces,
    districts,
    communes,
    showDistrict,
    showCommune,
    query,
  };
}

// The four pickers, as grid cells for the caller's filter row.
export function BranchLocationSelects({ filters }) {
  const { t } = useLanguage();

  const levelOptions = useMemo(
    () => [
      { value: "", labelKm: t("reportPage.allLevels"), labelEn: t("reportPage.allLevels") },
      { value: LEVEL_PROVINCE, labelKm: t("reportPage.levelProvince"), labelEn: t("reportPage.levelProvince") },
      { value: LEVEL_DISTRICT, labelKm: t("reportPage.levelDistrict"), labelEn: t("reportPage.levelDistrict") },
      { value: LEVEL_COMMUNE, labelKm: t("reportPage.levelCommune"), labelEn: t("reportPage.levelCommune") },
    ],
    [t],
  );

  return (
    <>
      <SearchableSelect
        name="report-branch-level"
        value={filters.level}
        options={levelOptions}
        placeholder={t("reportPage.branchLevel")}
        filterTone
        hideScrollbar
        onChange={(event) => {
          const next = event.target.value;

          filters.setLevel(next);

          // A picker the new level does not use must not keep filtering.
          if (next === LEVEL_PROVINCE) {
            filters.setDistrictId("");
            filters.setCommuneId("");
          } else if (next === LEVEL_DISTRICT) {
            filters.setCommuneId("");
          }
        }}
      />

      <SearchableSelect
        name="report-province"
        value={filters.provinceId}
        options={withAll(filters.provinces, t("reportPage.allProvinces"))}
        placeholder={t("reportPage.province")}
        filterTone
        hideScrollbar
        onChange={(event) => {
          filters.setProvinceId(event.target.value);
          filters.setDistrictId("");
          filters.setCommuneId("");
        }}
      />

      {filters.showDistrict && (
        <SearchableSelect
          name="report-district"
          value={filters.districtId}
          options={withAll(filters.districts, t("reportPage.allDistricts"))}
          placeholder={t("reportPage.district")}
          disabled={!filters.provinceId}
          filterTone
          hideScrollbar
          onChange={(event) => {
            filters.setDistrictId(event.target.value);
            filters.setCommuneId("");
          }}
        />
      )}

      {filters.showCommune && (
        <SearchableSelect
          name="report-commune"
          value={filters.communeId}
          options={withAll(filters.communes, t("reportPage.allCommunes"))}
          placeholder={t("reportPage.commune")}
          disabled={!filters.districtId}
          filterTone
          hideScrollbar
          onChange={(event) => filters.setCommuneId(event.target.value)}
        />
      )}
    </>
  );
}
