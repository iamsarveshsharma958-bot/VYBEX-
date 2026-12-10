import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { sanitizeExternalUrl } from '../utils/socialLogic';

export function MediaAvatar({
  src,
  alt,
  username,
  size = 'md',
  hasStoryRing = false,
  isOnline = false,
}: {
  src?: string;
  alt: string;
  username: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  hasStoryRing?: boolean;
  isOnline?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeExternalUrl(src || '');
  const initials = (username || alt || 'V').slice(0, 2).toUpperCase();

  const sizeMap = {
    xs: 'w-7 h-7 text-[10px]',
    sm: 'w-9 h-9 text-xs',
    md: 'w-11 h-11 text-sm',
    lg: 'w-14 h-14 text-base',
    xl: 'w-20 h-20 text-xl',
  };

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`rounded-full p-[2px] ${
          hasStoryRing
            ? 'bg-gradient-to-tr from-[#FF3B30] via-[#FF6B4A] to-[#F59E0B]'
            : 'bg-transparent'
        }`}
      >
        <div
          className={`${sizeMap[size]} rounded-full overflow-hidden bg-[#ECECF0] dark:bg-[#1E1E24] border border-[#E5E5EA] dark:border-[#2A2A32] flex items-center justify-center font-semibold text-[#111113] dark:text-[#F4F4F6]`}
        >
          {safeSrc && !failed ? (
            <img
              src={safeSrc}
              alt={alt}
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <span>{initials}</span>
          )}
        </div>
      </div>
      {isOnline && (
        <span
          aria-label="Online now"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#131316]"
        />
      )}
    </div>
  );
}

export function ResilientMedia({
  mediaType,
  mediaUrl,
  posterUrl,
  alt,
  className = '',
  controls = false,
  autoPlay = false,
  loop = false,
  muted = false,
}: {
  mediaType: 'image' | 'video';
  mediaUrl: string;
  posterUrl?: string;
  alt: string;
  className?: string;
  controls?: boolean;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const safeUrl = sanitizeExternalUrl(mediaUrl);
  const safePoster = sanitizeExternalUrl(posterUrl || '');

  if (!safeUrl || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-[#F1F1F5] dark:bg-[#19191E] text-[#6B6B76] dark:text-[#9494A0] ${className}`}
      >
        <ImageOff className="w-7 h-7 opacity-60" />
        <span className="text-xs font-medium px-4 text-center">{alt}</span>
      </div>
    );
  }

  if (mediaType === 'video') {
    return (
      <video
        src={safeUrl}
        poster={safePoster || undefined}
        controls={controls}
        autoPlay={autoPlay}
        loop={loop}
        muted={muted}
        playsInline
        onError={() => setFailed(true)}
        className={className}
      />
    );
  }

  return (
    <img
      src={safeUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
