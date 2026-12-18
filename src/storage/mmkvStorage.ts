import type { MMKV } from 'react-native-mmkv';
import type { StateStorage } from 'zustand/middleware';

const AUTH_STORAGE_ID = 'valiant-limo-auth-storage';
const AUTH_ENCRYPTION_KEY = 'valiant-limo-key';

const memoryFallback = new Map<string, string>();

let mmkvInstance: MMKV | null = null;

const getMmkvInstance = (): MMKV | null => {
  if (mmkvInstance) {
    return mmkvInstance;
  }

  try {
    const { createMMKV } = require('react-native-mmkv') as {
      createMMKV: (config?: { id?: string; encryptionKey?: string }) => MMKV;
    };
    mmkvInstance = createMMKV({
      id: AUTH_STORAGE_ID,
      encryptionKey: AUTH_ENCRYPTION_KEY,
    });
    return mmkvInstance;
  } catch {
    return null;
  }
};

export const zustandMmkvStorage: StateStorage = {
  setItem: (name, value) => {
    const storage = getMmkvInstance();
    if (storage) {
      storage.set(name, value);
      return;
    }
    memoryFallback.set(name, value);
  },

  getItem: name => {
    const storage = getMmkvInstance();
    if (storage) {
      return storage.getString(name) ?? null;
    }
    return memoryFallback.get(name) ?? null;
  },

  removeItem: name => {
    const storage = getMmkvInstance();
    if (storage) {
      storage.remove(name);
      return;
    }
    memoryFallback.delete(name);
  },
};
