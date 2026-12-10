import React, { useState } from 'react';
import { Film, Image as ImageIcon, Loader2, Sparkles, Upload } from 'lucide-react';
import { uploadMediaFile } from '../lib/firebase';
import { createPost, createStory } from '../lib/vybexService';
import type { MediaType, UserProfile } from '../types/vybex';
import {
  extractHashtags,
  extractMentions,
  sanitizeExternalUrl,
  validateCaption,
  validateMediaFile,
} from '../utils/socialLogic';
import { ResilientMedia } from './MediaAvatar';

type CreateTarget = 'post' | 'reel' | 'story';

export function CreateView({
  currentUser,
  allUsers,
  initialMode = 'post',
  onPublished,
}: {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  initialMode?: CreateTarget;
  onPublished: (target: CreateTarget) => void;
}) {
  const [target, setTarget] = useState<CreateTarget>(initialMode);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>(
    initialMode === 'reel' ? 'video' : 'image'
  );
  const [caption, setCaption] = useState('');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    const err = validateMediaFile(selected, 'both');
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setFile(selected);
    setExternalUrl('');
    setMediaType(selected.type.startsWith('video/') ? 'video' : 'image');
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const handleExternalUrlChange = (val: string) => {
    setExternalUrl(val);
    setFile(null);
    setPreviewUrl(val);
    if (val.match(/\.(mp4|webm|mov)(\?|$)/i)) {
      setMediaType('video');
    } else if (target !== 'reel') {
      setMediaType('image');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const capErr = validateCaption(caption, target === 'story');
    if (capErr) return setError(capErr);

    let finalUrl = sanitizeExternalUrl(externalUrl);
    if (!file && !finalUrl) {
      return setError('Please upload a photo or video file (or provide a valid HTTPS media URL).');
    }

    setSubmitting(true);
    try {
      if (file) {
        const folder = target === 'story' ? 'stories' : 'posts';
        finalUrl = await uploadMediaFile(
          file,
          `${folder}/${currentUser.uid}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '')}`,
          setUploadPct
        );
      }

      if (target === 'story') {
        await createStory(currentUser, {
          mediaType,
          mediaUrl: finalUrl,
          caption,
        });
      } else {
        await createPost(
          currentUser,
          {
            kind: target,
            mediaType,
            mediaUrl: finalUrl,
            caption,
          },
          allUsers
        );
      }
      setFile(null);
      setPreviewUrl('');
      setExternalUrl('');
      setCaption('');
      onPublished(target);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publishing failed.');
    } finally {
      setSubmitting(false);
      setUploadPct(null);
    }
  };

  const detectedTags = extractHashtags(caption);
  const detectedMentions = extractMentions(caption);

  return (
    <div className="max-w-2xl mx-auto py-4 sm:py-6 px-4 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Create</h1>
          <p className="text-sm text-[#6B6B76] dark:text-[#9494A0]">
            Publish a photo post, vertical reel, or 24-hour story.
          </p>
        </div>

        {/* Segmented Target Selector */}
        <div
          role="tablist"
          aria-label="Content format"
          className="inline-flex items-center p-1 rounded-xl bg-[#ECECF0] dark:bg-[#1A1A1F] self-start"
        >
          {(
            [
              { id: 'post', label: 'Post' },
              { id: 'reel', label: 'Reel' },
              { id: 'story', label: 'Story' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={target === item.id}
              onClick={() => {
                setTarget(item.id);
                setError('');
              }}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                target === item.id
                  ? 'bg-white dark:bg-[#2A2A32] text-[#111113] dark:text-white shadow-sm'
                  : 'text-[#6B6B76] dark:text-[#9494A0] hover:text-[#111113] dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#131316] border border-[#E5E5EA] dark:border-[#232329] rounded-2xl p-5 space-y-5"
      >
        {/* Upload / Preview Zone */}
        <div className="space-y-3">
          {previewUrl ? (
            <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3] max-h-[400px]">
              <ResilientMedia
                mediaType={mediaType}
                mediaUrl={previewUrl}
                alt="Upload preview"
                controls={mediaType === 'video'}
                className="w-full h-full object-contain"
              />
              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setPreviewUrl('');
                  setExternalUrl('');
                }}
                className="absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-black/70 text-white text-xs font-semibold hover:bg-black cursor-pointer"
              >
                Replace media
              </button>
            </div>
          ) : (
            <label
              htmlFor="create-media-input"
              className="flex flex-col items-center justify-center gap-3 py-12 px-6 rounded-xl border border-dashed border-[#D1D1D6] dark:border-[#2E2E36] bg-[#FAFAFA] dark:bg-[#0E0E11] hover:border-[#FF3B30] transition-colors cursor-pointer text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#FF3B30]/10 text-[#FF3B30] flex items-center justify-center">
                {target === 'reel' ? (
                  <Film className="w-6 h-6" />
                ) : (
                  <ImageIcon className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold">
                  Choose a photo or video to upload
                </p>
                <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">
                  Images up to 15 MB · Videos up to 50 MB (MP4, WebM, MOV)
                </p>
              </div>
              <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#111113] dark:bg-[#F4F4F6] text-white dark:text-[#111113] text-xs font-semibold">
                <Upload className="w-3.5 h-3.5" />
                Select from device
              </span>
            </label>
          )}
          <input
            id="create-media-input"
            type="file"
            accept="image/*,video/*"
            onChange={handleFileChange}
            className="sr-only"
          />

          <div className="space-y-1">
            <label htmlFor="create-media-url" className="block text-xs font-medium text-[#6B6B76] dark:text-[#9494A0]">
              Or paste a hosted HTTPS image/video URL
            </label>
            <input
              id="create-media-url"
              type="url"
              value={externalUrl}
              onChange={(e) => handleExternalUrlChange(e.target.value)}
              placeholder="https://..."
              className="w-full h-10 px-3.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0E0E11] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30]"
            />
          </div>
        </div>

        {/* Caption & Hashtag Parser */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="create-caption" className="text-xs font-semibold">
              Caption
            </label>
            <span className="text-xs text-[#6B6B76] dark:text-[#9494A0] font-mono tabular-nums">
              {caption.length}/{target === 'story' ? 200 : 2200}
            </span>
          </div>
          <textarea
            id="create-caption"
            rows={3}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Write a caption... Use #hashtags and @mentions"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] dark:bg-[#0E0E11] border border-[#E5E5EA] dark:border-[#232329] text-sm focus:outline-none focus:ring-2 focus:ring-[#FF3B30] resize-none"
          />
          {(detectedTags.length > 0 || detectedMentions.length > 0) && (
            <p className="text-xs text-[#6B6B76] dark:text-[#9494A0]">
              Detected:{' '}
              {[...detectedTags.map((t) => `#${t}`), ...detectedMentions.map((m) => `@${m}`)].join(' · ')}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-xl bg-[#FF3B30] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#E0352B] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {uploadPct !== null ? `Uploading ${uploadPct}%...` : 'Publishing...'}
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              {target === 'post' && 'Publish Post'}
              {target === 'reel' && 'Publish Reel'}
              {target === 'story' && 'Share to Story (24h)'}
            </>
          )}
        </button>
      </form>
    </div>
  );
}
