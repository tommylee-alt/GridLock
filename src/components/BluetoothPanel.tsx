import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Activity,
  Bluetooth,
  BluetoothConnected,
  BluetoothOff,
  Download,
  Globe,
  Link2,
  Radio,
  RefreshCw,
  Search,
  Settings2,
} from 'lucide-react';
import type {ConnectionStatus, Player} from '../types/game';
import {
  ensureNativeBluetoothPermissions,
  getNativeBluetoothStatus,
  isNativeBluetoothAvailable,
  listNativePairedDevices,
  makeDeviceBluetoothDiscoverable,
  openDeviceBluetoothSettings,
  pairNativeBluetoothDevice,
  startNativeDeviceScan,
  type NativeBluetoothDeviceInfo,
  type NativeBluetoothHardwareStatus,
} from '../utils/bluetoothTransport';

interface BluetoothPanelProps {
  connection: ConnectionStatus;
  isHostingNative: boolean;
  onHostNative: () => Promise<void>;
  onCancelHostNative: () => void;
  onConnectNativeDevice: (address: string) => Promise<void>;
  onPingPeer: () => void;
  onDisconnect: () => void;
  onSelectSymbol: (symbol: Player) => void;
  onSwitchToP2P: () => void;
  onSwitchToOnline: () => void;
  onOpenApkDownload: () => void;
}

export const BluetoothPanel: React.FC<BluetoothPanelProps> = ({
  connection,
  isHostingNative,
  onHostNative,
  onCancelHostNative,
  onConnectNativeDevice,
  onPingPeer,
  onDisconnect,
  onSelectSymbol,
  onSwitchToP2P,
  onSwitchToOnline,
  onOpenApkDownload,
}) => {
  const nativeAvailable = isNativeBluetoothAvailable();

  const [nativeRole, setNativeRole] = useState<'host' | 'join'>('host');
  const [nativeState, setNativeState] = useState<NativeBluetoothHardwareStatus | null>(null);
  const [pairedDevices, setPairedDevices] = useState<NativeBluetoothDeviceInfo[]>([]);
  const [discoveredDevices, setDiscoveredDevices] = useState<NativeBluetoothDeviceInfo[]>([]);
  const [loadingPaired, setLoadingPaired] = useState(false);
  const [pairingAddress, setPairingAddress] = useState<string | null>(null);
  const [scanningNearby, setScanningNearby] = useState(false);
  const [nativeWarning, setNativeWarning] = useState<string | null>(null);
  const stopScanRef = useRef<(() => Promise<void>) | null>(null);

  const loadNativeInfo = useCallback(async () => {
    if (!nativeAvailable) return;
    setLoadingPaired(true);
    setNativeWarning(null);
    try {
      const status = await getNativeBluetoothStatus();
      setNativeState(status);
      if (!status.supported) {
        setPairedDevices([]);
        setNativeWarning('This Android device does not report a Bluetooth adapter.');
        return;
      }
      if (!status.enabled) {
        setPairedDevices([]);
        setNativeWarning('Device Bluetooth is turned off. Turn on Bluetooth in BT Settings to host or join.');
        return;
      }
      const list = await listNativePairedDevices();
      setPairedDevices(list);
    } catch (err) {
      setNativeWarning(err instanceof Error ? err.message : 'Unable to read paired Bluetooth devices.');
    } finally {
      setLoadingPaired(false);
    }
  }, [nativeAvailable]);

  useEffect(() => {
    if (nativeAvailable && connection.state === 'disconnected') {
      void loadNativeInfo();
    }
    return () => {
      if (stopScanRef.current) {
        void stopScanRef.current();
        stopScanRef.current = null;
      }
    };
  }, [nativeAvailable, connection.state, loadNativeInfo]);

  const handleToggleNearbyScan = async () => {
    if (scanningNearby && stopScanRef.current) {
      await stopScanRef.current();
      stopScanRef.current = null;
      setScanningNearby(false);
      return;
    }

    setNativeWarning(null);
    setDiscoveredDevices([]);
    setScanningNearby(true);
    try {
      const stopFn = await startNativeDeviceScan({
        onDeviceFound: (device) => {
          setDiscoveredDevices((prev) => {
            if (prev.some((d) => d.address === device.address)) return prev;
            return [...prev, device];
          });
        },
        onDeviceBonded: (device) => {
          setPairingAddress((cur) => (cur === device.address ? null : cur));
          setDiscoveredDevices((prev) =>
            prev.map((d) => (d.address === device.address ? {...d, bonded: true} : d))
          );
          void loadNativeInfo();
        },
        onFinished: () => {
          setScanningNearby(false);
          stopScanRef.current = null;
        },
      });
      stopScanRef.current = stopFn;
    } catch (err) {
      setScanningNearby(false);
      setNativeWarning(err instanceof Error ? err.message : 'Could not scan nearby Bluetooth devices.');
    }
  };

  const handlePairDevice = async (address: string) => {
    setNativeWarning(null);
    setPairingAddress(address);
    try {
      const res = await pairNativeBluetoothDevice(address);
      if (res.alreadyBonded) {
        setPairingAddress(null);
        await loadNativeInfo();
      } else if (!res.initiated) {
        setPairingAddress(null);
        setNativeWarning('Could not open Android pairing dialog. Pair once in BT Settings above.');
      }
    } catch (err) {
      setPairingAddress(null);
      setNativeWarning(err instanceof Error ? err.message : 'Bluetooth pairing failed.');
    }
  };

  if (connection.state === 'connected') {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/75 dark:bg-emerald-950/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <BluetoothConnected className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {connection.deviceName || 'Bluetooth Peer'}
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  {connection.transportLabel || 'Device-Native Bluetooth'}
                  {typeof connection.lastPingMs === 'number' ? ` · ${connection.lastPingMs} ms` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDisconnect}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              Disconnect
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-emerald-200/70 dark:border-emerald-800/60">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Your Mark</span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700">
                {(['X', 'O'] as const).map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => onSelectSymbol(sym)}
                    className={`min-w-[36px] min-h-[32px] px-2.5 rounded-md text-xs font-bold transition cursor-pointer ${
                      connection.localSymbol === sym
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onPingPeer}
              className="min-h-[36px] px-3 rounded-lg bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Test Ping</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Device-Native Bluetooth active inside Android APK (NativeBluetoothPlugin.java)
  if (nativeAvailable) {
    const nearbyUnpaired = discoveredDevices.filter(
      (dev) => !pairedDevices.some((p) => p.address === dev.address)
    );

    const statusLabel = !nativeState
      ? 'Checking device Bluetooth...'
      : !nativeState.supported
        ? 'Adapter unavailable'
        : !nativeState.enabled
          ? 'Bluetooth radio off'
          : !nativeState.hasPermissions
            ? 'Permission required'
            : isHostingNative
              ? `Hosting on ${nativeState.deviceName || 'this device'}`
              : `Active · ${nativeState.deviceName || 'Android Bluetooth'}`;

    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Bluetooth className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Device-Native Bluetooth
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Status: <span className="font-semibold text-slate-700 dark:text-slate-200">{statusLabel}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void openDeviceBluetoothSettings()}
            className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>BT Settings</span>
          </button>
        </div>

        {nativeState && !nativeState.hasPermissions && (
          <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/75 dark:bg-amber-950/30 p-3.5 text-xs text-amber-950 dark:text-amber-200 flex items-center justify-between gap-3">
            <span>Nearby Devices &amp; Bluetooth permissions are needed to scan and host matches.</span>
            <button
              type="button"
              onClick={async () => {
                await ensureNativeBluetoothPermissions();
                await loadNativeInfo();
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold whitespace-nowrap cursor-pointer"
            >
              Allow
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setNativeRole('host')}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition cursor-pointer ${
              nativeRole === 'host'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            1. Host Match (X)
          </button>
          <button
            type="button"
            onClick={() => {
              setNativeRole('join');
              void loadNativeInfo();
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition cursor-pointer ${
              nativeRole === 'join'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            2. Join Device (O)
          </button>
        </div>

        {nativeRole === 'host' ? (
          <div className="space-y-3">
            {isHostingNative ? (
              <div className="rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/75 dark:bg-sky-950/30 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Waiting for player on {nativeState?.deviceName || 'this device'}
                    </p>
                    <p className="text-xs text-sky-700 dark:text-sky-300 mt-0.5">
                      Ask your friend to pick this device under Join Device (O).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onCancelHostNative}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onHostNative}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition cursor-pointer"
              >
                <Radio className="w-4 h-4 shrink-0" />
                <span>Host Bluetooth Match</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void makeDeviceBluetoothDiscoverable()}
              className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Make Phone Discoverable (3 min)
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loadingPaired}
                onClick={() => void loadNativeInfo()}
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingPaired ? 'animate-spin' : ''}`} />
                <span>Refresh Paired</span>
              </button>
              <button
                type="button"
                onClick={() => void handleToggleNearbyScan()}
                className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  scanningNearby
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>{scanningNearby ? 'Stop Scan' : 'Scan Nearby'}</span>
              </button>
            </div>

            {pairedDevices.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Paired Devices
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                  {pairedDevices.map((dev) => (
                    <div
                      key={dev.address}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {dev.name}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                          {dev.address} · Paired
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={connection.state === 'connecting'}
                        onClick={() => void onConnectNativeDevice(dev.address)}
                        className="min-h-[36px] px-3 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 shrink-0 cursor-pointer"
                      >
                        {connection.state === 'connecting' ? 'Connecting...' : 'Connect'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {nearbyUnpaired.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Nearby Devices
                </p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                  {nearbyUnpaired.map((dev) => (
                    <div
                      key={dev.address}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {dev.name}
                        </p>
                        <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                          {dev.address} · Nearby
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={pairingAddress === dev.address}
                          onClick={() => void handlePairDevice(dev.address)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                        >
                          {pairingAddress === dev.address ? 'Pairing...' : 'Pair'}
                        </button>
                        <button
                          type="button"
                          disabled={connection.state === 'connecting'}
                          onClick={() => void onConnectNativeDevice(dev.address)}
                          className="min-h-[36px] px-3 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                        >
                          {connection.state === 'connecting' ? 'Connecting...' : 'Connect'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pairedDevices.length === 0 && nearbyUnpaired.length === 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5 text-xs text-slate-600 dark:text-slate-400 space-y-1.5 leading-relaxed">
                <p>No paired or nearby devices shown yet.</p>
                <p>Ask the host to tap <strong>Make Phone Discoverable</strong>, then tap <strong>Scan Nearby</strong> or pair once in <strong>BT Settings</strong>.</p>
              </div>
            )}
          </div>
        )}

        {(nativeWarning || (connection.state === 'error' && connection.errorMessage)) && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400 leading-relaxed">
            {connection.errorMessage || nativeWarning}
          </p>
        )}
      </div>
    );
  }

  // Non-native web browser: clear status + reliable non-browser-BT fallbacks
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BluetoothOff className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Device-Native Bluetooth
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Status: <span className="font-semibold text-amber-700 dark:text-amber-300">Unavailable in Web Browser</span>
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/45 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-3 leading-relaxed">
        <p>
          Web browsers block direct device-to-device Classic Bluetooth sockets. Gridlock XO routes Bluetooth directly through Android&apos;s native Bluetooth layer inside the installed <strong>Android APK</strong>.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onSwitchToP2P}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 transition cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 shrink-0" />
            <span>Use Direct Link</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToOnline}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>Play Online by ID</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenApkDownload}
          className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-sky-300/80 dark:border-sky-800/80 bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 transition cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Download Android APK for Device Bluetooth</span>
        </button>
      </div>
    </div>
  );
};
