/**
 * ORBIT IMPOSTERVERSE — Modular Map Architecture Types
 * Engine-agnostic, JSON-serializable map schema designed for both
 * client rendering and authoritative multiplayer server collision.
 */

export interface MapVector2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type RoomFloorStyle =
  | 'cafeteria'
  | 'upper_engine'
  | 'lower_engine'
  | 'reactor'
  | 'lab'
  | 'weapons'
  | 'o2'
  | 'navigation'
  | 'comms'
  | 'storage'
  | 'electrical'
  | 'medbay'
  | 'security'
  | 'admin'
  | 'observation'
  | 'hydroponics'
  | 'airlock'
  | 'shields'
  | 'corridor';

export interface RoomChamfers {
  tl?: number;
  tr?: number;
  bl?: number;
  br?: number;
}

export interface RoomDef {
  id: string;
  name: string;
  shortLabel: string;
  bounds: Rect;
  chamfers?: RoomChamfers;
  floorStyle: RoomFloorStyle;
  accentColor: string;
  ambientColor: string;
  description: string;
}

export interface CorridorDef {
  id: string;
  label: string;
  bounds: Rect;
  orientation: 'horizontal' | 'vertical' | 'hub';
}

export interface WallRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hasFrontFace: boolean;
  isExterior: boolean;
}

export interface DoorDef {
  id: string;
  label: string;
  orientation: 'horizontal' | 'vertical';
  bounds: Rect;
  roomA: string;
  roomB: string;
  defaultOpen: boolean;
}

export type TaskKind =
  | 'emergency_beacon'
  | 'galley_brew'
  | 'plasma_stabilize'
  | 'cryo_sequence'
  | 'orbital_plot'
  | 'dish_calibrate'
  | 'cargo_manifest'
  | 'breaker_grid'
  | 'bio_scan'
  | 'security_sweep'
  | 'telescope_align'
  | 'oxygen_purge'
  | 'thruster_tune'
  | 'shield_capacitor';

export interface TaskDef {
  id: string;
  title: string;
  roomId: string;
  kind: TaskKind;
  position: MapVector2;
  radius: number;
  shortInstruction: string;
}

export interface SpawnPoint {
  id: string;
  label: string;
  roomId: string;
  position: MapVector2;
  roleHint: 'lobby' | 'crew' | 'tactical';
}

export type PropType =
  | 'briefing_table'
  | 'cafeteria_table'
  | 'galley_counter'
  | 'vending_machine'
  | 'trash_bins'
  | 'engine_thruster'
  | 'engine_manifold'
  | 'weapons_turret'
  | 'admin_holo_table'
  | 'shields_console_ring'
  | 'o2_tanks'
  | 'o2_greenery'
  | 'cargo_drums'
  | 'hazard_strip'
  | 'swivel_chair'
  | 'radiation_decal'
  | 'reactor_core'
  | 'reactor_console'
  | 'coolant_pipe'
  | 'cryo_pod'
  | 'lab_bench'
  | 'centrifuge'
  | 'microscope_station'
  | 'sample_rack'
  | 'helm_console'
  | 'holo_chart'
  | 'viewport_window'
  | 'window_porthole'
  | 'server_rack'
  | 'comms_console'
  | 'radio_console'
  | 'antenna_array'
  | 'cargo_crate'
  | 'cargo_pallet'
  | 'storage_shelf'
  | 'industrial_forklift'
  | 'electrical_coil'
  | 'breaker_panel'
  | 'med_scanner'
  | 'med_bed'
  | 'med_monitor'
  | 'med_cabinet'
  | 'security_desk'
  | 'security_lockers'
  | 'security_camera'
  | 'telescope_rig'
  | 'lounge_bench'
  | 'hydro_bed'
  | 'o2_scrubber'
  | 'potted_plant'
  | 'airlock_hatch'
  | 'suit_locker'
  | 'shield_emitter'
  | 'capacitor_pylon'
  | 'floor_vent'
  | 'pipe_run'
  | 'cable_conduit'
  | 'wall_light'
  | 'ceiling_light'
  | 'warning_sign'
  | 'directional_sign'
  | 'room_plaque'
  | 'access_panel'
  | 'emergency_panel';

export type InteractiveAssetType =
  | 'emergency_meeting'
  | 'security_cams'
  | 'repair_console'
  | 'lab_analyzer';

export type CardinalDirection = 'north' | 'south' | 'east' | 'west';

export interface PropDef {
  id: string;
  roomId: string;
  type: PropType;
  bounds: Rect;
  solid: boolean;
  label?: string;
  accent?: string;
  direction?: CardinalDirection;
  variant?: number;
  interactiveType?: InteractiveAssetType;
}

export interface LightSource {
  id: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  intensity: number;
  pulseSpeed?: number;
}

export type SabotageType = 'none' | 'reactor' | 'electrical' | 'comms' | 'oxygen' | 'navigation';

export interface OrbitMapBlueprint {
  version: string;
  mapId: string;
  title: string;
  tileSize: number;
  width: number;
  height: number;
  rooms: RoomDef[];
  corridors: CorridorDef[];
  walls: WallRect[];
  props: PropDef[];
  doors: DoorDef[];
  tasks: TaskDef[];
  spawns: SpawnPoint[];
  lights: LightSource[];
}

export interface DoorRuntimeState {
  isOpen: boolean;
  openProgress: number; // 0 = closed, 1 = open
}

export interface OrbiterColor {
  id: string;
  name: string;
  body: string;
  shadow: string;
  visor: string;
}
