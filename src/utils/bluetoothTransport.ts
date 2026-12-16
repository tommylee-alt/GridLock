import type {Player, RuleVariant} from '../types/game';

export const CLASSIC_SPP_UUID = '00001101-0000-1000-8000-00805f9b34fb';
export const APP_OPEN_RFCOMM_UUID = 'e5c40001-7b2a-4c3f-9d1a-8f5b2e1c0001';

export type GamePacket =
  | {type: 'move'; index: number; player: Player}
  | {type: 'reset'; variant: RuleVariant}
  | {type: 'variant'; variant: RuleVariant}
  | {type: 'hello'; name: string; symbol: Player}
  | {type: 'symbol'; symbol: Player}
  | {type: 'ping'; ts: number}
  | {type: 'pong'; ts: number};

export function encodePacket(packet: GamePacket): string {
  switch (packet.type) {
    case 'move':
      return `M:${packet.index}:${packet.player}`;
    case 'reset':
      return `R:${packet.variant === 'bolt' ? 'B' : 'C'}`;
    case 'variant':
      return `V:${packet.variant === 'bolt' ? 'B' : 'C'}`;
    case 'hello': {
      const safeName = packet.name.replace(/[:\r\n]/g, '').trim().slice(0, 16) || 'Peer';
      return `H:${safeName}:${packet.symbol}`;
    }
    case 'symbol':
      return `S:${packet.symbol}`;
    case 'ping':
      return `P:${packet.ts}`;
    case 'pong':
      return `Q:${packet.ts}`;
  }
}

export function decodePacket(raw: string): GamePacket | null {
  const clean = raw.trim();
  if (!clean) return null;
  const parts = clean.split(':');
  if (parts[0] === 'M' && parts.length >= 3) {
    const index = Number(parts[1]);
    const player = parts[2] === 'X' ? 'X' : parts[2] === 'O' ? 'O' : null;
    if (Number.isInteger(index) && index >= 0 && index <= 8 && player) {
      return {type: 'move', index, player};
    }
  }
  if (parts[0] === 'R') {
    return {type: 'reset', variant: parts[1] === 'B' ? 'bolt' : 'classic'};
  }
  if (parts[0] === 'V') {
    return {type: 'variant', variant: parts[1] === 'B' ? 'bolt' : 'classic'};
  }
  if (parts[0] === 'H' && parts.length >= 3) {
    const name = parts[1].trim().slice(0, 16) || 'Peer';
    const symbol = parts[2] === 'X' ? 'X' : 'O';
    return {type: 'hello', name, symbol};
  }
  if (parts[0] === 'S' && parts.length >= 2) {
    const symbol = parts[1] === 'X' ? 'X' : parts[1] === 'O' ? 'O' : null;
    if (symbol) return {type: 'symbol', symbol};
  }
  if (parts[0] === 'P' && parts.length >= 2) {
    const ts = Number(parts[1]);
    if (Number.isFinite(ts)) return {type: 'ping', ts};
  }
  if (parts[0] === 'Q' && parts.length >= 2) {
    const ts = Number(parts[1]);
    if (Number.isFinite(ts)) return {type: 'pong', ts};
  }
  return null;
}

export interface NativeBluetoothSession {
  deviceName: string;
  transportLabel: string;
  sendPacket: (packet: GamePacket) => Promise<void>;
  disconnect: () => void;
}

export interface NativeBluetoothDeviceInfo {
  name: string;
  address: string;
  bonded: boolean;
}

export interface NativeBluetoothHardwareStatus {
  supported: boolean;
  enabled: boolean;
  hasPermissions: boolean;
  discoverable: boolean;
  isDiscovering: boolean;
  deviceName: string;
}

export type BluetoothPlatformKind = 'native-android' | 'web-browser';

interface PluginListenerHandle {
  remove: () => Promise<void>;
}

interface NativeBluetoothPluginInterface {
  isAvailable: () => Promise<{
    supported: boolean;
    enabled: boolean;
    hasPermissions: boolean;
    discoverable?: boolean;
    isDiscovering?: boolean;
    deviceName: string;
  }>;
  ensurePermissions: () => Promise<{granted: boolean}>;
  openBluetoothSettings: () => Promise<void>;
  makeDiscoverable: () => Promise<void>;
  getPairedDevices: () => Promise<{devices: NativeBluetoothDeviceInfo[]}>;
  pairDevice: (options: {address: string}) => Promise<{initiated: boolean; alreadyBonded: boolean}>;
  startDiscovery: () => Promise<{started: boolean}>;
  stopDiscovery: () => Promise<void>;
  hostMatch: () => Promise<{listening: boolean}>;
  connectToDevice: (options: {address: string}) => Promise<{deviceName: string; address: string; role: string}>;
  sendPacket: (options: {data: string}) => Promise<void>;
  disconnect: () => Promise<void>;
  addListener: (
    eventName: string,
    listenerFunc: (data: Record<string, unknown>) => void
  ) => Promise<PluginListenerHandle> | PluginListenerHandle;
}

interface CapacitorBridgeWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      NativeBluetooth?: NativeBluetoothPluginInterface;
    };
  };
}

let activeNativeSessionCleanup: (() => Promise<void>) | null = null;

function getNativePlugin(): NativeBluetoothPluginInterface | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as CapacitorBridgeWindow).Capacitor;
  if (!cap?.Plugins?.NativeBluetooth) return null;
  if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) {
    return null;
  }
  return cap.Plugins.NativeBluetooth;
}

export function isNativeBluetoothAvailable(): boolean {
  return getNativePlugin() !== null;
}

export function getBluetoothPlatformContext(): BluetoothPlatformKind {
  return isNativeBluetoothAvailable() ? 'native-android' : 'web-browser';
}

export async function getNativeBluetoothStatus(): Promise<NativeBluetoothHardwareStatus> {
  const plugin = getNativePlugin();
  if (!plugin) {
    return {
      supported: false,
      enabled: false,
      hasPermissions: false,
      discoverable: false,
      isDiscovering: false,
      deviceName: '',
    };
  }
  const raw = await plugin.isAvailable();
  return {
    supported: Boolean(raw.supported),
    enabled: Boolean(raw.enabled),
    hasPermissions: Boolean(raw.hasPermissions),
    discoverable: Boolean(raw.discoverable),
    isDiscovering: Boolean(raw.isDiscovering),
    deviceName: raw.deviceName || 'Android Device',
  };
}

export async function ensureNativeBluetoothPermissions(): Promise<boolean> {
  const plugin = getNativePlugin();
  if (!plugin) return false;
  const res = await plugin.ensurePermissions();
  return Boolean(res?.granted);
}

export async function openDeviceBluetoothSettings(): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin) return;
  await plugin.openBluetoothSettings();
}

export async function makeDeviceBluetoothDiscoverable(): Promise<void> {
  const plugin = getNativePlugin();
  if (!plugin) return;
  await plugin.makeDiscoverable();
}

export async function listNativePairedDevices(): Promise<NativeBluetoothDeviceInfo[]> {
  const plugin = getNativePlugin();
  if (!plugin) return [];
  const granted = await ensureNativeBluetoothPermissions();
  if (!granted) {
    throw new Error('Bluetooth permission was denied. Enable Nearby Devices permission in Android Settings.');
  }
  const res = await plugin.getPairedDevices();
  return Array.isArray(res?.devices) ? res.devices : [];
}

export async function pairNativeBluetoothDevice(
  address: string
): Promise<{initiated: boolean; alreadyBonded: boolean}> {
  const plugin = getNativePlugin();
  if (!plugin) {
    throw new Error('Device-native Bluetooth is only active inside the Android APK.');
  }
  const granted = await ensureNativeBluetoothPermissions();
  if (!granted) {
    throw new Error('Bluetooth permission is required to pair devices.');
  }
  return plugin.pairDevice({address});
}

export async function startNativeDeviceScan(options: {
  onDeviceFound: (device: NativeBluetoothDeviceInfo) => void;
  onDeviceBonded?: (device: NativeBluetoothDeviceInfo) => void;
  onFinished: () => void;
}): Promise<() => Promise<void>> {
  const plugin = getNativePlugin();
  if (!plugin) {
    return async () => {};
  }
  const granted = await ensureNativeBluetoothPermissions();
  if (!granted) {
    throw new Error('Bluetooth permission is required to scan nearby devices.');
  }

  const foundHandle = await Promise.resolve(
    plugin.addListener('deviceFound', (payload) => {
      const address = typeof payload.address === 'string' ? payload.address : '';
      if (!address) return;
      options.onDeviceFound({
        name: typeof payload.name === 'string' && payload.name ? payload.name : address,
        address,
        bonded: Boolean(payload.bonded),
      });
    })
  );

  const bondedHandle = await Promise.resolve(
    plugin.addListener('deviceBonded', (payload) => {
      const address = typeof payload.address === 'string' ? payload.address : '';
      if (!address) return;
      options.onDeviceBonded?.({
        name: typeof payload.name === 'string' && payload.name ? payload.name : address,
        address,
        bonded: true,
      });
    })
  );

  const finishHandle = await Promise.resolve(
    plugin.addListener('discoveryFinished', () => {
      options.onFinished();
    })
  );

  try {
    await plugin.startDiscovery();
  } catch (err) {
    await foundHandle.remove();
    await bondedHandle.remove();
    await finishHandle.remove();
    throw err;
  }

  return async () => {
    try {
      await plugin.stopDiscovery();
    } catch {
      // Ignore stop errors
    }
    await foundHandle.remove();
    await bondedHandle.remove();
    await finishHandle.remove();
  };
}

export async function startNativeBluetoothHost(options: {
  onConnected: (session: NativeBluetoothSession) => void;
  onPacket: (packet: GamePacket) => void;
  onDisconnect: () => void;
  onError: (message: string) => void;
}): Promise<{cancelHosting: () => void}> {
  const plugin = getNativePlugin();
  if (!plugin) {
    throw new Error('Device-native Bluetooth is only active inside the Android APK.');
  }

  if (activeNativeSessionCleanup) {
    await activeNativeSessionCleanup();
    activeNativeSessionCleanup = null;
  }

  const granted = await ensureNativeBluetoothPermissions();
  if (!granted) {
    throw new Error('Bluetooth permission is required to host a match.');
  }

  let disposed = false;
  const handles: PluginListenerHandle[] = [];
  const cleanupListeners = async () => {
    if (disposed) return;
    disposed = true;
    for (const h of handles) {
      try {
        await h.remove();
      } catch {
        // Ignore
      }
    }
    if (activeNativeSessionCleanup === cleanupListeners) {
      activeNativeSessionCleanup = null;
    }
  };
  activeNativeSessionCleanup = cleanupListeners;

  handles.push(
    await Promise.resolve(
      plugin.addListener('packet', (payload) => {
        if (disposed || typeof payload.data !== 'string') return;
        const parsed = decodePacket(payload.data);
        if (parsed) options.onPacket(parsed);
      })
    )
  );

  handles.push(
    await Promise.resolve(
      plugin.addListener('disconnected', () => {
        if (disposed) return;
        cleanupListeners().catch(() => {});
        options.onDisconnect();
      })
    )
  );

  handles.push(
    await Promise.resolve(
      plugin.addListener('connectionError', (payload) => {
        if (disposed) return;
        cleanupListeners().catch(() => {});
        const msg =
          typeof payload.message === 'string' ? payload.message : 'Bluetooth host interrupted.';
        options.onError(msg);
      })
    )
  );

  handles.push(
    await Promise.resolve(
      plugin.addListener('connected', (payload) => {
        if (disposed) return;
        const deviceName =
          typeof payload.deviceName === 'string' && payload.deviceName
            ? payload.deviceName
            : 'Bluetooth Friend';
        const session: NativeBluetoothSession = {
          deviceName,
          transportLabel: 'Device Bluetooth (Android RFCOMM)',
          sendPacket: async (packet) => {
            await plugin.sendPacket({data: encodePacket(packet)});
          },
          disconnect: () => {
            cleanupListeners().catch(() => {});
            plugin.disconnect().catch(() => {});
          },
        };
        options.onConnected(session);
      })
    )
  );

  try {
    await plugin.hostMatch();
  } catch (err) {
    await cleanupListeners();
    throw err;
  }

  return {
    cancelHosting: () => {
      cleanupListeners().catch(() => {});
      plugin.disconnect().catch(() => {});
    },
  };
}

export async function connectNativeBluetoothDevice(options: {
  address: string;
  onPacket: (packet: GamePacket) => void;
  onDisconnect: () => void;
}): Promise<NativeBluetoothSession> {
  const plugin = getNativePlugin();
  if (!plugin) {
    throw new Error('Device-native Bluetooth is only active inside the Android APK.');
  }

  if (activeNativeSessionCleanup) {
    await activeNativeSessionCleanup();
    activeNativeSessionCleanup = null;
  }

  const granted = await ensureNativeBluetoothPermissions();
  if (!granted) {
    throw new Error('Bluetooth permission is required.');
  }

  let disposed = false;
  const handles: PluginListenerHandle[] = [];
  const cleanupListeners = async () => {
    if (disposed) return;
    disposed = true;
    for (const h of handles) {
      try {
        await h.remove();
      } catch {
        // Ignore
      }
    }
    if (activeNativeSessionCleanup === cleanupListeners) {
      activeNativeSessionCleanup = null;
    }
  };
  activeNativeSessionCleanup = cleanupListeners;

  handles.push(
    await Promise.resolve(
      plugin.addListener('packet', (payload) => {
        if (disposed || typeof payload.data !== 'string') return;
        const parsed = decodePacket(payload.data);
        if (parsed) options.onPacket(parsed);
      })
    )
  );

  handles.push(
    await Promise.resolve(
      plugin.addListener('disconnected', () => {
        if (disposed) return;
        cleanupListeners().catch(() => {});
        options.onDisconnect();
      })
    )
  );

  try {
    const result = await plugin.connectToDevice({address: options.address});
    return {
      deviceName: result.deviceName || 'Bluetooth Friend',
      transportLabel: 'Device Bluetooth (Android RFCOMM)',
      sendPacket: async (packet) => {
        await plugin.sendPacket({data: encodePacket(packet)});
      },
      disconnect: () => {
        cleanupListeners().catch(() => {});
        plugin.disconnect().catch(() => {});
      },
    };
  } catch (err) {
    await cleanupListeners();
    throw err;
  }
}
