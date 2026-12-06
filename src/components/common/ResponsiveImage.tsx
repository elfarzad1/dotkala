import React, { useEffect, useState } from 'react';
import { buildMediaSrcSet, buildMediaWidthUrl, isLocalMediaUrl } from '../../utils/responsiveImage';

export interface ResponsiveImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet'> {
  src?: string | null;
  alt: string;
  widths?: readonly number[];
  defaultWidth?: number;
  sizes?: string;
  priority?: boolean;
  proxyFallback?: boolean;
  onAllFailed?: () => void;
}

export default function ResponsiveImage({
  src,
  alt,
  widths = [320, 480, 800, 1200],
  defaultWidth = 480,
  sizes,
  priority = false,
  proxyFallback = false,
  onAllFailed,
  loading,
  decoding,
  onError,
  ...rest
}: ResponsiveImageProps) {
  const [useProxy, setUseProxy] = useState(false);

  useEffect(() => {
    setUseProxy(false);
  }, [src]);

  const rawSrc = typeof src === 'string' ? src.trim() : '';
  const localMedia = isLocalMediaUrl(rawSrc);
  const canTryProxy =
    proxyFallback &&
    !localMedia &&
    /^https?:\/\//i.test(rawSrc) &&
    !rawSrc.startsWith('/api/proxy-image');

  const resolvedSrc = localMedia
    ? buildMediaWidthUrl(rawSrc, defaultWidth)
    : useProxy && canTryProxy
      ? `/api/proxy-image?url=${encodeURIComponent(rawSrc)}`
      : rawSrc;

  const resolvedSrcSet = localMedia ? buildMediaSrcSet(rawSrc, widths) : undefined;
  const resolvedLoading = loading ?? (priority ? 'eager' : 'lazy');
  const resolvedDecoding = decoding ?? 'async';
  const fetchPriorityProp = priority ? ({ fetchPriority: 'high' } as Record<string, string>) : {};

  return (
    <img
      src={resolvedSrc}
      srcSet={resolvedSrcSet}
      sizes={resolvedSrcSet ? (sizes || '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw') : sizes}
      alt={alt}
      loading={resolvedLoading}
      decoding={resolvedDecoding}
      {...fetchPriorityProp}
      onError={(e) => {
        if (canTryProxy && !useProxy) {
          setUseProxy(true);
          return;
        }
        onAllFailed?.();
        onError?.(e);
      }}
      {...rest}
    />
  );
}
