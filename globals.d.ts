// Classic-script bindings declared in JavaScript are inferred across the
// project. These declarations describe the Window and optional station APIs.
interface FieldMotion {
  x: number;
  z: number;
}

interface FieldKeyboardInput {
  held: Map<string, string>;
  stickX: number;
  stickZ: number;
  padX: number;
  padZ: number;
  padActive: boolean;
  padConnected: boolean;
  edge(event: Pick<KeyboardEvent, 'code' | 'key' | 'repeat'>, down: boolean): string | null;
  movement(keys: ReadonlySet<string>): FieldMotion;
  controllerMotion(direction: FieldMotion): FieldMotion | null;
  travel(x: number, z: number, dt: number, sideRate?: number): FieldMotion;
  resetStick(): void;
  clear(): void;
}

interface FieldVoicePlacement {
  pan?: number;
  brightness?: number;
  send?: number;
  reflectionPan?: number;
  reflectionDelay?: number;
  reflectionBrightness?: number;
}

interface FieldAudioMix {
  music: GainNode;
  effects: GainNode;
  ready: Promise<boolean>;
  setTrims(music: number, effects: number): void;
  setMusicProfile(profile: string): void;
  setStereoReply(music: number, effects: number): void;
  readPeaks(): { music: [number, number]; effects: [number, number] };
}

interface FieldMixerPanel {
  readonly open: boolean;
  toggle(): void;
}

type FieldTagSpan = (y: number, x: number, count: number, ink: number, mask: number, op?: number) => number;
type FieldShadeSpan = (y: number, x: number, count: number, mask: number) => number;
type FieldReliefUpload = (x: number, z: number, pitch: number, fill: (bytes: Uint8Array) => void) => void;

interface FieldPictureState {
  surfacePass: (span: FieldTagSpan, shade: FieldShadeSpan) => number;
  phase: string;
  overlay: string;
  widePicture: boolean;
  lakeHorizon: THREE.Mesh | null;
  revision: string;
  wash: number;
  elapsed: number;
  actor: THREE.Object3D;
  relief: number;
  farLandmarks: ReturnType<typeof updateFarLandmarks>;
  surveyLoupe: boolean;
  fieldSky: unknown;
  groundMist: ReturnType<typeof fieldGroundMist>;
  frameWidth: number;
  frameHeight: number;
}

interface FieldSurface {
  domElement: HTMLCanvasElement;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  shadeEntry(index: number, rgb555: number): void;
  picture(scene: THREE.Scene, camera: THREE.Camera, engine: typeof THREE, ink: HTMLCanvasElement, state: FieldPictureState): void;
}

interface Window {
  FieldKeyboard: new () => FieldKeyboardInput;
  TaleRecorder: typeof import('./game/tales.js').TaleRecorder;
  installTalePanel(recorder: InstanceType<Window['TaleRecorder']>, getDirector: () => typeof conductor): void;
  fieldAudioMixer?(context: AudioContext, master: AudioNode, profile: string): FieldAudioMix;
  fieldAudioPanel?: new (doc: Document, mixer: FieldAudioMix, options: {
    key: string;
    profile: string;
    profileLabel: string;
    stereoReply?: (enabled: boolean) => void;
  }) => FieldMixerPanel;
  fieldCartridgeId?: string;
  fieldDecodePcm?(bytes: Uint8Array, format: string): Float32Array;
  fieldKernels?: {
    accelerate(old: number, goal: number, dt: number): number;
    random(seed: number): number;
  };
  fieldLineScroll?(table: Int32Array | Int16Array | null): void;
  fieldMachineReset?(): void;
  fieldMixBus?(context: AudioContext, master: AudioNode, profile: string): AudioNode;
  fieldRoomBus?(context: AudioContext, master: AudioNode, ...settings: [] | [left: number, right: number, feedback: number, wet: number]): GainNode;
  fieldRoomProfile?(profile: string): void;
  fieldSpatialVoice?(context: AudioContext, source: AudioNode, bus: AudioNode, reflectionBus?: AudioNode): {
    set(placement: FieldVoicePlacement, immediate?: boolean): void;
    disconnect(): void;
    finish(): void;
  };
  fieldSurface?: FieldSurface;
  fieldSurveyMap?: FieldReliefUpload;
  fieldSurveyMap555?: FieldReliefUpload;
  fieldTaleDebug?: boolean;
  fieldTaleMode?: string;
  makeFieldTaleGuest?: () => {
    mount(bytes: Uint8Array): void;
    observe(signal: number[], complete: (result: {
      changed: boolean;
      culled: number;
      uses: number;
    }) => void): void;
    express(index: number): void;
    snapshot(): Uint8Array;
    model: { votes: { repeat: number; look: number; return: number }; total: number; linked: number };
  };
  fieldToggleAudioPanel?(): void;
}

interface FieldHIDDevice {
  readonly opened: boolean;
  open(): Promise<void>;
  addEventListener(type: 'inputreport', listener: (event: {reportId: number, data: DataView}) => void): void;
  removeEventListener(type: 'inputreport', listener: (event: {reportId: number, data: DataView}) => void): void;
}

interface Navigator {
  hid?: {
    requestDevice(options: {filters: {vendorId: number, productId: number}[]}): Promise<FieldHIDDevice[]>;
  };
}

// The optional service ROM defines this before the game scripts load.
declare const serviceCartridge: {
  bounds: Record<string, [number, number, number]>;
  play(): boolean;
  tick(dt: number): void;
  hint(): string;
  hit(): void;
  title(): void;
  cameraView(): boolean;
  moan(): number;
} | undefined;
