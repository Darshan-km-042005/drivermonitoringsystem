import type { VehicleLocation } from '@/types';
import { mockVehicleLocations } from '@/mock/gps.mock';
import { USE_MOCK_DATA, mockDelay } from '../config';
import { apiClient } from './client';

export async function getVehicleLocations(): Promise<VehicleLocation[]> {
  if (USE_MOCK_DATA) return mockDelay(mockVehicleLocations);
  return apiClient.get<VehicleLocation[]>('/gps/locations');
}
export async function getMyVehicleLocation(): Promise<VehicleLocation | undefined> {
  if (USE_MOCK_DATA) return mockDelay(mockVehicleLocations[0]);
  try {
    return await apiClient.get<VehicleLocation>('/gps/my-vehicle');
  } catch (error) {
    if (error instanceof Error && error.message.includes('404')) return undefined;
    throw error;
  }
}

export interface DriverGPSUpdate {
  lat: number;
  lng: number;
  speedKmh: number;
  heading: number;
}

export interface DriverGPSResponse {
  message: string;
  driverId: string;
  vehicleId: string;
  latitude: number;
  longitude: number;
  source: string;
}

export async function updateDriverGPSLocation(
  location: DriverGPSUpdate
): Promise<DriverGPSResponse> {
  if (USE_MOCK_DATA) {
    throw new Error('Live GPS requires backend mode.');
  }

  return apiClient.post<DriverGPSResponse>(
    '/gps/update',
    location
  );
}
