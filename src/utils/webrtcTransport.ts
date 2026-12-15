import {decodePacket, encodePacket, type GamePacket} from './bluetoothTransport';

export interface P2PSession {
  sendPacket: (packet: GamePacket) => void;
  close: () => void;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function extractInviteCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/[?&](?:join|code)=([A-Za-z0-9._-]+)/);
  if (match?.[1]) return match[1];
  const tokenMatch = trimmed.match(/\b((?:GX|GA)-[A-Za-z0-9_-]+|(?:z1|r1)\.[A-Za-z0-9_-]+)\b/);
  if (tokenMatch?.[1]) return tokenMatch[1];
  return trimmed;
}

interface ParsedCandidate {
  address: string;
  port: number;
  type: 'host' | 'srflx' | 'relay';
}

function parseUuidToBytes(uuid: string): Uint8Array | null {
  const hex = uuid.replace(/-/g, '');
  if (!/^[0-9a-fA-F]{32}$/.test(hex)) return null;
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToUuid(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function packCompactSdp(desc: RTCSessionDescriptionInit): string | null {
  if (!desc.sdp || (desc.type !== 'offer' && desc.type !== 'answer')) return null;

  const ufragMatch = desc.sdp.match(/a=ice-ufrag:([^\r\n]+)/);
  const pwdMatch = desc.sdp.match(/a=ice-pwd:([^\r\n]+)/);
  const fpMatch = desc.sdp.match(/a=fingerprint:sha-256\s+([0-9A-Fa-f:]+)/);

  if (!ufragMatch || !pwdMatch || !fpMatch) return null;

  const ufrag = new TextEncoder().encode(ufragMatch[1].trim());
  const pwd = new TextEncoder().encode(pwdMatch[1].trim());
  const fpHex = fpMatch[1].replace(/:/g, '');
  if (fpHex.length !== 64 || ufrag.length > 255 || pwd.length > 255) return null;

  const fpBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    fpBytes[i] = parseInt(fpHex.slice(i * 2, i * 2 + 2), 16);
  }

  const candidates: ParsedCandidate[] = [];
  const seen = new Set<string>();
  const candRegex = /a=candidate:\S+\s+1\s+udp\s+\d+\s+(\S+)\s+(\d+)\s+typ\s+(host|srflx|relay)/gi;
  let match: RegExpExecArray | null;
  while ((match = candRegex.exec(desc.sdp)) !== null) {
    const address = match[1];
    const port = Number(match[2]);
    const type = match[3].toLowerCase() as 'host' | 'srflx' | 'relay';
    const key = `${address}:${port}:${type}`;
    if (!seen.has(key) && port > 0 && port <= 65535) {
      seen.add(key);
      candidates.push({address, port, type});
    }
  }

  // Prioritize srflx first (for internet), then IPv4 host (for hotspot/LAN), then mDNS .local / IPv6
  candidates.sort((a, b) => {
    const score = (c: ParsedCandidate) => {
      if (c.type === 'srflx') return 0;
      if (c.type === 'host' && /^\d+\.\d+\.\d+\.\d+$/.test(c.address)) return 1;
      if (c.type === 'host' && c.address.endsWith('.local')) return 2;
      if (c.type === 'host') return 3;
      return 4;
    };
    return score(a) - score(b);
  });

  const selected = candidates.slice(0, 3);
  if (selected.length === 0) return null;

  const chunks: number[] = [];
  chunks.push(desc.type === 'offer' ? 1 : 2);
  chunks.push(ufrag.length, ...ufrag);
  chunks.push(pwd.length, ...pwd);
  chunks.push(...fpBytes);
  chunks.push(selected.length);

  for (const c of selected) {
    const typeCode = c.type === 'host' ? 0 : c.type === 'srflx' ? 1 : 2;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(c.address)) {
      const octets = c.address.split('.').map(Number);
      chunks.push(1, typeCode, (c.port >> 8) & 0xff, c.port & 0xff, ...octets);
    } else if (c.address.endsWith('.local')) {
      const uuidBytes = parseUuidToBytes(c.address.slice(0, -6));
      if (uuidBytes) {
        chunks.push(2, typeCode, (c.port >> 8) & 0xff, c.port & 0xff, ...uuidBytes);
      } else {
        const addrBytes = new TextEncoder().encode(c.address);
        if (addrBytes.length > 255) return null;
        chunks.push(3, typeCode, (c.port >> 8) & 0xff, c.port & 0xff, addrBytes.length, ...addrBytes);
      }
    } else {
      const addrBytes = new TextEncoder().encode(c.address);
      if (addrBytes.length > 255) return null;
      chunks.push(3, typeCode, (c.port >> 8) & 0xff, c.port & 0xff, addrBytes.length, ...addrBytes);
    }
  }

  const prefix = desc.type === 'offer' ? 'GX-' : 'GA-';
  return prefix + toBase64Url(new Uint8Array(chunks));
}

function unpackCompactSdp(code: string): RTCSessionDescriptionInit {
  const body = code.slice(3);
  const bytes = fromBase64Url(body);
  let offset = 0;

  const kind = bytes[offset++];
  const type: 'offer' | 'answer' = kind === 1 ? 'offer' : 'answer';

  const ufragLen = bytes[offset++];
  const ufrag = new TextDecoder().decode(bytes.slice(offset, offset + ufragLen));
  offset += ufragLen;

  const pwdLen = bytes[offset++];
  const pwd = new TextDecoder().decode(bytes.slice(offset, offset + pwdLen));
  offset += pwdLen;

  const fpBytes = bytes.slice(offset, offset + 32);
  offset += 32;
  const fingerprint = Array.from(fpBytes, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');

  const candCount = bytes[offset++];
  const candidateLines: string[] = [];

  for (let i = 0; i < candCount; i++) {
    const addrKind = bytes[offset++];
    const typeCode = bytes[offset++];
    const port = (bytes[offset++] << 8) | bytes[offset++];
    let address = '';
    if (addrKind === 1) {
      address = `${bytes[offset++]}.${bytes[offset++]}.${bytes[offset++]}.${bytes[offset++]}`;
    } else if (addrKind === 2) {
      address = `${bytesToUuid(bytes.slice(offset, offset + 16))}.local`;
      offset += 16;
    } else {
      const len = bytes[offset++];
      address = new TextDecoder().decode(bytes.slice(offset, offset + len));
      offset += len;
    }
    const candType = typeCode === 0 ? 'host' : typeCode === 1 ? 'srflx' : 'relay';
    const prio = candType === 'host' ? 2113937151 - i : candType === 'srflx' ? 1677721599 - i : 16777215 - i;
    candidateLines.push(`a=candidate:${i + 1} 1 udp ${prio} ${address} ${port} typ ${candType}`);
  }

  const setup = type === 'offer' ? 'actpass' : 'active';
  const sdpLines = [
    'v=0',
    'o=- 1 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    `a=ice-ufrag:${ufrag}`,
    `a=ice-pwd:${pwd}`,
    'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${fingerprint}`,
    `a=setup:${setup}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    ...candidateLines,
  ];

  return {
    type,
    sdp: sdpLines.join('\r\n') + '\r\n',
  };
}

async function encodeSessionDescription(desc: RTCSessionDescriptionInit): Promise<string> {
  const compact = packCompactSdp(desc);
  if (compact) return compact;

  const raw = new TextEncoder().encode(JSON.stringify(desc));
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(raw);
    writer.close();
    const out = await new Response(cs.readable).arrayBuffer();
    return 'z1.' + toBase64Url(new Uint8Array(out));
  }
  return 'r1.' + toBase64Url(raw);
}

async function decodeSessionDescription(rawInput: string): Promise<RTCSessionDescriptionInit> {
  const trimmed = extractInviteCode(rawInput);
  if (trimmed.startsWith('GX-') || trimmed.startsWith('GA-')) {
    return unpackCompactSdp(trimmed);
  }
  if (trimmed.startsWith('z1.') && typeof DecompressionStream !== 'undefined') {
    const bytes = fromBase64Url(trimmed.slice(3));
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(bytes as unknown as BufferSource);
    writer.close();
    const out = await new Response(ds.readable).arrayBuffer();
    return JSON.parse(new TextDecoder().decode(out)) as RTCSessionDescriptionInit;
  }
  if (trimmed.startsWith('r1.')) {
    return JSON.parse(new TextDecoder().decode(fromBase64Url(trimmed.slice(3)))) as RTCSessionDescriptionInit;
  }
  throw new Error('Invalid pairing code. Make sure you copied the full GX- or GA- code.');
}

function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 2200): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onState);
      resolve();
    }, timeoutMs);

    const onState = () => {
      if (pc.iceGatheringState === 'complete') {
        window.clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', onState);
  });
}

function createPeerConnection(): RTCPeerConnection {
  const iceServers: RTCIceServer[] =
    typeof navigator !== 'undefined' && navigator.onLine
      ? [{urls: 'stun:stun.l.google.com:19302'}]
      : [];
  return new RTCPeerConnection({iceServers});
}

export async function createP2PHost(callbacks: {
  onOpen: () => void;
  onPacket: (packet: GamePacket) => void;
  onClose: () => void;
}): Promise<{
  offerCode: string;
  completeWithAnswer: (answerCode: string) => Promise<void>;
  session: P2PSession;
}> {
  const pc = createPeerConnection();
  const channel = pc.createDataChannel('gridlock-xo', {ordered: true});

  channel.onopen = () => callbacks.onOpen();
  channel.onclose = () => callbacks.onClose();
  channel.onmessage = (e) => {
    const packet = decodePacket(String(e.data));
    if (packet) callbacks.onPacket(packet);
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      callbacks.onClose();
    }
  };

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitForIceGathering(pc);

  const offerCode = await encodeSessionDescription(pc.localDescription!);

  const completeWithAnswer = async (answerCode: string) => {
    const desc = await decodeSessionDescription(answerCode);
    await pc.setRemoteDescription(desc);
  };

  return {
    offerCode,
    completeWithAnswer,
    session: {
      sendPacket: (packet) => {
        if (channel.readyState === 'open') {
          channel.send(encodePacket(packet));
        }
      },
      close: () => {
        try {
          channel.close();
          pc.close();
        } catch {
          // Ignore close errors
        }
      },
    },
  };
}

export async function joinP2PHost(
  offerCode: string,
  callbacks: {
    onOpen: () => void;
    onPacket: (packet: GamePacket) => void;
    onClose: () => void;
  }
): Promise<{
  answerCode: string;
  session: P2PSession;
}> {
  const pc = createPeerConnection();
  let activeChannel: RTCDataChannel | null = null;

  pc.ondatachannel = (event) => {
    activeChannel = event.channel;
    activeChannel.onopen = () => callbacks.onOpen();
    activeChannel.onclose = () => callbacks.onClose();
    activeChannel.onmessage = (e) => {
      const packet = decodePacket(String(e.data));
      if (packet) callbacks.onPacket(packet);
    };
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
      callbacks.onClose();
    }
  };

  const offerDesc = await decodeSessionDescription(offerCode);
  await pc.setRemoteDescription(offerDesc);

  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await waitForIceGathering(pc);

  const answerCode = await encodeSessionDescription(pc.localDescription!);

  return {
    answerCode,
    session: {
      sendPacket: (packet) => {
        if (activeChannel && activeChannel.readyState === 'open') {
          activeChannel.send(encodePacket(packet));
        }
      },
      close: () => {
        try {
          activeChannel?.close();
          pc.close();
        } catch {
          // Ignore close errors
        }
      },
    },
  };
}
