import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ValidationIssue } from '@/core/adapter';
import { normalizeHashtags, renderTemplate, validateInstagramCaption } from '@/core/captions';
import { resolveDestinations } from '@/core/destinations';
import type {
  AccountGroup,
  ConnectedAccount,
  DestinationMetadata,
  GroupDefaults,
  LocalVideo,
  PublishDestination,
  PublishJob,
  YouTubePrivacy,
} from '@/core/types';
import { validateVideoCommon } from '@/core/validation';
import type { AppSettings, CaptionTemplate, MediaAccess, VideoCandidate } from '@/services/appServices.types';
import { useAppServices, useDataRefresh } from '@/ui/AppServicesContext';
import { CONSENT_VERSION } from '@/ui/compliance';
import { countCharacters, countHashtags, extractErrorMessage, utf8ByteLength } from '@/ui/utils/format';

export interface PublishReadinessInput {
  video: VideoCandidate | null;
  activeDestinations: readonly ConnectedAccount[];
  existingDestinations: readonly PublishDestination[];
  youtubeTitle: string;
  youtubeDescription: string;
  youtubeMadeForKids: boolean | null;
  instagramCaption: string;
  rightsConfirmed: boolean;
  isSubmitting: boolean;
}

export interface PublishReadinessResult {
  canPublish: boolean;
  buttonLabel: string;
  hasYouTube: boolean;
  hasInstagram: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  youtubeTitleCount: number;
  youtubeDescriptionBytes: number;
  instagramCaptionCount: number;
  instagramHashtagCount: number;
}

export function validateVideoCandidate(
  candidate: VideoCandidate,
  hasYouTube: boolean,
  hasInstagram: boolean,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const synthetic: LocalVideo = {
    id: 'candidate',
    assetId: candidate.assetId,
    fingerprint: 'candidate',
    localUri: candidate.previewUri,
    sizeBytes: candidate.sizeBytes ?? 1,
    durationMs: candidate.durationMs,
    width: candidate.width > 0 ? candidate.width : 1080,
    height: candidate.height > 0 ? candidate.height : 1920,
    mimeType: candidate.mimeType ?? 'video/mp4',
    createdAt: candidate.createdAt ?? 0,
  };

  if (hasYouTube) {
    const ytIssues = validateVideoCommon(synthetic, {
      minDurationMs: 1,
      maxBytes: 256_000_000_000,
    });
    for (const issue of ytIssues) {
      if (issue.code === 'size' && candidate.sizeBytes === null) continue;
      if (issue.code === 'mime' && candidate.mimeType === null) continue;
      issues.push({ ...issue, code: `yt_${issue.code}` });
    }
    if (candidate.durationMs > 900_000) {
      issues.push({
        severity: 'warning',
        code: 'yt_long',
        message: 'YouTube videos longer than 15 minutes require a verified channel.',
      });
    }
    if (
      candidate.durationMs > 180_000 ||
      (candidate.width > 0 && candidate.height > 0 && candidate.width > candidate.height)
    ) {
      issues.push({
        severity: 'warning',
        code: 'yt_not_short',
        message: 'YouTube Shorts must be vertical or square and 3 minutes or shorter.',
      });
    }
  }

  if (hasInstagram) {
    const igIssues = validateVideoCommon(synthetic, {
      minDurationMs: 3_000,
      maxDurationMs: 900_000,
      maxBytes: 300_000_000,
      allowedMimeTypes: ['video/mp4', 'video/quicktime'],
    });
    for (const issue of igIssues) {
      if (issue.code === 'size' && candidate.sizeBytes === null) continue;
      if (issue.code === 'mime' && candidate.mimeType === null) continue;
      issues.push({ ...issue, code: `ig_${issue.code}` });
    }
    if (
      candidate.width > 0 &&
      candidate.height > 0 &&
      Math.abs(candidate.width / candidate.height - 9 / 16) > 0.02
    ) {
      issues.push({
        severity: 'warning',
        code: 'ig_aspect',
        message: 'Instagram recommends a 9:16 vertical aspect ratio for Reels.',
      });
    }
  }

  return issues;
}

export function evaluatePublishReadiness(input: PublishReadinessInput): PublishReadinessResult {
  const {
    video,
    activeDestinations,
    existingDestinations,
    youtubeTitle,
    youtubeDescription,
    youtubeMadeForKids,
    instagramCaption,
    rightsConfirmed,
    isSubmitting,
  } = input;

  const hasYouTube = activeDestinations.some((a) => a.platform === 'youtube');
  const hasInstagram = activeDestinations.some((a) => a.platform === 'instagram');

  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (video) {
    const videoIssues = validateVideoCandidate(video, hasYouTube, hasInstagram);
    for (const issue of videoIssues) {
      if (issue.severity === 'error') errors.push(issue);
      else warnings.push(issue);
    }
  }

  const youtubeTitleCount = countCharacters(youtubeTitle);
  const youtubeDescriptionBytes = utf8ByteLength(youtubeDescription);
  const instagramCaptionCount = countCharacters(instagramCaption);
  const instagramHashtagCount = countHashtags(instagramCaption);

  if (hasYouTube) {
    if (youtubeTitle.trim().length === 0) {
      errors.push({
        severity: 'error',
        code: 'yt_title_required',
        message: 'Enter a YouTube title.',
      });
    } else if (youtubeTitleCount > 100) {
      errors.push({
        severity: 'error',
        code: 'yt_title_length',
        message: 'YouTube title must be 100 characters or fewer.',
      });
    }
    if (/[<>]/.test(youtubeTitle)) {
      errors.push({
        severity: 'error',
        code: 'yt_title_chars',
        message: 'YouTube title cannot contain < or > characters.',
      });
    }
    if (youtubeDescriptionBytes > 5000) {
      errors.push({
        severity: 'error',
        code: 'yt_description_length',
        message: 'YouTube description exceeds the 5000-byte limit.',
      });
    }
    if (/[<>]/.test(youtubeDescription)) {
      errors.push({
        severity: 'error',
        code: 'yt_description_chars',
        message: 'YouTube description cannot contain < or > characters.',
      });
    }
    if (youtubeMadeForKids === null) {
      errors.push({
        severity: 'error',
        code: 'yt_made_for_kids_required',
        message: 'Select whether this video is Made for Kids.',
      });
    }
  }

  if (hasInstagram) {
    for (const issue of validateInstagramCaption(instagramCaption)) {
      if (issue.severity === 'error') errors.push(issue);
      else warnings.push(issue);
    }
  }

  const activeIds = new Set(activeDestinations.map((a) => a.id));
  const duplicateActive = existingDestinations.filter((d) => activeIds.has(d.accountId));
  if (duplicateActive.length > 0) {
    errors.push({
      severity: 'error',
      code: 'duplicate_destination',
      message: 'Some accounts already have this video. Uncheck them.',
    });
  }

  const destinationCount = activeDestinations.length;
  const buttonLabel =
    destinationCount === 1 ? 'Upload to 1 destination' : `Upload to ${destinationCount} destinations`;

  const canPublish =
    !isSubmitting &&
    video !== null &&
    destinationCount >= 1 &&
    (!hasYouTube || youtubeMadeForKids !== null) &&
    rightsConfirmed &&
    errors.length === 0;

  return {
    canPublish,
    buttonLabel,
    hasYouTube,
    hasInstagram,
    errors,
    warnings,
    youtubeTitleCount,
    youtubeDescriptionBytes,
    instagramCaptionCount,
    instagramHashtagCount,
  };
}

function candidateMatchesVideo(candidate: VideoCandidate, video: LocalVideo): boolean {
  if (candidate.assetId && video.assetId && candidate.assetId === video.assetId) {
    return true;
  }
  if (
    candidate.sizeBytes !== null &&
    candidate.sizeBytes === video.sizeBytes &&
    Math.abs(candidate.durationMs - video.durationMs) < 500
  ) {
    return true;
  }
  return false;
}

export function usePublishForm() {
  const services = useAppServices();
  const { dataVersion, notifyDataChanged } = useDataRefresh();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [mediaAccess, setMediaAccess] = useState<MediaAccess>('undetermined');
  const [video, setVideo] = useState<VideoCandidate | null>(null);
  const [persistedVideo, setPersistedVideo] = useState<LocalVideo | null>(null);
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [groups, setGroups] = useState<AccountGroup[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [deselectedAccountIds, setDeselectedAccountIds] = useState<Set<string>>(() => new Set());
  const [existingDestinations, setExistingDestinations] = useState<PublishDestination[]>([]);

  const [caption, setCaption] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [templateHashtags, setTemplateHashtags] = useState<string[]>([]);
  const [youtubeTitleOverride, setYoutubeTitleOverride] = useState<string | null>(null);
  const [youtubeDescriptionOverride, setYoutubeDescriptionOverride] = useState<string | null>(null);
  const [youtubePrivacy, setYoutubePrivacy] = useState<YouTubePrivacy>('public');
  const [youtubeMadeForKids, setYoutubeMadeForKids] = useState<boolean | null>(null);
  const [youtubeCategoryId, setYoutubeCategoryId] = useState<string>('22');
  const [instagramCaptionOverride, setInstagramCaptionOverride] = useState<string | null>(null);
  const [instagramShareToFeed, setInstagramShareToFeed] = useState<boolean>(true);
  const [rightsConfirmed, setRightsConfirmed] = useState<boolean>(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reauthorizingAccountId, setReauthorizingAccountId] = useState<string | null>(null);

  const initializedSelectionRef = useRef(false);
  const submittingRef = useRef(false);
  // The newest Photos video is offered once, on first load. Later reloads (e.g. after a
  // post clears the form) must not put it back.
  const autoPickedVideoRef = useRef(false);

  const fallbackDefaults = useMemo<GroupDefaults>(
    () => services.groups.defaultGroupDefaults(),
    [services.groups],
  );

  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    setReloadTick((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const [access, loadedAccounts, loadedGroups, loadedSettings] = await Promise.all([
          services.media.getAccess(),
          services.accounts.list(),
          services.groups.list(),
          services.settings.get(),
        ]);
        if (cancelled) return;

        setMediaAccess(access);
        setAccounts(loadedAccounts);
        setGroups(loadedGroups);
        setSettings(loadedSettings);

        const groupIdSet = new Set(loadedGroups.map((g) => g.id));
        if (!initializedSelectionRef.current) {
          initializedSelectionRef.current = true;
          let initialGroupIds: string[] = [];
          if (loadedSettings.rememberLastGroup && loadedSettings.lastGroupIds.length > 0) {
            initialGroupIds = loadedSettings.lastGroupIds.filter((id) => groupIdSet.has(id));
          } else if (loadedSettings.defaultGroupId && groupIdSet.has(loadedSettings.defaultGroupId)) {
            initialGroupIds = [loadedSettings.defaultGroupId];
          }
          setSelectedGroupIds(initialGroupIds);

          const primary = loadedGroups.find((g) => g.id === initialGroupIds[0]);
          if (primary) {
            setYoutubeCategoryId(primary.defaults.youtube.categoryId);
            setInstagramShareToFeed(primary.defaults.instagram.shareToFeed);
          }
        } else {
          setSelectedGroupIds((prev) => prev.filter((id) => groupIdSet.has(id)));
        }

        if ((access === 'all' || access === 'limited') && !autoPickedVideoRef.current) {
          autoPickedVideoRef.current = true;
          const latest = await services.media.latestVideo();
          if (!cancelled) {
            setVideo((current) => current ?? latest);
          }
        }
        if (!cancelled) {
          setLoadError(null);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(extractErrorMessage(error, 'Failed to load publish screen data.'));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [services, dataVersion, reloadTick]);

  const primaryGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupIds[0]) ?? null,
    [groups, selectedGroupIds],
  );

  const activeDefaults = primaryGroup?.defaults ?? fallbackDefaults;

  const mergedHashtags = useMemo(() => {
    const selectedSet = new Set(selectedGroupIds);
    const allTags = groups.filter((g) => selectedSet.has(g.id)).flatMap((g) => g.defaults.hashtags);
    return normalizeHashtags([...templateHashtags, ...allTags]);
  }, [groups, selectedGroupIds, templateHashtags]);

  /** Tap a template to fill the caption, YouTube title and hashtags; tap it again to undo. */
  const applyTemplate = useCallback(
    (template: CaptionTemplate) => {
      setYoutubeDescriptionOverride(null);
      setInstagramCaptionOverride(null);
      if (selectedTemplateId === template.id) {
        setSelectedTemplateId(null);
        setTemplateHashtags([]);
        setYoutubeTitleOverride(null);
        setCaption((current) => (current === template.description ? '' : current));
        return;
      }
      setSelectedTemplateId(template.id);
      setTemplateHashtags(template.hashtags);
      setYoutubeTitleOverride(template.title.trim() ? template.title : null);
      setCaption(template.description);
    },
    [selectedTemplateId],
  );

  const allFromSelectedGroups = useMemo(
    () => resolveDestinations(groups, accounts, selectedGroupIds, []),
    [groups, accounts, selectedGroupIds],
  );

  const activeResolution = useMemo(
    () => resolveDestinations(groups, accounts, selectedGroupIds, deselectedAccountIds),
    [groups, accounts, selectedGroupIds, deselectedAccountIds],
  );

  const youtubeTitle = useMemo(() => {
    if (youtubeTitleOverride !== null) return youtubeTitleOverride;
    return renderTemplate(activeDefaults.youtube.titleTemplate, caption, mergedHashtags);
  }, [youtubeTitleOverride, activeDefaults.youtube.titleTemplate, caption, mergedHashtags]);

  const youtubeDescription = useMemo(() => {
    if (youtubeDescriptionOverride !== null) return youtubeDescriptionOverride;
    return renderTemplate(activeDefaults.youtube.descriptionTemplate, caption, mergedHashtags);
  }, [youtubeDescriptionOverride, activeDefaults.youtube.descriptionTemplate, caption, mergedHashtags]);

  const instagramCaption = useMemo(() => {
    if (instagramCaptionOverride !== null) return instagramCaptionOverride;
    return renderTemplate(activeDefaults.instagram.captionTemplate, caption, mergedHashtags);
  }, [instagramCaptionOverride, activeDefaults.instagram.captionTemplate, caption, mergedHashtags]);

  useEffect(() => {
    let cancelled = false;
    const candidate = video;
    const accountIds = allFromSelectedGroups.destinations.map((a) => a.id);

    if (!candidate || accountIds.length === 0) {
      return;
    }

    async function checkDuplicates() {
      try {
        let knownVideoId: string | null = null;
        if (persistedVideo && candidate && candidateMatchesVideo(candidate, persistedVideo)) {
          knownVideoId = persistedVideo.id;
        } else if (candidate) {
          const pastJobs = await services.publishing.history(50);
          const match = pastJobs.find(
            (entry) => entry.video && candidateMatchesVideo(candidate, entry.video),
          );
          knownVideoId = match?.video?.id ?? null;
        }

        if (!knownVideoId) {
          if (!cancelled) setExistingDestinations([]);
          return;
        }

        const existing = await services.publishing.findExisting(knownVideoId, accountIds);
        if (!cancelled) {
          setExistingDestinations(existing);
        }
      } catch {
        if (!cancelled) {
          setExistingDestinations([]);
        }
      }
    }

    void checkDuplicates();
    return () => {
      cancelled = true;
    };
  }, [video, persistedVideo, allFromSelectedGroups.destinations, services.publishing]);

  const effectiveExistingDestinations = useMemo(
    () => (video && allFromSelectedGroups.destinations.length > 0 ? existingDestinations : []),
    [video, allFromSelectedGroups.destinations.length, existingDestinations],
  );

  const readiness = useMemo(
    () =>
      evaluatePublishReadiness({
        video,
        activeDestinations: activeResolution.destinations,
        existingDestinations: effectiveExistingDestinations,
        youtubeTitle,
        youtubeDescription,
        youtubeMadeForKids,
        instagramCaption,
        rightsConfirmed,
        isSubmitting,
      }),
    [
      video,
      activeResolution.destinations,
      effectiveExistingDestinations,
      youtubeTitle,
      youtubeDescription,
      youtubeMadeForKids,
      instagramCaption,
      rightsConfirmed,
      isSubmitting,
    ],
  );

  const toggleGroup = useCallback(
    (groupId: string) => {
      setSubmitError(null);
      setSelectedGroupIds((prev) => {
        const exists = prev.includes(groupId);
        const next = exists ? prev.filter((id) => id !== groupId) : [...prev, groupId];
        if (!exists && prev.length === 0) {
          const newlyPrimary = groups.find((g) => g.id === groupId);
          if (newlyPrimary) {
            setYoutubeCategoryId(newlyPrimary.defaults.youtube.categoryId);
            setInstagramShareToFeed(newlyPrimary.defaults.instagram.shareToFeed);
          }
        }
        return next;
      });
    },
    [groups],
  );

  const toggleAccount = useCallback((accountId: string) => {
    setSubmitError(null);
    setDeselectedAccountIds((prev) => {
      const next = new Set(prev);
      if (next.has(accountId)) next.delete(accountId);
      else next.add(accountId);
      return next;
    });
  }, []);

  const chooseVideo = useCallback(async () => {
    setSubmitError(null);
    try {
      const picked = await services.media.pickVideo();
      if (picked) {
        setVideo(picked);
        setPersistedVideo(null);
      }
    } catch (error) {
      setSubmitError(extractErrorMessage(error, 'Could not pick a video.'));
    }
  }, [services.media]);

  const requestMediaAccess = useCallback(async () => {
    setSubmitError(null);
    try {
      const access = await services.media.requestAccess();
      setMediaAccess(access);
      if (access === 'all' || access === 'limited') {
        const latest = await services.media.latestVideo();
        if (latest) {
          setVideo(latest);
          setPersistedVideo(null);
        }
      }
    } catch (error) {
      setSubmitError(extractErrorMessage(error, 'Could not request photo library access.'));
    }
  }, [services.media]);

  const presentLimitedPicker = useCallback(async () => {
    setSubmitError(null);
    try {
      await services.media.presentLimitedPicker();
      const latest = await services.media.latestVideo();
      if (latest) {
        setVideo(latest);
        setPersistedVideo(null);
      }
    } catch (error) {
      setSubmitError(extractErrorMessage(error, 'Could not open limited photo picker.'));
    }
  }, [services.media]);

  const reauthorizeAccount = useCallback(
    async (accountId: string) => {
      setSubmitError(null);
      setReauthorizingAccountId(accountId);
      try {
        await services.accounts.reauthorize(accountId);
        notifyDataChanged();
      } catch (error) {
        setSubmitError(extractErrorMessage(error, 'Reauthorization failed.'));
      } finally {
        setReauthorizingAccountId(null);
      }
    },
    [services.accounts, notifyDataChanged],
  );

  const buildDestinationPayload = useCallback((): {
    account: ConnectedAccount;
    metadata: DestinationMetadata;
  }[] => {
    return activeResolution.destinations.map((account) => {
      if (account.platform === 'youtube') {
        return {
          account,
          metadata: {
            platform: 'youtube',
            title: youtubeTitle.trim(),
            description: youtubeDescription,
            privacy: youtubePrivacy,
            madeForKids: youtubeMadeForKids === true,
            categoryId: youtubeCategoryId,
            tags: [...activeDefaults.youtube.tags],
          },
        };
      }
      return {
        account,
        metadata: {
          platform: 'instagram',
          caption: instagramCaption,
          shareToFeed: instagramShareToFeed,
        },
      };
    });
  }, [
    activeResolution.destinations,
    youtubeTitle,
    youtubeDescription,
    youtubePrivacy,
    youtubeMadeForKids,
    youtubeCategoryId,
    activeDefaults.youtube.tags,
    instagramCaption,
    instagramShareToFeed,
  ]);

  const submitPublish = useCallback(async (): Promise<PublishJob | null> => {
    if (submittingRef.current || !readiness.canPublish || !video) {
      return null;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const localVideo =
        persistedVideo && candidateMatchesVideo(video, persistedVideo)
          ? persistedVideo
          : await services.media.persist(video);
      setPersistedVideo(localVideo);

      const payload = buildDestinationPayload();
      const accountIds = payload.map((item) => item.account.id);
      const duplicates = await services.publishing.findExisting(localVideo.id, accountIds);
      if (duplicates.length > 0) {
        setExistingDestinations(duplicates);
        setSubmitError('Some accounts already have this video. Uncheck them.');
        return null;
      }

      const job = await services.publishing.publish({
        video: localVideo,
        caption,
        groupIds: [...selectedGroupIds],
        destinations: payload.map((item) => ({
          accountId: item.account.id,
          metadata: item.metadata,
        })),
        rightsConfirmedAt: Date.now(),
        consentVersion: CONSENT_VERSION,
      });

      if (settings?.rememberLastGroup) {
        await services.settings.update({ lastGroupIds: [...selectedGroupIds] });
      }

      // Posted: clear the form so the next post starts from "+ Video". Groups stay picked.
      setVideo(null);
      setPersistedVideo(null);
      setCaption('');
      setSelectedTemplateId(null);
      setTemplateHashtags([]);
      setYoutubeTitleOverride(null);
      setYoutubeDescriptionOverride(null);
      setInstagramCaptionOverride(null);
      setYoutubeMadeForKids(null);
      setDeselectedAccountIds(new Set());
      setExistingDestinations([]);
      setRightsConfirmed(false);
      notifyDataChanged();
      return job;
    } catch (error) {
      setSubmitError(extractErrorMessage(error, 'Could not start upload.'));
      return null;
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }, [
    readiness,
    video,
    persistedVideo,
    services.media,
    services.publishing,
    services.settings,
    buildDestinationPayload,
    caption,
    selectedGroupIds,
    settings,
    notifyDataChanged,
  ]);

  return {
    loading,
    loadError,
    submitError,
    reload,
    mediaAccess,
    video,
    accounts,
    groups,
    selectedGroupIds,
    deselectedAccountIds,
    availableAccounts: allFromSelectedGroups.destinations,
    activeDestinations: activeResolution.destinations,
    blockedAccounts: allFromSelectedGroups.blocked,
    existingDestinations: effectiveExistingDestinations,
    caption,
    setCaption,
    templates: settings?.templates ?? [],
    selectedTemplateId,
    applyTemplate,
    hashtags: mergedHashtags,
    youtubeTitle,
    setYoutubeTitle: setYoutubeTitleOverride,
    youtubeDescription,
    setYoutubeDescription: setYoutubeDescriptionOverride,
    youtubePrivacy,
    setYoutubePrivacy,
    youtubeMadeForKids,
    setYoutubeMadeForKids,
    youtubeCategoryId,
    setYoutubeCategoryId,
    instagramCaption,
    setInstagramCaption: setInstagramCaptionOverride,
    instagramShareToFeed,
    setInstagramShareToFeed,
    rightsConfirmed,
    setRightsConfirmed,
    readiness,
    isSubmitting,
    reauthorizingAccountId,
    toggleGroup,
    toggleAccount,
    chooseVideo,
    requestMediaAccess,
    presentLimitedPicker,
    reauthorizeAccount,
    buildDestinationPayload,
    submitPublish,
  };
}
