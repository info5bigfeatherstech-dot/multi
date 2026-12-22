import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { isPlaceholderProductImage } from '../utils/storefrontVariants';

interface StorefrontProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
}

export const StorefrontProductImage: React.FC<StorefrontProductImageProps> = ({
  src,
  alt,
  className = '',
  imgClassName = 'w-full h-full object-cover',
}) => {
  const [failed, setFailed] = useState(false);
  const url = String(src || '').trim();

  useEffect(() => {
    setFailed(false);
  }, [url]);

  const showImage = Boolean(url) && !isPlaceholderProductImage(url) && !failed;

  if (!showImage) {
    return (
      <div className={`flex items-center justify-center bg-slate-50 text-slate-300 ${className}`}>
        <Package className="w-8 h-8" aria-hidden="true" />
        <span className="sr-only">{alt}</span>
      </div>
    );
  }

  return (
    <div className={className}>
      <img
        src={url}
        alt={alt}
        className={`${imgClassName} block`.trim()}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </div>
  );
};
