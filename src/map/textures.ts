/**
 * ORBIT IMPOSTERVERSE — Uploaded Texture Atlas & Pattern Cache
 * Loads custom room floor, wall, monitor, cargo crate, and surface textures
 * and caches pre-scaled CanvasPatterns for 60 FPS rendering.
 */

export const TEXTURE_PATHS = {
  floorCafeteria: '/assets/aistudio/piso_caf_3877ea10.png',
  floorAdmin: '/assets/aistudio/textura-mapa_2d167430.jpg',
  floorReactor: '/assets/aistudio/PISO_M01_2bb01a33.jpeg',
  floorMedbay: '/assets/aistudio/PISO_M02_f779409e.jpeg',
  floorMedbayAlt: '/assets/aistudio/PISO_MED_e834780e.jpeg',
  floorSecurity: '/assets/aistudio/piso_cam_f8fa855a.jpeg',
  floorElectrical: '/assets/aistudio/piso_ele_ae04a553.jpeg',
  floorStorage: '/assets/aistudio/piso_alm_97761a9d.jpeg',
  floorComms: '/assets/aistudio/piso_com_da2c9bce.jpeg',
  floorEngine: '/assets/aistudio/motores__8bfa7512.jpeg',
  floorShields: '/assets/aistudio/piso_t04_eee99c77.jpeg',
  floorWeapons: '/assets/aistudio/piso_t01_b16ab727.jpeg',
  floorCorridor: '/assets/aistudio/piso_p01_3c8256b5.jpeg',
  floorCorridorAlt: '/assets/aistudio/piso_tex_d645d12a.jpeg',
  floorCorridorChevrons: '/assets/aistudio/piso_pas_2ec8b58a.jpeg',
  floorReactorSecSign: '/assets/aistudio/reacto01_0344ee22.jpeg',
  floorReactorBrick: '/assets/aistudio/reactor__3edf86f9.jpeg',
  floorGroundGrain: '/assets/aistudio/Groundco_5e94e0f9.jpeg',
  floorTileAccent2: '/assets/aistudio/piso_t02_98762634.jpeg',
  floorTileAccent3: '/assets/aistudio/piso_t03_f4713495.jpeg',
  trimDivider: '/assets/aistudio/separado_157e96d4.jpeg',

  wallBulkhead: '/assets/aistudio/paredes__a2436406.jpeg',
  wallCafeteria: '/assets/aistudio/pared_ca_29bc0a2e.jpeg',
  wallAdmin: '/assets/aistudio/pared_ad_04684c9d.jpeg',
  wallStorage: '/assets/aistudio/pared_al_827a8ec1.jpeg',
  wallExterior: '/assets/aistudio/pared_es_1b061e92.jpeg',
  wallMedbayCross: '/assets/aistudio/medicina_5e59cc1e.png',
  wallTrimDark: '/assets/aistudio/TEXTUR01_23355934.jpeg',
  wallCommsBand: '/assets/aistudio/text_com_3e66c9e7.jpeg',
  wallSageStrip: '/assets/aistudio/text_c01_4155e238.jpeg',

  hudCircuitSilver: '/assets/aistudio/textu_pi_8f7d976d.jpeg',
  hudCircuitGold: '/assets/aistudio/textu_01_8256fb2e.jpeg',
  hudCircuitGoldAlt: '/assets/aistudio/TEXTURA__debc10d9.jpeg',

  formica: '/assets/aistudio/Formica__55bc826b.jpeg',
  waterCaustics: '/assets/aistudio/Water_Da_32717dd7.jpeg',
  monitorDiag: '/assets/aistudio/monito01_36e70f52.jpeg',
  monitorVitals: '/assets/aistudio/monito02_7199cb4d.jpeg',
  monitorGauges: '/assets/aistudio/monitor__65b5a454.jpeg',

  crateRedSide: '/assets/aistudio/Caja_t01_b7fc5721.jpeg',
  crateRedTop: '/assets/aistudio/Caja_tex_c700bd01.jpeg',
  crateGreenSide: '/assets/aistudio/Caja_t03_0328c522.jpeg',
  crateGreenTop: '/assets/aistudio/Caja_t02_a0a3b340.jpeg',

  propMedbayScanner: '/assets/pack/props/medbay_scanner.png',
  propMedbayConsole: '/assets/pack/props/medbay_console.png',
  propCafeteriaLaptop: '/assets/pack/props/cafeteria_laptop.png',
  propCafeteriaEmergency: '/assets/pack/props/cafeteria_emergency.png',
  propNavHelm: '/assets/pack/props/nav_helm.png',
  propNavConsole: '/assets/pack/props/nav_console.png',
  propSecurityDesk: '/assets/pack/props/security_desk.png',
  propO2Terrarium: '/assets/pack/props/o2_terrarium.png',
  propEngineThruster: '/assets/pack/props/engine_thruster.png',
} as const;

export type TextureKey = keyof typeof TEXTURE_PATHS;

export class MapTextureCache {
  private images = new Map<TextureKey, HTMLImageElement>();
  private patterns = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasPattern>>();
  private version = 0;

  constructor() {
    if (typeof Image === 'undefined') return;
    (Object.keys(TEXTURE_PATHS) as TextureKey[]).forEach((key) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.version += 1;
      };
      img.src = TEXTURE_PATHS[key];
      if (img.complete && img.naturalWidth > 0) {
        this.version += 1;
      }
      this.images.set(key, img);
    });
  }

  public getVersion(): number {
    return this.version;
  }

  public getImage(key: TextureKey): HTMLImageElement | null {
    const img = this.images.get(key);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    return img;
  }

  public getPattern(
    ctx: CanvasRenderingContext2D,
    key: TextureKey,
    tileW: number,
    tileH: number,
    rotate90 = false
  ): CanvasPattern | null {
    const img = this.getImage(key);
    if (!img) return null;

    let ctxMap = this.patterns.get(ctx);
    if (!ctxMap) {
      ctxMap = new Map();
      this.patterns.set(ctx, ctxMap);
    }

    const cacheKey = `${key}:${tileW}x${tileH}:${rotate90 ? 1 : 0}`;
    const cached = ctxMap.get(cacheKey);
    if (cached) return cached;

    if (typeof document === 'undefined') return null;
    const off = document.createElement('canvas');
    off.width = rotate90 ? tileH : tileW;
    off.height = rotate90 ? tileW : tileH;
    const octx = off.getContext('2d');
    if (!octx) return null;

    if (rotate90) {
      octx.translate(off.width / 2, off.height / 2);
      octx.rotate(Math.PI / 2);
      octx.drawImage(img, -tileW / 2, -tileH / 2, tileW, tileH);
    } else {
      octx.drawImage(img, 0, 0, tileW, tileH);
    }

    const pat = ctx.createPattern(off, 'repeat');
    if (pat) {
      ctxMap.set(cacheKey, pat);
    }
    return pat;
  }
}
