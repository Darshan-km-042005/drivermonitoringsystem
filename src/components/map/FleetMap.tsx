import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import type { Marker as LeafletMarker } from 'leaflet';
import { vehicleDivIcon } from './VehicleMarker';
import { BENGALURU_CENTER } from '@/utils/constants';
import { Badge } from '@/components/ui/Badge';
import { vehicleStatusTone } from '@/utils/statusColors';
import { timeAgo } from '@/utils/formatDate';
import type { Driver, Vehicle, VehicleLocation } from '@/types';

interface Props {
  locations: VehicleLocation[];
  vehicles: Vehicle[];
  drivers: Driver[];
  height?: string;
  selectedVehicleId?: string | null;
}

interface MapSelectionProps {
  selectedLocation?: VehicleLocation;
  markerRefs: { current: Map<string, LeafletMarker> };
}

function MapSelectionController({ selectedLocation, markerRefs }: MapSelectionProps) {
  const map = useMap();

  useEffect(() => {
    if (!selectedLocation) return;
    const position: [number, number] = [selectedLocation.lat, selectedLocation.lng];
    map.flyTo(position, 15, { duration: 1.2 });
    markerRefs.current.get(selectedLocation.vehicleId)?.openPopup();
  }, [selectedLocation, map, markerRefs]);

  return null;
}

export function FleetMap({ locations, vehicles, drivers, height = '420px', selectedVehicleId = null }: Props) {
  const markerRefs = useRef<Map<string, LeafletMarker>>(new Map());
  const selectedLocation = locations.find((loc) => loc.vehicleId === selectedVehicleId);
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const driverById = new Map(drivers.map((d) => [d.id, d]));

  return (
    <div style={{ height }} className="rounded-lg overflow-hidden border border-border">
      <MapContainer
        center={BENGALURU_CENTER}
        zoom={12}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapSelectionController selectedLocation={selectedLocation} markerRefs={markerRefs} />
        {locations.map((loc) => {
          const vehicle = vehicleById.get(loc.vehicleId);
          if (!vehicle) return null;
          const driver = vehicle.assignedDriverId ? driverById.get(vehicle.assignedDriverId) : undefined;
          return (
            <Marker
              key={loc.vehicleId}
              position={[loc.lat, loc.lng]}
              icon={vehicleDivIcon(vehicle.status, loc.heading ?? 0, loc.gpsStatus)}
              ref={(marker) => {
                if (marker) markerRefs.current.set(loc.vehicleId, marker);
                else markerRefs.current.delete(loc.vehicleId);
              }}
            >
              <Popup>
                <div className="text-xs space-y-1.5 min-w-[160px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{vehicle.plateNumber}</span>
                    <Badge label={vehicle.status} tone={vehicleStatusTone(vehicle.status)} />
                  </div>
                  <p className="text-slate-600">{vehicle.make} {vehicle.model}</p>
                  {driver && <p className="text-slate-600">Driver: {driver.name}</p>}
                  <p className={`font-semibold ${loc.gpsStatus === 'live' ? 'text-emerald-700' : loc.gpsStatus === 'stale' ? 'text-slate-600' : 'text-blue-700'}`}>{loc.gpsStatus === 'live' ? 'LIVE GPS' : loc.gpsStatus === 'stale' ? `STALE ${loc.source === 'live' ? 'LIVE GPS' : 'SIMULATED GPS'}` : 'SIMULATED GPS'}</p>
                  <p className="text-slate-600">GPS status: {loc.gpsStatus}</p>
                  <p className="text-slate-600">Updated: {timeAgo(loc.timestamp)}</p>
                  <p className="text-slate-600">Accuracy: {loc.accuracyM == null ? 'not reported' : `±${Math.round(loc.accuracyM)} m`}</p>
                  <p className="text-slate-600">Speed: {loc.speedKmh == null ? 'not reported' : `${loc.speedKmh.toFixed(1)} km/h`}</p>
                  <p className="text-slate-600">Coordinates: {loc.lat.toFixed(6)}, {loc.lng.toFixed(6)}</p>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
