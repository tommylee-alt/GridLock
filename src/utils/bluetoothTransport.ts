import type {Player, RuleVariant} from '../types/game';

export const TTT_BLE_SERVICE_UUID = 'e5c40001-7b2a-4c3f-9d1a-8f5b2e1c0001';
export const TTT_BLE_CHAR_UUID = 'e5c40002-7b2a-4c3f-9d1a-8f5b2e1c0002';

export type GamePacket =
  | {type: 'move'; index: number; player: Player}
  | {type: 'reset'; variant: RuleVariant}
  | {type: 'variant'; variant: RuleVariant};

export function encodePacket(packet: GamePacket): string {
  switch (packet.type) {
    case 'move':
      return `M:${packet.index}:${packet.player}`;
    case 'reset':
      return `R:${packet.variant === 'bolt' ? 'B' : 'C'}`;
    case 'variant':
      return `V:${packet.variant === 'bolt' ? 'B' : 'C'}`;
  }
}

export function decodePacket(raw: string): GamePacket | null {
  const clean = raw.trim();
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
  return null;
}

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

export interface BleSession {
  deviceName: string;
  sendPacket: (packet: GamePacket) => Promise<void>;
  disconnect: () => void;
}

export async function connectBleSession(options: {
  filterByService: boolean;
  onPacket: (packet: GamePacket) => void;
  onDisconnect: () => void;
}): Promise<BleSession> {
  if (!isWebBluetoothSupported()) {
    throw new Error('Web Bluetooth is not supported on this browser. Use Chrome on Android or Desktop.');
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

  const handleNotification = (event: Event) => {
    const target = event.target as WebBluetoothCharacteristic;
    if (!target.value) return;
    const text = decoder.decode(target.value);
    const packet = decodePacket(text);
    if (packet) {
      options.onPacket(packet);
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

  const sendPacket = async (packet: GamePacket) => {
    const payload = encoder.encode(encodePacket(packet));
    if (characteristic.writeValueWithResponse) {
      await characteristic.writeValueWithResponse(payload);
    } else if (characteristic.writeValueWithoutResponse) {
      await characteristic.writeValueWithoutResponse(payload);
    } else if (characteristic.writeValue) {
      await characteristic.writeValue(payload);
    } else {
      throw new Error('Bluetooth characteristic is not writable.');
    }
  };

  const disconnect = () => {
    try {
      characteristic.removeEventListener('characteristicvaluechanged', handleNotification);
      device.removeEventListener('gattserverdisconnected', handleDisconnected);
      if (device.gatt?.connected) {
        device.gatt.disconnect();
      }
    } catch {
      // Ignore cleanup errors
    }
  };

  return {
    deviceName: device.name || 'Bluetooth Peer',
    sendPacket,
    disconnect,
  };
}
