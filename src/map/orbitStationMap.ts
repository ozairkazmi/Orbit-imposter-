import {
  CorridorDef,
  DoorDef,
  LightSource,
  OrbiterColor,
  OrbitMapBlueprint,
  PropDef,
  Rect,
  RoomDef,
  SpawnPoint,
  TaskDef,
  WallRect,
} from './types';

export const TILE_SIZE = 40;
export const MAP_WIDTH = 4000;
export const MAP_HEIGHT = 2280;

export const ORBITER_COLORS: OrbiterColor[] = [
  { id: 'crimson', name: 'Crimson', body: '#e11d48', shadow: '#9f1239', visor: '#bae6fd' },
  { id: 'cobalt', name: 'Cobalt', body: '#2563eb', shadow: '#1e40af', visor: '#e0f2fe' },
  { id: 'amber', name: 'Amber', body: '#d97706', shadow: '#92400e', visor: '#fef3c7' },
  { id: 'emerald', name: 'Emerald', body: '#059669', shadow: '#065f46', visor: '#d1fae5' },
  { id: 'violet', name: 'Violet', body: '#7c3aed', shadow: '#5b21b6', visor: '#ede9fe' },
  { id: 'titanium', name: 'Titanium', body: '#64748b', shadow: '#334155', visor: '#e2e8f0' },
  { id: 'cyan', name: 'Cyan', body: '#0891b2', shadow: '#155e75', visor: '#cffafe' },
  { id: 'coral', name: 'Coral', body: '#ea580c', shadow: '#9a3412', visor: '#ffedd5' },
  { id: 'rose', name: 'Rose', body: '#db2777', shadow: '#9d174d', visor: '#fce7f3' },
  { id: 'lime', name: 'Lime', body: '#65a30d', shadow: '#3f6212', visor: '#ecfccb' },
];

export const ROOMS: RoomDef[] = [
  {
    id: 'cafeteria',
    name: 'Cafeteria',
    shortLabel: 'Cafeteria',
    bounds: { x: 1400, y: 120, w: 1040, h: 920 },
    chamfers: { tl: 120, tr: 120, bl: 120, br: 120 },
    floorStyle: 'cafeteria',
    accentColor: '#38bdf8',
    ambientColor: 'rgba(253, 230, 138, 0.08)',
    description: 'Central dining hall with galley, vending unit, and the Emergency Meeting table.',
  },
  {
    id: 'upper_engine',
    name: 'Upper Engine',
    shortLabel: 'Upper Engine',
    bounds: { x: 360, y: 200, w: 440, h: 400 },
    chamfers: { tl: 80 },
    floorStyle: 'upper_engine',
    accentColor: '#f97316',
    ambientColor: 'rgba(249, 115, 22, 0.12)',
    description: 'Port dorsal ion propulsion core and high-output plasma manifolds.',
  },
  {
    id: 'reactor',
    name: 'Reactor',
    shortLabel: 'Reactor',
    bounds: { x: 80, y: 680, w: 480, h: 760 },
    chamfers: { tl: 120, bl: 120 },
    floorStyle: 'reactor',
    accentColor: '#818cf8',
    ambientColor: 'rgba(96, 165, 250, 0.16)',
    description: 'Primary fusion core column and port-bow radiation containment chamber.',
  },
  {
    id: 'lower_engine',
    name: 'Lower Engine',
    shortLabel: 'Lower Engine',
    bounds: { x: 360, y: 1520, w: 440, h: 400 },
    chamfers: { bl: 80 },
    floorStyle: 'lower_engine',
    accentColor: '#f97316',
    ambientColor: 'rgba(249, 115, 22, 0.12)',
    description: 'Port ventral ion propulsion unit and auxiliary coolant ducts.',
  },
  {
    id: 'medbay',
    name: 'MedBay',
    shortLabel: 'MedBay',
    bounds: { x: 1000, y: 520, w: 400, h: 360 },
    floorStyle: 'medbay',
    accentColor: '#38bdf8',
    ambientColor: 'rgba(186, 230, 253, 0.10)',
    description: 'Orbital medical recovery ward and bio-diagnostic scanner bay.',
  },
  {
    id: 'security',
    name: 'Security',
    shortLabel: 'Security',
    bounds: { x: 880, y: 920, w: 320, h: 360 },
    floorStyle: 'security',
    accentColor: '#4ade80',
    ambientColor: 'rgba(74, 222, 128, 0.08)',
    description: 'Station-wide camera surveillance bank and tactical locker bay.',
  },
  {
    id: 'electrical',
    name: 'Electrical',
    shortLabel: 'Electrical',
    bounds: { x: 1040, y: 1320, w: 520, h: 320 },
    floorStyle: 'electrical',
    accentColor: '#eab308',
    ambientColor: 'rgba(234, 179, 8, 0.11)',
    description: 'High-voltage fuse racks, main breaker panels, and power conduits.',
  },
  {
    id: 'storage',
    name: 'Storage',
    shortLabel: 'Storage',
    bounds: { x: 1720, y: 1360, w: 480, h: 600 },
    floorStyle: 'storage',
    accentColor: '#d97706',
    ambientColor: 'rgba(217, 119, 6, 0.08)',
    description: 'Central cargo freight hold, fuel drums, and logistics pallets.',
  },
  {
    id: 'admin',
    name: 'Admin',
    shortLabel: 'Admin',
    bounds: { x: 2280, y: 1280, w: 440, h: 320 },
    floorStyle: 'admin',
    accentColor: '#34d399',
    ambientColor: 'rgba(52, 211, 153, 0.10)',
    description: 'Ship command telemetry table, card authorization, and admin archive.',
  },
  {
    id: 'comms',
    name: 'Communications',
    shortLabel: 'Comms',
    bounds: { x: 2360, y: 1920, w: 360, h: 280 },
    chamfers: { bl: 40, br: 40 },
    floorStyle: 'comms',
    accentColor: '#60a5fa',
    ambientColor: 'rgba(96, 165, 250, 0.10)',
    description: 'Subspace radio monitor array and long-range antenna relay.',
  },
  {
    id: 'shields',
    name: 'Shields',
    shortLabel: 'Shields',
    bounds: { x: 2880, y: 1440, w: 480, h: 480 },
    chamfers: { bl: 80, br: 80 },
    floorStyle: 'shields',
    accentColor: '#38bdf8',
    ambientColor: 'rgba(56, 189, 248, 0.12)',
    description: 'Deflector shield emitter core and perimeter capacitor consoles.',
  },
  {
    id: 'weapons',
    name: 'Weapons',
    shortLabel: 'Weapons',
    bounds: { x: 2760, y: 120, w: 400, h: 480 },
    chamfers: { tr: 80 },
    floorStyle: 'weapons',
    accentColor: '#f87171',
    ambientColor: 'rgba(248, 113, 113, 0.11)',
    description: 'Automated orbital laser battery and asteroid targeting console.',
  },
  {
    id: 'o2',
    name: 'O2',
    shortLabel: 'O2',
    bounds: { x: 2520, y: 680, w: 360, h: 320 },
    floorStyle: 'o2',
    accentColor: '#22d3ee',
    ambientColor: 'rgba(34, 211, 238, 0.10)',
    description: 'Twin atmospheric oxygen reserves, scrubbers, and filtration greenery.',
  },
  {
    id: 'navigation',
    name: 'Navigation',
    shortLabel: 'Navigation',
    bounds: { x: 3400, y: 720, w: 480, h: 640 },
    chamfers: { tr: 120, br: 120 },
    floorStyle: 'navigation',
    accentColor: '#22d3ee',
    ambientColor: 'rgba(34, 211, 238, 0.13)',
    description: 'Forward flight cockpit, orbital helm, and star-chart navigation controls.',
  },
];

export const CORRIDORS: CorridorDef[] = [
  // Upper-Left Wing
  { id: 'c_ueng_cafe', label: 'Upper West Hall', bounds: { x: 800, y: 280, w: 600, h: 160 }, orientation: 'horizontal' },
  { id: 'c_medbay_entry', label: 'MedBay Hall', bounds: { x: 1120, y: 440, w: 120, h: 80 }, orientation: 'vertical' },
  { id: 'c_west_spine', label: 'Port Spine', bounds: { x: 640, y: 600, w: 160, h: 920 }, orientation: 'vertical' },
  { id: 'c_reactor_spine', label: 'Reactor Access', bounds: { x: 560, y: 980, w: 80, h: 160 }, orientation: 'horizontal' },
  { id: 'c_sec_spine', label: 'Security Access', bounds: { x: 800, y: 1000, w: 80, h: 160 }, orientation: 'horizontal' },

  // Lower-Left & Central South
  { id: 'c_leng_storage', label: 'Lower West Hall', bounds: { x: 800, y: 1720, w: 920, h: 160 }, orientation: 'horizontal' },
  { id: 'c_elec_entry', label: 'Electrical Access', bounds: { x: 1400, y: 1640, w: 120, h: 80 }, orientation: 'vertical' },
  { id: 'c_cafe_storage', label: 'Central South Spine', bounds: { x: 1840, y: 1040, w: 160, h: 320 }, orientation: 'vertical' },
  { id: 'c_cafe_sw_drop', label: 'Cafeteria SW Drop', bounds: { x: 1560, y: 1040, w: 120, h: 120 }, orientation: 'vertical' },
  { id: 'c_cafe_sw_hall', label: 'Mid-West Crossway', bounds: { x: 1240, y: 1160, w: 600, h: 120 }, orientation: 'horizontal' },

  // Right & Lower-Right
  { id: 'c_cafe_se_drop', label: 'Cafeteria SE Drop', bounds: { x: 2200, y: 1040, w: 120, h: 40 }, orientation: 'vertical' },
  { id: 'c_admin_east_hall', label: 'Mid-East Crossway', bounds: { x: 2200, y: 1080, w: 760, h: 120 }, orientation: 'horizontal' },
  { id: 'c_admin_entry', label: 'Admin Access', bounds: { x: 2320, y: 1200, w: 120, h: 80 }, orientation: 'vertical' },
  { id: 'c_storage_shields', label: 'Lower East Hall', bounds: { x: 2200, y: 1680, w: 680, h: 160 }, orientation: 'horizontal' },
  { id: 'c_comms_entry', label: 'Comms Access', bounds: { x: 2480, y: 1840, w: 120, h: 80 }, orientation: 'vertical' },

  // Upper-Right & Starboard Spine
  { id: 'c_cafe_weapons', label: 'Upper East Hall', bounds: { x: 2440, y: 280, w: 320, h: 160 }, orientation: 'horizontal' },
  { id: 'c_east_spine', label: 'Starboard Spine', bounds: { x: 2960, y: 600, w: 160, h: 840 }, orientation: 'vertical' },
  { id: 'c_o2_entry', label: 'O2 Access', bounds: { x: 2880, y: 800, w: 80, h: 160 }, orientation: 'horizontal' },
  { id: 'c_east_nav', label: 'Navigation Corridor', bounds: { x: 3120, y: 960, w: 280, h: 160 }, orientation: 'horizontal' },
];

export const DOORS: DoorDef[] = [
  {
    id: 'door_cafe_west',
    label: 'Cafeteria West Bulkhead',
    orientation: 'vertical',
    bounds: { x: 1360, y: 280, w: 40, h: 160 },
    roomA: 'cafeteria',
    roomB: 'upper_engine',
    defaultOpen: true,
  },
  {
    id: 'door_cafe_east',
    label: 'Cafeteria East Bulkhead',
    orientation: 'vertical',
    bounds: { x: 2440, y: 280, w: 40, h: 160 },
    roomA: 'cafeteria',
    roomB: 'weapons',
    defaultOpen: true,
  },
  {
    id: 'door_cafe_sw',
    label: 'Cafeteria SW Bulkhead',
    orientation: 'horizontal',
    bounds: { x: 1560, y: 1040, w: 120, h: 40 },
    roomA: 'cafeteria',
    roomB: 'storage',
    defaultOpen: true,
  },
  {
    id: 'door_cafe_south',
    label: 'Cafeteria South Bulkhead',
    orientation: 'horizontal',
    bounds: { x: 1840, y: 1040, w: 160, h: 40 },
    roomA: 'cafeteria',
    roomB: 'storage',
    defaultOpen: true,
  },
  {
    id: 'door_cafe_se',
    label: 'Cafeteria SE Bulkhead',
    orientation: 'horizontal',
    bounds: { x: 2200, y: 1040, w: 120, h: 40 },
    roomA: 'cafeteria',
    roomB: 'admin',
    defaultOpen: true,
  },
  {
    id: 'door_medbay_north',
    label: 'MedBay Quarantine Door',
    orientation: 'horizontal',
    bounds: { x: 1120, y: 480, w: 120, h: 40 },
    roomA: 'upper_engine',
    roomB: 'medbay',
    defaultOpen: true,
  },
  {
    id: 'door_ueng_south',
    label: 'Upper Engine Bulkhead',
    orientation: 'horizontal',
    bounds: { x: 640, y: 600, w: 160, h: 40 },
    roomA: 'upper_engine',
    roomB: 'reactor',
    defaultOpen: true,
  },
  {
    id: 'door_leng_north',
    label: 'Lower Engine Bulkhead',
    orientation: 'horizontal',
    bounds: { x: 640, y: 1480, w: 160, h: 40 },
    roomA: 'reactor',
    roomB: 'lower_engine',
    defaultOpen: true,
  },
  {
    id: 'door_security_west',
    label: 'Security Blast Door',
    orientation: 'vertical',
    bounds: { x: 840, y: 1000, w: 40, h: 160 },
    roomA: 'reactor',
    roomB: 'security',
    defaultOpen: true,
  },
  {
    id: 'door_electrical_south',
    label: 'Electrical Isolation Door',
    orientation: 'horizontal',
    bounds: { x: 1400, y: 1640, w: 120, h: 40 },
    roomA: 'electrical',
    roomB: 'storage',
    defaultOpen: true,
  },
  {
    id: 'door_storage_west',
    label: 'Storage West Gate',
    orientation: 'vertical',
    bounds: { x: 1680, y: 1720, w: 40, h: 160 },
    roomA: 'lower_engine',
    roomB: 'storage',
    defaultOpen: true,
  },
  {
    id: 'door_storage_east',
    label: 'Storage East Gate',
    orientation: 'vertical',
    bounds: { x: 2200, y: 1680, w: 40, h: 160 },
    roomA: 'storage',
    roomB: 'shields',
    defaultOpen: true,
  },
  {
    id: 'door_shields_west',
    label: 'Shields West Gate',
    orientation: 'vertical',
    bounds: { x: 2840, y: 1680, w: 40, h: 160 },
    roomA: 'comms',
    roomB: 'shields',
    defaultOpen: true,
  },
];

export const PROPS: PropDef[] = [
  // =========================================================================
  // CAFETERIA
  // =========================================================================
  {
    id: 'p_cafe_briefing',
    roomId: 'cafeteria',
    type: 'briefing_table',
    bounds: { x: 1800, y: 670, w: 300, h: 180 },
    solid: true,
    label: 'Emergency Meeting Table',
    interactiveType: 'emergency_meeting',
  },
  { id: 'p_cafe_tbl_nw', roomId: 'cafeteria', type: 'cafeteria_table', bounds: { x: 1590, y: 315, w: 205, h: 205 }, solid: true, variant: 1 },
  { id: 'p_cafe_tbl_ne', roomId: 'cafeteria', type: 'cafeteria_table', bounds: { x: 2045, y: 315, w: 205, h: 205 }, solid: true, variant: 2 },
  { id: 'p_cafe_galley', roomId: 'cafeteria', type: 'galley_counter', bounds: { x: 1680, y: 128, w: 480, h: 56 }, solid: true, label: 'Cafeteria Galley' },
  { id: 'p_cafe_trash', roomId: 'cafeteria', type: 'trash_bins', bounds: { x: 1435, y: 245, w: 86, h: 52 }, solid: true },
  { id: 'p_cafe_vending', roomId: 'cafeteria', type: 'vending_machine', bounds: { x: 2350, y: 245, w: 68, h: 86 }, solid: true },
  { id: 'p_cafe_vent', roomId: 'cafeteria', type: 'floor_vent', bounds: { x: 2350, y: 540, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // UPPER ENGINE
  // =========================================================================
  { id: 'p_ueng_thruster', roomId: 'upper_engine', type: 'engine_thruster', bounds: { x: 385, y: 345, w: 240, h: 145 }, solid: true, label: 'Upper Engine Core' },
  { id: 'p_ueng_manifold', roomId: 'upper_engine', type: 'engine_manifold', bounds: { x: 625, y: 390, w: 66, h: 85 }, solid: true },
  { id: 'p_ueng_console', roomId: 'upper_engine', type: 'reactor_console', bounds: { x: 520, y: 208, w: 120, h: 44 }, solid: true },
  { id: 'p_ueng_vent', roomId: 'upper_engine', type: 'floor_vent', bounds: { x: 410, y: 240, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // REACTOR
  // =========================================================================
  { id: 'p_react_core', roomId: 'reactor', type: 'reactor_core', bounds: { x: 200, y: 970, w: 160, h: 160 }, solid: true, label: 'Plasma Core' },
  { id: 'p_react_console', roomId: 'reactor', type: 'reactor_console', bounds: { x: 240, y: 700, w: 130, h: 52 }, solid: true },
  {
    id: 'p_react_repair',
    roomId: 'reactor',
    type: 'emergency_panel',
    bounds: { x: 105, y: 980, w: 50, h: 130 },
    solid: true,
    label: 'Core Stabilizer',
    interactiveType: 'repair_console',
    accent: '#3b82f6',
  },
  { id: 'p_react_rad_n', roomId: 'reactor', type: 'radiation_decal', bounds: { x: 390, y: 900, w: 56, h: 56 }, solid: false },
  { id: 'p_react_rad_s', roomId: 'reactor', type: 'radiation_decal', bounds: { x: 340, y: 1240, w: 56, h: 56 }, solid: false },
  { id: 'p_react_vent', roomId: 'reactor', type: 'floor_vent', bounds: { x: 270, y: 785, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // LOWER ENGINE
  // =========================================================================
  { id: 'p_leng_thruster', roomId: 'lower_engine', type: 'engine_thruster', bounds: { x: 385, y: 1630, w: 240, h: 145 }, solid: true, label: 'Lower Engine Core' },
  { id: 'p_leng_manifold', roomId: 'lower_engine', type: 'engine_manifold', bounds: { x: 625, y: 1675, w: 66, h: 85 }, solid: true },
  { id: 'p_leng_vent', roomId: 'lower_engine', type: 'floor_vent', bounds: { x: 410, y: 1830, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // MEDBAY
  // =========================================================================
  { id: 'p_med_bed_l', roomId: 'medbay', type: 'med_bed', bounds: { x: 1018, y: 590, w: 66, h: 118 }, solid: true },
  { id: 'p_med_bed_c', roomId: 'medbay', type: 'med_bed', bounds: { x: 1240, y: 570, w: 135, h: 72 }, solid: true, variant: 2 },
  { id: 'p_med_bed_r', roomId: 'medbay', type: 'med_bed', bounds: { x: 1245, y: 775, w: 130, h: 72 }, solid: true, variant: 2 },
  { id: 'p_med_mon_1', roomId: 'medbay', type: 'med_monitor', bounds: { x: 1028, y: 530, w: 46, h: 42 }, solid: true },
  {
    id: 'p_med_scanner',
    roomId: 'medbay',
    type: 'med_scanner',
    bounds: { x: 1020, y: 750, w: 64, h: 64 },
    solid: false,
    label: 'Bio-Med Analyzer',
    interactiveType: 'lab_analyzer',
  },
  { id: 'p_med_vent', roomId: 'medbay', type: 'floor_vent', bounds: { x: 1050, y: 810, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // SECURITY
  // =========================================================================
  {
    id: 'p_sec_monitors',
    roomId: 'security',
    type: 'security_desk',
    bounds: { x: 920, y: 932, w: 175, h: 58 },
    solid: true,
    label: 'Security Cameras',
    interactiveType: 'security_cams',
  },
  { id: 'p_sec_chair', roomId: 'security', type: 'swivel_chair', bounds: { x: 985, y: 1045, w: 42, h: 42 }, solid: false, accent: '#334155' },
  { id: 'p_sec_lockers', roomId: 'security', type: 'security_lockers', bounds: { x: 1132, y: 940, w: 54, h: 115 }, solid: true },
  { id: 'p_sec_vent', roomId: 'security', type: 'floor_vent', bounds: { x: 900, y: 1200, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // ELECTRICAL
  // =========================================================================
  {
    id: 'p_elec_breaker',
    roomId: 'electrical',
    type: 'breaker_panel',
    bounds: { x: 1135, y: 1330, w: 285, h: 58 },
    solid: true,
    label: 'Grid Override',
    interactiveType: 'repair_console',
    accent: '#eab308',
  },
  { id: 'p_elec_coil', roomId: 'electrical', type: 'electrical_coil', bounds: { x: 1055, y: 1355, w: 58, h: 72 }, solid: true },
  { id: 'p_elec_cable', roomId: 'electrical', type: 'cable_conduit', bounds: { x: 1230, y: 1390, w: 150, h: 160 }, solid: false, accent: '#facc15' },
  { id: 'p_elec_hazard', roomId: 'electrical', type: 'hazard_strip', bounds: { x: 1040, y: 1618, w: 520, h: 22 }, solid: false },
  { id: 'p_elec_vent', roomId: 'electrical', type: 'floor_vent', bounds: { x: 1470, y: 1560, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // STORAGE
  // =========================================================================
  { id: 'p_stor_bench_l', roomId: 'storage', type: 'storage_shelf', bounds: { x: 1775, y: 1370, w: 95, h: 52 }, solid: true },
  { id: 'p_stor_bench_r', roomId: 'storage', type: 'storage_shelf', bounds: { x: 2050, y: 1370, w: 110, h: 52 }, solid: true },
  { id: 'p_stor_drums_w', roomId: 'storage', type: 'cargo_drums', bounds: { x: 1738, y: 1530, w: 68, h: 110 }, solid: true },
  { id: 'p_stor_drums_sw', roomId: 'storage', type: 'cargo_drums', bounds: { x: 1740, y: 1870, w: 140, h: 80 }, solid: true },
  { id: 'p_stor_pallets', roomId: 'storage', type: 'cargo_pallet', bounds: { x: 2055, y: 1825, w: 125, h: 120 }, solid: true },

  // =========================================================================
  // ADMIN
  // =========================================================================
  { id: 'p_admin_table', roomId: 'admin', type: 'admin_holo_table', bounds: { x: 2440, y: 1375, w: 115, h: 145 }, solid: true, label: 'Admin Map Console' },
  { id: 'p_admin_chair_r', roomId: 'admin', type: 'swivel_chair', bounds: { x: 2565, y: 1420, w: 44, h: 44 }, solid: false, accent: '#dc2626' },
  { id: 'p_admin_chair_l', roomId: 'admin', type: 'swivel_chair', bounds: { x: 2385, y: 1445, w: 40, h: 40 }, solid: false, accent: '#92400e' },
  { id: 'p_admin_upload', roomId: 'admin', type: 'comms_console', bounds: { x: 2290, y: 1390, w: 68, h: 90 }, solid: true, label: 'Upload Console' },
  { id: 'p_admin_rack', roomId: 'admin', type: 'server_rack', bounds: { x: 2635, y: 1300, w: 72, h: 92 }, solid: true },
  { id: 'p_admin_vent', roomId: 'admin', type: 'floor_vent', bounds: { x: 2620, y: 1510, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // COMMUNICATIONS
  // =========================================================================
  {
    id: 'p_comms_desk',
    roomId: 'comms',
    type: 'comms_console',
    bounds: { x: 2465, y: 2050, w: 150, h: 100 },
    solid: true,
    label: 'Comms Relay',
    interactiveType: 'repair_console',
  },
  { id: 'p_comms_rack', roomId: 'comms', type: 'server_rack', bounds: { x: 2378, y: 2040, w: 66, h: 95 }, solid: true },
  { id: 'p_comms_radio', roomId: 'comms', type: 'radio_console', bounds: { x: 2638, y: 2040, w: 66, h: 95 }, solid: true },

  // =========================================================================
  // SHIELDS
  // =========================================================================
  { id: 'p_shields_ring', roomId: 'shields', type: 'shields_console_ring', bounds: { x: 3255, y: 1480, w: 85, h: 320 }, solid: true, label: 'Deflector Consoles' },
  { id: 'p_shields_bot', roomId: 'shields', type: 'capacitor_pylon', bounds: { x: 3000, y: 1845, w: 250, h: 58 }, solid: true },
  { id: 'p_shields_vent', roomId: 'shields', type: 'floor_vent', bounds: { x: 2920, y: 1830, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // WEAPONS
  // =========================================================================
  { id: 'p_weapons_turret', roomId: 'weapons', type: 'weapons_turret', bounds: { x: 2890, y: 315, w: 140, h: 140 }, solid: true, label: 'Defense Laser' },
  { id: 'p_weapons_console', roomId: 'weapons', type: 'reactor_console', bounds: { x: 2985, y: 145, w: 92, h: 60 }, solid: true, accent: '#ea580c' },
  { id: 'p_weapons_seat', roomId: 'weapons', type: 'cargo_crate', bounds: { x: 2785, y: 150, w: 64, h: 64 }, solid: true, accent: '#dc2626' },
  { id: 'p_weapons_vent', roomId: 'weapons', type: 'floor_vent', bounds: { x: 3070, y: 170, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // O2
  // =========================================================================
  {
    id: 'p_hydro_o2_l',
    roomId: 'o2',
    type: 'o2_tanks',
    bounds: { x: 2725, y: 705, w: 125, h: 95 },
    solid: true,
    label: 'O2 Scrubber',
    interactiveType: 'repair_console',
  },
  { id: 'p_o2_filter', roomId: 'o2', type: 'o2_scrubber', bounds: { x: 2545, y: 705, w: 105, h: 68 }, solid: true },
  { id: 'p_o2_shrub', roomId: 'o2', type: 'o2_greenery', bounds: { x: 2545, y: 840, w: 64, h: 78 }, solid: true },
  { id: 'p_o2_divider', roomId: 'o2', type: 'cargo_crate', bounds: { x: 2675, y: 680, w: 28, h: 150 }, solid: true, accent: '#475569' },

  // =========================================================================
  // NAVIGATION
  // =========================================================================
  {
    id: 'p_nav_helm',
    roomId: 'navigation',
    type: 'helm_console',
    bounds: { x: 3765, y: 920, w: 90, h: 240 },
    solid: true,
    label: 'Navigation Helm',
    interactiveType: 'repair_console',
  },
  { id: 'p_nav_chair', roomId: 'navigation', type: 'swivel_chair', bounds: { x: 3675, y: 1045, w: 50, h: 50 }, solid: false, accent: '#2563eb' },
  { id: 'p_nav_console_n', roomId: 'navigation', type: 'holo_chart', bounds: { x: 3475, y: 740, w: 210, h: 58 }, solid: true },
  { id: 'p_nav_vent', roomId: 'navigation', type: 'floor_vent', bounds: { x: 3440, y: 790, w: 44, h: 44 }, solid: false },

  // =========================================================================
  // CORRIDOR CAMERAS & ACCESS PANELS
  // =========================================================================
  { id: 'p_cam_ueng', roomId: 'upper_engine', type: 'security_camera', bounds: { x: 810, y: 294, w: 28, h: 28 }, solid: false, direction: 'east' },
  { id: 'p_cam_cafe_sw', roomId: 'cafeteria', type: 'security_camera', bounds: { x: 1410, y: 920, w: 28, h: 28 }, solid: false, direction: 'south' },
  { id: 'p_cam_cafe_se', roomId: 'cafeteria', type: 'security_camera', bounds: { x: 2400, y: 920, w: 28, h: 28 }, solid: false, direction: 'south' },
  { id: 'p_cam_nav', roomId: 'navigation', type: 'security_camera', bounds: { x: 3130, y: 975, w: 28, h: 28 }, solid: false, direction: 'east' },

  ...DOORS.map((d) => ({
    id: `panel_${d.id}`,
    roomId: d.roomA,
    type: 'access_panel' as const,
    bounds:
      d.orientation === 'horizontal'
        ? { x: d.bounds.x - 16, y: d.bounds.y + 10, w: 12, h: 20 }
        : { x: d.bounds.x + 10, y: d.bounds.y - 16, w: 20, h: 12 },
    solid: false,
  })),
];

export const TASKS: TaskDef[] = [
  {
    id: 'task_cafe_galley',
    title: 'Galley Water Cycle',
    roomId: 'cafeteria',
    kind: 'galley_brew',
    position: { x: 1920, y: 225 },
    radius: 75,
    shortInstruction: 'Pressurize the cafeteria galley hydration lines.',
  },
  {
    id: 'task_cafe_trash',
    title: 'Empty Galley Chute',
    roomId: 'cafeteria',
    kind: 'cargo_manifest',
    position: { x: 1480, y: 325 },
    radius: 75,
    shortInstruction: 'Latch and flush the cafeteria recycling chute.',
  },
  {
    id: 'task_weapons_turret',
    title: 'Clear Asteroids',
    roomId: 'weapons',
    kind: 'telescope_align',
    position: { x: 2955, y: 515 },
    radius: 80,
    shortInstruction: 'Align the laser defense turret optics.',
  },
  {
    id: 'task_o2_filter',
    title: 'Clean O2 Filter',
    roomId: 'o2',
    kind: 'oxygen_purge',
    position: { x: 2610, y: 805 },
    radius: 75,
    shortInstruction: 'Flush accumulated particulates from the O2 filter bank.',
  },
  {
    id: 'task_nav_helm',
    title: 'Chart Course',
    roomId: 'navigation',
    kind: 'orbital_plot',
    position: { x: 3695, y: 985 },
    radius: 80,
    shortInstruction: 'Plot 4 orbital navigation waypoints on the forward helm.',
  },
  {
    id: 'task_shields_cap',
    title: 'Prime Shields',
    roomId: 'shields',
    kind: 'shield_capacitor',
    position: { x: 3140, y: 1790 },
    radius: 80,
    shortInstruction: 'Charge deflector capacitor panels to 100%.',
  },
  {
    id: 'task_comms_dish',
    title: 'Tune Signal Relay',
    roomId: 'comms',
    kind: 'dish_calibrate',
    position: { x: 2540, y: 1995 },
    radius: 75,
    shortInstruction: 'Synchronize subspace frequencies on the comms monitor.',
  },
  {
    id: 'task_admin_swipe',
    title: 'Upload Data',
    roomId: 'admin',
    kind: 'emergency_beacon',
    position: { x: 2385, y: 1345 },
    radius: 75,
    shortInstruction: 'Authorize crew telemetry at the Admin console.',
  },
  {
    id: 'task_storage_fuel',
    title: 'Fuel Engine Canisters',
    roomId: 'storage',
    kind: 'cargo_manifest',
    position: { x: 1855, y: 1585 },
    radius: 80,
    shortInstruction: 'Seal and log reserve deuterium fuel drums.',
  },
  {
    id: 'task_elec_wiring',
    title: 'Fix Wiring',
    roomId: 'electrical',
    kind: 'breaker_grid',
    position: { x: 1275, y: 1475 },
    radius: 80,
    shortInstruction: 'Reset all 4 high-voltage breaker relays.',
  },
  {
    id: 'task_leng_tune',
    title: 'Align Lower Engine',
    roomId: 'lower_engine',
    kind: 'thruster_tune',
    position: { x: 560, y: 1575 },
    radius: 75,
    shortInstruction: 'Balance lower thruster harmonics.',
  },
  {
    id: 'task_reactor_core',
    title: 'Start Reactor',
    roomId: 'reactor',
    kind: 'cryo_sequence',
    position: { x: 435, y: 1060 },
    radius: 80,
    shortInstruction: 'Enter the 5-node plasma ignition sequence.',
  },
  {
    id: 'task_ueng_tune',
    title: 'Align Upper Engine',
    roomId: 'upper_engine',
    kind: 'thruster_tune',
    position: { x: 560, y: 295 },
    radius: 75,
    shortInstruction: 'Balance upper thruster output.',
  },
  {
    id: 'task_med_scan',
    title: 'Submit Bio-Scan',
    roomId: 'medbay',
    kind: 'bio_scan',
    position: { x: 1125, y: 780 },
    radius: 75,
    shortInstruction: 'Hold to complete medical scanner calibration.',
  },
];

export const SPAWNS: SpawnPoint[] = [
  { id: 'spawn_cafe_n', label: 'Cafeteria North', roomId: 'cafeteria', position: { x: 1950, y: 605 }, roleHint: 'lobby' },
  { id: 'spawn_cafe_ne', label: 'Cafeteria NE', roomId: 'cafeteria', position: { x: 2150, y: 650 }, roleHint: 'lobby' },
  { id: 'spawn_cafe_e', label: 'Cafeteria East', roomId: 'cafeteria', position: { x: 2175, y: 760 }, roleHint: 'lobby' },
  { id: 'spawn_cafe_se', label: 'Cafeteria SE', roomId: 'cafeteria', position: { x: 2150, y: 875 }, roleHint: 'lobby' },
  { id: 'spawn_cafe_s', label: 'Cafeteria South', roomId: 'cafeteria', position: { x: 1950, y: 920 }, roleHint: 'lobby' },
  { id: 'spawn_cafe_sw', label: 'Cafeteria SW', roomId: 'cafeteria', position: { x: 1750, y: 875 }, roleHint: 'lobby' },
  { id: 'spawn_cafe_w', label: 'Cafeteria West', roomId: 'cafeteria', position: { x: 1725, y: 760 }, roleHint: 'lobby' },
  { id: 'spawn_cafe_nw', label: 'Cafeteria NW', roomId: 'cafeteria', position: { x: 1750, y: 650 }, roleHint: 'lobby' },
  { id: 'spawn_weapons', label: 'Weapons', roomId: 'weapons', position: { x: 2850, y: 400 }, roleHint: 'crew' },
  { id: 'spawn_navigation', label: 'Navigation', roomId: 'navigation', position: { x: 3540, y: 1040 }, roleHint: 'crew' },
  { id: 'spawn_shields', label: 'Shields', roomId: 'shields', position: { x: 3100, y: 1640 }, roleHint: 'crew' },
  { id: 'spawn_storage', label: 'Storage', roomId: 'storage', position: { x: 1960, y: 1620 }, roleHint: 'crew' },
  { id: 'spawn_reactor', label: 'Reactor', roomId: 'reactor', position: { x: 430, y: 1060 }, roleHint: 'tactical' },
  { id: 'spawn_medbay', label: 'MedBay', roomId: 'medbay', position: { x: 1160, y: 720 }, roleHint: 'crew' },
];

export const LIGHTS: LightSource[] = [
  { id: 'l_cafe_center', x: 1950, y: 600, radius: 520, color: '#fef08a', intensity: 0.14, pulseSpeed: 0.6 },
  { id: 'l_ueng', x: 520, y: 410, radius: 280, color: '#cbd5e1', intensity: 0.18 },
  { id: 'l_reactor', x: 280, y: 1050, radius: 330, color: '#cbd5e1', intensity: 0.22 },
  { id: 'l_leng', x: 520, y: 1700, radius: 280, color: '#cbd5e1', intensity: 0.18 },
  { id: 'l_medbay', x: 1200, y: 700, radius: 260, color: '#cbd5e1', intensity: 0.14 },
  { id: 'l_security', x: 1020, y: 1040, radius: 220, color: '#4ade80', intensity: 0.14, pulseSpeed: 1.8 },
  { id: 'l_electrical', x: 1300, y: 1470, radius: 260, color: '#facc15', intensity: 0.16, pulseSpeed: 2.8 },
  { id: 'l_storage', x: 1960, y: 1660, radius: 320, color: '#fbbf24', intensity: 0.10 },
  { id: 'l_admin', x: 2500, y: 1440, radius: 250, color: '#34d399', intensity: 0.18, pulseSpeed: 1.2 },
  { id: 'l_comms', x: 2540, y: 2060, radius: 220, color: '#cbd5e1', intensity: 0.15 },
  { id: 'l_shields', x: 3120, y: 1680, radius: 300, color: '#cbd5e1', intensity: 0.18 },
  { id: 'l_weapons', x: 2960, y: 360, radius: 260, color: '#f87171', intensity: 0.16, pulseSpeed: 1.2 },
  { id: 'l_o2', x: 2720, y: 820, radius: 230, color: '#cbd5e1', intensity: 0.15 },
  { id: 'l_nav', x: 3660, y: 1040, radius: 310, color: '#cbd5e1', intensity: 0.18 },
];

function isPointInsideRoom(rm: RoomDef, cx: number, cy: number): boolean {
  const b = rm.bounds;
  if (cx < b.x || cx > b.x + b.w || cy < b.y || cy > b.y + b.h) return false;
  const ch = rm.chamfers;
  if (!ch) return true;
  if (ch.tl && cx - b.x + (cy - b.y) < ch.tl) return false;
  if (ch.tr && b.x + b.w - cx + (cy - b.y) < ch.tr) return false;
  if (ch.bl && cx - b.x + (b.y + b.h - cy) < ch.bl) return false;
  if (ch.br && b.x + b.w - cx + (b.y + b.h - cy) < ch.br) return false;
  return true;
}

function buildWallsFromWalkable(rooms: RoomDef[], corridors: CorridorDef[]): WallRect[] {
  const cols = Math.ceil(MAP_WIDTH / TILE_SIZE);
  const rows = Math.ceil(MAP_HEIGHT / TILE_SIZE);
  const walkable: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));

  for (const rm of rooms) {
    const startX = Math.max(0, Math.floor(rm.bounds.x / TILE_SIZE));
    const endX = Math.min(cols - 1, Math.ceil((rm.bounds.x + rm.bounds.w) / TILE_SIZE) - 1);
    const startY = Math.max(0, Math.floor(rm.bounds.y / TILE_SIZE));
    const endY = Math.min(rows - 1, Math.ceil((rm.bounds.y + rm.bounds.h) / TILE_SIZE) - 1);
    for (let gy = startY; gy <= endY; gy++) {
      for (let gx = startX; gx <= endX; gx++) {
        const cx = gx * TILE_SIZE + TILE_SIZE / 2;
        const cy = gy * TILE_SIZE + TILE_SIZE / 2;
        if (isPointInsideRoom(rm, cx, cy)) {
          walkable[gy][gx] = true;
        }
      }
    }
  }

  const markRect = (r: Rect) => {
    const startX = Math.max(0, Math.floor(r.x / TILE_SIZE));
    const endX = Math.min(cols - 1, Math.ceil((r.x + r.w) / TILE_SIZE) - 1);
    const startY = Math.max(0, Math.floor(r.y / TILE_SIZE));
    const endY = Math.min(rows - 1, Math.ceil((r.y + r.h) / TILE_SIZE) - 1);
    for (let gy = startY; gy <= endY; gy++) {
      for (let gx = startX; gx <= endX; gx++) {
        walkable[gy][gx] = true;
      }
    }
  };
  corridors.forEach((c) => markRect(c.bounds));

  const isWall: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      if (walkable[gy][gx]) continue;
      let touchesWalkable = false;
      for (let dy = -1; dy <= 1 && !touchesWalkable; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const ny = gy + dy;
          const nx = gx + dx;
          if (ny >= 0 && ny < rows && nx >= 0 && nx < cols && walkable[ny][nx]) {
            touchesWalkable = true;
            break;
          }
        }
      }
      if (touchesWalkable) {
        isWall[gy][gx] = true;
      }
    }
  }

  const walls: WallRect[] = [];
  let wallIdx = 0;

  for (let gy = 0; gy < rows; gy++) {
    let gx = 0;
    while (gx < cols) {
      if (!isWall[gy][gx]) {
        gx++;
        continue;
      }
      const hasFrontFace = gy + 1 < rows && walkable[gy + 1][gx];
      const touchesVoidTop = gy - 1 >= 0 && !walkable[gy - 1][gx] && !isWall[gy - 1][gx];
      const touchesVoidBottom = gy + 1 < rows && !walkable[gy + 1][gx] && !isWall[gy + 1][gx];
      const isExterior = touchesVoidTop || touchesVoidBottom;

      let endX = gx + 1;
      while (endX < cols && isWall[gy][endX]) {
        const nextFront = gy + 1 < rows && walkable[gy + 1][endX];
        const nextVoidTop = gy - 1 >= 0 && !walkable[gy - 1][endX] && !isWall[gy - 1][endX];
        const nextVoidBottom = gy + 1 < rows && !walkable[gy + 1][endX] && !isWall[gy + 1][endX];
        const nextExt = nextVoidTop || nextVoidBottom;
        if (nextFront !== hasFrontFace || nextExt !== isExterior) break;
        endX++;
      }

      walls.push({
        id: `w_${wallIdx++}`,
        x: gx * TILE_SIZE,
        y: gy * TILE_SIZE,
        w: (endX - gx) * TILE_SIZE,
        h: TILE_SIZE,
        hasFrontFace,
        isExterior,
      });

      gx = endX;
    }
  }

  return walls;
}

export const COMPUTED_WALLS: WallRect[] = buildWallsFromWalkable(ROOMS, CORRIDORS);

export const ORBIT_STATION_MAP: OrbitMapBlueprint = {
  version: '2.0.0',
  mapId: 'orbit_station_alpha',
  title: 'ORBIT IMPOSTERVERSE — Skeld Orbital Cruiser',
  tileSize: TILE_SIZE,
  width: MAP_WIDTH,
  height: MAP_HEIGHT,
  rooms: ROOMS,
  corridors: CORRIDORS,
  walls: COMPUTED_WALLS,
  props: PROPS,
  doors: DOORS,
  tasks: TASKS,
  spawns: SPAWNS,
  lights: LIGHTS,
};

export function exportMapAsJson(): string {
  return JSON.stringify(ORBIT_STATION_MAP, null, 2);
}
