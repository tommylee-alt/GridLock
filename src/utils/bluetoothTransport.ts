import type {Player, RuleVariant} from '../types/game';

export const CLASSIC_SPP_UUID = '00001101-0000-1000-8000-00805f9b34fb';
export const TTT_BLE_SERVICE_UUID = 'e5c40001-7b2a-4c3f-9d1a-8f5b2e1c0001';
export const TTT_BLE_CHAR_UUID = 'e5c40002-7b2a-4c3f-9d1a-8f5b2e1c0002';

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

export interface BleSession {
  deviceName: string;
  transportLabel?: string;
  sendPacket: (packet: GamePacket) => Promise<void>;
  disconnect: () => void;
}

export interface NativeBluetoothDeviceInfo {
  name: string;
  address: string;
  bonded: boolean;
}

interface PluginListenerHandle {
  remove: () => Promise<void>;
}

interface NativeBluetoothPluginInterface {
  isAvailable: () => Promise<{
    supported: boolean;
    enabled: boolean;
    hasPermissions: boolean;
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

export async function getNativeBluetoothStatus() {
  const plugin = getNativePlugin();
  if (!plugin) {
    return {supported: false, enabled: false, hasPermissions: false, deviceName: ''};
  }
  return plugin.isAvailable();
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

export async function pairNativeBluetoothDevice(address: string): Promise<{initiated: boolean; alreadyBonded: boolean}> {
  const plugin = getNativePlugin();
  if (!plugin) {
    throw new Error('Native device Bluetooth is only available in the installed Android app.');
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
  onConnected: (session: BleSession) => void;
  onPacket: (packet: GamePacket) => void;
  onDisconnect: () => void;
  onError: (message: string) => void;
}): Promise<{cancelHosting: () => void}> {
  const plugin = getNativePlugin();
  if (!plugin) {
    throw new Error('Native device Bluetooth is only available in the installed Android app.');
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
        const msg = typeof payload.message === 'string' ? payload.message : 'Bluetooth host interrupted.';
        options.onError(msg);
      })
    )
  );

  handles.push(
    await Promise.resolve(
      plugin.addListener('connected', (payload) => {
        if (disposed) return;
        const deviceName =
          typeof payload.deviceName === 'string' && payload.deviceName ? payload.deviceName : 'Bluetooth Friend';
        const session: BleSession = {
          deviceName,
          transportLabel: 'Device Bluetooth (Classic SPP)',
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
}): Promise<BleSession> {
  const plugin = getNativePlugin();
  if (!plugin) {
    throw new Error('Native device Bluetooth is only available in the installed Android app.');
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
      transportLabel: 'Device Bluetooth (Classic SPP)',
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

// Desktop OS Bluetooth Serial Port (Classic SPP via Web Serial API)
interface SerialPortLike {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open: (options: {baudRate: number}) => Promise<void>;
  close: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface SerialNavigatorLike {
  serial?: {
    requestPort: (options?: {
      filters?: Array<{bluetoothServiceClassId?: string}>;
      allowedBluetoothServiceClassIds?: string[];
    }) => Promise<SerialPortLike>;
  };
}

export function isBluetoothSerialSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as unknown as SerialNavigatorLike;
  return Boolean(nav.serial && typeof nav.serial.requestPort === 'function');
}

export async function connectBluetoothSerialSession(options: {
  onPacket: (packet: GamePacket) => void;
  onDisconnect: () => void;
}): Promise<BleSession> {
  if (!isBluetoothSerialSupported()) {
    throw new Error('System Bluetooth Serial is supported in Chrome or Edge on desktop.');
  }

  const nav = navigator as unknown as SerialNavigatorLike;
  let port: SerialPortLike;
  try {
    port = await nav.serial!.requestPort({
      allowedBluetoothServiceClassIds: [CLASSIC_SPP_UUID],
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotFoundError') {
      throw new Error('No Bluetooth serial port selected.');
    }
    port = await nav.serial!.requestPort();
  }

  try {
    await port.open({baudRate: 115200});
  } catch {
    await port.open({baudRate: 9600});
  }

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const reader = port.readable?.getReader() ?? null;
  const writer = port.writable?.getWriter() ?? null;
  let closedByUser = false;
  let buffer = '';

  const handleDisconnect = () => {
    if (!closedByUser) {
      closedByUser = true;
      options.onDisconnect();
    }
  };
  port.addEventListener?.('disconnect', handleDisconnect);

  if (reader) {
    void (async () => {
      try {
        while (!closedByUser) {
          const {value, done} = await reader.read();
          if (done) break;
          if (!value) continue;
          buffer += decoder.decode(value, {stream: true});
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const parsed = decodePacket(line);
            if (parsed) {
              options.onPacket(parsed);
            }
          }
        }
      } catch {
        // Port closed or dropped
      } finally {
        handleDisconnect();
      }
    })();
  }

  return {
    deviceName: 'Paired Bluetooth Device',
    transportLabel: 'System Bluetooth (Serial SPP)',
    sendPacket: async (packet) => {
      if (!writer) {
        throw new Error('Bluetooth serial port is not writable.');
      }
      await writer.write(encoder.encode(`${encodePacket(packet)}\n`));
    },
    disconnect: () => {
      closedByUser = true;
      port.removeEventListener?.('disconnect', handleDisconnect);
      void (async () => {
        try {
          await reader?.cancel();
          reader?.releaseLock();
        } catch {
          // Ignore
        }
        try {
          await writer?.close();
          writer?.releaseLock();
        } catch {
          // Ignore
        }
        try {
          await port.close();
        } catch {
          // Ignore
        }
      })();
    },
  };
}

// Browser Web Bluetooth BLE GATT Fallback
interface WebBluetoothCharacteristic extends EventTarget {
  value?: DataView;
  startNotifications: () => Promise<WebBluetoothCharacteristic>;
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

interface WebBluetoothService {
  getCharacteristic: (uuid: string) => Promise<WebBluetoothCharacteristic>;
}

interface WebBluetoothServer {
  connected: boolean;
  connect: () => Promise<WebBluetoothServer>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<WebBluetoothService>;
}

interface WebBluetoothDevice extends EventTarget {
  id: string;
  name?: string;
  gatt?: WebBluetoothServer;
}

interface WebBluetoothNavigator {
  bluetooth?: {
    getAvailability?: () => Promise<boolean>;
    requestDevice: (options: {
      filters?: Array<{services: string[]}>;
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<WebBluetoothDevice>;
  };
}

export function isWebBluetoothSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as unknown as WebBluetoothNavigator;
  return Boolean(nav.bluetooth && typeof nav.bluetooth.requestDevice === 'function');
}

export async function checkBrowserBluetoothAvailability(): Promise<boolean> {
  if (!isWebBluetoothSupported()) return false;
  const nav = navigator as unknown as WebBluetoothNavigator;
  if (typeof nav.bluetooth?.getAvailability === 'function') {
    try {
      return await nav.bluetooth.getAvailability();
    } catch {
      return true;
    }
  }
  return true;
}

export async function connectBleSession(options: {
  filterByService: boolean;
  onPacket: (packet: GamePacket) => void;
  onDisconnect: () => void;
}): Promise<BleSession> {
  if (!isWebBluetoothSupported()) {
    throw new Error('Web Bluetooth is not supported on this browser.');
  }

  const nav = navigator as unknown as WebBluetoothNavigator;
  const device = await nav.bluetooth!.requestDevice(
    options.filterByService
      ? {
          filters: [{services: [TTT_BLE_SERVICE_UUID]}],
        }
      : {
          acceptAllDevices: true,
          optionalServices: [TTT_BLE_SERVICE_UUID],
        }
  );

  if (!device.gatt) {
    throw new Error('Selected Bluetooth device does not expose a GATT server.');
  }

  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(TTT_BLE_SERVICE_UUID);
  const characteristic = await service.getCharacteristic(TTT_BLE_CHAR_UUID);

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let bleBuffer = '';

  const handleNotification = (event: Event) => {
    const target = event.target as WebBluetoothCharacteristic;
    if (!target.value) return;
    const chunk = decoder.decode(target.value);
    if (chunk.includes('\n')) {
      bleBuffer += chunk;
      const lines = bleBuffer.split(/\r?\n/);
      bleBuffer = lines.pop() ?? '';
      for (const line of lines) {
        const packet = decodePacket(line);
        if (packet) options.onPacket(packet);
      }
    } else {
      const packet = decodePacket(chunk);
      if (packet) {
        options.onPacket(packet);
      } else {
        bleBuffer += chunk;
      }
    }
  };

  characteristic.addEventListener('characteristicvaluechanged', handleNotification);
  await characteristic.startNotifications();

  const handleDisconnected = () => {
    characteristic.removeEventListener('characteristicvaluechanged', handleNotification);
    device.removeEventListener('gattserverdisconnected', handleDisconnected);
    options.onDisconnect();
  };

  device.addEventListener('gattserverdisconnected', handleDisconnected);

  return {
    deviceName: device.name || 'Bluetooth Peer',
    transportLabel: 'Browser BLE (GATT)',
    sendPacket: async (packet) => {
      const payload = encoder.encode(`${encodePacket(packet)}\n`);
      if (characteristic.writeValueWithResponse) {
        await characteristic.writeValueWithResponse(payload);
      } else if (characteristic.writeValueWithoutResponse) {
        await characteristic.writeValueWithoutResponse(payload);
      } else if (characteristic.writeValue) {
        await characteristic.writeValue(payload);
      } else {
        throw new Error('Bluetooth characteristic is not writable.');
      }
    },
    disconnect: () => {
      try {
        characteristic.removeEventListener('characteristicvaluechanged', handleNotification);
        device.removeEventListener('gattserverdisconnected', handleDisconnected);
        if (device.gatt?.connected) {
          device.gatt.disconnect();
        }
      } catch {
        // Ignore cleanup errors
      }
    },
  };
}
