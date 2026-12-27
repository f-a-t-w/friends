export type GlobeLine = [lon: number, lat: number][];

const RADIANS = Math.PI / 180;
/** Degrees per pixel of pointer movement. */
const SPEED = 0.12;
/** Stops short of the poles, so the globe never turns upside down. */
const MAX_LAT = 80;

/** The place in the middle of the visible side. */
export type View = { lon: number; lat: number };

/**
 * Returns a function that places a point on a globe of radius 1 seen from far
 * away, facing `view`. `y` points down, as on screen. `z` is negative on the far side.
 */
export function projection(view: View) {
  const sinTilt = Math.sin(view.lat * RADIANS);
  const cosTilt = Math.cos(view.lat * RADIANS);
  return (lon: number, lat: number) => {
    const turn = (lon - view.lon) * RADIANS;
    const cosLat = Math.cos(lat * RADIANS);
    const sinLat = Math.sin(lat * RADIANS);
    const depth = cosLat * Math.cos(turn);
    return {
      x: cosLat * Math.sin(turn),
      y: -(sinLat * cosTilt - depth * sinTilt),
      z: sinLat * sinTilt + depth * cosTilt,
    };
  };
}

/**
 * The view after the pointer moves by some pixels. The near side of the globe
 * goes the same way as the pointer: sideways it spins, up and down it tilts.
 */
export function turned(view: View, dx: number, dy: number): View {
  return {
    lon: view.lon - dx * SPEED,
    lat: Math.max(-MAX_LAT, Math.min(MAX_LAT, view.lat + dy * SPEED)),
  };
}

/**
 * Splits country shapes into coastlines and borders. A stretch that belongs to
 * two countries is a border, and is returned once instead of twice.
 */
export function outlines(countries: GeoJSON.FeatureCollection) {
  const rings: GlobeLine[] = countries.features.flatMap(({ geometry }) =>
    geometry.type === "MultiPolygon"
      ? (geometry.coordinates.flat() as GlobeLine[])
      : geometry.type === "Polygon"
        ? (geometry.coordinates as GlobeLine[])
        : [],
  );
  const key = (a: number[], b: number[]) => {
    const [p, q] = [a.join(), b.join()];
    return p < q ? `${p} ${q}` : `${q} ${p}`;
  };
  const uses = new Map<string, number>();
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const edge = key(ring[i - 1], ring[i]);
      uses.set(edge, (uses.get(edge) ?? 0) + 1);
    }
  }

  const coast: GlobeLine[] = [];
  const borders: GlobeLine[] = [];
  const drawn = new Set<string>();
  for (const ring of rings) {
    let line: GlobeLine | null = null;
    let into: GlobeLine[] | null = null;
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]];
      const edge = key(a, b);
      const kind = (uses.get(edge) ?? 0) > 1 ? borders : coast;
      // Shapes are cut along the date line, which is not a coast.
      const seam = Math.abs(a[0]) >= 179.9 && Math.abs(b[0]) >= 179.9;
      if (seam || drawn.has(edge)) {
        line = null;
        continue;
      }
      drawn.add(edge);
      if (!line || into !== kind) {
        line = [a];
        into = kind;
        kind.push(line);
      }
      line.push(b);
    }
  }
  return { coast, borders };
}
