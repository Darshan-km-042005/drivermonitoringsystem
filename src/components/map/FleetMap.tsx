
import { useEffect, useRef } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
} from 'react-leaflet';
import type { Marker as LeafletMarker } from 'leaflet';

import { vehicleDivIcon } from './VehicleMarker';
import { BENGALURU_CENTER } from '@/utils/constants';
import { Badge } from '@/components/ui/Badge';
import { vehicleStatusTone } from '@/utils/statusColors';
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
  markerRefs: React.MutableRefObject<Map<string, LeafletMarker>>;
}

function MapSelectionController({
  selectedLocation,
  markerRefs,
}: MapSelectionProps) {
  const map = useMap();

  useEffect(() => {
    if (!selectedLocation) return;

    const position: [number, number] = [
      selectedLocation.lat,
      selectedLocation.lng,
    ];

    map.flyTo(position, 15, { duration: 1.2 });

    const marker = markerRefs.current.get(selectedLocation.vehicleId);
    marker?.openPopup();
  }, [selectedLocation, map, markerRefs]);

  return null;
}

export function FleetMap({
  locations,
  vehicles,
  drivers,
  height = '420px',
  selectedVehicleId = null,
}: Props) {
  const markerRefs = useRef<Map<string, LeafletMarker>>(new Map());

  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const driverById = new Map(drivers.map((d) => [d.id, d]));

  const selectedLocation = locations.find(
    (loc) => loc.vehicleId === selectedVehicleId
  );

  return (
    <div
      style={{ height }}
      className="rounded-lg overflow-hidden border border-border"
    >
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

        <MapSelectionController
          selectedLocation={selectedLocation}
          markerRefs={markerRefs}
        />

        {locations.map((loc) => {
          const vehicle = vehicleById.get(loc.vehicleId);
          if (!vehicle) return null;

          const driver = vehicle.assignedDriverId
            ? driverById.get(vehicle.assignedDriverId)
            : undefined;

          return (
            <Marker
              key={loc.vehicleId}
              position={[loc.lat, loc.lng]}
              icon={vehicleDivIcon(vehicle.status, loc.heading)}
              ref={(marker) => {
                if (marker) {
                  markerRefs.current.set(loc.vehicleId, marker);
                } else {
                  markerRefs.current.delete(loc.vehicleId);
                }
              }}
            >
              <Popup>
                <div className="text-xs space-y-1.5 min-w-[160px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">
                      {vehicle.plateNumber}
                    </span>
                    <Badge
                      label={vehicle.status}
                      tone={vehicleStatusTone(vehicle.status)}
                    />
                  </div>

                  <p className="text-slate-600">
                    {vehicle.make} {vehicle.model}
                  </p>

                  {driver && (
                    <p className="text-slate-600">
                      Driver: {driver.name}
                    </p>
                  )}

                  <p className="text-slate-600">
                    Speed: {loc.speedKmh} km/h
                  </p>

                  <p className="text-slate-600">
                    Latitude: {loc.lat.toFixed(6)}
                  </p>

                  <p className="text-slate-600">
                    Longitude: {loc.lng.toFixed(6)}
                  </p>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
