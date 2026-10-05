import net from 'net';

/**
 * ⚡ Native Direct TCP Driver for ZKTeco / eSSL Biometric Devices
 * Replaces buggy third-party SDK with strict timeout handling,
 * accurate 16-bit 1's complement checksum calculation, and session safety.
 */

export interface DeviceDiagnosticResult {
    success: boolean;
    ip: string;
    port: number;
    latencyMs: number;
    replyCode?: number;
    sessionId?: number;
    message: string;
    error?: string;
}

function calculateChecksum(buf: Buffer): number {
    let chksum = 0;
    for (let i = 0; i < buf.length; i += 2) {
        if (i === buf.length - 1) {
            chksum += buf[i];
        } else {
            chksum += buf.readUInt16LE(i);
        }
        chksum %= 65535;
    }
    return 65535 - chksum;
}

function buildTCPPacket(command: number, sessionId: number, replyId: number, data: Buffer = Buffer.alloc(0)): Buffer {
    const payload = Buffer.alloc(8 + data.length);
    payload.writeUInt16LE(command, 0);
    payload.writeUInt16LE(0, 2); // Checksum placeholder
    payload.writeUInt16LE(sessionId, 4);
    payload.writeUInt16LE(replyId, 6);
    if (data.length > 0) {
        data.copy(payload, 8);
    }

    const chksum = calculateChecksum(payload);
    payload.writeUInt16LE(chksum, 2);

    // ZKTeco TCP Framing: 0x50 0x50 0x82 0x7d [2 bytes length LE] [2 bytes 0x00]
    const header = Buffer.from([0x50, 0x50, 0x82, 0x7d, 0x00, 0x00, 0x00, 0x00]);
    header.writeUInt16LE(payload.length, 4);
    return Buffer.concat([header, payload]);
}

/**
 * Test connectivity and handshake with a physical biometric device
 */
export async function testDirectConnection(ip: string, port: number = 4370, timeoutMs: number = 3000): Promise<DeviceDiagnosticResult> {
    const startTime = Date.now();
    const socket = new net.Socket();

    return new Promise((resolve) => {
        let isResolved = false;

        const cleanupAndResolve = (result: DeviceDiagnosticResult) => {
            if (isResolved) return;
            isResolved = true;
            try {
                socket.removeAllListeners();
                socket.destroy();
            } catch (_) {}
            resolve(result);
        };

        const timer = setTimeout(() => {
            cleanupAndResolve({
                success: false,
                ip,
                port,
                latencyMs: Date.now() - startTime,
                message: `Connection timed out after ${timeoutMs}ms. Verify IP, port, and network route.`,
                error: 'ETIMEDOUT'
            });
        }, timeoutMs);

        socket.once('error', (err) => {
            clearTimeout(timer);
            cleanupAndResolve({
                success: false,
                ip,
                port,
                latencyMs: Date.now() - startTime,
                message: `Connection error: ${err.message}`,
                error: err.message
            });
        });

        socket.connect(port, ip, async () => {
            const connectLatency = Date.now() - startTime;

            // Send CMD_CONNECT (1000)
            const connectPacket = buildTCPPacket(1000, 0, 0);

            const onData = (data: Buffer) => {
                clearTimeout(timer);
                socket.removeListener('data', onData);

                if (data.length >= 16) {
                    const replyCode = data.readUInt16LE(8);
                    const sessionId = data.readUInt16LE(12);
                    const replyId = data.readUInt16LE(14);

                    // Send clean CMD_EXIT (1001) to release hardware session
                    try {
                        const exitPacket = buildTCPPacket(1001, sessionId, (replyId + 1) % 65535);
                        socket.write(exitPacket);
                    } catch (_) {}

                    cleanupAndResolve({
                        success: true,
                        ip,
                        port,
                        latencyMs: connectLatency,
                        replyCode,
                        sessionId,
                        message: `Device connected successfully! Latency: ${connectLatency}ms. Reply code: ${replyCode}, Session: ${sessionId}`
                    });
                } else {
                    cleanupAndResolve({
                        success: true,
                        ip,
                        port,
                        latencyMs: connectLatency,
                        message: `Device reached, received ${data.length} bytes response.`
                    });
                }
            };

            socket.on('data', onData);
            socket.write(connectPacket);
        });
    });
}
