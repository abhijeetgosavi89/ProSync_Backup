/**
 * 🗄️ In-Memory Cache Service
 * 
 * A lightweight, Redis-free caching solution using node-cache
 * Perfect for single-server deployments without external dependencies
 */

// Simple in-memory cache implementation (no external dependencies)
interface CacheEntry<T> {
    value: T;
    expiry: number;
}

class MemoryCache {
    private cache: Map<string, CacheEntry<any>> = new Map();
    private defaultTTL: number = 300; // 5 minutes in seconds
    private maxKeys: number = 10000;
    private cleanupInterval: NodeJS.Timeout | null = null;

    constructor(options: { defaultTTL?: number; maxKeys?: number; cleanupInterval?: number } = {}) {
        this.defaultTTL = options.defaultTTL || 300;
        this.maxKeys = options.maxKeys || 10000;

        // Start cleanup interval (every 60 seconds by default)
        const interval = options.cleanupInterval || 60000;
        this.cleanupInterval = setInterval(() => this.cleanup(), interval);
    }

    /**
     * Get a value from cache
     */
    get<T>(key: string): T | undefined {
        const entry = this.cache.get(key);
        
        if (!entry) {
            return undefined;
        }

        // Check if expired
        if (Date.now() > entry.expiry) {
            this.cache.delete(key);
            return undefined;
        }

        return entry.value as T;
    }

    /**
     * Set a value in cache
     * @param key Cache key
     * @param value Value to cache
     * @param ttlSeconds Time to live in seconds (optional, uses default if not provided)
     */
    set<T>(key: string, value: T, ttlSeconds?: number): boolean {
        // Enforce max keys limit (LRU-like behavior - remove oldest entries)
        if (this.cache.size >= this.maxKeys) {
            const keysToDelete = Math.floor(this.maxKeys * 0.1); // Remove 10%
            const iterator = this.cache.keys();
            for (let i = 0; i < keysToDelete; i++) {
                const oldestKey = iterator.next().value;
                if (oldestKey) {
                    this.cache.delete(oldestKey);
                }
            }
        }

        const ttl = ttlSeconds || this.defaultTTL;
        const expiry = Date.now() + (ttl * 1000);

        this.cache.set(key, { value, expiry });
        return true;
    }

    /**
     * Delete a key from cache
     */
    del(key: string): boolean {
        return this.cache.delete(key);
    }

    /**
     * Delete multiple keys matching a pattern
     */
    delPattern(pattern: string): number {
        const regex = new RegExp(pattern.replace(/\*/g, '.*'));
        let deleted = 0;

        for (const key of this.cache.keys()) {
            if (regex.test(key)) {
                this.cache.delete(key);
                deleted++;
            }
        }

        return deleted;
    }

    /**
     * Check if key exists and is not expired
     */
    has(key: string): boolean {
        return this.get(key) !== undefined;
    }

    /**
     * Clear all cache
     */
    flush(): void {
        this.cache.clear();
    }

    /**
     * Get cache statistics
     */
    stats(): { keys: number; hits: number; misses: number } {
        return {
            keys: this.cache.size,
            hits: 0, // Would need to track this separately
            misses: 0
        };
    }

    /**
     * Get or set pattern - Fetch and cache if not present
     */
    async getOrSet<T>(
        key: string,
        fetchFn: () => Promise<T>,
        ttlSeconds?: number
    ): Promise<T> {
        const cached = this.get<T>(key);
        if (cached !== undefined) {
            return cached;
        }

        const fresh = await fetchFn();
        this.set(key, fresh, ttlSeconds);
        return fresh;
    }

    /**
     * Cleanup expired entries
     */
    private cleanup(): void {
        const now = Date.now();
        for (const [key, entry] of this.cache.entries()) {
            if (now > entry.expiry) {
                this.cache.delete(key);
            }
        }
    }

    /**
     * Destroy the cache instance (cleanup interval)
     */
    destroy(): void {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
        }
        this.cache.clear();
    }
}

// Create singleton instance
const cacheInstance = new MemoryCache({
    defaultTTL: 300,      // 5 minutes default
    maxKeys: 10000,       // Maximum 10k keys
    cleanupInterval: 60000 // Cleanup every minute
});

// Export cache service with convenient methods
export const cacheService = {
    /**
     * Get cached value by key
     */
    get: <T>(key: string): T | undefined => {
        return cacheInstance.get<T>(key);
    },

    /**
     * Set cache value
     * @param key Cache key
     * @param value Value to cache
     * @param ttlSeconds Optional TTL in seconds (default: 300)
     */
    set: <T>(key: string, value: T, ttlSeconds?: number): boolean => {
        return cacheInstance.set(key, value, ttlSeconds);
    },

    /**
     * Delete cache key
     */
    del: (key: string): boolean => {
        return cacheInstance.del(key);
    },

    /**
     * Delete keys matching pattern (e.g., "user:*")
     */
    delPattern: (pattern: string): number => {
        return cacheInstance.delPattern(pattern);
    },

    /**
     * Clear all cache
     */
    flush: (): void => {
        cacheInstance.flush();
    },

    /**
     * Get cache stats
     */
    stats: () => cacheInstance.stats(),

    /**
     * Check if key exists
     */
    has: (key: string): boolean => {
        return cacheInstance.has(key);
    },

    /**
     * Get or fetch - Returns cached value or fetches and caches new value
     * Perfect for expensive database queries
     * 
     * @example
     * const employees = await cacheService.getOrSet(
     *     'employees:all',
     *     async () => await Employee.find({ isDeleted: false }),
     *     300 // Cache for 5 minutes
     * );
     */
    getOrSet: async <T>(
        key: string,
        fetchFn: () => Promise<T>,
        ttlSeconds?: number
    ): Promise<T> => {
        return cacheInstance.getOrSet(key, fetchFn, ttlSeconds);
    }
};

// Cache key helpers for consistent naming
export const CacheKeys = {
    // Employee related
    EMPLOYEES_ALL: 'employees:all',
    EMPLOYEES_ACTIVE: 'employees:active',
    EMPLOYEE: (id: string) => `employee:${id}`,
    
    // Task related
    TASKS_LIVE: 'tasks:live',
    TASKS_COMPLETED: 'tasks:completed',
    TASK: (id: string) => `task:${id}`,
    USER_TASKS: (userId: string) => `user:${userId}:tasks`,
    
    // Client related
    CLIENTS_ALL: 'clients:all',
    CLIENT: (id: string) => `client:${id}`,
    
    // Dashboard
    DASHBOARD: (userId: string) => `dashboard:${userId}`,
    DASHBOARD_STATS: (userId: string) => `dashboard:stats:${userId}`,
    
    // Analytics
    ANALYTICS_OVERVIEW: 'analytics:overview',
    ANALYTICS_USER: (userId: string) => `analytics:user:${userId}`,
    
    // Notifications
    NOTIFICATIONS: (userId: string) => `notifications:${userId}`,
    UNREAD_COUNT: (userId: string) => `notifications:unread:${userId}`,
};

// TTL constants (in seconds)
export const CacheTTL = {
    SHORT: 60,        // 1 minute - for frequently changing data
    MEDIUM: 300,      // 5 minutes - default for most data
    LONG: 900,        // 15 minutes - for rarely changing data
    HOUR: 3600,       // 1 hour - for static data
    DAY: 86400,       // 24 hours - for very static data
};

export default cacheService;

