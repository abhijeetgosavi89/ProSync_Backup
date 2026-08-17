import NodeCache from "node-cache";

class CacheService {
    private cache: NodeCache;

    constructor(ttlSeconds: number = 300) { // Default 5 minutes
        this.cache = new NodeCache({
            stdTTL: ttlSeconds,
            checkperiod: ttlSeconds * 0.2,
            useClones: false
        });
    }

    get<T>(key: string): T | undefined {
        return this.cache.get<T>(key);
    }

    set(key: string, value: any, ttl?: number): boolean {
        if (ttl) {
            return this.cache.set(key, value, ttl);
        }
        return this.cache.set(key, value);
    }

    del(key: string): number {
        return this.cache.del(key);
    }

    flush(): void {
        this.cache.flushAll();
    }

    getStats(): NodeCache.Stats {
        return this.cache.getStats();
    }
}

// Export a singleton instance for Dashboard (5 min cache)
export const dashboardCache = new CacheService(300);

export default CacheService;
