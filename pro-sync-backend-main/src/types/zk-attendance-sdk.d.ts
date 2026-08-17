declare module 'zk-attendance-sdk' {
    export default class ZKDevice {
        constructor(ip: string, port: number, timeout?: number, inport?: number);
        createSocket(): Promise<void>;
        disconnect(): Promise<void>;
        getInfo(): Promise<Record<string, any>>;
        getUsers(): Promise<any[]>;
        getAttendances(): Promise<any[]>;
        getRealTimeLogs(callback: (data: any) => void): Promise<void>;
    }
}
