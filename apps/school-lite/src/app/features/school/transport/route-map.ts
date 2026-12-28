/// <reference types="google.maps" />
export interface Position {
  lat: number;
  lng: number;
}
export interface MapSettings {
  key: string;
  mapId: string;
  roads: boolean;
  geocoding: boolean;
}
export interface RouteMap {
  render(
    loop: Position[],
    pending: Position | null,
    current: Position | null,
    path?: string,
    fit?: boolean,
  ): void;
  focus(p: Position): void;
  destroy(): void;
}

let configured = false;
export async function createRouteMap(
  host: HTMLElement,
  settings: MapSettings,
  readonly: boolean,
  select: (p: Position) => void,
  move: (p: Position, next: Position) => void,
  currentLabel: string,
  schoolLabel: string,
): Promise<RouteMap> {
  const centre = { lat: 23, lng: 79 };
  if (settings.key) {
    const loader = await import('@googlemaps/js-api-loader');
    if (!configured) {
      loader.setOptions({ key: settings.key, v: 'quarterly', region: 'IN' });
      configured = true;
    }
    const [{ Map, Polyline }, { AdvancedMarkerElement }, { encoding }] =
      await Promise.all([
        loader.importLibrary('maps'),
        loader.importLibrary('marker'),
        loader.importLibrary('geometry'),
      ]);
    const map = new Map(host, {
      center: centre,
      zoom: 5,
      mapId: settings.mapId,
      clickableIcons: false,
      streetViewControl: false,
    });
    const line = new Polyline({ map, strokeColor: '#3655df', strokeWeight: 5 });
    const pins: google.maps.marker.AdvancedMarkerElement[] = [];
    function clear() {
      for (const pin of pins.splice(0)) {
        google.maps.event.clearInstanceListeners(pin);
        pin.map = null;
      }
    }
    function add(p: Position, label: string, kind: string, draggable: boolean) {
      const pin = new AdvancedMarkerElement({
        map,
        position: p,
        title:
          kind === 'current'
            ? currentLabel
            : kind === 'campus'
              ? schoolLabel
              : label,
        gmpDraggable: draggable && !readonly,
      });
      const node = document.createElement('span');
      node.className = 'stop-pin ' + kind + '-pin';
      node.textContent = label;
      pin.append(node);
      if (draggable && !readonly)
        pin.addListener('dragend', (e: google.maps.MapMouseEvent) => {
          if (e.latLng) move(p, e.latLng.toJSON());
        });
      pins.push(pin);
    }
    const listener = map.addListener(
      'click',
      (e: google.maps.MapMouseEvent) => {
        if (!readonly && e.latLng) select(e.latLng.toJSON());
      },
    );
    return {
      focus(p) {
        map.setCenter(p);
        map.setZoom(16);
      },
      destroy() {
        clear();
        listener.remove();
        line.setMap(null);
      },
      render(loop, pending, current, path, fit = false) {
        clear();
        if (current) add(current, '', 'current', false);
        loop
          .slice(0, -1)
          .forEach((p, i) =>
            add(p, i ? String(i) : '🏫', i ? 'pickup' : 'campus', i > 0),
          );
        if (pending) add(pending, '+', 'pending', true);
        const road = path ? encoding.decodePath(path) : [];
        line.setPath(road);
        if (fit && loop.length > 2) {
          const bounds = new google.maps.LatLngBounds();
          [...loop, ...road].forEach((p) => bounds.extend(p));
          map.fitBounds(bounds, 54);
        } else if (fit && loop.length) {
          map.setCenter(loop[0]);
          map.setZoom(16);
        }
      },
    };
  }

  // Development fallback only. Never simulate Google road results.
  const L = await import('leaflet');
  const map = L.map(host).setView(centre, 5);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(map);
  let lastLoop: Position[] = [];
  const observer = new ResizeObserver(() => {
    map.invalidateSize({ animate: false });
    if (lastLoop.length > 2)
      map.fitBounds(L.latLngBounds(lastLoop), {
        padding: [40, 40],
        maxZoom: 16,
        animate: false,
      });
  });
  observer.observe(host);
  const group = L.layerGroup().addTo(map);
  function add(p: Position, label: string, kind: string, draggable: boolean) {
    const marker = L.marker(p, {
      draggable: draggable && !readonly,
      title:
        kind === 'current'
          ? currentLabel
          : kind === 'campus'
            ? schoolLabel
            : label,
      icon: L.divIcon({
        className: 'stop-pin ' + kind + '-pin',
        html: label,
        iconSize: [30, 30],
      }),
    }).addTo(group);
    marker.on('dragend', () => {
      const { lat, lng } = marker.getLatLng();
      move(p, { lat, lng });
    });
  }
  map.on('click', (e) => {
    if (!readonly) select({ lat: e.latlng.lat, lng: e.latlng.lng });
  });
  return {
    focus(p) {
      map.setView(p, 16, { animate: false });
    },
    destroy() {
      observer.disconnect();
      map.remove();
    },
    render(loop, pending, current, _path, fit = false) {
      lastLoop = loop;
      group.clearLayers();
      if (current) add(current, '', 'current', false);
      loop
        .slice(0, -1)
        .forEach((p, i) =>
          add(p, i ? String(i) : '🏫', i ? 'pickup' : 'campus', i > 0),
        );
      if (pending) add(pending, '+', 'pending', true);
      if (fit && loop.length > 2)
        map.fitBounds(L.latLngBounds(loop), {
          padding: [42, 42],
          maxZoom: 16,
          animate: false,
        });
      else if (fit && loop.length) map.setView(loop[0], 16, { animate: false });
    },
  };
}
