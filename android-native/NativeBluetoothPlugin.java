package com.gridlockxo.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(
    name = "NativeBluetooth",
    permissions = {
        @Permission(
            alias = "bluetoothConnect",
            strings = { Manifest.permission.BLUETOOTH_CONNECT }
        ),
        @Permission(
            alias = "bluetoothScan",
            strings = { Manifest.permission.BLUETOOTH_SCAN }
        ),
        @Permission(
            alias = "bluetoothAdvertise",
            strings = { Manifest.permission.BLUETOOTH_ADVERTISE }
        ),
        @Permission(
            alias = "location",
            strings = { Manifest.permission.ACCESS_FINE_LOCATION }
        )
    }
)
public class NativeBluetoothPlugin extends Plugin {
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final UUID APP_OPEN_UUID = UUID.fromString("e5c40001-7b2a-4c3f-9d1a-8f5b2e1c0001");
    private static final String SERVICE_NAME = "GridlockXO";

    private final ExecutorService socketExecutor = Executors.newCachedThreadPool();
    private final ExecutorService writerExecutor = Executors.newSingleThreadExecutor();
    private final Object writeLock = new Object();

    private volatile BluetoothServerSocket secureServerSocket;
    private volatile BluetoothServerSocket insecureServerSocket;
    private volatile BluetoothSocket activeSocket;
    private volatile boolean manualDisconnect = false;

    private BroadcastReceiver discoveryReceiver;
    private boolean discoveryRegistered = false;
    private final Set<String> discoveredAddresses = new HashSet<>();

    private BluetoothAdapter getAdapter() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        if (manager != null && manager.getAdapter() != null) {
            return manager.getAdapter();
        }
        return BluetoothAdapter.getDefaultAdapter();
    }

    private boolean hasBluetoothPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED
                && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED
                && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_ADVERTISE) == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isLocationEnabled() {
        LocationManager lm = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) return true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return lm.isLocationEnabled();
        }
        return lm.isProviderEnabled(LocationManager.GPS_PROVIDER)
            || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
    }

    private String safeDeviceName(BluetoothDevice device) {
        try {
            String name = device.getName();
            if (name != null && !name.trim().isEmpty()) {
                return name.trim();
            }
        } catch (SecurityException ignored) {
        }
        return device.getAddress();
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void isAvailable(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        boolean perms = hasBluetoothPermissions();
        boolean enabled = adapter != null && adapter.isEnabled();
        boolean discoverable = false;
        boolean isDiscovering = false;
        String localName = "Android Device";

        if (adapter != null && (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || perms)) {
            try {
                if (adapter.getName() != null && !adapter.getName().trim().isEmpty()) {
                    localName = adapter.getName().trim();
                }
                if (enabled) {
                    discoverable = adapter.getScanMode() == BluetoothAdapter.SCAN_MODE_CONNECTABLE_DISCOVERABLE;
                    isDiscovering = adapter.isDiscovering();
                }
            } catch (SecurityException ignored) {
            }
        }

        JSObject ret = new JSObject();
        ret.put("supported", adapter != null);
        ret.put("enabled", enabled);
        ret.put("hasPermissions", perms);
        ret.put("discoverable", discoverable);
        ret.put("isDiscovering", isDiscovering);
        ret.put("deviceName", localName);
        call.resolve(ret);
    }

    @PluginMethod
    public void ensurePermissions(PluginCall call) {
        if (hasBluetoothPermissions()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            requestPermissionForAliases(
                new String[] { "bluetoothConnect", "bluetoothScan", "bluetoothAdvertise" },
                call,
                "bluetoothPermsCallback"
            );
        } else {
            requestPermissionForAlias("location", call, "bluetoothPermsCallback");
        }
    }

    @PermissionCallback
    private void bluetoothPermsCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasBluetoothPermissions());
        call.resolve(ret);
    }

    @PluginMethod
    public void openBluetoothSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_BLUETOOTH_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception ex) {
            call.reject("Unable to open device Bluetooth settings.", ex);
        }
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void makeDiscoverable(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !hasBluetoothPermissions()) {
            call.reject("Bluetooth permissions (Connect, Scan, Advertise) are required first.");
            return;
        }
        if (getActivity() == null) {
            call.reject("Activity unavailable.");
            return;
        }
        try {
            Intent intent = new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE);
            intent.putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 180);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception ex) {
            call.reject("Unable to request Bluetooth discoverability.", ex);
        }
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void getPairedDevices(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null) {
            call.reject("Bluetooth is not available on this device.");
            return;
        }
        if (!hasBluetoothPermissions()) {
            call.reject("Bluetooth permission is required.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Please turn on device Bluetooth first.");
            return;
        }

        JSArray devices = new JSArray();
        try {
            Set<BluetoothDevice> bonded = adapter.getBondedDevices();
            if (bonded != null) {
                for (BluetoothDevice device : bonded) {
                    JSObject item = new JSObject();
                    item.put("name", safeDeviceName(device));
                    item.put("address", device.getAddress());
                    item.put("bonded", true);
                    devices.put(item);
                }
            }
        } catch (SecurityException ex) {
            call.reject("Bluetooth permission denied.", ex);
            return;
        }

        JSObject ret = new JSObject();
        ret.put("devices", devices);
        call.resolve(ret);
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void pairDevice(PluginCall call) {
        String address = call.getString("address");
        if (address == null || address.trim().isEmpty()) {
            call.reject("Device address is required.");
            return;
        }
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            call.reject("Please turn on device Bluetooth first.");
            return;
        }
        if (!hasBluetoothPermissions()) {
            call.reject("Bluetooth permission is required.");
            return;
        }

        try {
            if (adapter.isDiscovering()) {
                adapter.cancelDiscovery();
            }
            BluetoothDevice device = adapter.getRemoteDevice(address.trim());
            if (device.getBondState() == BluetoothDevice.BOND_BONDED) {
                JSObject ret = new JSObject();
                ret.put("initiated", false);
                ret.put("alreadyBonded", true);
                call.resolve(ret);
                return;
            }
            registerDiscoveryReceiver();
            boolean started = device.createBond();
            JSObject ret = new JSObject();
            ret.put("initiated", started);
            ret.put("alreadyBonded", false);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not initiate Bluetooth pairing.", ex);
        }
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void startDiscovery(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null) {
            call.reject("Bluetooth is not available on this device.");
            return;
        }
        if (!hasBluetoothPermissions()) {
            call.reject("Bluetooth and Nearby Devices permissions are required to scan.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Please turn on device Bluetooth first.");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S && !isLocationEnabled()) {
            call.reject("Turn on phone Location service so Android can scan nearby Bluetooth devices.");
            return;
        }

        registerDiscoveryReceiver();
        discoveredAddresses.clear();

        try {
            if (adapter.isDiscovering()) {
                adapter.cancelDiscovery();
            }
            boolean started = adapter.startDiscovery();
            if (!started) {
                if (!isLocationEnabled()) {
                    call.reject("Turn on phone Location service so Android can discover nearby Bluetooth devices.");
                } else {
                    call.reject("Bluetooth discovery could not start. Verify Bluetooth is enabled and retry.");
                }
                return;
            }
            JSObject ret = new JSObject();
            ret.put("started", true);
            call.resolve(ret);
        } catch (SecurityException ex) {
            call.reject("Permission denied starting Bluetooth discovery.", ex);
        }
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void stopDiscovery(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        if (adapter != null && hasBluetoothPermissions()) {
            try {
                if (adapter.isDiscovering()) {
                    adapter.cancelDiscovery();
                }
            } catch (SecurityException ignored) {
            }
        }
        call.resolve();
    }

    private void registerDiscoveryReceiver() {
        if (discoveryRegistered) return;

        discoveryReceiver = new BroadcastReceiver() {
            @Override
            @SuppressLint("MissingPermission")
            public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                if (BluetoothDevice.ACTION_FOUND.equals(action)) {
                    BluetoothDevice device = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                        ? intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice.class)
                        : intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                    if (device == null) return;
                    String addr = device.getAddress();
                    if (addr == null || discoveredAddresses.contains(addr)) return;
                    discoveredAddresses.add(addr);

                    JSObject payload = new JSObject();
                    payload.put("name", safeDeviceName(device));
                    payload.put("address", addr);
                    boolean bonded = false;
                    try {
                        bonded = device.getBondState() == BluetoothDevice.BOND_BONDED;
                    } catch (SecurityException ignored) {
                    }
                    payload.put("bonded", bonded);
                    notifyListeners("deviceFound", payload);
                } else if (BluetoothDevice.ACTION_BOND_STATE_CHANGED.equals(action)) {
                    BluetoothDevice device = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                        ? intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice.class)
                        : intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                    if (device != null && device.getBondState() == BluetoothDevice.BOND_BONDED) {
                        JSObject payload = new JSObject();
                        payload.put("name", safeDeviceName(device));
                        payload.put("address", device.getAddress());
                        payload.put("bonded", true);
                        notifyListeners("deviceBonded", payload);
                    }
                } else if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(action)) {
                    notifyListeners("discoveryFinished", new JSObject());
                }
            }
        };

        IntentFilter filter = new IntentFilter();
        filter.addAction(BluetoothDevice.ACTION_FOUND);
        filter.addAction(BluetoothDevice.ACTION_BOND_STATE_CHANGED);
        filter.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
        ContextCompat.registerReceiver(getContext(), discoveryReceiver, filter, ContextCompat.RECEIVER_EXPORTED);
        discoveryRegistered = true;
    }

    private void acceptOnServerSocket(
        BluetoothServerSocket srv,
        AtomicBoolean acceptedOnce
    ) {
        try {
            BluetoothSocket accepted = srv.accept();
            if (accepted != null && acceptedOnce.compareAndSet(false, true)) {
                closeServerSocketsQuietly();
                activeSocket = accepted;
                BluetoothDevice remote = accepted.getRemoteDevice();
                JSObject connPayload = new JSObject();
                connPayload.put("deviceName", safeDeviceName(remote));
                connPayload.put("address", remote.getAddress());
                connPayload.put("role", "host");
                notifyListeners("connected", connPayload);
                startReaderLoop(accepted);
            } else if (accepted != null) {
                try {
                    accepted.close();
                } catch (IOException ignored) {
                }
            }
        } catch (IOException | SecurityException ex) {
            if (!manualDisconnect && !acceptedOnce.get()) {
                // Only emit error if BOTH server sockets are closed
                if (secureServerSocket == null && insecureServerSocket == null) {
                    JSObject errPayload = new JSObject();
                    errPayload.put("message", "Bluetooth host stopped or could not accept connection.");
                    notifyListeners("connectionError", errPayload);
                }
            }
        }
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void hostMatch(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null) {
            call.reject("Bluetooth is not available on this device.");
            return;
        }
        if (!hasBluetoothPermissions()) {
            call.reject("Bluetooth permission is required.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Please turn on device Bluetooth first.");
            return;
        }

        closeSocketsQuietly(false);
        manualDisconnect = false;

        socketExecutor.execute(() -> {
            try {
                if (adapter.isDiscovering()) {
                    adapter.cancelDiscovery();
                }
            } catch (SecurityException ignored) {
            }

            BluetoothServerSocket sec = null;
            BluetoothServerSocket insec = null;
            try {
                sec = adapter.listenUsingRfcommWithServiceRecord(SERVICE_NAME, SPP_UUID);
            } catch (IOException | SecurityException ignored) {
            }
            try {
                insec = adapter.listenUsingInsecureRfcommWithServiceRecord("GridlockXO-Open", APP_OPEN_UUID);
            } catch (IOException | SecurityException ignored) {
            }

            if (sec == null && insec == null) {
                call.reject("Could not open Bluetooth listener. Toggle Bluetooth off and on, then retry.");
                return;
            }

            secureServerSocket = sec;
            insecureServerSocket = insec;

            JSObject listeningPayload = new JSObject();
            listeningPayload.put("listening", true);
            notifyListeners("listening", listeningPayload);
            call.resolve(listeningPayload);

            AtomicBoolean acceptedOnce = new AtomicBoolean(false);
            if (sec != null) {
                final BluetoothServerSocket secRef = sec;
                socketExecutor.execute(() -> {
                    acceptOnServerSocket(secRef, acceptedOnce);
                    secureServerSocket = null;
                });
            }
            if (insec != null) {
                final BluetoothServerSocket insecRef = insec;
                socketExecutor.execute(() -> {
                    acceptOnServerSocket(insecRef, acceptedOnce);
                    insecureServerSocket = null;
                });
            }
        });
    }

    @SuppressLint("MissingPermission")
    private BluetoothSocket tryConnectWithFallbacks(BluetoothDevice device) throws Exception {
        // 1. Open insecure RFCOMM channel (works cleanly across Android phones without PIN friction)
        try {
            BluetoothSocket s = device.createInsecureRfcommSocketToServiceRecord(APP_OPEN_UUID);
            s.connect();
            return s;
        } catch (IOException ignored) {
        }

        // 2. Standard Classic SPP secure socket
        try {
            BluetoothSocket s = device.createRfcommSocketToServiceRecord(SPP_UUID);
            s.connect();
            return s;
        } catch (IOException ignored) {
        }

        // 3. Standard Classic SPP insecure socket
        try {
            BluetoothSocket s = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID);
            s.connect();
            return s;
        } catch (IOException ignored) {
        }

        // 4. Reflection RFCOMM channel 1 fallback for vendor Bluetooth stacks
        BluetoothSocket fallback = (BluetoothSocket) device
            .getClass()
            .getMethod("createRfcommSocket", int.class)
            .invoke(device, 1);
        fallback.connect();
        return fallback;
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void connectToDevice(PluginCall call) {
        String address = call.getString("address");
        if (address == null || address.trim().isEmpty()) {
            call.reject("Device address is required.");
            return;
        }

        BluetoothAdapter adapter = getAdapter();
        if (adapter == null) {
            call.reject("Bluetooth is not available on this device.");
            return;
        }
        if (!hasBluetoothPermissions()) {
            call.reject("Bluetooth permission is required.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Please turn on device Bluetooth first.");
            return;
        }

        closeSocketsQuietly(false);
        manualDisconnect = false;

        socketExecutor.execute(() -> {
            BluetoothSocket sock = null;
            try {
                if (adapter.isDiscovering()) {
                    adapter.cancelDiscovery();
                }
                BluetoothDevice device = adapter.getRemoteDevice(address.trim());
                sock = tryConnectWithFallbacks(device);

                activeSocket = sock;
                JSObject connPayload = new JSObject();
                connPayload.put("deviceName", safeDeviceName(device));
                connPayload.put("address", device.getAddress());
                connPayload.put("role", "client");
                notifyListeners("connected", connPayload);
                call.resolve(connPayload);

                startReaderLoop(sock);
            } catch (Exception ex) {
                if (sock != null) {
                    try {
                        sock.close();
                    } catch (IOException ignored) {
                    }
                }
                call.reject("Could not connect. Ensure the other device tapped Host Bluetooth Match and Bluetooth is enabled.");
            }
        });
    }

    private void startReaderLoop(BluetoothSocket socket) {
        try {
            BufferedReader reader = new BufferedReader(
                new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8)
            );
            String line;
            while ((line = reader.readLine()) != null) {
                String trimmed = line.trim();
                if (!trimmed.isEmpty()) {
                    JSObject payload = new JSObject();
                    payload.put("data", trimmed);
                    notifyListeners("packet", payload);
                }
            }
        } catch (IOException ignored) {
        } finally {
            closeSocketsQuietly(false);
            if (!manualDisconnect) {
                notifyListeners("disconnected", new JSObject());
            }
        }
    }

    @PluginMethod
    public void sendPacket(PluginCall call) {
        String data = call.getString("data");
        BluetoothSocket sock = activeSocket;
        if (sock == null || !sock.isConnected() || data == null) {
            call.reject("Bluetooth connection is not active.");
            return;
        }

        writerExecutor.execute(() -> {
            synchronized (writeLock) {
                try {
                    OutputStream out = sock.getOutputStream();
                    out.write((data + "\n").getBytes(StandardCharsets.UTF_8));
                    out.flush();
                    call.resolve();
                } catch (IOException ex) {
                    call.reject("Failed to send Bluetooth packet.", ex);
                }
            }
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        manualDisconnect = true;
        closeSocketsQuietly(true);
        call.resolve();
    }

    private void closeServerSocketsQuietly() {
        BluetoothServerSocket sec = secureServerSocket;
        secureServerSocket = null;
        if (sec != null) {
            try {
                sec.close();
            } catch (IOException ignored) {
            }
        }
        BluetoothServerSocket insec = insecureServerSocket;
        insecureServerSocket = null;
        if (insec != null) {
            try {
                insec.close();
            } catch (IOException ignored) {
            }
        }
    }

    private void closeSocketsQuietly(boolean emitDisconnected) {
        closeServerSocketsQuietly();
        BluetoothSocket sock = activeSocket;
        activeSocket = null;
        if (sock != null) {
            try {
                sock.close();
            } catch (IOException ignored) {
            }
        }
        if (emitDisconnected) {
            notifyListeners("disconnected", new JSObject());
        }
    }

    @Override
    protected void handleOnDestroy() {
        manualDisconnect = true;
        closeSocketsQuietly(false);
        if (discoveryRegistered && discoveryReceiver != null) {
            try {
                getContext().unregisterReceiver(discoveryReceiver);
            } catch (IllegalArgumentException ignored) {
            }
            discoveryRegistered = false;
        }
        socketExecutor.shutdownNow();
        writerExecutor.shutdownNow();
        super.handleOnDestroy();
    }
}
