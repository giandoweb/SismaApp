import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Crosshair, RotateCcw, ShieldAlert } from 'lucide-react';
import { AlertRule, CountryRegion, EarthquakeEvent } from '../types/seismic';
import { formatRelativeTimeIt, getMagnitudeSeverity } from '../services/seismicService';

interface SeismicMapProps {
  events: EarthquakeEvent[];
  selectedEvent: EarthquakeEvent | null;
  onSelectEvent: (event: EarthquakeEvent) => void;
  selectedCountry: CountryRegion;
  isDark: boolean;
  alertRules: AlertRule[];
  isPickingLocation: boolean;
  pickedCoords: { lat: number; lng: number } | null;
  pickingRadiusKm: number;
  onPickLocation: (lat: number, lng: number) => void;
  replayActive: boolean;
  replayCursorMs: number | null;
  animateWaves: boolean;
  onToggleAnimateWaves: () => void;
}

type MapStyle = 'sismica' | 'osm' | 'topo' | 'satellite';

export const SeismicMap: React.FC<SeismicMapProps> = ({
  events,
  selectedEvent,
  onSelectEvent,
  selectedCountry,
  isDark,
  alertRules,
  isPickingLocation,
  pickedCoords,
  pickingRadiusKm,
  onPickLocation,
  replayActive,
  replayCursorMs,
  animateWaves,
  onToggleAnimateWaves,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.LayerGroup | null>(null);
  const eventsLayerRef = useRef<L.LayerGroup | null>(null);
  const geofenceLayerRef = useRef<L.LayerGroup | null>(null);
  const pickerLayerRef = useRef<L.LayerGroup | null>(null);

  const [mapStyle, setMapStyle] = useState<MapStyle>('sismica');
  const [showGeofences, setShowGeofences] = useState(true);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [20, 12],
      zoom: 2,
      minZoom: 2,
      maxZoom: 15,
      worldCopyJump: true,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    tileLayerRef.current = L.layerGroup().addTo(map);
    eventsLayerRef.current = L.layerGroup().addTo(map);
    geofenceLayerRef.current = L.layerGroup().addTo(map);
    pickerLayerRef.current = L.layerGroup().addTo(map);

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCursorCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    mapRef.current = map;

    const rafId = requestAnimationFrame(() => map.invalidateSize({ animate: false }));
    const timerId = setTimeout(() => map.invalidateSize({ animate: false }), 250);

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Handle map click for custom alert zone picking
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (isPickingLocation) {
        onPickLocation(Number(e.latlng.lat.toFixed(4)), Number(e.latlng.lng.toFixed(4)));
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [isPickingLocation, onPickLocation]);

  // Update tile layer when theme or mapStyle changes
  useEffect(() => {
    const tileGroup = tileLayerRef.current;
    if (!tileGroup) return;

    tileGroup.clearLayers();

    if (mapStyle === 'satellite') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: '&copy; Esri World Imagery',
          maxNativeZoom: 16,
          maxZoom: 18,
        }
      ).addTo(tileGroup);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
          maxNativeZoom: 15,
          maxZoom: 18,
          opacity: 0.85,
        }
      ).addTo(tileGroup);
    } else if (mapStyle === 'osm') {
      let osmErrors = 0;
      let switchedFallback = false;
      const osmLayer = L.tileLayer(
        'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
        {
          attribution: '&copy; OpenStreetMap contributors',
          subdomains: ['a', 'b', 'c'],
          maxNativeZoom: 18,
          maxZoom: 18,
        }
      );
      osmLayer.on('tileerror', () => {
        osmErrors += 1;
        if (!switchedFallback && osmErrors >= 4) {
          switchedFallback = true;
          tileGroup.clearLayers();
          L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
            {
              attribution: '&copy; Esri, OpenStreetMap',
              maxNativeZoom: 16,
              maxZoom: 18,
            }
          ).addTo(tileGroup);
        }
      });
      osmLayer.addTo(tileGroup);
    } else if (mapStyle === 'topo') {
      let topoErrors = 0;
      let switchedFallback = false;
      const topoLayer = L.tileLayer(
        'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        {
          attribution: '&copy; OpenTopoMap (CC-BY-SA)',
          subdomains: ['a', 'b', 'c'],
          maxNativeZoom: 15,
          maxZoom: 18,
        }
      );
      topoLayer.on('tileerror', () => {
        topoErrors += 1;
        if (!switchedFallback && topoErrors >= 4) {
          switchedFallback = true;
          tileGroup.clearLayers();
          L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
            {
              attribution: '&copy; Esri, OpenStreetMap',
              maxNativeZoom: 16,
              maxZoom: 18,
            }
          ).addTo(tileGroup);
        }
      });
      topoLayer.addTo(tileGroup);
    } else if (isDark) {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: '&copy; Esri, HERE, Garmin, OpenStreetMap',
          maxNativeZoom: 15,
          maxZoom: 18,
        }
      ).addTo(tileGroup);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        {
          maxNativeZoom: 15,
          maxZoom: 18,
        }
      ).addTo(tileGroup);
    } else {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: '&copy; Esri, HERE, Garmin, OpenStreetMap',
          maxNativeZoom: 15,
          maxZoom: 18,
        }
      ).addTo(tileGroup);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        {
          maxNativeZoom: 15,
          maxZoom: 18,
        }
      ).addTo(tileGroup);
    }
  }, [isDark, mapStyle]);

  // Fly to selected country when changed
  useEffect(() => {
    const map = mapRef.current;
    if (!map || isPickingLocation) return;

    if (selectedCountry.code === 'WORLD') {
      map.flyTo([20, 12], 2, { duration: 1.0 });
    } else {
      map.flyTo(selectedCountry.center, selectedCountry.zoom, { duration: 1.0 });
    }
  }, [selectedCountry, isPickingLocation]);

  // Fly to selected event
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedEvent) return;
    const currentZoom = map.getZoom();
    map.flyTo([selectedEvent.lat, selectedEvent.lng], Math.max(currentZoom, 6), {
      duration: 0.85,
    });
  }, [selectedEvent]);

  // Render earthquake markers + animated seismic shockwave rings
  useEffect(() => {
    const layer = eventsLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const now = Date.now();
    // Cap rendered nodes at 450 highest-relevance/recent for buttery 60fps DOM performance
    const visibleEvents = (replayActive && replayCursorMs !== null
      ? events.filter((e) => e.time <= replayCursorMs)
      : events
    ).slice(0, 450);

    // Render smaller events first so stronger quakes sit on top
    const ordered = [...visibleEvents].sort((a, b) => a.magnitude - b.magnitude);

    for (const ev of ordered) {
      const severity = getMagnitudeSeverity(ev.magnitude);
      const isSelected = selectedEvent?.id === ev.id;
      const isRecent = now - ev.time < 2 * 3600 * 1000; // within 2 hours
      const isJustReplayed =
        replayActive &&
        replayCursorMs !== null &&
        replayCursorMs - ev.time >= 0 &&
        replayCursorMs - ev.time < 30 * 60 * 1000; // active wave within replay window

      const coreSize = Math.max(8, Math.min(34, Math.round(6 + Math.pow(Math.max(0, ev.magnitude), 1.55) * 1.45)));
      const showContinuousPulse = animateWaves && (isSelected || (isRecent && ev.magnitude >= 2.5) || ev.magnitude >= 5.0);
      const showReplayBurst = animateWaves && isJustReplayed;

      const ringHtml =
        showContinuousPulse || showReplayBurst
          ? `
            <span class="seismic-ring${showReplayBurst && !showContinuousPulse ? '-once' : ''}" style="
              position:absolute; left:50%; top:50%;
              width:${coreSize * 2.2}px; height:${coreSize * 2.2}px;
              border-radius:9999px;
              border:2px solid ${severity.color};
              background:${severity.ringColor.replace(/[\d.]+\)$/, '0.12)')};
              pointer-events:none;
            "></span>
            ${
              isSelected || ev.magnitude >= 4.5 || showReplayBurst
                ? `<span class="seismic-ring-secondary" style="
                    position:absolute; left:50%; top:50%;
                    width:${coreSize * 2.4}px; height:${coreSize * 2.4}px;
                    border-radius:9999px;
                    border:1.5px solid ${severity.color};
                    pointer-events:none;
                  "></span>`
                : ''
            }
          `
          : '';

      const html = `
        <div style="position:relative; width:${coreSize}px; height:${coreSize}px;">
          ${ringHtml}
          <div style="
            position:relative;
            width:${coreSize}px;
            height:${coreSize}px;
            border-radius:9999px;
            background:${severity.color};
            opacity:${isSelected ? '1' : '0.88'};
            border:${isSelected ? '2.5px solid #ffffff' : '1.5px solid rgba(255,255,255,0.75)'};
            box-shadow: 0 0 ${isSelected ? '14px' : '6px'} ${severity.ringColor};
            display:flex;
            align-items:center;
            justify-content:center;
            color:#07090E;
            font-family:'JetBrains Mono', monospace;
            font-size:${coreSize >= 22 ? '10px' : '0px'};
            font-weight:700;
            cursor:pointer;
          ">${coreSize >= 22 ? ev.magnitude.toFixed(1) : ''}</div>
        </div>
      `;

      const icon = L.divIcon({
        className: 'seismic-div-icon',
        html,
        iconSize: [coreSize, coreSize],
        iconAnchor: [coreSize / 2, coreSize / 2],
      });

      const marker = L.marker([ev.lat, ev.lng], {
        icon,
        zIndexOffset: isSelected ? 1000 : Math.round(ev.magnitude * 50),
      });

      marker.bindTooltip(
        `<div style="font-family:'IBM Plex Sans',sans-serif;font-size:12px;line-height:1.35;">
          <strong style="font-family:'JetBrains Mono',monospace;color:${severity.color};">M ${ev.magnitude.toFixed(1)}</strong> · ${severity.label}<br/>
          <span>${ev.place}</span><br/>
          <span style="opacity:0.75;font-size:11px;">Prof. ${ev.depthKm} km · ${formatRelativeTimeIt(ev.time)}</span>
        </div>`,
        { direction: 'top', offset: [0, -coreSize / 2] }
      );

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (isPickingLocation) {
          onPickLocation(Number(ev.lat.toFixed(4)), Number(ev.lng.toFixed(4)));
        } else {
          onSelectEvent(ev);
        }
      });

      marker.addTo(layer);
    }
  }, [events, selectedEvent, onSelectEvent, animateWaves, replayActive, replayCursorMs, isPickingLocation, onPickLocation]);

  // Render active alert geofences
  useEffect(() => {
    const layer = geofenceLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!showGeofences) return;

    for (const rule of alertRules) {
      if (!rule.enabled) continue;
      if (
        rule.zoneType === 'radius' &&
        typeof rule.centerLat === 'number' &&
        typeof rule.centerLng === 'number' &&
        typeof rule.radiusKm === 'number'
      ) {
        const circle = L.circle([rule.centerLat, rule.centerLng], {
          radius: rule.radiusKm * 1000,
          color: '#06B6D4',
          weight: 1.5,
          dashArray: '6 4',
          fillColor: '#06B6D4',
          fillOpacity: 0.08,
        });
        circle.bindTooltip(`Allerta: ${rule.name} (M ≥ ${rule.minMagnitude.toFixed(1)}, ${rule.radiusKm} km)`);
        circle.addTo(layer);
      }
    }
  }, [alertRules, showGeofences]);

  // Render picked coordinates preview while creating a radius alert
  useEffect(() => {
    const layer = pickerLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    if (!isPickingLocation || !pickedCoords) return;

    L.circle([pickedCoords.lat, pickedCoords.lng], {
      radius: pickingRadiusKm * 1000,
      color: '#F59E0B',
      weight: 2,
      dashArray: '5 4',
      fillColor: '#F59E0B',
      fillOpacity: 0.14,
    }).addTo(layer);

    L.circleMarker([pickedCoords.lat, pickedCoords.lng], {
      radius: 6,
      color: '#ffffff',
      weight: 2,
      fillColor: '#F59E0B',
      fillOpacity: 1,
    }).addTo(layer);
  }, [isPickingLocation, pickedCoords, pickingRadiusKm]);

  const handleResetView = () => {
    const map = mapRef.current;
    if (!map) return;
    if (selectedCountry.code === 'WORLD') {
      map.flyTo([20, 12], 2, { duration: 0.8 });
    } else {
      map.flyTo(selectedCountry.center, selectedCountry.zoom, { duration: 0.8 });
    }
  };

  return (
    <div className="absolute inset-0 w-full h-full select-none overflow-hidden">
      <div
        ref={containerRef}
        className={`absolute inset-0 w-full h-full ${isPickingLocation ? 'cursor-crosshair' : ''}`}
      />

      {/* Picking Location Banner */}
      {isPickingLocation && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[500] px-4 py-2 bg-amber-500 text-slate-950 font-medium text-xs rounded-lg shadow-lg flex items-center gap-2 whitespace-nowrap">
          <Crosshair className="w-4 h-4 shrink-0" />
          <span>Clicca sulla mappa per impostare il centro della zona di allerta ({pickingRadiusKm} km)</span>
        </div>
      )}

      {/* Top-Right Map HUD Controls */}
      <div className="absolute top-3 right-3 z-[450] flex flex-wrap items-center justify-end gap-1.5 max-w-[calc(100%-24px)]">
        {/* Map Layer Switcher */}
        <div
          role="group"
          aria-label="Stile mappa"
          className="flex items-center gap-0.5 bg-white/92 dark:bg-[#0B0F17]/92 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-lg p-1 shadow-sm"
        >
          <Layers className="w-3.5 h-3.5 text-cyan-500 mx-1.5 hidden sm:block shrink-0" />
          {(
            [
              { id: 'sismica', label: 'Sismica' },
              { id: 'osm', label: 'OSM' },
              { id: 'topo', label: 'Topo' },
              { id: 'satellite', label: 'Satellitare' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMapStyle(item.id)}
              className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mapStyle === item.id
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Overlay & Animation Controls */}
        <div className="flex items-center gap-1 bg-white/92 dark:bg-[#0B0F17]/92 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-lg p-1 shadow-sm">
          <button
            type="button"
            onClick={onToggleAnimateWaves}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              animateWaves
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Attiva o disattiva animazione onde sismiche"
          >
            Onde: {animateWaves ? 'Attive' : 'Off'}
          </button>

          <button
            type="button"
            onClick={() => setShowGeofences((v) => !v)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
              showGeofences
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Mostra aree di allerta sulla mappa"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
            <span className="hidden sm:inline">Zone Alert</span>
          </button>

          <button
            type="button"
            onClick={handleResetView}
            className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
            title="Centra vista"
            aria-label="Centra vista"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom-Left Magnitude Scale & Live Coordinates */}
      <div className="hidden sm:flex flex-col gap-1.5 absolute bottom-3 left-3 z-[450] bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-[11px]">
        <div className="flex items-center gap-3 text-slate-700 dark:text-slate-300">
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block" />
            <span>&lt;2.0 Micro</span>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 inline-block" />
            <span>2.0+ Leggero</span>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
            <span>3.0+ Moderato</span>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" />
            <span>4.5+ Forte</span>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
            <span>6.0+ Estremo</span>
          </span>
        </div>
        {cursorCoords && (
          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
            Lat {cursorCoords.lat.toFixed(2)}° · Lon {cursorCoords.lng.toFixed(2)}°
          </div>
        )}
      </div>
    </div>
  );
};
