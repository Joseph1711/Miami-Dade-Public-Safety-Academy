import { useState } from 'react';
import { Shield } from 'lucide-react';

export const EMBLEM_URLS: Record<string, string> = {
  MDPSA: '/src/assets/images/emblem_mdpsa_1798320587371.jpg',
  MDSO: '/assets/aistudio/image_b9df44ba.png',
  MPD: '/assets/aistudio/image_b820ccbf.png',
  MBPD: '/src/assets/images/emblem_mbpd_1798320589796.jpg',
  MDFRA: '/assets/aistudio/image_98e59720.png',
  FHP: '/assets/aistudio/image_cd9514b4.png',
  FDOT: '/src/assets/images/emblem_fdot_1798321839053.jpg',
  STATE_FL: '/assets/aistudio/image_611a95cc.png',
  COUNTY_MIAMIDADE: '/src/assets/images/seal_miami_dade_county_1798321837849.jpg',
  CITY_MIAMI: '/assets/aistudio/image_4c703504.png',
  CITY_MIAMI_BEACH: '/src/assets/images/seal_city_miami_beach_1798321838704.jpg',
};

export interface JurisdictionSealInfo {
  code: 'COUNTY_MIAMIDADE' | 'CITY_MIAMI' | 'CITY_MIAMI_BEACH' | 'MDPSA';
  assetKey: string;
  label: string;
}

export function getJurisdictionSeal(departmentCode?: string | null): JurisdictionSealInfo {
  const key = (departmentCode || '').toUpperCase();
  if (key === 'MPD') {
    return { code: 'CITY_MIAMI', assetKey: 'city_seal_MIAMI', label: 'City of Miami' };
  }
  if (key === 'MBPD') {
    return { code: 'CITY_MIAMI_BEACH', assetKey: 'city_seal_MIAMI_BEACH', label: 'City of Miami Beach' };
  }
  if (key === 'FHP' || key === 'FDOT') {
    return { code: 'MDPSA', assetKey: 'academy_logo', label: 'MDPSA Academy' };
  }
  return { code: 'COUNTY_MIAMIDADE', assetKey: 'city_seal_MIAMIDADE', label: 'Miami-Dade County' };
}

interface BrandMarkProps {
  code?: string | null;
  logoUrl?: string | null;
  size?: number;
  className?: string;
  alt?: string;
}

export function BrandMark({ code = 'MDPSA', logoUrl, size = 40, className = '', alt }: BrandMarkProps) {
  const [failed, setFailed] = useState(false);
  const key = (code || 'MDPSA').toUpperCase();
  const src = logoUrl || EMBLEM_URLS[key] || null;

  if (!src || failed) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`shrink-0 flex items-center justify-center rounded-sm bg-[#0B1F3A] text-[#C5A049] border border-[#C5A049]/40 ${className}`}
        aria-label={alt || `${key} emblem`}
      >
        <Shield className="w-1/2 h-1/2" />
      </div>
    );
  }

  const radiusClass = /\brounded-/.test(className) ? '' : 'rounded-sm';
  return (
    <img
      src={src}
      alt={alt || `${key} institutional emblem`}
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{ width: size, height: size }}
      className={`shrink-0 object-contain bg-white ${radiusClass} ${className}`}
    />
  );
}
