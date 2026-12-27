import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Moon,
  RotateCcw,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Minimap } from './components/Minimap';
import { createApexEngine, type ApexEngineController } from './game/engine';
import {
  CAMERA_LABELS,
  CAR_PAINTS,
  type CameraMode,
  type CityLayout,
  type ControlKey,
  type TelemetrySnapshot,
  type TimeOfDay,
} from './game/types';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  speedKmh: 0,
  gear: 'N',
  rpmRatio: 0.12,
  headingRad: 0,
  x: 0,
  z: 28,
  drifting: false,
  braking: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ApexEngineController | null>(null);

  const [ready, setReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [layout, setLayout] = useState<CityLayout | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);

  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [paintHex, setPaintHex] = useState<string>(CAR_PAINTS[0].hex);
  const [soundOn, setSoundOn] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [activeKeys, setActiveKeys] = useState<Record<ControlKey, boolean>>({
    gas: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
  });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const controller = createApexEngine(mount, {
      onTelemetry: (snap) => setTelemetry(snap),
      onReady: (cityLayout) => {
        setLayout(cityLayout);
        setReady(true);
      },
      onCameraChange: (mode) => setCameraMode(mode),
      onContextLost: (lost) => setContextLost(lost),
    });

    engineRef.current = controller;

    const onKeyH = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'h' && !e.repeat) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyH);

    return () => {
      window.removeEventListener('keydown', onKeyH);
      controller.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleCameraChange = useCallback((mode: CameraMode) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  }, []);

  const handleTimeChange = useCallback((time: TimeOfDay) => {
    setTimeOfDay(time);
    engineRef.current?.setTimeOfDay(time);
  }, []);

  const handlePaintChange = useCallback((hex: string) => {
    setPaintHex(hex);
    engineRef.current?.setCarPaint(hex);
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      engineRef.current?.setSoundEnabled(next);
      return next;
    });
  }, []);

  const handleReset = useCallback(() => {
    engineRef.current?.resetCar();
  }, []);

  const setVirtual = useCallback((key: ControlKey, active: boolean) => {
    engineRef.current?.setVirtualControl(key, active);
    setActiveKeys((prev) => (prev[key] === active ? prev : { ...prev, [key]: active }));
  }, []);

  const bindPadButton = (key: ControlKey) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setVirtual(key, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setVirtual(key, false);
    },
    onPointerCancel: () => setVirtual(key, false),
    onLostPointerCapture: () => setVirtual(key, false),
  });

  // Tachometer SVG arc math
  const rpmClamped = Math.min(1, Math.max(0, telemetry.rpmRatio));
  const rpmColor = rpmClamped > 0.85 ? '#ef4444' : rpmClamped > 0.65 ? '#f59e0b' : '#38bdf8';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0d151d] text-slate-100">
      {/* Dedicated WebGL Mount (never disrupted by React HUD re-renders) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Minimal Initialization Screen */}
      {!ready && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#0d151d]">
          <h1 className="font-display text-3xl font-bold tracking-[0.22em] text-white">
            PROJECT APEX
          </h1>
          <p className="mt-2 text-xs font-medium tracking-[0.18em] text-slate-400">
            Loading Apex Metropolis
          </p>
        </div>
      )}

      {/* WebGL Context Lost Notice */}
      {contextLost && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#0d151d]/95 p-6 text-center">
          <h2 className="font-display text-xl font-semibold text-white">Graphics Context Interrupted</h2>
          <p className="mt-2 text-sm text-slate-300">Restoring the 3D view automatically.</p>
        </div>
      )}

      {/* Top-Left Brand Wordmark (Clean unboxed typography) */}
      <div className="pointer-events-none absolute top-4 left-5 z-10 flex flex-col">
        <span className="font-display text-xl font-bold tracking-[0.14em] text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
          PROJECT APEX
        </span>
        <span className="text-[11px] font-medium text-slate-200/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
          Apex Metropolis · Free Roam
        </span>
      </div>

      {/* Top-Right Compact Speedometer + Minimap */}
      <div className="pointer-events-none absolute top-4 right-5 z-10 flex items-start gap-3">
        <div
          className="flex flex-col items-end rounded-lg border border-white/15 px-3.5 py-2.5"
          style={{ backgroundColor: 'rgba(10, 18, 26, 0.84)' }}
        >
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-xs font-semibold tracking-wider text-sky-400">
              {telemetry.gear}
            </span>
            <span className="font-display text-3xl leading-none font-bold tabular-nums text-white">
              {String(telemetry.speedKmh).padStart(3, '0')}
            </span>
          </div>
          <div className="mt-1 flex w-full items-center justify-between gap-3">
            <span className="text-[10px] font-medium text-slate-400">
              {telemetry.drifting ? 'Drift' : 'KM/H'}
            </span>
            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full origin-left rounded-full transition-colors duration-100"
                style={{
                  transform: `scaleX(${rpmClamped})`,
                  backgroundColor: rpmColor,
                }}
              />
            </div>
          </div>
        </div>

        <div className="hidden sm:block">
          <Minimap
            layout={layout}
            x={telemetry.x}
            z={telemetry.z}
            headingRad={telemetry.headingRad}
          />
        </div>
      </div>

      {/* Left Bottom Ergonomic Touch Steering Controls */}
      <div className="fixed bottom-5 left-4 z-20 flex items-center gap-2.5 sm:left-5">
        <button
          type="button"
          aria-label="Steer left"
          {...bindPadButton('left')}
          className={`flex h-14 w-14 items-center justify-center rounded-full border text-white transition-transform duration-100 active:scale-95 sm:h-15 sm:w-15 ${
            activeKeys.left
              ? 'border-sky-300 bg-sky-500/85'
              : 'border-white/25 hover:border-white/45'
          }`}
          style={{ backgroundColor: activeKeys.left ? undefined : 'rgba(12, 22, 32, 0.82)' }}
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button
          type="button"
          aria-label="Steer right"
          {...bindPadButton('right')}
          className={`flex h-14 w-14 items-center justify-center rounded-full border text-white transition-transform duration-100 active:scale-95 sm:h-15 sm:w-15 ${
            activeKeys.right
              ? 'border-sky-300 bg-sky-500/85'
              : 'border-white/25 hover:border-white/45'
          }`}
          style={{ backgroundColor: activeKeys.right ? undefined : 'rgba(12, 22, 32, 0.82)' }}
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>

      {/* Right Bottom Ergonomic Touch Pedals & Handbrake */}
      <div className="fixed right-4 bottom-5 z-20 flex items-end gap-2.5 sm:right-5">
        <button
          type="button"
          aria-label="Handbrake drift"
          {...bindPadButton('drift')}
          className={`flex h-12 w-14 items-center justify-center rounded-xl border font-display text-[11px] font-semibold tracking-wide text-white transition-transform duration-100 active:scale-95 ${
            activeKeys.drift
              ? 'border-amber-300 bg-amber-500/85'
              : 'border-white/25 hover:border-white/45'
          }`}
          style={{ backgroundColor: activeKeys.drift ? undefined : 'rgba(12, 22, 32, 0.82)' }}
        >
          Drift
        </button>
        <button
          type="button"
          aria-label="Brake or reverse"
          {...bindPadButton('brake')}
          className={`flex h-14 w-16 items-center justify-center rounded-xl border font-display text-xs font-semibold tracking-wide text-white transition-transform duration-100 active:scale-95 ${
            activeKeys.brake
              ? 'border-rose-300 bg-rose-600/85'
              : 'border-white/25 hover:border-white/45'
          }`}
          style={{ backgroundColor: activeKeys.brake ? undefined : 'rgba(12, 22, 32, 0.82)' }}
        >
          Brake
        </button>
        <button
          type="button"
          aria-label="Accelerate"
          {...bindPadButton('gas')}
          className={`flex h-16 w-16 items-center justify-center rounded-xl border font-display text-xs font-bold tracking-wide text-white transition-transform duration-100 active:scale-95 ${
            activeKeys.gas
              ? 'border-sky-300 bg-sky-500/85'
              : 'border-white/30 hover:border-white/50'
          }`}
          style={{ backgroundColor: activeKeys.gas ? undefined : 'rgba(12, 22, 32, 0.86)' }}
        >
          Gas
        </button>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className={`fixed bottom-5 left-1/2 z-20 hidden -translate-x-1/2 flex-col items-center transition-transform duration-200 lg:flex ${
          dockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-32px)]'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockOpen((prev) => !prev)}
          className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 px-3 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:text-white"
          style={{ backgroundColor: 'rgba(10, 18, 26, 0.86)' }}
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
        </button>

        <div
          className="flex items-center gap-4 rounded-xl border border-white/15 px-4 py-2.5 shadow-2xl"
          style={{ backgroundColor: 'rgba(10, 18, 26, 0.86)' }}
        >
          {/* Camera Modes */}
          <div className="flex items-center gap-1">
            <Camera className="mr-1 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {(['chase', 'cockpit', 'orbit'] as CameraMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleCameraChange(mode)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  cameraMode === mode
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {CAMERA_LABELS[mode]}
              </button>
            ))}
          </div>

          <span className="h-5 w-px bg-white/15" aria-hidden="true" />

          {/* Time of Day */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleTimeChange('day')}
              aria-label="Day lighting"
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                timeOfDay === 'day'
                  ? 'bg-white/20 text-white'
                  : 'text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>Day</span>
            </button>
            <button
              type="button"
              onClick={() => handleTimeChange('golden')}
              aria-label="Golden hour lighting"
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                timeOfDay === 'golden'
                  ? 'bg-amber-400/25 text-amber-200'
                  : 'text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Sunrise className="h-3.5 w-3.5" />
              <span>Dusk</span>
            </button>
            <button
              type="button"
              onClick={() => handleTimeChange('night')}
              aria-label="Night lighting"
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                timeOfDay === 'night'
                  ? 'bg-sky-400/25 text-sky-200'
                  : 'text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>Night</span>
            </button>
          </div>

          <span className="h-5 w-px bg-white/15" aria-hidden="true" />

          {/* Car Paint Swatches */}
          <div className="flex items-center gap-1.5" role="group" aria-label="Car paint finish">
            {CAR_PAINTS.map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.label}
                aria-label={`Paint ${p.label}`}
                onClick={() => handlePaintChange(p.hex)}
                className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                  paintHex === p.hex ? 'scale-110 border-white ring-2 ring-sky-400/70' : 'border-white/30'
                }`}
                style={{ backgroundColor: p.hex }}
              />
            ))}
          </div>

          <span className="h-5 w-px bg-white/15" aria-hidden="true" />

          {/* Audio & Reset */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundOn ? 'Mute engine audio' : 'Enable engine audio'}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                soundOn
                  ? 'bg-white/20 text-white'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>Sound</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset car to center"
              className="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Quiet inline key hint */}
        {dockOpen && (
          <p className="pointer-events-none mt-1.5 text-[10px] font-medium text-slate-200/75 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
            WASD / Arrows drive · Space drift · C camera · R reset · H hide bar
          </p>
        )}
      </div>

      {/* Compact Mobile / Tablet Quick Bar */}
      <div
        className="fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1 lg:hidden"
        style={{ backgroundColor: 'rgba(10, 18, 26, 0.84)' }}
      >
        <button
          type="button"
          onClick={() => {
            const modes: CameraMode[] = ['chase', 'cockpit', 'orbit'];
            handleCameraChange(modes[(modes.indexOf(cameraMode) + 1) % modes.length]);
          }}
          className="whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium text-slate-200 active:bg-white/15"
        >
          {CAMERA_LABELS[cameraMode]}
        </button>
        <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
        <button
          type="button"
          onClick={() => {
            const times: TimeOfDay[] = ['day', 'golden', 'night'];
            handleTimeChange(times[(times.indexOf(timeOfDay) + 1) % times.length]);
          }}
          className="whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium text-slate-200 active:bg-white/15"
        >
          {timeOfDay === 'day' ? 'Day' : timeOfDay === 'golden' ? 'Dusk' : 'Night'}
        </button>
        <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
        <button
          type="button"
          onClick={handleToggleSound}
          aria-label="Toggle sound"
          className="rounded px-1.5 py-1 text-slate-200 active:bg-white/15"
        >
          {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset car"
          className="rounded px-1.5 py-1 text-slate-200 active:bg-white/15"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
