import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BatteryCharging,
  DoorClosed,
  Flashlight,
  Heart,
  Play,
  RotateCcw,
  ShieldAlert,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  DmTurnGameState,
  ElevatorGameState,
  ElevatorPlayerStatus,
} from '../types/studio';
import {
  createInitialElevatorState,
  ELEVATOR_MAX_FLOORS,
  getPlayerSlot,
  updateElevatorGameState,
} from '../utils/dmGames';

type LoopPhase =
  | 'TITLE_MENU'
  | 'TRANSIT'
  | 'ENCOUNTER'
  | 'FLOOR_CLEAR'
  | 'ESCAPED'
  | 'GAME_OVER';

type EncounterKind = 'watcher' | 'stalker' | 'blackout' | 'sprinter' | 'supply';

interface FloorBlueprint {
  floor: number;
  name: string;
  encounter: EncounterKind;
  tint: string;
  entityName: string;
  hint: string;
  durationSec: number;
}

const FLOOR_BLUEPRINTS: FloorBlueprint[] = [
  {
    floor: 1,
    name: 'B1 · Flooded Basement',
    encounter: 'watcher',
    tint: '#122632',
    entityName: 'The Peeking Watcher',
    hint: 'Shine your flashlight onto its glowing eyes—or hold Doors Closed!',
    durationSec: 7.5,
  },
  {
    floor: 2,
    name: 'B2 · Abandoned Morgue',
    encounter: 'stalker',
    tint: '#1a232b',
    entityName: 'The Blind Stalker',
    hint: 'Kill your flashlight ([F]) and hold still until the doors shut!',
    durationSec: 7,
  },
  {
    floor: 3,
    name: 'B3 · Flickering Ward 7',
    encounter: 'blackout',
    tint: '#1e1928',
    entityName: 'Breaker Surge',
    hint: 'Power cut! Aim light at the 3 red breaker switches inside & click them!',
    durationSec: 9.5,
  },
  {
    floor: 4,
    name: 'B4 · Maintenance Vault',
    encounter: 'supply',
    tint: '#142921',
    entityName: 'Emergency Supply Cache',
    hint: 'Safe floor! Click the glowing crate to scavenge HP & Battery.',
    durationSec: 6.5,
  },
  {
    floor: 5,
    name: 'B5 · Red Boiler Room',
    encounter: 'sprinter',
    tint: '#341313',
    entityName: 'The Boiler Sprinter',
    hint: 'Heavy footsteps! Hold SEAL DOORS ([Space]) before it reaches the lift!',
    durationSec: 7.5,
  },
  {
    floor: 6,
    name: 'B6 · Static Archive',
    encounter: 'watcher',
    tint: '#1a1c2e',
    entityName: 'Twin Watchers',
    hint: 'Keep your beam locked on the eyes in the corridor to burn them back!',
    durationSec: 8,
  },
  {
    floor: 7,
    name: 'B7 · Mirrored Corridor',
    encounter: 'stalker',
    tint: '#141c24',
    entityName: 'The Whispering Mimic',
    hint: 'DO NOT shine light on it! Turn off your flashlight ([F]) and stay calm!',
    durationSec: 7.5,
  },
  {
    floor: 8,
    name: 'B8 · Security Relay',
    encounter: 'supply',
    tint: '#162722',
    entityName: 'Emergency Relay Cache',
    hint: 'Grab the supply crate to heal & recharge before the final descent!',
    durationSec: 6.5,
  },
  {
    floor: 9,
    name: 'B9 · Shadow Atrium',
    encounter: 'blackout',
    tint: '#240f19',
    entityName: 'Total Outage',
    hint: 'Flip all 3 tripped breaker switches fast while shadows close in!',
    durationSec: 9,
  },
  {
    floor: 10,
    name: 'B10 · The Exit Threshold',
    encounter: 'sprinter',
    tint: '#2b120e',
    entityName: 'The Elevator Fiend',
    hint: 'Final floor! Seal the doors ([Space]) and survive the final surge to escape!',
    durationSec: 8.5,
  },
];

interface CanvasSwitch {
  id: number;
  x: number;
  y: number;
  fixed: boolean;
}

interface ScaryElevatorGameProps {
  game: DmTurnGameState;
  currentUserHandle: string;
  partnerName: string;
  onSyncGame: (nextState: DmTurnGameState) => void;
  onRematch: () => void;
  onClose: () => void;
}

const CANVAS_W = 800;
const CANVAS_H = 500;

export function ScaryElevatorGame({
  game,
  currentUserHandle,
  partnerName,
  onSyncGame,
  onRematch,
  onClose,
}: ScaryElevatorGameProps) {
  const initialElev = game.elevator ?? createInitialElevatorState();
  const mySlot: 1 | 2 = getPlayerSlot(game, currentUserHandle) ?? 1;

  const [elevState, setElevState] = useState<ElevatorGameState>(initialElev);
  const elevStateRef = useRef<ElevatorGameState>(elevState);
  elevStateRef.current = elevState;
  const [loopPhase, setLoopPhase] = useState<LoopPhase>(() => {
    if (initialElev.phase === 'escaped') return 'ESCAPED';
    if (initialElev.phase === 'failed') return 'GAME_OVER';
    return 'TITLE_MENU';
  });

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hp, setHp] = useState<number>(() =>
    mySlot === 1 ? initialElev.p1.hp : initialElev.p2.hp
  );
  const [battery, setBattery] = useState<number>(() =>
    mySlot === 1 ? initialElev.p1.battery : initialElev.p2.battery
  );
  const [doorPower, setDoorPower] = useState(100);
  const [flashlightOn, setFlashlightOn] = useState(true);
  const [holdingDoors, setHoldingDoors] = useState(false);
  const [floorTimer, setFloorTimer] = useState(0);
  const [dangerLevel, setDangerLevel] = useState(0);
  const [statusBanner, setStatusBanner] = useState<string>(initialElev.lastEvent);
  const [crateClaimed, setCrateClaimed] = useState(false);
  const [switchesLeft, setSwitchesLeft] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Mutable simulation refs for smooth 60fps loop without React re-render overhead
  const simRef = useRef({
    phase: loopPhase,
    floor: initialElev.floor,
    score: initialElev.score,
    bestFloor: initialElev.bestFloor,
    hp: mySlot === 1 ? initialElev.p1.hp : initialElev.p2.hp,
    battery: mySlot === 1 ? initialElev.p1.battery : initialElev.p2.battery,
    doorPower: 100,
    doorOpen: 0, // 0 = shut, 1 = fully open
    flashlightOn: true,
    holdingDoors: false,
    pointerX: CANVAS_W * 0.5,
    pointerY: CANVAS_H * 0.45,
    lastPointerX: CANVAS_W * 0.5,
    lastPointerY: CANVAS_H * 0.45,
    pointerVelocity: 0,
    phaseElapsed: 0,
    phaseDuration: 2.4,
    danger: 0, // 0..100
    wardProgress: 0, // 0..100 (for watcher stun)
    flicker: 1,
    shake: 0,
    damageFlash: 0,
    monsterX: 0.5,
    monsterY: 0.46,
    monsterDist: 1, // 1 = far corridor, 0 = right at door
    hitThisFloor: false,
    crateClaimed: false,
    crateX: CANVAS_W * 0.5,
    crateY: CANVAS_H * 0.62,
    switches: [] as CanvasSwitch[],
    lastHeartbeatAt: 0,
    lastSyncFloor: initialElev.floor,
    lastUiSyncAt: 0,
  });

  // Keep external synced updates reflected cleanly if partner played while closed
  useEffect(() => {
    if (!game.elevator) return;
    setElevState(game.elevator);
  }, [game.elevator]);

  // Web Audio synthesized horror SFX
  const ensureAudio = useCallback(() => {
    if (!soundEnabledRef.current) return null;
    if (!audioCtxRef.current && typeof window !== 'undefined') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (Ctx) {
        audioCtxRef.current = new Ctx();
      }
    }
    const ctx = audioCtxRef.current;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }, []);

  const playTone = useCallback(
    (
      freq: number,
      duration: number,
      type: OscillatorType = 'sine',
      gainVal = 0.08,
      slideToFreq?: number
    ) => {
      const ctx = ensureAudio();
      if (!ctx || !soundEnabledRef.current) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideToFreq) {
          osc.frequency.exponentialRampToValueAtTime(
            Math.max(20, slideToFreq),
            now + duration
          );
        }
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch {
        // Ignore Web Audio errors
      }
    },
    [ensureAudio]
  );

  const playDing = useCallback(() => {
    playTone(987.77, 0.75, 'sine', 0.11);
    window.setTimeout(() => playTone(1318.5, 0.55, 'triangle', 0.05), 40);
  }, [playTone]);

  const playClick = useCallback(() => {
    playTone(620, 0.045, 'square', 0.04, 240);
  }, [playTone]);

  const playDoorScrape = useCallback(() => {
    playTone(110, 0.35, 'sawtooth', 0.045, 72);
  }, [playTone]);

  const playHeartbeat = useCallback(() => {
    playTone(62, 0.11, 'sine', 0.12, 38);
    window.setTimeout(() => playTone(54, 0.14, 'sine', 0.09, 34), 140);
  }, [playTone]);

  const playScareHit = useCallback(() => {
    playTone(165, 0.45, 'sawtooth', 0.15, 52);
    playTone(233, 0.4, 'square', 0.09, 78);
  }, [playTone]);

  const playSwitchZap = useCallback(() => {
    playTone(440, 0.09, 'triangle', 0.08, 880);
  }, [playTone]);

  const playEscapeChime = useCallback(() => {
    playTone(523.25, 0.25, 'sine', 0.1);
    window.setTimeout(() => playTone(659.25, 0.25, 'sine', 0.1), 130);
    window.setTimeout(() => playTone(783.99, 0.45, 'sine', 0.12), 260);
  }, [playTone]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const commitElevatorSync = useCallback(
    (
      nextPhase: ElevatorGameState['phase'],
      floorNum: number,
      nextHp: number,
      nextBattery: number,
      nextScore: number,
      eventText: string,
      floorsClearedCount: number,
      revivePartner = false
    ) => {
      const prev = elevStateRef.current;
      const updateStatus = (s: ElevatorPlayerStatus): ElevatorPlayerStatus => ({
        ...s,
        hp: Math.max(0, Math.min(100, Math.round(nextHp))),
        battery: Math.max(0, Math.min(100, Math.round(nextBattery))),
        alive: nextHp > 0,
        floorsCleared: Math.max(s.floorsCleared, floorsClearedCount),
      });
      const nextP1 =
        mySlot === 1
          ? updateStatus(prev.p1)
          : revivePartner && !prev.p1.alive
          ? { ...prev.p1, hp: 50, alive: true }
          : prev.p1;
      const nextP2 =
        mySlot === 2
          ? updateStatus(prev.p2)
          : revivePartner && !prev.p2.alive
          ? { ...prev.p2, hp: 50, alive: true }
          : prev.p2;

      const nextElev: ElevatorGameState = {
        floor: floorNum,
        maxFloors: ELEVATOR_MAX_FLOORS,
        phase: nextPhase,
        score: nextScore,
        bestFloor: Math.max(prev.bestFloor, floorNum),
        lastEvent: eventText,
        p1: nextP1,
        p2: nextP2,
      };
      elevStateRef.current = nextElev;
      setElevState(nextElev);
      onSyncGame(updateElevatorGameState(game, nextElev, mySlot));
    },
    [game, mySlot, onSyncGame]
  );

  const setupFloorEncounter = useCallback(
    (floorNum: number) => {
      const bp =
        FLOOR_BLUEPRINTS[
          Math.min(FLOOR_BLUEPRINTS.length - 1, Math.max(0, floorNum - 1))
        ];
      const s = simRef.current;
      s.phase = 'ENCOUNTER';
      s.floor = floorNum;
      s.phaseElapsed = 0;
      s.phaseDuration = bp.durationSec;
      s.danger = 8;
      s.wardProgress = 0;
      s.monsterDist = 0.95;
      s.monsterX = 0.36 + Math.random() * 0.28;
      s.monsterY = 0.42 + Math.random() * 0.08;
      s.hitThisFloor = false;
      s.crateClaimed = false;
      s.switches =
        bp.encounter === 'blackout'
          ? [
              { id: 1, x: 96, y: 205, fixed: false },
              { id: 2, x: 96, y: 265, fixed: false },
              { id: 3, x: 96, y: 325, fixed: false },
            ]
          : [];

      setLoopPhase('ENCOUNTER');
      setCrateClaimed(false);
      setSwitchesLeft(s.switches.length);
      setStatusBanner(`${bp.entityName}: ${bp.hint}`);
      playDing();
      window.setTimeout(playDoorScrape, 180);
    },
    [playDing, playDoorScrape]
  );

  const startTransitToFloor = useCallback(
    (floorNum: number) => {
      const s = simRef.current;
      s.phase = 'TRANSIT';
      s.floor = floorNum;
      s.phaseElapsed = 0;
      s.phaseDuration = 2.0;
      s.danger = 0;
      s.holdingDoors = false;
      setHoldingDoors(false);
      setLoopPhase('TRANSIT');
      const bp =
        FLOOR_BLUEPRINTS[
          Math.min(FLOOR_BLUEPRINTS.length - 1, Math.max(0, floorNum - 1))
        ];
      setStatusBanner(`Descending to ${bp.name}…`);
    },
    []
  );

  const handleStartGame = useCallback(() => {
    ensureAudio();
    playClick();
    const s = simRef.current;
    const startFloor =
      elevState.phase === 'playing' &&
      (mySlot === 1 ? elevState.p1.alive : elevState.p2.alive)
        ? Math.min(ELEVATOR_MAX_FLOORS, Math.max(1, elevState.floor))
        : 1;
    const startingHp = startFloor > 1 ? Math.max(30, hp) : 100;
    const startingBatt = startFloor > 1 ? Math.max(25, battery) : 100;

    s.floor = startFloor;
    s.hp = startingHp;
    s.battery = startingBatt;
    s.doorPower = 100;
    s.doorOpen = 0;
    s.flashlightOn = true;
    s.holdingDoors = false;
    s.score = startFloor > 1 ? elevState.score : 0;

    setHp(startingHp);
    setBattery(startingBatt);
    setDoorPower(100);
    setFlashlightOn(true);
    setHoldingDoors(false);
    startTransitToFloor(startFloor);
  }, [
    battery,
    elevState.floor,
    elevState.phase,
    elevState.p1.alive,
    elevState.p2.alive,
    elevState.score,
    ensureAudio,
    hp,
    mySlot,
    playClick,
    startTransitToFloor,
  ]);

  const handleToggleFlashlight = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'ENCOUNTER' && s.phase !== 'TRANSIT') return;
    if (!s.flashlightOn && s.battery <= 1) return;
    s.flashlightOn = !s.flashlightOn;
    setFlashlightOn(s.flashlightOn);
    playClick();
  }, [playClick]);

  const handleUseMedkit = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'ENCOUNTER' && s.phase !== 'TRANSIT' && s.phase !== 'FLOOR_CLEAR') {
      return;
    }
    if (s.hp >= 100 || s.battery < 22) return;
    s.battery = Math.max(0, s.battery - 22);
    s.hp = Math.min(100, s.hp + 25);
    setBattery(Math.round(s.battery));
    setHp(Math.round(s.hp));
    playSwitchZap();
    setStatusBanner('Used emergency battery cell (+25 HP).');
  }, [playSwitchZap]);

  // Keyboard shortcuts while modal is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleToggleFlashlight();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (simRef.current.phase === 'ENCOUNTER') {
          simRef.current.holdingDoors = true;
          setHoldingDoors(true);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        simRef.current.holdingDoors = false;
        setHoldingDoors(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleToggleFlashlight, onClose]);

  // Canvas pointer & click handlers (aim flashlight + flip breakers / grab crates)
  const updatePointerPos = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * CANVAS_W;
    const y = ((clientY - rect.top) / rect.height) * CANVAS_H;
    simRef.current.pointerX = Math.max(0, Math.min(CANVAS_W, x));
    simRef.current.pointerY = Math.max(0, Math.min(CANVAS_H, y));
  };

  const handleCanvasInteract = (clientX: number, clientY: number) => {
    updatePointerPos(clientX, clientY);
    const s = simRef.current;
    if (s.phase !== 'ENCOUNTER') return;
    const bp = FLOOR_BLUEPRINTS[Math.min(FLOOR_BLUEPRINTS.length - 1, s.floor - 1)];

    // Click breaker switches during blackout
    if (bp.encounter === 'blackout') {
      for (const sw of s.switches) {
        if (sw.fixed) continue;
        const dist = Math.hypot(s.pointerX - sw.x, s.pointerY - sw.y);
        if (dist <= 38) {
          sw.fixed = true;
          playSwitchZap();
          const remaining = s.switches.filter((item) => !item.fixed).length;
          setSwitchesLeft(remaining);
          s.danger = Math.max(0, s.danger - 22);
          if (remaining === 0) {
            // Instant floor clear!
            s.phaseDuration = Math.min(s.phaseDuration, s.phaseElapsed + 0.4);
            setStatusBanner('Breakers restored! Elevator power surging back!');
          } else {
            setStatusBanner(`Breaker reset! ${remaining} switch${remaining > 1 ? 'es' : ''} left.`);
          }
          return;
        }
      }
    }

    // Click supply crate during safe floor
    if (bp.encounter === 'supply' && !s.crateClaimed) {
      const dist = Math.hypot(s.pointerX - s.crateX, s.pointerY - s.crateY);
      if (dist <= 65) {
        s.crateClaimed = true;
        setCrateClaimed(true);
        s.hp = Math.min(100, s.hp + 25);
        s.battery = Math.min(100, s.battery + 35);
        s.doorPower = 100;
        s.score += 120;
        setHp(Math.round(s.hp));
        setBattery(Math.round(s.battery));
        setDoorPower(100);
        playEscapeChime();
        setStatusBanner('Scavenged supply cache! +25 HP & +35% Battery.');
        commitElevatorSync(
          'playing',
          s.floor,
          s.hp,
          s.battery,
          s.score,
          `@${currentUserHandle} scavenged Floor B${s.floor} (+25 HP, +35% Light)`,
          s.floor,
          true
        );
      }
    }
  };

  // Main 60fps Game Loop + Horror Renderer
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const s = simRef.current;

      // Track pointer velocity (for Blind Stalker motion sensitivity)
      const moveDist = Math.hypot(
        s.pointerX - s.lastPointerX,
        s.pointerY - s.lastPointerY
      );
      s.pointerVelocity = s.pointerVelocity * 0.8 + (moveDist / dt) * 0.2;
      s.lastPointerX = s.pointerX;
      s.lastPointerY = s.pointerY;

      // Overhead light flicker & decay effects
      const baseFlicker =
        s.phase === 'ENCOUNTER' && s.danger > 55
          ? 0.45 + Math.random() * 0.55
          : Math.random() < 0.03
          ? 0.35 + Math.random() * 0.4
          : 0.94 + Math.sin(now * 0.006) * 0.05;
      s.flicker = baseFlicker;
      s.shake = Math.max(0, s.shake - dt * 18);
      s.damageFlash = Math.max(0, s.damageFlash - dt * 2.4);

      if (s.phase === 'TRANSIT') {
        s.phaseElapsed += dt;
        s.doorOpen = Math.max(0, s.doorOpen - dt * 2.6);
        s.shake = Math.max(s.shake, 1.4);
        s.doorPower = Math.min(100, s.doorPower + dt * 14);
        if (!s.flashlightOn) {
          s.battery = Math.min(100, s.battery + dt * 7);
        }
        if (s.phaseElapsed >= s.phaseDuration) {
          setupFloorEncounter(s.floor);
        }
      } else if (s.phase === 'ENCOUNTER') {
        const bp = FLOOR_BLUEPRINTS[Math.min(FLOOR_BLUEPRINTS.length - 1, s.floor - 1)];
        s.phaseElapsed += dt;

        // Battery drain/recharge
        if (s.flashlightOn) {
          s.battery = Math.max(0, s.battery - dt * 3.8);
          if (s.battery <= 0) {
            s.flashlightOn = false;
            setFlashlightOn(false);
            playClick();
          }
        } else {
          s.battery = Math.min(100, s.battery + dt * 5.5);
        }

        // Door hydraulic mechanics
        const targetDoorOpen =
          bp.encounter === 'blackout'
            ? 0.72
            : s.holdingDoors && s.doorPower > 1
            ? 0.05
            : 1;
        if (s.holdingDoors && s.doorPower > 1 && bp.encounter !== 'blackout') {
          s.doorPower = Math.max(0, s.doorPower - dt * 24);
          if (s.doorPower <= 1) {
            s.holdingDoors = false;
            setHoldingDoors(false);
          }
        } else {
          s.doorPower = Math.min(100, s.doorPower + dt * 7);
        }
        s.doorOpen += (targetDoorOpen - s.doorOpen) * Math.min(1, dt * 8);

        // Encounter-specific horror AI
        const targetCanvasX = CANVAS_W * s.monsterX;
        const targetCanvasY = CANVAS_H * s.monsterY;
        const beamDist = Math.hypot(s.pointerX - targetCanvasX, s.pointerY - targetCanvasY);
        const beamHitsMonster = s.flashlightOn && beamDist < 95 && s.doorOpen > 0.25;

        if (bp.encounter === 'watcher') {
          if (beamHitsMonster) {
            s.wardProgress = Math.min(100, s.wardProgress + dt * 38);
            s.danger = Math.max(0, s.danger - dt * 28);
            s.monsterDist = Math.min(1, s.monsterDist + dt * 0.25);
            if (s.wardProgress >= 100) {
              s.score += 60;
              s.phaseDuration = Math.min(s.phaseDuration, s.phaseElapsed + 0.35);
              setStatusBanner('Light burned The Watcher back into the dark!');
            }
          } else if (s.doorOpen < 0.2) {
            s.danger = Math.max(0, s.danger - dt * 16);
          } else {
            s.danger = Math.min(100, s.danger + dt * (15 + s.floor * 1.4));
            s.monsterDist = Math.max(0.15, 1 - s.danger / 110);
          }
        } else if (bp.encounter === 'stalker') {
          const tooLoud =
            s.flashlightOn || (s.pointerVelocity > 290 && s.doorOpen > 0.25);
          if (tooLoud && s.doorOpen > 0.2) {
            s.danger = Math.min(100, s.danger + dt * 30);
            s.monsterDist = Math.max(0.12, 1 - s.danger / 105);
          } else {
            s.danger = Math.max(0, s.danger - dt * 18);
            s.monsterDist = Math.min(0.95, s.monsterDist + dt * 0.12);
          }
        } else if (bp.encounter === 'blackout') {
          const unfixed = s.switches.filter((sw) => !sw.fixed).length;
          if (unfixed > 0) {
            s.danger = Math.min(100, s.danger + dt * (10 + unfixed * 4.5));
            s.monsterDist = Math.max(0.18, 1 - s.danger / 115);
          } else {
            s.danger = Math.max(0, s.danger - dt * 45);
          }
        } else if (bp.encounter === 'sprinter') {
          if (s.doorOpen < 0.2) {
            s.danger = Math.max(0, s.danger - dt * 26);
            s.shake = Math.max(s.shake, 3.5);
          } else {
            s.danger = Math.min(100, s.danger + dt * (18 + s.floor * 1.2));
            s.monsterDist = Math.max(0.1, 1 - s.danger / 100);
          }
        } else if (bp.encounter === 'supply') {
          s.danger = 0;
        }

        // Heartbeat sound when danger is high
        if (s.danger >= 65 && now - s.lastHeartbeatAt > 680) {
          s.lastHeartbeatAt = now;
          playHeartbeat();
        }

        // Monster strike if danger hits 100!
        if (s.danger >= 100) {
          s.danger = 32;
          s.shake = 14;
          s.damageFlash = 1;
          s.hitThisFloor = true;
          const dmg = 26 + s.floor * 2;
          s.hp = Math.max(0, s.hp - dmg);
          setHp(Math.round(s.hp));
          playScareHit();
          setStatusBanner(`Struck in the dark! -${dmg} HP!`);

          if (s.hp <= 0) {
            s.phase = 'GAME_OVER';
            setLoopPhase('GAME_OVER');
            setStatusBanner(`Claimed by Floor B${s.floor}.`);
            commitElevatorSync(
              'failed',
              s.floor,
              0,
              s.battery,
              s.score,
              `@${currentUserHandle} fell on Floor B${s.floor} (${bp.name})`,
              s.floor - 1
            );
          }
        }

        // Floor Survived!
        if (s.phase === 'ENCOUNTER' && s.phaseElapsed >= s.phaseDuration) {
          const floorBonus = s.hitThisFloor ? 80 : 150;
          s.score += floorBonus;
          const clearedFloor = s.floor;

          if (clearedFloor >= ELEVATOR_MAX_FLOORS) {
            s.phase = 'ESCAPED';
            setLoopPhase('ESCAPED');
            playEscapeChime();
            setStatusBanner('You survived all 10 haunted floors and escaped!');
            commitElevatorSync(
              'escaped',
              ELEVATOR_MAX_FLOORS,
              s.hp,
              s.battery,
              s.score + Math.round(s.hp * 2),
              `ESCAPED! Survived all 10 floors with ${Math.round(s.hp)} HP!`,
              ELEVATOR_MAX_FLOORS
            );
          } else {
            const nextFloor = clearedFloor + 1;
            commitElevatorSync(
              'playing',
              nextFloor,
              s.hp,
              s.battery,
              s.score,
              `Survived ${bp.name} · Descending to Floor B${nextFloor}`,
              clearedFloor
            );
            startTransitToFloor(nextFloor);
          }
        }
      }

      // Throttle React HUD updates (~12fps) so Canvas runs at full 60fps
      if (now - s.lastUiSyncAt > 80) {
        s.lastUiSyncAt = now;
        setHp(Math.round(s.hp));
        setBattery(Math.round(s.battery));
        setDoorPower(Math.round(s.doorPower));
        setDangerLevel(Math.round(s.danger));
        setFloorTimer(Math.max(0, Number((s.phaseDuration - s.phaseElapsed).toFixed(1))));
      }

      // ======================== RENDER 2D HORROR SCENE ========================
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const bp = FLOOR_BLUEPRINTS[Math.min(FLOOR_BLUEPRINTS.length - 1, s.floor - 1)];
        ctx.save();
        ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

        if (s.shake > 0.2) {
          ctx.translate(
            (Math.random() - 0.5) * s.shake * 2,
            (Math.random() - 0.5) * s.shake * 2
          );
        }

        const hallX = 165;
        const hallY = 58;
        const hallW = 470;
        const hallH = 385;

        // 1. Exterior Haunted Corridor (seen through elevator doors)
        const hallGrad = ctx.createRadialGradient(
          CANVAS_W / 2,
          hallY + hallH * 0.48,
          20,
          CANVAS_W / 2,
          hallY + hallH * 0.5,
          310
        );
        hallGrad.addColorStop(0, bp.encounter === 'supply' ? '#1c3b2f' : bp.tint);
        hallGrad.addColorStop(1, '#040406');
        ctx.fillStyle = hallGrad;
        ctx.fillRect(hallX, hallY, hallW, hallH);

        // Perspective hallway walls & ceiling
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        // Inner vanishing box
        const vx = hallX + 145;
        const vy = hallY + 95;
        const vw = hallW - 290;
        const vh = hallH - 185;
        ctx.rect(vx, vy, vw, vh);
        ctx.moveTo(hallX, hallY);
        ctx.lineTo(vx, vy);
        ctx.moveTo(hallX + hallW, hallY);
        ctx.lineTo(vx + vw, vy);
        ctx.moveTo(hallX, hallY + hallH);
        ctx.lineTo(vx, vy + vh);
        ctx.moveTo(hallX + hallW, hallY + hallH);
        ctx.lineTo(vx + vw, vy + vh);
        ctx.stroke();

        // Hallway overhead flickering tube light
        const tubeAlpha =
          bp.encounter === 'blackout'
            ? 0.04
            : bp.encounter === 'supply'
            ? 0.85
            : 0.28 * s.flicker;
        ctx.fillStyle = `rgba(210, 230, 220, ${tubeAlpha})`;
        ctx.fillRect(CANVAS_W / 2 - 42, hallY + 26, 84, 7);

        // Encounter Entities inside Corridor
        if (s.phase === 'ENCOUNTER') {
          if (bp.encounter === 'supply') {
            if (!s.crateClaimed) {
              // Glowing Emergency Supply Crate
              const pulse = 0.7 + Math.sin(now * 0.008) * 0.3;
              ctx.fillStyle = `rgba(16, 185, 129, ${0.22 * pulse})`;
              ctx.beginPath();
              ctx.arc(s.crateX, s.crateY, 54, 0, Math.PI * 2);
              ctx.fill();

              ctx.fillStyle = '#1f4d3a';
              ctx.strokeStyle = '#34d399';
              ctx.lineWidth = 2.5;
              ctx.fillRect(s.crateX - 34, s.crateY - 24, 68, 48);
              ctx.strokeRect(s.crateX - 34, s.crateY - 24, 68, 48);
              ctx.fillStyle = '#a7f3d0';
              ctx.font = 'bold 12px monospace';
              ctx.textAlign = 'center';
              ctx.fillText('SUPPLIES', s.crateX, s.crateY + 4);
              ctx.font = '10px monospace';
              ctx.fillText('CLICK TO LOOT', s.crateX, s.crateY - 34);
            }
          } else {
            // Monster Silhouette + Eyes
            const mx = CANVAS_W * s.monsterX;
            const my = CANVAS_H * s.monsterY;
            const scale = 0.6 + (1 - s.monsterDist) * 0.95;

            ctx.save();
            ctx.translate(mx, my);
            ctx.scale(scale, scale);

            // Tall eerie shadow figure
            ctx.fillStyle =
              bp.encounter === 'stalker'
                ? 'rgba(18, 22, 26, 0.95)'
                : 'rgba(8, 5, 7, 0.96)';
            ctx.beginPath();
            ctx.ellipse(0, -34, 22, 26, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(-36, 110);
            ctx.lineTo(-24, -10);
            ctx.lineTo(24, -10);
            ctx.lineTo(36, 110);
            ctx.closePath();
            ctx.fill();

            // Glowing Eyes
            const eyeColor =
              bp.encounter === 'stalker'
                ? '#e2e8f0'
                : bp.encounter === 'sprinter'
                ? '#f97316'
                : '#ef4444';
            ctx.fillStyle = eyeColor;
            ctx.shadowColor = eyeColor;
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(-8, -36, 3.8, 0, Math.PI * 2);
            ctx.arc(8, -36, 3.8, 0, Math.PI * 2);
            ctx.fill();

            // Grin / static aura on high danger
            if (s.danger > 55) {
              ctx.strokeStyle = eyeColor;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(0, -24, 10, 0.15 * Math.PI, 0.85 * Math.PI);
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // 2. Sliding Heavy Steel Elevator Doors
        const doorMaxSlide = hallW / 2 - 4;
        const leftDoorWidth = Math.max(10, (1 - s.doorOpen) * doorMaxSlide);
        const rightDoorWidth = leftDoorWidth;

        const drawDoor = (x: number, w: number, isLeft: boolean) => {
          const grad = ctx.createLinearGradient(x, hallY, x + w, hallY);
          grad.addColorStop(0, '#1e2024');
          grad.addColorStop(0.5, '#2b2d33');
          grad.addColorStop(1, '#15171a');
          ctx.fillStyle = grad;
          ctx.fillRect(x, hallY, w, hallH);
          ctx.strokeStyle = '#0c0d0f';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, hallY, w, hallH);

          // Industrial brass/steel seam strip
          const edgeX = isLeft ? x + w - 7 : x + 2;
          ctx.fillStyle = '#3f3b35';
          ctx.fillRect(edgeX, hallY + 6, 5, hallH - 12);
        };
        drawDoor(hallX, leftDoorWidth, true);
        drawDoor(hallX + hallW - rightDoorWidth, rightDoorWidth, false);

        // 3. Darkness + Flashlight Beam Cone Overlay (covers interior + corridor!)
        if (s.phase === 'ENCOUNTER' && bp.encounter !== 'supply') {
          const darkAlpha = bp.encounter === 'blackout' ? 0.92 : 0.78;
          ctx.save();
          if (s.flashlightOn && s.battery > 0) {
            // Paint darkness everywhere EXCEPT radial cone around pointer
            const beamGrad = ctx.createRadialGradient(
              s.pointerX,
              s.pointerY,
              28,
              s.pointerX,
              s.pointerY,
              195
            );
            beamGrad.addColorStop(0, 'rgba(255, 245, 215, 0.06)');
            beamGrad.addColorStop(0.5, `rgba(4, 4, 7, ${darkAlpha * 0.6})`);
            beamGrad.addColorStop(1, `rgba(3, 3, 5, ${darkAlpha})`);
            ctx.fillStyle = beamGrad;
            ctx.fillRect(hallX, hallY, hallW, hallH);

            // Subtle flashlight halo ring
            ctx.strokeStyle = 'rgba(253, 224, 150, 0.22)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(s.pointerX, s.pointerY, 92, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.fillStyle = `rgba(3, 3, 5, ${darkAlpha})`;
            ctx.fillRect(hallX, hallY, hallW, hallH);
          }
          ctx.restore();
        }

        // 4. Elevator Interior Frame (Mahogany & Iron Cabin Sides + Ceiling + Floor)
        // Top header frame with Floor Indicator
        ctx.fillStyle = '#121010';
        ctx.fillRect(0, 0, CANVAS_W, hallY);
        ctx.fillRect(0, hallY, hallX, hallH);
        ctx.fillRect(hallX + hallW, hallY, CANVAS_W - (hallX + hallW), hallH);
        ctx.fillRect(0, hallY + hallH, CANVAS_W, CANVAS_H - (hallY + hallH));

        // Trim bevels around door opening
        ctx.strokeStyle = '#3b332b';
        ctx.lineWidth = 3;
        ctx.strokeRect(hallX - 1, hallY - 1, hallW + 2, hallH + 2);

        // Vintage Brass Floor Indicator above doors
        ctx.fillStyle = '#1c1712';
        ctx.strokeStyle = '#8b6d3f';
        ctx.lineWidth = 2;
        ctx.fillRect(CANVAS_W / 2 - 110, 11, 220, 36);
        ctx.strokeRect(CANVAS_W / 2 - 110, 11, 220, 36);
        ctx.fillStyle = s.danger > 65 ? '#f87171' : '#f59e0b';
        ctx.font = 'bold 16px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          `FLOOR B${s.floor} / B${ELEVATOR_MAX_FLOORS}`,
          CANVAS_W / 2,
          34
        );

        // Left Cabin Wall: Breaker Panel (interactive during Blackout!)
        ctx.fillStyle = '#1b1d20';
        ctx.strokeStyle = '#373b42';
        ctx.lineWidth = 2;
        ctx.fillRect(46, 155, 100, 210);
        ctx.strokeRect(46, 155, 100, 210);
        ctx.fillStyle = '#9ca3af';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BREAKERS', 96, 174);

        if (bp.encounter === 'blackout' && s.phase === 'ENCOUNTER') {
          for (const sw of s.switches) {
            ctx.fillStyle = sw.fixed ? '#065f46' : '#7f1d1d';
            ctx.strokeStyle = sw.fixed ? '#34d399' : '#f87171';
            ctx.lineWidth = 2;
            ctx.fillRect(sw.x - 28, sw.y - 16, 56, 32);
            ctx.strokeRect(sw.x - 28, sw.y - 16, 56, 32);
            ctx.fillStyle = sw.fixed ? '#a7f3d0' : '#fecaca';
            ctx.font = 'bold 11px monospace';
            ctx.fillText(sw.fixed ? 'ON' : 'TRIP!', sw.x, sw.y + 4);
          }
        } else {
          // Inactive indicator LEDs
          for (let i = 0; i < 3; i++) {
            ctx.fillStyle = '#10b981';
            ctx.beginPath();
            ctx.arc(96, 205 + i * 60, 5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Right Cabin Wall: Floor Call Buttons
        ctx.fillStyle = '#1a1613';
        ctx.strokeStyle = '#5c4932';
        ctx.lineWidth = 2;
        ctx.fillRect(hallX + hallW + 22, 165, 118, 200);
        ctx.strokeRect(hallX + hallW + 22, 165, 118, 200);
        for (let f = 1; f <= 10; f++) {
          const col = (f - 1) % 2;
          const row = Math.floor((f - 1) / 2);
          const bx = hallX + hallW + 52 + col * 58;
          const by = 196 + row * 34;
          const active = f === s.floor;
          const cleared = f < s.floor;
          ctx.fillStyle = active
            ? '#d97706'
            : cleared
            ? '#292524'
            : '#111214';
          ctx.strokeStyle = active ? '#fbbf24' : '#4b5563';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(bx, by, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = active ? '#111' : cleared ? '#9ca3af' : '#d1d5db';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`B${f}`, bx, by + 3.5);
        }

        // Damage Crimson Vignette Flash
        if (s.damageFlash > 0.02 || s.danger > 60) {
          const vAlpha = Math.max(
            s.damageFlash * 0.45,
            ((s.danger - 60) / 40) * 0.25
          );
          const vig = ctx.createRadialGradient(
            CANVAS_W / 2,
            CANVAS_H / 2,
            160,
            CANVAS_W / 2,
            CANVAS_H / 2,
            460
          );
          vig.addColorStop(0, 'rgba(185, 28, 28, 0)');
          vig.addColorStop(1, `rgba(185, 28, 28, ${vAlpha})`);
          ctx.fillStyle = vig;
          ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        }

        ctx.restore();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    commitElevatorSync,
    currentUserHandle,
    playClick,
    playEscapeChime,
    playHeartbeat,
    playScareHit,
    setupFloorEncounter,
    startTransitToFloor,
  ]);

  const currentBlueprint =
    FLOOR_BLUEPRINTS[Math.min(FLOOR_BLUEPRINTS.length - 1, simRef.current.floor - 1)];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="The Scary Elevator"
      data-testid="scary-elevator-modal"
    >
      <div
        className="w-full max-w-4xl rounded-2xl border overflow-hidden shadow-2xl flex flex-col max-h-[95vh] bg-[#0b0a0d] text-stone-100 border-stone-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Game HUD Bar */}
        <div className="px-4 py-2.5 border-b border-stone-800 bg-[#121015] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-sm sm:text-base font-bold tracking-tight text-amber-400 truncate">
              The Scary Elevator
            </span>
            <span className="text-xs font-mono tabular-nums text-stone-400 hidden sm:inline">
              Floor B{simRef.current.floor}/{ELEVATOR_MAX_FLOORS} · Score {simRef.current.score}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
              className="p-1.5 rounded-lg border border-stone-700 bg-stone-900 text-stone-200 hover:bg-stone-800 cursor-pointer"
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Exit Scary Elevator"
              className="px-2.5 py-1 rounded-lg border border-stone-700 bg-stone-900 text-stone-200 hover:bg-stone-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <X size={14} />
              <span>Minimize</span>
            </button>
          </div>
        </div>

        {/* Squad & Vitals Strip */}
        <div className="px-4 py-2 border-b border-stone-800/80 bg-[#100e13] grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono tabular-nums shrink-0">
          <div className="flex items-center gap-1.5">
            <Heart size={13} className="text-rose-500 shrink-0" />
            <span>HP: {hp}/100</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Flashlight size={13} className="text-amber-400 shrink-0" />
            <span>Light: {battery}%</span>
          </div>
          <div className="flex items-center gap-1.5">
            <DoorClosed size={13} className="text-sky-400 shrink-0" />
            <span>Door Seal: {doorPower}%</span>
          </div>
          <div className="flex items-center gap-1.5">
            <ShieldAlert
              size={13}
              className={
                dangerLevel >= 65 ? 'text-rose-500 shrink-0' : 'text-stone-400 shrink-0'
              }
            />
            <span className={dangerLevel >= 65 ? 'text-rose-400 font-bold' : ''}>
              Threat: {dangerLevel}%{loopPhase === 'ENCOUNTER' ? ` · ${floorTimer}s` : ''}
            </span>
          </div>
        </div>

        {/* Main 2D Canvas Stage */}
        <div className="relative bg-black flex-1 min-h-[280px] flex items-center justify-center overflow-hidden">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerMove={(e) => updatePointerPos(e.clientX, e.clientY)}
            onPointerDown={(e) => handleCanvasInteract(e.clientX, e.clientY)}
            className="w-full h-auto max-h-[60vh] object-contain cursor-crosshair select-none touch-none"
          />

          {/* Squad mini indicator */}
          <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between pointer-events-none text-[11px] font-mono tabular-nums text-stone-300">
            <span className="bg-black/65 px-2 py-0.5 rounded border border-stone-800">
              @{game.player1}: {elevState.p1.alive ? `${mySlot === 1 ? hp : elevState.p1.hp} HP` : 'DOWN'}
            </span>
            <span className="bg-black/65 px-2 py-0.5 rounded border border-stone-800">
              @{game.player2}: {elevState.p2.alive ? `${mySlot === 2 ? hp : elevState.p2.hp} HP` : 'DOWN'}
            </span>
          </div>

          {/* TITLE MENU OVERLAY */}
          {loopPhase === 'TITLE_MENU' && (
            <div className="absolute inset-0 bg-black/80 backdrop-blur-[2px] flex flex-col items-center justify-center p-6 text-center">
              <div className="max-w-md space-y-4">
                <div className="space-y-1">
                  <div className="text-xs font-mono uppercase tracking-widest text-amber-400">
                    10 Haunted Floors · Co-Op Descent
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    The Scary Elevator
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
                    Survive all 10 basement levels with {partnerName}. Aim your flashlight
                    with the cursor, kill light ([F]) for sound-sensitive stalkers, seal
                    doors ([Space]) against sprinters, and reset tripped breakers.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm inline-flex items-center gap-2 cursor-pointer shadow-lg"
                  >
                    <Play size={15} />
                    <span>
                      {elevState.phase === 'playing' && elevState.floor > 1
                        ? `Continue Floor B${elevState.floor}`
                        : 'Start Descent'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ESCAPED / GAME OVER OVERLAY */}
          {(loopPhase === 'ESCAPED' || loopPhase === 'GAME_OVER') && (
            <div className="absolute inset-0 bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
              <div className="max-w-sm space-y-4">
                <div
                  className={`w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center ${
                    loopPhase === 'ESCAPED'
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                  }`}
                >
                  {loopPhase === 'ESCAPED' ? <Trophy size={26} /> : <ShieldAlert size={26} />}
                </div>
                <div className="space-y-1">
                  <h3 className="font-display text-2xl font-bold text-white">
                    {loopPhase === 'ESCAPED' ? 'You Escaped!' : 'Elevator Claimed You'}
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-300 font-mono tabular-nums">
                    Reached Floor B{simRef.current.floor}/{ELEVATOR_MAX_FLOORS} · Final Score{' '}
                    {simRef.current.score}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onRematch}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={14} />
                    <span>Play Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl border border-stone-700 bg-stone-900 hover:bg-stone-800 text-stone-200 text-xs font-semibold cursor-pointer"
                  >
                    Back to DM
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Interactive Footer Controls & Encounter Prompt */}
        <div className="px-4 py-3 border-t border-stone-800 bg-[#121015] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-amber-300 truncate">
              {loopPhase === 'ENCOUNTER'
                ? `${currentBlueprint.name} · ${currentBlueprint.entityName}`
                : 'Elevator Telemetry'}
              {currentBlueprint.encounter === 'blackout' &&
                loopPhase === 'ENCOUNTER' &&
                switchesLeft > 0 &&
                ` (${switchesLeft} breakers left)`}
              {currentBlueprint.encounter === 'supply' &&
                loopPhase === 'ENCOUNTER' &&
                crateClaimed &&
                ' (Looted!)'}
            </div>
            <div className="text-xs text-stone-300 truncate mt-0.5">{statusBanner}</div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleToggleFlashlight}
              disabled={loopPhase !== 'ENCOUNTER' && loopPhase !== 'TRANSIT'}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                flashlightOn
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  : 'bg-stone-900 border-stone-700 text-stone-300'
              }`}
            >
              <Flashlight size={14} />
              <span>{flashlightOn ? 'Light ON [F]' : 'Light OFF [F]'}</span>
            </button>

            <button
              type="button"
              onPointerDown={() => {
                if (simRef.current.phase !== 'ENCOUNTER') return;
                simRef.current.holdingDoors = true;
                setHoldingDoors(true);
              }}
              onPointerUp={() => {
                simRef.current.holdingDoors = false;
                setHoldingDoors(false);
              }}
              onPointerLeave={() => {
                simRef.current.holdingDoors = false;
                setHoldingDoors(false);
              }}
              disabled={loopPhase !== 'ENCOUNTER' || doorPower <= 1}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer select-none disabled:opacity-40 ${
                holdingDoors
                  ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                  : 'bg-stone-900 border-stone-700 text-stone-200'
              }`}
            >
              <DoorClosed size={14} />
              <span>Hold Doors [Space]</span>
            </button>

            <button
              type="button"
              onClick={handleUseMedkit}
              disabled={
                (loopPhase !== 'ENCOUNTER' && loopPhase !== 'TRANSIT') ||
                hp >= 100 ||
                battery < 22
              }
              title="Convert 22% battery into +25 HP"
              className="px-3 py-2 rounded-xl border border-stone-700 bg-stone-900 hover:bg-stone-800 text-stone-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <BatteryCharging size={14} className="text-emerald-400" />
              <span>Heal (+25 HP)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
