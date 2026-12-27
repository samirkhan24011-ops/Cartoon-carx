export type CameraMode = 'chase' | 'cockpit' | 'orbit';

export type TimeOfDay = 'day' | 'golden' | 'night';

export type ControlKey = 'gas' | 'brake' | 'left' | 'right' | 'drift';

export interface CarPaintOption {
  id: string;
  label: string;
  hex: string;
}

export const CAR_PAINTS: CarPaintOption[] = [
  { id: 'crimson', label: 'Crimson', hex: '#d93829' },
  { id: 'cobalt', label: 'Cobalt', hex: '#2563eb' },
  { id: 'silver', label: 'Titanium', hex: '#c8d0d8' },
  { id: 'amber', label: 'Solar', hex: '#e08b1a' },
  { id: 'emerald', label: 'British Green', hex: '#1b6b4a' },
];

export const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  cockpit: 'Cockpit',
  orbit: 'Overhead',
};

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MinimapBuilding {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface CityLayout {
  colliders: BoxCollider[];
  minimapBuildings: MinimapBuilding[];
  worldBound: number;
  roadWidth: number;
  ringOffset: number;
  ringWidth: number;
  outerRingOffset: number;
  outerRingWidth: number;
}

export interface TelemetrySnapshot {
  speedKmh: number;
  gear: string;
  rpmRatio: number; // 0..1
  headingRad: number;
  x: number;
  z: number;
  drifting: boolean;
  braking: boolean;
}

export const CITY_CONSTANTS = {
  WORLD_BOUND: 540,
  MAIN_ROAD_WIDTH: 32,
  RING_OFFSET: 130,
  RING_ROAD_WIDTH: 24,
  OUTER_RING_OFFSET: 320,
  OUTER_RING_WIDTH: 28,
} as const;
