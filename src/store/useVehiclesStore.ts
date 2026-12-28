import { create } from 'zustand';
import { apiClient, ENDPOINTS, resolveMediaUrl } from '../api';

export type VehicleCategory = 'sedan' | 'suv' | 'van' | 'luxury';

export type VehicleMedia = {
  kind: 'image' | 'video';
  url: string;
  thumbUrl: string | null;
  altText: string | null;
};

export type Vehicle = {
  id: string;
  name: string;
  category: VehicleCategory;
  description: string | null;
  photoUrl: string | null;
  passengers: number;
  suitcases: number;
  carryOns: number;
  /** What it has inside ("WiFi" …), in the order to show. Can be empty. */
  facilities?: string[];
  /** Only filled by GET vehicles; quotes and bookings leave it out. */
  media?: VehicleMedia[];
};

export const CATEGORY_LABELS: Record<VehicleCategory, string> = {
  sedan: 'Sedan',
  suv: 'SUV',
  van: 'Van',
  luxury: 'Luxury',
};

/** Turns the API's relative file links into full links. */
export const withMediaUrls = (vehicle: Vehicle): Vehicle => ({
  ...vehicle,
  photoUrl: resolveMediaUrl(vehicle.photoUrl),
  media: vehicle.media?.map(item => ({
    ...item,
    url: resolveMediaUrl(item.url) ?? item.url,
    thumbUrl: resolveMediaUrl(item.thumbUrl),
  })),
});

type VehiclesStoreState = {
  vehicles: Vehicle[];
  isLoading: boolean;
  isLoaded: boolean;
  error: string | null;
  fetchVehicles: () => Promise<void>;
};

export const useVehiclesStore = create<VehiclesStoreState>((set, get) => ({
  vehicles: [],
  isLoading: false,
  isLoaded: false,
  error: null,

  fetchVehicles: async () => {
    if (get().isLoading) {
      return;
    }
    set({ isLoading: true, error: null });
    try {
      const response = await apiClient.get<{ data: Vehicle[] }>(
        ENDPOINTS.PUBLIC.VEHICLES,
        { token: null },
      );
      set({
        vehicles: response.data.map(withMediaUrls),
        isLoading: false,
        isLoaded: true,
      });
    } catch (err: unknown) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to load vehicles.',
      });
    }
  },
}));
