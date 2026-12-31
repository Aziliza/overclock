import React from 'react';
import { SwordTypeId } from '../game/types';
import { SWORD_DEFS } from '../game/swords';

interface WeaponIconProps {
  typeId: SwordTypeId;
  size?: number;
}

export const WeaponIcon: React.FC<WeaponIconProps> = ({ typeId, size = 34 }) => {
  const def = SWORD_DEFS[typeId];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      style={{
        flexShrink: 0,
        filter: `drop-shadow(0 0 6px ${def.glowColor})`,
      }}
    >
      <rect
        x="1.5"
        y="1.5"
        width="33"
        height="33"
        rx="6"
        fill="rgba(8, 14, 24, 0.9)"
        stroke={def.color}
        strokeWidth={def.isMythic ? '2' : '1.4'}
      />
      {typeId === 'azure' && (
        // Mantis Twin Thermal Blades
        <>
          <path d="M8 26 L26 8 L20 19 Z" fill={def.secondaryColor} stroke={def.color} strokeWidth="1.4" />
          <path d="M12 29 L29 14 L22 23 Z" fill={def.color} opacity="0.8" />
        </>
      )}
      {typeId === 'gilded' && (
        // Smart SMG
        <>
          <rect x="6" y="13" width="16" height="8" rx="1.5" fill="#182232" stroke={def.color} strokeWidth="1.6" />
          <rect x="22" y="15" width="8" height="3.5" fill={def.color} />
          <rect x="11" y="21" width="4" height="7" fill={def.color} />
          <circle cx="29" cy="11" r="2" fill="#fff7c2" />
        </>
      )}
      {typeId === 'obsidian' && (
        // Dual-Rail Sniper Rifle
        <>
          <rect x="5" y="15" width="11" height="7" rx="1" fill="#182232" stroke={def.color} strokeWidth="1.5" />
          <rect x="16" y="14.5" width="15" height="2.4" fill={def.color} />
          <rect x="16" y="19.5" width="15" height="2.4" fill={def.color} />
          <line x1="17" y1="18.2" x2="31" y2="18.2" stroke="#fff" strokeWidth="1.2" />
        </>
      )}
      {typeId === 'crimson' && (
        // High-Energy Laser Prism
        <>
          <polygon points="9,11 23,18 9,25 6,18" fill="#1c1020" stroke={def.color} strokeWidth="1.6" />
          <line x1="22" y1="18" x2="32" y2="18" stroke={def.color} strokeWidth="4" strokeLinecap="round" />
          <line x1="22" y1="18" x2="32" y2="18" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
      {typeId === 'violet' && (
        // Blackwall Tesla Arc Coil
        <>
          <circle cx="14" cy="18" r="6" fill="#1a1228" stroke={def.color} strokeWidth="1.7" />
          <circle cx="14" cy="18" r="2.2" fill="#fff" />
          <polyline points="20,18 24,12 26,20 31,14" stroke={def.color} strokeWidth="2.2" fill="none" strokeLinejoin="round" />
        </>
      )}
      {typeId === 'shotgun' && (
        // Wide-bore Thermal Shotgun
        <>
          <rect x="6" y="13" width="14" height="10" rx="1.5" fill="#241414" stroke={def.color} strokeWidth="1.6" />
          <rect x="20" y="13.5" width="6" height="4" fill={def.color} />
          <rect x="20" y="18.5" width="6" height="4" fill={def.color} />
          <circle cx="29" cy="13" r="1.6" fill="#ffe6a3" />
          <circle cx="31" cy="18" r="1.6" fill="#ffe6a3" />
          <circle cx="29" cy="23" r="1.6" fill="#ffe6a3" />
        </>
      )}
      {typeId === 'mythic_beam' && (
        // Mythic Omega-Beam
        <>
          <polygon points="12,9 20,13 20,23 12,27 6,23 6,13" fill="#240b2c" stroke="#f056ff" strokeWidth="1.8" />
          <line x1="20" y1="14" x2="32" y2="11" stroke="#f056ff" strokeWidth="2.6" />
          <line x1="20" y1="18" x2="32" y2="18" stroke="#fff" strokeWidth="3" />
          <line x1="20" y1="22" x2="32" y2="25" stroke="#c47bff" strokeWidth="2.6" />
        </>
      )}
      {typeId === 'mythic_rail' && (
        // Mythic Hyper-Rail Gatling
        <>
          <rect x="5" y="11" width="12" height="14" rx="2" fill="#291e09" stroke="#ffcb2b" strokeWidth="1.8" />
          <rect x="17" y="12" width="14" height="2.4" fill="#ffcb2b" />
          <rect x="17" y="16.8" width="15" height="2.6" fill="#fff" />
          <rect x="17" y="21.6" width="14" height="2.4" fill="#ffcb2b" />
        </>
      )}
      {typeId === 'mythic_saw' && (
        // Mythic Inferno-Saw
        <>
          <circle cx="18" cy="18" r="10" fill="none" stroke="#ff5c38" strokeWidth="2.2" strokeDasharray="5 3" />
          <path d="M9 26 L27 10 L21 20 Z" fill="#00f5d4" stroke="#fff" strokeWidth="1.1" />
        </>
      )}
    </svg>
  );
};
