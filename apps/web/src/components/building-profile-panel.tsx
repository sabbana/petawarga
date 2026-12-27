'use client';

import type {
  BuildingClassification,
  BuildingProfileDto,
  OperationalStatus,
} from '@petawarga/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import {
  ApiClientError,
  getBuildingProfile,
  saveBuildingProfile,
} from '@/lib/api-client';
import { getBuildingProfileMeta, OPERATIONAL_STATUS_OPTIONS } from '@/lib/labels';

interface BuildingProfilePanelProps {
  workspaceId: string;
  buildingId: string;
  classification: BuildingClassification;
}

export default function BuildingProfilePanel({
  workspaceId,
  buildingId,
  classification,
}: BuildingProfilePanelProps) {
  const meta = getBuildingProfileMeta(classification);
  const [profile, setProfile] = useState<BuildingProfileDto | null>(null);
  const [categorySubtype, setCategorySubtype] = useState('');
  const [operationalStatus, setOperationalStatus] = useState<OperationalStatus>('UNKNOWN');
  const [operatingHours, setOperatingHours] = useState('');
  const [contactLabel, setContactLabel] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotice(null);
    setError(null);
    void getBuildingProfile(workspaceId, buildingId)
      .then((data) => {
        if (!active) return;
        setProfile(data);
        setCategorySubtype(data?.categorySubtype ?? '');
        setOperationalStatus(data?.operationalStatus ?? 'UNKNOWN');
        setOperatingHours(data?.operatingHours ?? '');
        setContactLabel(data?.contactLabel ?? '');
        setShortDescription(data?.shortDescription ?? '');
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [buildingId, workspaceId]);

  async function handleSave(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const saved = await saveBuildingProfile(
        workspaceId,
        buildingId,
        {
          categorySubtype: categorySubtype.trim() || null,
          operationalStatus,
          operatingHours: operatingHours.trim() || null,
          contactLabel: contactLabel.trim() || null,
          shortDescription: shortDescription.trim() || null,
        },
        profile?.version,
      );
      setProfile(saved);
      setNotice('Profil bangunan disimpan.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gagal menyimpan profil bangunan.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="mt-4 space-y-2.5 border-t border-border pt-3">
      <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
        {meta.heading}
      </h3>

      {loading ? (
        <p className="text-[12px] text-muted-foreground">Memuat profil...</p>
      ) : (
        <>
          <div className="space-y-1">
            <label
              htmlFor="profile-subtype"
              className="block text-[12px] font-medium text-muted-foreground"
            >
              {meta.subtypeLabel}
            </label>
            {meta.subtypeOptions.length > 0 ? (
              <select
                id="profile-subtype"
                value={categorySubtype}
                onChange={(e) => setCategorySubtype(e.target.value)}
                className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
              >
                <option value="">Pilih (opsional)</option>
                {meta.subtypeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                {categorySubtype && !meta.subtypeOptions.includes(categorySubtype) && (
                  <option value={categorySubtype}>{categorySubtype}</option>
                )}
              </select>
            ) : (
              <input
                id="profile-subtype"
                type="text"
                maxLength={80}
                value={categorySubtype}
                onChange={(e) => setCategorySubtype(e.target.value)}
                placeholder="Contoh: Pos layanan, balai kecil"
                className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
              />
            )}
          </div>

          <div className="space-y-1">
            <label
              htmlFor="profile-status"
              className="block text-[12px] font-medium text-muted-foreground"
            >
              Status operasional
            </label>
            <select
              id="profile-status"
              value={operationalStatus}
              onChange={(e) => setOperationalStatus(e.target.value as OperationalStatus)}
              className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
            >
              {OPERATIONAL_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="profile-hours"
              className="block text-[12px] font-medium text-muted-foreground"
            >
              {meta.hoursLabel}
            </label>
            <input
              id="profile-hours"
              type="text"
              maxLength={120}
              value={operatingHours}
              onChange={(e) => setOperatingHours(e.target.value)}
              placeholder={meta.hoursPlaceholder}
              className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="profile-contact"
              className="block text-[12px] font-medium text-muted-foreground"
            >
              {meta.contactLabel}
            </label>
            <input
              id="profile-contact"
              type="text"
              maxLength={120}
              value={contactLabel}
              onChange={(e) => setContactLabel(e.target.value)}
              placeholder={meta.contactPlaceholder}
              className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="profile-description"
              className="block text-[12px] font-medium text-muted-foreground"
            >
              {meta.descriptionLabel}
            </label>
            <textarea
              id="profile-description"
              rows={2}
              maxLength={300}
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              placeholder={meta.descriptionPlaceholder}
              className="w-full rounded-[8px] border border-border bg-background px-3 py-2 text-[13px] text-foreground"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] w-full rounded-[8px] border border-accent bg-accent-surface px-3 text-[13px] font-medium text-accent hover:opacity-90 disabled:opacity-50 sm:min-h-[36px]"
          >
            {busy ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </>
      )}

      {notice && (
        <p role="status" className="text-[12px] text-accent">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-[12px] text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
