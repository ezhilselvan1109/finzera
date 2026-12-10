import type { ReactNode } from 'react';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';
import { useAppTheme } from '@theme/theme';

export type AppIconName =
  | 'home'
  | 'transactions'
  | 'wallet'
  | 'bank'
  | 'card'
  | 'users'
  | 'user'
  | 'chart'
  | 'more'
  | 'settings'
  | 'calendar'
  | 'budget'
  | 'category'
  | 'tag'
  | 'clock'
  | 'target'
  | 'repeat'
  | 'fileText'
  | 'bell'
  | 'database'
  | 'helpCircle'
  | 'arrowLeft'
  | 'chevronRight'
  | 'chevronLeft'
  | 'chevronDown'
  | 'plus'
  | 'close'
  | 'check'
  | 'search'
  | 'filter'
  | 'edit'
  | 'trash'
  | 'lock'
  | 'fingerprint'
  | 'shield'
  | 'eye'
  | 'eyeOff'
  | 'cloudUpload'
  | 'download'
  | 'share'
  | 'info'
  | 'warning'
  | 'building'
  | 'paperclip'
  | 'sliders'
  | 'refresh'
  | 'shoppingBag'
  | 'car'
  | 'heart'
  | 'film'
  | 'gift'
  | 'briefcase'
  | 'book'
  | 'zap'
  | 'coffee'
  | 'globe'
  | 'trendingUp'
  | 'layers';

export interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  accessibilityLabel?: string;
  testID?: string;
}

interface StrokeProps {
  stroke: string;
  strokeWidth: number;
}

function renderIconShape(name: AppIconName, { stroke, strokeWidth }: StrokeProps): ReactNode {
  const common = {
    stroke,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none' as const,
  };

  switch (name) {
    case 'home':
      return (
        <>
          <Path d="M3 10.5L12 3l9 7.5" {...common} />
          <Path d="M5.5 9.5V20h13V9.5" {...common} />
          <Path d="M9.5 20v-5.5h5V20" {...common} />
        </>
      );
    case 'transactions':
      return (
        <>
          <Path d="M7 16V4" {...common} />
          <Polyline points="3 8 7 4 11 8" {...common} />
          <Path d="M17 8v12" {...common} />
          <Polyline points="13 16 17 20 21 16" {...common} />
        </>
      );
    case 'wallet':
      return (
        <>
          <Rect x="3" y="6" width="18" height="13" rx="2.5" {...common} />
          <Path d="M3 9.5h18" {...common} />
          <Circle cx="16.5" cy="14" r="1" fill={stroke} />
        </>
      );
    case 'bank':
    case 'building':
      return (
        <>
          <Path d="M3 10h18L12 4 3 10z" {...common} />
          <Path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" {...common} />
          <Path d="M3 20h18" {...common} />
        </>
      );
    case 'card':
      return (
        <>
          <Rect x="2.5" y="5" width="19" height="14" rx="2.5" {...common} />
          <Path d="M2.5 10h19" {...common} />
          <Path d="M6 15h4" {...common} />
        </>
      );
    case 'users':
      return (
        <>
          <Circle cx="9" cy="8.5" r="3" {...common} />
          <Path d="M3.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5" {...common} />
          <Path d="M16 6.2a2.6 2.6 0 0 1 0 5" {...common} />
          <Path d="M17.5 14.8c2 .5 3.3 2 3.3 4.7" {...common} />
        </>
      );
    case 'user':
      return (
        <>
          <Circle cx="12" cy="8" r="3.5" {...common} />
          <Path d="M5 20c0-3.5 3.1-5.5 7-5.5s7 2 7 5.5" {...common} />
        </>
      );
    case 'chart':
      return (
        <>
          <Path d="M4 19.5h16" {...common} />
          <Rect x="6" y="12" width="3" height="7.5" rx="0.8" {...common} />
          <Rect x="10.8" y="8" width="3" height="11.5" rx="0.8" {...common} />
          <Rect x="15.5" y="5" width="3" height="14.5" rx="0.8" {...common} />
        </>
      );
    case 'more':
      return (
        <>
          <Rect x="4" y="4" width="6.5" height="6.5" rx="1.5" {...common} />
          <Rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" {...common} />
          <Rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" {...common} />
          <Rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" {...common} />
        </>
      );
    case 'settings':
    case 'sliders':
      return (
        <>
          <Path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M19 17h1" {...common} />
          <Circle cx="16" cy="7" r="2" {...common} />
          <Circle cx="10" cy="12" r="2" {...common} />
          <Circle cx="17" cy="17" r="2" {...common} />
        </>
      );
    case 'calendar':
      return (
        <>
          <Rect x="3.5" y="5" width="17" height="15.5" rx="2.5" {...common} />
          <Path d="M3.5 9.5h17" {...common} />
          <Path d="M8 3.5v3M16 3.5v3" {...common} />
        </>
      );
    case 'budget':
    case 'target':
      return (
        <>
          <Circle cx="12" cy="12" r="8.5" {...common} />
          <Circle cx="12" cy="12" r="4.5" {...common} />
          <Circle cx="12" cy="12" r="1.2" fill={stroke} />
        </>
      );
    case 'category':
      return (
        <>
          <Circle cx="7.5" cy="7.5" r="3" {...common} />
          <Circle cx="16.5" cy="7.5" r="3" {...common} />
          <Circle cx="7.5" cy="16.5" r="3" {...common} />
          <Circle cx="16.5" cy="16.5" r="3" {...common} />
        </>
      );
    case 'tag':
      return (
        <>
          <Path d="M3.5 11.5V4.5h7l8.5 8.5-7 7-8.5-8.5z" {...common} />
          <Circle cx="8" cy="8.5" r="1" fill={stroke} />
        </>
      );
    case 'clock':
      return (
        <>
          <Circle cx="12" cy="12" r="8.5" {...common} />
          <Path d="M12 7.5v5l3.5 2" {...common} />
        </>
      );
    case 'repeat':
    case 'refresh':
      return (
        <>
          <Path d="M20 11a8 8 0 0 0-14-4.9L4 8" {...common} />
          <Polyline points="4 4 4 8 8 8" {...common} />
          <Path d="M4 13a8 8 0 0 0 14 4.9L20 16" {...common} />
          <Polyline points="16 16 20 16 20 20" {...common} />
        </>
      );
    case 'fileText':
      return (
        <>
          <Path d="M6 3.5h8l4 4v13H6z" {...common} />
          <Path d="M14 3.5v4h4M9 12h6M9 16h4" {...common} />
        </>
      );
    case 'bell':
      return (
        <>
          <Path d="M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z" {...common} />
          <Path d="M10 18.5a2 2 0 0 0 4 0" {...common} />
        </>
      );
    case 'database':
      return (
        <>
          <Rect x="4.5" y="4" width="15" height="5" rx="2.5" {...common} />
          <Path d="M4.5 9v5c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5V9" {...common} />
          <Path d="M4.5 14v4c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-4" {...common} />
        </>
      );
    case 'helpCircle':
      return (
        <>
          <Circle cx="12" cy="12" r="9" {...common} />
          <Path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.7" {...common} />
          <Circle cx="12" cy="17" r="0.8" fill={stroke} />
        </>
      );
    case 'arrowLeft':
      return (
        <>
          <Line x1="19" y1="12" x2="5" y2="12" {...common} />
          <Polyline points="11 6 5 12 11 18" {...common} />
        </>
      );
    case 'chevronRight':
      return <Polyline points="9 6 15 12 9 18" {...common} />;
    case 'chevronLeft':
      return <Polyline points="15 6 9 12 15 18" {...common} />;
    case 'chevronDown':
      return <Polyline points="6 9 12 15 18 9" {...common} />;
    case 'plus':
      return (
        <>
          <Line x1="12" y1="5" x2="12" y2="19" {...common} />
          <Line x1="5" y1="12" x2="19" y2="12" {...common} />
        </>
      );
    case 'close':
      return (
        <>
          <Line x1="6" y1="6" x2="18" y2="18" {...common} />
          <Line x1="18" y1="6" x2="6" y2="18" {...common} />
        </>
      );
    case 'check':
      return <Polyline points="5 12.5 9.5 17 19 7.5" {...common} />;
    case 'search':
      return (
        <>
          <Circle cx="11" cy="11" r="6.5" {...common} />
          <Line x1="16" y1="16" x2="20.5" y2="20.5" {...common} />
        </>
      );
    case 'filter':
      return <Path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" {...common} />;
    case 'edit':
      return <Path d="M4 20h4l10.5-10.5-4-4L4 16v4z" {...common} />;
    case 'trash':
      return (
        <>
          <Path d="M4 7h16" {...common} />
          <Path d="M9 7V4.5h6V7" {...common} />
          <Path d="M6.5 7l1 13h9l1-13" {...common} />
        </>
      );
    case 'lock':
      return (
        <>
          <Rect x="5" y="10.5" width="14" height="10" rx="2.5" {...common} />
          <Path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" {...common} />
        </>
      );
    case 'fingerprint':
      return (
        <>
          <Path d="M6 12a6 6 0 0 1 12 0" {...common} />
          <Path d="M9 12a3 3 0 0 1 6 0v3.5" {...common} />
          <Path d="M12 12v7" {...common} />
          <Path d="M4.5 15.5a9.5 9.5 0 0 1 15 0" {...common} />
        </>
      );
    case 'shield':
      return (
        <>
          <Path d="M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6L12 3z" {...common} />
          <Polyline points="9 12 11.2 14.2 15.5 9.8" {...common} />
        </>
      );
    case 'eye':
      return (
        <>
          <Path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" {...common} />
          <Circle cx="12" cy="12" r="2.5" {...common} />
        </>
      );
    case 'eyeOff':
      return (
        <>
          <Path d="M3 3l18 18" {...common} />
          <Path d="M9.9 5.2A10.2 10.2 0 0 1 12 5c6 0 9.5 7 9.5 7a16.8 16.8 0 0 1-3.1 4.1" {...common} />
          <Path d="M6.2 7.2A16.8 16.8 0 0 0 2.5 12s3.5 7 9.5 7c1.7 0 3.2-.4 4.5-1.1" {...common} />
        </>
      );
    case 'cloudUpload':
      return (
        <>
          <Path d="M7 18a4.5 4.5 0 0 1-.5-8.9A5.5 5.5 0 0 1 17 8.5a4 4 0 0 1 .5 9.5" {...common} />
          <Polyline points="9 14 12 11 15 14" {...common} />
          <Line x1="12" y1="11" x2="12" y2="20" {...common} />
        </>
      );
    case 'download':
      return (
        <>
          <Path d="M4 17v2.5h16V17" {...common} />
          <Polyline points="7 11 12 16 17 11" {...common} />
          <Line x1="12" y1="4" x2="12" y2="16" {...common} />
        </>
      );
    case 'share':
      return (
        <>
          <Circle cx="17.5" cy="5.5" r="2.5" {...common} />
          <Circle cx="6.5" cy="12" r="2.5" {...common} />
          <Circle cx="17.5" cy="18.5" r="2.5" {...common} />
          <Line x1="8.7" y1="10.7" x2="15.3" y2="6.8" {...common} />
          <Line x1="8.7" y1="13.3" x2="15.3" y2="17.2" {...common} />
        </>
      );
    case 'warning':
      return (
        <>
          <Path d="M12 4L3.2 19h17.6L12 4z" {...common} />
          <Line x1="12" y1="9.5" x2="12" y2="14" {...common} />
          <Circle cx="12" cy="16.8" r="0.8" fill={stroke} />
        </>
      );
    case 'paperclip':
      return (
        <Path
          d="M21 11.5l-8.8 8.8a4.5 4.5 0 0 1-6.4-6.4l9.2-9.2a3 3 0 0 1 4.2 4.2l-9.2 9.2a1.5 1.5 0 0 1-2.1-2.1L16.5 7.5"
          {...common}
        />
      );
    case 'shoppingBag':
      return (
        <>
          <Path d="M6 7h12l1 13H5L6 7z" {...common} />
          <Path d="M9 7V5a3 3 0 0 1 6 0v2" {...common} />
        </>
      );
    case 'car':
      return (
        <>
          <Path d="M5 11l2-5h10l2 5v6H5v-6z" {...common} />
          <Circle cx="7.5" cy="17.5" r="1.5" {...common} />
          <Circle cx="16.5" cy="17.5" r="1.5" {...common} />
        </>
      );
    case 'heart':
      return (
        <Path
          d="M12 20s-7-4.5-8.5-9.2A4.8 4.8 0 0 1 12 6.5a4.8 4.8 0 0 1 8.5 4.3C19 15.5 12 20 12 20z"
          {...common}
        />
      );
    case 'film':
      return (
        <>
          <Rect x="3" y="5" width="18" height="14" rx="2" {...common} />
          <Line x1="7" y1="5" x2="7" y2="19" {...common} />
          <Line x1="17" y1="5" x2="17" y2="19" {...common} />
          <Line x1="3" y1="12" x2="21" y2="12" {...common} />
        </>
      );
    case 'gift':
      return (
        <>
          <Rect x="3" y="8" width="18" height="4" rx="1" {...common} />
          <Rect x="5" y="12" width="14" height="8" rx="1" {...common} />
          <Line x1="12" y1="8" x2="12" y2="20" {...common} />
          <Path d="M12 8c-1.5-2.5-4.5-2.5-4.5-.5S10.5 8 12 8zm0 0c1.5-2.5 4.5-2.5 4.5-.5S13.5 8 12 8z" {...common} />
        </>
      );
    case 'briefcase':
      return (
        <>
          <Rect x="3" y="7" width="18" height="13" rx="2" {...common} />
          <Path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" {...common} />
          <Path d="M3 12h18" {...common} />
        </>
      );
    case 'book':
      return (
        <>
          <Path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5V5.5z" {...common} />
          <Path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20" {...common} />
        </>
      );
    case 'zap':
      return <Path d="M13 2L4.5 13h6.5l-1 9L19.5 11H13V2z" {...common} />;
    case 'coffee':
      return (
        <>
          <Path d="M4 8h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8z" {...common} />
          <Path d="M16 9h2.5a2 2 0 0 1 0 4H16" {...common} />
          <Line x1="4" y1="20" x2="16" y2="20" {...common} />
        </>
      );
    case 'globe':
      return (
        <>
          <Circle cx="12" cy="12" r="9" {...common} />
          <Line x1="3" y1="12" x2="21" y2="12" {...common} />
          <Path d="M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" {...common} />
        </>
      );
    case 'trendingUp':
      return (
        <>
          <Polyline points="3 17 9 11 13 15 21 7" {...common} />
          <Polyline points="15 7 21 7 21 13" {...common} />
        </>
      );
    case 'layers':
      return (
        <>
          <Path d="M12 3L3 8l9 5 9-5-9-5z" {...common} />
          <Path d="M3 13l9 5 9-5" {...common} />
        </>
      );
    case 'info':
    default:
      return (
        <>
          <Circle cx="12" cy="12" r="9" {...common} />
          <Line x1="12" y1="11" x2="12" y2="16.5" {...common} />
          <Circle cx="12" cy="8" r="0.8" fill={stroke} />
        </>
      );
  }
}

export function AppIcon({
  name,
  size = 20,
  color,
  strokeWidth = 1.9,
  accessibilityLabel,
  testID,
}: AppIconProps) {
  const { tokens } = useAppTheme();
  const resolvedColor = color ?? tokens.colors.textPrimary;

  return (
    <Svg
      testID={testID}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityLabel={accessibilityLabel}
      accessible={Boolean(accessibilityLabel)}
    >
      {renderIconShape(name, { stroke: resolvedColor, strokeWidth })}
    </Svg>
  );
}
