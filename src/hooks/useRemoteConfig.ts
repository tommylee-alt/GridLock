import {useCallback, useEffect, useState} from 'react';
import type {RemoteGameConfig} from '../types/game';
import {
  clearUpdateAnnouncementInFirestore,
  fetchRemoteConfigOnce,
  loadCachedRemoteConfig,
  publishDefaultConfigToFirestore,
  publishUpdateAnnouncementToFirestore,
  saveApkUrlToFirestore,
  saveCachedRemoteConfig,
  subscribeToRemoteConfig,
} from '../utils/remoteConfig';
import {APP_VERSION} from '../utils/version';

const DISMISSED_ANNOUNCEMENTS_KEY = 'gridlock_xo_dismissed_announcements_v1';

function readDismissedIds(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_ANNOUNCEMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeDismissedId(id: string) {
  try {
    const existing = readDismissedIds();
    if (!existing.includes(id)) {
      const next = [...existing.slice(-19), id];
      localStorage.setItem(DISMISSED_ANNOUNCEMENTS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage errors
  }
}

export function useRemoteConfig(isOnline: boolean) {
  const [config, setConfig] = useState<RemoteGameConfig>(loadCachedRemoteConfig);
  const [dismissedIds, setDismissedIds] = useState<string[]>(readDismissedIds);
  const [snoozedAnnouncementOpen, setSnoozedAnnouncementOpen] = useState(false);

  const applyConfigPatch = useCallback((patch: Partial<RemoteGameConfig>) => {
    setConfig((prev) => {
      const next: RemoteGameConfig = {
        aiSettings: patch.aiSettings ?? prev.aiSettings,
        themes: patch.themes ?? prev.themes,
        announcements: patch.announcements ?? prev.announcements,
        lastSyncedAt: patch.lastSyncedAt ?? prev.lastSyncedAt,
      };
      saveCachedRemoteConfig(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    const unsubscribe = subscribeToRemoteConfig(applyConfigPatch);
    return () => {
      unsubscribe();
    };
  }, [isOnline, applyConfigPatch]);

  const refreshConfig = useCallback(async (): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return false;
    }
    const patch = await fetchRemoteConfigOnce();
    if (patch.aiSettings || patch.themes || patch.announcements) {
      applyConfigPatch(patch);
      return true;
    }
    return false;
  }, [applyConfigPatch]);

  const announcement = config.announcements;
  const announcementSignature = `${announcement.id}:${announcement.versionNotice}:${announcement.message}`;
  const cleanNoticeVersion = announcement.versionNotice.replace(/^v/i, '').trim();
  const alreadyOnTargetUpdate =
    announcement.tone === 'update' &&
    Boolean(cleanNoticeVersion) &&
    cleanNoticeVersion === APP_VERSION;

  const isAnnouncementVisible =
    announcement.active &&
    Boolean(announcement.message || announcement.title) &&
    !alreadyOnTargetUpdate &&
    !snoozedAnnouncementOpen &&
    (announcement.remindOnReopen || !dismissedIds.includes(announcementSignature));

  const dismissAnnouncement = useCallback(() => {
    setSnoozedAnnouncementOpen(true);
    if (!announcement.remindOnReopen && announcement.dismissible) {
      writeDismissedId(announcementSignature);
      setDismissedIds((prev) =>
        prev.includes(announcementSignature) ? prev : [...prev, announcementSignature]
      );
    }
  }, [announcement.remindOnReopen, announcement.dismissible, announcementSignature]);

  const triggerAnnouncementReopen = useCallback(() => {
    setSnoozedAnnouncementOpen(false);
  }, []);

  const publishDefaultsAsAdmin = useCallback(async () => {
    await publishDefaultConfigToFirestore();
    await refreshConfig();
  }, [refreshConfig]);

  const broadcastUpdateNotice = useCallback(async () => {
    await publishUpdateAnnouncementToFirestore();
    await refreshConfig();
  }, [refreshConfig]);

  const clearUpdateNotice = useCallback(async () => {
    await clearUpdateAnnouncementInFirestore();
    await refreshConfig();
  }, [refreshConfig]);

  const saveAdminApkUrl = useCallback(
    async (apkUrl: string) => {
      await saveApkUrlToFirestore(apkUrl);
      await refreshConfig();
    },
    [refreshConfig]
  );

  return {
    config,
    isAnnouncementVisible,
    dismissAnnouncement,
    triggerAnnouncementReopen,
    refreshConfig,
    publishDefaultsAsAdmin,
    broadcastUpdateNotice,
    clearUpdateNotice,
    saveAdminApkUrl,
  };
}
