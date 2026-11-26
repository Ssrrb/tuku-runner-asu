import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { DemoGradePipeline, probeSoftwareGl } from './game/demoGrade';
import { OsmSourceMode } from './game/asuncionRoute';
import { WEATHER_PRESETS } from './game/asuncionTheme';
import { AppPhase, GameState, PhotoPreset } from './game/gameState';
import { ShibuyaSceneController } from './game/shibuyaSceneController';
import { SoundFx } from './game/soundFx';
import { ArcadeBackend } from './services/arcadeBackend';
import { HudOverlay } from './ui/HudOverlay';
import { LoadingScreen } from './ui/LoadingScreen';
import { MapsTitleCard } from './ui/MapsTitleCard';
import { ShibuyaMapView } from './ui/ShibuyaMapView';
import { SpeedLinesOverlay } from './ui/SpeedLinesOverlay';

export function App() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const demo = params.get('demo') === '1';

  const state = useMemo(() => new GameState(demo), [demo]);
  const soundFx = useMemo(() => new SoundFx(), []);
  const controller = useMemo(
    () => new ShibuyaSceneController(state, soundFx),
    [state, soundFx],
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const pipelineRef = useRef<DemoGradePipeline | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const isSoftwareGlRef = useRef(false);

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastDragRef = useRef<{ x: number; y: number } | null>(null);
  const swipeHandledRef = useRef(false);

  // ?demo=1 debug hooks state
  const debugRef = useRef({
    autoStarted: false,
    seekDone: false,
    stopped: false,
    stopAfterNext: false,
    runFrames: 0,
  });

  const [, setTick] = useState(0);
  const [viewport, setViewport] = useState(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }));

  useEffect(() => {
    void ArcadeBackend.instance.init();
  }, []);

  useEffect(() => state.subscribe(() => setTick((t) => (t + 1) & 0x7fffffff)), [state]);

  const handlePlay = useCallback(() => {
    const backend = ArcadeBackend.instance;
    if (backend.required && backend.user == null && !demo) return;
    void soundFx.startMusic();
    controller.startNewRun();
  }, [controller, soundFx, demo]);

  const handleTogglePhoto = useCallback(() => {
    if (!state.isGameplay) return;
    controller.resetPhotoCamera();
    state.togglePhotoMode();
    if (state.photoMode) soundFx.play('photo_shutter');
  }, [controller, soundFx, state]);

  const handleSwitchOsm = useCallback(
    (mode: OsmSourceMode, forceRefresh = false) => {
      const renderer = rendererRef.current;
      if (!renderer) return;
      void controller.switchOsmSource(mode, renderer, isSoftwareGlRef.current, forceRefresh);
    },
    [controller],
  );

  // WebGL renderer, Three.js scene initialization, and animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let rafId = 0;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    rendererRef.current = renderer;
    const gl = renderer.getContext();
    const isSoftwareGl = probeSoftwareGl(gl);
    isSoftwareGlRef.current = isSoftwareGl;
    const dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);

    const camera = new THREE.PerspectiveCamera(54, w / Math.max(1, h), 0.25, 5000);
    cameraRef.current = camera;

    const pipeline = new DemoGradePipeline(renderer, controller.scene, camera, isSoftwareGl);
    pipelineRef.current = pipeline;
    const initialWeather = WEATHER_PRESETS[state.weather];
    pipeline.setGrading(initialWeather.exposure, initialWeather.bloomStrength);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
    };
    const onContextRestored = () => {
      pipeline.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const ro = new ResizeObserver(() => {
      const nw = canvas.clientWidth || window.innerWidth;
      const nh = canvas.clientHeight || window.innerHeight;
      pipeline.resize(nw, nh);
      setViewport({ w: nw, h: nh });
    });
    ro.observe(canvas);

    void controller.initialize(renderer, isSoftwareGl).catch((err) => {
      console.error('Failed to initialize Asunción scene:', err);
    });

    const runDebugHooks = () => {
      if (!demo || !controller.initialized) return;
      const dbg = debugRef.current;
      const autoplay = params.get('autoplay') === '1';
      const manual = params.get('manual') === '1';

      if (!dbg.autoStarted && (autoplay || manual) && state.phase === AppPhase.mapsTitle) {
        dbg.autoStarted = true;
        if (!manual && !state.autoPilot) state.toggleAutoPilot();
        controller.startNewRun();
      }

      const seekParam = params.get('seek');
      if (seekParam != null && !dbg.seekDone && state.phase === AppPhase.playing) {
        const v = Number(seekParam);
        if (Number.isFinite(v)) {
          dbg.seekDone = true;
          controller.sim.seek(v);
        }
      }

      const ffParam = params.get('ffframes');
      if (ffParam != null && !dbg.seekDone && state.phase === AppPhase.skyDrop) {
        const ff = Number.parseInt(ffParam, 10);
        if (Number.isFinite(ff)) {
          dbg.seekDone = true;
          const script = new Map<number, string[]>();
          const rawScript = params.get('script') ?? '';
          for (const part of rawScript.split(',')) {
            const [frameStr, action] = part.split(':');
            const fIdx = Number.parseInt(frameStr ?? '', 10);
            if (Number.isFinite(fIdx) && action) {
              const arr = script.get(fIdx) ?? [];
              arr.push(action);
              script.set(fIdx, arr);
            }
          }
          for (let i = 1; i < ff; i++) {
            for (const a of script.get(i) ?? []) {
              switch (a) {
                case 'L':
                  controller.moveLane(-1);
                  controller.releaseLane(-1);
                  break;
                case 'R':
                  controller.moveLane(1);
                  controller.releaseLane(1);
                  break;
                case 'l':
                  controller.moveLane(-1);
                  break;
                case 'r':
                  controller.moveLane(1);
                  break;
                case 'U':
                  controller.releaseLane(-1);
                  controller.releaseLane(1);
                  break;
                case 'J':
                  controller.jump();
                  break;
                case 'S':
                  controller.slide();
                  break;
              }
            }
            controller.tick(1 / 60);
          }
          dbg.stopAfterNext = true;
        }
      }

      const seekmParam = params.get('seekm');
      if (seekmParam != null && !dbg.seekDone && state.phase === AppPhase.skyDrop) {
        for (let i = 0; i < 600 && state.phase === AppPhase.skyDrop; i++) {
          controller.tick(1 / 60);
        }
      }
      if (seekmParam != null && !dbg.seekDone && state.phase === AppPhase.playing) {
        const seekm = Number(seekmParam);
        if (Number.isFinite(seekm)) {
          dbg.seekDone = true;
          if (!state.autoPilot) state.toggleAutoPilot();
          for (let i = 0; i < 5400 && controller.sim.s < seekm && state.phase === AppPhase.playing; i++) {
            controller.tick(1 / 60);
          }
        }
      }

      const photo = params.get('photo');
      if (
        photo != null &&
        !state.photoMode &&
        dbg.seekDone &&
        state.isGameplay &&
        (state.phase === AppPhase.finale || params.get('photoNow') === '1')
      ) {
        const preset =
          photo === 'scramble'
            ? PhotoPreset.scramble
            : photo === 'skyline'
              ? PhotoPreset.skyline
              : PhotoPreset.hero;
        state.setPhotoPreset(preset);
        state.togglePhotoMode();
      }
    };

    let lastTimeMs = 0;
    const loop = (nowMs: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(loop);
      if (lastTimeMs === 0) {
        lastTimeMs = nowMs;
        return;
      }
      let dt = Math.max(0, Math.min(0.05, (nowMs - lastTimeMs) / 1000));
      if (demo && params.get('fixdt') === '1') dt = 1 / 60;
      lastTimeMs = nowMs;

      runDebugHooks();

      const dbg = debugRef.current;
      const sub = demo ? Math.max(1, Number.parseInt(params.get('sim') ?? '1', 10) || 1) : 1;
      const frozen = demo && params.get('freeze') === '1' && dbg.seekDone;

      if (!frozen && !dbg.stopped) {
        for (let i = 0; i < sub; i++) {
          controller.tick(dt);
        }
        if (dbg.stopAfterNext) dbg.stopped = true;
        if (state.phase !== AppPhase.mapsTitle && state.phase !== AppPhase.loading) {
          dbg.runFrames++;
        }
        const stopFrame = demo ? Number.parseInt(params.get('stopframe') ?? '', 10) : NaN;
        if (Number.isFinite(stopFrame) && dbg.runFrames >= stopFrame) {
          dbg.stopped = true;
        }
        const stopAt = demo ? Number(params.get('stopat') ?? NaN) : NaN;
        if (Number.isFinite(stopAt) && dbg.seekDone && controller.sim.s >= stopAt) {
          dbg.stopped = true;
        }
      }

      if (controller.initialized && state.phase !== AppPhase.mapsTitle && state.phase !== AppPhase.loading) {
        controller.applyCamera(camera);
        pipeline.render(controller.time, controller.speedLinesFactor);
      }
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      ro.disconnect();
      pipeline.dispose();
      controller.dispose();
      soundFx.dispose();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [controller, soundFx, state, demo, params]);

  useEffect(() => {
    const wp = WEATHER_PRESETS[state.weather];
    pipelineRef.current?.setGrading(wp.exposure, wp.bloomStrength);
  }, [state.weather]);

  // Keyboard controls matching game_screen.dart
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const code = e.code;

      if (state.phase === AppPhase.mapsTitle) {
        if (code === 'Space' || code === 'Enter') {
          e.preventDefault();
          handlePlay();
        }
        return;
      }

      if (code === 'KeyP') {
        e.preventDefault();
        handleTogglePhoto();
      } else if (state.photoMode) {
        if (code === 'Escape') {
          e.preventDefault();
          handleTogglePhoto();
        } else if (code === 'Digit1') {
          state.setPhotoPreset(PhotoPreset.hero);
        } else if (code === 'Digit2') {
          state.setPhotoPreset(PhotoPreset.scramble);
        } else if (code === 'Digit3') {
          state.setPhotoPreset(PhotoPreset.skyline);
        }
      } else if (code === 'KeyA' || code === 'ArrowLeft') {
        e.preventDefault();
        controller.moveLane(-1);
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        e.preventDefault();
        controller.moveLane(1);
      } else if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        e.preventDefault();
        controller.jump();
      } else if (code === 'KeyS' || code === 'ArrowDown') {
        e.preventDefault();
        controller.slide();
      } else if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        controller.activateTerereTurbo();
      } else if (code === 'Enter' && state.runEnded) {
        e.preventDefault();
        handlePlay();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      if (code === 'KeyA' || code === 'ArrowLeft') controller.releaseLane(-1);
      if (code === 'KeyD' || code === 'ArrowRight') controller.releaseLane(1);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [controller, state, handlePlay, handleTogglePhoto]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    lastDragRef.current = { x: e.clientX, y: e.clientY };
    swipeHandledRef.current = false;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lastDragRef.current || !dragStartRef.current) return;
    if (state.photoMode) {
      const dx = e.clientX - lastDragRef.current.x;
      const dy = e.clientY - lastDragRef.current.y;
      lastDragRef.current = { x: e.clientX, y: e.clientY };
      controller.orbitPhotoCamera(dx, dy);
      return;
    }
    if (swipeHandledRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.hypot(dx, dy) < 26) return;
    swipeHandledRef.current = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      const dir = dx > 0 ? 1 : -1;
      controller.moveLane(dir);
      controller.releaseLane(dir);
    } else if (dy < 0) {
      controller.jump();
    } else {
      controller.slide();
    }
  };

  const onPointerEnd = () => {
    dragStartRef.current = null;
    lastDragRef.current = null;
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (state.photoMode) {
      controller.zoomPhotoCamera(e.deltaY);
    }
  };

  const isTitle = state.phase === AppPhase.mapsTitle;
  const isLoading = state.phase === AppPhase.loading;
  const compactTitle = viewport.w <= 1180;

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#07090E] select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onWheel={onWheel}
    >
      <canvas ref={canvasRef} className="fixed inset-0 z-0 block h-full w-full" />

      {controller.initialized && !isTitle && !isLoading && isSoftwareGlRef.current && (
        <SpeedLinesOverlay factor={controller.speedLinesFactor} time={controller.time} />
      )}

      {controller.initialized && isTitle && (
        <ShibuyaMapView level={controller.level} time={state.elapsed} />
      )}

      {isTitle && (
        <MapsTitleCard
          onPlay={handlePlay}
          demo={demo}
          compact={compactTitle}
          osmMode={state.osmMode}
          osmSyncing={state.osmSyncing}
          osmBuildingCount={state.osmBuildingCount}
          osmError={state.osmError}
          onSwitchOsm={handleSwitchOsm}
          weather={state.weather}
          gameMode={state.gameMode}
          onChangeWeather={(w) => controller.setWeather(w)}
          onChangeGameMode={(m) => controller.setGameMode(m)}
        />
      )}

      {state.isGameplay && controller.initialized && (
        <HudOverlay
          state={state}
          level={controller.level}
          viewportWidth={viewport.w}
          viewportHeight={viewport.h}
          onToggleAutoPilot={() => state.toggleAutoPilot()}
          onToggleMute={() => {
            state.toggleMute();
            soundFx.muted = state.muted;
          }}
          onTogglePhoto={handleTogglePhoto}
          onPlayAgain={handlePlay}
          onPhotoPreset={(p) => state.setPhotoPreset(p)}
          onCycleWeather={() => controller.cycleWeather()}
          onActivateTerere={() => controller.activateTerereTurbo()}
        />
      )}

      {isLoading && (
        <LoadingScreen progress={state.loadingProgress} label={state.loadingLabel} />
      )}
    </div>
  );
}

export default App;
