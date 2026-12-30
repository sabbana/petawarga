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
import { getBuildingProfileMeta, getOperationalStatusOptions } from '@/lib/labels';
import { useI18n } from '@/lib/i18n';
import { useToast } from './ui/toast';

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
  const toast = useToast();
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const meta = getBuildingProfileMeta(classification, locale);
  const statusOptions = getOperationalStatusOptions(locale);
  const [profile, setProfile] = useState<BuildingProfileDto | null>(null);
  const [categorySubtype, setCategorySubtype] = useState('');
  const [operationalStatus, setOperationalStatus] = useState<OperationalStatus>('UNKNOWN');
  const [operatingHours, setOperatingHours] = useState('');
  const [contactLabel, setContactLabel] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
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
      toast.success(isEn ? 'Building profile saved.' : 'Profil bangunan disimpan.');
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : isEn
            ? 'Failed to save building profile.'
            : 'Gagal menyimpan profil bangunan.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="mt-4 space-y-2.5 border-t border-border pt-3">
      <div>
        <h3 className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">
          {meta.heading}
        </h3>
        <p className="mt-0.5 text-[12px] text-muted-foreground">
          {isEn
            ? 'Subtype, status, hours, and description are shown when you share this place publicly (manager contact stays private).'
            : 'Jenis, status, jam operasional, dan deskripsi akan tampil saat titik ini dibagikan publik (kontak pengelola tetap privat).'}
        </p>
      </div>

      {loading ? (
        <p className="text-[12px] text-muted-foreground">
          {isEn ? 'Loading profile...' : 'Memuat profil...'}
        </p>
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
                <option value="">{isEn ? 'Select (optional)' : 'Pilih (opsional)'}</option>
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
                placeholder={
                  isEn ? 'e.g. Service post, small hall' : 'Contoh: Pos layanan, balai kecil'
                }
                className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
              />
            )}
          </div>

          <div className="space-y-1">
            <label
              htmlFor="profile-status"
              className="block text-[12px] font-medium text-muted-foreground"
            >
              {isEn ? 'Operational status' : 'Status operasional'}
            </label>
            <select
              id="profile-status"
              value={operationalStatus}
              onChange={(e) => setOperationalStatus(e.target.value as OperationalStatus)}
              className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-[13px] text-foreground sm:min-h-[36px]"
            >
              {statusOptions.map((opt) => (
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
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="profile-description"
                className="block text-[12px] font-medium text-muted-foreground"
              >
                {meta.descriptionLabel}
              </label>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {shortDescription.length}/300
              </span>
            </div>
            <textarea
              id="profile-description"
              rows={3}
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
            className="pw-pressable min-h-[44px] w-full rounded-[8px] border border-accent bg-accent-surface px-3 text-[13px] font-semibold text-accent hover:opacity-90 disabled:opacity-50 sm:min-h-[36px]"
          >
            {busy ? (isEn ? 'Saving...' : 'Menyimpan...') : isEn ? 'Save Profile' : 'Simpan Profil'}
          </button>
        </>
      )}
    </form>
  );
}
