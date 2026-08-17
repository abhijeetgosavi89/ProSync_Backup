import mongoose from 'mongoose';

/**
 * MongoDB TTL Cache Model
 * Auto-expiring cache entries for dashboard and heavy queries.
 * Shared across PM2 cluster workers (unlike in-memory cache).
 */

const cacheSchema = new mongoose.Schema({
    key: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    value: {
        type: mongoose.Schema.Types.Mixed
    },
    createdAt: {
        type: Date,
        default: Date.now,
        expires: 300 // 5 minutes TTL - MongoDB deletes automatically
    }
}, {
    versionKey: false
});

const Cache = mongoose.model('cache', cacheSchema);

// ========== CACHE HELPER FUNCTIONS ==========

/**
 * Get cached value by key
 */
export const getCached = async <T>(key: string): Promise<T | null> => {
    try {
        const doc = await Cache.findOne({ key }).lean();
        return doc?.value as T || null;
    } catch (error) {
        console.error('Cache get error:', error);
        return null;
    }
};

/**
 * Set cache value with optional custom TTL
 * @param key - Cache key
 * @param value - Value to cache
 * @param ttlSeconds - TTL in seconds (default: 300 = 5 minutes)
 */
export const setCache = async (key: string, value: any, ttlSeconds = 300): Promise<boolean> => {
    try {
        // IMPORTANT: createdAt must ALWAYS be Date.now (current time).
        // MongoDB's TTL index fires `expireAfterSeconds` (300) AFTER createdAt.
        // Previously this was set to a future date, causing entries to expire TWICE as late.
        await Cache.findOneAndUpdate(
            { key },
            {
                key,
                value,
                createdAt: new Date() // Always use NOW — TTL fires in `expireAfterSeconds` seconds
            },
            { upsert: true, new: true }
        );
        return true;
    } catch (error) {
        console.error('Cache set error:', error);
        return false;
    }
};

/**
 * Get cached value or fetch, cache and return fresh value.
 * Convenience wrapper for the common "check cache, fallback to fetch" pattern.
 */
export const getOrSetCache = async <T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttlSeconds = 300
): Promise<T | null> => {
    const cached = await getCached<T>(key);
    if (cached !== null) return cached;
    const fresh = await fetchFn();
    if (fresh !== null && fresh !== undefined) {
        await setCache(key, fresh, ttlSeconds);
    }
    return fresh;
};

/**
 * Delete cache entry
 */
export const delCache = async (key: string): Promise<boolean> => {
    try {
        await Cache.deleteOne({ key });
        return true;
    } catch (error) {
        console.error('Cache delete error:', error);
        return false;
    }
};

/**
 * Delete all cache entries whose key starts with a given prefix.
 */
export const delCachePattern = async (prefix: string): Promise<number> => {
    try {
        const result = await Cache.deleteMany({ key: { $regex: `^${prefix}` } });
        return result.deletedCount ?? 0;
    } catch (error) {
        console.error('Cache pattern delete error:', error);
        return 0;
    }
};

/**
 * Clear all cache entries (use sparingly)
 */
export const flushCache = async (): Promise<boolean> => {
    try {
        await Cache.deleteMany({});
        return true;
    } catch (error) {
        console.error('Cache flush error:', error);
        return false;
    }
};

export default Cache;
