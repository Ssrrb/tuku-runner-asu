interface IconProps {
  size?: number;
  className?: string;
  color?: string;
}

export function PlayTriangleIcon({ size = 15, color = 'currentColor', className = '' }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5.2 3.3C5.2 2.5 6.06 2.0 6.76 2.4L14.91 7.1A1.04 1.04 0 0 1 14.91 8.9L6.76 13.6C6.06 14.0 5.2 13.5 5.2 12.7Z"
        fill={color}
      />
    </svg>
  );
}

export function CameraIcon({ size = 14, color = 'currentColor', className = '' }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M2.25 6.25A1.5 1.5 0 0 1 3.75 4.75H5.3L6.35 3.3A1 1 0 0 1 7.15 2.9H10.85A1 1 0 0 1 11.65 3.3L12.7 4.75H14.25A1.5 1.5 0 0 1 15.75 6.25V13.25A1.5 1.5 0 0 1 14.25 14.75H3.75A1.5 1.5 0 0 1 2.25 13.25Z"
        stroke={color}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="9"
        cy="9.6"
        r="2.65"
        stroke={color}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SpeakerIcon({
  size = 15,
  color = 'currentColor',
  muted,
  className = '',
}: IconProps & { muted: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M3 6.8H5.8L9.6 3.6V14.4L5.8 11.2H3A0.8 0.8 0 0 1 2.2 10.4V7.6A0.8 0.8 0 0 1 3 6.8Z"
        stroke={color}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {muted ? (
        <>
          <line
            x1="12.2"
            y1="6.8"
            x2="15.8"
            y2="11.2"
            stroke={color}
            strokeWidth="1.65"
            strokeLinecap="round"
          />
          <line
            x1="15.8"
            y1="6.8"
            x2="12.2"
            y2="11.2"
            stroke={color}
            strokeWidth="1.65"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <path
            d="M12.3 6.3A3.7 3.7 0 0 1 12.3 11.7"
            stroke={color}
            strokeWidth="1.65"
            strokeLinecap="round"
          />
          <path
            d="M14.3 4.4A6.4 6.4 0 0 1 14.3 13.6"
            stroke={color}
            strokeWidth="1.65"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}
