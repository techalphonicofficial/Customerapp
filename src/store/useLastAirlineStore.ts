/** The airline of the last booking: chosen already the next time. */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { zustandMmkvStorage } from '../storage';

type LastAirlineState = {
  airline: string;
  remember: (airline: string) => void;
};

export const useLastAirlineStore = create<LastAirlineState>()(
  persist(
    set => ({
      airline: '',
      remember: airline => {
        if (airline.trim()) {
          set({ airline: airline.trim() });
        }
      },
    }),
    {
      name: 'last-airline-storage',
      storage: createJSONStorage(() => zustandMmkvStorage),
    },
  ),
);
